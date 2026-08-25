ALTER TABLE `tasks` ADD `quick` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `tasks_user_quick_idx` ON `tasks` (`user_id`,`quick`);