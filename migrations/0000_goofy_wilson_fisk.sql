CREATE TABLE `inbox_items` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`body` text,
	`type` text DEFAULT 'note' NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`source` text DEFAULT 'bot' NOT NULL,
	`telegram_message_id` integer,
	`converted_task_id` text,
	`converted_project_id` text,
	`processed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`converted_task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`converted_project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "inbox_type_check" CHECK("inbox_items"."type" IN ('task', 'idea', 'note')),
	CONSTRAINT "inbox_status_check" CHECK("inbox_items"."status" IN ('new', 'processed')),
	CONSTRAINT "inbox_source_check" CHECK("inbox_items"."source" IN ('bot', 'miniapp'))
);
--> statement-breakpoint
CREATE INDEX `inbox_user_status_created_idx` ON `inbox_items` (`user_id`,`status`,"created_at" DESC);--> statement-breakpoint
CREATE TABLE `processed_updates` (
	`update_id` integer PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`goal` text,
	`status` text DEFAULT 'active' NOT NULL,
	`due_date` text,
	`notes` text,
	`position` real NOT NULL,
	`source_inbox_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`completed_at` integer,
	`deleted_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "projects_status_check" CHECK("projects"."status" IN ('active', 'paused', 'done', 'archived'))
);
--> statement-breakpoint
CREATE INDEX `projects_user_status_position_idx` ON `projects` (`user_id`,`status`,`position`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`notes` text,
	`status` text DEFAULT 'todo' NOT NULL,
	`priority` text DEFAULT 'medium' NOT NULL,
	`due_date` text,
	`project_id` text,
	`position` real NOT NULL,
	`source_inbox_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`completed_at` integer,
	`deleted_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "tasks_status_check" CHECK("tasks"."status" IN ('todo', 'in_progress', 'done', 'blocked')),
	CONSTRAINT "tasks_priority_check" CHECK("tasks"."priority" IN ('high', 'medium', 'low'))
);
--> statement-breakpoint
CREATE INDEX `tasks_user_status_position_idx` ON `tasks` (`user_id`,`status`,`position`);--> statement-breakpoint
CREATE INDEX `tasks_user_project_idx` ON `tasks` (`user_id`,`project_id`);--> statement-breakpoint
CREATE INDEX `tasks_user_due_date_idx` ON `tasks` (`user_id`,`due_date`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`telegram_id` text NOT NULL,
	`username` text,
	`first_name` text,
	`last_name` text,
	`language_code` text,
	`timezone` text DEFAULT 'Europe/Prague' NOT NULL,
	`reminders_enabled` integer DEFAULT true NOT NULL,
	`reminder_hour` integer DEFAULT 9 NOT NULL,
	`last_digest_date` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`last_seen_at` integer,
	CONSTRAINT "users_reminder_hour_check" CHECK("users"."reminder_hour" BETWEEN 0 AND 23)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_telegram_id_idx` ON `users` (`telegram_id`);