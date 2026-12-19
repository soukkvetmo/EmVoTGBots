import type { BotScenario } from "../schema";
import { exampleScenario } from "../data/example";
import { call } from "./tauri";
import { parseScenario } from "./parseScenario";

export const STORAGE_KEY = "bot-builder:project";
export const BACKUP_KEY = `${STORAGE_KEY}:backup`;

export function loadProject(): { scenario: BotScenario; warning?: string } {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (raw !== null) return { scenario: parseScenario(JSON.parse(raw)) };
    return { scenario: exampleScenario };
  } catch (error) {
    // Не даём автосохранению молча затереть повреждённый проект.
    try {
      if (raw !== null) localStorage.setItem(BACKUP_KEY, raw);
    } catch {
      /* хранилище переполнено или недоступно */
    }
    return {
      scenario: exampleScenario,
      warning: `Сохранённый проект не удалось прочитать (${(error as Error).message}). Открыт пример, копия лежит в localStorage под ключом ${BACKUP_KEY}.`,
    };
  }
}

export function saveProject(scenario: BotScenario): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scenario));
    return true;
  } catch {
    return false;
  }
}

/** Диалог «Сохранить как» открывает Rust. Возвращает false, если пользователь отменил. */
export function downloadJson(scenario: BotScenario): Promise<boolean> {
  return call<boolean>("save_project_json", { name: scenario.name, content: JSON.stringify(scenario, null, 2) });
}

/**
 * bot.py сохраняется только через Rust: он сам проверяет лицензию и сам добавляет подпись
 * в бесплатной версии. Интерфейс «чистый» код сохранить не может.
 */
export function downloadPython(code: string): Promise<boolean> {
  return call<boolean>("save_bot", { code });
}
