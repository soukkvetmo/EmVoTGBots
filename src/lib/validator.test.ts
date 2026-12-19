import { describe, expect, it } from "vitest";
import { TEMPLATES } from "../data/templates";
import type { BotScenario } from "../schema";
import { initialState, pressButton, sendStart, sendText, step, type BotState } from "./engine";
import { exportToPython } from "./exportToPython";
import { parseScenario } from "./parseScenario";
import { validateScenario } from "./validator";
import { interpolate } from "./variables";

describe("validator", () => {
  it("называет кнопку, тупик и неизвестную переменную", () => {
    const scenario: BotScenario = {
      schemaVersion: 1,
      name: "x",
      startBlockId: "start",
      blocks: {
        start: { type: "start", command: "/start", nextBlockId: "a" },
        a: { type: "message", text: "a", buttons: [[{ id: "b", label: "Дальше", nextBlockId: "" }, { id: "c", label: "{{nope}}", nextBlockId: "end" }]] },
        end: { type: "message", text: "конец" },
      },
    };
    expect(validateScenario(scenario)).toEqual({
      a: ["У кнопки «Дальше» не выбран следующий шаг", "Используется несуществующая переменная {{nope}}"],
      end: ["Блок никуда не ведёт: сценарий здесь закончится"],
    });
  });
});

describe("шаблоны", () => {
  it.each(TEMPLATES)("$title проходит проверки и экспорт", ({ scenario }) => {
    expect(parseScenario(scenario)).toEqual(scenario);
    expect(validateScenario(scenario)).toEqual({});
    expect(() => exportToPython(scenario)).not.toThrow();
  });

  it("калькулятор считает со скидкой и без", () => {
    const { scenario } = TEMPLATES[2]!;
    const run = (s: BotState) => {
      while (s.pending) s = step(scenario, s);
      return s;
    };
    const menu = run(sendStart(scenario, initialState));
    for (const [area, total] of [["40", "200000"], ["100", "450000"]] as const) {
      const asked = run(pressButton(scenario, menu, "menu", "c"));
      expect(run(sendText(scenario, asked, area)).messages.at(-1)!.text).toContain(`= ${total} ₽`);
    }
  });
});

describe("умножение в подстановке", () => {
  it("считает, округляет и не трогает нечисловое", () => {
    expect(interpolate("{{a*3}} {{a * 0.5}} {{b*2}} {{c*2}}", { a: "0,1", b: "abc" })).toBe("0.3 0.05 {{b*2}} {{c*2}}");
  });
});
