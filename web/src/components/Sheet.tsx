import { useCallback, type ReactNode } from 'react';
import { hasMainButton, useBackButton, useMainButton } from '../lib/telegram';

/**
 * Bottom sheet for create/edit forms. The primary action rides Telegram's
 * MainButton when available (with progress during submit), with an in-sheet
 * button as the outside-Telegram fallback. BackButton closes the sheet.
 */
export function Sheet(props: {
  title: string;
  onClose: () => void;
  action: { text: string; onClick: () => void; enabled?: boolean; busy?: boolean };
  children: ReactNode;
}) {
  const { title, onClose, action, children } = props;
  const onBack = useCallback(() => onClose(), [onClose]);
  useBackButton(onBack);
  useMainButton({
    text: action.text,
    onClick: action.onClick,
    enabled: action.enabled ?? true,
    progress: action.busy ?? false,
  });

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />
      <div
        className="sheet-enter relative max-h-[88%] overflow-y-auto rounded-t-2xl bg-card p-4 shadow-2xl"
        style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="px-2 py-1 text-sm text-hint">
            Close
          </button>
        </div>
        {children}
        {!hasMainButton && (
          <button
            type="button"
            disabled={!(action.enabled ?? true) || action.busy}
            onClick={action.onClick}
            className="mt-4 w-full rounded-xl bg-accent py-3 text-sm font-semibold text-accent-fg disabled:opacity-50"
          >
            {action.busy ? '…' : action.text}
          </button>
        )}
      </div>
    </div>
  );
}

export function Field(props: { label: string; children: ReactNode }) {
  return (
    <label className="mb-3 block">
      <span className="mb-1 block text-xs font-medium text-hint">{props.label}</span>
      {props.children}
    </label>
  );
}

export const inputClass =
  'w-full rounded-lg border-0 bg-surface px-3 py-2.5 text-[15px] text-fg outline-none placeholder:text-hint';
