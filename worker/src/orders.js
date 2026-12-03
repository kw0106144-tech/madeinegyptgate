/* «الطلبيات» — the order lifecycle after a quote (owner decision 2026-11-29; migration 0017_orders.sql):
     request → quotes (ONLY from registered members, sent from their dashboard «طلبات واردة لي»: me.js / inquiries.js factoryAction)
     → the buyer accepts ONE quote (or declines quotes) → purchase order PO-<ref>-<n> (both parties get it by e-mail with its printable page
     and a PDF) → the supplier marks «تم الشحن / جاري التسليم» then «تم التسليم» from his dashboard → the buyer confirms «تم الاستلام» from
     the tracking page and rates the supplier and the platform (1–5 + comment) → the Control Center sees the pipeline and the ratings.
   E-mail is only the notice channel: every e-mail carries a link into the platform (the tracking page, the dashboard, the PO page).
   Buyer API (the signed token of the tracking link `t`, or signed in with the request's account / the same confirmed mailbox — never the
   last 4 digits of the phone; inquiries.js trackProof). Dispatched by index.js before /api/inquiries:
     GET  /api/inquiries/:ref/orders?t=            → {ref, status, quotes:[…], order, rating, can_accept}
     POST /api/inquiries/:ref/quotes/:id/accept {t} → 201 {ok, order} (idempotent: the same quote again → {ok, already, order}; another
                                                       quote once an order exists → 409 already_ordered)
     POST /api/inquiries/:ref/quotes/:id/decline {t, reason} → {ok}   (the supplier is told; he may send a revised quote)
     POST /api/inquiries/:ref/received {t, supplier_stars?, supplier_comment?, platform_stars?, platform_comment?} → {ok, order, rated?}
     POST /api/inquiries/:ref/rate {t, supplier_stars, supplier_comment, platform_stars, platform_comment} → {ok}  (once; after receipt)
     GET  /api/inquiries/po?t=<id>.<sig>[&format=pdf] → the printable purchase order (HTML, or the PDF) — the link both e-mails carry
   Supplier API (signed in; his own orders only):
     GET  /api/me/orders                           → {as_supplier:[…], as_buyer:[…]}
     POST /api/me/orders/:po_no/shipped {note}      → {ok}   «تم الشحن / جاري التسليم»
     POST /api/me/orders/:po_no/delivered {note}    → {ok}   «تم التسليم»
   Admin (acc.js): GET /api/admin/cc/purchase-orders (pipeline, counts per stage, average ratings, completed orders), …/purchase-orders.csv.
   Cron (platformCron): ONE reminder to the buyer 3 days after «تم التسليم» (confirm receipt and rate) or after a receipt without a rating.
   Privacy: the buyer's e-mail / phone never appear on a purchase order or reach the supplier (contact goes on through the platform, as
   before); a quote, a note, a reason or a comment with a phone number, an e-mail address, a link or a social-media account is refused
   (contacts.js, owner 2026-11-29: the buyer sees the quote and the product only). Prices come only from the member's quote.
   Without the 0017 tables every endpoint answers 503 orders_off and nothing changes for quotes. */
import { json, err, preflight, readJson, bodyErr, line, str, now, iso, hex, hmac, safeEq, jparse, ipHash, rateOk, rateCount, mail, site, notify, secretOf, esc, cairoDay, isBlocked, membersByMailbox, emailKey, isGmail } from "./common.js";
import { authUser, signLoginLink } from "./auth.js";
import { getInq, asInq, ev, trackUrl, trackProof, factoryName, factoryView, REF_RX } from "./inquiries.js";
import { hasTable, csvText, dateOk, dayStartIso, dayAfterIso } from "./acc-base.js";
import { contactIn, CONTACT_ERR } from "./contacts.js"; // owner 2026-11-29: phone numbers, e-mail addresses, links and social accounts
import { attachOk } from "./email-center.js";
import { reportPdf, toBase64 } from "./pdf-report.js";

export const ORD_LIM = Object.freeze({ remindDays: 3, comment: 1000, reason: 300, note: 300, buyerPerRefHour: 30, buyerPerIpHour: 60, supplierPerHour: 60, failIpHour: 20 });
export const PO_RX = /^PO-\d{2}-[2-9A-HJKMNP-TV-Z]{6}-\d{1,3}$/;
const ROUTABLE_SQL = "(i.kind IN ('rfq', 'basket') OR (i.kind = 'contact' AND i.target_type IN ('factory', 'company')))";
export async function ordersOn(env) { return !!(env && env.DB) && (await hasTable(env, "purchase_orders")) && (await hasTable(env, "quote_decisions")) && (await hasTable(env, "order_ratings")); }
const offErr = () => err(503, "orders_off", "الطلبيات لسه مش متفعّلة على المنصة / orders are not enabled yet (migration 0017_orders.sql)");
export const poNo = (ref, n = 1) => "PO-" + String(ref).replace(/^MIG-/, "") + "-" + n;
const poSig = async (env, id) => (await hmac(secretOf(env) || "mig", "po|" + id)).slice(0, 24);
export async function poUrl(env, id, fmt) { return `${site(env)}api/inquiries/po?t=${id}.${await poSig(env, id)}${fmt ? "&format=" + fmt : ""}`; }
async function poByTok(env, t) {
  const m = /^([a-f0-9]{16})\.([\w-]{24})$/.exec(String(t || ""));
  if (!m || !secretOf(env) || !safeEq(m[2], await poSig(env, m[1]))) return null;
  return env.DB.prepare("SELECT * FROM purchase_orders WHERE id = ?").bind(m[1]).first();
}
/* the dashboard on «أوامر الشراء» for that order, signed in by a one-time link (auth.js signLoginLink: 7 days; never for admins) */
async function dashOrdersUrl(env, member, no) {
  const t = await signLoginLink(env, member), tail = "tab=porders" + (no ? "&ref=" + encodeURIComponent(no) : "");
  return t ? `${site(env)}dashboard.html#lt=${t}&${tail}` : `${site(env)}dashboard.html#${tail}`;
}
const STAR = n => "★".repeat(n) + "☆".repeat(5 - n);
const validityPassed = (v, today) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) && String(v) < today;
const SAFETY = { ar: "تنبيه أمان: المنصة عمرها ما بتطلب منك تحويل فلوس لحسابها. اتفاق الدفع والتسليم بين المشتري والمورّد، واتأكد من بيانات الحساب البنكي للمورّد من مصدر رسمي.", en: "Safety: the platform never asks you to pay it. Payment and delivery are agreed between the buyer and the supplier; confirm the supplier's bank details through an official source." };
const ST_LABEL = { issued: ["اتبعت أمر الشراء", "Purchase order issued"], shipped: ["تم الشحن / جاري التسليم", "Shipped / being delivered"], delivered: ["تم التسليم", "Delivered"], received: ["تم الاستلام", "Received"] };

