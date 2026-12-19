// Telegram's login library, loaded only where it's used (PRD §5, ADR 0002).
// Our own button opens its popup; the ID token comes back here, in JS.
// The page must not send `Cross-Origin-Opener-Policy: same-origin`, or the
// popup can't answer.

type LoginResult = { id_token?: string; error?: string };
type TelegramLogin = {
  auth: (
    options: { client_id: number },
    callback: (result: LoginResult) => void,
  ) => void;
};

declare global {
  interface Window {
    Telegram?: { Login?: TelegramLogin };
    /** Set inside Telegram's own browser, which needs no popup. */
    TelegramWebviewProxy?: unknown;
  }
}

let loading: Promise<TelegramLogin> | undefined;

/** Loads the script once. A failed load can be tried again. */
export function loadTelegramLogin(): Promise<TelegramLogin> {
  loading ??= new Promise<TelegramLogin>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-login.js";
    script.onload = () => {
      const login = window.Telegram?.Login;
      if (login) resolve(login);
      else reject(new Error("Telegram's login script didn't start"));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error("Couldn't load Telegram's login script"));
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

/** The browser blocked Telegram's popup. */
export class TelegramPopupBlockedError extends Error {}

/**
 * Opens Telegram's popup and resolves with the ID token, or `null` when the
 * person closes it. Call it straight from a click, with the script already
 * loaded: browsers block popups opened later.
 *
 * The script never calls back after a blocked popup, so the `window.open` it
 * makes is watched instead of waiting for ever.
 */
export function requestTelegramToken(
  login: TelegramLogin,
): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const open = window.open;
    let opened = false;
    window.open = (...args: Parameters<typeof window.open>) => {
      const popup = open.apply(window, args);
      opened = popup !== null;
      return popup;
    };
    try {
      login.auth(
        { client_id: Number(process.env.NEXT_PUBLIC_TELEGRAM_BOT_ID) },
        ({ id_token, error }) => {
          if (id_token) resolve(id_token);
          else if (error === "popup_closed") resolve(null);
          else reject(new Error(`Telegram sign-in failed: ${error}`));
        },
      );
    } finally {
      window.open = open;
    }
    if (!opened && !window.TelegramWebviewProxy) {
      reject(new TelegramPopupBlockedError());
    }
  });
}
