import { and, asc, desc, eq, gt, inArray, isNull, lt, lte, max, sql } from 'drizzle-orm';
import type { InferSelectModel } from 'drizzle-orm';
import type { Db } from './client';
import { inboxItems, projects, tasks, users } from './schema';
import { newId } from '../lib/ids';
import { nextPosition } from '../lib/position';
import { addDays } from '../lib/dates';
import type {
  InboxType,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
} from '../../shared/types';

export type UserRow = InferSelectModel<typeof users>;
export type InboxRow = InferSelectModel<typeof inboxItems>;
export type TaskRow = InferSelectModel<typeof tasks>;
export type ProjectRow = InferSelectModel<typeof projects>;

/**
 * Status ↔ completed_at invariant lives here and nowhere else:
 * entering 'done' stamps completedAt, leaving 'done' clears it.
 */
function applyTaskStatus(
  current: TaskStatus,
  next: TaskStatus | undefined,
  now: number,
): { status?: TaskStatus; completedAt?: number | null } {
  if (next === undefined || next === current) return {};
  if (next === 'done') return { status: next, completedAt: now };
  if (current === 'done') return { status: next, completedAt: null };
  return { status: next };
}

/**
 * All data access for one authenticated user. Every query filters by userId;
 * raw db.select() calls in route handlers are a code smell — use this.
 */