/* ---------- shapes ---------- */
export function poOut(p, { rating = null, side = "buyer" } = {}) {
  if (!p) return null;
  const terms = jparse(p.terms_json, {});
  return { po_no: p.po_no, ref: p.ref, status: p.status, status_label: ST_LABEL[p.status] ? ST_LABEL[p.status][0] : p.status, status_label_en: ST_LABEL[p.status] ? ST_LABEL[p.status][1] : p.status,
    supplier_name: p.supplier_name, buyer_name: p.buyer_name, buyer_company: p.buyer_company, about: p.about, items: jparse(p.items_json, []), terms, price: p.price, currency: p.currency,
    ship_note: p.ship_note, issued_at: p.issued_at, shipped_at: p.shipped_at, delivered_at: p.delivered_at, received_at: p.received_at,
    rated: !!rating, ...(rating ? { rating: side === "supplier" ? { supplier_stars: rating.supplier_stars, supplier_comment: rating.supplier_comment, created_at: rating.created_at }
      : { supplier_stars: rating.supplier_stars, supplier_comment: rating.supplier_comment, platform_stars: rating.platform_stars, platform_comment: rating.platform_comment, created_at: rating.created_at } } : {}) };
}
const poOfInq = (env, inqId) => env.DB.prepare("SELECT * FROM purchase_orders WHERE inquiry_id = ?").bind(inqId).first();
const ratingOf = (env, poId) => env.DB.prepare("SELECT * FROM order_ratings WHERE po_id = ?").bind(poId).first();
async function buyerUid(env, inq) {
  if (inq.user_id) return inq.user_id;
  const m = (await membersByMailbox(env, inq.email, "id, email_verified_at")).find(x => x.email_verified_at);
  return m ? m.id : "";
}
const closedSt = s => s === "closed" || s === "blocked";
const orderedSt = s => s === "ordered" || s === "completed";

/* every quote of a request, as the buyer sees it: the supplier's name, the terms, the latest of each supplier, the decision */
async function quotesOf(env, inq, po) {
  const { results } = await env.DB.prepare("SELECT q.*, d.decision, d.reason AS d_reason FROM quotes q LEFT JOIN quote_decisions d ON d.quote_id = q.id WHERE q.inquiry_id = ? ORDER BY q.id ASC").bind(inq.id).all();
  const rows = results || [], latest = new Map(), names = new Map(), routes = new Map(), today = cairoDay();
  for (const q of rows) latest.set(q.route_id, q.id);
  for (const id of [...new Set(rows.map(q => q.member_id))]) names.set(id, factoryName(await env.DB.prepare("SELECT name, company, factory_ref FROM members WHERE id = ?").bind(id).first()));
  for (const id of [...new Set(rows.map(q => q.route_id))]) routes.set(id, await env.DB.prepare("SELECT status FROM inquiry_routes WHERE id = ?").bind(id).first("status"));
  return rows.map(q => {
    const isLatest = latest.get(q.route_id) === q.id, expired = validityPassed(q.validity, today), declinedRoute = routes.get(q.route_id) === "declined";
    const accepted = !!(po && po.quote_id === q.id) || q.decision === "accepted";
    const open = isLatest && !q.decision && !expired && !declinedRoute && !po && !closedSt(inq.status) && !orderedSt(inq.status);
    return { id: q.id, from: names.get(q.member_id) || "مصنع مسجّل", price: q.price, currency: q.currency, moq: q.moq, lead_time: q.lead_time, validity: q.validity, note: q.note, created_at: q.created_at,
      latest: isLatest, decision: accepted ? "accepted" : q.decision || "", decline_reason: q.decision === "declined" ? q.d_reason || "" : "", expired, can_accept: open, can_decline: open };
  });
}

/* ---------- buyer API ---------- */
export const isBuyerOrdersPath = p => /^\/api\/inquiries\/(po|[A-Za-z0-9-]{6,20}\/(orders|quotes\/\d{1,12}\/(accept|decline)|received|rate))\/?$/.test(p);
export async function handleBuyerOrders(req, env, ctx) {
  env = env || {}; if (!ctx || typeof ctx.waitUntil !== "function") ctx = { waitUntil() {} };
  if (req.method === "OPTIONS") return preflight();
  const url = new URL(req.url), path = url.pathname.replace(/^\/api\/inquiries/, "").replace(/\/+$/, "");
  try {
    if (!env.DB) return err(503, "store_off", "store not configured");
    if (!secretOf(env)) return err(503, "auth_off", "auth not configured");
    if (!(await ordersOn(env))) return path === "/po" ? poPageMsg("الخدمة مش متاحة دلوقتي / Service unavailable", 503) : offErr();
    if (path === "/po") return req.method === "GET" ? await poPage(env, url) : err(405, "method", "method not allowed");
    const m = path.match(/^\/([A-Za-z0-9-]{6,20})\/(orders|quotes\/(\d{1,12})\/(accept|decline)|received|rate)$/);
    if (!m) return err(404, "not_found", "not found");
    const ref = m[1].toUpperCase(), what = m[4] || m[2];
    const isGet = what === "orders";
    if (isGet ? req.method !== "GET" : req.method !== "POST") return err(405, "method", "method not allowed");
    let b = {};
    if (!isGet) { b = await readJson(req, 16384); const be = bodyErr(b); if (be) return be; }
    const ih = await ipHash(req, env);
    const row = REF_RX.test(ref) ? await getInq(env, ref) : null;
    const proof = await trackProof(req, env, row, url.searchParams.get("t") || (b && b.t) || "");
    if (!proof) { // an unknown request and a wrong proof look the same; wrong tries are counted per network
      const n = await rateCount(env, "ordfail|" + ih, 3600);
      if (n >= ORD_LIM.failIpHour) return err(429, "rate_limited", "too many attempts");
      await rateOk(env, "ordfail|" + ih, 1e9, 3600);
      return err(404, "not_found", "not found");
    }
    const inq = asInq(row);
    if (isGet) return json(await buyerView(env, inq, proof));
    if (!(await rateOk(env, "ordbuy|" + ref, ORD_LIM.buyerPerRefHour, 3600)) || !(await rateOk(env, "ordip|" + ih, ORD_LIM.buyerPerIpHour, 3600))) return err(429, "rate_limited", "too many requests, try again later");
    let r;
    if (what === "accept") r = await acceptQuote(env, inq, +m[3]);
    else if (what === "decline") r = await declineQuote(env, inq, +m[3], b);
    else if (what === "received") r = await markReceived(env, inq, b);
    else r = await rateOrder(env, inq, b);
    if (!r.ok) return err(r.status || 400, r.code, r.error, r.extra);
    return json(r.body, r.created ? 201 : 200);
  } catch (e) {
    console.error("orders error", e && e.stack || e);
    return err(500, "server", "server error");
  }
}
export async function buyerView(env, inq, proof) {
  const po = await poOfInq(env, inq.id), rating = po ? await ratingOf(env, po.id) : null, quotes = await quotesOf(env, inq, po);
  return { ref: inq.ref, status: inq.status, proof, quotes, can_accept: quotes.some(q => q.can_accept),
    order: po ? { ...poOut(po, { rating }), url: await poUrl(env, po.id), pdf_url: await poUrl(env, po.id, "pdf") } : null };
}
const no = (status, code, error, extra) => ({ ok: false, status, code, error, extra });

