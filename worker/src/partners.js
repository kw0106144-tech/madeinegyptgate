/* «شراكات صناعية» — industrial partnerships (owner 2026-12-31: «ضيفها في منصات المناقصات وميد إن»). Migration 0023 (partner_posts,
   partner_requests); switch partners_board («🛠️ المطوّر» → «المزايا», default OFF: 503 feature_off); without 0023 → 503 partners_off.
   A member posts that he looks for a partner — KINDS: an alliance to bid for a tender (tender_alliance: the items one factory cannot cover),
   idle capacity offered (capacity_offer), capacity needed (capacity_need), an export agent / distributor (export_agent), an expansion
   partner (expansion). The TEAM reviews every post before it goes live (Control Center «شراكات صناعية», permission content.publish).
   Other members ask to join with a short message; the poster accepts or declines; once he accepts, the team introduces the two sides.
   Rules (CLAUDE.md 2.5 / 2.6, owner decisions 2026-11-29): no phone, e-mail, link or social account in any text (contacts.js contactIn →
   422 contact_in_text); no promise of returns or profit percentages (→ 422 no_returns: public offers of investment returns need a licence
   and the platform never makes them); the board shows the sector, governorate and kind, NEVER the company's name or contacts — the names
   reach the two sides only after an accepted request, through the team. Plan rule: posts a month = matrix key «partners» (planLimit;
   0 = not available — browsing and asking to join need a paid plan too: effPlan not visitor / profile). Full e-mail-code sign-in only.
   Member routes (all under /api/me, no new Worker route):
     GET    /api/me/partners/board?kind=&sector=&gov=&q=   → live posts (anonymous), newest first, 100 max
     GET    /api/me/partners                               → {state, posts (mine, each with the requests it received), sent (my requests)}
     POST   /api/me/partners                               {kind, title, body, needs?, offers?, sector?, gov?, tender_ref?, closing?} → 201 pending
     POST   /api/me/partners/<id>                          {action: "close"} · DELETE /api/me/partners/<id> (mine only)
     POST   /api/me/partners/<id>/request                  {message} → 201 (one per post per member, 10 a day)
     POST   /api/me/partners/requests/<rid>                {action: "accept" | "decline"} (the poster) · {action: "withdraw"} (the sender)
   Control Center (acc.js): GET /api/admin/cc/partners?status= · POST /api/admin/cc/partners/<id> {status: live | rejected | closed, note}
   (audited partner.review; the member is told in his notifications). */
import { line, str, now, hex, rateOk, ipHash, mail, adminEmails, site, notify, planLimit, effPlan, cairoDay } from "./common.js";
import { authUser, isLinkSession } from "./auth.js";
import { featureOn, offMessage, partnersStoreOn } from "./flags.js";
import { contactIn, CONTACT_ERR } from "./contacts.js";
import { ccJson, ccErr, ccPreflight, fail, body as readBody, all, first, batch, auditStmt, errOf } from "./acc-base.js";

export const KINDS = ["tender_alliance", "capacity_offer", "capacity_need", "export_agent", "expansion"];
export const KIND_NAME = { tender_alliance: ["تحالف لدخول مناقصة", "Tender alliance"], capacity_offer: ["طاقة إنتاجية متاحة", "Capacity available"],
  capacity_need: ["مطلوب طاقة إنتاجية", "Capacity needed"], export_agent: ["وكيل أو موزّع للتصدير", "Export agent / distributor"], expansion: ["شريك توسعة", "Expansion partner"] };
