import type {
  Block,
  BlockId,
  BlockType,
  BotScenario,
  InlineButton,
  InlineKeyboard,
  MessageBlock,
  Rule,
} from "../schema";

export type AddableBlockType = Exclude<BlockType, "start">;

/** "" в поле *BlockId значит «переход ещё не выбран» (черновик). */
export const UNSET: BlockId = "";

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

export function createBlock(type: AddableBlockType): Block {
  switch (type) {
    case "message":
      return { type, text: "" };
    case "input":
      return { type, question: "", variableName: "answer", nextBlockId: UNSET };
    case "condition":
      return { type, match: "all", rules: [createRule()], trueBlockId: UNSET, falseBlockId: UNSET };
    case "setVariable":
      return { type, variableName: "", operation: "set", value: "", nextBlockId: UNSET };
    case "notify":
      return { type, chatId: "", text: "", nextBlockId: UNSET };
    case "command":
      return { type, command: "/help", nextBlockId: UNSET };
  }
}

export function createRule(): Rule {
  return { variableName: "", operator: "equals", value: "" };
}

export function createButton(): InlineButton {
  return { id: newId("b"), label: "Кнопка", nextBlockId: UNSET };
}

/** Меняет клавиатуру, сохраняя инвариант «кнопки или автопереход». */
export function withButtons(block: MessageBlock, rows: InlineKeyboard): MessageBlock {
  const { buttons: _buttons, nextBlockId: _next, ...rest } = block;
  const filled = rows.filter((row) => row.length > 0);
  return filled.length ? { ...rest, buttons: filled } : rest;
}

export function withNext(block: MessageBlock, nextBlockId: BlockId): MessageBlock {
  const { buttons: _buttons, nextBlockId: _next, ...rest } = block;
  return nextBlockId ? { ...rest, nextBlockId } : rest;
}

export function withImageUrl(block: MessageBlock, imageUrl: string): MessageBlock {
  const { imageUrl: _image, text = "", ...rest } = block;
  return (imageUrl ? { ...rest, text, imageUrl } : { ...rest, text }) as MessageBlock;
}

/** Переписывает все исходящие ссылки блока. */
export function mapTargets(block: Block, map: (id: BlockId) => BlockId): Block {
  switch (block.type) {
    case "start":
    case "command":
    case "input":
    case "setVariable":
    case "notify":
      return { ...block, nextBlockId: map(block.nextBlockId) };
    case "condition":
      return {
        ...block,
        trueBlockId: map(block.trueBlockId),
        falseBlockId: map(block.falseBlockId),
      };
    case "message":
      if (block.buttons) {
        return withButtons(
          block,
          block.buttons.map((row) =>
            row.map((b) => (b.url === undefined ? { ...b, nextBlockId: map(b.nextBlockId) } : b)),
          ),
        );
      }
      return block.nextBlockId ? withNext(block, map(block.nextBlockId)) : block;
  }
}

export function getTargets(block: Block): BlockId[] {
  const targets: BlockId[] = [];
  mapTargets(block, (id) => {
    targets.push(id);
    return id;
  });
  return targets;
}

const TYPE_NAMES: Record<BlockType, string> = {
  start: "Старт",
  message: "Сообщение",
  input: "Вопрос",
  condition: "Условие",
  setVariable: "Переменная",
  notify: "Уведомление",
  command: "Команда",
};

export function blockLabel(scenario: BotScenario, id: BlockId): string {
  const block = scenario.blocks[id]!;
  const number = Object.keys(scenario.blocks).indexOf(id) + 1;
  const detail =
    block.title ||
    (block.type === "start" || block.type === "command"
      ? block.command
      : block.type === "message"
        ? block.text
        : block.type === "input"
          ? block.question
          : block.type === "setVariable"
            ? block.variableName
            : block.type === "notify"
              ? block.text
              : block.rules[0]?.variableName);
  const short = detail && detail.length > 28 ? `${detail.slice(0, 28)}…` : detail;
  return `${number}. ${TYPE_NAMES[block.type]}${short ? ` · ${short}` : ""}`;
}
