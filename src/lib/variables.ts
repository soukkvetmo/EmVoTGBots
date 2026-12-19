import type { BotScenario, VariableName } from "../schema";

export const VARIABLE_NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
// {{name}} или {{name*число}}
const PLACEHOLDER = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*(?:\*\s*([0-9]+(?:\.[0-9]+)?)\s*)?\}\}/g;
/** Что считается числом в условиях и умножении. */
export const NUMERIC = /^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?$/;

export type Segment =
  | { kind: "text"; value: string }
  | { kind: "variable"; name: VariableName; factor?: string };

/** Разбивает шаблон на обычный текст и подстановки. */
export function parseTemplate(template: string): Segment[] {
  // split с двумя группами: текст, имя, множитель, текст, …
  const parts: (string | undefined)[] = template.split(PLACEHOLDER);
  const segments: Segment[] = [];
  for (let i = 0; i < parts.length; i += 3) {
    if (parts[i]) segments.push({ kind: "text", value: parts[i]! });
    const name = parts[i + 1];
    if (name !== undefined) segments.push({ kind: "variable", name, factor: parts[i + 2] });
  }
  return segments;
}

/** Число из текста ("0,5" тоже подходит) или null. */
export function toNumber(value: string): number | null {
  const text = value.trim().replace(",", ".");
  return NUMERIC.test(text) ? Number(text) : null;
}

/** Округляет до сотых так же, как bot.py. null, если результат не конечное число или слишком велик. */
export function formatNumber(n: number): string | null {
  if (!(Math.abs(n) < 1e15)) return null;
  return (Math.floor(n * 100 + 0.5) / 100).toFixed(2).replace(/\.?0+$/, "");
}

function multiply(value: string, factor: string): string | null {
  const n = toNumber(value);
  return n === null ? null : formatNumber(n * Number(factor));
}

/**
 * Подставляет значения переменных. Неизвестные (и нечисловые при умножении)
 * остаются как есть.
 */
export function interpolate(
  template: string,
  values: Readonly<Record<string, string>>,
): string {
  return template.replace(PLACEHOLDER, (match, name: string, factor?: string) => {
    if (!Object.hasOwn(values, name)) return match;
    return factor === undefined ? values[name]! : (multiply(values[name]!, factor) ?? match);
  });
}

/** Задаются самим ботом при каждом сообщении, переписать их из сценария нельзя. */
export const SYSTEM_VARIABLES = ["user_id", "first_name", "username"] as const;

/** Переменные, которые сценарий где-то задаёт: вопросом, блоком «Переменная» или кнопкой. */
export function collectVariables(scenario: BotScenario): VariableName[] {
  const names = Object.values(scenario.blocks).flatMap((b): string[] => {
    if (b.type === "input" || b.type === "setVariable") return [b.variableName];
    if (b.type !== "message") return [];
    return (b.buttons ?? []).flat().flatMap((button) => (button.save ? [button.save.variableName] : []));
  });
  const own = names.filter((n) => VARIABLE_NAME_PATTERN.test(n) && !(SYSTEM_VARIABLES as readonly string[]).includes(n));
  return [...new Set([...own, ...SYSTEM_VARIABLES])];
}
