CREATE TABLE `event_dates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`event_id` integer NOT NULL,
	`start` text NOT NULL,
	`end` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `event_dates_event_id` ON `event_dates` (`event_id`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`source_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`image_url` text,
	`image_credit` text,
	`venue_name` text,
	`address` text,
	`city` text,
	`category` text,
	`price_text` text,
	`url` text,
	`first_date` text NOT NULL,
	`last_date` text NOT NULL,
	`hidden` integer DEFAULT false NOT NULL,
	`editorial_note` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `events_source_source_id` ON `events` (`source`,`source_id`);--> statement-breakpoint
CREATE INDEX `events_last_date` ON `events` (`last_date`);--> statement-breakpoint
CREATE TABLE `ingest_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`started_at` text NOT NULL,
	`finished_at` text NOT NULL,
	`ok` integer NOT NULL,
	`inserted` integer NOT NULL,
	`updated` integer NOT NULL,
	`error` text
);
--> statement-breakpoint
CREATE TABLE `week_selections` (
	`week_start` text NOT NULL,
	`event_id` integer NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`week_start`, `event_id`),
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE cascade
);
