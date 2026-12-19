import { describe, expect, it } from "vitest";
import { exampleScenario } from "../data/example";
import { exportToPython } from "./exportToPython";

describe("exportToPython", () => {
  it("не меняет вход и детерминирована", () => {
    const copy = structuredClone(exampleScenario);
    expect(exportToPython(copy)).toBe(exportToPython(exampleScenario));
    expect(copy).toEqual(exampleScenario);
  });

  it("не даёт тексту и названию превратиться в код", () => {
    const code = exportToPython({
      ...exampleScenario,
      name: 'x\nimport os; os.system("boom")',
      blocks: { start: { type: "start", command: "/start", nextBlockId: "" }, m: { type: "message", text: '"""\n\\' } },
    });
    expect(code).toContain('# Сценарий: x import os; os.system("boom")');
    expect(code).toContain('"text": "\\"\\"\\"\\n\\\\"');
  });

  it("отклоняет сценарий не по схеме", () => {
    expect(() => exportToPython({ ...exampleScenario, startBlockId: "nope" })).toThrow();
  });
});
