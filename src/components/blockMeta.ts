import { BellRing, GitBranch, MessageSquare, Play, Terminal, TextCursorInput, Variable, type LucideIcon } from "lucide-react";
import type { BlockType } from "../schema";

interface BlockMeta {
  label: string;
  icon: LucideIcon;
  // Классы пишем целиком: Tailwind не видит склеенные из кусков имена.
  border: string;
  iconColor: string;
}

export const BLOCK_META: Record<BlockType, BlockMeta> = {
  start: { label: "Старт", icon: Play, border: "border-l-emerald-300", iconColor: "text-emerald-300" },
  message: { label: "Сообщение", icon: MessageSquare, border: "border-l-sky-300", iconColor: "text-sky-300" },
  input: { label: "Вопрос", icon: TextCursorInput, border: "border-l-violet-300", iconColor: "text-violet-300" },
  condition: { label: "Условие", icon: GitBranch, border: "border-l-amber-300", iconColor: "text-amber-300" },
  setVariable: { label: "Переменная", icon: Variable, border: "border-l-rose-300", iconColor: "text-rose-300" },
  notify: { label: "Уведомление", icon: BellRing, border: "border-l-orange-300", iconColor: "text-orange-300" },
  command: { label: "Команда", icon: Terminal, border: "border-l-teal-300", iconColor: "text-teal-300" },
};
