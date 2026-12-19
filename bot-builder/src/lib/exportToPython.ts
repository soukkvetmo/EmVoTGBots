/**
 * Генератор bot.py (aiogram 3) из сценария. Чистая функция: без DOM и сети.
 * Поведение повторяет lib/engine.ts — меняя одно, меняйте и другое.
 */
import type { BotScenario } from "../schema";
import { parseScenario } from "./parseScenario";

/** Значение JSON -> литерал Python. Строки JSON.stringify — валидные строки Python. */
function toPython(value: unknown, indent = ""): string {
  if (value === null || value === undefined) return "None";
  if (typeof value === "boolean") return value ? "True" : "False";
  if (typeof value !== "object") return JSON.stringify(value);

  const inner = `${indent}    `;
  const isArray = Array.isArray(value);
  const items = isArray
    ? value.map((v) => toPython(v, inner))
    : Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => `${JSON.stringify(k)}: ${toPython(v, inner)}`);
  const [open, close] = isArray ? ["[", "]"] : ["{", "}"];
  if (!items.length) return open + close;
  return `${open}\n${items.map((item) => `${inner}${item},\n`).join("")}${indent}${close}`;
}

const HEADER = String.raw`#!/usr/bin/env python3
"""
Telegram-бот, созданный в конструкторе. Нужен Python 3.11+.

    pip install aiogram
    python bot.py

Переменные пользователей сохраняются в файле bot_data.json рядом с bot.py
(другое место: переменная окружения BOT_DATA), поэтому переживают перезапуск.
"""
import asyncio
import json
import logging
import math
import os
import re
import sys

from aiogram import Bot, Dispatcher, F, Router
from aiogram.exceptions import TelegramBadRequest
from aiogram.filters import Command, CommandObject, CommandStart, StateFilter
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.fsm.storage.memory import MemoryStorage, SimpleEventIsolation
from aiogram.types import CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message

# ==================================================================
#  ВСТАВЬТЕ ТОКЕН СЮДА (получить у @BotFather командой /newbot),
#  между кавычками вместо слова PASTE_YOUR_TOKEN_HERE.
#  Либо задайте переменную окружения BOT_TOKEN.
#  Никому не показывайте токен и не выкладывайте файл с ним.
# ==================================================================
BOT_TOKEN = os.getenv("BOT_TOKEN") or "PASTE_YOUR_TOKEN_HERE"
`;

