-- Demo user with sample data (M1 acceptance). Idempotent: fixed IDs + INSERT OR IGNORE.
-- The demo telegram_id is a fake value; a real /start upsert never collides with it.

INSERT OR IGNORE INTO users (id, telegram_id, username, first_name, created_at, updated_at)
VALUES ('01SEED000000000000000000AA', 'demo-seed-user', 'demo', 'Demo', unixepoch()*1000, unixepoch()*1000);

INSERT OR IGNORE INTO projects (id, user_id, title, goal, status, position, created_at, updated_at)
VALUES ('01SEED000000000000000000P1', '01SEED000000000000000000AA',
        'Ship the planner', 'Replace the old system', 'active', 1.0, unixepoch()*1000, unixepoch()*1000);

INSERT OR IGNORE INTO tasks (id, user_id, title, status, priority, due_date, project_id, position, created_at, updated_at)
VALUES
  ('01SEED000000000000000000T1', '01SEED000000000000000000AA',
   'Overdue example', 'todo', 'high', date('now', '-2 day'), '01SEED000000000000000000P1', 1.0, unixepoch()*1000, unixepoch()*1000),
  ('01SEED000000000000000000T2', '01SEED000000000000000000AA',
   'Due today example', 'in_progress', 'medium', date('now'), '01SEED000000000000000000P1', 2.0, unixepoch()*1000, unixepoch()*1000),
  ('01SEED000000000000000000T3', '01SEED000000000000000000AA',
   'No due date example', 'todo', 'low', NULL, NULL, 3.0, unixepoch()*1000, unixepoch()*1000);

INSERT OR IGNORE INTO inbox_items (id, user_id, title, body, type, status, source, created_at, updated_at)
VALUES
  ('01SEED000000000000000000B1', '01SEED000000000000000000AA',
   'Idea from the bot', 'Longer body text lands here', 'idea', 'new', 'bot', unixepoch()*1000, unixepoch()*1000),
  ('01SEED000000000000000000B2', '01SEED000000000000000000AA',
   'A quick note', NULL, 'note', 'new', 'bot', unixepoch()*1000, unixepoch()*1000);
