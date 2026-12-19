import { Plus, Trash2 } from "lucide-react";
import type { BotScenario, ConditionBlock, ConditionOperator, Rule, VariableName } from "../../schema";
import { createRule } from "../../lib/blocks";
import { TargetSelect } from "../TargetSelect";
import { Field, IconButton, inputClass, TextButton } from "../ui";

interface Props {
  block: ConditionBlock;
  scenario: BotScenario;
  variables: VariableName[];
  onChange: (block: ConditionBlock) => void;
}

const OPERATORS: [ConditionOperator, string][] = [
  ["equals", "равно"],
  ["notEquals", "не равно"],
  ["contains", "содержит"],
  ["notContains", "не содержит"],
  ["startsWith", "начинается с"],
  ["greaterThan", "больше"],
  ["greaterOrEqual", "больше или равно"],
  ["lessThan", "меньше"],
  ["lessOrEqual", "меньше или равно"],
  ["isEmpty", "пусто"],
  ["isNotEmpty", "не пусто"],
];

export function ConditionFields({ block, scenario, variables, onChange }: Props) {
  const patch = (index: number, changes: Partial<Rule>) =>
    onChange({ ...block, rules: block.rules.map((rule, i) => (i === index ? { ...rule, ...changes } : rule)) });

  return (
    <>
      {block.rules.map((rule, index) => (
        <div key={index} className="space-y-2 rounded-[3px] border border-white/10 bg-white/[0.03] p-2">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>{index === 0 ? "Если" : block.match === "all" ? "и" : "или"}</span>
            {block.rules.length > 1 && (
              <IconButton label="Удалить правило" onClick={() => onChange({ ...block, rules: block.rules.filter((_, i) => i !== index) })}>
                <Trash2 size={14} />
              </IconButton>
            )}
          </div>
          <select
            aria-label="Переменная"
            className={`${inputClass} font-mono`}
            value={rule.variableName}
            onChange={(e) => patch(index, { variableName: e.target.value })}
          >
            <option value="">— не выбрана —</option>
            {rule.variableName && !variables.includes(rule.variableName) && (
              <option value={rule.variableName}>{rule.variableName} (не найдена)</option>
            )}
            {variables.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Оператор"
              className={inputClass}
              value={rule.operator}
              onChange={(e) => patch(index, { operator: e.target.value as ConditionOperator })}
            >
              {OPERATORS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            {rule.operator !== "isEmpty" && rule.operator !== "isNotEmpty" && (
              <input
                aria-label="Значение"
                placeholder="значение или {{переменная}}"
                className={inputClass}
                value={rule.value}
                onChange={(e) => patch(index, { value: e.target.value })}
              />
            )}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <TextButton onClick={() => onChange({ ...block, rules: [...block.rules, createRule()] })}>
          <Plus size={14} /> Правило
        </TextButton>
        {block.rules.length > 1 && (
          <select
            aria-label="Как объединять правила"
            className={`${inputClass} !w-auto`}
            value={block.match}
            onChange={(e) => onChange({ ...block, match: e.target.value as "all" | "any" })}
          >
            <option value="all">должны выполняться все (И)</option>
            <option value="any">достаточно одного (ИЛИ)</option>
          </select>
        )}
      </div>
      <Field label="✓ Если да">
        <TargetSelect
          label="Если да"
          scenario={scenario}
          value={block.trueBlockId}
          onChange={(trueBlockId) => onChange({ ...block, trueBlockId })}
        />
      </Field>
      <Field label="✗ Если нет">
        <TargetSelect
          label="Если нет"
          scenario={scenario}
          value={block.falseBlockId}
          onChange={(falseBlockId) => onChange({ ...block, falseBlockId })}
        />
      </Field>
    </>
  );
}
