CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE VIEW IF NOT EXISTS requirements AS SELECT w.id AS workspace, p.value ->> 'id' AS project, r.value ->> 'id' AS requirement, r.value ->> 'v' AS version, r.value ->> 'status' AS status, r.value ->> 'text' AS text FROM workspaces w, json_each(w.payload, '$.projects') p, json_each(p.value,'$.records') r;
--> statement-breakpoint
CREATE VIEW IF NOT EXISTS audit_events AS SELECT w.id AS workspace, e.value ->> 'id' AS event, e.value ->> 'user' AS actor, e.value ->> 'action' AS action, e.value ->> 'at' AS created_at FROM workspaces w, json_each(w.payload,'$.events') e;

