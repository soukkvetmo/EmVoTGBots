import { Plus, Trash2 } from "lucide-react";
import type { BotScenario, InlineButton, InlineKeyboard } from "../schema";
import { createButton } from "../lib/blocks";
import { TargetSelect } from "./TargetSelect";
import { IconButton, inputClass, TextButton } from "./ui";

interface Props {
  scenario: BotScenario;
  rows: InlineKeyboard;
  onChange: (rows: InlineKeyboard) => void;
}

export function KeyboardEditor({ scenario, rows, onChange }: Props) {
  const patch = (id: string, changes: Partial<InlineButton>) =>
    onChange(
      rows.map((row) =>
        row.map((b) => {
          if (b.id !== id) return b;
          // undefined в changes значит «убрать поле»: в JSON их быть не должно.
          return Object.fromEntries(Object.entries({ ...b, ...changes }).filter(([, v]) => v !== undefined)) as unknown as InlineButton;
        }),
      ),
    );
  const remove = (id: string) => onChange(rows.map((row) => row.filter((b) => b.id !== id)));
  const addToRow = (index: number) =>
    onChange(rows.map((row, i) => (i === index ? [...row, createButton()] : row)));

  return (
    <div className="space-y-2">
      <span className="caps text-[11px] text-neutral-400">Инлайн-кнопки</span>
      {rows.map((row, rowIndex) => (
        <div key={row[0]!.id} className="space-y-2 rounded-[3px] border border-white/10 bg-white/[0.03] p-2">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Ряд {rowIndex + 1}</span>
            {row.length < 8 && (
              <button type="button" className="text-paper underline-offset-4 hover:underline" onClick={() => addToRow(rowIndex)}>
                + в этот ряд
              </button>
            )}
          </div>
          {row.map((button) => (
            <div key={button.id} className="space-y-1">
              <div className="flex items-center gap-1">
                <input
                  aria-label="Название кнопки"
                  className={inputClass}
                  value={button.label}
                  onChange={(e) => patch(button.id, { label: e.target.value })}
                />
                <IconButton label="Удалить кнопку" onClick={() => remove(button.id)}>
                  <Trash2 size={16} />
                </IconButton>
              </div>
              <select
                aria-label="Действие кнопки"
                className={inputClass}
                value={button.url === undefined ? "go" : "link"}
                onChange={(e) => patch(button.id, e.target.value === "link" ? { url: "https://", nextBlockId: "", save: undefined } : { url: undefined })}
              >
                <option value="go">Переход к шагу</option>
                <option value="link">Открыть ссылку</option>
              </select>
              {button.url === undefined ? (
                <>
                  <TargetSelect
                    label="Переход по кнопке"
                    scenario={scenario}
                    value={button.nextBlockId}
                    onChange={(nextBlockId) => patch(button.id, { nextBlockId })}
                  />
                  <div className="grid grid-cols-2 gap-1">
                    <input
                      aria-label="Записать в переменную"
                      placeholder="записать в переменную…"
                      className={`${inputClass} font-mono`}
                      value={button.save?.variableName ?? ""}
                      onChange={(e) => {
                        const variableName = e.target.value.trim();
                        patch(button.id, { save: variableName || button.save?.value ? { variableName, value: button.save?.value ?? "" } : undefined });
                      }}
                    />
                    <input
                      aria-label="Значение для переменной"
                      placeholder="значение"
                      className={inputClass}
                      disabled={!button.save}
                      value={button.save?.value ?? ""}
                      onChange={(e) => patch(button.id, { save: { variableName: button.save?.variableName ?? "", value: e.target.value } })}
                    />
                  </div>
                </>
              ) : (
                <input
                  type="url"
                  aria-label="Ссылка кнопки"
                  className={inputClass}
                  placeholder="https://…"
                  value={button.url}
                  onChange={(e) => patch(button.id, { url: e.target.value })}
                />
              )}
            </div>
          ))}
        </div>
      ))}
      <TextButton onClick={() => onChange([...rows, [createButton()]])}>
        <Plus size={14} /> Добавить кнопку
      </TextButton>
    </div>
  );
}
