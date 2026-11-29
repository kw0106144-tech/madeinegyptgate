/* Contact details in a free text between a supplier and a buyer (owner decision 2026-11-29: «اه امنع … عرض السعر والمنتج فقط … يرجى
   التسجيل ويتبعتله صفحة التسجيل»): a supplier's quote (price text, minimum order, lead time, validity, notes), his reply or decline
   reason, his shipping / delivery note, the buyer's message relayed to a factory, a decline reason and the rating comments carry NO
   phone number, e-mail address, link or web address, or social-media account. The buyer sees the quote and the product only; contact
   goes on through the platform until a purchase order exists (and the purchase order names the supplier's company, not a mailbox).
     contactIn(text, env)       → true when the text holds one (the API refuses it: 400 contact_in_text / invalid_reason / invalid_note …)
     scrubContacts(text, env)   → the text with each one replaced by «…» (the teaser to an unregistered factory: teasers.js)
   Built on the platform's own rules: acc-base.js findContacts (Egyptian mobiles and landlines in any spelling, a number after a phone
   word, wa.me / tel: links, e-mail addresses incl. «[at] [dot]»; the platform's published contacts are allowed), common.js links
   (http, www, a bare web address; the platform's own pages are allowed), plus what a quote needs: any international number, a long
   run of digits, and a social-media account (@name, or the network's own name: «راسلني واتساب»). A calendar date (2026-12-31,
   31/12/2026) is not a phone number. Pure functions: no storage, no network. */
import { stripLinks, hasEmailAddr } from "./common.js";
import { findContacts } from "./acc-base.js";

const asciiDigits = s => String(s == null ? "" : s).replace(/[٠-٩۰-۹]/g, d => String(d.charCodeAt(0) & 0xf));
const LINK_MARK = "[رابط محذوف / link removed]";
const DATE = /\b(?:19|20)\d\d[-/.](?:0?[1-9]|1[0-2])[-/.](?:0?[1-9]|[12]\d|3[01])\b|\b(?:0?[1-9]|[12]\d|3[01])[-/.](?:0?[1-9]|1[0-2])[-/.](?:19|20)\d\d\b/g;
/* an international number (+966 50 123 4567, 00971…) or 9 digits and more written together or with spaces / dashes / brackets */
const PHONE = /(?:\+|00)\d(?:[\s\-().]*\d){7,}|(?<![\d.,])\d(?:[\s\-()]*\d){8,}(?![\d.,]*\d)/g;
const HANDLE = /(?:^|[\s(:：،,؛\/])@[a-z0-9_.]{3,30}\b/gi;
const SOCIAL = /whats\s?app|واتس\s?[اآأ]ب|وتس\s?[اآأ]ب|واتس\b|telegram|تي?لي?[جغق]رام|instagram|\binsta\b|[اإ]نستا?\s?[جغق]رام|\b[اإ]نستا\b|snap\s?chat|سناب\s?شات|facebook|فيس\s?بوك|tik\s?tok|تيك\s?توك|linked\s?in|لينكد\s?[إا]ن|twitter|تويتر|skype|سكايب|we\s?chat|viber|فايبر|messenger|ماسنجر/gi;
const rx = r => new RegExp(r.source, r.flags);

export function contactIn(v, env) {
  const t = asciiDigits(Array.isArray(v) ? v.join(" \n ") : v);
  if (!t.trim()) return false;
  if (findContacts(t, env).length || hasEmailAddr(t) || stripLinks(t, env) !== t || rx(HANDLE).test(t) || rx(SOCIAL).test(t)) return true;
  return rx(PHONE).test(t.replace(rx(DATE), " "));
}
/* a quote's PRICE field: a plain number («1250000», «45,000.50») is a price, never a contact — unless it is written like an Egyptian phone */
export const priceContact = (v, env) => (/^[\d\s.,٫٬]*$/.test(asciiDigits(v)) ? findContacts(asciiDigits(v), env).length > 0 : contactIn(v, env));
export const MASK = "…";
export function scrubContacts(v, env) {
  let t = asciiDigits(v);
  for (const c of findContacts(t, env)) t = t.split(c.value).join(MASK);
  t = t.replace(/[^\s@<>()"،,;:]+\s?@\s?[^\s@<>()"،,;:]+\.[a-z]{2,}/gi, MASK);
  t = stripLinks(t, env).split(LINK_MARK).join(MASK).replace(rx(HANDLE), " " + MASK).replace(rx(SOCIAL), MASK);
  const dates = [];
  t = t.replace(rx(DATE), d => "\u0001" + (dates.push(d) - 1) + "\u0001").replace(rx(PHONE), MASK).replace(/\u0001(\d+)\u0001/g, (_, i) => dates[+i]);
  return t.replace(/(?:…[\s،,.]*){2,}/g, MASK + " ").replace(/[ \t]{2,}/g, " ").trim();
}
/* the refusal, Arabic / English (the API's bilingual error text) */
export const CONTACT_ERR = "ماتكتبش أرقام تليفونات أو إيميلات أو روابط أو حسابات سوشيال ميديا: اكتب السعر ومدة التوريد وتفاصيل المنتج بس، والتواصل بيكمل عن طريق المنصة / no phone numbers, e-mail addresses, links or social media accounts: write the price, the lead time and the product details only; contact goes on through the platform";
/* the buyer's next step beside a quote (owner 2026-11-29): one line + the registration page */
export const REGISTER_LINE = Object.freeze({
  ar: "للتعامل المباشر مع المورّدين والحصول على عروض أكتر ومتابعة المناقصات، يرجى التسجيل في المنصة",
  en: "For direct dealing with suppliers, more quotes and following tenders, please register on the platform" });
