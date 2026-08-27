import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { HomeSectionId } from '@shared/types';
import { LOCALES, LOCALE_NAMES, localeFromLanguageCode, type Locale } from '@shared/i18n';
import { ALL_HOME_SECTIONS, DEFAULT_HOME_LAYOUT } from '@shared/home';
import { useMe, usePatchMe } from '../../api/hooks';
import { ErrorState, ListSkeleton, listState } from '../../components/States';
import { useBackButton, tg } from '../../lib/telegram';
import { useT } from '../../i18n';

/** Enabled sections in order, then everything switched off, so all are listed. */
function orderedRows(layout: HomeSectionId[]): Array<{ id: HomeSectionId; on: boolean }> {
  const off = ALL_HOME_SECTIONS.filter((id) => !layout.includes(id));
  return [
    ...layout.map((id) => ({ id, on: true })),
    ...off.map((id) => ({ id, on: false })),
  ];
}

export function SettingsTab() {
  const t = useT();
  const me = useMe();
  const navigate = useNavigate();
  const patchMe = usePatchMe();
  const goBack = useCallback(() => navigate('/home'), [navigate]);
  useBackButton(goBack);

  const [pending, setPending] = useState<HomeSectionId[] | null>(null);

  if (listState(me) === 'loading') return <ListSkeleton rows={5} />;
  if (listState(me) === 'error') return <ErrorState onRetry={() => void me.refetch()} />;

  const user = me.data!.user;
  const layout = pending ?? user.homeLayout ?? DEFAULT_HOME_LAYOUT;
  const rows = orderedRows(layout);

  const save = (next: HomeSectionId[]) => {
    setPending(next);
    patchMe.mutate({ homeLayout: next });
  };

  const toggle = (id: HomeSectionId) =>
    save(layout.includes(id) ? layout.filter((x) => x !== id) : [...layout, id]);

  const move = (id: HomeSectionId, delta: -1 | 1) => {
    const from = layout.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= layout.length) return;
    const next = [...layout];
    const [row] = next.splice(from, 1);
    next.splice(to, 0, row!);
    save(next);
  };

  const isDefault =
    layout.length === DEFAULT_HOME_LAYOUT.length &&
    layout.every((id, i) => id === DEFAULT_HOME_LAYOUT[i]);

  // What "Automatic" would resolve to, shown next to that option.
  const autoName = LOCALE_NAMES[localeFromLanguageCode(tg?.initDataUnsafe?.user?.language_code)];
  const localeValue: 'auto' | Locale = user.locale ?? 'auto';

  return (
    <div className="flex h-full flex-col">
      <header className="px-4 pb-1 pt-4">
        <button type="button" onClick={goBack} className="mb-1 text-sm text-link">
          {t.settings.back}
        </button>
        <h1 className="text-lg font-semibold">{t.settings.title}</h1>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 pt-2">
        <section className="mb-6">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-hint">
              {t.settings.homeScreen}
            </h2>
            {!isDefault && (
              <button
                type="button"
                onClick={() => save([...DEFAULT_HOME_LAYOUT])}
                className="text-[13px] text-link"
              >
                {t.settings.reset}
              </button>
            )}
          </div>
          <p className="mb-3 text-[13px] text-hint">{t.settings.homeScreenHint}</p>

          <div className="overflow-hidden rounded-xl bg-card ring-1 ring-line">
            {rows.map(({ id, on }, i) => {
              const label = t.sections[id];
              const pos = layout.indexOf(id);
              return (
                <div
                  key={id}
                  className="flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-b-0"
                >
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-label={on ? t.settings.hideAria(label.title) : t.settings.showAria(label.title)}
                    onClick={() => toggle(id)}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-xs ${
                      on
                        ? 'border-accent bg-accent text-accent-fg'
                        : 'border-hint/40 text-transparent'
                    }`}
                  >
                    ✓
                  </button>

                  <span className="min-w-0 flex-1">
                    <span className={`block text-[15px] ${on ? '' : 'text-hint'}`}>
                      {label.title}
                    </span>
                    <span className="block text-[12px] text-hint">{label.hint}</span>
                  </span>

                  {on && (
                    <span className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        aria-label={t.settings.moveUpAria(label.title)}
                        disabled={pos <= 0}
                        onClick={() => move(id, -1)}
                        className="h-8 w-8 rounded-lg bg-surface text-sm disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label={t.settings.moveDownAria(label.title)}
                        disabled={pos < 0 || pos >= layout.length - 1}
                        onClick={() => move(id, 1)}
                        className="h-8 w-8 rounded-lg bg-surface text-sm disabled:opacity-30"
                      >
                        ↓
                      </button>
                    </span>
                  )}
                  {!on && i === layout.length && (
                    <span className="shrink-0 text-[11px] uppercase tracking-wide text-hint">
                      {t.settings.hidden}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="mb-6">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-hint">
            {t.settings.language}
          </h2>
          <div className="overflow-hidden rounded-xl bg-card ring-1 ring-line">
            <label className="flex items-center gap-3 px-3 py-3">
              <span className="min-w-0 flex-1 text-[15px]">{t.settings.language}</span>
              <select
                className="shrink-0 rounded-lg bg-surface px-3 py-1.5 text-sm outline-none"
                value={localeValue}
                onChange={(e) => {
                  const v = e.target.value;
                  patchMe.mutate({ locale: v === 'auto' ? null : (v as Locale) });
                }}
              >
                <option value="auto">{t.settings.languageAutoDetected(autoName)}</option>
                {LOCALES.map((l) => (
                  <option key={l} value={l}>
                    {LOCALE_NAMES[l]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section className="mb-6">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-hint">
            {t.settings.reminders}
          </h2>
          <div className="overflow-hidden rounded-xl bg-card ring-1 ring-line">
            <label className="flex items-center gap-3 border-b border-line px-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px]">{t.settings.dailyDigest}</span>
                <span className="block text-[12px] text-hint">{t.settings.dailyDigestHint}</span>
              </span>
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-current"
                checked={user.remindersEnabled}
                onChange={(e) => patchMe.mutate({ remindersEnabled: e.target.checked })}
              />
            </label>
            <label className="flex items-center gap-3 px-3 py-3">
              <span className="min-w-0 flex-1 text-[15px]">{t.settings.sendAt}</span>
              <select
                className="shrink-0 rounded-lg bg-surface px-3 py-1.5 text-sm outline-none"
                value={user.reminderHour}
                onChange={(e) => patchMe.mutate({ reminderHour: Number(e.target.value) })}
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="mt-2 text-[12px] text-hint">{t.settings.timesIn(user.timezone)}</p>
        </section>
      </div>
    </div>
  );
}
