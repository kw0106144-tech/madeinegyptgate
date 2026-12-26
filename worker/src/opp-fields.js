/* Members-only opportunities (owner decision 2026-11-28): the Control Center collections whose published edits carry locked fields, and
   those fields (the same split as tools/opp_split.js for the data files). The public overlay (/data/overlay.js, content.js
   compileOverlay) leaves them out; GET /api/me/opps (opp-lock.js) gives them to a member whose plan covers them, and data/opp-full.js
   puts them back into the page's overlay data before the data files are applied. No import: shared by content.js and opp-lock.js. */
export const OVL_LOCK = {
  tend: ["entity", "entity_en", "booklet", "bond", "source_url", "details", "contacts"],
  rfq: ["details", "details_en", "delivery", "qty"],
  award: ["winner_ar", "winner_en", "awarding_entity_ar", "awarding_entity_en", "value_egp_million", "value_usd_million", "value_eur_million", "value_million", "currency", "ref", "source_url"],
  opp: ["entity_ar", "entity_en", "bid_bond_egp", "booklet_price_egp", "estimated_value", "currency", "source_url", "detail_url", "via", "note"],
  intl: ["entity_ar", "entity_en", "estimated_value", "currency", "source_url", "source_name"],
  proj: ["value", "owner", "contractor", "consultant", "updates", "source_url"],
};
/* the market of each collection for the plan check (an international tender's own market is in the record) */
export const OVL_KIND = { tend: "tenders", rfq: "rfqs", award: "awards", opp: "tenders", intl: "tenders", proj: "projects" };
/* THE SOURCE OF A TENDER IS FOR NOBODY (owner decision 2026-12-17, tools/opp_split.js): a published edit of a tender (tend, opp, intl) or
   of a contract award (award) loses its source fields in BOTH parts — never in the public overlay, never in what a member reads; the
   Control Center's own copy (cc_content) keeps them for the team. An RFQ keeps its source: the rfq collection, and a tender record whose
   category is «rfq». A tender's contacts keep their phones / e-mails / address, never the notice's link. */
export const SRC_COLLS = ["tend", "opp", "intl", "award", "proj"];   // proj: khaled 2026-12-26, a project's source is for nobody
export const SRC_KEY = /^(?:source_url|source_name|source_name_en|source|detail_url|notice_url|via)$/;
const isRfqRec = rec => String((rec && rec.category) || "").trim().toLowerCase() === "rfq";
export const srcHidden = (coll, rec) => SRC_COLLS.includes(coll) && !(coll !== "award" && coll !== "tend" && isRfqRec(rec));
/* a list of contacts without the notice's link (any shape: an array of objects, else as it is) */
export function contactsNoSource(v) {
  if (!Array.isArray(v)) return v;
  return v.map(c => { if (!c || typeof c !== "object" || Array.isArray(c)) return c; const o = {}; for (const [k, x] of Object.entries(c)) if (!SRC_KEY.test(k)) o[k] = x; return o; });
}
/* the key an edit is published under: an award's own key is «title|date|<source link>» (content.js COLLS.award), so the overlay and the
   members' answer carry «title|date|» — data/mig-overlay.js finds the row by its title and date (the public copy has no link) */
export const pubKey = (coll, key) => { const k = String(key == null ? "" : key); if (coll !== "award") return k; const p = k.split("|"); return p.length >= 3 ? p[0] + "|" + p[1] + "|" : k; };
/* rec → [public part, locked part] (the project updates keep their dates in the public part) */
export function splitRec(coll, rec) {
  const L = OVL_LOCK[coll]; if (!L || !rec || typeof rec !== "object") return [rec, null];
  const pub = {}, lock = {}, hide = srcHidden(coll, rec);
  for (const [k, v] of Object.entries(rec)) {
    if (hide && SRC_KEY.test(k)) continue;
    if (hide && k === "contacts") { lock[k] = contactsNoSource(v); continue; }
    if (!L.includes(k)) { pub[k] = v; continue; }
    lock[k] = v;
    if (coll === "proj" && k === "updates" && Array.isArray(v)) pub[k] = v.map(u => (Array.isArray(u) ? [u[0], ""] : u));
  }
  if (!hide && SRC_COLLS.includes(coll) && Object.keys(lock).length) lock._rfq = 1; // an RFQ's (category «rfq»): opp-lock.js keeps its source
  return [pub, Object.keys(lock).length ? lock : null];
}