export const POST_DAYS = 60;                     // a post without a closing day stays up 60 days
export const REQ_PER_DAY = 10, POSTS_PER_HOUR = 4;
const LIM = { title: [8, 120], body: [30, 2000], needs: 600, offers: 600, message: [10, 800] };
const ID_RX = /^pp-[0-9a-f]{10}$/, SLUG_RX = /^[a-z0-9][a-z0-9-]{0,59}$/, DAY_RX = /^\d{4}-\d{2}-\d{2}$/;
/* a public promise of returns («عائد 30%», «أرباح مضمونة», "ROI 40%") is an investment offer: never on this board */
export const RETURNS_RX = /(عائد|أرباح|ارباح|ربح|ربحية|عوائد|فايدة|فائدة|return|roi|profit|yield)[^.\n]{0,40}?(\d+\s*(%|٪|في\s*المية|بالمائة|percent))|(\d+\s*(%|٪)\s*[^.\n]{0,20}?(عائد|أرباح|ارباح|ربح|سنوي|شهري|return|roi|profit))|(أرباح|عائد|ربح)\s*(مضمون|مضمونة|ثابت|ثابتة)|guaranteed\s+(return|profit)/i;
const RETURNS_ERR = "ماتكتبش نسب أرباح أو عائد مضمون: المنصة مابتعرضش عروض استثمار. اكتب إنت محتاج إيه وبتقدّم إيه / no profit percentages or guaranteed returns: the platform does not carry investment offers — write what you need and what you bring";
export const toAscii = s => String(s || "").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
const paidPlan = m => !["visitor", "profile"].includes(effPlan(m));
const iso = ms => new Date(ms).toISOString();

/* a tender / RFQ page of this site only (never another site's link: that is a contact route) */
export function tenderRef(v, env) {
  let s = line(v, 300);
  if (!s) return "";
  const host = site(env).replace(/\/$/, "");
  for (const h of [host, host.replace("://", "://www.")]) if (s.startsWith(h)) s = s.slice(h.length);
  s = s.split("#")[0].split("?")[0];
  return /^\/(?:en\/)?(?:tender-item|rfq|tenders|projects)\/[A-Za-z0-9\u0600-\u06FF%._-]{1,160}\/?$/.test(s) ? s : null;
}
/* the post's text checks: lengths, no contacts, no promised returns */
export function checkPost(b, env) {
  const kind = line(b.kind, 30), title = line(b.title, LIM.title[1]), text = str(b.body, LIM.body[1]), needs = str(b.needs, LIM.needs), offers = str(b.offers, LIM.offers);
  const sector = line(b.sector, 60).toLowerCase(), gov = line(b.gov, 60).toLowerCase(), closing = line(toAscii(b.closing), 10);
  const errors = [];
  if (!KINDS.includes(kind)) errors.push({ field: "kind", code: "invalid", msg: KINDS.join(" | ") });
  if (title.length < LIM.title[0]) errors.push({ field: "title", code: "short", msg: "≥ " + LIM.title[0] });
  if (text.length < LIM.body[0]) errors.push({ field: "body", code: "short", msg: "≥ " + LIM.body[0] });
  if (sector && !SLUG_RX.test(sector)) errors.push({ field: "sector", code: "invalid", msg: "slug" });
  if (gov && !SLUG_RX.test(gov)) errors.push({ field: "gov", code: "invalid", msg: "slug" });
  if (closing && (!DAY_RX.test(closing) || isNaN(Date.parse(closing + "T00:00:00Z")))) errors.push({ field: "closing", code: "invalid", msg: "YYYY-MM-DD" });
  else if (closing && closing < cairoDay()) errors.push({ field: "closing", code: "past", msg: "≥ today" });
  const ref = tenderRef(b.tender_ref, env);
  if (ref === null) errors.push({ field: "tender_ref", code: "invalid", msg: "a tender / RFQ page of this site" });
  if (errors.length) fail(422, "validation", "راجع البيانات / check the fields", { errors });
  for (const [f, v] of [["title", title], ["body", text], ["needs", needs], ["offers", offers]]) {
    if (contactIn(v, env)) fail(422, "contact_in_text", CONTACT_ERR, { errors: [{ field: f, code: "contact_in_text" }] });
    if (RETURNS_RX.test(toAscii(v))) fail(422, "no_returns", RETURNS_ERR, { errors: [{ field: f, code: "no_returns" }] });
  }
  return { kind, title, body: text, needs, offers, sector, gov, tender_ref: ref || "", closing };
}
/* the board's view: never the company, never the member id */
const boardOut = r => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, needs: r.needs, offers: r.offers, sector: r.sector, gov: r.gov, tender_ref: r.tender_ref, closing: r.closing, created_at: r.created_at, expires_at: r.expires_at });
const mineOut = r => ({ ...boardOut(r), status: liveNow(r) ? "live" : (r.status === "live" ? "expired" : r.status), review_note: r.status === "rejected" ? r.review_note : "" });
const liveNow = (r, t = now()) => r.status === "live" && String(r.expires_at) > t;
const monthStart = () => cairoDay().slice(0, 8) + "01T00:00:00.000Z";
async function usedThisMonth(env, mid) { const r = await first(env, "SELECT COUNT(*) AS n FROM partner_posts WHERE member_id = ? AND created_at >= ?", mid, iso(Date.parse(monthStart()) - 3 * 3600000)); return r ? Number(r.n) || 0 : 0; }

