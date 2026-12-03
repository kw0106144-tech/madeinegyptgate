// The automatic answer to the platform's mailbox (inbox-auto.js): Hostinger forwards a copy of info@ to inbox@reply.madeinegyptgate.com,
// Email Routing hands it to email(), the Worker answers ONCE (Resend mocked: no real e-mail leaves). Run: cd worker && npm test
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { D1, fakeEmail } from "./helpers.mjs";
import { handleInboxEmail, isInboxAddress, classify, inboxReply, bulkReason, inboxAuth, attachmentReason, phishingHit, findProfile } from "../src/inbox-auto.js";
import { templateKeyOf } from "../src/email-center.js";
import { storeJson, forgetFeatures, FEATURES } from "../src/flags.js";
import ITEMS from "../src/items.json";

const INBOX = "inbox@reply.madeinegyptgate.com";
let sent, realFetch;
beforeEach(() => {
  realFetch = globalThis.fetch; sent = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://api.resend.com/")) { const b = JSON.parse(init.body); sent.push({ to: b.to[0], subject: b.subject, text: b.text, headers: b.headers || {}, reply_to: b.reply_to, from: b.from }); return new Response(JSON.stringify({ id: "re_" + sent.length }), { status: 200 }); }
    throw new Error("unexpected fetch " + u);
  };
});
afterEach(() => { globalThis.fetch = realFetch; });
const env0 = extra => ({ DB: new D1(), ADVISOR_SECRET: "s3cret-test", RESEND_API_KEY: "re_test", MAIL_FROM: "noreply@madeinegyptgate.com", TEAM_EMAIL: "info@madeinegyptgate.com", ADMIN_EMAILS: "boss@mig.test", ...(extra || {}) });
const b64 = s => Buffer.from(s, "utf8").toString("base64");
const subj = s => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
/* a forwarded copy as Hostinger re-sends it: the writer's From kept, the envelope is the forwarder's */
function raw({ from, subject = "", body = "", headers = [], attach = null, replyTo = "" }) {
  const head = [`From: ${from}`, "To: info@madeinegyptgate.com", `Subject: ${subj(subject)}`, "Message-ID: <orig-123@sender.example>", "MIME-Version: 1.0", ...(replyTo ? [`Reply-To: ${replyTo}`] : []), ...headers];
  if (!attach) return [...head, "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", b64(body), ""].join("\r\n");
  return [...head, 'Content-Type: multipart/mixed; boundary="BND"', "", "--BND", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", b64(body),
    "--BND", `Content-Type: application/pdf; name="${attach}"`, `Content-Disposition: attachment; filename="${attach}"`, "Content-Transfer-Encoding: base64", "", b64("%PDF-1.4 x"), "--BND--", ""].join("\r\n");
}
const msg = o => fakeEmail({ from: "srs0=ab=cd=sender.example=x@hostinger.example", to: INBOX, raw: raw(o) });
const RADY = { from: "Rady Plast <radyplast2010@gmail.com>", subject: "تحديث عنوان شركة الراضي بلاست",
  body: "السلام عليكم،\nنرجو تحديث العنوان القديم لشركتنا على المنصة، العنوان الجديد: المنطقة الصناعية بقليوب.\nلو فيه خطوة تانية مطلوبة منا للتحديث رجاء تبلغونا.\n\nRady Plast\nالراضي بلاست" };
const DAY = 86400000;