export async function acceptQuote(env, inq, qid) {
  if (closedSt(inq.status)) return no(409, "closed", "الطلب ده اتقفل / this request is closed");
  const q = await env.DB.prepare("SELECT * FROM quotes WHERE id = ? AND inquiry_id = ?").bind(qid, inq.id).first();
  if (!q) return no(404, "quote_not_found", "العرض ده مش موجود على الطلب / quote not found on this request");
  const have = await poOfInq(env, inq.id);
  if (have) return have.quote_id === q.id ? { ok: true, body: { ok: true, already: true, order: { ...poOut(have), url: await poUrl(env, have.id), pdf_url: await poUrl(env, have.id, "pdf") } } }
    : no(409, "already_ordered", "وافقت على عرض تاني قبل كده واتبعت أمر شراء / you already accepted another quote and a purchase order was issued", { po_no: have.po_no });
  const last = await env.DB.prepare("SELECT MAX(id) AS id FROM quotes WHERE route_id = ?").bind(q.route_id).first("id");
  if (last !== q.id) return no(409, "superseded", "المورّد بعت عرض معدّل بعد العرض ده — وافق على آخر عرض / the supplier sent a revised quote: accept the latest one");
  const d = await env.DB.prepare("SELECT decision FROM quote_decisions WHERE quote_id = ?").bind(q.id).first("decision");
  if (d === "declined") return no(409, "quote_declined", "رفضت العرض ده قبل كده / you declined this quote");
  if (validityPassed(q.validity, cairoDay())) return no(409, "quote_expired", "صلاحية العرض ده انتهت — اطلب من المورّد عرض جديد / this quote's validity has passed: ask the supplier for a new one");
  const route = await env.DB.prepare("SELECT * FROM inquiry_routes WHERE id = ?").bind(q.route_id).first();
  const sup = await env.DB.prepare("SELECT * FROM members WHERE id = ?").bind(q.member_id).first();
  if (!route || !sup || route.status === "declined") return no(409, "supplier_unavailable", "المورّد ده مبقاش متاح على الطلب / this supplier is no longer available on the request");
  if (sup.email && await isBlocked(env, { email: sup.email })) return no(409, "supplier_unavailable", "المورّد ده مبقاش متاح على الطلب / this supplier is no longer available on the request");
  const t = now(), id = hex(8), poN = poNo(inq.ref, 1), v = factoryView(env, inq, { target: false }), P = v.payload || {};
  const terms = { price: q.price, currency: q.currency, moq: q.moq, lead_time: q.lead_time, validity: q.validity, note: q.note, quantity: P.quantity || "", unit: P.unit || "", delivery: P.delivery || "", city: P.city || "", governorate: P.governorate || "", governorate_en: P.governorate_en || "", needed_by: P.deadline || "" };
  const items = (v.items || []).slice(0, 50).map(it => ({ name: line(it.name || it.product || it.title || "", 200), qty: line(it.qty || it.quantity || "", 60), unit: line(it.unit || "", 30) })).filter(it => it.name);
  const ins = await env.DB.prepare(`INSERT INTO purchase_orders (id, po_no, inquiry_id, ref, quote_id, route_id, supplier_id, buyer_user_id, buyer_name, buyer_company, supplier_name, about, items_json, terms_json, price, currency, status, issued_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'issued', ?, ?, ?) ON CONFLICT DO NOTHING`)
    .bind(id, poN, inq.id, inq.ref, q.id, q.route_id, sup.id, await buyerUid(env, inq), line(v.buyer.first_name, 80), line(v.buyer.company, 160), factoryName(sup), line(v.about, 200), JSON.stringify(items), JSON.stringify(terms), line(q.price, 60), line(q.currency, 3) || "EGP", t, t, t).run();
  if (!ins.meta || !ins.meta.changes) return acceptQuote(env, asInq(await getInq(env, inq.ref)), qid); // a parallel accept won: answer as it did
  await env.DB.prepare("INSERT INTO quote_decisions (quote_id, inquiry_id, route_id, decision, reason, created_at) VALUES (?, ?, ?, 'accepted', '', ?) ON CONFLICT(quote_id) DO UPDATE SET decision = 'accepted', created_at = excluded.created_at").bind(q.id, inq.id, q.route_id, t).run();
  await env.DB.prepare("UPDATE inquiries SET status = 'ordered', updated_at = ? WHERE id = ?").bind(t, inq.id).run();
  const po = await poOfInq(env, inq.id), from = po.supplier_name;
  await ev(env, inq.id, "po_issued", { visible: 1, body: `وافقت على عرض ${from}، واتبعت أمر الشراء ${poN} للمورّد ولك على الإيميل. المورّد هيحدّث حالة الشحن والتسليم هنا، وأول ما الطلبية توصلك أكّد الاستلام وقيّم من الصفحة دي.`,
    en: `You accepted the quote of ${from}; purchase order ${poN} was sent to the supplier and to you by e-mail. The supplier updates shipping and delivery here; once the order reaches you, confirm receipt and rate it on this page.`, meta: { po_no: poN, quote_id: q.id, route_id: q.route_id, member_id: sup.id } });
  const mails = await poMails(env, asInq(await getInq(env, inq.ref)), po, sup);
  return { ok: true, created: true, body: { ok: true, order: { ...poOut(po), url: await poUrl(env, po.id), pdf_url: await poUrl(env, po.id, "pdf") }, buyer_notified: mails.buyer, supplier_notified: mails.supplier } };
}

export async function declineQuote(env, inq, qid, b) {
  const q = await env.DB.prepare("SELECT * FROM quotes WHERE id = ? AND inquiry_id = ?").bind(qid, inq.id).first();
  if (!q) return no(404, "quote_not_found", "العرض ده مش موجود على الطلب / quote not found on this request");
  const po = await poOfInq(env, inq.id);
  if (po && po.quote_id === q.id) return no(409, "accepted", "العرض ده اتوافق عليه واتبعت أمر شراء / this quote was accepted (purchase order issued)");
  const d = await env.DB.prepare("SELECT decision FROM quote_decisions WHERE quote_id = ?").bind(q.id).first("decision");
  if (d === "declined") return { ok: true, body: { ok: true, already: true } };
  const reason = line(b.reason, ORD_LIM.reason);
  if (reason && contactIn(reason, env)) return no(400, "invalid_reason", CONTACT_ERR);
  const t = now();
  await env.DB.prepare("INSERT INTO quote_decisions (quote_id, inquiry_id, route_id, decision, reason, created_at) VALUES (?, ?, ?, 'declined', ?, ?) ON CONFLICT(quote_id) DO NOTHING").bind(q.id, inq.id, q.route_id, reason, t).run();
  const sup = await env.DB.prepare("SELECT * FROM members WHERE id = ?").bind(q.member_id).first(), from = factoryName(sup);
  await ev(env, inq.id, "quote_declined", { visible: 1, actor: "buyer", body: `رفضت عرض ${from}.${reason ? "\nالسبب: " + reason : ""}`, en: `You declined the quote of ${from}.${reason ? "\nReason: " + reason : ""}`, meta: { quote_id: q.id, route_id: q.route_id, member_id: q.member_id } });
  let sent = false;
  if (sup) {
    const left = Math.max(0, 3 - ((await env.DB.prepare("SELECT COUNT(*) AS n FROM quotes WHERE route_id = ?").bind(q.route_id).first("n")) || 0));
    const dash = `${site(env)}dashboard.html#incoming=${inq.ref}`;
    const r = await mail(env, { id: `ords-qd-${q.id}`, to: sup.email, lang: "ar", list: "incoming", company: sup.company, subject: `المشتري رفض عرضك على الطلب ${inq.ref} / Quote declined`,
      ar: `المشتري رفض عرض السعر اللي بعته على الطلب ${inq.ref} (${line(v0(env, inq), 80)}).${reason ? "\nالسبب: " + reason : ""}\n${left && !closedSt(inq.status) && !orderedSt(inq.status) ? `تقدر تبعت عرض معدّل من لوحة التحكم (فاضل ${left}): ${dash}` : `تفاصيل الطلب في لوحة التحكم: ${dash}`}`,
      en: `The buyer declined your quote on request ${inq.ref}.${reason ? "\nReason: " + reason : ""}\n${left && !closedSt(inq.status) && !orderedSt(inq.status) ? `You can send a revised quote from your dashboard (${left} left): ${dash}` : `The request is in your dashboard: ${dash}`}`,
      why: "وصلتك لأنك بعت عرض سعر على طلب من المنصة / You sent a quote on a platform request." });
    sent = !!r.sent;
    await notify(env, sup.id, { kind: "quote_declined", title: `المشتري رفض عرضك على ${inq.ref}`, title_en: `Quote declined on ${inq.ref}`, body: reason, body_en: reason, url: "dashboard.html#incoming=" + inq.ref, ref: inq.ref });
  }
  return { ok: true, body: { ok: true, supplier_notified: sent } };
}
const v0 = (env, inq) => factoryView(env, inq, { target: false }).about;