async function alertTeam(env, subjectAr, subjectEn, ar, en, id) {
  try {
    let i = 0;
    for (const to of adminEmails(env)) await mail(env, { id: `teamneed-partners-${id}-${i++}`, tpl: "team_needs_alert", to, lang: "ar", subject: `[مطلوب رد الإدارة] ${subjectAr} / [Action needed] ${subjectEn}`, ar, en });
  } catch (e) { console.warn("partners alert", (e && e.message) || "error"); }
}
async function tell(env, mid, n) { try { await notify(env, mid, { kind: "partners", url: "/partners/#mine", ...n }); } catch (e) { /* notifications are best effort */ } }

/* ---------- the member: /api/me/partners* ---------- */
export async function handlePartners(req, env, ctx) {
  env = env || {}; if (!ctx || typeof ctx.waitUntil !== "function") ctx = { waitUntil() {} };
  if (req.method === "OPTIONS") return ccPreflight(req, env);
  try {
    if (!env.DB) return ccErr(req, env, 503, "store_off", "store not configured");
    if (!(await featureOn(env, "partners_board"))) return ccErr(req, env, 503, "feature_off", offMessage("partners_board"), { feature: "partners_board" });
    if (!(await partnersStoreOn(env))) return ccErr(req, env, 503, "partners_off", "الشراكات الصناعية لسه مش متاحة / industrial partnerships are not available yet");
    const m = await authUser(req, env);
    if (!m) return ccErr(req, env, 401, "unauthorized", "sign in required");
    if (isLinkSession(m)) return ccErr(req, env, 403, "full_login_required", "سجّل دخولك بكود على الإيميل الأول / sign in with an e-mail code first", { login: "code" });
    const path = new URL(req.url).pathname.replace(/^\/api\/me\/partners/, "") || "/";
    const allow = planLimit(m, "partners"), paid = paidPlan(m);
    const state = async () => { const used = await usedThisMonth(env, m.id); return { plan: effPlan(m), paid, allowance: allow, used, left: allow < 0 ? -1 : Math.max(0, allow - used), kinds: KINDS, post_days: POST_DAYS }; };

    if (path === "/board" && req.method === "GET") {
      if (!paid) return ccJson(req, env, { locked: true, count: (await first(env, "SELECT COUNT(*) AS n FROM partner_posts WHERE status = 'live' AND expires_at > ?", now()) || { n: 0 }).n, state: await state() });
      const u = new URL(req.url), w = ["status = 'live'", "expires_at > ?"], a = [now()];
      const kind = line(u.searchParams.get("kind"), 30), sector = line(u.searchParams.get("sector"), 60), gov = line(u.searchParams.get("gov"), 60), q = line(u.searchParams.get("q"), 80);
      if (KINDS.includes(kind)) { w.push("kind = ?"); a.push(kind); }
      if (SLUG_RX.test(sector)) { w.push("sector = ?"); a.push(sector); }
      if (SLUG_RX.test(gov)) { w.push("gov = ?"); a.push(gov); }
      if (q.length >= 2) { w.push("(title LIKE ? OR body LIKE ? OR needs LIKE ? OR offers LIKE ?)"); const like = "%" + q.replace(/[%_]/g, "") + "%"; a.push(like, like, like, like); }
      const rows = await all(env, `SELECT * FROM partner_posts WHERE ${w.join(" AND ")} ORDER BY created_at DESC LIMIT 100`, ...a);
      const mine = new Set((await all(env, "SELECT post_id FROM partner_requests WHERE from_member = ?", m.id)).map(r => r.post_id));
      return ccJson(req, env, { items: rows.map(r => ({ ...boardOut(r), own: r.member_id === m.id, asked: mine.has(r.id) })), state: await state() });
    }
    if (path === "/" && req.method === "GET") {
      const posts = await all(env, "SELECT * FROM partner_posts WHERE member_id = ? AND status != 'deleted' ORDER BY created_at DESC LIMIT 50", m.id);
      const ids = posts.map(p => p.id);
      const got = ids.length ? await all(env, `SELECT r.*, x.company AS company FROM partner_requests r LEFT JOIN members x ON x.id = r.from_member WHERE r.post_id IN (${ids.map(() => "?").join(",")}) AND r.status != 'withdrawn' ORDER BY r.created_at DESC`, ...ids) : [];
      const sent = await all(env, "SELECT r.*, p.title AS p_title, p.kind AS p_kind, p.status AS p_status, p.expires_at AS p_exp FROM partner_requests r LEFT JOIN partner_posts p ON p.id = r.post_id WHERE r.from_member = ? ORDER BY r.created_at DESC LIMIT 50", m.id);
      return ccJson(req, env, { state: await state(),
        posts: posts.map(p => ({ ...mineOut(p), requests: got.filter(r => r.post_id === p.id).map(r => ({ id: r.id, message: r.message, status: r.status, created_at: r.created_at, company: r.status === "accepted" ? (r.company || "") : "" })) })),
        sent: sent.map(r => ({ id: r.id, post_id: r.post_id, title: r.p_title || "", kind: r.p_kind || "", status: r.status, message: r.message, created_at: r.created_at, post_open: !!r.p_title && liveNow({ status: r.p_status, expires_at: r.p_exp }) })) });
    }
    if (path === "/" && req.method === "POST") {
      if (allow === 0) return ccErr(req, env, 403, "plan", "الشراكات الصناعية متاحة في باقات العضوية — شوف الباقات / industrial partnerships come with the membership plans — see the plans", { plan: effPlan(m) });
      const used = await usedThisMonth(env, m.id);
      if (allow > 0 && used >= allow) return ccErr(req, env, 429, "partners_limit", `خلّصت إعلانات الشهر ده (${allow}) — الرصيد بيتجدد أول الشهر / you used this month's posts (${allow}) — they renew on the 1st`, { allowance: allow, used });
      const p = checkPost(await readBody(req, 16384), env); // a refused text costs nothing: the hourly limit counts valid posts only
      if (!(await rateOk(env, "partners|post|" + m.id, POSTS_PER_HOUR, 3600))) return ccErr(req, env, 429, "rate_limited", "استنى شوية وجرّب تاني / wait a little and try again");
      const id = "pp-" + hex(5), t = now(), exp = p.closing ? p.closing + "T21:59:59.000Z" : iso(Date.now() + POST_DAYS * 86400000);
      await batch(env, [
        env.DB.prepare("INSERT INTO partner_posts (id, member_id, kind, title, body, needs, offers, sector, gov, tender_ref, closing, status, created_at, updated_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)")
          .bind(id, m.id, p.kind, p.title, p.body, p.needs, p.offers, p.sector, p.gov, p.tender_ref, p.closing, t, t, exp),
        auditStmt(env, { actor_id: m.id, actor_email: m.email || "", actor_role: "member", action: "partner.post", target_type: "partner_post", target_id: id, after: { kind: p.kind, title: p.title }, summary: `partnership post ${id} (${p.kind}) — waiting for review`, ip_hash: await ipHash(req, env) }),
      ]);
      ctx.waitUntil(alertTeam(env, `إعلان شراكة جديد للمراجعة ${id}`, `new partnership post to review ${id}`,
        `إعلان «${KIND_NAME[p.kind][0]}» جديد مستني المراجعة: «${p.title}». افتح «شراكات صناعية» في لوحة التحكم وانشره أو ارفضه بسبب.\n${site(env)}admin/#partners`,
        `A new «${KIND_NAME[p.kind][1]}» post is waiting for review: «${p.title}». Open «Industrial partnerships» in the Control Center and publish it or reject it with a reason.\n${site(env)}admin/#partners`, id));
      return ccJson(req, env, { ok: true, post: mineOut(await first(env, "SELECT * FROM partner_posts WHERE id = ?", id)), state: await state() }, 201);
    }
    let mm = path.match(/^\/(pp-[0-9a-f]{10})$/);
    if (mm && (req.method === "POST" || req.method === "DELETE")) {
      const p = await first(env, "SELECT * FROM partner_posts WHERE id = ? AND member_id = ?", mm[1], m.id);
      if (!p || p.status === "deleted") return ccErr(req, env, 404, "not_found", "مش لاقيين الإعلان ده / post not found");
      const b = req.method === "POST" ? await readBody(req, 1024) : {};
      if (req.method === "POST" && b.action !== "close") return ccErr(req, env, 422, "validation", "action: close");
      const to = req.method === "DELETE" ? "deleted" : "closed";
      await env.DB.prepare("UPDATE partner_posts SET status = ?, updated_at = ? WHERE id = ?").bind(to, now(), p.id).run();
      return ccJson(req, env, { ok: true, id: p.id, status: to });
    }
    mm = path.match(/^\/(pp-[0-9a-f]{10})\/request$/);
    if (mm && req.method === "POST") {
      if (!paid || allow === 0) return ccErr(req, env, 403, "plan", "طلبات الانضمام متاحة في باقات العضوية / join requests come with the membership plans", { plan: effPlan(m) });
      const p = await first(env, "SELECT * FROM partner_posts WHERE id = ?", mm[1]);
      if (!p || !liveNow(p)) return ccErr(req, env, 404, "not_found", "الإعلان ده مش متاح / this post is not available");
      if (p.member_id === m.id) return ccErr(req, env, 409, "own_post", "ده إعلانك / this is your own post");
      const b = await readBody(req, 4096), msg = str(b.message, LIM.message[1]);
      if (msg.length < LIM.message[0]) return ccErr(req, env, 422, "validation", "اكتب رسالة قصيرة: شركتك بتقدّم إيه للشراكة دي / write a short message: what your company brings to this partnership", { errors: [{ field: "message", code: "short", msg: "≥ " + LIM.message[0] }] });
      if (contactIn(msg, env)) return ccErr(req, env, 422, "contact_in_text", CONTACT_ERR, { errors: [{ field: "message", code: "contact_in_text" }] });
      if (RETURNS_RX.test(toAscii(msg))) return ccErr(req, env, 422, "no_returns", RETURNS_ERR, { errors: [{ field: "message", code: "no_returns" }] });
      if (await first(env, "SELECT id FROM partner_requests WHERE post_id = ? AND from_member = ?", p.id, m.id)) return ccErr(req, env, 409, "already_asked", "بعت طلب للإعلان ده قبل كده / you already asked to join this post");
      if (!(await rateOk(env, "partners|req|" + m.id, REQ_PER_DAY, 86400))) return ccErr(req, env, 429, "rate_limited", `الحد ${REQ_PER_DAY} طلبات في اليوم / ${REQ_PER_DAY} requests a day`);
      const id = "pr-" + hex(5), t = now();
      await env.DB.prepare("INSERT INTO partner_requests (id, post_id, from_member, message, status, created_at) VALUES (?, ?, ?, ?, 'sent', ?) ON CONFLICT DO NOTHING").bind(id, p.id, m.id, msg, t).run();
      ctx.waitUntil(tell(env, p.member_id, { title: "طلب انضمام جديد لإعلان الشراكة بتاعك", title_en: "A new join request for your partnership post", body: "«" + p.title + "» — افتحه من «شراكات صناعية ← إعلاناتي» واقبله أو اعتذر.", body_en: "«" + p.title + "» — open it in «Industrial partnerships → My posts» and accept or decline.", ref: p.id }));
      return ccJson(req, env, { ok: true, request: { id, post_id: p.id, status: "sent", created_at: t } }, 201);
    }
    mm = path.match(/^\/requests\/(pr-[0-9a-f]{10})$/);
    if (mm && req.method === "POST") {
      const b = await readBody(req, 1024), act = line(b.action, 20);
      const r = await first(env, "SELECT r.*, p.member_id AS owner, p.title AS p_title, p.id AS p_id, p.status AS p_status, p.expires_at AS p_exp FROM partner_requests r JOIN partner_posts p ON p.id = r.post_id WHERE r.id = ?", mm[1]);
      if (!r) return ccErr(req, env, 404, "not_found", "request not found");
      if (act === "withdraw") {
        if (r.from_member !== m.id) return ccErr(req, env, 404, "not_found", "request not found");
        if (r.status !== "sent") return ccErr(req, env, 409, "state", "الطلب ده اتقفل / this request is already closed", { status: r.status });
        await env.DB.prepare("UPDATE partner_requests SET status = 'withdrawn', decided_at = ? WHERE id = ?").bind(now(), r.id).run();
        return ccJson(req, env, { ok: true, id: r.id, status: "withdrawn" });
      }
      if (act !== "accept" && act !== "decline") return ccErr(req, env, 422, "validation", "action: accept | decline | withdraw");
      if (r.owner !== m.id) return ccErr(req, env, 404, "not_found", "request not found");
      if (r.status !== "sent") return ccErr(req, env, 409, "state", "الطلب ده اتقفل / this request is already closed", { status: r.status });
      const to = act === "accept" ? "accepted" : "declined", t = now();
      await batch(env, [
        env.DB.prepare("UPDATE partner_requests SET status = ?, decided_at = ? WHERE id = ? AND status = 'sent'").bind(to, t, r.id),
        auditStmt(env, { actor_id: m.id, actor_email: m.email || "", actor_role: "member", action: "partner.request." + act, target_type: "partner_request", target_id: r.id, after: { post: r.p_id, status: to }, summary: `partnership request ${r.id} ${to}`, ip_hash: await ipHash(req, env) }),
      ]);
      if (to === "accepted") {
        ctx.waitUntil(tell(env, r.from_member, { title: "صاحب إعلان الشراكة وافق على طلبك", title_en: "The partnership poster accepted your request", body: "«" + r.p_title + "» — فريق المنصة هيتواصل معاكم يعرّفكم ببعض.", body_en: "«" + r.p_title + "» — the platform team will contact you both to introduce you.", ref: r.p_id }));
        const ids = [r.owner, r.from_member], who = await all(env, "SELECT id, company, email FROM members WHERE id IN (?, ?)", ...ids), nm = id => { const x = who.find(w => w.id === id) || {}; return `${x.company || "—"} <${x.email || "—"}>`; };
        ctx.waitUntil(alertTeam(env, `عرّف شريكين ببعض ${r.id}`, `introduce two partners ${r.id}`,
          `صاحب الإعلان «${r.p_title}» (${r.p_id}) وافق على طلب انضمام. عرّفهم ببعض:\nصاحب الإعلان: ${nm(r.owner)}\nصاحب الطلب: ${nm(r.from_member)}\nرسالة الطلب: ${r.message}`,
          `The poster of «${r.p_title}» (${r.p_id}) accepted a join request. Introduce them:\nPoster: ${nm(r.owner)}\nRequester: ${nm(r.from_member)}\nRequest message: ${r.message}`, r.id));
      } else ctx.waitUntil(tell(env, r.from_member, { title: "صاحب إعلان الشراكة اعتذر عن طلبك", title_en: "The partnership poster declined your request", body: "«" + r.p_title + "» — فيه إعلانات تانية في «شراكات صناعية».", body_en: "«" + r.p_title + "» — there are other posts in «Industrial partnerships».", ref: r.p_id }));
      return ccJson(req, env, { ok: true, id: r.id, status: to });
    }
    return ccErr(req, env, 404, "not_found", "not found");
  } catch (e) {
    if (e && e.status) return errOf(req, env, e);
    console.error("partners error", (e && e.message) || "error");
    return ccErr(req, env, 500, "server", "server error");
  }
}

