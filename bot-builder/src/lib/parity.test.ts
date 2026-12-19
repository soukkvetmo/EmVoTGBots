/**
 * Сверяет превью (engine.ts) с настоящим bot.py: одни и те же действия
 * должны давать одни и те же ответы и переменные. Нужны python3 и aiogram,
 * без них тесты пропускаются.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TEMPLATES } from "../data/templates";
import type { BotScenario } from "../schema";
import { initialState, pressButton, sendStart, sendText, step, type BotState } from "./engine";
import { exportToPython } from "./exportToPython";

type Action = "start" | { text: string } | { press: [string, string] };
type Entry = { text: string; buttons: string[][] } | { notify: string; text: string };

const hasPython = spawnSync("python3", ["-c", "import aiogram"]).status === 0;
const harness = join(import.meta.dirname, "parity", "harness.py");

function runPython(scenario: BotScenario, actions: Action[]) {
  const dir = mkdtempSync(join(tmpdir(), "parity-"));
  writeFileSync(join(dir, "bot.py"), exportToPython(scenario));
  writeFileSync(join(dir, "actions.json"), JSON.stringify(actions));
  const out = execFileSync("python3", ["-I", harness, join(dir, "bot.py"), join(dir, "actions.json")], {
    env: { ...process.env, BOT_DATA: join(dir, "data.json") },
    encoding: "utf-8",
  });
  return JSON.parse(out) as { log: Entry[]; variables: Record<string, string> };
}

function runEngine(scenario: BotScenario, actions: Action[]) {
  const settle = (s: BotState) => {
    while (s.pending) s = step(scenario, s);
    return s;
  };
  let state = initialState;
  for (const action of actions) {
    state = settle(
      action === "start"
        ? sendStart(scenario, state)
        : "press" in action
          ? pressButton(scenario, state, action.press[0], action.press[1])
          : sendText(scenario, state, action.text),
    );
  }
  const log = state.messages.flatMap((m): Entry[] => {
    if (m.from === "bot") return [{ text: m.text, buttons: (m.buttons ?? []).map((row) => row.map((b) => b.label)) }];
    if (m.from === "system" && m.text === "Бот сейчас не ждёт сообщений") return [{ text: m.text, buttons: [] }];
    const notify = m.from === "system" && /^Уведомление в чат (\S+): ([\s\S]*)$/.exec(m.text);
    return notify ? [{ notify: notify[1]!, text: notify[2]! }] : [];
  });
  return { log, variables: state.variables };
}

const features: BotScenario = {
  schemaVersion: 1,
  name: "features",
  startBlockId: "start",
  blocks: {
    start: { type: "start", command: "/start", nextBlockId: "init" },
    init: { type: "setVariable", variableName: "n", operation: "set", value: "0", nextBlockId: "loop" },
    loop: { type: "setVariable", variableName: "n", operation: "add", value: "0,7", nextBlockId: "check" },
    check: {
      type: "condition", match: "all",
      rules: [{ variableName: "n", operator: "lessThan", value: "3" }],
      trueBlockId: "loop", falseBlockId: "menu",
    },
    menu: {
      type: "message", text: "Привет, {{first_name}} (@{{username}}, {{user_id}})! n={{n}} x4={{n*4}}",
      buttons: [[
        { id: "pick", label: "Выбрать {{n}}", nextBlockId: "ask", save: { variableName: "choice", value: "a-{{n}}" } },
        { id: "site", label: "Сайт", nextBlockId: "", url: "https://example.com" },
      ]],
    },
    ask: { type: "input", question: "Почта?", variableName: "mail", validation: { kind: "email", errorText: "bad mail" }, nextBlockId: "age" },
    age: { type: "input", question: "Возраст?", variableName: "age", validation: { kind: "integer", errorText: "range", min: 18, max: 99 }, nextBlockId: "phone" },
    phone: { type: "input", question: "Телефон?", variableName: "phone", validation: { kind: "phone", errorText: "bad phone" }, nextBlockId: "any" },
    any: {
      type: "condition", match: "any",
      rules: [
        { variableName: "choice", operator: "startsWith", value: "B" },
        { variableName: "age", operator: "greaterOrEqual", value: "{{n}}" },
        { variableName: "ghost", operator: "isEmpty", value: "" },
      ],
      trueBlockId: "alert", falseBlockId: "menu",
    },
    alert: { type: "notify", chatId: "42", text: "{{mail}} {{choice}} {{phone}}", nextBlockId: "div" },
    div: { type: "setVariable", variableName: "avg", operation: "divide", value: "3", nextBlockId: "avg_ok" },
    avg_ok: { type: "setVariable", variableName: "avg", operation: "append", value: " шт", nextBlockId: "done" },
    done: { type: "message", text: "Готово: {{choice}}, avg={{avg}}, n={{n}}" },
    help: { type: "command", command: "/help", nextBlockId: "helptext" },
    helptext: { type: "message", text: "Справка для {{first_name}}" },
  },
};

const featureActions: Action[] = [
  "start",
  { press: ["menu", "site"] },
  { press: ["menu", "pick"] },
  { text: "не почта" },
  { text: "/help" },
  { text: "эхо без вопроса" },
  { press: ["menu", "pick"] },
  { text: "A@b.ru" },
  { text: "17" },
  { text: "100" },
  { text: "18,0" },
  { text: "18" },
  { text: "abc" },
  { text: "+7 (900) 123-45-67" },
  { text: "ещё" },
];

const shopActions: Action[] = [
  "start",
  { press: ["menu", "pizza"] },
  { press: ["added_pizza", "cart"] },
  { press: ["menu", "salad"] },
  { press: ["cart", "order"] },
  { text: "Аня" },
  { text: "12" },
  { text: "+7 900 123-45-67" },
  { text: "/cart" },
  { text: "/menu" },
  { press: ["menu", "pizza"] },
  { text: "привет" },
];

describe.skipIf(!hasPython)("bot.py ведёт себя как превью", () => {
  it.each([
    ["все новые возможности", features, featureActions],
    ["шаблон «Магазин с корзиной»", TEMPLATES.find((t) => t.title === "Магазин с корзиной")!.scenario, shopActions],
  ] as const)("%s", (_name, scenario, actions) => {
    const python = runPython(scenario, [...actions]);
    const engine = runEngine(scenario, [...actions]);
    expect(python.log.length).toBeGreaterThan(5);
    expect(python.log).toEqual(engine.log);
    expect(python.variables).toEqual(engine.variables);
  });
});
