import { TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { IconButton, TextButton } from "./ui";

interface Props {
  issueCount: number;
  onDownload: () => void;
  onClose: () => void;
}

const Code = ({ children }: { children: ReactNode }) => (
  <code className="rounded-[3px] bg-white/10 px-1.5 py-0.5 inline-block max-w-full font-mono text-[13px] leading-5 break-words select-all">{children}</code>
);

const STEPS: { title: string; body: ReactNode }[] = [
  {
    title: "Получите токен",
    body: (
      <>
        Напишите <Code>/newbot</Code> боту @BotFather. Откройте <Code>bot.py</Code> в текстовом редакторе и вставьте
        токен вместо <Code>PASTE_YOUR_TOKEN_HERE</Code>.
      </>
    ),
  },
  {
    title: "Установите aiogram",
    body: (
      <>
        Нужен Python 3.11 или новее. В терминале: <Code>pip install aiogram</Code>
      </>
    ),
  },
  {
    title: "Запустите бота",
    body: (
      <>
        В папке с файлом: <Code>python bot.py</Code>. Затем откройте своего бота в Telegram и нажмите Start.
      </>
    ),
  },
];

export function BotDownloadDialog({ issueCount, onDownload, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  // showModal даёт фокус внутри окна и закрытие по Esc.
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="bot-dialog-title"
      className="m-auto w-[min(92vw,460px)] rounded-xl border border-white/20 bg-panel p-5 text-paper backdrop:bg-black/70"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="bot-dialog-title" className="caps text-base">Запуск в 3 шага</h2>
        <IconButton label="Закрыть окно" onClick={() => ref.current?.close()}>
          <X size={16} />
        </IconButton>
      </div>

      {issueCount > 0 && (
        <p className="mt-3 flex gap-2 rounded-[3px] bg-amber-300/10 px-3 py-2 text-xs text-amber-200">
          <TriangleAlert size={14} className="shrink-0" />
          В сценарии есть замечания ({issueCount}). Бот может остановиться на этих шагах.
        </p>
      )}

      <ol className="mt-4 space-y-4">
        {STEPS.map(({ title, body }, i) => (
          <li key={title} className="flex gap-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-paper text-xs font-semibold text-ink">
              {i + 1}
            </span>
            <div className="min-w-0 text-sm leading-6">
              <p className="font-semibold">{title}</p>
              <p className="text-neutral-300">{body}</p>
            </div>
          </li>
        ))}
      </ol>

      <p className="mt-4 text-xs text-neutral-500">
        Бот отвечает, пока скрипт запущен. Ответы пользователей хранятся в памяти и пропадают при перезапуске.
      </p>
      <div className="mt-4 flex justify-end gap-2">
        <TextButton onClick={onDownload}>Скачать ещё раз</TextButton>
        <TextButton solid onClick={() => ref.current?.close()}>Готово</TextButton>
      </div>
    </dialog>
  );
}
