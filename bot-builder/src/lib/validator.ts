import type { Block, BlockId, BotScenario } from "../schema";
import { getTargets } from "./blocks";
import { COMMAND_PATTERN } from "./parseScenario";
import { collectVariables, parseTemplate, SYSTEM_VARIABLES, VARIABLE_NAME_PATTERN } from "./variables";

const NO_VALUE = new Set(["isEmpty", "isNotEmpty"]);
const CHAT_ID = /^(-?[0-9]{1,20}|@[A-Za-z][A-Za-z0-9_]{3,31})$/;
const isSystem = (name: string) => (SYSTEM_VARIABLES as readonly string[]).includes(name);

/** Предупреждения по блокам. Они не мешают редактированию и экспорту. */
export type Issues = Record<BlockId, string[]>;

/** Бот проходит такой блок сразу, не дожидаясь пользователя. */
function isAutomatic(block: Block): boolean {
  return block.type !== "input" && (block.type !== "message" || !block.buttons);
}

/** Точки входа: /start и все команды. */
function entryPoints(scenario: BotScenario): BlockId[] {
  return Object.entries(scenario.blocks).flatMap(([id, b]) => (b.type === "start" || b.type === "command" ? [id] : []));
}

function reachable(scenario: BotScenario, from: BlockId[]): Set<BlockId> {
  const seen = new Set<BlockId>();
  const queue = [...from];
  while (queue.length) {
    const id = queue.pop()!;
    const block = scenario.blocks[id];
    if (!block || seen.has(id)) continue;
    seen.add(id);
    queue.push(...getTargets(block));
  }
  return seen;
}

/**
 * Цикл из одних автоматических блоков. Если в нём есть условие, он может
 * закончиться (счётчик), поэтому предупреждаем только о цикле без условий.
 */
function isAutoLoop(scenario: BotScenario, start: BlockId): boolean {
  const seen = new Set<BlockId>();
  const queue = getTargets(scenario.blocks[start]!);
  while (queue.length) {
    const id = queue.pop()!;
    const block = scenario.blocks[id];
    if (!block || !isAutomatic(block) || block.type === "condition") continue;
    if (id === start) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    queue.push(...getTargets(block));
  }
  return false;
}

/** Переходы, которые пользователь конструктора забыл выбрать. */
function missingTargets(block: Block): string[] {
  switch (block.type) {
    case "start":
    case "command":
    case "input":
    case "setVariable":
    case "notify":
      return block.nextBlockId ? [] : ["Не выбран следующий шаг"];
    case "condition":
      return [
        ...(block.trueBlockId ? [] : ["Не выбран шаг для ветки «да»"]),
        ...(block.falseBlockId ? [] : ["Не выбран шаг для ветки «нет»"]),
      ];
    case "message":
      if (block.buttons) {
        return block.buttons
          .flat()
          .filter((b) => b.url === undefined && !b.nextBlockId)
          .map((b) => `У кнопки «${b.label}» не выбран следующий шаг`);
      }
      return block.nextBlockId ? [] : ["Блок никуда не ведёт: сценарий здесь закончится"];
  }
}

export function validateScenario(scenario: BotScenario): Issues {
  const variables = new Set(collectVariables(scenario));
  const live = reachable(scenario, entryPoints(scenario));
  const issues: Issues = {};
  const commandCount = new Map<string, number>();
  for (const b of Object.values(scenario.blocks)) {
    if (b.type === "command") commandCount.set(b.command, (commandCount.get(b.command) ?? 0) + 1);
  }

  for (const [id, block] of Object.entries(scenario.blocks)) {
    const found = missingTargets(block);
    const checkTemplate = (template: string) => {
      for (const s of parseTemplate(template)) {
        if (s.kind === "variable" && !variables.has(s.name)) {
          found.push(`Используется несуществующая переменная {{${s.name}}}`);
        }
      }
    };

    if (block.type === "message") {
      const text = block.text ?? "";
      if (!text.trim() && !block.imageUrl) found.push("Пустое сообщение");
      const limit = block.imageUrl ? 1024 : 4096;
      if (text.length > limit) found.push(`Текст длиннее ${limit} символов`);
      if (block.imageUrl && !/^https?:\/\/\S+$/.test(block.imageUrl)) {
        found.push("Ссылка на картинку должна начинаться с http(s)://");
      }
      checkTemplate(text);
      for (const button of block.buttons?.flat() ?? []) {
        if (!button.label.trim()) found.push("У кнопки нет названия");
        checkTemplate(button.label);
        if (button.url !== undefined && !/^(https?|tg):\/\/\S+$/.test(button.url)) {
          found.push(`У кнопки «${button.label}» ссылка должна начинаться с http(s)://`);
        }
        if (button.save) {
          const name = button.save.variableName;
          if (!VARIABLE_NAME_PATTERN.test(name)) found.push(`У кнопки «${button.label}»: неверное имя переменной`);
          else if (isSystem(name)) found.push(`Имя «${name}» зарезервировано ботом`);
          checkTemplate(button.save.value);
        }
      }
    } else if (block.type === "input") {
      if (!block.question.trim()) found.push("Пустой вопрос");
      if (!VARIABLE_NAME_PATTERN.test(block.variableName)) {
        found.push("Имя переменной: латиница, цифры и _, не с цифры");
      } else if (isSystem(block.variableName)) {
        found.push(`Имя «${block.variableName}» зарезервировано ботом`);
      }
      const v = block.validation;
      if (v && (v.kind === "number" || v.kind === "integer") && v.min !== undefined && v.max !== undefined && v.min > v.max) {
        found.push("Минимум больше максимума");
      }
      checkTemplate(block.question);
    } else if (block.type === "condition") {
      if (!block.rules.length) found.push("Нет ни одного правила");
      for (const rule of block.rules) {
        if (!rule.variableName) found.push("Не выбрана переменная для проверки");
        else if (!variables.has(rule.variableName)) {
          found.push(`Используется несуществующая переменная «${rule.variableName}»`);
        }
        if (!NO_VALUE.has(rule.operator)) {
          checkTemplate(rule.value);
          if (!rule.value.trim() && !/(equals|contains|startsWith)/i.test(rule.operator)) found.push("Не указано значение для сравнения");
        }
      }
    } else if (block.type === "setVariable") {
      if (!VARIABLE_NAME_PATTERN.test(block.variableName)) {
        found.push("Имя переменной: латиница, цифры и _, не с цифры");
      } else if (isSystem(block.variableName)) {
        found.push(`Имя «${block.variableName}» зарезервировано ботом`);
      }
      if (!["set", "append"].includes(block.operation) && !block.value.trim()) found.push("Не указано число для операции");
      checkTemplate(block.value);
    } else if (block.type === "notify") {
      if (!CHAT_ID.test(block.chatId.trim())) found.push("Укажите ID чата (число) или @канал");
      if (!block.text.trim()) found.push("Пустое уведомление");
      if (block.text.length > 4096) found.push("Текст длиннее 4096 символов");
      checkTemplate(block.text);
    } else if (block.type === "command") {
      if (!COMMAND_PATTERN.test(block.command) || block.command === "/start") {
        found.push("Команда: /слово из строчных латинских букв, цифр и _ (не /start)");
      } else if (commandCount.get(block.command)! > 1) {
        found.push(`Команда ${block.command} уже используется в другом блоке`);
      }
    }

    if (!live.has(id)) found.push("Блок недостижим от старта");
    if (isAutomatic(block) && isAutoLoop(scenario, id)) {
      found.push("Бесконечный цикл без ожидания пользователя");
    }
    if (found.length) issues[id] = [...new Set(found)];
  }
  return issues;
}
