-- 0020_staff_role_profiles.sql — the team role «profiles» («لوحة بروفايلات الشركات», owner 2026-12-15: a dashboard on Made in Egypt
-- that only adds company profiles to the directory, live at once, and edits only the profiles its member added; /profiles-desk/,
-- /api/team/profiles*, worker/src/acc-team.js + content.js profileSave).
-- cc_staff.role carries a CHECK of the allowed roles (0006). SQLite cannot change a CHECK in place, so this migration rebuilds the
-- table with 'profiles' added: a copy of every row (no row changes), the old table dropped, the copy renamed. Run it with
-- «allow_destructive» ticked (the DROP is of the old copy only — every row is in the new table first). Safe to re-run: each run rebuilds
-- the same table from the current rows. Until it is applied, granting the role «profiles» in «الفريق» answers an error and nothing else
-- changes (the other roles keep working).
-- Apply: Actions → d1-migrate → migration 0020_staff_role_profiles.sql, confirm migate-db, allow_destructive ✓ (backup first, as always).
CREATE TABLE IF NOT EXISTS cc_staff_v20 (
  member_id   TEXT PRIMARY KEY,
  role        TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'editor', 'support', 'seo', 'data', 'profiles')),
  note        TEXT NOT NULL DEFAULT '',
  added_by    TEXT NOT NULL DEFAULT '',
  added_at    TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  disabled_at TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO cc_staff_v20 (member_id, role, note, added_by, added_at, updated_at, disabled_at)
  SELECT member_id, role, note, added_by, added_at, updated_at, disabled_at FROM cc_staff;
DROP TABLE cc_staff;
ALTER TABLE cc_staff_v20 RENAME TO cc_staff;
