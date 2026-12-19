import { describe, expect, it } from "vitest";
import { exampleScenario } from "../data/example";
import type { BotScenario, ConditionBlock, Rule, SetVariableBlock } from "../schema";
import { computeSet, evaluate, initialState, MAX_AUTO_STEPS, pressButton, sendStart, sendText, step, type BotState } from "./engine";

function run(scenario: BotScenario, state: BotState): BotState {
  for (let i = 0; state.pending; i++) {
    if (i > 100) throw new Error("движок не остановился");
    state = step(scenario, state);
  }
  return state;
}
const last = (s: BotState) => s.messages.at(-1)!.text;
const start = (s: BotScenario) => run(s, sendStart(s, initialState));

describe("engine", () => {
  it("проходит обе ветки и подставляет переменную", () => {
    for (const [age, word] of [["20", "взрослая"], ["12", "подростковая"]] as const) {
      const s = run(exampleScenario, sendText(exampleScenario, start(exampleScenario), age));
      expect(s.variables).toEqual({ age });
      expect(last(s)).toBe(`Вам ${age}: подойдёт ${word} программа.`);
    }
  });

  it("при неверном вводе шлёт errorText и ждёт снова", () => {
    const s = run(exampleScenario, sendText(exampleScenario, start(exampleScenario), "много"));
    expect(last(s)).toBe("Введите возраст целым числом.");
    expect(s.awaiting).toBe("ask_age");
    expect(s.variables).toEqual({});
  });

  it("кнопка ведёт дальше, удалённая кнопка сообщает об этом", () => {
    const done = run(exampleScenario, sendText(exampleScenario, start(exampleScenario), "30"));
    const again = run(exampleScenario, pressButton(exampleScenario, done, "adult", "again"));
    expect(last(again)).toBe("Сколько вам лет?");
    expect(last(pressButton(exampleScenario, done, "adult", "gone"))).toContain("больше нет");
  });

  it("обрывает цикл после MAX_AUTO_STEPS автопереходов", () => {
    const loop: BotScenario = {
      ...exampleScenario,
      blocks: {
        start: { type: "start", command: "/start", nextBlockId: "a" },
        a: { type: "message", text: "a", nextBlockId: "a" },
      },
    };
    const s = start(loop);
    expect(s.messages.filter((m) => m.from === "bot")).toHaveLength(MAX_AUTO_STEPS);
    expect(last(s)).toContain("Остановлено");
  });

  it("сравнивает без учёта регистра, а пустое не считает числом", () => {
    const check = (operator: Rule["operator"], value: string, vars: Record<string, string>) =>
      evaluate({ type: "condition", match: "all", rules: [{ variableName: "v", operator, value }], trueBlockId: "", falseBlockId: "" }, vars);
    expect(check("equals", " Да ", { v: "да" })).toBe(true);
    expect(check("greaterThan", "-1", { v: "" })).toBe(false);
    expect(check("greaterThan", "-1", { v: "0,5" })).toBe(true);
    expect(check("contains", "", {})).toBe(false);
  });

  it("новые операторы, отсутствующая переменная и сравнение с переменной", () => {
    const check = (operator: Rule["operator"], value: string, vars: Record<string, string>) =>
      evaluate({ type: "condition", match: "all", rules: [{ variableName: "v", operator, value }], trueBlockId: "", falseBlockId: "" }, vars);
    expect(check("notEquals", "a", {})).toBe(true);
    expect(check("isEmpty", "", {})).toBe(true);
    expect(check("isNotEmpty", "", { v: " " })).toBe(false);
    expect(check("startsWith", "пр", { v: "Привет" })).toBe(true);
    expect(check("lessOrEqual", "{{limit}}", { v: "5", limit: "5" })).toBe(true);
    expect(check("lessThan", "abc", { v: "5" })).toBe(false);
  });

  it("И/ИЛИ", () => {
    const rules: Rule[] = [
      { variableName: "a", operator: "equals", value: "1" },
      { variableName: "b", operator: "equals", value: "1" },
    ];
    const block = (match: "all" | "any"): ConditionBlock => ({ type: "condition", match, rules, trueBlockId: "", falseBlockId: "" });
    expect(evaluate(block("all"), { a: "1", b: "2" })).toBe(false);
    expect(evaluate(block("any"), { a: "1", b: "2" })).toBe(true);
  });
});

