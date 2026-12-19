import type { BotScenario, CommandBlock } from "../../schema";
import { TargetSelect } from "../TargetSelect";
import { Field, inputClass } from "../ui";

interface Props {
  block: CommandBlock;
  scenario: BotScenario;
  onChange: (block: CommandBlock) => void;
}

export function CommandFields({ block, scenario, onChange }: Props) {
  return (
    <>
      <p className="text-sm text-neutral-300">
        Пользователь отправляет эту команду в любой момент, даже посреди вопроса. Переменные сохраняются.
      </p>
      <Field label="Команда">
        <input
          className={`${inputClass} font-mono`}
          placeholder="/help"
          value={block.command}
          onChange={(e) => onChange({ ...block, command: e.target.value.trim().toLowerCase() })}
        />
      </Field>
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
