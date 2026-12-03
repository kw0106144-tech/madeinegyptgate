/* mail-guard.js — what the Worker does with an e-mail that carries a dangerous attachment or the signs of phishing (owner 2026-12-03:
   «… او يتبعت ليهم ايميل بنفس الموضوع»). The rules themselves are the shared src/file-guard.js (attachmentRisk: the name, the declared
   type AND the bytes postal-mime gives) and src/link-guard.js (emailRisk: a link whose text shows another domain, a sender domain that
   imitates the platform, the platform's name from an outside address, an invoice with an outside link, urgency + payment words, risky
   links, spam). Used by the three mailboxes of the Worker:
     - inbox@REPLY_DOMAIN (inbox-auto.js): no automatic answer;
     - deal-<id>@… (advisor.js handleEmail): never forwarded raw (an attachment never travels), the member's copy says it is suspicious
       and carries no clickable link;
     - inq-<ref>-<key>@… (inquiries.js handleInquiryEmail): not relayed (rejected with a reason).
   Each time the team's mailbox (TEAM_EMAIL) gets «⚠️ رسالة مشبوهة» with the REASON only — the place, the time and the sender's domain;
   never the attachment, the text or a link. One alert per sender domain, place and reason a Cairo day; SUSP_LIM.perDay a day for the
   platform; behind the owner's switch info_alerts (like the other instant alerts). Nothing personal is logged. */
import { mail, line, cairoDay, cairoHM, rateOk, sha256 } from "./common.js";
import { featureOn } from "./flags.js";
import { ownerBox } from "./mail-sends.js";
import { attachmentRisk } from "./file-guard.js";
import { emailRisk, OWN_DOMAINS } from "./link-guard.js";

export const SUSP_LIM = Object.freeze({ perDay: 30 });
export const SUSP_WHY = Object.freeze({
  suspicious_attachment: ["مرفق خطر (برنامج أو سكربت أو صفحة ويب أو ملف بماكرو أو اسم مزدوج الامتداد)", "a dangerous attachment (a program, script, web page, macro file or double extension)"],
  dangerous_attachment: ["مرفق خطر (برنامج أو سكربت أو صفحة ويب أو ملف بماكرو أو اسم مزدوج الامتداد)", "a dangerous attachment (a program, script, web page, macro file or double extension)"],
  encrypted_archive: ["ملف مضغوط مشفّر بكلمة سر (لا يمكن فحصه)", "a password-protected archive (it cannot be checked)"],
  pdf_active: ["ملف PDF فيه سكربت أو إجراء تلقائي أو ملف مضمَّن", "a PDF with a script, an automatic action or an embedded file"],
  archive: ["ملف مضغوط من غير عضو مسجّل", "an archive from someone who is not a registered member"],
  href_mismatch: ["رابط نصه يعرض موقع وبيودّي على موقع تاني", "a link whose text shows one site and leads to another"],
  lookalike_sender: ["عنوان المرسل بيقلّد اسم المنصة", "the sender's domain imitates the platform's"],
  name_spoof: ["اسم المنصة ظاهر كاسم المرسل من عنوان خارجي", "the platform's name shown as the sender from an outside address"],
  invoice_link: ["«فاتورة» مع رابط خارجي", "an «invoice» with an outside link"],
  urgent_payment: ["كلام استعجال مع طلب دفع أو تحويل", "urgency together with a payment or transfer request"],
  risky_link: ["رابط خطر (اختصار روابط أو عنوان IP أو اسم مقلّد أو تحميل برنامج)", "a risky link (a link shortener, an IP address, a lookalike name or a program download)"],
  spam: ["روابط مع كلام احتيال أو رسائل مزعجة", "links together with phishing or spam wording"],
  phishing: ["كلام احتيال (كلمة السر، تعليق الحساب، تأكيد الدفع …)", "phishing wording (password, suspended account, payment confirmation …)"],
});
const PLACE = { inbox: ["بريد المنصة info@", "the platform's mailbox"], deal: ["عنوان صفقة عند باسم", "a deal address of Bassem"], inquiry: ["محادثة طلب بين مشتري ومصنع", "a request thread between a buyer and a factory"] };
const domainOf = a => { const s = String(a || "").toLowerCase(), i = s.lastIndexOf("@"); return i > 0 ? s.slice(i + 1).replace(/[^a-z0-9.-].*$/, "") : ""; };