const RUNTIME = String.raw`
MAX_AUTO_STEPS = 100  # защита от бесконечных циклов
REPLY_DELAY = 0.3     # пауза перед репликой бота, секунды
DATA_FILE = os.getenv("BOT_DATA") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "bot_data.json")
PLACEHOLDER = re.compile(r"\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*(?:\*\s*([0-9]+(?:\.[0-9]+)?)\s*)?\}\}")
INTEGER = re.compile(r"-?[0-9]+")
NUMBER = re.compile(r"-?[0-9]+([.,][0-9]+)?")
EMAIL = re.compile(r"[^ \t\r\n@]+@[^ \t\r\n@]+\.[^ \t\r\n@]+")
PHONE = re.compile(r"\+?[0-9][0-9 ().-]{5,18}[0-9]")
# Что считается числом в условиях и вычислениях.
COMPARABLE = re.compile(r"[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?")
NEGATIVE = {"notEquals", "notContains", "isEmpty"}  # при отсутствующей переменной дают True

router = Router()

# Переменные пользователей: {"<id чата>": {"имя": "значение"}}. Хранятся в DATA_FILE.
USERS: dict[str, dict] = {}
# Данные отправителя (user_id, first_name, username). Задаёт бот, не хранятся.
SYSTEM: dict[int, dict] = {}


class Flow(StatesGroup):
    waiting_input = State()  # бот ждёт ответ на вопрос


def load_data() -> None:
    try:
        with open(DATA_FILE, encoding="utf-8") as file:
            USERS.update(json.load(file))
    except FileNotFoundError:
        pass
    except (OSError, ValueError) as error:
        logging.error("Не удалось прочитать %s: %s. Начинаем с пустых данных.", DATA_FILE, error)


def save_data() -> None:
    """Пишет через временный файл, чтобы сбой не испортил данные."""
    try:
        temp = DATA_FILE + ".tmp"
        with open(temp, "w", encoding="utf-8") as file:
            json.dump(USERS, file, ensure_ascii=False)
        os.replace(temp, DATA_FILE)
    except OSError as error:
        logging.error("Не удалось сохранить %s: %s", DATA_FILE, error)


def stored(chat_id: int) -> dict:
    return USERS.setdefault(str(chat_id), {})


def scope(chat_id: int) -> dict:
    """Переменные пользователя вместе с системными (системные главнее)."""
    return {**stored(chat_id), **SYSTEM.get(chat_id, {})}


def remember_user(chat_id: int, user) -> None:
    SYSTEM[chat_id] = {
        "user_id": str(user.id),
        "first_name": user.first_name or "",
        "username": user.username or "",
    }


def to_number(text: str) -> float | None:
    text = text.strip().replace(",", ".", 1)
    return float(text) if COMPARABLE.fullmatch(text) else None


def format_number(value: float) -> str | None:
    """Округление до сотых. None, если результат не число или слишком велик."""
    if not abs(value) < 1e15:
        return None
    return f"{math.floor(value * 100 + 0.5) / 100:.2f}".rstrip("0").rstrip(".")


def multiply(value: str, factor: str) -> str | None:
    """Произведение с округлением до копеек. None, если значение не число."""
    number = to_number(value)
    return None if number is None else format_number(number * float(factor))


def interpolate(template: str, variables: dict) -> str:
    """Подставляет {{name}} и {{name*число}}. Неизвестное остаётся как есть."""
    def replace(match: re.Match) -> str:
        name, factor = match.groups()
        value = variables.get(name)
        if value is not None and factor is not None:
            value = multiply(value, factor)
        return match.group(0) if value is None else value

    return PLACEHOLDER.sub(replace, template)


def evaluate_rule(rule: dict, variables: dict) -> bool:
    name, operator = rule["variableName"], rule["operator"]
    if name not in variables:
        return operator in NEGATIVE
    actual = variables[name].strip()
    expected = interpolate(rule["value"], variables).strip()
    if operator == "isEmpty":
        return actual == ""
    if operator == "isNotEmpty":
        return actual != ""
    if operator in ("greaterThan", "greaterOrEqual", "lessThan", "lessOrEqual"):
        left, right = to_number(actual), to_number(expected)
        if left is None or right is None:
            return False
        return {
            "greaterThan": left > right,
            "greaterOrEqual": left >= right,
            "lessThan": left < right,
            "lessOrEqual": left <= right,
        }[operator]
    left, right = actual.lower(), expected.lower()
    if operator == "equals":
        return left == right
    if operator == "notEquals":
        return left != right
    if operator == "contains":
        return right in left
    if operator == "notContains":
        return right not in left
    return left.startswith(right)  # startsWith


def evaluate(block: dict, variables: dict) -> bool:
    """Вычисляет блок condition."""
    results = (evaluate_rule(rule, variables) for rule in block["rules"])
    return any(results) if block["match"] == "any" else all(results)


def compute_set(block: dict, variables: dict) -> str | None:
    """Новое значение переменной для блока setVariable. None — ничего не менять."""
    operand = interpolate(block["value"], variables)
    operation, name = block["operation"], block["variableName"]
    if operation == "set":
        return operand
    if operation == "append":
        return variables.get(name, "") + operand
    current = to_number(variables[name]) if name in variables else 0.0
    other = to_number(operand)
    if current is None or other is None:
        return None
    if operation == "divide" and other == 0:
        return None
    result = {
        "add": lambda: current + other,
        "subtract": lambda: current - other,
        "multiply": lambda: current * other,
        "divide": lambda: current / other,
    }[operation]()
    return format_number(result)


def normalize(answer: str, validation: dict | None) -> str | None:
    """Проверяет ответ пользователя. None — формат неверный."""
    value = answer.strip()
    kind = validation["kind"] if validation else "text"
    if kind == "text":
        return value
    if kind == "email":
        return value if EMAIL.fullmatch(value) else None
    if kind == "phone":
        return value if PHONE.fullmatch(value) else None
    if not (INTEGER if kind == "integer" else NUMBER).fullmatch(value):
        return None
    value = value.replace(",", ".", 1)
    number = float(value)
    if validation.get("min") is not None and number < validation["min"]:
        return None
    if validation.get("max") is not None and number > validation["max"]:
        return None
    return value


def build_keyboard(block_id: str, block: dict, variables: dict) -> InlineKeyboardMarkup | None:
    rows = block.get("buttons")
    if not rows:
        return None

    def make(button: dict) -> InlineKeyboardButton:
        text = interpolate(button["label"], variables) or "•"
        if button.get("url") is not None:
            return InlineKeyboardButton(text=text, url=button["url"])
        return InlineKeyboardButton(text=text, callback_data=f"{block_id}:{button['id']}")

    return InlineKeyboardMarkup(inline_keyboard=[[make(button) for button in row] for row in rows])


async def send_block_message(bot: Bot, chat_id: int, block_id: str, block: dict, variables: dict) -> None:
    text = interpolate(block.get("text", ""), variables)
    keyboard = build_keyboard(block_id, block, variables)
    image = block.get("imageUrl")
    await asyncio.sleep(REPLY_DELAY)
    if image:
        try:
            await bot.send_photo(chat_id, photo=image, caption=text[:1024] or None, reply_markup=keyboard)
            return
        except TelegramBadRequest as error:
            logging.warning("Блок %s: картинка не отправлена: %s", block_id, error)
            text = text or "Картинка не загрузилась"
    await bot.send_message(chat_id, text[:4096] or "…", reply_markup=keyboard)


async def send_notification(bot: Bot, block_id: str, block: dict, variables: dict) -> None:
    target = block["chatId"].strip()
    chat = int(target) if re.fullmatch(r"-?[0-9]+", target) else target
    try:
        await bot.send_message(chat, interpolate(block["text"], variables)[:4096] or "…")
    except Exception as error:  # бот не добавлен в чат, неверный ID и т. п.
        logging.warning("Блок %s: уведомление в %s не отправлено: %s", block_id, target, error)


async def run_from(bot: Bot, chat_id: int, block_id: str, state: FSMContext) -> None:
    """Выполняет блоки, пока не потребуется действие пользователя."""
    auto_steps = 0
    while True:
        block = BLOCKS.get(block_id)
        if block is None:
            logging.warning("Следующий шаг не выбран или не найден: %r", block_id)
            return
        variables = scope(chat_id)
        kind = block["type"]

        if kind in ("start", "command"):
            target = block["nextBlockId"]
        elif kind == "condition":
            target = block["trueBlockId"] if evaluate(block, variables) else block["falseBlockId"]
        elif kind == "setVariable":
            value = compute_set(block, variables)
            if value is not None:
                stored(chat_id)[block["variableName"]] = value
                save_data()
            target = block["nextBlockId"]
        elif kind == "notify":
            await send_notification(bot, block_id, block, variables)
            target = block["nextBlockId"]
        elif kind == "input":
            await asyncio.sleep(REPLY_DELAY)
            question = interpolate(block["question"], variables)
            await bot.send_message(chat_id, question[:4096] or "…")
            await state.set_state(Flow.waiting_input)
            await state.update_data(awaiting=block_id)
            return
        else:  # message
            await send_block_message(bot, chat_id, block_id, block, variables)
            if "nextBlockId" not in block:
                return  # ждём нажатия кнопки или это конец сценария
            target = block["nextBlockId"]

        if not target:
            logging.warning("Блок %s: следующий шаг не выбран", block_id)
            return
        if auto_steps >= MAX_AUTO_STEPS:
            logging.error("Блок %s: похоже на бесконечный цикл", block_id)
            await bot.send_message(chat_id, "Сценарий остановлен из-за ошибки. Отправьте /start.")
            return
        auto_steps += 1
        block_id = target


@router.message(CommandStart())
async def on_start(message: Message, state: FSMContext, bot: Bot) -> None:
    remember_user(message.chat.id, message.from_user)
    await state.set_state(None)  # переменные сохраняются
    await run_from(bot, message.chat.id, START_BLOCK_ID, state)


async def on_command(message: Message, command: CommandObject, state: FSMContext, bot: Bot) -> None:
    block_id = COMMAND_BLOCKS.get("/" + command.command)
    if block_id is None:
        return
    remember_user(message.chat.id, message.from_user)
    await state.set_state(None)
    await run_from(bot, message.chat.id, block_id, state)


# Команды регистрируем до обработчика ответов, чтобы они прерывали вопрос.
if COMMAND_BLOCKS:
    router.message.register(on_command, Command(*[name[1:] for name in COMMAND_BLOCKS]))


@router.message(StateFilter(Flow.waiting_input), F.text)
async def on_answer(message: Message, state: FSMContext, bot: Bot) -> None:
    remember_user(message.chat.id, message.from_user)
    data = await state.get_data()
    block = BLOCKS[data["awaiting"]]
    value = normalize(message.text, block.get("validation"))
    if value is None:
        await asyncio.sleep(REPLY_DELAY)
        await message.answer(block["validation"]["errorText"][:4096] or "Неверный формат ответа")
        return
    stored(message.chat.id)[block["variableName"]] = value
    save_data()
    await state.set_state(None)
    await run_from(bot, message.chat.id, block["nextBlockId"], state)


@router.message(StateFilter(Flow.waiting_input))
async def on_not_text(message: Message) -> None:
    await message.answer("Пожалуйста, ответьте текстом.")


@router.message()
async def on_other(message: Message) -> None:
    await message.answer("Бот сейчас не ждёт сообщений")


@router.callback_query(F.data)
async def on_button(callback: CallbackQuery, state: FSMContext, bot: Bot) -> None:
    block_id, _, button_id = callback.data.partition(":")
    rows = BLOCKS.get(block_id, {}).get("buttons", [])
    button = next((b for row in rows for b in row if b["id"] == button_id and b.get("url") is None), None)
    if button is None or callback.message is None:
        await callback.answer("Эта кнопка больше не работает. Отправьте /start.")
        return
    await callback.answer()
    chat_id = callback.message.chat.id
    remember_user(chat_id, callback.from_user)
    if button.get("save"):
        save = button["save"]
        stored(chat_id)[save["variableName"]] = interpolate(save["value"], scope(chat_id))
        save_data()
    await state.set_state(None)
    await run_from(bot, chat_id, button["nextBlockId"], state)


def create_dispatcher() -> Dispatcher:
    # events_isolation: сообщения одного пользователя обрабатываются по очереди.
    dispatcher = Dispatcher(storage=MemoryStorage(), events_isolation=SimpleEventIsolation())
    dispatcher.include_router(router)
    return dispatcher


async def main() -> None:
    if BOT_TOKEN == "PASTE_YOUR_TOKEN_HERE":
        sys.exit("Вставьте токен в BOT_TOKEN в начале файла bot.py")
    load_data()
    bot = Bot(token=BOT_TOKEN.strip())
    # Polling не работает, пока у бота установлен webhook, поэтому снимаем его.
    await bot.delete_webhook()
    await create_dispatcher().start_polling(bot)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(main())
`;

/** Бросает ошибку, если сценарий не соответствует schema.ts. */
export function exportToPython(input: BotScenario): string {
  // Копия без лишних полей; заодно гарантирует безопасные ID для callback_data.
  const scenario = parseScenario(input);
  const blocks = Object.fromEntries(
    Object.entries(scenario.blocks).map(([id, { title: _title, position: _position, ...block }]) => [id, block]),
  );
  const commands = Object.fromEntries(
    Object.entries(scenario.blocks).flatMap(([id, b]) => (b.type === "command" ? [[b.command, id]] : [])),
  );
  const name = scenario.name.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ");

  return `${HEADER}
# Сценарий: ${name}
START_BLOCK_ID = ${toPython(scenario.startBlockId)}
# Команды, кроме /start: команда -> ID блока
COMMAND_BLOCKS = ${toPython(commands)}
BLOCKS = ${toPython(blocks)}
${RUNTIME}`;
}
