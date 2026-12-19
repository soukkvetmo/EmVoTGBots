import type { BotScenario } from "../schema";

export const exampleScenario: BotScenario = {
  schemaVersion: 1,
  name: "Заявка на курс",
  startBlockId: "start",
  blocks: {
    start: { type: "start", command: "/start", nextBlockId: "ask_age" },
    ask_age: {
      type: "input",
      question: "Сколько вам лет?",
      variableName: "age",
      validation: { kind: "integer", errorText: "Введите возраст целым числом." },
      nextBlockId: "check_age",
    },
    check_age: {
      type: "condition",
      match: "all",
      rules: [{ variableName: "age", operator: "greaterThan", value: "17" }],
      trueBlockId: "adult",
      falseBlockId: "junior",
    },
    adult: {
      type: "message",
      text: "Вам {{age}}: подойдёт взрослая программа.",
      imageUrl: "https://example.com/adult.jpg",
      buttons: [[{ id: "again", label: "Начать заново", nextBlockId: "ask_age" }]],
    },
    junior: {
      type: "message",
      text: "Вам {{age}}: подойдёт подростковая программа.",
      buttons: [[{ id: "again", label: "Начать заново", nextBlockId: "ask_age" }]],
    },
  },
};
