import type {
  Block,
  BotScenario,
  ConditionOperator,
  InlineKeyboard,
  InputValidation,
  Rule,
  SetOperation,
} from "../schema";
import { getTargets } from "./blocks";

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,24}$/;
const RESERVED = new Set(["__proto__", "constructor", "prototype"]);
export const COMMAND_PATTERN = /^\/[a-z][a-z0-9_]{0,31}$/;
const OPERATORS: ConditionOperator[] = [
  "equals", "notEquals", "contains", "notContains", "startsWith",
  "greaterThan", "greaterOrEqual", "lessThan", "lessOrEqual", "isEmpty", "isNotEmpty",
];
const SET_OPERATIONS: SetOperation[] = ["set", "add", "subtract", "multiply", "divide", "append"];

type Obj = Record<string, unknown>;

function fail(path: string, expected: string): never {
  throw new Error(`${path}: ожидается ${expected}`);
}

function obj(v: unknown, path: string): Obj {
  if (typeof v !== "object" || v === null || Array.isArray(v)) fail(path, "объект");
  return v as Obj;
}

function str(v: unknown, path: string): string {
  if (typeof v !== "string") fail(path, "строка");
  return v;
}

function id(v: unknown, path: string): string {
  const s = str(v, path);
  if (!ID_PATTERN.test(s) || RESERVED.has(s)) fail(path, "ID из a-z, 0-9, _ и - (до 24)");
  return s;
}

/** Ссылка на блок: ID или "" (не выбрано). */
function ref(v: unknown, path: string): string {
  return v === "" ? "" : id(v, path);
}

function keyboard(v: unknown, path: string): InlineKeyboard {
  if (!Array.isArray(v)) fail(path, "массив рядов");
  const seen = new Set<string>();
  return v.map((row: unknown, r) => {
    if (!Array.isArray(row)) fail(`${path}[${r}]`, "массив кнопок");
    return row.map((raw: unknown, i) => {
      const p = `${path}[${r}][${i}]`;
      const b = obj(raw, p);
      const buttonId = id(b.id, `${p}.id`);
      if (seen.has(buttonId)) fail(`${p}.id`, "уникальный ID в блоке");
      seen.add(buttonId);
      const base = { id: buttonId, label: str(b.label, `${p}.label`) };
      if (b.url !== undefined) {
        // Кнопка-ссылка никуда не переходит.
        return { ...base, nextBlockId: "", url: str(b.url, `${p}.url`) };
      }
      const save =
        b.save === undefined
          ? undefined
          : { variableName: str(obj(b.save, `${p}.save`).variableName, `${p}.save.variableName`), value: str(obj(b.save, `${p}.save`).value, `${p}.save.value`) };
      return { ...base, nextBlockId: ref(b.nextBlockId, `${p}.nextBlockId`), ...(save && { save }) };
    });
  });
}

function validation(v: unknown, path: string): InputValidation {
  const o = obj(v, path);
  if (o.kind === "text") return { kind: "text" };
  if (o.kind === "email" || o.kind === "phone") {
    return { kind: o.kind, errorText: str(o.errorText, `${path}.errorText`) };
  }
  if (o.kind === "number" || o.kind === "integer") {
    const limit = (key: "min" | "max") => {
      if (o[key] === undefined) return {};
      if (typeof o[key] !== "number" || !Number.isFinite(o[key])) fail(`${path}.${key}`, "число");
      return { [key]: o[key] as number };
    };
    return { kind: o.kind, errorText: str(o.errorText, `${path}.errorText`), ...limit("min"), ...limit("max") };
  }
  return fail(`${path}.kind`, "text, number, integer, email или phone");
}

function rule(v: unknown, path: string): Rule {
  const o = obj(v, path);
  if (!OPERATORS.includes(o.operator as ConditionOperator)) fail(`${path}.operator`, OPERATORS.join(", "));
  return {
    variableName: str(o.variableName, `${path}.variableName`),
    operator: o.operator as ConditionOperator,
    value: o.value === undefined ? "" : str(o.value, `${path}.value`),
  };
}

/** Сценарии первой версии хранили одно правило прямо в блоке: operator, value, variableName. */
function conditionRules(o: Obj, path: string): { match: "all" | "any"; rules: Rule[] } {
  if (o.rules === undefined) {
    const legacyValue = typeof o.value === "number" ? String(o.value) : o.value;
    return { match: "all", rules: [rule({ variableName: o.variableName, operator: o.operator, value: legacyValue }, path)] };
  }
  if (!Array.isArray(o.rules)) fail(`${path}.rules`, "массив правил");
  if (o.match !== "all" && o.match !== "any") fail(`${path}.match`, "all или any");
  return { match: o.match, rules: o.rules.map((r: unknown, i) => rule(r, `${path}.rules[${i}]`)) };
}

