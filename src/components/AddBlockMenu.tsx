import { Plus } from "lucide-react";
import type { AddableBlockType } from "../lib/blocks";
import { BLOCK_META } from "./blockMeta";
import { TextButton } from "./ui";

const TYPES: AddableBlockType[] = ["message", "input", "condition", "setVariable", "notify", "command"];

export function AddBlockMenu({ onAdd }: { onAdd: (type: AddableBlockType) => void }) {
  return (
    <footer className="grid grid-cols-3 gap-2 border-t border-white/15 bg-ink p-3">
      <span className="caps col-span-3 inline-flex items-center gap-1 text-[11px] text-neutral-400">
        <Plus size={14} /> Добавить блок
      </span>
      {TYPES.map((type) => {
        const { label, icon: Icon, iconColor } = BLOCK_META[type];
        return (
          <TextButton className="group justify-center !px-1" key={type} onClick={() => onAdd(type)}>
            <Icon size={14} className={`${iconColor} group-hover:text-ink`} /> {label}
          </TextButton>
        );
      })}
    </footer>
  );
}