export async function markReceived(env, inq, b) {
  const po = await poOfInq(env, inq.id);
  if (!po) return no(404, "no_order", "مفيش أمر شراء على الطلب ده / no purchase order on this request");
  let already = false;
  if (po.status === "received") already = true;
  else {
    const t = now();
    const up = await env.DB.prepare("UPDATE purchase_orders SET status = 'received', received_at = ?, updated_at = ? WHERE id = ? AND status != 'received'").bind(t, t, po.id).run();
    if (!up.meta || !up.meta.changes) already = true;
    else {
      await env.DB.prepare("UPDATE inquiries SET status = 'completed', updated_at = ? WHERE id = ?").bind(t, inq.id).run();
      await ev(env, inq.id, "order_received", { visible: 1, actor: "buyer", body: `أكّدت استلام الطلبية (أمر الشراء ${po.po_no}). شكراً!`, en: `You confirmed receipt of the order (purchase order ${po.po_no}). Thank you!`, meta: { po_no: po.po_no } });
      const sup = await env.DB.prepare("SELECT * FROM members WHERE id = ?").bind(po.supplier_id).first();
      if (sup) {
        await mail(env, { id: `ords-rcv-${po.id}`, to: sup.email, lang: "ar", company: sup.company, subject: `المشتري أكّد استلام الطلبية ${po.po_no} / Receipt confirmed`,
          ar: `المشتري أكّد استلام الطلبية — أمر الشراء ${po.po_no} (${po.about}).\nأمر الشراء: ${await poUrl(env, po.id)}\nلوحة التحكم: ${site(env)}dashboard.html#porders`,
          en: `The buyer confirmed receipt of the order — purchase order ${po.po_no}.\nPurchase order: ${await poUrl(env, po.id)}\nDashboard: ${site(env)}dashboard.html#porders`,
          why: "وصلتك لأن عندك أمر شراء على المنصة / You have a purchase order on the platform." });
        await notify(env, sup.id, { kind: "order_received", title: `المشتري أكّد استلام ${po.po_no}`, title_en: `Receipt confirmed: ${po.po_no}`, body: po.about, body_en: po.about, url: "dashboard.html#porders", ref: po.po_no });
      }
    }
  }
  let rated;
  if (b && (b.supplier_stars != null || b.platform_stars != null)) { const r = await rateOrder(env, asInq(await getInq(env, inq.ref)), b); if (!r.ok) return r; rated = !r.body.already; }
  const fresh = await poOfInq(env, inq.id);
  return { ok: true, body: { ok: true, ...(already ? { already: true } : {}), ...(rated !== undefined ? { rated } : {}), order: poOut(fresh, { rating: await ratingOf(env, fresh.id) }) } };
}

const starOf = v => { const n = typeof v === "string" && /^\s*[1-5]\s*$/.test(v) ? +v : v; return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 0; };
export async function rateOrder(env, inq, b) {
  const po = await poOfInq(env, inq.id);
  if (!po) return no(404, "no_order", "مفيش أمر شراء على الطلب ده / no purchase order on this request");
  if (po.status !== "received") return no(409, "not_received", "أكّد استلام الطلبية الأول، وبعدين قيّم / confirm receipt first, then rate");
  const ss = starOf(b.supplier_stars), ps = starOf(b.platform_stars);
  if (!ss || !ps) return no(400, "stars_required", "اختار تقييم من 1 لـ 5 للمورّد وللمنصة / choose 1 to 5 stars for the supplier and for the platform");
  const sc = str(b.supplier_comment, ORD_LIM.comment).replace(/\r\n/g, "\n"), pc = str(b.platform_comment, ORD_LIM.comment).replace(/\r\n/g, "\n");
  if (contactIn(sc, env) || contactIn(pc, env)) return no(400, "invalid_comment", "ماتكتبش أرقام تليفونات أو إيميلات أو روابط أو حسابات سوشيال ميديا في التعليق / no phone numbers, e-mail addresses, links or social media accounts in a comment");
  if (/https?:\/\/|www\./i.test(sc + " " + pc)) return no(400, "invalid_comment", "ماتحطش لينكات في التعليق / no links in a comment");
  const t = now();
  const ins = await env.DB.prepare("INSERT INTO order_ratings (po_id, inquiry_id, supplier_id, supplier_stars, supplier_comment, platform_stars, platform_comment, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(po_id) DO NOTHING")
    .bind(po.id, inq.id, po.supplier_id, ss, sc, ps, pc, t).run();
  if (!ins.meta || !ins.meta.changes) return { ok: true, body: { ok: true, already: true } };
  await ev(env, inq.id, "rated", { visible: 1, actor: "buyer", body: `شكراً على تقييمك: المورّد ${STAR(ss)} · المنصة ${STAR(ps)}.`, en: `Thank you for your rating: supplier ${STAR(ss)} · platform ${STAR(ps)}.`, meta: { po_no: po.po_no, supplier_stars: ss, platform_stars: ps } });
  const sup = await env.DB.prepare("SELECT * FROM members WHERE id = ?").bind(po.supplier_id).first();
  if (sup) {
    await mail(env, { id: `ords-rate-${po.id}`, to: sup.email, lang: "ar", company: sup.company, subject: `تقييم المشتري للطلبية ${po.po_no} / Buyer rating`,
      ar: `المشتري قيّم الطلبية — أمر الشراء ${po.po_no}: ${STAR(ss)} (${ss} من 5)${sc ? "\nتعليقه: " + sc : ""}\nلوحة التحكم: ${site(env)}dashboard.html#porders`,
      en: `The buyer rated the order — purchase order ${po.po_no}: ${ss} of 5${sc ? "\nComment: " + sc : ""}\nDashboard: ${site(env)}dashboard.html#porders`,
      why: "وصلتك لأن عندك أمر شراء على المنصة / You have a purchase order on the platform." });
    await notify(env, sup.id, { kind: "order_rated", title: `تقييم جديد على ${po.po_no}: ${ss}/5`, title_en: `New rating on ${po.po_no}: ${ss}/5`, body: sc, body_en: sc, url: "dashboard.html#porders", ref: po.po_no });
  }
  return { ok: true, body: { ok: true } };
}

