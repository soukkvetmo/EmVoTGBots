/** Чистый интерпретатор сценария: без React и таймеров. */
import type {
  BlockId,
  BotScenario,
  ConditionBlock,
  InputValidation,
  Rule,
  SetVariableBlock,
} from "../schema";
import { formatNumber, interpolate, toNumber } from "./variables";

/** Защита от бесконечных циклов: столько блоков подряд без участия пользователя. */
export const MAX_AUTO_STEPS = 100;

/** Что видит бот про «пользователя» в превью. В Telegram это данные отправителя. */
export const PREVIEW_USER = { user_id: "100000001", first_name: "Вы", username: "you" } as const;

/** Переменные с учётом системных: те всегда перекрывают пользовательские. */
export const scope = (variables: Record<string, string>): Record<string, string> => ({
  ...variables,
  ...PREVIEW_USER,
});

export type ChatMessage =
  | { from: "user"; text: string }
  | { from: "system"; text: string }
  | {
      from: "bot";
      text: string;
      imageUrl?: string;
      blockId: BlockId;
      buttons?: { id: string; label: string; url?: string }[][];
    };

/** То, что бот сделает на следующем шаге. */
export type Pending =
  | { kind: "block"; id: BlockId }
  | { kind: "error"; text: string };

export interface BotState {
  messages: ChatMessage[];
  variables: Record<string, string>;
  pending: Pending | null;
  /** Блок input, ответ на который ждёт бот. */
  awaiting: BlockId | null;
  /** Автопереходы подряд, без участия пользователя. */
  autoSteps: number;
}

export const initialState: BotState = {
  messages: [],
  variables: {},
  pending: null,
  awaiting: null,
  autoSteps: 0,
};

const say = (state: BotState, message: ChatMessage): BotState => ({
  ...state,
  messages: [...state.messages, message],
});

const system = (state: BotState, text: string): BotState =>
  say({ ...state, pending: null }, { from: "system", text });

const findBlock = (scenario: BotScenario, id: BlockId) =>
  Object.hasOwn(scenario.blocks, id) ? scenario.blocks[id] : undefined;

/** Переход по действию пользователя: счётчик автопереходов обнуляется. */
function jump(state: BotState, id: BlockId): BotState {
  if (!id) return system({ ...state, awaiting: null }, "Следующий шаг не выбран");
  return { ...state, awaiting: null, autoSteps: 0, pending: { kind: "block", id } };
}

function autoJump(state: BotState, id: BlockId): BotState {
  if (!id) return system(state, "Следующий шаг не выбран");
  if (state.autoSteps >= MAX_AUTO_STEPS) {
    return system(state, `Остановлено: ${MAX_AUTO_STEPS} автопереходов подряд. Похоже на бесконечный цикл.`);
  }
  return { ...state, autoSteps: state.autoSteps + 1, pending: { kind: "block", id } };
}

const NEGATIVE = new Set<Rule["operator"]>(["notEquals", "notContains", "isEmpty"]);

export function evaluateRule(rule: Rule, variables: Record<string, string>): boolean {
  if (!Object.hasOwn(variables, rule.variableName)) return NEGATIVE.has(rule.operator);
  const actual = variables[rule.variableName]!.trim();
  const expected = interpolate(rule.value, variables).trim();
  switch (rule.operator) {
    case "isEmpty":
      return actual === "";
    case "isNotEmpty":
      return actual !== "";
    case "greaterThan":
    case "greaterOrEqual":
    case "lessThan":
    case "lessOrEqual": {
      const a = toNumber(actual);
      const b = toNumber(expected);
      if (a === null || b === null) return false;
      return rule.operator === "greaterThan" ? a > b : rule.operator === "greaterOrEqual" ? a >= b : rule.operator === "lessThan" ? a < b : a <= b;
    }
    default: {
      const a = actual.toLowerCase();
      const b = expected.toLowerCase();
      switch (rule.operator) {
        case "equals":
          return a === b;
        case "notEquals":
          return a !== b;
        case "contains":
          return a.includes(b);
        case "notContains":
          return !a.includes(b);
        default:
          return a.startsWith(b);
      }
    }
  }
}

export function evaluate(block: ConditionBlock, variables: Record<string, string>): boolean {
  const test = (rule: Rule) => evaluateRule(rule, variables);
  return block.match === "any" ? block.rules.some(test) : block.rules.every(test);
}

/** Новое значение переменной или null, если блок ничего не меняет. */
export function computeSet(block: SetVariableBlock, variables: Record<string, string>): string | null {
  const operand = interpolate(block.value, variables);
  switch (block.operation) {
    case "set":
      return operand;
    case "append":
      return (variables[block.variableName] ?? "") + operand;
  }
  const current = Object.hasOwn(variables, block.variableName) ? toNumber(variables[block.variableName]!) : 0;
  const other = toNumber(operand);
  if (current === null || other === null) return null;
  if (block.operation === "divide" && other === 0) return null;
  const result =
    block.operation === "add" ? current + other
    : block.operation === "subtract" ? current - other
    : block.operation === "multiply" ? current * other
    : current / other;
  return formatNumber(result);
}

