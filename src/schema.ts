/**
 * Схема сценария Telegram-бота. Версия 1.
 * Сценарий — это граф: блоки (узлы) и ссылки между ними по BlockId (рёбра).
 */

/** Уникальный ID блока. Только [a-zA-Z0-9_-], до 24 символов (см. InlineButton). */
export type BlockId = string;

/** Имя переменной: [a-zA-Z_][a-zA-Z0-9_]*. В текстах подставляется как {{name}}. */
export type VariableName = string;

export interface BotScenario {
  schemaVersion: 1;
  name: string;
  /** Точка входа. Должна ссылаться на блок типа "start". */
  startBlockId: BlockId;
  /** Ключ объекта и есть ID блока, поэтому дубликаты невозможны. */
  blocks: Record<BlockId, Block>;
}

export type Block =
  | StartBlock
  | CommandBlock
  | MessageBlock
  | InputBlock
  | ConditionBlock
  | SetVariableBlock
  | NotifyBlock;
export type BlockType = Block["type"];

interface BaseBlock {
  /** Подпись в редакторе, пользователь бота её не видит. */
  title?: string;
  /** Координаты на холсте конструктора. */
  position?: { x: number; y: number };
}

// ---------- start ----------

export interface StartBlock extends BaseBlock {
  type: "start";
  command: "/start";
  nextBlockId: BlockId;
}

// ---------- command ----------

/**
 * Дополнительная точка входа: /help, /menu и т. п. Работает в любой момент
 * разговора, в том числе прерывает вопрос, на который бот ждёт ответ.
 * Переменные пользователя при этом сохраняются.
 */
export interface CommandBlock extends BaseBlock {
  type: "command";
  /** Строчные латинские буквы, цифры и _, до 32 символов, с "/". Не "/start". */
  command: string;
  nextBlockId: BlockId;
}

// ---------- message ----------

/** Нужен текст, картинка или и то и другое. */
export type MessageContent =
  | { text: string; imageUrl?: string }
  | { text?: string; imageUrl: string };

export interface InlineButton {
  /**
   * ID кнопки, уникальный внутри блока, до 24 символов.
   * callback_data = `${blockId}:${buttonId}` укладывается в лимит Telegram 64 байта.
   */
  id: string;
  label: string;
  nextBlockId: BlockId;
  /**
   * Кнопка-ссылка: открывает адрес и ничего не отправляет боту.
   * Тогда nextBlockId и save не используются (nextBlockId остаётся "").
   */
  url?: string;
  /** При нажатии записать значение (шаблон с {{переменными}}) в переменную до перехода. */
  save?: { variableName: VariableName; value: string };
}

/** Внешний массив — ряды клавиатуры, внутренний — кнопки в ряду. */
export type InlineKeyboard = InlineButton[][];

/**
 * Либо кнопки (бот ждёт нажатия), либо автопереход,
 * либо ничего (конец ветки).
 */
export type MessageTransition =
  | { buttons: InlineKeyboard; nextBlockId?: never }
  | { buttons?: never; nextBlockId?: BlockId };

/**
 * Лимиты Telegram: текст до 4096 символов,
 * подпись к картинке до 1024.
 */
export type MessageBlock = BaseBlock &
  MessageContent &
  MessageTransition & {
    type: "message";
  };

// ---------- input ----------

export type InputValidation =
  | { kind: "text" }
  /** min и max включительно. */
  | { kind: "number"; errorText: string; min?: number; max?: number }
  | { kind: "integer"; errorText: string; min?: number; max?: number }
  | { kind: "email"; errorText: string }
  | { kind: "phone"; errorText: string };

export interface InputBlock extends BaseBlock {
  type: "input";
  question: string;
  variableName: VariableName;
  /** По умолчанию { kind: "text" }. При ошибке бот шлёт errorText и ждёт снова. */
  validation?: InputValidation;
  nextBlockId: BlockId;
}

// ---------- condition ----------

export type ConditionOperator =
  | "equals"
  | "notEquals"
  | "contains"
  | "notContains"
  | "startsWith"
  | "greaterThan"
  | "greaterOrEqual"
  | "lessThan"
  | "lessOrEqual"
  | "isEmpty"
  | "isNotEmpty";

/**
 * Одно правило. Текстовые операторы не учитывают регистр и крайние пробелы,
 * числовые приводят обе стороны к числу (иначе false).
 * value — шаблон: можно сравнивать с другой переменной через {{name}}.
 * Если переменной ещё нет, «положительные» операторы дают false,
 * а notEquals, notContains и isEmpty — true.
 */
export interface Rule {
  variableName: VariableName;
  operator: ConditionOperator;
  value: string;
}

export interface ConditionBlock extends BaseBlock {
  type: "condition";
  /** all — И (все правила), any — ИЛИ (хотя бы одно). */
  match: "all" | "any";
  rules: Rule[];
  trueBlockId: BlockId;
  falseBlockId: BlockId;
}

// ---------- setVariable ----------

/**
 * Числовые операции: если переменной нет, она считается 0; если значение или
 * операнд не число (или деление на 0), переменная не меняется.
 * Результат округляется до сотых.
 */
export type SetOperation = "set" | "add" | "subtract" | "multiply" | "divide" | "append";

export interface SetVariableBlock extends BaseBlock {
  type: "setVariable";
  variableName: VariableName;
  operation: SetOperation;
  /** Шаблон с {{переменными}}. */
  value: string;
  nextBlockId: BlockId;
}

// ---------- notify ----------

/** Отправляет сообщение другому чату (например, админу) и идёт дальше. */
export interface NotifyBlock extends BaseBlock {
  type: "notify";
  /** Числовой ID чата или @канал. */
  chatId: string;
  text: string;
  nextBlockId: BlockId;
}
