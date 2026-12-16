-- 0021_profile_clients.sql — the company's own account on «لوحة بروفايلات الشركات» (owner 2026-12-16: «عاوز يبقا لكل بروفايل يوزر نيم
-- وباسورد اسلمهم للعميل عشان لو حب يعدل بروفايلو»). The profiles team sets a user name + password for one profile of the board and hands
-- them to the company, which signs in at /profiles-desk/ and edits that profile only (worker/src/profile-clients.js, acc-team.js /client/*).
-- One row per profile; pw = PBKDF2-SHA256 (member-password.js hashPassword), never a plain password. Purely additive and safe to re-run.
-- Until it is applied, the account buttons answer 503 clients_off and everything else on the board keeps working.
-- Apply: Actions → d1-migrate → migration 0021_profile_clients.sql, confirm migate-db (backup first, as always).
CREATE TABLE IF NOT EXISTS cc_profile_clients (
  username    TEXT PRIMARY KEY,
  profile_id  TEXT NOT NULL UNIQUE,
  pw          TEXT NOT NULL,
  created_by  TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  last_login  TEXT NOT NULL DEFAULT '',
  fails       INTEGER NOT NULL DEFAULT 0,
  fail_day    TEXT NOT NULL DEFAULT '',
  disabled_at TEXT NOT NULL DEFAULT ''
);
