import { useRef } from "react";
import type { VariableName } from "../schema";
import { parseTemplate } from "../lib/variables";
import { inputClass } from "./ui";

interface Props {
  label: string;
  value: string;
  variables: VariableName[];
  onChange: (value: string) => void;
  placeholder?: string;
}

/** Текстовое поле с вставкой {{переменных}} и подсветкой результата. */
export function TemplateField({ label, value, variables, onChange, placeholder }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const segments = parseTemplate(value);

  const insert = (name: string) => {
    const area = ref.current!;
    const { selectionStart, selectionEnd } = area;
    const token = `{{${name}}}`;
    onChange(value.slice(0, selectionStart) + token + value.slice(selectionEnd));
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(selectionStart + token.length, selectionStart + token.length);
    });
  };

  return (
    <div className="space-y-1">
      <textarea
        ref={ref}
        aria-label={label}
        rows={3}
        className={`${inputClass} resize-y`}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      {variables.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-xs text-neutral-400">
          <span>Вставить:</span>
          {variables.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => insert(name)}
              className="rounded-[3px] border border-white/30 px-1.5 py-0.5 font-mono text-paper hover:bg-paper hover:text-ink"
            >
              {`{{${name}}}`}
            </button>
          ))}
        </div>
      )}
      {segments.some((s) => s.kind === "variable") && (
        <p className="rounded-[3px] bg-white/5 px-2 py-1.5 text-sm break-words whitespace-pre-wrap text-neutral-300">
          {segments.map((s, i) =>
            s.kind === "text" ? (
              <span key={i}>{s.value}</span>
            ) : (
              <span
                key={i}
                className={`rounded px-1 font-mono text-xs ${
                  variables.includes(s.name) ? "bg-paper text-ink" : "bg-red-400/20 text-red-300"
                }`}
              >
                {s.factor ? `${s.name} × ${s.factor}` : s.name}
              </span>
            ),
          )}
        </p>
      )}
    </div>
  );
}
