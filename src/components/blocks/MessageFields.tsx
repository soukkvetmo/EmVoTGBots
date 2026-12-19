import type { BotScenario, MessageBlock, VariableName } from "../../schema";
import { withButtons, withImageUrl, withNext } from "../../lib/blocks";
import { KeyboardEditor } from "../KeyboardEditor";
import { TargetSelect } from "../TargetSelect";
import { TemplateField } from "../TemplateField";
import { Field, inputClass } from "../ui";

interface Props {
  block: MessageBlock;
  scenario: BotScenario;
  variables: VariableName[];
  onChange: (block: MessageBlock) => void;
}

export function MessageFields({ block, scenario, variables, onChange }: Props) {
  return (
    <>
      <TemplateField
        label="Текст сообщения"
        placeholder="Текст сообщения"
        value={block.text ?? ""}
        variables={variables}
        onChange={(text) => onChange({ ...block, text })}
      />
      <Field label="Картинка (URL)">
        <input
          type="url"
          className={inputClass}
          placeholder="https://…"
          value={block.imageUrl ?? ""}
          onChange={(e) => onChange(withImageUrl(block, e.target.value))}
        />
      </Field>
      <KeyboardEditor
        scenario={scenario}
        rows={block.buttons ?? []}
        onChange={(rows) => onChange(withButtons(block, rows))}
      />
      {!block.buttons && (
        <Field label="Автопереход без кнопок">
          <TargetSelect
            label="Автопереход"
            emptyLabel="— конец сценария —"
            scenario={scenario}
            value={block.nextBlockId ?? ""}
            onChange={(id) => onChange(withNext(block, id))}
          />
        </Field>
      )}
    </>
  );
}
