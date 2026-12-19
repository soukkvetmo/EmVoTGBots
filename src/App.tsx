import { MessageSquare, PencilLine } from "lucide-react";
import { useState } from "react";
import { BotPreview } from "./components/BotPreview";
import { EditorPanel } from "./components/EditorPanel";
import { Logo } from "./components/Logo";
import { useLicense } from "./hooks/useLicense";
import { useScenario } from "./hooks/useScenario";

const TABS = [
  { id: "editor", label: "Редактор", icon: PencilLine },
  { id: "preview", label: "Предпросмотр", icon: MessageSquare },
] as const;

export default function App() {
  const project = useScenario();
  const license = useLicense();
  // На узком экране видна одна панель, но обе остаются смонтированными.
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("editor");

  return (
    <div className="flex h-dvh flex-col bg-ink font-sans text-paper lg:flex-row">
      <nav className="grid grid-cols-2 border-b border-white/15 lg:hidden">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={`caps flex items-center justify-center gap-2 py-3 text-xs ${tab === id ? "bg-paper text-ink" : "text-neutral-400"}`}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </nav>
      <div className={`min-h-0 flex-1 lg:flex lg:flex-none ${tab === "editor" ? "flex" : "hidden"}`}>
        <EditorPanel {...project} license={license} />
      </div>
      <main className={`backdrop relative min-h-0 flex-1 justify-center overflow-hidden lg:flex lg:p-4 ${tab === "preview" ? "flex" : "hidden"}`}>
        <Logo className="pointer-events-none absolute -top-10 -left-24 w-3/4 text-white/[0.025]" />
        <Logo className="pointer-events-none absolute -right-24 -bottom-10 w-3/4 text-white/[0.025]" />
        <div className="relative flex min-h-0 w-full justify-center">
          <BotPreview key={project.revision} scenario={project.scenario} />
        </div>
      </main>
    </div>
  );
}
