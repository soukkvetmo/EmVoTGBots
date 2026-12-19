import type { BotScenario, NotifyBlock, VariableName } from "../../schema";
import { TargetSelect } from "../TargetSelect";
import { TemplateField } from "../TemplateField";
import { Field, inputClass } from "../ui";

interface Props {
  block: NotifyBlock;
  scenario: BotScenario;
  variables: VariableName[];
  onChange: (block: NotifyBlock) => void;
}

export function NotifyFields({ block, scenario, variables, onChange }: Props) {
  return (
    <>
      <Field label="Куда отправить (ID чата или @канал)">
        <input
          className={`${inputClass} font-mono`}
          placeholder="123456789"
          value={block.chatId}
          onChange={(e) => onChange({ ...block, chatId: e.target.value.trim() })}
        />
      </Field>
      <p className="text-xs text-neutral-500">
        Свой ID можно узнать у @userinfobot. Админ должен хотя бы раз написать боту, а в канал бот должен быть добавлен администратором.
      </p>
      <TemplateField
        label="Текст уведомления"
        placeholder="Новая заявка от {{first_name}}"
        value={block.text}
        variables={variables}
        onChange={(text) => onChange({ ...block, text })}
      />
      <Field label="Следующий шаг">
        <TargetSelect
          label="Следующий шаг"
          scenario={scenario}
          value={block.nextBlockId}
          onChange={(nextBlockId) => onChange({ ...block, nextBlockId })}
        />
      </Field>
    </>
  );
}
