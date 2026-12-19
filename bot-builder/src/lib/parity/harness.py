"""Запускает сгенерированный bot.py с поддельным Telegram и печатает JSON с ответами бота.

    python harness.py bot.py actions.json

Нужен только для тестов parity.test.ts: проверяет, что bot.py ведёт себя как превью.
"""
import asyncio
import importlib.util
import json
import sys

bot_path, actions_path = sys.argv[1:3]
spec = importlib.util.spec_from_file_location("generated_bot", bot_path)
bot_module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bot_module)
bot_module.REPLY_DELAY = 0

USER_ID = 100000001
log: list[dict] = []


class User:
    id = USER_ID
    first_name = "Вы"
    username = "you"


class Chat:
    id = USER_ID


def keyboard(markup) -> list[list[str]]:
    return [[b.text for b in row] for row in markup.inline_keyboard] if markup else []


class FakeBot:
    async def send_message(self, chat_id, text, reply_markup=None):
        if chat_id == USER_ID:
            log.append({"text": text, "buttons": keyboard(reply_markup)})
        else:
            log.append({"notify": str(chat_id), "text": text})

    async def send_photo(self, chat_id, photo, caption=None, reply_markup=None):
        log.append({"text": caption or "", "buttons": keyboard(reply_markup)})


class FakeState:
    def __init__(self):
        self.state = None
        self.data = {}

    async def set_state(self, value):
        self.state = value

    async def get_data(self):
        return dict(self.data)

    async def update_data(self, **kwargs):
        self.data.update(kwargs)


class FakeMessage:
    chat = Chat()
    from_user = User()

    def __init__(self, text):
        self.text = text

    async def answer(self, text):
        log.append({"text": text, "buttons": []})


class FakeCallback:
    from_user = User()

    def __init__(self, data):
        self.data = data
        self.message = FakeMessage("")

    async def answer(self, *args, **kwargs):
        pass


class FakeCommand:
    def __init__(self, command):
        self.command = command


async def main():
    bot, state = FakeBot(), FakeState()
    for action in json.load(open(actions_path, encoding="utf-8")):
        if action == "start" or (isinstance(action, dict) and action.get("text", "").split(" ")[0] == "/start"):
            await bot_module.on_start(FakeMessage("/start"), state, bot)
        elif "press" in action:
            block_id, button_id = action["press"]
            await bot_module.on_button(FakeCallback(f"{block_id}:{button_id}"), state, bot)
        else:
            text = action["text"]
            word = text.strip().split(" ")[0]
            if word in bot_module.COMMAND_BLOCKS:
                await bot_module.on_command(FakeMessage(text), FakeCommand(word[1:]), state, bot)
            elif state.state is not None:
                await bot_module.on_answer(FakeMessage(text), state, bot)
            else:
                await bot_module.on_other(FakeMessage(text))
    print(json.dumps({"log": log, "variables": bot_module.USERS.get(str(USER_ID), {})}, ensure_ascii=False))


asyncio.run(main())
