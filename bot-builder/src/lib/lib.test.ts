import { describe, expect, it } from "vitest";
import { exampleScenario } from "../data/example";
import type { BotScenario, MessageBlock } from "../schema";
import { createBlock, withButtons, withImageUrl } from "./blocks";
import { validateScenario } from "./validator";
import { parseScenario } from "./parseScenario";
import { scenarioReducer } from "./scenarioReducer";
import { interpolate } from "./variables";

const roundTrip = (s: unknown) => parseScenario(JSON.parse(JSON.stringify(s)));

describe("interpolate", () => {
  it("подставляет известные переменные и не трогает остальные", () => {
    expect(interpolate("{{a}} {{ a }} {{b}} {{toString}}", { a: "1" })).toBe("1 1 {{b}} {{toString}}");
  });
});

describe("parseScenario", () => {
  it("принимает пример и черновики новых блоков", () => {
    expect(roundTrip(exampleScenario)).toEqual(exampleScenario);
    let s = exampleScenario;
    for (const type of ["message", "input", "condition", "setVariable", "notify", "command"] as const) {
      s = scenarioReducer(s, { type: "add", id: type, block: createBlock(type) });
    }
    expect(roundTrip(s)).toEqual(s);
  });

  it("отклоняет битые ссылки и опасные ID", () => {
    const broken = structuredClone(exampleScenario);
    Object.assign(broken.blocks.start!, { nextBlockId: "nope" });
    expect(() => roundTrip(broken)).toThrow("nope");
    expect(() => parseScenario({ ...exampleScenario, blocks: JSON.parse('{"__proto__":{}}') })).toThrow("ID");
    expect(() => parseScenario({ ...exampleScenario, schemaVersion: 2 })).toThrow("schemaVersion");
  });
});

describe("reducer", () => {
  it("при удалении сбрасывает все ссылки", () => {
    const s = scenarioReducer(exampleScenario, { type: "remove", id: "ask_age" });
    expect(s.blocks.start).toMatchObject({ nextBlockId: "" });
    expect(JSON.stringify(s)).not.toContain('"ask_age"');
    expect(roundTrip(s)).toEqual(s);
  });

  it("ставит копию после оригинала и не трогает start", () => {
    const s = scenarioReducer(exampleScenario, { type: "duplicate", id: "ask_age", newId: "copy" });
    expect(Object.keys(s.blocks).slice(1, 3)).toEqual(["ask_age", "copy"]);
    expect(scenarioReducer(exampleScenario, { type: "duplicate", id: "start", newId: "x" })).toBe(exampleScenario);
    expect(scenarioReducer(exampleScenario, { type: "remove", id: "start" })).toBe(exampleScenario);
  });
});

describe("message helpers", () => {
  const block: MessageBlock = { type: "message", text: "t", nextBlockId: "a" };

  it("кнопки и автопереход не живут вместе", () => {
    const withOne = withButtons(block, [[{ id: "b", label: "B", nextBlockId: "" }]]);
    expect(withOne).not.toHaveProperty("nextBlockId");
    expect(withButtons(withOne, [[]])).not.toHaveProperty("buttons");
  });

  it("пустой URL удаляет картинку, текст остаётся строкой", () => {
    expect(withImageUrl({ type: "message", imageUrl: "x" }, "")).toEqual({ type: "message", text: "" });
  });
});

describe("lint", () => {
  it("на примере чисто, цикл из автопереходов находится", () => {
    expect(validateScenario(exampleScenario)).toEqual({});
    const loop = scenarioReducer(exampleScenario, {
      type: "update",
      id: "adult",
      block: { type: "message", text: "x", nextBlockId: "adult" },
    });
    expect(validateScenario(loop).adult).toContain("Бесконечный цикл без ожидания пользователя");
  });
});

describe("совместимость и новые проверки", () => {
  it("старое условие с одним правилом превращается в новое", () => {
    const legacy = structuredClone(exampleScenario) as unknown as { blocks: Record<string, unknown> };
    legacy.blocks.check_age = { type: "condition", variableName: "age", operator: "greaterThan", value: 17, trueBlockId: "adult", falseBlockId: "junior" };
    expect(parseScenario(legacy).blocks.check_age).toEqual(exampleScenario.blocks.check_age);
  });

  it("счётчик с условием не считается бесконечным циклом, а цикл без условий считается", () => {
    const base: BotScenario = {
      schemaVersion: 1, name: "x", startBlockId: "start",
      blocks: {
        start: { type: "start", command: "/start", nextBlockId: "inc" },
        inc: { type: "setVariable", variableName: "n", operation: "add", value: "1", nextBlockId: "chk" },
        chk: { type: "condition", match: "all", rules: [{ variableName: "n", operator: "lessThan", value: "3" }], trueBlockId: "inc", falseBlockId: "end" },
        end: { type: "message", text: "{{n}}", buttons: [[{ id: "a", label: "Ещё", nextBlockId: "inc" }]] },
      },
    };
    expect(validateScenario(base)).toEqual({});
    const bad = scenarioReducer(base, { type: "update", id: "inc", block: { type: "setVariable", variableName: "n", operation: "add", value: "1", nextBlockId: "inc" } });
    expect(validateScenario(bad).inc).toContain("Бесконечный цикл без ожидания пользователя");
  });

  it("предупреждает про команду, чат уведомления и зарезервированные имена", () => {
    const s: BotScenario = {
      schemaVersion: 1, name: "x", startBlockId: "start",
      blocks: {
        start: { type: "start", command: "/start", nextBlockId: "n" },
        n: { type: "notify", chatId: "abc", text: "t", nextBlockId: "v" },
        v: { type: "setVariable", variableName: "user_id", operation: "set", value: "1", nextBlockId: "" },
        c1: { type: "command", command: "/help", nextBlockId: "n" },
        c2: { type: "command", command: "/help", nextBlockId: "n" },
      },
    };
    const issues = validateScenario(s);
    expect(issues.n).toContain("Укажите ID чата (число) или @канал");
    expect(issues.v).toContain("Имя «user_id» зарезервировано ботом");
    expect(issues.c1).toContain("Команда /help уже используется в другом блоке");
    expect(() => parseScenario(s)).toThrow("команды");
  });
});
