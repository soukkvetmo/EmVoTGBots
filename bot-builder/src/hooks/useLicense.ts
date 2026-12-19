import { useCallback, useEffect, useState } from "react";
import { call, errorText, inApp, NOT_IN_APP } from "../lib/tauri";

interface Status {
  isPro: boolean;
  deviceId: string;
  /** Unix-секунды окончания; 0 — бессрочно. */
  expiresAt: number;
  /** Почему сохранённый ключ не подошёл (например, истёк срок). */
  problem: string | null;
  /** Юзернейм бота-продавца без @. */
  bot: string;
}

export interface LicenseState {
  ready: boolean;
  isPro: boolean;
  deviceId: string;
  expiresAt: number;
  storedProblem?: string;
  bot: string;
}

/** Состояние лицензии целиком принадлежит Rust; здесь только отображение. */
export function useLicense() {
  const [state, setState] = useState<LicenseState>({ ready: false, isPro: false, deviceId: "", expiresAt: 0, bot: "" });

  const apply = useCallback((s: Status) => {
    setState({ ready: true, isPro: s.isPro, deviceId: s.deviceId, expiresAt: s.expiresAt, storedProblem: s.problem ?? undefined, bot: s.bot });
  }, []);

  useEffect(() => {
    if (!inApp()) {
      setState({ ready: true, isPro: false, deviceId: "", expiresAt: 0, storedProblem: NOT_IN_APP, bot: "" });
      return;
    }
    call<Status>("license_status").then(apply).catch((e) => setState((s) => ({ ...s, ready: true, storedProblem: errorText(e) })));
  }, [apply]);

  /** null при успехе, иначе текст ошибки для пользователя. */
  const activate = useCallback(
    async (key: string): Promise<string | null> => {
      try {
        apply(await call<Status>("activate_license", { key }));
        return null;
      } catch (e) {
        return errorText(e);
      }
    },
    [apply],
  );

  const deactivate = useCallback(async () => {
    try {
      apply(await call<Status>("deactivate_license"));
    } catch (e) {
      setState((s) => ({ ...s, storedProblem: errorText(e) }));
    }
  }, [apply]);

  return { ...state, activate, deactivate };
}

export type UseLicense = ReturnType<typeof useLicense>;