/* ---------- the purchase order e-mails (buyer + supplier), with the printable page and the PDF where attachments go ---------- */
function poLines(po, en) {
  const T = jparse(po.terms_json, {}), items = jparse(po.items_json, []), L = [];
  const g = en ? T.governorate_en || T.governorate : T.governorate;
  L.push(`${en ? "Purchase order" : "أمر شراء"}: ${po.po_no}`, `${en ? "Request" : "رقم الطلب"}: ${po.ref}`, `${en ? "Date" : "التاريخ"}: ${String(po.issued_at).slice(0, 10)}`);
  L.push(`${en ? "Buyer" : "المشتري"}: ${[po.buyer_name, po.buyer_company].filter(Boolean).join(" — ") || "—"}`, `${en ? "Supplier" : "المورّد"}: ${po.supplier_name}`);
  if (po.about) L.push(`${en ? "Subject" : "الموضوع"}: ${po.about}`);
  items.forEach((it, i) => L.push(`${i + 1}. ${it.name}${it.qty ? " × " + it.qty : ""}${it.unit ? " " + it.unit : ""}`));
  if (T.quantity) L.push(`${en ? "Quantity" : "الكمية"}: ${T.quantity}${T.unit ? " " + T.unit : ""}`);
  if (T.price) L.push(`${en ? "Price (the supplier's quote)" : "السعر (من عرض المورّد)"}: ${T.price} ${T.currency || ""}`);
  if (T.moq) L.push(`${en ? "Minimum order" : "أقل كمية"}: ${T.moq}`);
  if (T.lead_time) L.push(`${en ? "Lead time" : "مدة التوريد"}: ${T.lead_time}`);
  if (T.validity) L.push(`${en ? "Quote valid until" : "العرض ساري لحد"}: ${T.validity}`);
  if (T.delivery || T.city || g) L.push(`${en ? "Delivery" : "التسليم"}: ${[T.delivery, T.city, g].filter(Boolean).join(" — ")}`);
  if (T.needed_by) L.push(`${en ? "Needed by" : "مطلوب قبل"}: ${T.needed_by}`);
  if (T.note) L.push(`${en ? "Supplier's note" : "ملاحظة المورّد"}: ${T.note}`);
  return L;
}
async function poMails(env, inq, po, sup) {
  const url = await poUrl(env, po.id), track = await trackUrl(env, inq.ref);
  const pdf = attachOk(env) ? [{ filename: `${po.po_no}.pdf`, type: "application/pdf", b64: toBase64(poPdf(po)) }] : undefined;
  const pdfNote = pdf ? ["\n(نسخة PDF من أمر الشراء مرفقة.)", "\n(A PDF copy of the purchase order is attached.)"] : ["", ""];
  const rb = await mail(env, { id: `pob-${po.id}`, to: inq.email, lang: inq.lang, subject: inq.lang === "en" ? `Purchase order ${po.po_no} — Made in Egypt Gate` : `أمر الشراء ${po.po_no} — منصة صنع في مصر`, attachments: pdf,
    ar: `أهلاً ${line(inq.name, 80).split(" ")[0] || ""}،\nوافقت على عرض ${po.supplier_name} على طلبك ${inq.ref}، والمنصة بعتت أمر الشراء للمورّد.\n\n${poLines(po, false).join("\n")}\n\nأمر الشراء (للطباعة): ${url}${pdfNote[0]}\nتابع الشحن والتسليم، وأكّد الاستلام وقيّم المورّد والمنصة من صفحة التتبع: ${track}\nالتواصل مع المورّد بيكمل عن طريق المنصة — بياناتك الشخصية مش بتظهر له.\n\n${SAFETY.ar}`,
    en: `You accepted the quote of ${po.supplier_name} on your request ${inq.ref}; the platform sent the purchase order to the supplier.\n\n${poLines(po, true).join("\n")}\n\nPurchase order (printable): ${url}${pdfNote[1]}\nFollow shipping and delivery, confirm receipt and rate the supplier and the platform on the tracking page: ${track}\nContact with the supplier goes on through the platform — your personal details are not shown to them.\n\n${SAFETY.en}`,
    why: "وصلتك لأنك وافقت على عرض سعر على المنصة / You accepted a quote on the platform." });
  const dash = await dashOrdersUrl(env, sup, po.po_no);
  const rs = await mail(env, { id: `pos-${po.id}`, to: sup.email, lang: "ar", company: sup.company, subject: `أمر شراء جديد ${po.po_no} — المشتري وافق على عرضك / New purchase order`, attachments: pdf,
    ar: `أهلاً ${sup.name || sup.company || ""}،\nالمشتري وافق على عرض السعر اللي بعته من لوحة التحكم على الطلب ${inq.ref}، والمنصة أصدرت أمر الشراء ده:\n\n${poLines(po, false).join("\n")}\n\nأمر الشراء (للطباعة): ${url}${pdfNote[0]}\nحدّث الحالة من لوحة التحكم («أوامر الشراء»): «تم الشحن / جاري التسليم» وبعدين «تم التسليم» — الرابط بيفتحها من غير كلمة سر (لمرة واحدة، صالح 7 أيام):\n${dash}\nالتواصل مع المشتري بيكمل عن طريق المنصة.`,
    en: `Hello ${sup.name || sup.company || ""},\nThe buyer accepted the quote you sent from your dashboard on request ${inq.ref}; the platform issued this purchase order:\n\n${poLines(po, true).join("\n")}\n\nPurchase order (printable): ${url}${pdfNote[1]}\nUpdate its status from your dashboard ("Purchase orders"): "Shipped / being delivered", then "Delivered" — this link opens it without a password (single use, valid 7 days):\n${dash}\nContact with the buyer goes on through the platform.`,
    why: "وصلتك لأن مشتري وافق على عرض سعر بعته على المنصة / A buyer accepted a quote you sent on the platform." });
  const uid = await buyerUid(env, inq);
  if (uid) await notify(env, uid, { kind: "po_issued", title: `أمر الشراء ${po.po_no} اتبعت`, title_en: `Purchase order ${po.po_no} issued`, body: po.supplier_name, body_en: po.supplier_name, url: "track.html#" + inq.ref, ref: inq.ref });
  await notify(env, sup.id, { kind: "po_received", title: `أمر شراء جديد: ${po.po_no}`, title_en: `New purchase order: ${po.po_no}`, body: po.about, body_en: po.about, url: "dashboard.html#porders", ref: po.po_no });
  return { buyer: !!rb.sent, supplier: !!rs.sent };
}
export function poPdf(po) {
  const B = [], T = jparse(po.terms_json, {});
  B.push({ text: `أمر شراء ${po.po_no}`, size: 16, color: "head" }, { text: `Purchase order ${po.po_no} — Made in Egypt Gate / منصة صنع في مصر`, size: 9.5, color: "muted" }, { rule: true });
  for (const l of poLines(po, false)) B.push({ text: l, size: 11 });
  B.push({ rule: true });
  for (const l of poLines(po, true)) B.push({ text: l, size: 9.5, color: "muted" });
  B.push({ rule: true }, { text: "صدر أمر الشراء ده من منصة صنع في مصر لما المشتري وافق على عرض المورّد اللي اتبعت من لوحة التحكم. السعر والشروط من عرض المورّد كما كتبه. المنصة مش طرف في الدفع.", size: 9, color: "muted" },
    { text: "Issued by Made in Egypt Gate when the buyer accepted the supplier's quote sent from the dashboard. Price and terms are the supplier's quote as written. The platform is not a party to the payment.", size: 8.5, color: "muted" });
  return reportPdf({ title: `Purchase order ${po.po_no}`, blocks: B });
}

