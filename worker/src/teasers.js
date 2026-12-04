/* Request teasers to directory factories that are NOT members (owner decision 2026-11-28 — CLAUDE.md 2.5 as he changed it).
   When a buyer sends a request (kind rfq / basket, or a contact message to one factory's profile), the REGISTERED members that match get
   the FULL request as before (inquiries.js sendRoute). Directory factories that are not registered, and that have an OFFICIAL company
   e-mail (mail-sends.js officialEmail: a role mailbox on the company's own domain, never a person's address), get a TEASER only
   (owner decision 2026-11-29: «هو بيشوف ان في عرض سعر بالكميه والمواصفات، وللاطلاع علي طلب عرض السعر وارسال عرضه للمشتري يرجي التسجيل»):
     the title of the request, its ITEMS with quantity + unit, specifications and delivery time (every item, at most TEASER_LIM.items
     lines then «و N أصناف أخرى»; an old single-product request: the product, its quantity and its specifications), its sector, its
     region and its closing date — NEVER the buyer's name, company, e-mail, phone, address, budget / price or free notes, and every text
     is scrubbed of phone numbers, e-mail addresses, links and social accounts (contacts.js) and cut — then the line «للاطلاع على طلب عرض
     السعر كاملاً وإرسال عرضكم للمشتري يرجى التسجيل في المنصة» with the registration link of the plan that receives requests of that market.
   Who: the request's own target when it is a directory profile (a contact on a factory's page), else the directory candidates of the
   matching engine (candidates.js directoryCandidates: sector + product words, the same as the admins' no-match list), at most
   TEASER_PER_REQUEST (5). Never a profile a member owns (members.factory_ref), never an address of a member account, never the buyer.
   Where the addresses come from (admin-only, never public): directory_contacts (0015, the team adds them with the page of the company's
   site that publishes the address) and the old site's imported companies linked to the profile (cc_legacy_companies.factory_ref), each
   through officialEmail() (with the company's web site when the row has one), and the official e-mails of the researched directory rows
   (data/facx.js element 10, owner decision 2026-11-28 → worker/build-index.js data.json «oe»: the e-mail, the company's site, the page that
   publishes it), through the same officialEmail() with that site.
   Rules: one e-mail per request per address (mail_sends teaser|<ref>|<email_key>, claimed before sending), one teaser per address per
   Cairo day, a daily cap for the whole platform (TEASER_DAILY_CAP, default 50; the requests left wait for the next day while they are
   at most 3 days old), the stop link of list «teaser» in every e-mail (List-Unsubscribe header + link, common.js mail(); a stopped
   address is skipped before it uses the cap), the block list. A request is looked at 10 minutes after it arrived (the team can block a
   spam request first) and only while it is open (not closed / blocked). Owner switch request_teasers (default ON); also nothing while
   the owner's «registrations» switch is off (a teaser invites a registration). Without migration 0015: nothing is sent. */
import { mail, line, str, jparse, emailKey, cairoDay, addDays, govName, isBlocked, unsubscribed, site, stripLinks, noReply, sha256, isEmail, team } from "./common.js";
import { norm } from "./text.js";
import { trackUrl, moreItems } from "./inquiries.js";
import { directoryCandidates } from "./candidates.js";
import { featureOn } from "./flags.js";
import { scrubContacts } from "./contacts.js";
import { storeOn, claim, settle, statusOf, sentOn, exists, officialEmail, planForMarket } from "./mail-sends.js";
import { hasTable, dirRow, dirOfficial, factoryNames, fail, batch, body as ccBody, paging, all as ccAll, first as ccFirst } from "./acc-base.js";

