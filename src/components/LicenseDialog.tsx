import { Copy, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { UseLicense } from "../hooks/useLicense";
import { call, errorText } from "../lib/tauri";
import { Field, IconButton, TextButton, inputClass } from "./ui";

interface Props {
  license: UseLicense;
  onClose: () => void;
}

export function LicenseDialog({ license, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState("");
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(license.deviceId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Не удалось скопировать автоматически. Выделите ID и скопируйте вручную.");
    }
  };

  const buy = async () => {
    setError(undefined);
    try {
      await call("open_buy_page");
    } catch (e) {
      setError(errorText(e));
    }
  };

  const activate = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const problem = await license.activate(key);
      if (problem) setError(problem);
      else setKey("");
    } catch {
      setError("Не удалось проверить ключ. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  const expires = license.expiresAt > 0 ? new Date(license.expiresAt * 1000).toLocaleDateString("ru-RU") : null;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="license-dialog-title"
      className="m-auto w-[min(92vw,460px)] rounded-xl border border-white/20 bg-panel p-5 text-paper backdrop:bg-black/70"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="license-dialog-title" className="caps text-base">Лицензия</h2>
        <IconButton label="Закрыть окно" onClick={() => ref.current?.close()}>
          <X size={16} />
        </IconButton>
      </div>

      <p role="status" className={`mt-3 rounded-[3px] px-3 py-2 text-sm ${license.isPro ? "bg-emerald-400/10 text-emerald-200" : "bg-white/5 text-neutral-300"}`}>
        {license.isPro
          ? `Pro активна${expires ? ` до ${expires}` : " (бессрочно)"}. Подпись в bot.py не добавляется.`
          : "Бесплатная версия: в каждое сообщение бота добавляется подпись «Сделано бесплатно при поддержке @aiopentask»."}
      </p>
      {license.storedProblem && !license.isPro && (
        <p className="mt-2 text-xs text-amber-200">Сохранённый ключ не подошёл: {license.storedProblem}</p>
      )}

      <div className="mt-4 space-y-4">
        <Field label="ID этого устройства">
          <div className="flex gap-2">
            <input readOnly value={license.deviceId} onFocus={(e) => e.target.select()} className={`${inputClass} font-mono`} />
            <TextButton onClick={copyId}>
              <Copy size={14} /> {copied ? "Готово" : "Копировать"}
            </TextButton>
          </div>
        </Field>
        {license.isPro ? (
          <p className="text-xs text-neutral-400">Ключ привязан к этому устройству.</p>
        ) : (
          <div className="space-y-2 rounded-[3px] bg-white/5 px-3 py-3">
            <p className="text-sm">Как получить ключ</p>
            <ol className="list-decimal space-y-1 pl-5 text-xs text-neutral-300">
              <li>Нажмите «Купить ключ» — откроется Telegram-бот{license.bot ? ` @${license.bot}` : ""}. ID устройства передастся ему сам.</li>
              <li>Оплатите в боте — он пришлёт ключ в чат.</li>
              <li>Скопируйте ключ целиком и вставьте в поле ниже.</li>
            </ol>
            <TextButton solid disabled={!license.bot} onClick={() => void buy()}>
              Купить ключ в Telegram
            </TextButton>
          </div>
        )}

        {!license.isPro && (
          <Field label="Лицензионный ключ">
            <textarea
              rows={3}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              spellCheck={false}
              placeholder="Вставьте ключ целиком"
              className={`${inputClass} resize-none font-mono text-xs`}
            />
          </Field>
        )}
        {error && (
          <p role="alert" className="rounded-[3px] bg-red-400/15 px-3 py-2 text-sm text-red-200">
            {error}
          </p>
        )}
      </div>

      <div className="mt-4 flex justify-end gap-2">
        {license.isPro ? (
          <TextButton onClick={() => void license.deactivate()}>Деактивировать</TextButton>
        ) : (
          <TextButton solid disabled={busy} onClick={() => void activate()}>
            Активировать
          </TextButton>
        )}
        <TextButton onClick={() => ref.current?.close()}>Закрыть</TextButton>
      </div>
    </dialog>
  );
}