/* ---------- Control Center (acc.js routes, permission content.publish) ---------- */
const STATUSES = ["pending", "live", "rejected", "closed"];
export async function listPartners(env, url) {
  if (!(await partnersStoreOn(env))) return { items: [], available: false };
  const st = line(url.searchParams.get("status"), 20), args = [];
  let where = "p.status != 'deleted'";
  if (STATUSES.includes(st)) { where += " AND p.status = ?"; args.push(st); }
  const rows = await all(env, `SELECT p.*, m.company AS m_company, m.email AS m_email, m.plan AS m_plan, (SELECT COUNT(*) FROM partner_requests r WHERE r.post_id = p.id) AS n_req,
    (SELECT COUNT(*) FROM partner_requests r WHERE r.post_id = p.id AND r.status = 'accepted') AS n_acc FROM partner_posts p LEFT JOIN members m ON m.id = p.member_id
    WHERE ${where} ORDER BY CASE p.status WHEN 'pending' THEN 0 ELSE 1 END, p.created_at DESC LIMIT 200`, ...args);
  const t = now();
  return { available: true, items: rows.map(r => ({ ...boardOut(r), status: r.status, expired: r.status === "live" && String(r.expires_at) <= t, review_note: r.review_note, reviewed_by: r.reviewed_by, reviewed_at: r.reviewed_at || "",
    member: { id: r.member_id, company: r.m_company || "", email: r.m_email || "", plan: r.m_plan || "" }, requests: Number(r.n_req) || 0, accepted: Number(r.n_acc) || 0 })) };
}
/* POST /partners/:id {status: live | rejected | closed, note} — a rejection states its reason (the member sees it) */
export async function reviewPartner(req, env, ctx, adm, id) {
  const b = await readBody(req, 4096), status = line(b.status, 20), note = line(b.note, 500);
  if (!["live", "rejected", "closed"].includes(status)) fail(422, "validation", "status: live | rejected | closed", { errors: [{ field: "status", msg: "live | rejected | closed", code: "invalid" }] });
  if (status === "rejected" && note.length < 5) fail(422, "validation", "اكتب سبب الرفض (العضو بيشوفه) / write why it is rejected (the member sees it)", { errors: [{ field: "note", msg: "≥ 5", code: "required" }] });
  if (!(await partnersStoreOn(env))) fail(503, "partners_off", "migration 0023 is not applied");
  if (!ID_RX.test(String(id))) fail(404, "not_found", "post not found");
  const p = await first(env, "SELECT * FROM partner_posts WHERE id = ?", id);
  if (!p || p.status === "deleted") fail(404, "not_found", "post not found");
  if (p.status === status) return { ok: true, unchanged: true, id, status };
  if (status === "live" && String(p.expires_at) <= now()) fail(409, "expired", "الإعلان ده انتهى ميعاده / this post has expired");
  const t = now(), by = line((adm.actor && (adm.actor.actor_email || adm.actor.actor_id)) || "team", 254);
  await batch(env, [
    env.DB.prepare("UPDATE partner_posts SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?").bind(status, note, by, t, t, id),
    auditStmt(env, { ...adm.actor, action: "partner.review", target_type: "partner_post", target_id: id, before: { status: p.status }, after: { status, ...(note ? { note } : {}) }, summary: `partnership post ${id} → ${status}`, ip_hash: adm.ipHash, req_id: adm.reqId }),
  ]);
  if (status === "live") ctx.waitUntil(tell(env, p.member_id, { title: "إعلان الشراكة بتاعك اتنشر", title_en: "Your partnership post is live", body: "«" + p.title + "»", body_en: "«" + p.title + "»", ref: id }));
  if (status === "rejected") ctx.waitUntil(tell(env, p.member_id, { title: "إعلان الشراكة بتاعك ماتنشرش", title_en: "Your partnership post was not published", body: "«" + p.title + "» — " + note, body_en: "«" + p.title + "» — " + note, ref: id }));
  return { ok: true, id, status };
}
