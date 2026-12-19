import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { BotScenario } from "../schema";
import type { useScenario } from "../hooks/useScenario";
import { blockLabel, createBlock, newId, type AddableBlockType } from "../lib/blocks";
import { exportToPython } from "../lib/exportToPython";
import type { UseLicense } from "../hooks/useLicense";
import { validateScenario } from "../lib/validator";
import { parseScenario } from "../lib/parseScenario";
import { downloadJson, downloadPython } from "../lib/storage";
import { errorText } from "../lib/tauri";
import { collectVariables } from "../lib/variables";
import { AddBlockMenu } from "./AddBlockMenu";
import { BlockCard } from "./BlockCard";
import { BotDownloadDialog } from "./BotDownloadDialog";
import { LicenseDialog } from "./LicenseDialog";
import { Toolbar } from "./Toolbar";
import { IconButton } from "./ui";

type Props = ReturnType<typeof useScenario> & { license: UseLicense };

export function EditorPanel({ scenario, dispatch, replace, revision, saved, loadWarning, license }: Props) {
  const [notice, setNotice] = useState(loadWarning);
  const [botDialog, setBotDialog] = useState(false);
  const [licenseDialog, setLicenseDialog] = useState(false);
  const scrollTo = useRef<string | null>(null);

  const variables = useMemo(() => collectVariables(scenario), [scenario]);
  const issues = useMemo(() => validateScenario(scenario), [scenario]);

  useEffect(() => {
    if (!scrollTo.current) return;
    document.getElementById(`block-${scrollTo.current}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    scrollTo.current = null;
  }, [scenario]);

  const add = (type: AddableBlockType) => {
    const id = newId(type.slice(0, 4));
    scrollTo.current = id;
    dispatch({ type: "add", id, block: createBlock(type) });
  };

  const duplicate = (id: string) => {
    const copyId = newId(scenario.blocks[id]!.type.slice(0, 4));
    scrollTo.current = copyId;
    dispatch({ type: "duplicate", id, newId: copyId });
  };

  const remove = (id: string) => {
    if (window.confirm(`Удалить «${blockLabel(scenario, id)}»? Переходы на него сбросятся.`)) {
      dispatch({ type: "remove", id });
    }
  };

  const applyTemplate = (template: BotScenario) => {
    if (!window.confirm(`Заменить текущий проект на шаблон «${template.name}»? Сохраните его через «Экспорт JSON», если он нужен.`)) return;
    replace(structuredClone(template));
    setNotice(undefined);
  };

  const showFirstIssue = () => {
    const id = Object.keys(scenario.blocks).find((key) => issues[key]);
    document.getElementById(`block-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const downloadBot = async () => {
    try {
      // Подпись/лицензию обрабатывает Rust: интерфейс получает только результат сохранения.
      if (await downloadPython(exportToPython(scenario))) setBotDialog(true);
    } catch (error) {
      setNotice(`Не удалось сохранить bot.py. ${errorText(error)}`);
    }
  };

  const importFile = async (file: File) => {
    try {
      const imported = parseScenario(JSON.parse(await file.text()));
      if (!window.confirm(`Заменить текущий проект на «${imported.name}»?`)) return;
      replace(imported);
      setNotice(undefined);
    } catch (error) {
      setNotice(`Импорт не удался. ${(error as Error).message}`);
    }
  };

  return (
    <aside className="flex h-full w-full min-w-0 flex-col border-r border-white/15 bg-panel lg:w-[440px] lg:shrink-0">
      <Toolbar
        name={scenario.name}
        saved={saved}
        issueCount={Object.values(issues).flat().length}
        onRename={(name) => dispatch({ type: "rename", name })}
        onExport={() => void downloadJson(scenario).catch((error) => setNotice(`Не удалось сохранить проект. ${errorText(error)}`))}
        onImport={importFile}
        onDownloadBot={() => void downloadBot()}
        isPro={license.isPro}
        onLicense={() => setLicenseDialog(true)}
        onTemplate={applyTemplate}
        onShowIssue={showFirstIssue}
      />
      {botDialog && (
        <BotDownloadDialog
          issueCount={Object.values(issues).flat().length}
          onDownload={() => void downloadBot()}
          onClose={() => setBotDialog(false)}
        />
      )}
      {licenseDialog && <LicenseDialog license={license} onClose={() => setLicenseDialog(false)} />}
      {notice && (
        <div role="alert" className="flex items-start gap-2 bg-red-400/15 px-3 py-2 text-sm text-red-200">
          <p className="flex-1 break-words">{notice}</p>
          <IconButton label="Закрыть" onClick={() => setNotice(undefined)}>
            <X size={14} />
          </IconButton>
        </div>
      )}
      <div key={revision} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {Object.keys(scenario.blocks).map((id, index) => (
          <BlockCard
            key={id}
            id={id}
            number={index + 1}
            scenario={scenario}
            variables={variables}
            issues={issues[id]}
            onChange={(block) => dispatch({ type: "update", id, block })}
            onDuplicate={() => duplicate(id)}
            onRemove={() => remove(id)}
          />
        ))}
      </div>
      <AddBlockMenu onAdd={add} />
    </aside>
  );
}