describe("inbox@ automatic answer", () => {
  test("the address, the switch and the template are registered", () => {
    assert.equal(isInboxAddress("Inbox@reply.madeinegyptgate.com", {}), true);
    assert.equal(isInboxAddress("inbox@madeinegyptgate.com", {}), false);
    assert.equal(isInboxAddress("inbox@other.example", { REPLY_DOMAIN: "other.example" }), true);
    assert.equal(templateKeyOf({ id: "inbox-2026-11-28-abc" }), "inbox_auto_reply");
    const f = FEATURES.find(x => x.key === "inbox_auto_reply");
    assert.ok(f && f.default === true && f.scope === "server" && f.desc_ar && f.desc_en && f.label_ar && f.label_en);
  });

  test("Rady-Plast-like update mail → ONE bilingual answer with the register link and the company's profile; Reply-To the team; threaded", async () => {
    const env = env0(), m = msg(RADY);
    await worker.email(m, env, { waitUntil() {} });
    assert.equal(m.rejected, null, "never rejected");
    assert.equal(sent.length, 1);
    const s = sent[0];
    assert.equal(s.to, "radyplast2010@gmail.com");
    assert.equal(s.reply_to, "info@madeinegyptgate.com");
    assert.match(s.subject, /^رد: تحديث عنوان شركة الراضي بلاست$/);
    assert.match(s.text, /عشان تحدّثوا بيانات شركتكم بنفسكم/);
    assert.match(s.text, /وتتابعوا طلبات عروض الأسعار والمناقصات/);
    assert.ok(s.text.includes("https://madeinegyptgate.com/register/"));
    const url = "https://madeinegyptgate.com/" + encodeURI(ITEMS.f["110"][3].slice(1));
    assert.ok(s.text.includes("صفحة شركتكم الحالية على المنصة: " + url), s.text);
    assert.ok(s.text.includes("Your company's current page on the platform: " + url));
    assert.match(s.text, /فريق المنصة استلم رسالتكم وهيراجع التعديل/);
    assert.match(s.text, /The platform team has received your message and will review the change/);
    assert.ok(!/لإيقاف هذا النوع|Unsubscribe/.test(s.text), "no list footer");
    assert.equal(s.headers["Auto-Submitted"], "auto-replied");
    assert.equal(s.headers["In-Reply-To"], "<orig-123@sender.example>");
    const row = await env.DB.prepare("SELECT kind, status, factory_ref, to_addr FROM mail_sends WHERE kind = 'inbox_reply'").first();
    assert.deepEqual(row, { kind: "inbox_reply", status: "sent", factory_ref: "110", to_addr: "radyplast2010@gmail.com" });
  });

  test("a second mail from the same sender within 7 days → no answer; after 7 days → one again", async () => {
    const env = env0(), t0 = Date.parse("2026-11-28T09:00:00Z");
    assert.equal((await handleInboxEmail(msg(RADY), env, {}, { nowMs: t0 })).replied, true);
    const r2 = await handleInboxEmail(msg({ ...RADY, subject: "Re: تحديث" }), env, {}, { nowMs: t0 + 3 * DAY });
    assert.deepEqual([r2.replied, r2.reason], [false, "recent_reply"]);
    const r3 = await handleInboxEmail(msg({ ...RADY, from: "Rady <Rady.Plast2010+x@gmail.com>" }), env, {}, { nowMs: t0 + 6 * DAY }); // the same mailbox, written differently
    assert.deepEqual([r3.replied, r3.reason], [false, "recent_reply"]);
    const r4 = await handleInboxEmail(msg(RADY), env, {}, { nowMs: t0 + 8 * DAY });
    assert.equal(r4.replied, true);
    assert.equal(sent.length, 2);
  });

  test("phishing «Payment Successful» with \"payment-receipt .pdf\" → no answer (the attachment, and the words alone)", async () => {
    const env = env0();
    const p = { from: "Accounts <billing@payments-portal.example>", subject: "Payment Successful", body: "Dear customer,\nYour payment was successful. Please find the payment receipt attached.", attach: "payment-receipt .pdf" };
    const r = await handleInboxEmail(msg(p), env, {});
    assert.deepEqual([r.replied, r.reason], [false, "suspicious_attachment"]);
    const r2 = await handleInboxEmail(msg({ ...p, attach: null }), env, {});
    assert.deepEqual([r2.replied, r2.reason], [false, "phishing"]);
    const r3 = await handleInboxEmail(msg({ from: "IT <it@helpdesk.example>", subject: "Your mailbox will be suspended", body: "Verify your account today by clicking here to confirm your password." }), env, {});
    assert.deepEqual([r3.replied, r3.reason], [false, "phishing"]);
    for (const n of ["invoice.pdf.exe", "scan.html", "order.zip", "doc‮fdp.exe", "x..pdf"]) assert.equal(attachmentReason([{ filename: n }]), "suspicious_attachment", n);
    assert.equal(attachmentReason([{ filename: "catalog.zip" }], { member: true }), "");
    assert.equal(attachmentReason([{ filename: "catalog 2026.pdf" }, { filename: "photo.jpg" }]), "");
    assert.equal(phishingHit("عايزين نحدث عنوان الشركة"), false);
    assert.equal(phishingHit("برجاء تأكيد حسابك وكلمة المرور"), true);
    /* owner 2026-12-03: no answer to the sender — only «⚠️ رسالة مشبوهة» to the team (the reason only), once per domain, place and reason */
    assert.equal(sent.length, 3);
    for (const s of sent) { assert.equal(s.to, "info@madeinegyptgate.com"); assert.match(s.subject, /^⚠️ رسالة مشبوهة/); assert.ok(!/receipt|clicking/i.test(s.text)); }
  });

  test("list / bulk / automatic mail and bounces → no answer", async () => {
    const env = env0();
    for (const [h, why] of [[["List-Unsubscribe: <https://news.example/u>"], "bulk"], [["List-Id: <news.example>"], "bulk"], [["Precedence: bulk"], "bulk"],
      [["Auto-Submitted: auto-replied"], "auto_submitted"], [["X-Auto-Response-Suppress: All"], "auto_submitted"], [["X-Spam-Flag: YES"], "spam_flag"]]) {
      const r = await handleInboxEmail(msg({ from: "Sales <sales@news.example>", subject: "Our offers", body: "تحديث عنوان", headers: h }), env, {});
      assert.deepEqual([r.replied, r.reason], [false, why], h[0]);
    }
    assert.equal(bulkReason([{ key: "auto-submitted", value: "no" }], "hello"), "");
    assert.equal(bulkReason([], "Undeliverable: your message"), "bounce");
    assert.equal(sent.length, 0);
  });

  test("DMARC / SPF fail of the sender's domain → no answer; the forwarder's own hop (topmost SPF) is not held against it", async () => {
    const env = env0();
    const r = await handleInboxEmail(msg({ from: "Bank <accounts@bank.example>", subject: "Update", body: "update our address", headers: ["Authentication-Results: mx.hostinger.example; spf=softfail smtp.mailfrom=bank.example; dmarc=fail (p=reject) header.from=bank.example"] }), env, {});
    assert.deepEqual([r.replied, r.reason], [false, "dmarc_fail"]);
    const H = v => [{ key: "authentication-results", value: v }];
    assert.equal(inboxAuth([{ key: "authentication-results", value: "mx.cloudflare.net; spf=fail smtp.mailfrom=acme.example" }], "info@acme.example", {}).ok, true, "topmost SPF = the forward hop");
    assert.equal(inboxAuth([{ key: "authentication-results", value: "mx.cloudflare.net; spf=pass smtp.mailfrom=hostinger.example" }, { key: "authentication-results", value: "mx.hostinger.example; spf=fail smtp.mailfrom=acme.example" }], "info@acme.example", {}).why, "spf_fail");
    assert.equal(inboxAuth(H("mx.cloudflare.net; dmarc=fail header.from=acme.example"), "info@acme.example", { INBOUND_AUTHSERV_ID: "mx.cloudflare.net" }).why, "dmarc_fail");
    assert.equal(inboxAuth(H("mx.cloudflare.net; dmarc=fail header.from=other.example"), "info@acme.example", {}).ok, true, "another domain's result");
    const ok = inboxAuth(H("mx.cloudflare.net; dkim=pass; dmarc=pass header.from=acme.example"), "info@acme.example", { INBOUND_AUTHSERV_ID: "mx.cloudflare.net" });
    assert.deepEqual([ok.ok, ok.verified], [true, true]);
    assert.equal(sent.length, 0);
  });

  test("loops and robots → no answer: our own addresses and domain, info@ itself, no-reply, mailer-daemon, postmaster", async () => {
    const env = env0();
    for (const [from, why] of [["منصة صنع في مصر <noreply@madeinegyptgate.com>", "own_address"], ["<info@madeinegyptgate.com>", "own_address"], ["<x@reply.madeinegyptgate.com>", "own_address"],
      ["<boss@mig.test>", "own_address"], ["<no-reply@acme.example>", "robot_sender"], ["<MAILER-DAEMON@mx.acme.example>", "robot_sender"], ["<postmaster@acme.example>", "robot_sender"]]) {
      const m = msg({ from, subject: "تحديث بيانات", body: "تحديث عنوان الشركة" });
      const r = await handleInboxEmail(m, env, {});
      assert.deepEqual([r.replied, r.reason], [false, why], from);
      assert.equal(m.rejected, null);
    }
    // a Reply-To on another domain is ignored (the answer goes to the writer); X-Original-From is read when From is ours (a rewriting forwarder)
    const r1 = await handleInboxEmail(msg({ from: "Acme <info@acme-plast.example>", replyTo: "collect@elsewhere.example", subject: "registration", body: "We are a manufacturer and want to receive RFQs and tenders. How to register?" }), env, {});
    assert.equal(r1.replied, true); assert.equal(sent.at(-1).to, "info@acme-plast.example");
    const r2 = await handleInboxEmail(msg({ from: "<info@madeinegyptgate.com>", headers: ["X-Original-From: Omar <omar@buyer-co.example>"], subject: "RFQ", body: "Please quote 500 plastic drums 220 L" }), env, {});
    assert.equal(r2.replied, true); assert.equal(sent.at(-1).to, "omar@buyer-co.example");
    const r3 = await handleInboxEmail(msg({ from: "<sales@delta-co.example>", replyTo: "ahmed@delta-co.example", subject: "سؤال", body: "ازاي نتواصل معاكم" }), env, {});
    assert.equal(r3.replied, true); assert.equal(sent.at(-1).to, "ahmed@delta-co.example", "a colleague on the same domain");
  });

  test("the classes: buyer → the RFQ form and Janna, no profile; supplier → register + what they get, no price; other → the three links", async () => {
    assert.equal(classify("طلب عرض سعر", "محتاجين عرض سعر لتوريد 500 برميل بلاستيك").cls, "rfq");
    assert.equal(classify("Registration", "We are a manufacturer of plastic bags and want to receive tenders").cls, "join");
    assert.equal(classify("استفسار", "عايزين نعرف أسعار الاشتراك والباقات للتسجيل").cls, "join");
    assert.equal(classify("Hello", "Good morning").cls, "other");
    const env = env0();
    await handleInboxEmail(msg({ from: "Buyer <buyer@buyer-co.example>", subject: "RFQ: plastic drums", body: "Please send us your quotation for 500 plastic drums.\n\nRady Plast" }), env, {});
    const s = sent.at(-1);
    assert.match(s.subject, /^رد: RFQ: plastic drums$/);
    assert.ok(s.text.includes("https://madeinegyptgate.com/contact/#rfq-form") && /جنة/.test(s.text) && /Janna/.test(s.text));
    assert.match(s.text, /بيتبعت تلقائياً للمصانع المسجّلة/);
    assert.ok(!/صفحة شركتكم الحالية/.test(s.text), "a buyer is not given a factory's page");
    assert.ok(/لازم تسجّلوا/.test(s.text) && s.text.includes("https://madeinegyptgate.com/register/") && s.text.includes("https://madeinegyptgate.com/?live=1"), "register + Janna for every sender");
    const j = inboxReply(env, { cls: "join", subject: "x", autoroute: true, dailyReport: false });
    assert.ok(j.ar.includes("register/") && j.en.includes("register/") && !/تقرير يومي/.test(j.ar) && !/جنيه|EGP|\d{3,}/.test(j.ar + j.en), "no price, no number");
    const o = inboxReply(env, { cls: "other", subject: "" });
    assert.ok(["register/", "contact/#rfq-form", "factories/"].every(p => o.ar.includes(p) && o.en.includes(p)));
    assert.equal(o.subject, "رد: رسالتكم إلى منصة صنع في مصر / Your message to Made in Egypt Gate");
  });

  test("a registered member → the sign-in link to the dashboard and the member's own profile", async () => {
    const env = env0(), t = new Date().toISOString();
    await env.DB.prepare("INSERT INTO members (id, company, email, plan, verified, created_at, updated_at, factory_ref) VALUES ('m1', 'الراضي بلاست', 'office@radyplast.example', 'basic', 1, ?, ?, '110')").bind(t, t).run();
    const r = await handleInboxEmail(msg({ from: "<office@radyplast.example>", subject: "update", body: "please update our phone number" }), env, {});
    assert.deepEqual([r.replied, r.member, r.profile, r.via], [true, true, "110", "member"]);
    assert.ok(sent[0].text.includes("https://madeinegyptgate.com/login/") && /حساب شركتكم متسجّل/.test(sent[0].text));
  });

  test("the profile only with confidence: a team directory contact by its domain; nothing for free mail with no name", async () => {
    const env = env0(), t = new Date().toISOString();
    await env.DB.prepare("INSERT INTO directory_contacts (factory_ref, company, email, email_key, source_url, created_at, updated_at) VALUES ('110', 'x', 'info@radyplast.example', 'info@radyplast.example', '', ?, ?)").bind(t, t).run();
    assert.equal((await findProfile(env, { sender: "ahmed@radyplast.example", body: "hi" })).ref, "110");
    assert.equal(await findProfile(env, { sender: "someone@gmail.com", body: "Best regards\nAhmed" }), null);
  });

  test("the platform's daily cap; the owner's switch; no 0015 table → nothing sent (fail soft); a message over the size limit", async () => {
    const env = env0({ INBOX_REPLY_DAILY_CAP: "1" });
    assert.equal((await handleInboxEmail(msg(RADY), env, {})).replied, true);
    assert.equal((await handleInboxEmail(msg({ ...RADY, from: "<info@other-co.example>" }), env, {})).reason, "daily_cap");
    const off = env0();
    await off.DB.prepare("INSERT INTO cc_settings (k, scope, v, updated_at) VALUES ('features', 'system', ?, ?)").bind(storeJson({ inbox_auto_reply: false }, {}), new Date().toISOString()).run();
    forgetFeatures(off);
    assert.equal((await handleInboxEmail(msg(RADY), off, {})).reason, "feature_off");
    const bare = env0(); await bare.DB.exec("DROP TABLE mail_sends");
    assert.equal((await handleInboxEmail(msg(RADY), bare, {})).reason, "store_off");
    const big = msg(RADY); big.rawSize = 11 * 1024 * 1024;
    assert.equal((await handleInboxEmail(big, env0(), {})).reason, "too_large");
    assert.equal(sent.length, 1);
  });

  test("inbox@ never reaches the deal handler (no «Unknown recipient» reject); other addresses still do", async () => {
    const env = env0();
    const m = msg({ from: "<x@acme.example>", subject: "hi", body: "hello" });
    await worker.email(m, env, { waitUntil() {} });
    assert.equal(m.rejected, null);
    const d = fakeEmail({ from: "x@acme.example", to: "nobody@reply.madeinegyptgate.com", raw: raw({ from: "<x@acme.example>", subject: "hi", body: "x" }) });
    await worker.email(d, env, { waitUntil() {} });
    assert.equal(d.rejected, "Unknown recipient");
  });
});