/* ---------- the printable purchase order page (the link of both e-mails) ---------- */
const PO_CSS = "body{font-family:Tahoma,Arial,sans-serif;background:#f6f4ee;color:#1d2b22;margin:0;padding:24px 16px}main{max-width:760px;margin:auto;background:#fff;border-radius:16px;padding:24px;box-shadow:0 10px 30px -15px rgba(0,0,0,.25)}h1{font-size:1.3rem;margin:0 0 4px;color:#8E0B20}p{line-height:1.8}.muted{color:#666;font-size:.88rem}table{width:100%;border-collapse:collapse;margin:12px 0;font-size:.95rem}th,td{border-bottom:1px solid #e3e3e3;padding:8px 6px;text-align:start;vertical-align:top;overflow-wrap:anywhere}th{color:#555;font-weight:700;width:34%}.en{direction:ltr;text-align:left;color:#555}.st{display:inline-block;border-radius:99px;padding:2px 12px;background:#e9f7ef;color:#0b5d3b;font-weight:700;font-size:.85rem}.box{background:#f3f7f4;border-radius:12px;padding:10px 14px}@media print{body{background:#fff;padding:0}main{box-shadow:none;border-radius:0;padding:0}.noprint{display:none}}";
const poHtml = (title, body, status = 200) => new Response(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><style>${PO_CSS}</style></head><body><main>${body}<p class="muted" style="margin-top:22px">منصة صنع في مصر · Made in Egypt Gate</p></main></body></html>`,
  { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" } });
const poPageMsg = (msg, status) => poHtml("أمر شراء / Purchase order", `<h1>${esc(msg)}</h1>`, status);
async function poPage(env, url) {
  const po = await poByTok(env, url.searchParams.get("t"));
  if (!po) return poPageMsg("رابط غير صالح / Invalid link", 404);
  if (url.searchParams.get("format") === "pdf") return new Response(poPdf(po), { status: 200, headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${po.po_no}.pdf"`, "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" } });
  const T = jparse(po.terms_json, {}), items = jparse(po.items_json, []), st = ST_LABEL[po.status] || [po.status, po.status];
  const row = (ar, en, v) => (v ? `<tr><th>${esc(ar)}<br><span class="en">${esc(en)}</span></th><td dir="auto">${esc(v)}</td></tr>` : "");
  const dates = [["issued_at", "تاريخ الإصدار", "Issued"], ["shipped_at", "تم الشحن", "Shipped"], ["delivered_at", "تم التسليم", "Delivered"], ["received_at", "تم الاستلام", "Received"]].map(([k, a, e]) => row(a, e, po[k] ? String(po[k]).slice(0, 16).replace("T", " ") + " UTC" : "")).join("");
  return poHtml(`${po.po_no} — أمر شراء`, `<h1>أمر شراء <span dir="ltr">${esc(po.po_no)}</span></h1><p class="en">Purchase order ${esc(po.po_no)}</p><p><span class="st">${esc(st[0])} · ${esc(st[1])}</span></p>
<table>${row("رقم الطلب", "Request", po.ref)}${row("المشتري", "Buyer", [po.buyer_name, po.buyer_company].filter(Boolean).join(" — "))}${row("المورّد", "Supplier", po.supplier_name)}${row("الموضوع", "Subject", po.about)}
${items.map((it, i) => row("بند " + (i + 1), "Item " + (i + 1), `${it.name}${it.qty ? " × " + it.qty : ""}${it.unit ? " " + it.unit : ""}`)).join("")}
${row("الكمية", "Quantity", [T.quantity, T.unit].filter(Boolean).join(" "))}${row("السعر (من عرض المورّد)", "Price (the supplier's quote)", T.price ? `${T.price} ${T.currency || ""}` : "")}${row("أقل كمية", "Minimum order", T.moq)}${row("مدة التوريد", "Lead time", T.lead_time)}
${row("العرض ساري لحد", "Quote valid until", T.validity)}${row("التسليم", "Delivery", [T.delivery, T.city, T.governorate].filter(Boolean).join(" — "))}${row("مطلوب قبل", "Needed by", T.needed_by)}${row("ملاحظة المورّد", "Supplier's note", T.note)}${row("ملاحظة الشحن", "Shipping note", po.ship_note)}${dates}</table>
<div class="box"><p>صدر أمر الشراء ده من منصة صنع في مصر لما المشتري وافق على عرض المورّد اللي اتبعت من لوحة التحكم. السعر والشروط من عرض المورّد كما كتبه، والتواصل بين الطرفين بيكمل عن طريق المنصة. المنصة مش طرف في الدفع.</p><p class="en">Issued by Made in Egypt Gate when the buyer accepted the supplier's quote sent from the dashboard. Price and terms are the supplier's quote as written; contact between the parties goes on through the platform. The platform is not a party to the payment.</p></div>
<p class="muted noprint">للطباعة: Ctrl+P (أو «مشاركة ← طباعة» على الموبايل) · To print: Ctrl+P · <a href="${esc(await poUrl(env, po.id, "pdf"))}">PDF</a></p>`);
}

/* ---------- supplier API (/api/me/orders) ---------- */
export const isMeOrdersPath = p => /^\/api\/me\/orders(\/|$)/.test(p);
export async function handleMeOrders(req, env, ctx) {
  env = env || {};
  if (req.method === "OPTIONS") return preflight();
  const url = new URL(req.url), path = url.pathname.replace(/^\/api\/me\/orders/, "").replace(/\/+$/, "") || "/";
  try {
    if (!env.DB) return err(503, "store_off", "store not configured");
    const me = await authUser(req, env);
    if (!me) return err(401, "unauthorized", "sign in required");
    if (!(await ordersOn(env))) return offErr();
    if (path === "/") return req.method === "GET" ? json(await myOrders(env, me)) : err(405, "method", "method not allowed");
    const m = path.match(/^\/([A-Za-z0-9-]{8,30})\/(shipped|delivered)$/);
    if (!m) return err(404, "not_found", "not found");
    if (req.method !== "POST") return err(405, "method", "method not allowed");
    const b = await readJson(req, 8192); const be = bodyErr(b); if (be) return be;
    const pn = m[1].toUpperCase();
    const po = PO_RX.test(pn) ? await env.DB.prepare("SELECT * FROM purchase_orders WHERE po_no = ?").bind(pn).first() : null;
    if (!po || po.supplier_id !== me.id) return err(404, "not_found", "not found"); // another member's order looks like none
    if (!(await rateOk(env, "ordsup|" + me.id, ORD_LIM.supplierPerHour, 3600))) return err(429, "rate_limited", "too many requests, try again later");
    const r = await supplierStep(env, po, me, m[2], b);
    if (!r.ok) return err(r.status || 400, r.code, r.error);
    return json(r.body);
  } catch (e) {
    console.error("me orders error", e && e.stack || e);
    return err(500, "server", "server error");
  }
}
export async function myOrders(env, me) {
  const { results: sup } = await env.DB.prepare("SELECT * FROM purchase_orders WHERE supplier_id = ? ORDER BY issued_at DESC LIMIT 200").bind(me.id).all();
  const e = String(me.email || "").toLowerCase(), ok = !!me.email_verified_at;
  const { results: inqs } = isGmail(e) && ok
    ? await env.DB.prepare("SELECT id, ref FROM inquiries WHERE user_id = ? OR (email_key = ? AND (lower(email) LIKE '%@gmail.com' OR lower(email) LIKE '%@googlemail.com')) LIMIT 500").bind(me.id, emailKey(e)).all()
    : await env.DB.prepare("SELECT id, ref FROM inquiries WHERE user_id = ? OR (lower(email) = ? AND ? != '') LIMIT 500").bind(me.id, e, ok ? "1" : "").all();
  const ids = (inqs || []).map(r => r.id), buy = [];
  for (let i = 0; i < ids.length; i += 90) { const part = ids.slice(i, i + 90); const { results } = await env.DB.prepare(`SELECT * FROM purchase_orders WHERE inquiry_id IN (${part.map(() => "?").join(", ")})`).bind(...part).all(); buy.push(...(results || [])); }
  buy.sort((a, b) => String(b.issued_at).localeCompare(String(a.issued_at)));
  const out = async (p, side) => ({ ...poOut(p, { rating: await ratingOf(env, p.id), side }), url: await poUrl(env, p.id), pdf_url: await poUrl(env, p.id, "pdf"), track: side === "buyer" ? "track.html#" + p.ref : "" });
  const as_supplier = []; for (const p of sup || []) as_supplier.push(await out(p, "supplier"));
  const as_buyer = []; for (const p of buy) as_buyer.push(await out(p, "buyer"));
  return { as_supplier, as_buyer };
}
export async function supplierStep(env, po, me, step, b) {
  const note = line(b && b.note, ORD_LIM.note);
  if (note && contactIn(note, env)) return no(400, "invalid_note", CONTACT_ERR);
  const rank = { issued: 0, shipped: 1, delivered: 2, received: 3 }, want = step === "shipped" ? 1 : 2;
  if (rank[po.status] >= want) return { ok: true, body: { ok: true, already: true, order: poOut(po, { side: "supplier" }) } };
  const t = now();
  const up = step === "shipped"
    ? await env.DB.prepare("UPDATE purchase_orders SET status = 'shipped', shipped_at = ?, ship_note = CASE WHEN ? != '' THEN ? ELSE ship_note END, updated_at = ? WHERE id = ? AND status = 'issued'").bind(t, note, note, t, po.id).run()
    : await env.DB.prepare("UPDATE purchase_orders SET status = 'delivered', delivered_at = ?, ship_note = CASE WHEN ? != '' THEN ? ELSE ship_note END, updated_at = ? WHERE id = ? AND status IN ('issued', 'shipped')").bind(t, note, note, t, po.id).run();
  const fresh = await env.DB.prepare("SELECT * FROM purchase_orders WHERE id = ?").bind(po.id).first();
  if (!up.meta || !up.meta.changes) return { ok: true, body: { ok: true, already: true, order: poOut(fresh, { side: "supplier" }) } };
  const inq = asInq(await getInq(env, po.ref)), track = await trackUrl(env, po.ref);
  const S = step === "shipped"
    ? { ar: `المورّد ${po.supplier_name} سجّل «تم الشحن / جاري التسليم» لأمر الشراء ${po.po_no}.${note ? "\nملاحظته: " + note : ""}`, en: `The supplier ${po.supplier_name} marked purchase order ${po.po_no} as shipped / being delivered.${note ? "\nNote: " + note : ""}`, sa: `الطلبية ${po.po_no} اتشحنت`, se: `Order ${po.po_no} shipped` }
    : { ar: `المورّد ${po.supplier_name} سجّل «تم التسليم» لأمر الشراء ${po.po_no}.${note ? "\nملاحظته: " + note : ""}\nلو الطلبية وصلتك: أكّد «تم الاستلام» وقيّم المورّد والمنصة من صفحة التتبع.`, en: `The supplier ${po.supplier_name} marked purchase order ${po.po_no} as delivered.${note ? "\nNote: " + note : ""}\nIf the order reached you, confirm receipt and rate the supplier and the platform on the tracking page.`, sa: `الطلبية ${po.po_no} اتسلّمت — أكّد الاستلام`, se: `Order ${po.po_no} delivered — confirm receipt` };
  await ev(env, inq.id, step, { visible: 1, actor: po.supplier_name, body: S.ar, en: S.en, meta: { po_no: po.po_no, member_id: me.id } });
  let sent = false;
  if (inq && inq.email) {
    const r = await mail(env, { id: `ordb-${step}-${po.id}`, to: inq.email, lang: inq.lang, list: "updates", subject: inq.lang === "en" ? S.se : S.sa,
      ar: `${S.ar}\n\nصفحة التتبع: ${track}\nأمر الشراء: ${await poUrl(env, po.id)}`, en: `${S.en}\n\nTracking page: ${track}\nPurchase order: ${await poUrl(env, po.id)}`,
      why: "تحديث تلقائي على طلبيتك / Automatic update on your order." });
    sent = !!r.sent;
    const uid = await buyerUid(env, inq);
    if (uid) await notify(env, uid, { kind: "order_" + step, title: S.sa, title_en: S.se, body: note, body_en: note, url: "track.html#" + po.ref, ref: po.ref });
  }
  return { ok: true, body: { ok: true, buyer_notified: sent, order: poOut(fresh, { side: "supplier" }) } };
}
/* «طلبات واردة لي» (me.js): the purchase order of a request, as its supplier may see it — null when there is none, {mine:false} when the
   buyer chose another supplier (never his name) */