function block(raw: unknown, path: string): Block {
  const o = obj(raw, path);
  const base: { title?: string; position?: { x: number; y: number } } = {};
  if (o.title !== undefined) base.title = str(o.title, `${path}.title`);
  if (o.position !== undefined) {
    const { x, y } = obj(o.position, `${path}.position`);
    if (typeof x !== "number" || typeof y !== "number") fail(`${path}.position`, "{ x, y }");
    base.position = { x, y };
  }

  switch (o.type) {
    case "start":
      if (o.command !== "/start") fail(`${path}.command`, '"/start"');
      return {
        ...base,
        type: "start",
        command: "/start",
        nextBlockId: ref(o.nextBlockId, `${path}.nextBlockId`),
      };
    case "command":
      if (typeof o.command !== "string" || !COMMAND_PATTERN.test(o.command) || o.command === "/start") {
        fail(`${path}.command`, "команда вида /help (строчные латинские буквы, цифры, _), не /start");
      }
      return { ...base, type: "command", command: o.command, nextBlockId: ref(o.nextBlockId, `${path}.nextBlockId`) };
    case "setVariable":
      if (!SET_OPERATIONS.includes(o.operation as SetOperation)) fail(`${path}.operation`, SET_OPERATIONS.join(", "));
      return {
        ...base,
        type: "setVariable",
        variableName: str(o.variableName, `${path}.variableName`),
        operation: o.operation as SetOperation,
        value: str(o.value, `${path}.value`),
        nextBlockId: ref(o.nextBlockId, `${path}.nextBlockId`),
      };
    case "notify":
      return {
        ...base,
        type: "notify",
        chatId: str(o.chatId, `${path}.chatId`),
        text: str(o.text, `${path}.text`),
        nextBlockId: ref(o.nextBlockId, `${path}.nextBlockId`),
      };
    case "input":
      return {
        ...base,
        type: "input",
        question: str(o.question, `${path}.question`),
        variableName: str(o.variableName, `${path}.variableName`),
        ...(o.validation !== undefined && {
          validation: validation(o.validation, `${path}.validation`),
        }),
        nextBlockId: ref(o.nextBlockId, `${path}.nextBlockId`),
      };
    case "condition":
      return {
        ...base,
        type: "condition",
        ...conditionRules(o, path),
        trueBlockId: ref(o.trueBlockId, `${path}.trueBlockId`),
        falseBlockId: ref(o.falseBlockId, `${path}.falseBlockId`),
      };
    case "message": {
      const text = o.text === undefined ? undefined : str(o.text, `${path}.text`);
      const imageUrl =
        o.imageUrl === undefined ? undefined : str(o.imageUrl, `${path}.imageUrl`);
      if (text === undefined && imageUrl === undefined) fail(path, "text или imageUrl");
      if (o.buttons !== undefined && o.nextBlockId !== undefined) {
        fail(path, "только buttons или только nextBlockId");
      }
      const content =
        imageUrl === undefined
          ? { text: text! }
          : { imageUrl, ...(text !== undefined && { text }) };
      const transition =
        o.buttons !== undefined
          ? { buttons: keyboard(o.buttons, `${path}.buttons`) }
          : o.nextBlockId !== undefined
            ? { nextBlockId: ref(o.nextBlockId, `${path}.nextBlockId`) }
            : {};
      return { ...base, ...content, ...transition, type: "message" };
    }
    default:
      return fail(`${path}.type`, "start, command, message, input, condition, setVariable или notify");
  }
}

/** Проверяет чужие данные и возвращает чистую копию без лишних полей. */
export function parseScenario(data: unknown): BotScenario {
  const root = obj(data, "сценарий");
  if (root.schemaVersion !== 1) fail("schemaVersion", "1");

  const blocks: Record<string, Block> = Object.fromEntries(
    Object.entries(obj(root.blocks, "blocks")).map(([key, raw]) => [
      id(key, `blocks.${key}`),
      block(raw, `blocks.${key}`),
    ]),
  );

  const startBlockId = id(root.startBlockId, "startBlockId");
  const starts = Object.keys(blocks).filter((k) => blocks[k]!.type === "start");
  if (starts.length !== 1 || starts[0] !== startBlockId) {
    fail("startBlockId", "ссылка на единственный блок start");
  }

  const commands = Object.values(blocks).flatMap((b) => (b.type === "command" ? [b.command] : []));
  if (new Set(commands).size !== commands.length) fail("blocks", "разные команды у блоков command");

  for (const [key, b] of Object.entries(blocks)) {
    for (const target of getTargets(b)) {
      if (target && !Object.hasOwn(blocks, target)) {
        fail(`blocks.${key}`, `существующий блок вместо «${target}»`);
      }
    }
  }

  return { schemaVersion: 1, name: str(root.name, "name"), startBlockId, blocks };
}
