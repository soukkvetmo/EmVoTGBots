import { useId } from "react";
import type { BotScenario, SetOperation, SetVariableBlock, VariableName } from "../../schema";
import { TargetSelect } from "../TargetSelect";
import { Field, inputClass } from "../ui";

interface Props {
  block: SetVariableBlock;
  scenario: BotScenario;
  variables: VariableName[];
  onChange: (block: SetVariableBlock) => void;
}

const OPERATIONS: [SetOperation, string][] = [
  ["set", "записать"],
  ["add", "прибавить"],
  ["subtract", "вычесть"],
  ["multiply", "умножить на"],
  ["divide", "разделить на"],
  ["append", "дописать в конец"],
];

export function SetVariableFields({ block, scenario, variables, onChange }: Props) {
  const listId = useId();
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Переменная">
          <input
            className={`${inputClass} font-mono`}
            list={listId}
            placeholder="score"
            value={block.variableName}
            onChange={(e) => onChange({ ...block, variableName: e.target.value.trim() })}
          />
          <datalist id={listId}>
            {variables.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </Field>
        <Field label="Действие">
          <select
            className={inputClass}
            value={block.operation}
            onChange={(e) => onChange({ ...block, operation: e.target.value as SetOperation })}
          >
            {OPERATIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Значение (можно {{переменную}})">
        <input
          className={inputClass}
          placeholder="1"
          value={block.value}
          onChange={(e) => onChange({ ...block, value: e.target.value })}
        />
      </Field>
      <p className="text-xs text-neutral-500">
        Нет переменной — считается 0. Если значение не число, переменная не меняется. Результат округляется до сотых.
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
