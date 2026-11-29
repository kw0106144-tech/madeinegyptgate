-- 0017_orders.sql — «الطلبيات»: the order lifecycle after a quote (owner decision 2026-11-29: «الطلبات لازم تتقدم ويترد عليها … عن طريق
-- الداش بورد … يبعت الكوتيشن من المنصة للمشتري ولو المشتري وافق يتبعت امر شراء وبعدها التسليم والتسلّم … واحنا كادارة يجيلنا ايه الطلبيات
-- اللي تمت وحالتها ومدي رضاء المشتري عن المنصة وعملاءها»). src/orders.js:
--   * a quote reaches the buyer ONLY from a registered member's dashboard («طلبات واردة لي», table quotes); e-mail is only the notice;
--   * the buyer (the signed tracking link of the receipt e-mail, or signed in with the same mailbox) accepts ONE quote of the request or
--     declines quotes (quote_decisions);
--   * acceptance issues the purchase order (purchase_orders, one per request): PO-<ref>-<n>, the quote's price / terms and the request's
--     items, the buyer's and the supplier's company names, the date — both get it by e-mail with its printable page (and a PDF);
--   * the supplier marks it «تم الشحن / جاري التسليم» (shipped) then «تم التسليم» (delivered) from his dashboard; the buyer confirms
--     «تم الاستلام» (received) from the tracking page and rates the supplier and the platform 1–5 with a comment (order_ratings);
--     one automatic reminder 3 days after «تم التسليم» (reminded_at);
--   * the Control Center («الطلبيات وأوامر الشراء») reads the pipeline, the counts per stage and the average ratings; the owner's daily
--     report gets a short block.
-- Prices come only from the member's quote; nothing is invented. The buyer's e-mail / phone never appear on a purchase order (contact goes
-- on through the platform, as before). Purchase orders and ratings are business records: they are kept when a member is deleted.
-- Without these tables the code keeps nothing new: the order endpoints answer 503 orders_off, quotes still reach the buyer as before.
-- Purely additive and idempotent (CREATE … IF NOT EXISTS only): safe to re-run.
-- Apply ONLY with the manual workflow: GitHub → Actions → d1-migrate → migration = 0017_orders.sql, confirm = migate-db (backup first).
CREATE TABLE IF NOT EXISTS quote_decisions (
  quote_id     INTEGER PRIMARY KEY,                     -- quotes.id
  inquiry_id   TEXT NOT NULL,
  route_id     TEXT NOT NULL,
  decision     TEXT NOT NULL CHECK (decision IN ('accepted', 'declined')),
  reason       TEXT NOT NULL DEFAULT '',                -- the buyer's reason for a decline (optional; reaches the supplier)
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS quote_decisions_inq ON quote_decisions(inquiry_id);
CREATE TABLE IF NOT EXISTS purchase_orders (
  id            TEXT PRIMARY KEY,                       -- random 16 hex (the printable page's signed link names it)
  po_no         TEXT NOT NULL UNIQUE,                   -- PO-<ref without MIG->-<n>, e.g. PO-26-7KQ2MX-1
  inquiry_id    TEXT NOT NULL UNIQUE,                   -- one purchase order per request
  ref           TEXT NOT NULL,                          -- inquiries.ref
  quote_id      INTEGER NOT NULL,                       -- the accepted quotes.id
  route_id      TEXT NOT NULL,                          -- inquiry_routes.id of the supplier
  supplier_id   TEXT NOT NULL,                          -- members.id of the supplier
  buyer_user_id TEXT NOT NULL DEFAULT '',               -- members.id of the buyer when known
  buyer_name    TEXT NOT NULL DEFAULT '',               -- snapshots at issue time (first name, company): never an e-mail or a phone
  buyer_company TEXT NOT NULL DEFAULT '',
  supplier_name TEXT NOT NULL DEFAULT '',
  about         TEXT NOT NULL DEFAULT '',               -- what is ordered (the request's product / title)
  items_json    TEXT NOT NULL DEFAULT '[]',             -- the request's items
  terms_json    TEXT NOT NULL DEFAULT '{}',             -- the quote (price, currency, moq, lead_time, validity, note) + delivery details of the request
  price         TEXT NOT NULL DEFAULT '',               -- the quote's price, as the member wrote it
  currency      TEXT NOT NULL DEFAULT 'EGP',
  status        TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'shipped', 'delivered', 'received')),
  ship_note     TEXT NOT NULL DEFAULT '',               -- the supplier's note when shipping (carrier, expected date …)
  issued_at     TEXT NOT NULL,
  shipped_at    TEXT NOT NULL DEFAULT '',
  delivered_at  TEXT NOT NULL DEFAULT '',
  received_at   TEXT NOT NULL DEFAULT '',
  reminded_at   TEXT NOT NULL DEFAULT '',               -- the one reminder to confirm receipt / rate ('' = not yet)
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS purchase_orders_supplier ON purchase_orders(supplier_id, issued_at);
CREATE INDEX IF NOT EXISTS purchase_orders_status ON purchase_orders(status, delivered_at);
CREATE INDEX IF NOT EXISTS purchase_orders_buyer ON purchase_orders(buyer_user_id, issued_at);
CREATE TABLE IF NOT EXISTS order_ratings (
  po_id            TEXT PRIMARY KEY,                    -- purchase_orders.id (one rating per order)
  inquiry_id       TEXT NOT NULL,
  supplier_id      TEXT NOT NULL,
  supplier_stars   INTEGER NOT NULL CHECK (supplier_stars BETWEEN 1 AND 5),
  supplier_comment TEXT NOT NULL DEFAULT '',            -- reaches the supplier and the platform team
  platform_stars   INTEGER NOT NULL CHECK (platform_stars BETWEEN 1 AND 5),
  platform_comment TEXT NOT NULL DEFAULT '',            -- the platform team only
  created_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS order_ratings_supplier ON order_ratings(supplier_id, created_at);
CREATE INDEX IF NOT EXISTS order_ratings_day ON order_ratings(created_at);
