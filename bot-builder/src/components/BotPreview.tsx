import { RotateCcw, SendHorizontal } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { BotScenario } from "../schema";
import { initialState, isVisible, pressButton, scope, sendStart, sendText, step } from "../lib/engine";
import { collectVariables } from "../lib/variables";
import { Logo } from "./Logo";
import { DebugPanel } from "./preview/DebugPanel";
import { MessageBubble } from "./preview/MessageBubble";
import { TextButton } from "./ui";

export const REPLY_DELAY_MS = 300;

export function BotPreview({ scenario }: { scenario: BotScenario }) {
  const [state, setState] = useState(initialState);
  const [draft, setDraft] = useState("");
  const chat = useRef<HTMLDivElement>(null);
  const { pending, messages } = state;

  const typing = pending !== null && isVisible(scenario, pending);
  const started = messages.length > 0;

  // Один запланированный шаг за раз. Пауза только перед репликами бота.
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(
      () => setState((s) => (s.pending === pending ? step(scenario, s) : s)),
      typing ? REPLY_DELAY_MS : 0,
    );
    return () => clearTimeout(timer);
  }, [pending, typing, scenario]);

  useEffect(() => {
    chat.current?.scrollTo({ top: chat.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, typing]);

  const restart = () => {
    setDraft("");
    setState(sendStart(scenario, initialState));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (pending || !draft.trim()) return;
    setState((s) => sendText(scenario, s, draft));
    setDraft("");
  };

  const names = [...new Set([...collectVariables(scenario), ...Object.keys(state.variables)])];

  return (
    <section aria-label="Предпросмотр бота" className="flex h-full w-full max-w-xl flex-col overflow-hidden border-white/15 bg-panel/90 lg:rounded-xl lg:border">
      <header className="flex items-center gap-3 border-b border-white/15 px-3 py-2">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-paper text-ink">
          <Logo className="w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{scenario.name || "Без названия"}</p>
          <p className="text-xs text-neutral-500" role="status">{typing ? "печатает…" : "бот"}</p>
        </div>
        <TextButton onClick={restart}>
          <RotateCcw size={13} /> <span className="sr-only sm:not-sr-only">Перезапустить</span> (/start)
        </TextButton>
      </header>

      <DebugPanel names={names} values={scope(state.variables)} />

      <div ref={chat} aria-live="polite" className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {!started && (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
            <Logo label="MV" className="w-40" />
            <p className="text-sm text-neutral-400">Нажмите Start, чтобы пройти сценарий</p>
          </div>
        )}
        {messages.map((message, i) => (
          <MessageBubble
            key={i}
            message={message}
            onPress={(blockId, buttonId) => setState((s) => pressButton(scenario, s, blockId, buttonId))}
          />
        ))}
        {typing && (
          <div aria-label="Бот печатает" className="flex w-fit gap-1 rounded-2xl rounded-bl-[4px] bg-card px-3 py-3">
            {[0, 150, 300].map((delay) => (
              <span key={delay} style={{ animationDelay: `${delay}ms` }} className="size-1.5 animate-bounce rounded-full bg-neutral-400" />
            ))}
          </div>
        )}
      </div>

      <footer className="border-t border-white/15 p-2">
        {!started ? (
          <TextButton solid className="w-full justify-center py-2.5" onClick={restart}>
            Start
          </TextButton>
        ) : (
          <form onSubmit={submit} className="flex items-center gap-2">
            <input
              aria-label="Ваше сообщение боту"
              placeholder={state.awaiting ? "Введите ответ…" : "Сообщение"}
              className="min-w-0 flex-1 rounded-full border border-white/20 bg-ink px-4 py-2 text-sm placeholder:text-neutral-500 focus:border-paper focus:outline-none"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button
              type="submit"
              aria-label="Отправить"
              disabled={!draft.trim() || pending !== null}
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-paper text-ink disabled:opacity-30"
            >
              <SendHorizontal size={16} />
            </button>
          </form>
        )}
      </footer>
    </section>
  );
}