export const EMAIL = /^[^ \t\r\n@]+@[^ \t\r\n@]+\.[^ \t\r\n@]+$/;
export const PHONE = /^\+?[0-9][0-9 ().-]{5,18}[0-9]$/;

/** null, если ответ не проходит проверку. */
function normalize(answer: string, validation?: InputValidation): string | null {
  const value = answer.trim();
  if (!validation || validation.kind === "text") return value;
  if (validation.kind === "email") return EMAIL.test(value) ? value : null;
  if (validation.kind === "phone") return PHONE.test(value) ? value : null;
  const pattern = validation.kind === "integer" ? /^-?\d+$/ : /^-?\d+([.,]\d+)?$/;
  if (!pattern.test(value)) return null;
  const normalized = value.replace(",", ".");
  const n = Number(normalized);
  if (validation.min !== undefined && n < validation.min) return null;
  if (validation.max !== undefined && n > validation.max) return null;
  return normalized;
}

/** Выполняет один запланированный шаг. */
export function step(scenario: BotScenario, state: BotState): BotState {
  const { pending } = state;
  if (!pending) return state;
  const idle: BotState = { ...state, pending: null };

  if (pending.kind === "error") {
    return say(idle, { from: "bot", blockId: state.awaiting ?? "", text: pending.text });
  }

  const block = findBlock(scenario, pending.id);
  if (!block) return system(state, "Этот шаг удалён из сценария");
  const vars = scope(state.variables);

  switch (block.type) {
    case "start":
    case "command":
      return autoJump(idle, block.nextBlockId);
    case "condition":
      return autoJump(idle, evaluate(block, vars) ? block.trueBlockId : block.falseBlockId);
    case "setVariable": {
      const value = computeSet(block, vars);
      const next = value === null ? idle : { ...idle, variables: { ...idle.variables, [block.variableName]: value } };
      return autoJump(next, block.nextBlockId);
    }
    case "notify": {
      const text = interpolate(block.text, vars).slice(0, 4096);
      return autoJump(say(idle, { from: "system", text: `Уведомление в чат ${block.chatId || "?"}: ${text}` }), block.nextBlockId);
    }
    case "input":
      return say(
        { ...idle, awaiting: pending.id },
        { from: "bot", blockId: pending.id, text: interpolate(block.question, vars) },
      );
    case "message": {
      const next = say(idle, {
        from: "bot",
        blockId: pending.id,
        text: interpolate(block.text ?? "", vars),
        imageUrl: block.imageUrl,
        buttons: block.buttons?.map((row) =>
          row.map((b) => ({
            id: b.id,
            label: interpolate(b.label, vars),
            ...(b.url !== undefined && { url: b.url }),
          })),
        ),
      });
      return block.nextBlockId ? autoJump(next, block.nextBlockId) : next;
    }
  }
}

/** true, если шаг покажет что-то в чате и перед ним нужна пауза. */
export function isVisible(scenario: BotScenario, pending: Pending): boolean {
  if (pending.kind === "error") return true;
  const type = findBlock(scenario, pending.id)?.type;
  return type === "message" || type === "input";
}

/** Команда /start. История и переменные сохраняются. */
export function sendStart(scenario: BotScenario, state: BotState): BotState {
  return jump(say(state, { from: "user", text: "/start" }), scenario.startBlockId);
}

/** "/help", "/help@bot аргументы" -> "/help"; иначе null. */
const commandOf = (text: string): string | null => /^(\/[a-z0-9_]+)(?:@\S+)?(?:\s|$)/.exec(text.trim())?.[1] ?? null;

export function sendText(scenario: BotScenario, state: BotState, text: string): BotState {
  if (!text.trim()) return state;
  const command = commandOf(text);
  if (command === "/start") return sendStart(scenario, state);
  const entry = command && Object.entries(scenario.blocks).find(([, b]) => b.type === "command" && b.command === command);
  if (entry) return jump(say(state, { from: "user", text }), entry[0]);

  const next = say(state, { from: "user", text });
  const block = state.awaiting ? findBlock(scenario, state.awaiting) : undefined;
  if (block?.type !== "input") {
    return say({ ...next, awaiting: null }, { from: "system", text: "Бот сейчас не ждёт сообщений" });
  }

  const value = normalize(text, block.validation);
  if (value === null) {
    const errorText = block.validation && "errorText" in block.validation ? block.validation.errorText : "";
    return { ...next, pending: { kind: "error", text: errorText || "Неверный формат ответа" } };
  }
  return jump(
    { ...next, variables: { ...next.variables, [block.variableName]: value } },
    block.nextBlockId,
  );
}

/** Как в Telegram, кнопки старых сообщений тоже нажимаются. */
export function pressButton(
  scenario: BotScenario,
  state: BotState,
  blockId: BlockId,
  buttonId: string,
): BotState {
  const block = findBlock(scenario, blockId);
  const button =
    block?.type === "message" ? block.buttons?.flat().find((b) => b.id === buttonId) : undefined;
  if (!button || button.url !== undefined) {
    return system(state, "Этой кнопки больше нет в сценарии");
  }
  const variables = button.save
    ? { ...state.variables, [button.save.variableName]: interpolate(button.save.value, scope(state.variables)) }
    : state.variables;
  return jump({ ...state, variables }, button.nextBlockId);
}
