import { CornerDownRight } from "lucide-react";
import type { BlockId, BotScenario } from "../schema";
import { blockLabel } from "../lib/blocks";
import { IconButton, inputClass } from "./ui";

interface Props {
  scenario: BotScenario;
  value: BlockId;
  onChange: (id: BlockId) => void;
  label: string;
  emptyLabel?: string;
}

export function TargetSelect({ scenario, value, onChange, label, emptyLabel = "— не выбран —" }: Props) {
  const goToTarget = () =>
    document.getElementById(`block-${value}`)?.scrollIntoView({ behavior: "smooth", block: "center" });

  return (
    <div className="flex min-w-0 items-center gap-1">
      <select
        aria-label={label}
        className={`${inputClass} min-w-0`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{emptyLabel}</option>
        {Object.keys(scenario.blocks)
          // Возврат на /start делается командой, а не переходом.
          .filter((id) => id !== scenario.startBlockId || id === value)
          .map((id) => (
            <option key={id} value={id}>
              {blockLabel(scenario, id)}
            </option>
          ))}
      </select>
      <IconButton label="Показать выбранный шаг" disabled={!value} onClick={goToTarget} className="disabled:opacity-30">
        <CornerDownRight size={16} />
      </IconButton>
    </div>
  );
}
