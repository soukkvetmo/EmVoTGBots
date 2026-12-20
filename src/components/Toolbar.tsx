import { Download, FileCode2, KeyRound, Upload } from "lucide-react";
import { useRef } from "react";
import type { BotScenario } from "../schema";
import { TemplatesMenu } from "./TemplatesMenu";
import { TextButton } from "./ui";

interface Props {
  name: string;
  saved: boolean;
  issueCount: number;
  onRename: (name: string) => void;
  onExport: () => void;
  onDownloadBot: () => void;
  onTemplate: (scenario: BotScenario) => void;
  onShowIssue: () => void;
  onImport: (file: File) => void;
  isPro: boolean;
  onLicense: () => void;
}

export function Toolbar({ name, saved, issueCount, onRename, onExport, onImport, onDownloadBot, onTemplate, onShowIssue, isPro, onLicense }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <header className="space-y-2 border-b border-white/15 bg-ink p-3">
      <div className="flex items-center gap-2">
        <img src="/logo.png" alt="EmVo TG Bots" className="size-6 shrink-0 rounded-[3px]" />
        <input
          aria-label="Название проекта"
          className="caps min-w-0 flex-1 rounded-[3px] bg-transparent px-1 text-lg text-paper hover:bg-white/5 focus:bg-white/10 focus:outline-none"
          value={name}
          onChange={(e) => onRename(e.target.value)}
        />
        <TemplatesMenu onSelect={onTemplate} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <TextButton solid className="col-span-2 justify-center" onClick={onDownloadBot}>
          <FileCode2 size={14} /> Скачать bot.py
        </TextButton>
        <TextButton className="justify-center" onClick={onExport}>
          <Download size={14} /> Экспорт JSON
        </TextButton>
        <TextButton className="justify-center" onClick={() => fileInput.current?.click()}>
          <Upload size={14} /> Импорт JSON
        </TextButton>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // чтобы тот же файл можно было выбрать повторно
            if (file) onImport(file);
          }}
        />
        <div className="col-span-2 flex items-center justify-between gap-2"><span role="status" className={`text-xs ${saved ? "text-neutral-400" : "font-medium text-red-400"}`}>
          {saved ? "Сохранено" : "Не сохранено: сделайте экспорт"}
          {issueCount > 0 && (
            <button type="button" onClick={onShowIssue} className="ml-2 text-amber-200 underline underline-offset-4">
              Предупреждений: {issueCount}
            </button>
          )}
        </span>
        <button
          type="button"
          onClick={onLicense}
          className={`caps inline-flex items-center gap-1 rounded-[3px] border px-2 py-1 text-[11px] ${isPro ? "border-emerald-300/60 text-emerald-200" : "border-white/30 text-neutral-300 hover:border-paper"}`}
        >
          <KeyRound size={12} /> {isPro ? "Pro" : "Free"}
        </button>
        </div>
      </div>
    </header>
  );
}
