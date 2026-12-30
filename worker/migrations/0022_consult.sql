-- 0022_consult.sql — «استشارات» (owner 2026-12-30: «زر اسمه استشارات ويبقي فيه خانة قراءة الكراسات وتفريغ المتطلبات وبناء هيكل العرض
-- الفني»; members by plan; Claude from Anthropic). One row per booklet analysis (worker/src/consult.js): the member, the file's name, kind
-- and size (never the file), the structured result (shown to its owner only; kept 90 days, blanked at once by «امسح»: status 'deleted'),
-- the token counts. The month's allowance counts running + done + deleted rows. Purely additive and safe to re-run.
-- Until it is applied, POST /api/me/consult answers 503 consult_off and the switch consult_tool stays locked.
-- Apply: Actions → d1-migrate → migration 0022_consult.sql, confirm migate-db (backup first, as always).
CREATE TABLE IF NOT EXISTS consult_jobs (
  id          TEXT PRIMARY KEY,
  member_id   TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'running',
  file_name   TEXT NOT NULL DEFAULT '',
  file_kind   TEXT NOT NULL DEFAULT '',
  file_bytes  INTEGER NOT NULL DEFAULT 0,
  lang        TEXT NOT NULL DEFAULT 'ar',
  title       TEXT NOT NULL DEFAULT '',
  result_json TEXT NOT NULL DEFAULT '',
  error_code  TEXT NOT NULL DEFAULT '',
  model       TEXT NOT NULL DEFAULT '',
  in_tokens   INTEGER NOT NULL DEFAULT 0,
  out_tokens  INTEGER NOT NULL DEFAULT 0,
  ms          INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  done_at     TEXT NOT NULL DEFAULT '',
  expires_at  TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS consult_jobs_member ON consult_jobs (member_id, created_at);
CREATE INDEX IF NOT EXISTS consult_jobs_day ON consult_jobs (created_at);
