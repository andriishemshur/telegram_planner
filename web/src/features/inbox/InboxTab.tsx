import { useState } from 'react';
import type { ApiInboxItem, InboxType } from '@shared/types';
import {
  useConvertInbox,
  useCreateInbox,
  useDeleteInbox,
  useInbox,
  usePatchInbox,
} from '../../api/hooks';
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
  StaleBanner,
  isStale,
  listState,
} from '../../components/States';
import { Field, Sheet, inputClass } from '../../components/Sheet';
import { Segmented, relativeTime } from '../../components/Chips';
import { confirmDialog } from '../../lib/telegram';
import { useT, useLocale } from '../../i18n';
import { TaskSheet, type TaskFormValue } from '../tasks/TaskSheet';

type SheetState =
  | { kind: 'convert-task'; item: ApiInboxItem }
  | { kind: 'convert-project'; item: ApiInboxItem }
  | { kind: 'add' }
  | null;

export function InboxTab() {
  const t = useT();
  const locale = useLocale();
  const [view, setView] = useState<'new' | 'processed'>('new');
  const [sheet, setSheet] = useState<SheetState>(null);
  const inbox = useInbox(view);
  const patchInbox = usePatchInbox();
  const deleteInbox = useDeleteInbox();
  const convert = useConvertInbox(() => setSheet(null));
  const createInbox = useCreateInbox(() => setSheet(null));
  const [addTitle, setAddTitle] = useState('');
  const [projTitle, setProjTitle] = useState('');
  const [projGoal, setProjGoal] = useState('');

  const submitTaskConvert = (item: ApiInboxItem) => (v: TaskFormValue) => {
    convert.mutate({
      id: item.id,
      body: {
        target: 'task',
        title: v.title.trim(),
        notes: v.notes.trim() ? v.notes.trim() : null,
        priority: v.priority,
        quick: v.quick,
        dueDate: v.dueDate || null,
        ...(v.projectId ? { projectId: v.projectId } : {}),
      },
    });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 p-4 pb-2">
        <div className="flex-1">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { value: 'new', label: t.inbox.view.new },
              { value: 'processed', label: t.inbox.view.processed },
            ]}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setAddTitle('');
            setSheet({ kind: 'add' });
          }}
          className="shrink-0 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-fg"
        >
          {t.inbox.add}
        </button>
      </div>

      {isStale(inbox) && <StaleBanner />}

      <div className="min-h-0 flex-1 overflow-y-auto p-4 pt-2">
        {listState(inbox) === 'loading' ? (
          <ListSkeleton />
        ) : listState(inbox) === 'error' ? (
          <ErrorState onRetry={() => void inbox.refetch()} />
        ) : inbox.data!.items.length === 0 ? (
          <EmptyState text={view === 'new' ? t.inbox.emptyNew : t.inbox.emptyProcessed} />
        ) : (
          <div className="flex flex-col gap-2">
            {inbox.data!.items.map((item) => (
              <article key={item.id} className="rounded-xl bg-card p-3 shadow-sm ring-1 ring-line">
                <div className="mb-1 flex items-start justify-between gap-2">
                  <h3 className="min-w-0 flex-1 text-[15px] font-medium">{item.title}</h3>
                  <span className="shrink-0 text-[11px] text-hint">
                    {relativeTime(item.createdAt, t, locale)}
                  </span>
                </div>
                {item.body && <p className="mb-2 line-clamp-2 text-[13px] text-hint">{item.body}</p>}
                <div className="flex flex-wrap items-center gap-1.5">
                  {view === 'new' ? (
                    <>
                      <button
                        type="button"
                        className="rounded-md bg-surface px-2 py-1 text-[12px] font-medium"
                        onClick={() => {
                          const order: InboxType[] = ['note', 'idea', 'task'];
                          const next = order[(order.indexOf(item.type) + 1) % order.length]!;
                          patchInbox.mutate({ id: item.id, patch: { type: next } });
                        }}
                      >
                        {t.inbox.type[item.type]}
                      </button>
                      <button
                        type="button"
                        className="rounded-md bg-surface px-2 py-1 text-[12px] font-medium text-ink-2"
                        onClick={() => setSheet({ kind: 'convert-task', item })}
                      >
                        {t.inbox.toTask}
                      </button>
                      <button
                        type="button"
                        className="rounded-md bg-surface px-2 py-1 text-[12px] font-medium text-ink-2"
                        onClick={() => {
                          setProjTitle(item.title);
                          setProjGoal(item.body ?? '');
                          setSheet({ kind: 'convert-project', item });
                        }}
                      >
                        {t.inbox.toProject}
                      </button>
                      <span className="flex-1" />
                      <button
                        type="button"
                        aria-label={t.inbox.deleteAria}
                        className="rounded-md px-2 py-1 text-[12px] text-hint"
                        onClick={() => {
                          void confirmDialog(t.inbox.confirmDelete).then((ok) => {
                            if (ok) deleteInbox.mutate({ id: item.id });
                          });
                        }}
                      >
                        {t.inbox.delete}
                      </button>
                    </>
                  ) : (
                    <span className="text-[12px] text-hint">
                      {item.convertedTaskId
                        ? t.inbox.becameTask
                        : item.convertedProjectId
                          ? t.inbox.becameProject
                          : t.inbox.type[item.type]}
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {sheet?.kind === 'convert-task' && (
        <TaskSheet
          title={t.inbox.convertToTask}
          submitText={t.inbox.createTask}
          busy={convert.isPending}
          initial={{ title: sheet.item.title, notes: sheet.item.body ?? '' }}
          onSubmit={submitTaskConvert(sheet.item)}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet?.kind === 'convert-project' && (
        <Sheet
          title={t.inbox.convertToProject}
          onClose={() => setSheet(null)}
          action={{
            text: t.inbox.createProject,
            enabled: projTitle.trim().length > 0,
            busy: convert.isPending,
            onClick: () =>
              convert.mutate({
                id: sheet.item.id,
                body: {
                  target: 'project',
                  title: projTitle.trim(),
                  goal: projGoal.trim() ? projGoal.trim() : null,
                },
              }),
          }}
        >
          <Field label={t.projects.projectTitle}>
            <input
              className={inputClass}
              value={projTitle}
              onChange={(e) => setProjTitle(e.target.value)}
              maxLength={500}
              autoFocus
            />
          </Field>
          <Field label={t.inbox.goal}>
            <textarea
              className={`${inputClass} min-h-20 resize-y`}
              value={projGoal}
              onChange={(e) => setProjGoal(e.target.value)}
              placeholder={t.inbox.goalPlaceholder}
            />
          </Field>
        </Sheet>
      )}

      {sheet?.kind === 'add' && (
        <Sheet
          title={t.inbox.addToInbox}
          onClose={() => setSheet(null)}
          action={{
            text: t.common.add,
            enabled: addTitle.trim().length > 0,
            busy: createInbox.isPending,
            onClick: () => createInbox.mutate({ title: addTitle.trim() }),
          }}
        >
          <Field label={t.inbox.whatsOnMind}>
            <input
              className={inputClass}
              value={addTitle}
              onChange={(e) => setAddTitle(e.target.value)}
              maxLength={500}
              autoFocus
            />
          </Field>
        </Sheet>
      )}
    </div>
  );
}
