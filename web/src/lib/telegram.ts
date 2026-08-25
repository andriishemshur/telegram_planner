import { useEffect } from 'react';

export const tg = window.Telegram?.WebApp;

export const insideTelegram = Boolean(tg?.initData);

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
  useEffect(() => {
    const btn = tg?.MainButton;
    if (!btn || !visible) return;
    btn.setText(text);
    btn.show();
    if (enabled && !progress) btn.enable();
    else btn.disable();
    if (progress) btn.showProgress(false);
    else btn.hideProgress();
    btn.onClick(onClick);
    return () => {
      btn.offClick(onClick);
      btn.hideProgress();
      btn.hide();
    };
  }, [text, onClick, enabled, progress, visible]);
}

export const hasMainButton = Boolean(tg?.MainButton);
