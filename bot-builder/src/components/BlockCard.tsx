import { Copy, Trash2, TriangleAlert } from "lucide-react";
import type { Block, BlockId, BotScenario, VariableName } from "../schema";
import { BLOCK_META } from "./blockMeta";
import { CommandFields } from "./blocks/CommandFields";
import { ConditionFields } from "./blocks/ConditionFields";
import { InputFields } from "./blocks/InputFields";
import { MessageFields } from "./blocks/MessageFields";
import { NotifyFields } from "./blocks/NotifyFields";
import { SetVariableFields } from "./blocks/SetVariableFields";
import { StartFields } from "./blocks/StartFields";
import { IconButton } from "./ui";

interface Props {
  id: BlockId;
  number: number;
  scenario: BotScenario;
  variables: VariableName[];
  issues?: string[];
  onChange: (block: Block) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

export function BlockCard({ id, number, scenario, variables, issues, onChange, onDuplicate, onRemove }: Props) {
  const block = scenario.blocks[id]!;
  const meta = BLOCK_META[block.type];
  const Icon = meta.icon;
  const common = { scenario, variables, onChange };

  return (
    <article
      id={`block-${id}`}
      data-testid="block-card"
      className={`overflow-hidden scroll-mt-3 rounded-[4px] border border-l-[3px] bg-card ${issues ? "border-amber-300/60" : "border-white/15"} ${meta.border}`}
    >
      <header className={`flex items-center gap-2 border-b border-white/10 px-3 py-2`}>
        <Icon size={16} className={`shrink-0 ${meta.iconColor}`} />
        <span className="caps shrink-0 text-xs text-paper">
          {number}. {meta.label}
        </span>
        <input
          aria-label="Название шага"
          placeholder="название шага"
          className="min-w-0 flex-1 rounded bg-transparent px-1 text-sm text-neutral-300 placeholder:text-neutral-500 focus:bg-ink focus:outline-none"
          value={block.title ?? ""}
          onChange={(e) => {
            const { title: _title, ...rest } = block;
            const title = e.target.value;
            onChange((title ? { ...rest, title } : rest) as Block);
          }}
        />
        {issues && (
          <span title="Предупреждения" className="flex shrink-0 items-center gap-1 text-xs text-amber-200">
            <TriangleAlert size={13} /> {issues.length}
          </span>
        )}
        {block.type !== "start" && (
          <>
            <IconButton label="Дублировать блок" onClick={onDuplicate}>
              <Copy size={15} />
            </IconButton>
            <IconButton label="Удалить блок" onClick={onRemove} className="hover:!bg-red-400">
              <Trash2 size={15} />
            </IconButton>
          </>
        )}
      </header>

      <div className="space-y-3 p-3">
        {block.type === "start" && <StartFields {...common} block={block} />}
        {block.type === "message" && <MessageFields {...common} block={block} />}
        {block.type === "input" && <InputFields {...common} block={block} />}
        {block.type === "condition" && <ConditionFields {...common} block={block} />}
        {block.type === "setVariable" && <SetVariableFields {...common} block={block} />}
        {block.type === "notify" && <NotifyFields {...common} block={block} />}
        {block.type === "command" && <CommandFields {...common} block={block} />}
      </div>

      {issues && (
        <ul className="space-y-1 border-t border-white/10 bg-amber-300/10 px-3 py-2 text-xs text-amber-200">
          {issues.map((issue) => (
            <li key={issue} className="flex gap-1.5">
              <TriangleAlert size={13} className="mt-0.5 shrink-0" />
              {issue}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