export const TEASER_LIM = Object.freeze({ perRequest: 5, dailyCap: 50, inquiriesPerTick: 3, waitMin: 10, maxAgeDays: 3, closeDays: 30, title: 90, items: 10, itemName: 120, specs: 240, buyerList: 5, reminderHours: 48, reminderMaxDays: 5 });
const capOf = env => Math.max(0, Math.min(1000, parseInt(env && env.TEASER_DAILY_CAP, 10) >= 0 ? parseInt(env.TEASER_DAILY_CAP, 10) : TEASER_LIM.dailyCap));
const perReqOf = env => Math.max(1, Math.min(10, parseInt(env && env.TEASER_PER_REQUEST, 10) || TEASER_LIM.perRequest));
const KIND = { rfq: ["طلب عرض سعر", "Request for quotation"], basket: ["طلب سلة منتجات", "Product basket request"], contact: ["رسالة من مشتري لشركتكم", "A buyer's message to your company"] };
const MARKET = { local: ["مصر", "Egypt"], gulf: ["الخليج والدول العربية", "the Gulf & Arab countries"], africa: ["أفريقيا", "Africa"], asia: ["آسيا", "Asia"], europe: ["أوروبا", "Europe"] };
const PLAN = { basic: ["الباقة الأساسية", "the Basic plan"], premium: ["الباقة المميزة", "the Premium plan"], partner: ["باقة الشريك الأساسي", "the Core Partner plan"], strategic: ["باقة الشريك الاستراتيجي", "the Strategic Partner plan"] };
const targeted = inq => inq.kind === "contact" || (/^(factory|company)$/.test(inq.target_type || "") && !!inq.target_id);
const refOf = s => { const m = /#([A-Za-z0-9_.-]{1,60})$/.exec(String(s || "")); return m ? m[1] : String(s || "").replace(/^company\.html#/, "").trim(); };

/* the title a non-member may see: what is asked for, without anything that would identify the buyer or the size of the deal */
export function teaserTitle(env, inq, en = false) {
  const p = inq.payload || {}, it = (inq.items || [])[0] || {};
  const raw = inq.kind === "contact" ? (p.product || p.title || "") : (p.product || p.title || p.material || it.name || it.product || "");
  let t = stripLinks(str(raw, 400).replace(/[^\s@<>()"]+@[^\s@<>()"]+\.[a-z]{2,}/gi, " "), env)  // e-mail addresses, then links
    .replace(/\[رابط محذوف \/ link removed\]/g, " ")
    .replace(/(?:^|\s)(?:بسعر|السعر|سعر|اتصل|اتصلوا|كلمني|كلموني|تواصل|واتساب|واتس|موبايل|تليفون|call|whatsapp|price|phone|tel)(?=\s|$|[:،,.])/gi, " ") // contact / price lead words
    .replace(/\+?\d[\d\s().-]{6,}\d/g, " ")                                                       // phone numbers / long numbers
    .replace(/\d[\d.,٫]*\s*(?:مليون|ألف|الف)?\s*(?:جنيه|جنية|ج\.?م|دولار|يورو|ريال|درهم|egp|usd|eur|sar|aed|\$|€)/gi, " ") // amounts
    .replace(/(?:الكمي[ةه]|كمي[ةه]|عدد|quantity|qty)\s*[:：]?\s*\d[\d.,]*\s*\S*/gi, " ")          // «الكمية: 500 …»
    .replace(/\d[\d.,]*\s*(?:طن|اطنان|أطنان|كيلو|كجم|كيلوجرام|قطع[ةه]?|وحد[ةه]|وحدات|عبو[ةه]|كرتون[ةه]?|شيكارة|شكاير|pcs|pieces|units?|tons?|tonnes?|kgs?)(?=\s|$|[،,.])/gi, " ")
    .replace(/\s{2,}/g, " ").replace(/^[\s،,.:\-–—]+|[\s،,:\-–—]+$/g, "").trim();
  t = line(t, TEASER_LIM.title);
  // a request of several items: the first one + «و N أصناف أخرى» (owner 2026-11-29); the other names stay in the request itself
  const more = t && inq.kind !== "contact" ? moreItems((inq.items || []).length - 1, en) : "";
  return t ? t + more : line(inq.sector || p.sector || "", TEASER_LIM.title) || KIND[inq.kind === "basket" ? "basket" : inq.kind === "contact" ? "contact" : "rfq"][en ? 1 : 0];
}
/* the items a non-member may see (owner 2026-11-29): each requested item with its quantity + unit, its specifications and its delivery
   time — scrubbed of contacts (contacts.js) and of amounts of money (a budget is never shown), cut, at most TEASER_LIM.items lines then
   «و N أصناف أخرى». An old single-product request: its quantity and specifications (the product is the title). A contact message to one
   factory has none. Only these fields are read: never the buyer's name, company, contacts, address, budget or free notes. → lines */
const AMOUNT = /\d[\d.,٫]*\s*(?:مليون|ألف|الف)?\s*(?:جنيه|جنية|ج\.?م|دولار|يورو|ريال|درهم|egp|usd|eur|sar|aed|\$|€)/gi;
const DLV_EN = { "خلال أسبوع": "within a week", "خلال أسبوعين": "within two weeks", "خلال شهر": "within a month" };
const tclean = (env, v, max) => { const t = line(scrubContacts(str(v, 2000).replace(AMOUNT, " "), env).replace(/\s{2,}/g, " "), 2000); return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t; };
export function teaserItems(env, inq, en = false) {
  if (inq.kind === "contact") return [];
  const p = inq.payload || {}, Q = en ? "Quantity: " : "الكمية: ", S = en ? "Specifications: " : "المواصفات: ", D = en ? "Delivery: " : "وقت التوريد: ";
  const qtyOf = (q, u) => (q != null && q !== "" ? tclean(env, `${q}${u ? " " + u : ""}`, 80) : "");
  const items = (inq.items || []).filter(it => it && line(it.name || it.product, 200));
  if (!items.length) {
    const q = qtyOf(p.quantity != null && p.quantity !== "" ? p.quantity : p.qty, p.unit), sp = tclean(env, p.specs, TEASER_LIM.specs);
    return [q ? "• " + Q + q : "", sp ? "• " + S + sp : ""].filter(Boolean);
  }
  const L = items.slice(0, TEASER_LIM.items).map((it, i) => {
    const q = qtyOf(it.qty != null && it.qty !== "" ? it.qty : it.quantity, it.unit), sp = tclean(env, it.specs, TEASER_LIM.specs), d = tclean(env, it.delivery, 60);
    return `${i + 1}. ${[tclean(env, it.name || it.product, TEASER_LIM.itemName), q ? Q + q : "", sp ? S + sp : "", d ? D + (en && DLV_EN[d] ? DLV_EN[d] : d) : ""].filter(Boolean).join(" — ")}`;
  });
  const more = items.length - L.length;
  if (more > 0) L.push(moreItems(more, en).trim());
  return [(en ? `Requested items (${items.length}):` : `الأصناف المطلوبة (${items.length}):`), ...L];
}
export function teaserFacts(env, inq, nowMs = Date.now()) {
  const p = inq.payload || {}, mk = MARKET[inq.market] ? inq.market : "local";
  const gov = govName(inq.governorate || p.governorate || ""), govEn = govName(inq.governorate || p.governorate || "", true);
  const created = Date.parse(inq.created_at) || nowMs, close = addDays(cairoDay(created), TEASER_LIM.closeDays);
  const want = /^(\d{4}-\d{2}-\d{2})/.exec(String(p.deadline || "")), today = cairoDay(nowMs);
  const deadline = want && want[1] >= today && want[1] < close ? want[1] : close;   // open through its closing day (open.js, owner 2026-12-04)
  const sector = line(inq.sector || p.sector || "", 80);
  const plan = planForMarket(mk);
  return { title: teaserTitle(env, inq), title_en: teaserTitle(env, inq, true), items: teaserItems(env, inq), items_en: teaserItems(env, inq, true), sector, region: gov ? [gov + (mk === "local" ? "، مصر" : ""), govEn + (mk === "local" ? ", Egypt" : "")] : MARKET[mk], deadline, plan,
    register_url: `${site(env)}register/#${plan}`, kind: KIND[inq.kind === "basket" ? "basket" : inq.kind === "contact" ? "contact" : "rfq"] };
}
/* the one line after the request (the owner's words, 2026-11-29) + the registration link of the right plan */
export const TEASER_LINE = Object.freeze({ ar: "للاطلاع على طلب عرض السعر كاملاً وإرسال عرضكم للمشتري يرجى التسجيل في المنصة", en: "To see the full request for quotation and send your quote to the buyer, please register on the platform" });
export function teaserMail(env, inq, facts, { company = "" } = {}) {
  const f = facts, P = PLAN[f.plan] || PLAN.basic;
  const rows = [`• ${f.kind[0]}: ${f.title}`, ...(f.items || []), f.sector ? `• القطاع: ${f.sector}` : "", `• المنطقة: ${f.region[0]}`, `• آخر موعد: ${f.deadline}`].filter(Boolean).join("\n");
  const rowsEn = [`• ${f.kind[1]}: ${f.title_en || f.title}`, ...(f.items_en || []), f.sector ? `• Sector: ${f.sector}` : "", `• Region: ${f.region[1]}`, `• Closing date: ${f.deadline}`].filter(Boolean).join("\n");
  return {
    subject: `طلب جديد في مجالكم على منصة صنع في مصر: ${line(f.title, 70)} / A new request in your field`,
    ar: `السلام عليكم${company ? " " + line(company, 80) : ""}،\nوصل على منصة صنع في مصر طلب جديد في مجال شركتكم:\n\n${rows}\n\n${TEASER_LINE.ar} (${P[0]}):\n${f.register_url}`,
    en: `Hello,\nA new request in your company's field arrived on Made in Egypt Gate:\n\n${rowsEn}\n\n${TEASER_LINE.en} (${P[1]}):\n${f.register_url}`,
    why: "وصلتكم لأن شركتكم موجودة في دليل المنصة، على إيميل الشركة الرسمي المنشور / Sent because your company is listed in the platform's directory, to its published official address.",
  };
}

/* the official address of each directory profile (ref → {email, company}); members' profiles / addresses are left out */
export async function officialAddresses(env, refs) {
  const out = new Map(), R = [...new Set(refs.filter(Boolean))].slice(0, 40);
  if (!R.length) return out;
  const ph = R.map(() => "?").join(", ");
  const rows = async (sql, ...a) => { try { return (await env.DB.prepare(sql).bind(...a).all()).results || []; } catch (e) { return []; } };
  if (await hasTable(env, "directory_contacts"))
    for (const r of await rows(`SELECT factory_ref, company, email, source_url FROM directory_contacts WHERE status = 'active' AND factory_ref IN (${ph}) ORDER BY id`, ...R)) {
      const e = officialEmail(r.email, r.source_url); if (e && !out.has(r.factory_ref)) out.set(r.factory_ref, { email: e, company: r.company });
    }
  if (await hasTable(env, "cc_legacy_companies")) {
    /* the old site's companies (owner 2026-11-29: «المصنع اللي متسجل»): a company that was a REGISTERED member of the old site gets the
       teaser at the address it registered there (it gave it to this platform), even when it is not a role mailbox; a «lead» row of the
       old system only at an official address. Linked by factory_ref, else by the exact company name of the profile (text.js norm) */
    const legacyMail = r => officialEmail(r.email, r.web) || (/^registered$/i.test(String(r.status || "")) && isEmail(String(r.email || "").trim().toLowerCase()) ? String(r.email).trim().toLowerCase() : "");
    for (const r of await rows(`SELECT factory_ref, company, email, web, status FROM cc_legacy_companies WHERE factory_ref IN (${ph}) AND email != '' ORDER BY id`, ...R)) {
      const e = legacyMail(r); if (e && !out.has(r.factory_ref)) out.set(r.factory_ref, { email: e, company: r.company, via: "legacy" });
    }
    const byKey = new Map();
    for (const ref of R) { if (out.has(ref)) continue; const f = dirRow(ref), k = f ? norm(String(f[0] || "")) : ""; if (k && k.length >= 4 && !byKey.has(k)) byKey.set(k, ref); }
    if (byKey.size)
      for (const r of await rows(`SELECT company_key, company, email, web, status FROM cc_legacy_companies WHERE factory_ref = '' AND email != '' AND company_key IN (${[...byKey.keys()].map(() => "?").join(", ")}) ORDER BY id`, ...byKey.keys())) {
        const ref = byKey.get(r.company_key), e = legacyMail(r); if (ref && e && !out.has(ref)) out.set(ref, { email: e, company: r.company, via: "legacy" });
      }
  }
  for (const ref of R) {                                                                    // researched rows: data/facx.js official_email (data.json oe)
    if (out.has(ref)) continue;
    const o = dirOfficial(ref); if (!o || !/^https:\/\/[^\s"<>]+$/i.test(o.source_url)) continue;   // the page that publishes it
    for (const em of o.emails) { const e = officialEmail(em, o.web || o.source_url); if (e) { const f = dirRow(ref); out.set(ref, { email: e, company: f ? f[0] : "" }); break; } }
  }
  if (!out.size) return out;
  for (const r of await rows(`SELECT factory_ref FROM members WHERE factory_ref IN (${ph})`, ...R)) out.delete(r.factory_ref); // a member's profile: the full request path
  const keys = [...out.values()].map(x => emailKey(x.email));
  const mem = new Set((await rows(`SELECT email FROM members WHERE email != '' AND lower(email) IN (${keys.map(() => "?").join(", ")})`, ...[...out.values()].map(x => x.email))).map(r => emailKey(r.email)));
  for (const [ref, x] of [...out]) if (mem.has(emailKey(x.email))) out.delete(ref);
  return out;
}
/* the directory profiles a request's teaser goes to: its own target, else the matching engine's directory candidates */
export function teaserRefs(env, inq) {
  if (targeted(inq)) return inq.target_type && /^(factory|company)$/.test(inq.target_type) && inq.target_id ? [{ ref: refOf(inq.target_id), name: line(inq.target_name, 160) }] : [];
  return directoryCandidates(env, inq, 12).map(c => ({ ref: refOf(c.profile_url || c.url), name: c.name, url: c.profile_url || c.url, governorate: c.governorate, maker: !!c.maker })).filter(x => x.ref);
}

/* one request → its teasers; returns {sent, skipped, capped} */
export async function teaseInquiry(env, inq, { nowMs = Date.now(), cap = capOf(env) } = {}) {
  const out = { sent: 0, skipped: 0, capped: false, invited: [], noAddress: [], refs: [] };
  const day = cairoDay(nowMs), refs = teaserRefs(env, inq);
  out.refs = refs;
  const addr = await officialAddresses(env, refs.map(r => r.ref));
  const facts = teaserFacts(env, inq, nowMs);
  let n = 0;
  for (const r of refs) {
    if (n >= perReqOf(env)) break;
    const a = addr.get(r.ref); if (!a) { if (out.noAddress.length < 10) out.noAddress.push(r); continue; }
    const key = emailKey(a.email);
    if (inq.email_key && key === inq.email_key) continue;                                   // never the buyer
    if (await exists(env, "teaser", inq.ref, a.email)) { n++; out.invited.push(r); continue; } // this request reached this address already
    if (await unsubscribed(env, a.email, "teaser") || await isBlocked(env, { email: a.email })) { out.skipped++; continue; }
    try { if (await env.DB.prepare("SELECT 1 AS x FROM mail_sends WHERE kind = 'teaser' AND email_key = ? AND day = ? AND status IN ('sent', 'claimed')").bind(key, day).first("x")) { out.skipped++; continue; } } catch (e) { /* fail soft */ }
    if (await sentOn(env, "teaser", day) >= cap) { out.capped = true; break; }
    const company = line(a.company || r.name, 160);
    if (!(await claim(env, { kind: "teaser", ref: inq.ref, email: a.email, company, factory_ref: r.ref, nowMs }))) continue;
    const m = teaserMail(env, inq, facts, { company });
    const res = await mail(env, { id: `teaser-${inq.ref}-${(await sha256(key)).slice(0, 12)}`, to: a.email, lang: "ar", list: "teaser", replyTo: noReply(env), company, ...m });
    await settle(env, { kind: "teaser", ref: inq.ref, email: a.email }, statusOf(res));
    if (res.sent) { out.sent++; out.invited.push(r); } else out.skipped++;
    n++;
  }
  return out;
}

/* ---------- after the teasers (owner 2026-11-29 «ولا شافت مصانع مشابهه … ومتردش عليه»): ----------
   · the BUYER of a request no registered member matched (status in_progress / no_match) gets ONE e-mail with the closest factories of the
     platform's directory (public profile pages only — no contact), how many of them the platform has just invited to register and answer,
     and that the request reaches every matching factory that registers within 30 days;
   · the TEAM gets the list of who was invited and who has no usable address (so the team can add an official one in «عناوين المصانع»).
   One of each per request (mail_sends kind similar_buyer / teaser_team). */
const SIM = { ar: ["مصانع ممكن تفيدك في طلبك", "مصانع من دليل المنصة قريبة من طلبك"], en: ["Factories that may help with your request", "Factories in the platform's directory close to your request"] };
export function buyerSimilarMail(env, inq, list, invited, track) {
  const en = inq.lang === "en", title = teaserTitle(env, inq);
  const rows = list.map(c => `• ${line(c.name, 120)}${c.governorate ? " — " + line(c.governorate, 60) : ""}: ${c.url}`).join("\n");
  const inv = invited > 0;
  return {
    subject: en ? `${SIM.en[0]} — ${inq.ref}` : `${SIM.ar[0]} — ${inq.ref}`,
    ar: `أهلاً ${line(inq.name, 60) || ""}،\nبخصوص طلبك ${inq.ref} (${title}): لسه مفيش مصنع مسجّل على المنصة مطابق له، فدوّرنا لك في دليل المنصة ودي أقرب المصانع لطلبك:\n\n${rows}\n\n${inv ? `بلّغنا ${invited === 1 ? "مصنع منهم" : invited + " مصانع منهم"} إن فيه طلب في مجالهم ودعيناهم يسجّلوا عشان يردّوا عليك. ` : ""}أول ما أي مصنع مطابق يسجّل على المنصة خلال 30 يوم، طلبك هيوصله كامل تلقائياً، وأي رد هيوصلك على الإيميل ده وفي صفحة التتبع:\n${track}\n\nلو حابب توسّع الطلب أو تضيف تفاصيل، رد على الإيميل ده أو كلّم جنة على الموقع.`,
    en: `Hello ${line(inq.name, 60) || ""},\nAbout your request ${inq.ref} (${title}): no factory registered on the platform matches it yet, so we searched the platform's directory. These are the closest factories:\n\n${rows}\n\n${inv ? `We told ${invited === 1 ? "one of them" : invited + " of them"} that a request in their field is waiting and invited them to register and answer you. ` : ""}As soon as a matching factory registers within 30 days, your full request reaches it automatically; any answer comes to this e-mail and to your tracking page:\n${track}\n\nTo add details, reply to this e-mail or talk to Janna on the site.`,
    why: "وصلتك لأنك بعت طلب على المنصة / Sent because you sent a request on the platform.",
  };
}
export async function afterTeasers(env, inq, r, { nowMs = Date.now() } = {}) {
  const done = { buyer: false, team: false };
  const open = /^(in_progress|no_match)$/.test(String(inq.status || ""));
  const list = (r.refs || []).filter(x => x.url).slice(0, TEASER_LIM.buyerList);
  if (open && list.length && isEmail(String(inq.email || "")) && !(await isBlocked(env, { email: inq.email })) && await claim(env, { kind: "similar_buyer", ref: inq.ref, nowMs })) {
    const track = await trackUrl(env, inq.ref);
    const m = buyerSimilarMail(env, inq, list, r.invited.length, track);
    const res = await mail(env, { id: `upd-${inq.id}-similar-${inq.ref}`, to: inq.email, lang: inq.lang === "en" ? "en" : "ar", list: "updates", replyTo: team(env) || undefined, ...m });
    await settle(env, { kind: "similar_buyer", ref: inq.ref }, statusOf(res));
    done.buyer = !!res.sent;
  }
  const box = team(env);
  if (box && (r.invited.length || r.noAddress.length) && await claim(env, { kind: "teaser_team", ref: inq.ref, nowMs })) {
    const inv = r.invited.map(x => `• ${line(x.name, 120)}${x.maker ? " (صاحب المنتج المطلوب / maker of the product)" : ""} — ${x.url}`).join("\n") || "—";
    const none = r.noAddress.map(x => `• ${line(x.name, 120)}${x.maker ? " (صاحب المنتج المطلوب / maker of the product)" : ""} — ${x.url}`).join("\n") || "—";
    const res = await mail(env, { id: `team-teasers-${inq.ref}`, to: box, lang: "ar", subject: `[متابعة] ${inq.ref}: اتبعتت دعوة لـ ${r.invited.length} مصنع${done.buyer ? " + المشتري وصله المصانع المشابهة" : ""}`,
      ar: `طلب ${inq.ref} (${teaserTitle(env, inq)})\n\nوصلتهم دعوة (عنوان الطلب وأصنافه بالكمية والمواصفات + رابط التسجيل؛ من غير بيانات المشتري):\n${inv}\n\nمن غير إيميل نقدر نبعتله — ضيف إيميل الشركة الرسمي من «عناوين المصانع» في لوحة التحكم وهيوصله في الطلب الجاي:\n${none}\n\n${done.buyer ? "المشتري وصله إيميل بأقرب المصانع ورابط التتبع." : open ? "المشتري ماوصلوش إيميل المصانع المشابهة (مفيش مصانع قريبة أو الإيميل مقفول)." : "الطلب وصل لمصانع مسجّلة."}`,
      en: `Request ${inq.ref}: invited ${r.invited.length}, no address ${r.noAddress.length}. ${done.buyer ? "The buyer received the closest factories." : ""}` });
    await settle(env, { kind: "teaser_team", ref: inq.ref }, statusOf(res));
    done.team = !!res.sent;
  }
  return done;
}

/* the requests of the last 7 days that are still unanswered and already had their teaser run BEFORE this follow-up existed (owner
   2026-11-29 «طلبيات محدش بيرد عليها»): once each (marker followup_run) — the teasers again (each address still at most once per request;
   the old site's registered companies are new sources), then the buyer's similar factories and the team's list */
export async function followUpCatchup(env, nowMs = Date.now(), cap = capOf(env)) {
  const out = { requests: 0, sent: 0, buyers: 0 };
  let rows = [];
  try {
    rows = (await env.DB.prepare(`SELECT i.* FROM inquiries i WHERE i.status IN ('in_progress', 'no_match') AND i.replies_count = 0 AND i.created_at > ? AND i.created_at < ?
        AND (i.kind IN ('rfq', 'basket') OR (i.kind = 'contact' AND i.target_type IN ('factory', 'company')))
        AND EXISTS (SELECT 1 FROM mail_sends s WHERE s.kind = 'teaser_run' AND s.ref = i.ref)
        AND NOT EXISTS (SELECT 1 FROM mail_sends s WHERE s.kind IN ('followup_run', 'similar_buyer') AND s.ref = i.ref) ORDER BY i.created_at DESC LIMIT ?`)
      .bind(new Date(nowMs - 7 * 86400000).toISOString(), new Date(nowMs - TEASER_LIM.waitMin * 60000).toISOString(), TEASER_LIM.inquiriesPerTick).all()).results || [];
  } catch (e) { return out; }
  for (const row of rows) {
    const inq = { ...row, payload: jparse(row.payload_json, {}), items: jparse(row.items_json, []) };
    const r = await teaseInquiry(env, inq, { nowMs, cap });
    out.requests++; out.sent += r.sent;
    if (r.capped) break;                                                                    // tomorrow
    if (!(await claim(env, { kind: "followup_run", ref: inq.ref, nowMs }))) continue;
    await settle(env, { kind: "followup_run", ref: inq.ref }, "sent");
    const d = await afterTeasers(env, inq, r, { nowMs });
    if (d.buyer) out.buyers++;
  }
  return out;
}

/* ---------- the follow-up (owner 2026-11-29 «وتابعت»): ONE reminder teaser 48 h after the first, while the request is still open with no
   registered answer, to the same addresses (not a member by then, not stopped), inside the same daily cap ---------- */
export async function teaserReminders(env, nowMs = Date.now(), cap = capOf(env)) {
  const out = { requests: 0, sent: 0 };
  const day = cairoDay(nowMs);
  let left = cap - (await sentOn(env, "teaser", day)) - (await sentOn(env, "teaser2", day));
  if (left <= 0) return out;
  const from = new Date(nowMs - TEASER_LIM.reminderMaxDays * 86400000).toISOString(), to = new Date(nowMs - TEASER_LIM.reminderHours * 3600000).toISOString();
  let reqs = [];
  try {
    reqs = (await env.DB.prepare(`SELECT i.* FROM inquiries i WHERE i.status IN ('in_progress', 'no_match') AND i.replies_count = 0 AND i.created_at > ?
        AND EXISTS (SELECT 1 FROM mail_sends s WHERE s.kind = 'teaser' AND s.ref = i.ref AND s.status = 'sent' AND s.at < ?)
        AND NOT EXISTS (SELECT 1 FROM mail_sends s WHERE s.kind = 'teaser2_run' AND s.ref = i.ref) ORDER BY i.created_at LIMIT ?`).bind(from, to, TEASER_LIM.inquiriesPerTick).all()).results || [];
  } catch (e) { return out; }
  for (const row of reqs) {
    const inq = { ...row, payload: jparse(row.payload_json, {}), items: jparse(row.items_json, []) };
    const facts = teaserFacts(env, inq, nowMs);
    let sends = [];
    try { sends = (await env.DB.prepare("SELECT to_addr, company, factory_ref FROM mail_sends WHERE kind = 'teaser' AND ref = ? AND status = 'sent' AND to_addr != ''").bind(inq.ref).all()).results || []; } catch (e) { sends = []; }
    for (const s of sends) {
      if (left <= 0) break;
      const em = String(s.to_addr || "");
      if (!isEmail(em) || await unsubscribed(env, em, "teaser") || await isBlocked(env, { email: em })) continue;
      try { if (await env.DB.prepare("SELECT 1 AS x FROM members WHERE lower(email) = ? OR (factory_ref != '' AND factory_ref = ?)").bind(em.toLowerCase(), s.factory_ref || "-").first("x")) continue; } catch (e) { /* fail soft */ }
      if (!(await claim(env, { kind: "teaser2", ref: inq.ref, email: em, company: s.company, factory_ref: s.factory_ref, nowMs }))) continue;
      const m = teaserMail(env, inq, facts, { company: s.company });
      const res = await mail(env, { id: `teaser-${inq.ref}-r-${(await sha256(emailKey(em))).slice(0, 12)}`, to: em, lang: "ar", list: "teaser", replyTo: noReply(env), company: s.company,
        ...m, subject: `تذكير: الطلب لسه مفتوح — ${line(facts.title, 60)} / Reminder: the request is still open`,
        ar: "تذكير: الطلب ده لسه مستني مصانع تردّ عليه.\n\n" + m.ar, en: "Reminder: this request is still waiting for factories to answer.\n\n" + m.en });
      await settle(env, { kind: "teaser2", ref: inq.ref, email: em }, statusOf(res));
      if (res.sent) { out.sent++; left--; }
    }
    out.requests++;
    if (await claim(env, { kind: "teaser2_run", ref: inq.ref, nowMs })) await settle(env, { kind: "teaser2_run", ref: inq.ref }, "sent");
  }
  return out;
}

/* cron (every 15 minutes, daily-mail.js mailCron): the open requests of the last 3 days that have no teaser run yet */
export async function teasersCron(env, nowMs = Date.now()) {
  const out = { requests: 0, sent: 0, skipped: 0 };
  if (!env || !env.DB) return out;
  if (!(await storeOn(env))) return { ...out, off: "no_0015" };
  if (!(await featureOn(env, "request_teasers"))) return { ...out, off: "feature_off" };
  if (!(await featureOn(env, "registrations"))) return { ...out, off: "registrations_off" };
  const cap = capOf(env), day = cairoDay(nowMs);
  if (!cap) return { ...out, off: "cap_zero" };
  if (await sentOn(env, "teaser", day) >= cap) return { ...out, capped: true };
  const { results } = await env.DB.prepare(`SELECT * FROM inquiries i WHERE i.created_at > ? AND i.created_at < ? AND i.status NOT IN ('closed', 'blocked', 'recorded')
      AND (i.kind IN ('rfq', 'basket') OR (i.kind = 'contact' AND i.target_type IN ('factory', 'company')))
      AND NOT EXISTS (SELECT 1 FROM mail_sends s WHERE s.kind = 'teaser_run' AND s.ref = i.ref) ORDER BY i.created_at LIMIT ?`)
    .bind(new Date(nowMs - TEASER_LIM.maxAgeDays * 86400000).toISOString(), new Date(nowMs - TEASER_LIM.waitMin * 60000).toISOString(), TEASER_LIM.inquiriesPerTick).all();
  for (const row of results || []) {
    const inq = { ...row, payload: jparse(row.payload_json, {}), items: jparse(row.items_json, []) };
    const r = await teaseInquiry(env, inq, { nowMs, cap });
    out.requests++; out.sent += r.sent; out.skipped += r.skipped;
    if (r.capped) { out.capped = true; break; }                                             // the rest of this request waits for tomorrow
    if (await claim(env, { kind: "teaser_run", ref: inq.ref, nowMs })) await settle(env, { kind: "teaser_run", ref: inq.ref }, "sent");
    try { await afterTeasers(env, inq, r, { nowMs }); } catch (e) { console.error("teasers: after", e && e.message); }
  }
  try { out.catchup = await followUpCatchup(env, nowMs, cap); } catch (e) { console.error("teasers: catch-up", e && e.message); }
  try { out.reminders = await teaserReminders(env, nowMs, cap); } catch (e) { console.error("teasers: reminders", e && e.message); }
  return out;
}

/* ---------- Control Center: the official addresses of directory profiles (0015 directory_contacts; admin-only) ----------
   GET    /api/admin/cc/outreach/contacts[?q=&ref=&limit=&offset=]   legacy.contacts   the rows (+ the profile's public name)
   POST   /api/admin/cc/outreach/contacts {items:[{factory_ref, email, source_url, company?}] ≤ 200}   directory.write   upsert, audited
          each row: a directory profile that exists, an OFFICIAL address (officialEmail with the source page's site), an https source page
          of the company's own site → {added, updated, refused:[{i, factory_ref, why}]}
   DELETE /api/admin/cc/outreach/contacts/:id                         directory.write   status «off» (never used again), audited */
const CONTACTS_MAX = 200;
export async function listContacts(env, url) {
  if (!(await hasTable(env, "directory_contacts"))) fail(503, "store_off", "apply migrations/0015_mail_reports.sql");
  const { limit, offset, page } = paging(url), where = [], args = [];
  const q = line(url.searchParams.get("q"), 100), ref = line(url.searchParams.get("ref"), 60);
  if (q) { where.push("(company LIKE ? OR email LIKE ? OR factory_ref = ?)"); args.push("%" + q.replace(/[%_]/g, "") + "%", "%" + q.replace(/[%_]/g, "") + "%", q); }
  if (ref) { where.push("factory_ref = ?"); args.push(ref); }
  const w = where.length ? "WHERE " + where.join(" AND ") : "";
  const total = ((await ccFirst(env, `SELECT COUNT(*) AS n FROM directory_contacts ${w}`, ...args)) || {}).n || 0;
  const items = await ccAll(env, `SELECT * FROM directory_contacts ${w} ORDER BY updated_at DESC LIMIT ? OFFSET ?`, ...args, limit, offset);
  const names = await factoryNames(env, items.map(r => r.factory_ref));
  return { items: items.map(r => ({ ...r, factory_name: names.get(r.factory_ref) || "" })), total, page, limit };
}
export async function addContacts(req, env, ctx, adm) {
  if (!(await hasTable(env, "directory_contacts"))) fail(503, "store_off", "apply migrations/0015_mail_reports.sql");
  const b = await ccBody(req), list = Array.isArray(b.items) ? b.items : [];
  if (!list.length || list.length > CONTACTS_MAX) fail(422, "invalid", `items: 1 … ${CONTACTS_MAX}`);
  const refused = [], stmts = [], t = new Date().toISOString(), refs = [];
  let added = 0, updated = 0;
  for (let i = 0; i < list.length; i++) {
    const x = list[i] || {}, ref = line(x.factory_ref, 60), src = line(x.source_url, 500), row = dirRow(ref);
    if (!row) { refused.push({ i, factory_ref: ref, why: "no_such_profile" }); continue; }
    if (!/^https:\/\/[^\s"<>]+$/i.test(src)) { refused.push({ i, factory_ref: ref, why: "source_url_https" }); continue; }
    const e = officialEmail(x.email, src);
    if (!e) { refused.push({ i, factory_ref: ref, why: "not_official" }); continue; } // a role mailbox on the company's own site only
    const ex = await ccFirst(env, "SELECT id FROM directory_contacts WHERE factory_ref = ? AND email_key = ?", ref, emailKey(e));
    if (ex) updated++; else added++;
    refs.push(ref);
    stmts.push(env.DB.prepare("INSERT INTO directory_contacts (factory_ref, company, email, email_key, source_url, status, added_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?) ON CONFLICT(factory_ref, email_key) DO UPDATE SET company = excluded.company, source_url = excluded.source_url, status = 'active', updated_at = excluded.updated_at")
      .bind(ref, line(x.company || row[0], 160), e, emailKey(e), src, line((adm.member && adm.member.email) || adm.role || "", 254), t, t));
  }
  if (stmts.length) await batch(env, [...stmts, adm.auditStmt("outreach.contacts_add", "directory_contacts", "", null, { refs: refs.slice(0, 50), added, updated }, `${added + updated} official address(es) for teasers`)]);
  return { ok: true, added, updated, refused };
}
export async function offContact(req, env, ctx, adm, id) {
  if (!(await hasTable(env, "directory_contacts"))) fail(503, "store_off", "apply migrations/0015_mail_reports.sql");
  const r = await ccFirst(env, "SELECT * FROM directory_contacts WHERE id = ?", parseInt(id, 10) || 0); if (!r) fail(404, "not_found", "not found");
  await batch(env, [env.DB.prepare("UPDATE directory_contacts SET status = 'off', updated_at = ? WHERE id = ?").bind(new Date().toISOString(), r.id),
    adm.auditStmt("outreach.contacts_off", "directory_contacts", r.id, { status: r.status }, { status: "off" }, `${r.factory_ref}: off`)]);
  return { ok: true };
}
