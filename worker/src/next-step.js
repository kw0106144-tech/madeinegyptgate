/* «الخطوة الجاية» — the one concrete action every answer of Janna's / Bassem's platform tools ends with (the owner's daily calls report,
   2026-11-28: three calls in a row ended with no request, no meeting, no registration and no follow-up — R19 no_next_step — although
   the visitor had asked for a company, a distributor and a fabric maker).
   PURE: no I/O. Used by janna_lookup (index.js: `next_step` + one closing sentence of `text`) and by the web tools' soft refusals
   (websearch.js / web-hunt.js: `next_step` only — their texts are spoken as they are).
   The actions are the platform's own (data/janna-live.js tools): a buyer's request through the RFQ form (janna_fill_rfq, free, routed
   automatically to the REGISTERED members whose activity matches — inquiries.js), registration for a seller (janna_fill_registration:
   the RFQs of his activity reach him once his subscription is active), a follow (janna_follow) and the short intro meeting
   (janna_schedule_meeting / janna_start_meeting). Nothing here promises a number of factories, a reply or an award. */
export const RFQ_URL = "https://madeinegyptgate.com/contact/#rfq-form";
export const REGISTER_URL = "https://madeinegyptgate.com/register/";
/* the section → whose question it is: a buyer (who makes / sells it?), a seller (who buys it? tenders, RFQs, customers, projects,
   awards), or news (events / news: a follow) */
const BUYER = new Set(["factories", "suppliers", "products", "market", "offers"]);
const SELLER = new Set(["tenders", "rfqs", "customers", "projects", "awards"]);
export function stepKind(section) {
  const s = String(section || "").toLowerCase();
  return BUYER.has(s) ? "rfq" : SELLER.has(s) ? "register" : s === "cities" ? "meeting" : s === "events" || s === "news" ? "follow" : "rfq";
}
/* the structured step (lean: the model reads `text`; this is for the page, the report and a model that looks for it) */
export function nextStep(section, { bassem = false } = {}) {
  const action = stepKind(section);
  const tool = bassem ? undefined : { rfq: "janna_fill_rfq", register: "janna_fill_registration", follow: "janna_follow", meeting: "janna_schedule_meeting" }[action];
  const url = action === "rfq" ? RFQ_URL : action === "register" ? REGISTER_URL : undefined;
  return { action, ...(tool ? { tool } : {}), ...(url ? { url } : {}), ...(bassem ? {} : { or: action === "meeting" ? "janna_follow" : "janna_schedule_meeting" }) };
}
/* the closing sentence of janna_lookup's text: Janna's (feminine, her tool names) or Bassem's (masculine, no Janna tool) */
const SAY = {
  janna: {
    rfq: "الخطوة الجاية (لازم تعرضيها في آخر ردك، بلغة العميل): لو بيدوّر على مورّد أو مصنع، يبعت طلبه مجاناً من نموذج طلب عرض السعر على المنصة فيوصل للمصانع المسجّلة اللي نشاطها مطابق، وتقدري تمليه معاه دلوقتي (janna_fill_rfq) بعد موافقته؛ أو اجتماع تعريفي قصير (janna_schedule_meeting). ولو هو نفسه مصنع أو مورّد: التسجيل (janna_fill_registration).",
    register: "الخطوة الجاية (لازم تعرضيها في آخر ردك، بلغة العميل): يسجّل شركته على المنصة (janna_fill_registration) علشان طلبات الأسعار اللي على نشاطه توصله تلقائي بعد تفعيل الاشتراك، أو نتابعله الكلمة دي (janna_follow)، أو اجتماع تعريفي قصير (janna_schedule_meeting).",
    follow: "الخطوة الجاية (لازم تعرضيها في آخر ردك، بلغة العميل): نتابعله الموضوع ده (janna_follow) علشان الجديد يوصله، أو اجتماع تعريفي قصير (janna_schedule_meeting).",
    meeting: "الخطوة الجاية (لازم تعرضيها في آخر ردك، بلغة العميل): اجتماع تعريفي قصير (janna_schedule_meeting) نفهم فيه احتياجه، أو نتابعله الموضوع (janna_follow).",
  },
  bassem: {
    rfq: "الخطوة الجاية (اعرضها في آخر ردك): طلب عرض سعر من خلال المنصة يوصل للمصانع المسجّلة اللي نشاطها مطابق، أو نتابعله الموضوع.",
    register: "الخطوة الجاية (اعرضها في آخر ردك): نتابعله الكلمة دي علشان الجديد يوصله، أو نجهّز معاه العرض على أقرب فرصة.",
    follow: "الخطوة الجاية (اعرضها في آخر ردك): نتابعله الموضوع ده علشان الجديد يوصله.",
    meeting: "الخطوة الجاية (اعرضها في آخر ردك): نتابعله الموضوع، أو نحدد ميعاد نكمّل فيه.",
  },
};
export const stepText = (section, { bassem = false } = {}) => SAY[bassem ? "bassem" : "janna"][stepKind(section)];
