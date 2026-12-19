import type { BotScenario, InlineButton, MessageBlock } from "../schema";

const button = (id: string, label: string, nextBlockId: string): InlineButton => ({ id, label, nextBlockId });

const page = (title: string, text: string, ...buttons: InlineButton[]): MessageBlock => ({
  type: "message",
  title,
  text,
  buttons: buttons.map((b) => [b]),
});

const back = button("menu", "← В меню", "menu");

const businessCard: BotScenario = {
  schemaVersion: 1,
  name: "Бот-визитка",
  startBlockId: "start",
  blocks: {
    start: { type: "start", command: "/start", nextBlockId: "menu" },
    menu: {
      type: "message",
      title: "Меню",
      text: "Здравствуйте! Это бот-визитка студии «Ваше название». Что вас интересует?",
      buttons: [
        [button("about", "О нас", "about"), button("services", "Услуги", "services")],
        [button("contacts", "Контакты", "contacts")],
      ],
    },
    about: page("О нас", "Мы делаем … уже … лет. Замените этот текст на рассказ о себе.", back),
    services: page("Услуги", "• Услуга 1 — от 1 000 ₽\n• Услуга 2 — от 3 000 ₽\n• Услуга 3 — по запросу", back),
    contacts: page("Контакты", "Telegram: @your_username\nПочта: hello@example.com\nАдрес: ваш город, улица, дом", back),
  },
};

const summary =
  "Имя: {{name}}\nУслуга: {{service}}\nБюджет: {{budget}} ₽\nСвязь: {{contact}}";

const application: BotScenario = {
  schemaVersion: 1,
  name: "Анкета заявки",
  startBlockId: "start",
  blocks: {
    start: { type: "start", command: "/start", nextBlockId: "intro" },
    intro: page("Приветствие", "Ответьте на 4 вопроса, это займёт минуту.", button("go", "Начать", "ask_name")),
    ask_name: { type: "input", question: "Как вас зовут?", variableName: "name", nextBlockId: "ask_service" },
    ask_service: {
      type: "input",
      question: "{{name}}, какая услуга вас интересует?",
      variableName: "service",
      nextBlockId: "ask_budget",
    },
    ask_budget: {
      type: "input",
      question: "Какой у вас бюджет в рублях? Напишите число.",
      variableName: "budget",
      validation: { kind: "integer", errorText: "Напишите только число, например 30000." },
      nextBlockId: "ask_contact",
    },
    ask_contact: {
      type: "input",
      question: "Как с вами связаться? Телефон или @username.",
      variableName: "contact",
      nextBlockId: "check_budget",
    },
    check_budget: {
      type: "condition",
      match: "all",
      rules: [{ variableName: "budget", operator: "greaterThan", value: "50000" }],
      trueBlockId: "big",
      falseBlockId: "regular",
    },
    big: page("Крупная заявка", `Анкета заполнена. Вам подойдёт расширенный пакет.\n\n${summary}`, button("again", "Заполнить заново", "ask_name")),
    regular: page("Обычная заявка", `Анкета заполнена. Вам подойдёт базовый пакет.\n\n${summary}`, button("again", "Заполнить заново", "ask_name")),
  },
};

function repair(kind: "c" | "k", label: string, rate: number, discounted: number): BotScenario["blocks"] {
  const result = (price: number, note: string) =>
    page(
      `${label}: ${price} ₽/м²`,
      `${label} ремонт${note}\n{{area}} м² × ${price} ₽ = {{area*${price}}} ₽`,
      button("menu", "← Посчитать ещё", "menu"),
    );
  return {
    [`area_${kind}`]: {
      type: "input",
      question: "Какая площадь в м²? Напишите целое число.",
      variableName: "area",
      validation: { kind: "integer", errorText: "Напишите целое число, например 45." },
      nextBlockId: `check_${kind}`,
    },
    [`check_${kind}`]: {
      type: "condition",
      match: "all",
      rules: [{ variableName: "area", operator: "greaterThan", value: "60" }],
      trueBlockId: `big_${kind}`,
      falseBlockId: `small_${kind}`,
    },
    [`big_${kind}`]: result(discounted, " (скидка за площадь больше 60 м²)"),
    [`small_${kind}`]: result(rate, ""),
  };
}

const calculator: BotScenario = {
  schemaVersion: 1,
  name: "Калькулятор ремонта",
  startBlockId: "start",
  blocks: {
    start: { type: "start", command: "/start", nextBlockId: "menu" },
    menu: page("Выбор услуги", "Посчитаем стоимость ремонта. Какой нужен?", button("c", "Косметический", "area_c"), button("k", "Капитальный", "area_k")),
    ...repair("c", "Косметический", 5000, 4500),
    ...repair("k", "Капитальный", 12000, 11000),
  },
};


