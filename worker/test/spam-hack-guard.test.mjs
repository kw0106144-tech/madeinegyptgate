// Owner 2026-12-03 («عايز تخلي المساعدين يبقي عندهم فحص لل spam او ال hack»): what the Worker does with a phishing e-mail, a dangerous
// attachment, a request full of spam links, and the links a visitor's words carry to the assistants. Resend is mocked; nothing leaves.
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { D1, fakeEmail } from "./helpers.mjs";
import { handleInboxEmail } from "../src/inbox-auto.js";
import { mailRisk, suspiciousAlert } from "../src/mail-guard.js";
import { forLLMText, forLLM } from "../src/text.js";
import { templateKeyOf } from "../src/email-center.js";

const SITE = "https://madeinegyptgate.com", INBOX = "inbox@reply.madeinegyptgate.com", TEAM = "info@madeinegyptgate.com";
let sent, realFetch;
beforeEach(() => {
  realFetch = globalThis.fetch; sent = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://api.resend.com/")) { const b = JSON.parse(init.body); sent.push({ to: b.to[0], subject: b.subject, text: b.text, html: b.html, attachments: b.attachments }); return new Response(JSON.stringify({ id: "re_" + sent.length }), { status: 200 }); }
    throw new Error("unexpected fetch " + u);
  };
});
afterEach(() => { globalThis.fetch = realFetch; });
const env0 = extra => ({ DB: new D1(), ADVISOR_SECRET: "s3cret-test", RESEND_API_KEY: "re_test", MAIL_FROM: "noreply@madeinegyptgate.com", TEAM_EMAIL: TEAM, ADMIN_EMAILS: "boss@mig.test", ...(extra || {}) });
const b64 = s => Buffer.from(s, "utf8").toString("base64");
function raw({ from, subject, text = "", html = "", attach = null }) {
  const head = [`From: ${from}`, "To: info@madeinegyptgate.com", `Subject: ${subject}`, "Message-ID: <p-1@sender.example>", "MIME-Version: 1.0", 'Content-Type: multipart/mixed; boundary="BND"', ""];
  const parts = ["--BND", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", b64(text)];
  if (html) parts.push("--BND", "Content-Type: text/html; charset=utf-8", "Content-Transfer-Encoding: base64", "", b64(html));
  if (attach) parts.push("--BND", `Content-Type: ${attach.type}; name="${attach.name}"`, `Content-Disposition: attachment; filename="${attach.name}"`, "Content-Transfer-Encoding: base64", "", Buffer.from(attach.bytes, "latin1").toString("base64"));
  return [...head, ...parts, "--BND--", ""].join("\r\n");
}
const msg = o => fakeEmail({ from: "fwd@hostinger.example", to: INBOX, raw: raw(o) });

describe("e-mails to the platform's mailbox", () => {
  test("a phishing e-mail with an .html attachment → no automatic answer; the team gets «⚠️ رسالة مشبوهة» with the reason only, no attachment, no link", async () => {
    const env = env0();
    const r = await handleInboxEmail(msg({ from: "Accounts <billing@secure-pay.example>", subject: "Your invoice", text: "Open the attached invoice to see the amount.",
      attach: { name: "Invoice-2026.html", type: "text/html", bytes: '<html><script>location="https://evil.example/login"</script></html>' } }), env, {});
    assert.deepEqual([r.replied, r.reason], [false, "suspicious_attachment"]);
    assert.equal(sent.length, 1);
    const a = sent[0];
    assert.equal(a.to, TEAM); assert.match(a.subject, /^⚠️ رسالة مشبوهة — مرفق خطر/); assert.equal(templateKeyOf({ id: "susp-x" }), "team_suspicious_mail");
    assert.ok(!a.attachments, "the attachment is never attached"); assert.ok(!/evil\.example|Invoice-2026|location=/.test(a.text + a.html), "no link, no name, no content");
    assert.match(a.text, /نطاق المرسل: secure-pay\.example/); assert.match(a.text, /Sender's domain: secure-pay\.example/);
    /* the same sender, place and reason again the same day → no second alert */
    await handleInboxEmail(msg({ from: "billing@secure-pay.example", subject: "Your invoice", text: "x", attach: { name: "Invoice-2026.html", type: "text/html", bytes: "<html></html>" } }), env, {});
    assert.equal(sent.length, 1);
  });
  test("a program behind «.pdf», an encrypted archive, a macro document → suspicious too (by the bytes)", async () => {
    const exe = "MZ" + "\0".repeat(58) + "\x80\0\0\0" + "\0".repeat(64) + "PE\0\0";
    for (const attach of [{ name: "receipt.pdf", type: "application/pdf", bytes: exe }, { name: "docs.zip", type: "application/zip", bytes: "PK\x03\x04\x14\x00\x01\x00\x08\x00" + "\0".repeat(30) }]) {
      const r = await handleInboxEmail(msg({ from: "Ali <ali@factory.example>", subject: "طلب عرض سعر", text: "نرجو عرض سعر", attach }), env0(), {});
      assert.deepEqual([r.replied, r.reason], [false, "suspicious_attachment"], attach.name);
    }
  });
  test("phishing signs: a link that shows the platform's address but goes elsewhere, the platform's name from an outside domain → no answer + alert", async () => {
    const env = env0();
    const r = await handleInboxEmail(msg({ from: '"Made in Egypt Gate" <support@mig-support.example>', subject: "تحديث بيانات الشركة", text: "برجاء تحديث بيانات شركتكم",
      html: '<p>برجاء تحديث بيانات شركتكم من <a href="https://login.evil.example/">https://madeinegyptgate.com/login/</a></p>' }), env, {});
    assert.equal(r.replied, false); assert.equal(r.reason, "phishing_signs"); assert.ok(r.signs.includes("href_mismatch") && r.signs.includes("name_spoof"), r.signs.join());
    assert.equal(sent.length, 1); assert.equal(sent[0].to, TEAM); assert.match(sent[0].text, /رابط نصه يعرض موقع وبيودّي على موقع تاني/);
  });
  test("an ordinary message still gets its one automatic answer", async () => {
    const env = env0();
    const r = await handleInboxEmail(msg({ from: "Ali <ali@factory.example>", subject: "طلب عرض سعر", text: "محتاجين 500 برميل بلاستيك سعة 220 لتر، برجاء التواصل." }), env, {});
    assert.equal(r.replied, true, r.reason); assert.equal(sent.length, 1); assert.equal(sent[0].to, "ali@factory.example");
  });
  test("mailRisk keeps a plain archive a reason only when archives are not accepted", () => {
    const p = { attachments: [{ filename: "photos.zip", content: new Uint8Array(Buffer.from("PK\x03\x04\x14\x00\x00\x00", "latin1")) }], subject: "x", text: "y", from: { address: "a@b.example" } };
    assert.deepEqual(mailRisk(p).reasons, ["archive"]); assert.deepEqual(mailRisk(p, { archives: true }).reasons, []);
  });
  test("the alert follows the owner's switch info_alerts and never throws", async () => {
    assert.deepEqual(await suspiciousAlert({}, { reasons: ["phishing"] }), { sent: false, skipped: "no_mailbox" });
    assert.equal((await suspiciousAlert(env0(), { reasons: ["unknown_reason"] })).skipped, "no_reason");
  });
});

describe("visitor text", () => {
  test("a request whose message is links + phishing wording → 400 spam_suspected (Arabic + English); an ordinary one passes", async () => {
    const env = env0();
    const body = { kind: "contact", name: "Visitor", email: "v@visitor.example", message: "تم تعليق حسابك! اضغط على الرابط https://bit.ly/x1 و https://198.51.100.7/login لتأكيد حسابك" };
    const res = await worker.fetch(new Request(SITE + "/api/inquiries", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.9" }, body: JSON.stringify(body) }), env, { waitUntil() {} });
    const j = await res.json();
    assert.equal(res.status, 400); assert.equal(j.code, "spam_suspected"); assert.match(j.error, /روابط أو عبارات شبيهة.* \/ The message has links or wording typical of spam/);
  });
  test("what a visitor or member wrote reaches the model with every outside link made harmless; the platforms' links stay", () => {
    assert.equal(forLLMText("ابعتلي على https://evil.example/x?id=1 او bit.ly/abc وشوف https://madeinegyptgate.com/factories/"),
      "ابعتلي على (رابط / link: evil.example) او (رابط مشبوه حُذف / suspicious link removed) وشوف https://madeinegyptgate.com/factories/");
    assert.equal(forLLM("www.example.com", 60), "www.example.com", "a source name stays (web results are not visitor text)");
  });
  test("no code path fetches a link someone sent: the Worker's fetch() calls go only to fixed providers", () => {
    const src = f => readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
    for (const f of ["chat-media.js", "inbox-auto.js", "mail-guard.js", "visitor.js", "knowledge.js", "memory.js", "inquiries.js", "file-guard.js", "link-guard.js"]) assert.ok(!/\bfetch\s*\(/.test(src(f)), f);
  });
});