describe("a message relayed by Janna's mailbox: the customer is read from Reply-To (owner 2026-11-29)", () => {
  const DKIM = "Authentication-Results: mx.cloudflare.net; dkim=pass header.d=madeinegyptgate.com header.s=default; spf=pass smtp.mailfrom=hostinger.example";
  test("From janna@ + an authenticated relay → the answer goes to the Reply-To customer", async () => {
    const env = env0();
    const r = await handleInboxEmail(msg({ from: "Janna <janna@madeinegyptgate.com>", replyTo: "Customer Co <buyer@customer-co.example>", subject: "Registration", body: "We are a manufacturer and want to receive tenders.", headers: [DKIM] }), env, {});
    assert.equal(r.replied, true, JSON.stringify(r));
    assert.equal(sent.length, 1); assert.equal(sent[0].to, "buyer@customer-co.example");
    assert.ok(sent[0].text.includes("https://madeinegyptgate.com/register/"));
  });
  test("the relay's own provider header (Feedback-ID, stamped by Resend / SES on every message) does not stop the answer; on a direct message it still does", async () => {
    const env = env0();
    const r = await handleInboxEmail(msg({ from: "Janna <janna@madeinegyptgate.com>", replyTo: "second@customer-two.example", subject: "تحديث بيانات", body: "نرجو تحديث عنوان شركتنا.", headers: [DKIM, "Feedback-ID: 1.eu-west-1.abc:AmazonSES"] }), env, {});
    assert.equal(r.replied, true, JSON.stringify(r)); assert.equal(sent.at(-1).to, "second@customer-two.example");
    const d = await handleInboxEmail(msg({ from: "Shop Team <team@shop.example>", subject: "Offer", body: "hello", headers: ["Feedback-ID: 1.eu-west-1.abc:AmazonSES"] }), env, {});
    assert.equal(d.reason, "bulk");
  });
  test("no Reply-To, an own-domain Reply-To, or an unauthenticated «janna@» From → no answer", async () => {
    const env = env0();
    assert.equal((await handleInboxEmail(msg({ from: "janna@madeinegyptgate.com", subject: "x", body: "hello", headers: [DKIM] }), env, {})).reason, "relay_no_reply_to");
    assert.equal((await handleInboxEmail(msg({ from: "janna@madeinegyptgate.com", replyTo: "info@madeinegyptgate.com", subject: "x", body: "hello", headers: [DKIM] }), env, {})).reason, "relay_no_reply_to");
    assert.equal((await handleInboxEmail(msg({ from: "janna@madeinegyptgate.com", replyTo: "victim@third.example", subject: "x", body: "hello" }), env, {})).reason, "relay_unverified");
    assert.equal((await handleInboxEmail(msg({ from: "janna@madeinegyptgate.com", replyTo: "victim@third.example", subject: "x", body: "hello", headers: ["Authentication-Results: mx.cloudflare.net; dkim=pass header.d=evil.example; dmarc=fail header.from=madeinegyptgate.com"] }), env, {})).reason, "relay_unverified");
    assert.equal(sent.length, 0);
  });
});
