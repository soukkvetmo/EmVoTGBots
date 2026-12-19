/** Мост к Rust-части приложения. Вне оболочки Tauri (обычный браузер) команды недоступны. */
import { invoke } from "@tauri-apps/api/core";

export const inApp = (): boolean => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const NOT_IN_APP = "Эта функция работает только в установленном приложении.";

/** Ошибки команд Rust приходят строкой; приводим к тексту для пользователя. */
export function errorText(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  return "Неизвестная ошибка.";
}

export async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!inApp()) throw new Error(NOT_IN_APP);
  return invoke<T>(command, args);
}
