import type { BotScenario, InputBlock, InputValidation, VariableName } from "../../schema";
import { TargetSelect } from "../TargetSelect";
import { TemplateField } from "../TemplateField";
import { Field, inputClass } from "../ui";

interface Props {
  block: InputBlock;
  scenario: BotScenario;
  variables: VariableName[];
  onChange: (block: InputBlock) => void;
}

const ERROR_TEXT: Record<Exclude<InputValidation["kind"], "text">, string> = {
  number: "Введите число.",
  integer: "Введите целое число.",
  email: "Введите адрес почты, например name@example.com.",
  phone: "Введите номер телефона, например +7 900 123-45-67.",
};

export function InputFields({ block, scenario, variables, onChange }: Props) {
  const validation = block.validation ?? { kind: "text" as const };
  const kind = validation.kind;

  const setKind = (next: InputValidation["kind"]) => {
    onChange({
      ...block,
      validation: next === "text" ? { kind: next } : { kind: next, errorText: validation.kind === "text" ? ERROR_TEXT[next] : validation.errorText },
    });
  };

  const setLimit = (key: "min" | "max", text: string) => {
    if (validation.kind !== "number" && validation.kind !== "integer") return;
    const { min: _min, max: _max, ...rest } = validation;
    const limits = { min: validation.min, max: validation.max, [key]: text.trim() === "" || !Number.isFinite(Number(text)) ? undefined : Number(text) };
    onChange({ ...block, validation: { ...rest, ...(limits.min !== undefined && { min: limits.min }), ...(limits.max !== undefined && { max: limits.max }) } });
  };

  return (
    <>
      <TemplateField
        label="Вопрос пользователю"
        placeholder="Вопрос пользователю"
        value={block.question}
        variables={variables}
        onChange={(question) => onChange({ ...block, question })}
      />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Сохранить в переменную">
          <input
            className={`${inputClass} font-mono`}
            value={block.variableName}
            onChange={(e) => onChange({ ...block, variableName: e.target.value.trim() })}
          />
        </Field>
        <Field label="Тип ответа">
          <select
            className={inputClass}
            value={kind}
            onChange={(e) => setKind(e.target.value as InputValidation["kind"])}
          >
            <option value="text">Текст</option>
            <option value="number">Число</option>
            <option value="integer">Целое число</option>
            <option value="email">Email</option>
            <option value="phone">Телефон</option>
          </select>
        </Field>
      </div>
      {(validation.kind === "number" || validation.kind === "integer") && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Не меньше">
            <input type="number" className={inputClass} value={validation.min ?? ""} onChange={(e) => setLimit("min", e.target.value)} />
          </Field>
          <Field label="Не больше">
            <input type="number" className={inputClass} value={validation.max ?? ""} onChange={(e) => setLimit("max", e.target.value)} />
          </Field>
        </div>
      )}
      {validation.kind !== "text" && (
        <Field label="Сообщение при ошибке">
          <input
            className={inputClass}
            value={validation.errorText}
            onChange={(e) => onChange({ ...block, validation: { ...validation, errorText: e.target.value } })}
          />
        </Field>
      )}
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
