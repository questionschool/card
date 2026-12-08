CREATE TABLE question_text (
  card_id TEXT NOT NULL,
  field TEXT NOT NULL CHECK (field IN ('question','action')),
  text TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  PRIMARY KEY (card_id,field)
);
--> statement-breakpoint
CREATE TABLE admin_session (digest TEXT PRIMARY KEY NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE login_window (client TEXT PRIMARY KEY NOT NULL, started INTEGER NOT NULL, attempts INTEGER NOT NULL);