describe("setVariable", () => {
  const set = (operation: SetVariableBlock["operation"], value: string, vars: Record<string, string> = {}) =>
    computeSet({ type: "setVariable", variableName: "n", operation, value, nextBlockId: "" }, vars);

  it("считает, округляет и не трогает нечисловое", () => {
    expect(set("add", "1")).toBe("1");
    expect(set("add", "0,1", { n: "0.2" })).toBe("0.3");
    expect(set("multiply", "{{k}}", { n: "4", k: "2.5" })).toBe("10");
    expect(set("divide", "3", { n: "10" })).toBe("3.33");
    expect(set("divide", "0", { n: "10" })).toBeNull();
    expect(set("subtract", "1", { n: "abc" })).toBeNull();
    expect(set("append", "!", { n: "да" })).toBe("да!");
    expect(set("set", "{{n}}-{{first_name}}", { n: "1", first_name: "Я" })).toBe("1-Я");
  });
});

describe("новые возможности сценария", () => {
  const scenario: BotScenario = {
    schemaVersion: 1,
    name: "t",
    startBlockId: "start",
    blocks: {
      start: { type: "start", command: "/start", nextBlockId: "init" },
      init: { type: "setVariable", variableName: "n", operation: "set", value: "0", nextBlockId: "loop" },
      loop: { type: "setVariable", variableName: "n", operation: "add", value: "1", nextBlockId: "check" },
      check: {
        type: "condition", match: "all",
        rules: [{ variableName: "n", operator: "lessThan", value: "3" }],
        trueBlockId: "loop", falseBlockId: "menu",
      },
      menu: {
        type: "message", text: "Привет, {{first_name}}! n={{n}}",
        buttons: [[
          { id: "pick", label: "Выбрать", nextBlockId: "ask", save: { variableName: "choice", value: "a-{{n}}" } },
          { id: "site", label: "Сайт", nextBlockId: "", url: "https://example.com" },
        ]],
      },
      ask: { type: "input", question: "Почта?", variableName: "mail", validation: { kind: "email", errorText: "bad" }, nextBlockId: "age" },
      age: { type: "input", question: "Возраст?", variableName: "age", validation: { kind: "integer", errorText: "range", min: 18, max: 99 }, nextBlockId: "alert" },
      alert: { type: "notify", chatId: "42", text: "{{mail}} {{choice}}", nextBlockId: "done" },
      done: { type: "message", text: "Готово: {{choice}}" },
      help: { type: "command", command: "/help", nextBlockId: "helptext" },
      helptext: { type: "message", text: "Справка" },
    },
  };

  it("считает цикл, подставляет системные переменные, сохраняет выбор кнопки", () => {
    const s = start(scenario);
    expect(last(s)).toBe("Привет, Вы! n=3");
    expect(s.variables).toEqual({ n: "3" });
    expect(s.messages.at(-1)).toMatchObject({ buttons: [[{ id: "pick" }, { id: "site", url: "https://example.com" }]] });
    expect(last(run(scenario, pressButton(scenario, s, "menu", "site")))).toContain("больше нет");
    expect(run(scenario, pressButton(scenario, s, "menu", "pick")).variables.choice).toBe("a-3");
  });

  it("проверяет email и диапазон, шлёт уведомление и принимает команды посреди вопроса", () => {
    let s = run(scenario, pressButton(scenario, start(scenario), "menu", "pick"));
    s = run(scenario, sendText(scenario, s, "не почта"));
    expect(last(s)).toBe("bad");
    s = run(scenario, sendText(scenario, s, "a@b.ru"));
    s = run(scenario, sendText(scenario, s, "17"));
    expect(last(s)).toBe("range");
    const help = run(scenario, sendText(scenario, s, "/help"));
    expect(last(help)).toBe("Справка");
    expect(help.variables.mail).toBe("a@b.ru");
    s = run(scenario, sendText(scenario, s, "18"));
    expect(s.messages.map((m) => m.text)).toContain("Уведомление в чат 42: a@b.ru a-3");
    expect(last(s)).toBe("Готово: a-3");
  });
});
