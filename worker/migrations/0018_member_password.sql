-- 0018_member_password.sql — «الدخول بالباسورد» (owner request 2026-12-13): a member account the platform team creates in the Control Center
-- may get a password; that member signs in with e-mail + password OR with the e-mail code. src/member-password.js:
--   * one row per member: PBKDF2-SHA256 hash ("pbkdf2$<iterations>$<salt>$<hash>"), who set it (the actor, never the password) and when;
--   * staff / admin accounts never get one; the row goes with the member's deletion (acc-members.js).
-- Purely additive and safe to re-run (CREATE … IF NOT EXISTS). Until it is applied: POST /api/auth/password → 503 password_off and the
-- Control Center refuses to set a password (503 password_off); everything else works as before.
-- Apply (after the Worker code is live): Actions → d1-migrate → migration = 0018_member_password.sql, confirm = migate-db.
CREATE TABLE IF NOT EXISTS member_passwords (
  member_id TEXT PRIMARY KEY,
  hash      TEXT NOT NULL,
  set_by    TEXT NOT NULL DEFAULT '',
  set_at    TEXT NOT NULL
);
