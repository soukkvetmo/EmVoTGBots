import type { VariableName } from "../../schema";

interface Props {
  names: VariableName[];
  values: Record<string, string>;
}

export function DebugPanel({ names, values }: Props) {
  return (
    <section aria-label="Переменные пользователя" className="max-h-24 overflow-y-auto border-b border-white/15 px-3 py-2">
      <h2 className="caps text-[11px] text-neutral-400">Переменные</h2>
      {names.length === 0 ? (
        <p className="text-xs text-neutral-500">В сценарии пока нет переменных</p>
      ) : (
        <dl className="mt-1 flex flex-wrap gap-1.5 font-mono text-xs">
          {names.map((name) => (
            <div key={name} data-testid={`var-${name}`} className="flex max-w-full gap-1 rounded-[3px] border border-white/20 px-1.5 py-0.5">
              <dt className="text-neutral-400">{name} =</dt>
              <dd className="truncate">
                {Object.hasOwn(values, name) ? `"${values[name]}"` : <span className="text-neutral-500">не задана</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
