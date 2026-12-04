// «مكتب المناقصات» (Tender Desk, tenders.elhousenigroup.com) — owner 2026-12-04: «داش بورد … لرفع المناقصات او التعديل علي المناقصات الي
// موجوده علي المنصات … زر … طلب مناقصه محدده … كلهم مع «صنع في» الست». Called only by worker/src/rfqhub.js after its X-Hub-Key check, on
// the existing /api/inquiries/hub route (no new route).
//   The platform's tenders (window.MIGTEND, indexed in worker/src/data.json `t`) are changed through the Control Center content store
//   («مناقصات المنصة», coll "tend", worker/src/content.js upsert / setHidden with publish): the same validation, the same publish (the
//   official source link is required to publish a new tender), every write in cc_audit with the actor «desk:<mailbox>».
//   The «طلب مناقصة محددة» requests are the contact requests whose payload says form = "tender_request" (the page /tender-request/).
//     tmeta · tlist {q, f, region, sector, page, per} · tget {ref} · tsave {ref, f, d} · thide {refs, hide} · treqs
import DATA from "./data.json";
import { upsert, setHidden } from "./content.js";
import { audit } from "./acc-base.js";
import { GOV_CODES, cairoDay } from "./common.js";

const s = (v, max) => String(v == null ? "" : v).slice(0, max || 500).trim();
const jp = (t, d) => { try { const v = JSON.parse(t || ""); return v && typeof v === "object" ? v : d; } catch (e) { return d; } };
const TYPES = ["مناقصة عامة", "مناقصة", "ممارسة عامة", "مناقصة محدودة"];
const GOV_BY_NAME = () => { const m = {}; for (const [code, v] of Object.entries(GOV_CODES)) { const ar = Array.isArray(v) ? v[0] : (v && v.ar) || v; if (ar) m[String(ar)] = code; } return m; };
const govName = code => { const v = GOV_CODES[code]; return Array.isArray(v) ? v[0] : (v && v.ar) || String(v || ""); };

/* DATA.t rows: [ref, type, status, title, entity, governorate name, sector, deadline] → the base key of the content store is "ref|title" */
async function view(env) {
  const rows = (await env.DB.prepare("SELECT * FROM cc_content WHERE coll = 'tend'").all()).results || [];
  const base = new Map(), adds = [];
  for (const r of rows) { if (r.kind === "base") base.set(r.base_key, r); else adds.push(r); }
  const gb = GOV_BY_NAME(), out = [];
  for (const t of DATA.t || []) {
    const key = s(t[0], 200) + "|" + s(t[3], 400), r = base.get(key), live = r && r.live_json ? jp(r.live_json, {}) : {};
    const x = { ref: s(t[0], 80), key, type: live.type || t[1] || "", title: live.title || t[3] || "", entity: live.entity || t[4] || "", gov: live.gov || gb[t[5]] || "",
      sector: live.sector || t[6] || "", deadline: live.deadline || t[7] || "", source_url: live.source_url || "", details: live.details || "", contacts: live.contacts || "",
      title_en: live.title_en || "", entity_en: live.entity_en || "", booklet: live.booklet == null ? "" : live.booklet, bond: live.bond || "",
      manual: false, edited: !!(r && r.live_json && Object.keys(live).length), hidden: !!(r && (r.live_hidden || r.deleted)), row: r || null };
    out.push(x);
  }
  for (const r of adds) {
    if (!r.live_json || r.deleted) continue;
    const d = jp(r.live_json, {});
    out.push({ ref: s(d.ref || r.id, 80), key: "", id: r.id, type: d.type || "", title: d.title || "", entity: d.entity || "", gov: d.gov || "", sector: d.sector || "", deadline: d.deadline || "",
      source_url: d.source_url || "", details: d.details || "", contacts: d.contacts || "", title_en: d.title_en || "", entity_en: d.entity_en || "", booklet: d.booklet == null ? "" : d.booklet, bond: d.bond || "",
      manual: true, edited: false, hidden: !!r.live_hidden, row: r });
  }
  return out;
}
const isOpen = (x, today) => !!x.deadline && x.deadline >= today;   // open through its closing day (worker/src/open.js, owner 2026-12-04)
const findOne = async (env, ref) => (await view(env)).find(x => x.ref === ref);

