import { useEffect, useRef } from 'react';

export const tg = window.Telegram?.WebApp;

export const insideTelegram = Boolean(tg?.initData);

/**
 * Telegram id of the current viewer, for scoping client-side storage only.
 * `initDataUnsafe` is unverified by definition — never send this to the API or
 * trust it for anything but keeping one device's caches apart.
 */
export const cacheScopeId = String(tg?.initDataUnsafe?.user?.id ?? 'anon');

export function initTelegram(): void {
  if (!tg) return;
  tg.ready();
  tg.expand();
  // Without this, scrolling a list drags the whole app closed
  tg.disableVerticalSwipes?.();
  applyTheme();
  tg.onEvent('themeChanged', applyTheme);
}

function applyTheme(): void {
  if (!tg) return;
  // Drives the dark-theme ramp override in styles.css. Telegram's dark themes
  // are often near-pure-black, where a palette mixed from that background has
  // too little separation between page, card and hairline.
  document.documentElement.dataset.theme = tg.colorScheme === 'dark' ? 'dark' : 'light';
  const bg = tg.themeParams.bg_color;
  if (bg) {
    tg.setHeaderColor(bg);
    tg.setBackgroundColor(bg);
  }
}

export const haptics = {
  tap: () => tg?.HapticFeedback?.impactOccurred('light'),
  success: () => tg?.HapticFeedback?.notificationOccurred('success'),
  error: () => tg?.HapticFeedback?.notificationOccurred('error'),
};

/** Native confirm inside Telegram; window.confirm can hang the WebView. */
export function confirmDialog(message: string): Promise<boolean> {
  if (tg) {
    return new Promise((resolve) => tg.showConfirm(message, resolve));
  }
  return Promise.resolve(window.confirm(message));
}

/** Show Telegram's BackButton while mounted, wired to the given handler. */
export function useBackButton(onBack: (() => void) | null): void {
  useEffect(() => {
    if (!tg?.BackButton || !onBack) return;
    tg.BackButton.show();
    tg.BackButton.onClick(onBack);
    return () => {
      tg.BackButton.offClick(onBack);
      tg.BackButton.hide();
    };
  }, [onBack]);
}

/** Drive Telegram's MainButton while mounted; falls back to nothing outside Telegram. */
export function useMainButton(opts: {
  text: string;
  onClick: () => void;
  enabled?: boolean;
  progress?: boolean;
  visible?: boolean;
}): void {
  const { text, onClick, enabled = true, progress = false, visible = true } = opts;

  // Callers pass a fresh closure every render (it has to close over current
  // form state), so its identity can't drive the show/hide effect below — that
  // used to tear the button down and rebuild it on every keystroke, which reads
  // as the button flickering away while typing. A ref keeps the *handler*
  // current without making the button's visible state depend on it.
  const onClickRef = useRef(onClick);
  useEffect(() => {
    onClickRef.current = onClick;
  }, [onClick]);

  useEffect(() => {
    const btn = tg?.MainButton;
    if (!btn || !visible) return;
    const handler = () => onClickRef.current();
    btn.setText(text);
    btn.show();
    if (enabled && !progress) btn.enable();
    else btn.disable();
    if (progress) btn.showProgress(false);
    else btn.hideProgress();
    btn.onClick(handler);
    return () => {
      btn.offClick(handler);
    };
  }, [text, enabled, progress, visible]);

  // Hide only on genuine unmount (sheet closing), not on every re-render.
  useEffect(
    () => () => {
      tg?.MainButton?.hide();
    },
    [],
  );
}

export const hasMainButton = Boolean(tg?.MainButton);