export function scopedDb(db: Db, userId: string) {
  const notDeleted = {
    inbox: isNull(inboxItems.deletedAt),
    tasks: isNull(tasks.deletedAt),
    projects: isNull(projects.deletedAt),
  };

  const mine = {
    inbox: eq(inboxItems.userId, userId),
    tasks: eq(tasks.userId, userId),
    projects: eq(projects.userId, userId),
  };

  return {
    async counts(today: string) {
      const [row] = await db
        .select({
          inboxNew: sql<number>`(select count(*) from ${inboxItems}
            where ${mine.inbox} and ${notDeleted.inbox} and ${inboxItems.status} = 'new')`,
          tasksTodo: sql<number>`(select count(*) from ${tasks}
            where ${mine.tasks} and ${notDeleted.tasks} and ${tasks.status} in ('todo', 'in_progress'))`,
          tasksOverdue: sql<number>`(select count(*) from ${tasks}
            where ${mine.tasks} and ${notDeleted.tasks} and ${tasks.status} != 'done'
            and ${tasks.dueDate} is not null and ${tasks.dueDate} < ${today})`,
          projectsActive: sql<number>`(select count(*) from ${projects}
            where ${mine.projects} and ${notDeleted.projects} and ${projects.status} = 'active')`,
        })
        .from(users)
        .where(eq(users.id, userId));
      return row ?? { inboxNew: 0, tasksTodo: 0, tasksOverdue: 0, projectsActive: 0 };
    },

    inbox: {
      list: async (opts: {
        status?: 'new' | 'processed' | 'all';
        limit: number;
        cursor?: string;
      }): Promise<InboxRow[]> => {
        const conds = [mine.inbox, notDeleted.inbox];
        const status = opts.status ?? 'new';
        if (status !== 'all') conds.push(eq(inboxItems.status, status));
        if (opts.cursor) conds.push(lt(inboxItems.id, opts.cursor));
        return db
          .select()
          .from(inboxItems)
          .where(and(...conds))
          .orderBy(desc(inboxItems.id))
          .limit(opts.limit);
      },

      get: async (id: string): Promise<InboxRow | undefined> => {
        const [row] = await db
          .select()
          .from(inboxItems)
          .where(and(eq(inboxItems.id, id), mine.inbox, notDeleted.inbox));
        return row;
      },

      create: async (data: {
        title: string;
        body?: string | null;
        type?: InboxType;
        source: 'bot' | 'miniapp';
        telegramMessageId?: number;
      }): Promise<InboxRow> => {
        const now = Date.now();
        const [row] = await db
          .insert(inboxItems)
          .values({
            id: newId(),
            userId,
            title: data.title,
            body: data.body ?? null,
            type: data.type ?? 'note',
            source: data.source,
            telegramMessageId: data.telegramMessageId ?? null,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        return row!;
      },

      update: async (
        id: string,
        patch: { title?: string; body?: string | null; type?: InboxType },
      ): Promise<InboxRow | undefined> => {
        const [row] = await db
          .update(inboxItems)
          .set({ ...patch, updatedAt: Date.now() })
          .where(and(eq(inboxItems.id, id), mine.inbox, notDeleted.inbox))
          .returning();
        return row;
      },

      softDelete: async (id: string): Promise<boolean> => {
        const now = Date.now();
        const [row] = await db
          .update(inboxItems)
          .set({ deletedAt: now, updatedAt: now })
          .where(and(eq(inboxItems.id, id), mine.inbox, notDeleted.inbox))
          .returning({ id: inboxItems.id });
        return row !== undefined;
      },

      markProcessed: async (
        id: string,
        link: { convertedTaskId?: string; convertedProjectId?: string },
      ): Promise<InboxRow | undefined> => {
        const now = Date.now();
        const [row] = await db
          .update(inboxItems)
          .set({ status: 'processed', processedAt: now, updatedAt: now, ...link })
          .where(and(eq(inboxItems.id, id), mine.inbox, notDeleted.inbox))
          .returning();
        return row;
      },
    },

    tasks: {
      list: async (opts: {
        status?: TaskStatus;
        projectId?: string;
        due?: 'today' | 'overdue' | 'week';
        quick?: boolean;
        priority?: TaskPriority;
        /** Only tasks with no due date at all. */
        undated?: boolean;
        /** Exclude completed work, whatever the other filters say. */
        open?: boolean;
        q?: string;
        limit: number;
        cursor?: string;
        today: string;
      }): Promise<TaskRow[]> => {
        const conds = [mine.tasks, notDeleted.tasks];
        if (opts.status) conds.push(eq(tasks.status, opts.status));
        if (opts.open) conds.push(sql`${tasks.status} != 'done'`);
        if (opts.quick !== undefined) conds.push(eq(tasks.quick, opts.quick));
        if (opts.priority) conds.push(eq(tasks.priority, opts.priority));
        if (opts.undated) conds.push(isNull(tasks.dueDate));
        if (opts.projectId) conds.push(eq(tasks.projectId, opts.projectId));
        if (opts.due === 'today') conds.push(eq(tasks.dueDate, opts.today));
        if (opts.due === 'overdue')
          conds.push(sql`${tasks.dueDate} is not null and ${tasks.dueDate} < ${opts.today} and ${tasks.status} != 'done'`);
        if (opts.due === 'week')
          conds.push(
            sql`${tasks.dueDate} is not null and ${tasks.dueDate} >= ${opts.today} and ${tasks.dueDate} <= ${addDays(opts.today, 6)}`,
          );
        if (opts.q) {
          const like = `%${opts.q.replaceAll('%', '\\%').replaceAll('_', '\\_')}%`;
          conds.push(
            sql`(${tasks.title} like ${like} escape '\\' or ${tasks.notes} like ${like} escape '\\')`,
          );
        }
        if (opts.cursor) conds.push(gt(tasks.id, opts.cursor));
        return db
          .select()
          .from(tasks)
          .where(and(...conds))
          .orderBy(
            // due_date asc with NULLs last, then priority high→low, then position
            sql`${tasks.dueDate} is null`,
            asc(tasks.dueDate),
            sql`case ${tasks.priority} when 'high' then 0 when 'medium' then 1 else 2 end`,
            asc(tasks.position),
            asc(tasks.id),
          )
          .limit(opts.limit);
      },

      get: async (id: string): Promise<TaskRow | undefined> => {
        const [row] = await db
          .select()
          .from(tasks)
          .where(and(eq(tasks.id, id), mine.tasks, notDeleted.tasks));
        return row;
      },

      create: async (data: {
        title: string;
        notes?: string | null;
        status?: TaskStatus;
        priority?: TaskPriority;
        quick?: boolean;
        dueDate?: string | null;
        projectId?: string | null;
        sourceInboxId?: string;
        id?: string;
      }): Promise<TaskRow> => {
        const now = Date.now();
        const status = data.status ?? 'todo';
        const [maxRow] = await db
          .select({ m: max(tasks.position) })
          .from(tasks)
          .where(and(mine.tasks, notDeleted.tasks, eq(tasks.status, status)));
        const [row] = await db
          .insert(tasks)
          .values({
            id: data.id ?? newId(),
            userId,
            title: data.title,
            notes: data.notes ?? null,
            status,
            priority: data.priority ?? 'medium',
            quick: data.quick ?? false,
            dueDate: data.dueDate ?? null,
            projectId: data.projectId ?? null,
            position: nextPosition(maxRow?.m ?? null),
            sourceInboxId: data.sourceInboxId ?? null,
            createdAt: now,
            updatedAt: now,
            completedAt: status === 'done' ? now : null,
          })
          .returning();
        return row!;
      },

      update: async (
        id: string,
        patch: {
          title?: string;
          notes?: string | null;
          status?: TaskStatus;
          priority?: TaskPriority;
          quick?: boolean;
          dueDate?: string | null;
          projectId?: string | null;
        },
      ): Promise<TaskRow | undefined> => {
        const now = Date.now();
        const [current] = await db
          .select()
          .from(tasks)
          .where(and(eq(tasks.id, id), mine.tasks, notDeleted.tasks));
        if (!current) return undefined;
        const statusChange = applyTaskStatus(
          current.status as TaskStatus,
          patch.status,
          now,
        );
        const { status: _drop, ...rest } = patch;
        const [row] = await db
          .update(tasks)
          .set({ ...rest, ...statusChange, updatedAt: now })
          .where(and(eq(tasks.id, id), mine.tasks, notDeleted.tasks))
          .returning();
        return row;
      },

      softDelete: async (id: string): Promise<boolean> => {
        const now = Date.now();
        const [row] = await db
          .update(tasks)
          .set({ deletedAt: now, updatedAt: now })
          .where(and(eq(tasks.id, id), mine.tasks, notDeleted.tasks))
          .returning({ id: tasks.id });
        return row !== undefined;
      },

      /**
       * Completion timestamps since `sinceMs`, newest first — raw epoch ms so the
       * caller can bucket them into the user's own local dates. Deleted tasks
       * still count: you did the work, tidying up afterwards shouldn't erase it.
       */
      completionsSince: async (sinceMs: number): Promise<number[]> => {
        const rows = await db
          .select({ completedAt: tasks.completedAt })
          .from(tasks)
          .where(
            and(
              mine.tasks,
              sql`${tasks.completedAt} is not null and ${tasks.completedAt} >= ${sinceMs}`,
            ),
          )
          .orderBy(desc(tasks.completedAt));
        return rows.map((r) => r.completedAt!).filter((v) => v !== null);
      },
    },

    projects: {
      list: async (opts: { status?: ProjectStatus }): Promise<ProjectRow[]> => {
        const conds = [mine.projects, notDeleted.projects];
        if (opts.status) conds.push(eq(projects.status, opts.status));
        return db
          .select()
          .from(projects)
          .where(and(...conds))
          .orderBy(asc(projects.position), asc(projects.id));
      },

      get: async (id: string): Promise<ProjectRow | undefined> => {
        const [row] = await db
          .select()
          .from(projects)
          .where(and(eq(projects.id, id), mine.projects, notDeleted.projects));
        return row;
      },

      tasksOf: async (projectId: string): Promise<TaskRow[]> => {
        return db
          .select()
          .from(tasks)
          .where(and(eq(tasks.projectId, projectId), mine.tasks, notDeleted.tasks))
          .orderBy(asc(tasks.position), asc(tasks.id));
      },

      taskProgress: async (
        projectIds: string[],
      ): Promise<Map<string, { done: number; total: number }>> => {
        const result = new Map<string, { done: number; total: number }>();
        if (projectIds.length === 0) return result;
        const rows = await db
          .select({
            projectId: tasks.projectId,
            done: sql<number>`sum(case when ${tasks.status} = 'done' then 1 else 0 end)`,
            total: sql<number>`count(*)`,
          })
          .from(tasks)
          .where(and(mine.tasks, notDeleted.tasks, inArray(tasks.projectId, projectIds)))
          .groupBy(tasks.projectId);
        for (const r of rows) {
          if (r.projectId) result.set(r.projectId, { done: r.done, total: r.total });
        }
        return result;
      },

      create: async (data: {
        title: string;
        goal?: string | null;
        status?: ProjectStatus;
        dueDate?: string | null;
        notes?: string | null;
        sourceInboxId?: string;
        id?: string;
      }): Promise<ProjectRow> => {
        const now = Date.now();
        const status = data.status ?? 'active';
        const [maxRow] = await db
          .select({ m: max(projects.position) })
          .from(projects)
          .where(and(mine.projects, notDeleted.projects));
        const [row] = await db
          .insert(projects)
          .values({
            id: data.id ?? newId(),
            userId,
            title: data.title,
            goal: data.goal ?? null,
            status,
            dueDate: data.dueDate ?? null,
            notes: data.notes ?? null,
            position: nextPosition(maxRow?.m ?? null),
            sourceInboxId: data.sourceInboxId ?? null,
            createdAt: now,
            updatedAt: now,
            completedAt: status === 'done' ? now : null,
          })
          .returning();
        return row!;
      },

      update: async (
        id: string,
        patch: {
          title?: string;
          goal?: string | null;
          status?: ProjectStatus;
          dueDate?: string | null;
          notes?: string | null;
        },
      ): Promise<ProjectRow | undefined> => {
        const now = Date.now();
        const [current] = await db
          .select()
          .from(projects)
          .where(and(eq(projects.id, id), mine.projects, notDeleted.projects));
        if (!current) return undefined;
        const extra: { completedAt?: number | null } = {};
        if (patch.status && patch.status !== current.status) {
          if (patch.status === 'done') extra.completedAt = now;
          else if (current.status === 'done') extra.completedAt = null;
        }
        const [row] = await db
          .update(projects)
          .set({ ...patch, ...extra, updatedAt: now })
          .where(and(eq(projects.id, id), mine.projects, notDeleted.projects))
          .returning();
        return row;
      },

      /** Soft-deletes the project and detaches its live tasks (never deletes them). */
      softDelete: async (id: string): Promise<boolean> => {
        const now = Date.now();
        const [row] = await db
          .update(projects)
          .set({ deletedAt: now, updatedAt: now })
          .where(and(eq(projects.id, id), mine.projects, notDeleted.projects))
          .returning({ id: projects.id });
        if (!row) return false;
        await db
          .update(tasks)
          .set({ projectId: null, updatedAt: now })
          .where(and(eq(tasks.projectId, id), mine.tasks, notDeleted.tasks));
        return true;
      },
    },
  };
}

export type ScopedDb = ReturnType<typeof scopedDb>;
