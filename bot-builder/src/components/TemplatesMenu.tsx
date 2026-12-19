import { ChevronDown, LayoutTemplate } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BotScenario } from "../schema";
import { TEMPLATES } from "../data/templates";
import { TextButton } from "./ui";

export function TemplatesMenu({ onSelect }: { onSelect: (scenario: BotScenario) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      const escape = event instanceof KeyboardEvent && event.key === "Escape";
      const outside = event.type === "pointerdown" && !root.current?.contains(event.target as Node);
      if (escape || outside) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", close);
    };
  }, [open]);

  return (
    <div ref={root} className="relative shrink-0">
      <TextButton aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <LayoutTemplate size={14} /> Шаблоны <ChevronDown size={14} />
      </TextButton>
      {open && (
        <ul className="absolute top-full right-0 z-10 mt-1 w-72 overflow-hidden rounded-[4px] border border-white/30 bg-card shadow-xl shadow-black/60">
          {TEMPLATES.map(({ title, description, scenario }) => (
            <li key={title}>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left hover:bg-paper hover:text-ink focus-visible:bg-paper focus-visible:text-ink"
                onClick={() => {
                  setOpen(false);
                  onSelect(scenario);
                }}
              >
                <span className="block text-sm font-semibold">{title}</span>
                <span className="block text-xs opacity-60">{description}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