export async function tenderAction(action, b, env, user) {
  const actor = "desk:" + s(user, 80).replace(/[^\w.@-]/g, "");
  if (action === "treqs") {
    const r = await env.DB.prepare("SELECT ref, status, name, company, email, phone, message, payload_json, governorate, sector, lang, created_at FROM inquiries WHERE kind = 'contact' AND payload_json LIKE ? ORDER BY created_at DESC LIMIT 300").bind('%"form":"tender_request"%').all();
    return { ok: true, items: (r.results || []).map(x => { const p = jp(x.payload_json, {}); return { id: x.ref, at: String(x.created_at || "").replace("T", " ").slice(0, 19),
      f: { name: s(x.name, 120), company: s(x.company, 160), email: s(x.email, 254), phone: s(x.phone, 30), title: s(p.title, 200), sector: s(p.sector || x.sector, 120), region: s(p.region || x.governorate, 100),
        entity: s(p.entity, 160), ref: s(p.tender_ref, 80), value: s(p.value, 80), deadline: s(p.deadline, 10), keywords: s(p.keywords, 200), details: s(x.message, 3500) } }; }) };
  }
  const today = cairoDay();
  if (action === "tmeta") {
    const secs = [...new Set((DATA.t || []).map(t => s(t[6], 120)).filter(Boolean))].sort();
    return { ok: true, regions: Object.keys(GOV_CODES).map(id => ({ id, ar: govName(id) })), sectors: secs.map(x => ({ id: x, ar: x })), types: TYPES.map(x => ({ id: x, ar: x })),
      statuses: [{ id: "", ar: "—" }], today };
  }
  if (action === "tlist") {
    const all = await view(env), q = s(b.q, 120).toLowerCase(), f = s(b.f, 10) || "open", reg = s(b.region, 5), sec = s(b.sector, 120);
    const per = Math.min(100, Math.max(10, +b.per || 50)), page = Math.max(1, +b.page || 1);
    const counts = { open: 0, closed: 0, manual: 0, edited: 0, hidden: 0, all: all.length };
    for (const x of all) { if (x.hidden) counts.hidden++; else if (isOpen(x, today)) counts.open++; else counts.closed++; if (x.manual) counts.manual++; if (x.edited) counts.edited++; }
    let rows = all.filter(x => f === "all" ? true : f === "hidden" ? x.hidden : f === "manual" ? x.manual : f === "edited" ? x.edited : !x.hidden && (f === "open" ? isOpen(x, today) : !isOpen(x, today)));
    if (reg) rows = rows.filter(x => x.gov === reg);
    if (sec) rows = rows.filter(x => x.sector === sec);
    if (q) rows = rows.filter(x => [x.ref, x.title, x.entity].join(" ").toLowerCase().includes(q));
    rows.sort((a, c) => String(c.deadline).localeCompare(String(a.deadline)));
    return { ok: true, total: rows.length, page, per, counts, rows: rows.slice((page - 1) * per, page * per).map(x => ({ ref: x.ref, region: x.gov, sector: x.sector, type: x.type, title: x.title, entity: x.entity,
      published: "", closing: x.deadline, where: x.hidden ? "hidden" : "live", open: isOpen(x, today), manual: x.manual, edited: x.edited, st: "", docs: 0 })) };
  }
  const ref = s(b.ref, 80);
  if (action === "tget") {
    const x = await findOne(env, ref); if (!x) return { ok: false, error: "not_found" };
    return { ok: true, tender: { ref: x.ref, where: x.hidden ? "hidden" : "live", manual: x.manual, edited: x.edited ? ["edit"] : [], edit_info: x.row && x.row.published_at ? { at: x.row.published_at, by: x.row.published_by } : null,
      f: { country: x.gov, sector: x.sector, type: x.type, title: x.title, title_en: x.title_en, body: x.details, body_en: "", entity: x.entity, entity_en: x.entity_en, published: "", closing: x.deadline, value: String(x.booklet) },
      d: { no: x.ref, comp: "", usd: "", email: "", orig: x.source_url, fund: ["", ""], work: ["", ""], ct: String(x.contacts || "").split("\n").filter(Boolean).map(l => { const i = l.indexOf(":"); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : ["", l.trim()]; }), docs: [], st: "" } } };
  }
  const who = { at: undefined, actor_id: actor, actor_email: s(user, 254), actor_role: "desk", target_type: "content" };
  if (action === "tsave") {
    const f = b.f || {}, d = b.d || {};
    const ct = (Array.isArray(d.ct) ? d.ct : []).map(c => Array.isArray(c) ? (s(c[0], 60) ? s(c[0], 60) + ": " : "") + s(c[1], 200) : "").filter(Boolean).join("\n");
    const fields = { type: TYPES.includes(s(f.type, 40)) ? s(f.type, 40) : TYPES[0], title: s(f.title, 300), title_en: s(f.title_en, 300), entity: s(f.entity, 160), entity_en: s(f.entity_en, 160),
      sector: s(f.sector, 120), deadline: s(f.closing, 10), gov: s(f.country, 4).toUpperCase(), source_url: s(d.orig, 500), details: s(f.body, 2000), contacts: ct.slice(0, 1000) };
    if (fields.gov) fields.gov_name = govName(fields.gov);
    if (/^\d+$/.test(s(f.value, 20))) fields.booklet = +s(f.value, 20);
    for (const k of Object.keys(fields)) if (fields[k] === "") delete fields[k];
    const x = ref ? await findOne(env, ref) : null;
    if (ref && !x) return { ok: false, error: "not_found" };
    const aid = await audit(env, { ...who, action: ref ? "desk.tender.update" : "desk.tender.create", target_id: ref || "new", summary: "مكتب المناقصات / Tender Desk", after: fields });
    const o = { coll: "tend", fields, publish: true, by: actor, source: "admin", reason: "tender desk" };
    const r = !x ? await upsert(env, o) : x.manual ? await upsert(env, { ...o, kind: "add", id: x.id }) : await upsert(env, { ...o, kind: "base", base_key: x.key });
    const out = (r.item && (r.item.live || r.item.draft)) || {};
    try { await env.DB.prepare("UPDATE cc_audit SET target_id = ? WHERE id = ?").bind(s(out.ref || r.item.id || ref, 160), aid).run(); } catch (e) { /* the row stays */ }
    return { ok: true, ref: s(out.ref || ref || (r.item && r.item.id), 80), new: !ref };
  }
  if (action === "thide") {
    const refs = (Array.isArray(b.refs) ? b.refs : [ref]).map(v => s(v, 80)).filter(Boolean).slice(0, 50);
    for (const k of refs) {
      const x = await findOne(env, k); if (!x) continue;
      await audit(env, { ...who, action: b.hide ? "desk.tender.hide" : "desk.tender.show", target_id: k, summary: "مكتب المناقصات / Tender Desk" });
      await setHidden(env, { coll: "tend", ...(x.manual ? { id: x.id } : { base_key: x.key }), hidden: !!b.hide, publish: true, by: actor });
    }
    return { ok: true };
  }
  return { ok: false, error: "made_unsupported" };
}
