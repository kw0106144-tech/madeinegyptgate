-- 0023_partners.sql — «شراكات صناعية» (worker/src/partners.js, owner 2026-12-31): a member posts that he looks for a partner (an alliance to
-- bid for a tender, idle or needed production capacity, an export agent, an expansion partner); the team reviews every post before it goes
-- live; other members ask to join (a message, never contact details); once the poster accepts, the team introduces the two sides.
-- Purely additive and idempotent (CREATE … IF NOT EXISTS): safe to re-run. Until it is applied the API answers 503 partners_off.
-- Apply ONLY through GitHub → Actions → d1-migrate with migration = 0023_partners.sql (backup first). Rollback: nothing reads these tables
-- without the switch partners_board; the old code ignores them.
CREATE TABLE IF NOT EXISTS partner_posts (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  kind TEXT NOT NULL,                       -- tender_alliance | capacity_offer | capacity_need | export_agent | expansion
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  needs TEXT NOT NULL DEFAULT '',
  offers TEXT NOT NULL DEFAULT '',
  sector TEXT NOT NULL DEFAULT '',
  gov TEXT NOT NULL DEFAULT '',
  tender_ref TEXT NOT NULL DEFAULT '',      -- a tender / RFQ page of this site (/tender-item/<slug>/ …), optional
  closing TEXT NOT NULL DEFAULT '',         -- YYYY-MM-DD, optional (a tender's closing day)
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | live | rejected | closed | deleted
  review_note TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS partner_posts_status ON partner_posts (status, created_at);
CREATE INDEX IF NOT EXISTS partner_posts_member ON partner_posts (member_id, created_at);
CREATE TABLE IF NOT EXISTS partner_requests (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  from_member TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent',      -- sent | accepted | declined | withdrawn
  created_at TEXT NOT NULL,
  decided_at TEXT,
  UNIQUE (post_id, from_member)
);
CREATE INDEX IF NOT EXISTS partner_requests_post ON partner_requests (post_id, created_at);
CREATE INDEX IF NOT EXISTS partner_requests_from ON partner_requests (from_member, created_at);