export async function poForSupplier(env, inquiryId, memberId) {
  if (!(await ordersOn(env))) return null;
  const p = await poOfInq(env, inquiryId);
  if (!p) return null;
  return p.supplier_id === memberId ? { mine: true, po_no: p.po_no, status: p.status } : { mine: false };
}

/* ---------- cron: ONE reminder to the buyer to confirm receipt / rate ---------- */
export async function ordersCron(env, nowMs = Date.now()) {
  const out = { reminded: 0 };
  if (!env || !env.DB || !(await ordersOn(env))) return { off: "no_0017" };
  const cut = iso(nowMs - ORD_LIM.remindDays * 86400000);
  const { results } = await env.DB.prepare(`SELECT * FROM purchase_orders WHERE reminded_at = '' AND ((status = 'delivered' AND delivered_at != '' AND delivered_at < ?) OR (status = 'received' AND received_at < ? AND id NOT IN (SELECT po_id FROM order_ratings))) LIMIT 30`).bind(cut, cut).all();
  for (const po of results || []) {
    const claim = await env.DB.prepare("UPDATE purchase_orders SET reminded_at = ? WHERE id = ? AND reminded_at = ''").bind(iso(nowMs), po.id).run();
    if (!claim.meta || !claim.meta.changes) continue;
    const row = await getInq(env, po.ref); if (!row) continue;
    const inq = asInq(row), track = await trackUrl(env, po.ref), rcv = po.status === "received";
    const r = await mail(env, { id: `ordrem-${po.id}`, to: inq.email, lang: inq.lang, list: "updates", subject: inq.lang === "en" ? (rcv ? `How was order ${po.po_no}?` : `Did order ${po.po_no} reach you?`) : (rcv ? `قيّم الطلبية ${po.po_no}` : `الطلبية ${po.po_no} وصلتك؟`),
      ar: rcv ? `تذكير واحد بس: إنت أكّدت استلام الطلبية (أمر الشراء ${po.po_no} من ${po.supplier_name}). يهمنا رأيك: قيّم المورّد والمنصة من 1 لـ 5 من صفحة التتبع:\n${track}`
        : `تذكير واحد بس: المورّد ${po.supplier_name} سجّل «تم التسليم» لأمر الشراء ${po.po_no}. لو الطلبية وصلتك أكّد «تم الاستلام» وقيّم المورّد والمنصة من صفحة التتبع:\n${track}\nلو لسه ماوصلتش، كلّمنا من نفس الصفحة.`,
      en: rcv ? `One reminder only: you confirmed receipt of purchase order ${po.po_no} from ${po.supplier_name}. Your opinion matters: rate the supplier and the platform from 1 to 5 on the tracking page:\n${track}`
        : `One reminder only: the supplier ${po.supplier_name} marked purchase order ${po.po_no} as delivered. If it reached you, confirm receipt and rate the supplier and the platform on the tracking page:\n${track}`,
      why: "تذكير تلقائي على طلبيتك / Automatic reminder on your order." });
    await ev(env, inq.id, "order_reminder", { meta: { po_no: po.po_no, sent: !!r.sent, kind: rcv ? "rate" : "receipt" } });
    if (r.sent) out.reminded++;
  }
  return out;
}