/* parsed = postal-mime's message → {suspicious, reasons} (archives are a reason only when `archives` is false) */
export function mailRisk(parsed, { from = "", fromName = "", text = "", archives = false, own = [] } = {}) {
  const p = parsed || {}, reasons = [];
  const att = attachmentRisk(p.attachments);
  if (att && (att !== "archive" || !archives)) reasons.push(att);
  const e = emailRisk({ from: from || (p.from && p.from.address) || "", fromName: fromName || (p.from && p.from.name) || "", subject: p.subject || "", text: text || p.text || "", html: p.html || "" }, { own });
  return { suspicious: reasons.length + e.reasons.length > 0, reasons: [...new Set([...reasons, ...e.reasons])] };
}
export const ownDomains = env => [...new Set([...OWN_DOMAINS, String((env && env.REPLY_DOMAIN) || "").toLowerCase()].filter(Boolean))];

/* «⚠️ رسالة مشبوهة» to the team — the reason only. Never throws. */
export async function suspiciousAlert(env, { where = "inbox", reasons = [], from = "", nowMs = Date.now() } = {}) {
  try {
    const to = ownerBox(env); if (!to || !env || !env.DB) return { sent: false, skipped: "no_mailbox" };
    if (!(await featureOn(env, "info_alerts"))) return { sent: false, skipped: "feature_off" };
    const list = (Array.isArray(reasons) ? reasons : [reasons]).filter(r => SUSP_WHY[r]).slice(0, 6);
    if (!list.length) return { sent: false, skipped: "no_reason" };
    const dom = line(domainOf(from), 120) || "-", day = cairoDay(nowMs), place = PLACE[where] || PLACE.inbox;
    const h = (await sha256(["susp", where, dom, list.join(",")].join("|"))).slice(0, 12);
    if (!(await rateOk(env, `susp|${h}|${day}`, 1, 86400, nowMs))) return { sent: false, skipped: "dup", dup: true };
    if (!(await rateOk(env, "susp|all", SUSP_LIM.perDay, 86400, nowMs))) return { sent: false, skipped: "day_cap" };
    const ar = `وصلت رسالة مشبوهة على ${place[0]}، ومتعملش ليها رد آلي ولا اتنقلت لحد.\n\nالسبب:\n${list.map(r => "• " + SUSP_WHY[r][0]).join("\n")}\n\nنطاق المرسل: ${dom}\nالوقت: ${day} ${cairoHM(nowMs)} بتوقيت القاهرة\n\nالمرفق مش مبعوت مع التنبيه ده. لو الرسالة وصلت لصندوق البريد: متفتحش المرفق ولا تضغط على أي رابط فيها، واحذفها أو بلّغ عنها كرسالة مزعجة.`;
    const en = `A suspicious message reached ${place[1]}; it got no automatic answer and was not passed on. Reason: ${list.map(r => SUSP_WHY[r][1]).join("; ")}. Sender's domain: ${dom}. Time: ${new Date(nowMs).toISOString()}. The attachment is not included. If the message is in the mailbox, do not open its attachment or click its links; delete it or report it as spam.`;
    return await mail(env, { id: `susp-${h}-${day}`, to, lang: "ar", subject: `⚠️ رسالة مشبوهة — ${SUSP_WHY[list[0]][0]} / Suspicious message`, ar, en,
      why: "تنبيه داخلي لإيميل المنصة / Internal alert to the platform's own mailbox." });
  } catch (e) { return { sent: false, error: "alert_failed" }; }
}