const addItem = (key: string, price: number, label: string): BotScenario["blocks"] => ({
  [`add_${key}`]: { type: "setVariable", title: `+ ${label}`, variableName: "total", operation: "add", value: String(price), nextBlockId: `count_${key}` },
  [`count_${key}`]: { type: "setVariable", title: "Счётчик", variableName: "count", operation: "add", value: "1", nextBlockId: `added_${key}` },
  [`added_${key}`]: page(
    "Добавлено",
    `${label} добавлено. В корзине: {{count}} шт. на {{total}} ₽`,
    button("menu", "← В меню", "menu"),
    button("cart", "Корзина", "cart"),
  ),
});

const shop: BotScenario = {
  schemaVersion: 1,
  name: "Магазин с корзиной",
  startBlockId: "start",
  blocks: {
    start: { type: "start", command: "/start", nextBlockId: "menu" },
    menu_cmd: { type: "command", title: "Команда /menu", command: "/menu", nextBlockId: "menu" },
    cart_cmd: { type: "command", title: "Команда /cart", command: "/cart", nextBlockId: "cart_check" },
    menu: {
      type: "message",
      title: "Меню",
      text: "Привет, {{first_name}}! Что закажете?",
      buttons: [
        [button("pizza", "Пицца 500 ₽", "add_pizza"), button("salad", "Салат 300 ₽", "add_salad")],
        [button("cart", "Корзина", "cart_check"), { id: "site", label: "Наш сайт", nextBlockId: "", url: "https://example.com" }],
      ],
    },
    ...addItem("pizza", 500, "Пицца"),
    ...addItem("salad", 300, "Салат"),
    cart_check: {
      type: "condition",
      title: "Есть товары?",
      match: "all",
      rules: [{ variableName: "count", operator: "greaterThan", value: "0" }],
      trueBlockId: "cart",
      falseBlockId: "cart_empty",
    },
    cart_empty: page("Пустая корзина", "В корзине пока ничего нет.", button("menu", "← В меню", "menu")),
    cart: page(
      "Корзина",
      "В корзине {{count}} шт. на {{total}} ₽",
      button("order", "Оформить заказ", "ask_name"),
      button("clear", "Очистить", "reset"),
    ),
    reset: { type: "setVariable", title: "Сбросить сумму", variableName: "total", operation: "set", value: "0", nextBlockId: "reset_count" },
    reset_count: { type: "setVariable", title: "Сбросить счётчик", variableName: "count", operation: "set", value: "0", nextBlockId: "menu" },
    ask_name: { type: "input", question: "Как к вам обращаться?", variableName: "name", nextBlockId: "ask_phone" },
    ask_phone: {
      type: "input",
      question: "{{name}}, оставьте телефон для связи.",
      variableName: "phone",
      validation: { kind: "phone", errorText: "Напишите номер, например +7 900 123-45-67." },
      nextBlockId: "delivery_check",
    },
    delivery_check: {
      type: "condition",
      title: "Бесплатная доставка?",
      match: "all",
      rules: [{ variableName: "total", operator: "greaterOrEqual", value: "1000" }],
      trueBlockId: "notify",
      falseBlockId: "delivery_fee",
    },
    delivery_fee: { type: "setVariable", title: "Доставка +200 ₽", variableName: "total", operation: "add", value: "200", nextBlockId: "notify" },
    notify: {
      type: "notify",
      title: "Заказ админу",
      chatId: "123456789",
      text: "Новый заказ от {{name}} (@{{username}}), тел. {{phone}}: {{count}} шт. на {{total}} ₽",
      nextBlockId: "thanks",
    },
    thanks: {
      type: "message",
      title: "Спасибо",
      text: "Спасибо, {{name}}! Заказ на {{total}} ₽ принят, мы позвоним на {{phone}}.",
      nextBlockId: "reset",
    },
  },
};

export const TEMPLATES: { title: string; description: string; scenario: BotScenario }[] = [
  { title: "Бот-визитка с меню", description: "О нас, услуги и контакты по кнопкам", scenario: businessCard },
  { title: "Квиз / Анкета заявки", description: "4 вопроса и итог. Ответы владельцу не пересылаются", scenario: application },
  { title: "Калькулятор стоимости", description: "Площадь × цена за м², на примере ремонта", scenario: calculator },
  { title: "Магазин с корзиной", description: "Сумма и счётчик, команды /menu и /cart, заказ админу. Укажите свой ID в блоке «Заказ админу»", scenario: shop },
];