/* ---------- admin: the pipeline (Control Center «الطلبيات وأوامر الشراء») ---------- */
export const STAGES = ["request", "quotes", "accepted", "shipped", "delivered", "received", "rated"];
export const STAGE_LABEL = { request: ["طلب بدون عروض", "Request, no quote yet"], quotes: ["وصلته عروض", "Quotes received"], accepted: ["اتوافق — أمر شراء", "Accepted — purchase order"], shipped: ["تم الشحن", "Shipped"], delivered: ["تم التسليم", "Delivered"], received: ["تم الاستلام", "Received"], rated: ["اتقيّم", "Rated"] };
const stageOf = r => (r.rated_at ? "rated" : r.po_status === "received" ? "received" : r.po_status === "delivered" ? "delivered" : r.po_status === "shipped" ? "shipped" : r.po_id ? "accepted" : r.nq > 0 ? "quotes" : "request");
const avg = a => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 100) / 100 : null);
async function pipelineRows(env, url) {
  const where = [ROUTABLE_SQL], args = [];
  const from = line(url.searchParams.get("from"), 10), to = line(url.searchParams.get("to"), 10), q = line(url.searchParams.get("q"), 100);
  if (from && dateOk(from)) { where.push("i.created_at >= ?"); args.push(dayStartIso(from)); }
  if (to && dateOk(to)) { where.push("i.created_at < ?"); args.push(dayAfterIso(to)); }
  if (q) { const l = "%" + q.replace(/[%_]/g, "") + "%"; where.push("(i.ref LIKE ? OR i.company LIKE ? OR p.po_no LIKE ? OR p.supplier_name LIKE ? OR p.about LIKE ?)"); args.push(l, l, l, l, l); }
  const { results } = await env.DB.prepare(`SELECT i.id, i.ref, i.kind, i.status, i.created_at, i.company AS buyer_company, i.target_name, i.payload_json,
      (SELECT COUNT(*) FROM quotes x WHERE x.inquiry_id = i.id) AS nq, (SELECT COUNT(DISTINCT x.route_id) FROM quotes x WHERE x.inquiry_id = i.id) AS nsup,
      p.id AS po_id, p.po_no, p.status AS po_status, p.supplier_id, p.supplier_name, p.about, p.price, p.currency, p.issued_at, p.shipped_at, p.delivered_at, p.received_at,
      r.supplier_stars, r.supplier_comment, r.platform_stars, r.platform_comment, r.created_at AS rated_at
    FROM inquiries i LEFT JOIN purchase_orders p ON p.inquiry_id = i.id LEFT JOIN order_ratings r ON r.po_id = p.id WHERE ${where.join(" AND ")} ORDER BY i.created_at DESC LIMIT 20000`).bind(...args).all();
  return (results || []).map(r => ({ ...r, stage: stageOf(r) }));
}
const rowOut = r => { const p = jparse(r.payload_json, {}); return { ref: r.ref, kind: r.kind, inquiry_status: r.status, created_at: r.created_at, buyer_company: r.buyer_company, about: r.about || line(p.product || p.title || r.target_name || "", 120), quotes: r.nq, suppliers_quoting: r.nsup,
  stage: r.stage, po_no: r.po_no || "", supplier_name: r.supplier_name || "", price: r.price || "", currency: r.currency || "", issued_at: r.issued_at || "", shipped_at: r.shipped_at || "", delivered_at: r.delivered_at || "", received_at: r.received_at || "",
  supplier_stars: r.supplier_stars || null, platform_stars: r.platform_stars || null, supplier_comment: r.supplier_comment || "", platform_comment: r.platform_comment || "", rated_at: r.rated_at || "" }; };
export async function pipeline(env, url) {
  if (!(await ordersOn(env))) return { available: false, stages: STAGES, labels: STAGE_LABEL };
  const rows = await pipelineRows(env, url), counts = {}, reached = {};
  for (const s of STAGES) { counts[s] = 0; reached[s] = 0; }
  for (const r of rows) { counts[r.stage]++; for (let i = 0; i <= STAGES.indexOf(r.stage); i++) reached[STAGES[i]]++; }
  const rated = rows.filter(r => r.rated_at), bySup = new Map();
  for (const r of rated) { const k = r.supplier_id; if (!bySup.has(k)) bySup.set(k, { supplier_id: k, supplier_name: r.supplier_name, stars: [] }); bySup.get(k).stars.push(r.supplier_stars); }
  const stage = line(url.searchParams.get("stage"), 20);
  const list = rows.filter(r => (stage ? r.stage === stage : true));
  return { available: true, stages: STAGES, labels: STAGE_LABEL, total: rows.length, counts, reached,
    ratings: { platform: { avg: avg(rated.map(r => r.platform_stars)), n: rated.length }, supplier: { avg: avg(rated.map(r => r.supplier_stars)), n: rated.length },
      suppliers: [...bySup.values()].map(s => ({ supplier_id: s.supplier_id, supplier_name: s.supplier_name, avg: avg(s.stars), n: s.stars.length })).sort((a, b) => b.n - a.n || b.avg - a.avg).slice(0, 100) },
    items: list.slice(0, 300).map(rowOut), items_total: list.length,
    completed: rows.filter(r => r.stage === "received" || r.stage === "rated").slice(0, 200).map(rowOut) };
}
export const PIPE_CSV = ["ref", "kind", "inquiry_status", "created_at", "stage", "quotes", "suppliers_quoting", "po_no", "buyer_company", "supplier_name", "about", "price", "currency", "issued_at", "shipped_at", "delivered_at", "received_at", "supplier_stars", "platform_stars", "supplier_comment", "platform_comment", "rated_at"];
export async function pipelineCsv(env, url) {
  if (!(await ordersOn(env))) return csvText(PIPE_CSV, []);
  const stage = line(url.searchParams.get("stage"), 20);
  return csvText(PIPE_CSV, (await pipelineRows(env, url)).filter(r => (stage ? r.stage === stage : true)).map(rowOut));
}

/* ---------- the owner's daily report (daily-mail.js ownerReport): a short block for the day [from, to) ---------- */
export async function ordersDayBlock(env, from, to) {
  if (!(await ordersOn(env))) return "";
  const n = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).first("n")) || 0;
  const { results: issued } = await env.DB.prepare("SELECT po_no, supplier_name, price, currency, about FROM purchase_orders WHERE issued_at >= ? AND issued_at < ? ORDER BY issued_at LIMIT 30").bind(from, to).all();
  const shipped = await n("SELECT COUNT(*) AS n FROM purchase_orders WHERE shipped_at >= ? AND shipped_at < ?", from, to);
  const delivered = await n("SELECT COUNT(*) AS n FROM purchase_orders WHERE delivered_at >= ? AND delivered_at < ?", from, to);
  const received = await n("SELECT COUNT(*) AS n FROM purchase_orders WHERE received_at >= ? AND received_at < ?", from, to);
  const day = await env.DB.prepare("SELECT COUNT(*) AS n, AVG(supplier_stars) AS s, AVG(platform_stars) AS p FROM order_ratings WHERE created_at >= ? AND created_at < ?").bind(from, to).first();
  const all = await env.DB.prepare("SELECT COUNT(*) AS n, AVG(platform_stars) AS p, AVG(supplier_stars) AS s FROM order_ratings WHERE created_at < ?").bind(to).first();
  const f = x => (x == null ? "—" : (Math.round(x * 100) / 100).toString());
  const L = [`أوامر شراء جديدة: ${(issued || []).length}`];
  for (const p of issued || []) L.push(`  - ${p.po_no} — ${p.supplier_name}${p.price ? " — " + p.price + " " + p.currency : ""}${p.about ? " — " + line(p.about, 80) : ""}`);
  L.push(`اتشحنت: ${shipped} · اتسلّمت (المورّد): ${delivered} · أكّد المشتري الاستلام: ${received}`);
  L.push(`تقييمات اليوم: ${(day && day.n) || 0}${day && day.n ? ` (المورّدين ${f(day.s)}/5 · المنصة ${f(day.p)}/5)` : ""}`);
  L.push(`متوسط رضا المشترين عن المنصة: ${all && all.n ? `${f(all.p)}/5 من ${all.n} تقييم (والمورّدين ${f(all.s)}/5)` : "لسه مفيش تقييمات"}`);
  return L.join("\n");
}
