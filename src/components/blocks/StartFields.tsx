import type { BotScenario, StartBlock } from "../../schema";
import { TargetSelect } from "../TargetSelect";
import { Field } from "../ui";

interface Props {
  block: StartBlock;
  scenario: BotScenario;
  onChange: (block: StartBlock) => void;
}

export function StartFields({ block, scenario, onChange }: Props) {
  return (
    <>
      <p className="text-sm text-neutral-300">
        Пользователь отправляет <code className="rounded-[3px] bg-white/10 px-1">{block.command}</code>
      </p>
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
