/* «🛠️ المطوّر / Developer» — the feature switches «المزايا» (owner request 2026-11-19: a developer panel so he can change anything and
   add / remove features without us). THE registry of the platform's real features the owner may switch on / off from the Control Center
   (owner only: acc-dev.js GET|PUT /api/admin/cc/dev/features, audited as dev.features), stored in cc_settings k = 'features' (scope
   'system'; JSON {v:1, values:{key: true|false}, changed:{key:{at, by}}} — a key without a stored choice = its default), exposed to the
   site through GET /api/settings → features (scope client | both, EFFECTIVE values: acc-plans.js publicSettings) and ENFORCED on the
   server where the feature runs (scope server | both):
     janna_live / bassem_live  janna-session.js  POST /api/janna/session (agent janna / bassem) → 503 feature_off
     bassem_live               bassem-meetings.js POST /api/admin/cc/meetings (a new meeting invite) → 503 feature_off
     registrations             inquiries.js      POST /api/inquiries kind signup → 503 feature_off (a staff entry still works). auth.js no longer
                                                 needs it: an e-mail without an account is ALWAYS 403 not_registered («مفيش حساب من غير دفع», 2026-12-04)
     rfq_autoroute             inquiries.js      no automatic routing (new requests, cron retries, re-match): the team handles them
                                                 («محتاج تدخل», like a request without a match); the console's manual resend still routes
     bassem_morning            whatsapp.js       bassemCron: the morning message is skipped («كلّمني الساعة» keeps working)
                               daily-mail.js     the partner's 10:00 report goes without Bassem's morning note
     daily_digest              digest.js         dailyJobs: digests + deadline reminders skipped (the item sync and housekeeping still run)
     member_daily_report       daily-mail.js     the 10:00 member / partner (PDF) reports skipped (locked until migration 0015); Bassem's
                               whatsapp.js       morning e-mail then goes on its own again (while ON it travels inside the partner's report)
     request_teasers           teasers.js        no teaser to unregistered directory factories (locked until migration 0015)
     owner_daily_report        daily-mail.js     the owner's daily report to TEAM_EMAIL skipped (locked until migration 0015)
     info_alerts               info-alerts.js    no instant alert to TEAM_EMAIL (a member's e-mail stop, «couldn't register»)
     inbox_auto_reply          inbox-auto.js     no automatic answer to the messages forwarded from info@ to inbox@<REPLY_DOMAIN> (the
                                                 team still reads info@); locked until migration 0015 (its per-sender limit lives there)
     whatsapp_send             whatsapp.js       waLive() false → every send is a dry run: an extra OFF on top of «مفاتيح الخدمات»
                               acc-keys.js       POST /keys/wa-test (the owner's test message) → 409 feature_off; can_send_test false
     bassem_web_search         websearch.js      POST /api/advisor/web → feature_off (200, the model hears the text)
                               web-hunt.js       POST /api/advisor/hunt → feature_off (200)
     bassem_member_web         member-web.js     the server's ONE web search for the signed-in member himself (name + company) when his
                                                 call with Bassem starts, and the «اللي ظاهر عنه على الإنترنت» line of his block (off →
                                                 no search, no line; locked without a web-search key; 30-day store = migration 0013)
     janna_web_search          websearch.js      POST /api/janna/web → feature_off (200)
                               web-hunt.js       POST /api/janna/hunt → feature_off (200)
     web_leads                 web-leads.js      the web results Janna / Bassem find are kept for the data desk (off → nothing stored;
                                                 locked until migration 0012)
     web_leads_public          web-public.js     GET /api/janna/opportunities → {off: true} (the page «فرص السوق» says it is not available;
                                                 data/flags.js hides its menu link); locked until migration 0012
     web_leads_lookup          index.js          janna_lookup says no published opportunity (the platform's own results only); locked until 0012
     chat_photos               chat-media.js     POST /api/janna/media/look, /api/janna/media/ticket, /api/advisor/media/look → 503
                                                 feature_off; janna-session.js gives Janna's call no photo ticket (OFF by default; LOCKED
                                                 while the Worker has no AI binding: featureOn ignores locks, so the endpoints check env.AI too)
     research_bassem           research.js       POST /api/advisor/research action start → 503 feature_off (status, the documents and the
                                                 e-mail of jobs already made keep working); data/janna-live.js answers Bassem's
                                                 bassem_research tool «off» at once. OFF by default; LOCKED until the Worker runs with its AI
                                                 binding AND the research Workflow binding (RESEARCH) AND migration 0014 is applied
     opp_matching              matching-opps.js  «فرص مناسبة لمصنعك»: the 15-minute cron scores new opportunities against the members whose plan
                                                 includes Bassem, the daily alert e-mail, GET|POST /api/me/opportunities (off → 503
                                                 feature_off, nothing scored or sent) and the short line in Bassem's member block. ON by
                                                 default (owner 2026-11-28); LOCKED until migration 0016 is applied
     calls_report              calls-report.js   the daily calls report e-mail (platform cron) is skipped before any Anam / D1 read;
                                                 POST /api/admin/cc/dev/calls-report/send (+ /preview) → 503 feature_off
   The platform's own apps (user agent «MIGApp/<v> (ios|android)», app-ua.js; app parity plan 2026-11-20 — the defaults keep the apps
   exactly like the website, the texts of the OFF rows wait for the owner's approval: docs/app/OWNER-APPROVAL-AR.md):
     app_buy_ios / app_buy_android  payments.js + acc-me.js  POST /api/pay/checkout, POST /api/me/invoices from THAT app → 403 app_buy_off
                               janna-session.js  a session asked from THAT app gets a fixed «no prices» line (data/flags.js hides the UI)
     account_delete            delete-requests.js GET|POST /api/me/delete-request → 503 feature_off (locked until migration 0010)
     visitor_erase_request     delete-requests.js POST /api/janna/memory/erase-request → 503 feature_off (locked until migration 0010)
     store_review_signin       review-signin.js  POST /api/auth/request + /verify: the ONE review address with the owner's code (locked
                                                 until that address + code are saved and unexpired: acc-dev.js /dev/review)
     call_consent_app / _web   janna-session.js  POST /api/janna/session without consent: true from the app / a browser → 400 consent_required
     app_janna_autovoice       (site only)       data/janna-welcome.js: Janna's voice waits for a tap in the app unless this is on
   Rows are LOCKED (effective off, cannot be switched ON from here; OFF is always allowed) while what they need is missing: whatsapp_send
   until the respond.io token test passed; bassem_web_search / janna_web_search until a web-search key + their tool secret exist (both in
   «مفاتيح الخدمات»); bassem_member_web until a web-search key exists; web_leads, web_leads_public, web_leads_lookup, account_delete, visitor_erase_request until their migration is applied. chat_photos while the Worker has no AI binding (env.AI).
   research_bassem until the AI binding, the research Workflow binding (env.RESEARCH) and migration 0014 all exist. opp_matching until
   migration 0016 (opp_matches) is applied.
   calls_report until an e-mail route («البريد») and a report recipient exist; site_guard_alerts until an e-mail route exists.
   The two privacy rules are PERMANENT POLICY (POLICIES): shown, never switches.
   Reader: loadFeatures(env) — ≤ 1 D1 read per isolate per 30 s (memo per env.DB; acc.js ccBoot warms it at the start of every request /
   cron run), featureOn(env, key) async, featureSync(env, key) from the memo (the default before the first load). No 0006 tables → the
   defaults; any other read error → the last good view, else the defaults (a D1 hiccup never switches the platform off).
   Leaf module: imports service-keys.js and email-center.js only (inquiries.js, whatsapp.js, auth.js, janna-session.js, websearch.js, web-hunt.js,
   web-leads.js, digest.js, bassem-meetings.js, calls-report.js import it). It reads the «🔗 وصّل البحث بجنة وباسم» state itself (cc_settings
   websearch.connect — nit 2: never through acc-wsconnect.js, which imports this file). */
import { loadServiceKeys, respondioToken, webSearchConfig } from "./service-keys.js";
import { consultKey } from "./consult-key.js"; // consult_tool's lock: the Anthropic key (imports crypto.js only — no cycle)
import { mailReady } from "./email-center.js"; // calls_report's lock: an e-mail route exists (imports crypto.js only — no cycle)

export const FEATURES_KEY = "features";
export const FLAGS_MEMO_MS = 30000;
export const SCOPES = Object.freeze(["server", "client", "both"]);
const T = (code, ar, en) => Object.freeze({ code, ar, en });

/* the registry — order = the order on the panel. default: what the platform does when the owner never touched the row. */
export const FEATURES = Object.freeze([
  { key: "janna_live", default: true, scope: "both",
    label_ar: "مكالمات جنة المباشرة (فيديو)", label_en: "Janna live video calls",
    desc_ar: "زرار «اتكلم مع جنة» على صفحات الموقع. لو قفلته، الزرار بيختفي والسيرفر بيرفض أي مكالمة جديدة مع جنة.",
    desc_en: "The «talk to Janna» button on the site's pages. Off: the button is hidden and the server refuses any new call with Janna.",
    enforced_by: ["POST /api/janna/session (agent janna) → 503 feature_off", "site"] },
  { key: "bassem_live", default: true, scope: "both",
    label_ar: "مكالمات باسم المباشرة (فيديو)", label_en: "Bassem live video calls",
    desc_ar: "مكالمات المستشار الذكي باسم مع الأعضاء. لو قفلته، زرار المكالمة بيختفي والسيرفر بيرفض أي مكالمة جديدة مع باسم، ولوحة التحكم مابتبعتش باسم لاجتماعات جديدة («📞 اجتماعات باسم»).",
    desc_en: "The AI advisor Bassem's calls with members. Off: the call button is hidden, the server refuses any new call with Bassem, and the Control Center sends him to no new meeting («📞 Bassem's meetings»).",
    enforced_by: ["POST /api/janna/session (agent bassem) → 503 feature_off", "POST /api/admin/cc/meetings → 503 feature_off", "site"] },
  { key: "janna_welcome", default: true, scope: "client",
    label_ar: "صندوق دعوة جنة", label_en: "Janna's invitation box",
    desc_ar: "الصندوق اللي بيظهر للزائر ومعاه زرار كبير «اتكلم مع جنة». لو قفلته، الصندوق مابيظهرش (المكالمة نفسها بتفضل شغالة من زرارها).",
    desc_en: "The box shown to visitors with the big «talk to Janna» button. Off: the box is not shown (calls still work from their own button).",
    enforced_by: ["site"] },
  { key: "standing_figures", default: true, scope: "client",
    label_ar: "جنة وباسم واقفين على الصفحات", label_en: "Standing Janna & Bassem figures",
    desc_ar: "صورة جنة واقفة على صفحات الموقع وباسم على صفحة المستشار. لو قفلته، الصور بتختفي.",
    desc_en: "Janna's standing figure on the site's pages and Bassem's on the advisor page. Off: the figures are hidden.",
    enforced_by: ["site"] },
  { key: "noise_mode_default", default: false, scope: "client",
    label_ar: "«وضع الدوشة» شغّال من أول المكالمة", label_en: "Noisy-room mode on from the start",
    desc_ar: "لو شغّلته، كل مكالمة مع جنة أو باسم بتبدأ في «وضع الدوشة» (الدوشة اللي حوالين الزائر ماتقطعش كلامهم). مقفول = الزائر بيشغّله بنفسه لما يحتاجه.",
    desc_en: "On: every call with Janna or Bassem starts in noisy-room mode (noise around the visitor does not cut them off). Off: visitors switch it on themselves.",
    enforced_by: ["site"] },
  { key: "call_languages", default: true, scope: "client",
    label_ar: "زرار لغة الكلام 🌐 في مكالمات جنة وباسم", label_en: "The 🌐 speaking-language button in Janna and Bassem calls",
    desc_ar: "الزائر يختار يتكلم بأي لغة. لو قفلته، الزرار والاقتراحات بيختفوا وجنة وباسم بيسمعوا عربي زي الأول (وجنة الإنجليزي إنجليزي)، واللي بيكتب بلغته بيترد عليه بلغته برضه.",
    desc_en: "Visitors choose to speak in any language. Off: the button and the suggestions disappear and Janna and Bassem hear Arabic as before (English Janna: English); someone who types in their own language is still answered in it.",
    enforced_by: ["site"] },
  { key: "call_holo", default: true, scope: "client",
    label_ar: "كروت البحث على فيديو مكالمات جنة وباسم", label_en: "Search cards on the Janna and Bassem call video",
    desc_ar: "وجنة أو باسم بيدوّروا (مناقصات، طلبات أسعار، مصانع، فرص برّه مصر) بيظهر على الفيديو نفسه حوالين الوش اللي بيدوّروا عليه واللي لقوه، كروت صغيرة لو دوست عليها بتفتح على الشاشة. لو قفلته، الكروت مابتظهرش والنتايج بتفضل على الشاشة زي الأول.",
    desc_en: "While Janna or Bassem searches (tenders, RFQs, factories, opportunities abroad), small cards on the video itself, around the face, show what is searched for and what was found; a tap opens it on the shared screen. Off: no cards; the results stay on the shared screen as before.",
    enforced_by: ["site"] },
  { key: "intel_pages", default: true, scope: "client",
    label_ar: "صفحات مركز المعلومات (/intel/)", label_en: "Intelligence center pages (/intel/)",
    desc_ar: "روابط صفحات مركز المعلومات (مناقصات ومشاريع وأخبار بتتحدّث تلقائي) من صفحات الموقع ومن شاشة باسم في المكالمة. لو قفلته، الموقع وباسم مابيعرضوش روابطها ولا بيفتحوها. الصفحات نفسها بيخدمها Worker تاني (migate-intel) وبتفضل شغالة زي ما هي لأي حد عنده الرابط أو جاي من البحث — مش بتتقفل من هنا.",
    desc_en: "Links to the intelligence center pages (auto-updated tenders, projects, news) from the site's pages and from Bassem's call screen. Off: the site and Bassem no longer show or open them. The pages themselves are served by another Worker (migate-intel) and stay online as they are for anyone with a link or coming from search — they are not switched off here.",
    enforced_by: ["site"] },
  { key: "registrations", default: true, scope: "both",
    label_ar: "التسجيل الجديد", label_en: "New registrations",
    desc_ar: "طلبات الاشتراك في الباقات (الحساب بيتفتح بعد الدفع بس، سواء الزرار ده شغال أو لأ). لو قفلته، الأعضاء الحاليين بيدخلوا عادي، وأي طلب اشتراك جديد بتظهرله رسالة إن التسجيل موقوف مؤقتاً. إضافة عضو من لوحة الإدارة بتفضل شغالة.",
    desc_en: "Plan applications (an account opens only after payment, whether this switch is on or off). Off: existing members sign in as usual; any new application is told registration is paused. Adding a member from the Control Center keeps working.",
    enforced_by: ["POST /api/inquiries (kind signup) → 503 feature_off", "site"] },
  { key: "rfq_autoroute", default: true, scope: "server",
    label_ar: "توزيع الطلبات تلقائياً على المصانع", label_en: "Automatic routing of buyer requests",
    desc_ar: "طلبات الأسعار والسلال بتتبعت تلقائياً للمصانع المسجّلة المطابقة. لو قفلته، كل طلب جديد بيروح للفريق («محتاج تدخل») يوزّعه بنفسه، و«إعادة الإرسال» من لوحة الإدارة بتفضل شغالة.",
    desc_en: "RFQs and baskets go automatically to matching registered factories. Off: every new request goes to the team («needs action») to handle by hand; a manual resend from the admin console still works.",
    enforced_by: ["POST /api/inquiries (routing)", "cron: delivery retries", "re-match when a member joins"] },
  { key: "bassem_morning", default: true, scope: "server",
    label_ar: "رسالة باسم الصباحية", label_en: "Bassem's morning message",
    desc_ar: "رسالة «صباح الخير» اليومية من باسم للأعضاء (واتساب لما يشتغل، وإلا إيميل — وطول ما التقرير اليومي شغّال بتيجي جوّه تقرير باسم الساعة 10، إيميل واحد في اليوم). لو قفلته، مفيش رسايل صباحية؛ مواعيد «كلّمني الساعة» بتفضل شغالة.",
    desc_en: "Bassem's daily good-morning message to members (WhatsApp once live, otherwise e-mail — while the daily report runs it comes inside Bassem's 10:00 report, one e-mail a day). Off: no morning messages; «call me at» times keep working.",
    enforced_by: ["cron: Bassem's morning message"] },
  { key: "daily_digest", default: true, scope: "server",
    label_ar: "الملخص اليومي وتذكير المواعيد", label_en: "Daily digest & deadline reminders",
    desc_ar: "إيميل وإشعار الصبح بالجديد اللي يطابق متابعات العضو، وتذكير قبل آخر موعد بـ 7 أيام وبيوم. لو قفلته، مفيش ملخصات ولا تذكيرات.",
    desc_en: "The morning e-mail / notification with new items matching a member's follows, and reminders 7 days and 1 day before a deadline. Off: no digests and no reminders.",
    enforced_by: ["cron: daily digests + deadline reminders"] },
  /* the owner's 2026-11-28 mail decisions (daily-mail.js, teasers.js, info-alerts.js; migration 0015): all ON by default (his decision) */
  { key: "member_daily_report", default: true, scope: "server",
    label_ar: "التقرير اليومي للأعضاء الساعة 10 الصبح (إيميل)", label_en: "Members' daily report at 10:00 (e-mail)",
    desc_ar: "كل يوم الساعة 10 الصبح بتوقيت القاهرة، كل عضو مسجّل بيوصله إيميل بالفرص والأخبار الجديدة اللي تطابق منتجاته وقطاعه (في حدود باقته)، والطلبات اللي وصلته واللي لسه مستنية رده. أعضاء باقات الشركاء بيوصلهم «تقرير باسم اليومي» ومعاه ملف PDF بكل التفاصيل، وفي أوله رسالة باسم الصباحية (إيميل واحد في اليوم). مفيش جديد = مفيش إيميل (والشريك بتوصله رسالة باسم لوحدها)، وفي كل إيميل رابط إيقاف. لو قفلته، مفيش تقارير، ورسالة باسم الصباحية بترجع إيميل لوحدها.",
    desc_en: "Every day at 10:00 Cairo time each registered member gets an e-mail with the new opportunities and news matching his products and sector (within his plan) and the requests he received or still has to answer. Partner plans get «Bassem's daily report» with a PDF holding every detail, opened by Bassem's morning note (one e-mail a day). Nothing new = no e-mail (a partner gets Bassem's note alone); every e-mail has a stop link. Off: no reports, and Bassem's morning note goes as an e-mail on its own again.",
    lock_rule_ar: "مقفول لحد ما ملف قاعدة البيانات 0015_mail_reports.sql يتشغّل (GitHub ← Actions ← d1-migrate)", lock_rule_en: "Locked until the database file 0015_mail_reports.sql is applied (GitHub → Actions → d1-migrate)",
    enforced_by: ["cron: the 10:00 member / partner reports"] },
  { key: "request_teasers", default: true, scope: "server",
    label_ar: "دعوة المصانع غير المسجّلة للطلبات الجديدة (إيميل)", label_en: "New-request invitations to unregistered factories (e-mail)",
    desc_ar: "لما مشتري يبعت طلب، المصانع المسجّلة المطابقة بيوصلها الطلب كامل زي الأول، والمصانع اللي في الدليل ومش مسجّلة وليها إيميل شركة رسمي (info@ / sales@ … على موقع الشركة نفسها، عمره ما يكون إيميل شخص) بيوصلها عنوان الطلب والقطاع والمنطقة وآخر موعد بس ورابط التسجيل — من غير اسم المشتري ولا بيانات تواصل ولا كميات ولا قيمة. إيميل واحد لكل طلب لكل مصنع، حد يومي، ورابط إيقاف. لو قفلته، مفيش دعوات.",
    desc_en: "When a buyer sends a request, matching registered factories get the full request as before; directory factories that are not registered and have an official company address (info@ / sales@ … on the company's own domain, never a person's) get only the request's title, sector, region and closing date with the registration link — no buyer, no contact, no quantity, no value. One e-mail per request per factory, a daily cap, a stop link. Off: no invitations.",
    lock_rule_ar: "مقفول لحد ما ملف قاعدة البيانات 0015_mail_reports.sql يتشغّل (GitHub ← Actions ← d1-migrate)", lock_rule_en: "Locked until the database file 0015_mail_reports.sql is applied (GitHub → Actions → d1-migrate)",
    enforced_by: ["cron: request teasers (every 15 minutes)"] },
  { key: "owner_daily_report", default: true, scope: "server",
    label_ar: "تقرير المالك اليومي على info@ (إيميل)", label_en: "Owner's daily report to info@ (e-mail)",
    desc_ar: "كل يوم بعد نص الليل بيوصل لإيميل المنصة (info@madeinegyptgate.com) تقرير باللي اتنشر على المنصة اليوم اللي فات (عدد وعناوين لكل قسم) وكل إيميل المنصة بعته (الشركة والإيميل واتبعتله إيه). لو قفلته، مفيش تقرير.",
    desc_en: "Every night after midnight the platform's mailbox (info@madeinegyptgate.com) gets a report of what was published the day before (counts and titles per section) and every e-mail the platform sent (company, address, what). Off: no report.",
    lock_rule_ar: "مقفول لحد ما ملف قاعدة البيانات 0015_mail_reports.sql يتشغّل (GitHub ← Actions ← d1-migrate)", lock_rule_en: "Locked until the database file 0015_mail_reports.sql is applied (GitHub → Actions → d1-migrate)",
    enforced_by: ["cron: the owner's daily report"] },
  { key: "info_alerts", default: true, scope: "server",
    label_ar: "تنبيهات فورية على info@ (إيقاف الإيميلات ومشاكل التسجيل)", label_en: "Instant alerts to info@ (e-mail stops, registration trouble)",
    desc_ar: "إيميل فوري لإيميل المنصة لما عضو يوقّف الإيميلات (الشركة والإيميل والوقت — الإيقاف بيوقف الإيميلات بس، مفيش حذف حساب ولا بيانات)، ولما حد يقول لجنة أو باسم إنه كان عايز يسجّل ومعرفش (قال إيه، بيانات التواصل اللي ادّاها، والوقت). لو قفلته، مفيش تنبيهات.",
    desc_en: "An instant e-mail to the platform's mailbox when a member stops e-mails (company, address, time — only the e-mails stop, no account or data is deleted) and when someone tells Janna or Bassem they wanted to register but could not (what they said, the contact they gave, the time). Off: no alerts.",
    enforced_by: ["POST /api/unsub (a member's stop) → alert", "POST /api/janna/register-help · /api/advisor/register-help", "the call memory (user turns)", "POST /api/inquiries (the message)"] },
  /* inbox-auto.js (owner 2026-11-28: the platform never answered the people who write to info@): ON by default (his request) */
  { key: "inbox_auto_reply", default: true, scope: "server",
    label_ar: "الرد التلقائي على إيميلات info@", label_en: "Automatic answer to the e-mails sent to info@",
    desc_ar: "أي حد يبعت لإيميل المنصة (info@madeinegyptgate.com) بيوصله رد تلقائي واحد بالعربي والإنجليزي حسب رسالته: عايز يحدّث بيانات شركته (رابط التسجيل عشان يعدّل صفحته بنفسه + صفحة شركته الحالية لو اتعرفت)، عايز يسجّل أو توصله طلبات ومناقصات (رابط التسجيل)، عايز يشتري (نموذج طلب عرض السعر)، أو غيره (الروابط التلاتة). رد واحد بس لكل مرسل كل 7 أيام وحد يومي، ومفيش رد على الرسايل الجماعية أو الآلية أو اللي شكلها نصب (مرفقات مشبوهة، «تأكيد حسابك»، «إيصال دفع» …) أو اللي مرسلها مش موثّق. الفريق بيفضل يقرا info@ ويرد زي الأول. لو قفلته، مفيش رد تلقائي.",
    desc_en: "Whoever writes to the platform's mailbox (info@madeinegyptgate.com) gets ONE automatic answer in Arabic and English by what the message is about: updating the company's details (the registration link to edit the page themselves + their current company page when it is recognised), registering or receiving requests and tenders (the registration link), buying (the request-for-quotation form), or anything else (the three links). One answer per sender every 7 days and a daily cap; no answer to bulk, automatic or phishing-like mail (suspicious attachments, «verify your account», «payment receipt» …) or to a sender that fails authentication. The team still reads and answers info@ as before. Off: no automatic answer.",
    lock_rule_ar: "مقفول لحد ما ملف قاعدة البيانات 0015_mail_reports.sql يتشغّل (GitHub ← Actions ← d1-migrate)", lock_rule_en: "Locked until the database file 0015_mail_reports.sql is applied (GitHub → Actions → d1-migrate)",
    enforced_by: ["email(): inbox@<REPLY_DOMAIN> (the copy Hostinger forwards from info@)"] },
  { key: "calls_report", default: true, scope: "server",
    label_ar: "تقرير مكالمات جنة وباسم اليومي (إيميل)", label_en: "Daily Janna & Bassem calls report (e-mail)",
    desc_ar: "كل يوم الصبح في الميعاد اللي بتحدده (الافتراضي ٨:٣٠ بتوقيت القاهرة) بيوصل لمستلمي التقرير إيميل بمكالمات جنة وباسم في اليوم اللي فات: مين كلّم، سأل عن إيه، اتقاله إيه، الأدوات رجّعت إيه، النتيجة، وتقييم تلقائي لكل مكالمة. لو قفلته، مفيش تقرير ولا أي قراية من Anam علشانه.",
    desc_en: "Every morning at the time you set (default 08:30 Cairo time) the report recipients get an e-mail with yesterday's Janna and Bassem calls: who talked, what they asked, what they were told, what the tools returned, the outcome and an automatic rating of each call. Off: no report and no Anam reads for it.",
    lock_rule_ar: "مقفول لحد ما يبقى فيه طريقة إرسال إيميل في «البريد» ومستلم للتقرير في «المطوّر» ← «تقرير المكالمات»", lock_rule_en: "Locked until «E-mail» has a way to send and the report has a recipient («Developer» → «Calls report»)",
    enforced_by: ["cron: calls report", "POST /api/admin/cc/dev/calls-report/send → 503 feature_off"] },
  /* «حماية الموقع» (owner 2026-11-21: «عايزك تقفل ان اي حد يقدر يسحب ب control s … ولو حد حاول يدخل يجيب احنا بانيين الموقع ازاي كل ده
     يبقي مقفول ويجيلي نوتيفكشن»): data/guard.js on every page + guard.js (the attempts and the hourly e-mail). Both ON by default (his request) */
  { key: "site_guard", default: true, scope: "client",
    label_ar: "حماية الموقع من النسخ", label_en: "Copy protection on the site",
    desc_ar: "بيمنع حفظ الصفحة (Ctrl+S) وعرض الكود (Ctrl+U) واختصارات أدوات المطوّر (F12 و Ctrl+Shift+I/J/C)، والكليك اليمين والسحب على الصور والفيديوهات وصور جنة وباسم والهولوجرام، وتحديد الكلام على جنة وباسم. الكتابة في الخانات والطباعة والمكالمات بتفضل شغالة، وجوجل بيشوف الصفحات عادي. ملحوظة: ده بيصعّب النسخ بس — أي حاجة بتشتغل في متصفح الزائر ممكن تتنزل بطرق تانية. لو عمل مشكلة لحد، اقفله من هنا.",
    desc_en: "Blocks saving the page (Ctrl+S), viewing its source (Ctrl+U) and the developer-tools shortcuts (F12, Ctrl+Shift+I/J/C), right-click and drag on pictures, videos, Janna's and Bassem's figures and the hologram, and selecting text on Janna and Bassem. Typing in fields, printing and calls keep working, and Google sees the pages as before. Note: this only makes copying harder — whatever runs in a visitor's browser can still be downloaded other ways. If it causes anyone trouble, switch it off here.",
    enforced_by: ["site"] },
  { key: "site_guard_alerts", default: true, scope: "server",
    label_ar: "تنبيه محاولات نسخ الموقع (إيميل)", label_en: "Copy-attempt alerts (e-mail)",
    desc_ar: "لو حد جرّب يحفظ الصفحة أو يفتح الكود أو أدوات المطوّر، أو فتح صفحات كتير جداً في دقايق، أو استعمل متصفح آلي أو أداة نسخ مواقع (wget / curl / HTTrack …)، بيوصلك إيميل ملخص — إيميل واحد في الساعة بالكتير — فيه عدد المحاولات ونوعها والصفحات وعدد الزوار المختلفين، من غير IP ولا أي بيانات شخصية. بيروح لمستلمي تقرير المكالمات (وإلا info@madeinegyptgate.com)، وبيظهر سطر في تقرير المكالمات اليومي. لو قفلته، مفيش تسجيل ولا إيميل.",
    desc_en: "When someone tries to save a page, open its source or the developer tools, opens very many pages within minutes, or uses a headless browser or a site-copying tool (wget / curl / HTTrack …), you get a summary e-mail — one an hour at most — with the number of attempts, their types, the pages and the number of different visitors, without IP addresses or any personal data. It goes to the calls report's recipients (else info@madeinegyptgate.com), and a line appears in the daily calls report. Off: nothing is recorded and no e-mail is sent.",
    lock_rule_ar: "مقفول لحد ما يبقى فيه طريقة إرسال إيميل في «البريد» (المحاولات بتتسجّل برضه وبتظهر في تقرير المكالمات)", lock_rule_en: "Locked until «E-mail» has a way to send (the attempts are still recorded and shown in the calls report)",
    enforced_by: ["POST /api/ev/guard → nothing stored", "POST /api/ev/pv: many pages in minutes / a headless browser", "GET /data/overlay.js: a site-copying tool", "cron: the hourly alert e-mail"] },
  { key: "whatsapp_send", default: true, scope: "server",
    label_ar: "إرسال واتساب", label_en: "WhatsApp sending",
    desc_ar: "زرار إيقاف إضافي لكل رسايل الواتساب. التشغيل الحقيقي بيتعمل من «مفاتيح الخدمات» (اختبار توكن respond.io ← رسالة تجربة لرقم المنصة ← «تشغيل إرسال واتساب الحقيقي»). لو قفلته هنا، مفيش أي رسالة واتساب بتطلع (ولا حتى رسالة التجربة) والإيميل بيشتغل بداله.",
    desc_en: "An extra OFF for every WhatsApp message. Going live is done in «Service keys» (respond.io token test → test message to the platform's number → «switch real WhatsApp sending on»). Off here: no WhatsApp message leaves (not even the test message); e-mail is used instead.",
    lock_rule_ar: "مقفول لحد ما اختبار توكن respond.io ينجح في «مفاتيح الخدمات»", lock_rule_en: "Locked until the respond.io token test passes in «Service keys»",
    enforced_by: ["every WhatsApp send → dry run", "POST /api/admin/cc/keys/wa-test → 409 feature_off"] },
  { key: "bassem_web_search", default: true, scope: "server",
    label_ar: "بحث باسم على الإنترنت والبحث عن فرص", label_en: "Bassem's web search and opportunity hunt",
    desc_ar: "باسم بيدوّر على الإنترنت (مش بس في بيانات المنصة) — ولعضوه البايع على مناقصات وطلبات أسعار وعملاء ومشاريع جديدة لمنتجه — وبيقول المعلومة نفسها وخلاص: عمره ما يقول اسم موقع ولا لينك ولا مصدر ولا إنها من الإنترنت، والمصدر بيتحفظ لفريق المنصة بس (مكتب البيانات). محتاج مفتاح بحث و«سر أدوات باسم» في «مفاتيح الخدمات» ودوسة «🔗 وصّل البحث بجنة وباسم».",
    desc_en: "Bassem searches the web (not only the platform's data) — and, for a member who sells, hunts for tenders, RFQs, buyers and new projects for the product — and says the information itself: never a site, a link, a source or that it comes from the web; the source is kept for the platform team only (the data desk). Needs a web-search key and «Bassem's tool secret» in «Service keys» and a press on «🔗 Connect web search to Janna and Bassem».",
    lock_rule_ar: "مقفول لحد ما يتحط مفتاح بحث الإنترنت في «مفاتيح الخدمات»", lock_rule_en: "Locked until a web-search key is saved in «Service keys»",
    enforced_by: ["POST /api/advisor/web → feature_off (200)", "POST /api/advisor/hunt → feature_off (200)"] },
  /* «باسم يعرف هو بيكلّم مين» (owner 2026-11-21: Bassem called a member «رئيس مجلس إدارة» without knowing it; «يبحث في جوجل … عن الشخص
     عشان يبقي عارف هو بيكلم مين»): ON by default (his request), locked without a web-search key. Not a tool of the model (member-web.js) */
  { key: "bassem_member_web", default: true, scope: "server",
    label_ar: "باسم يعرف العضو من الإنترنت", label_en: "Bassem knows the member from the web",
    desc_ar: "أول ما العضو المدفوع يكلّم باسم وهو داخل بحسابه، المنصة نفسها بتعمل بحث واحد على الإنترنت عن العضو ده بس (اسمه واسم شركته من حسابه — مش إيميل ولا تليفون)، وبتطلّع منه منصبه ونشاط شركته لو ظاهرين بوضوح، وبتديهم لباسم في أول المكالمة علشان يعرف هو بيكلّم مين؛ باسم مابيقولش منهم إلا اللي العضو أكّده ولا بيقول جاي منين. النتيجة بتتحفظ ٣٠ يوم للعضو (البحث مابيتكررش كل مكالمة)، والفريق بيشوفها ويمسحها من كارت العضو في «الأعضاء والاشتراكات». مابيتعملش لجنة ولا للزوار. بيستخدم نفس مفتاح بحث الإنترنت وحده اليومي.",
    desc_en: "When a paying member signed in to his account calls Bassem, the platform itself runs ONE web search for that member only (his name and his company from his account — never an e-mail or a phone), keeps his position and his company's activity when the results show them plainly, and gives them to Bassem at the start of the call so he knows who he is talking to; Bassem says only what the member confirmed and never where it comes from. The result is kept 30 days per member (no search every call); the team sees and clears it on the member's card in «Members & subscriptions». Never for Janna or visitors. Uses the same web-search key and daily cap.",
    lock_rule_ar: "مقفول لحد ما يتحط مفتاح بحث الإنترنت في «مفاتيح الخدمات»", lock_rule_en: "Locked until a web-search key is saved in «Service keys»",
    enforced_by: ["POST /api/janna/session (agent bassem, a member's full sign-in): no search and no web line in his block"] },
  /* 📎 photos in the chats of Janna and Bassem (owner 2026-11-20: «مفيش في شاشه الشات بتاعت جنة او باسم مكان العميل يحطلهم في صوره»).
     Phase 1A + 1A+: the photo is read once by Workers AI and never stored; the texts behind the switch wait for the owner's word-for-word
     approval (docs/app/OWNER-APPROVAL-AR.md §8). Locked until the Worker is deployed with its [ai] binding (worker/wrangler.toml). */
  { key: "chat_photos", default: false, scope: "both",
    label_ar: "صور في مكالمات جنة وباسم و«اكتبلي» (📎)", label_en: "Photos in Janna and Bassem calls and «Write to me» (📎)",
    desc_ar: "زرار 📎 في خانة الكتابة في مكالمة جنة أو باسم وفي فقاعة «اكتبلي»: الزائر أو العضو يصوّر أو يختار صورة، والمنصة بتقراها بالذكاء الاصطناعي (Cloudflare Workers AI) وبتقول لجنة أو باسم وصفها علشان يدوّروا عليها قدامه. جنة وباسم مش بيشوفوا الصورة نفسها، والصورة مابتتحفظش — وصفها المكتوب بيبقى جزء من كلام المكالمة وذاكرتها. شغّله بعد ما توافق على النصوص (docs/app/OWNER-APPROVAL-AR.md القسم 8) وتجرّب «🔎 تجربة قراءة صورة».",
    desc_en: "The 📎 button in the text box of Janna's and Bassem's calls and in the «Write to me» bubble: a visitor or member takes or picks a photo; the platform reads it with AI (Cloudflare Workers AI) and tells Janna or Bassem what it shows so they search for it on screen. Janna and Bassem do not see the photo itself, and it is not stored — its written description becomes part of the call and its memory. Switch it on after you approve the texts (docs/app/OWNER-APPROVAL-AR.md section 8) and try «🔎 Test a photo reading».",
    lock_rule_ar: "مقفول لحد ما الـ Worker يتنشر بربط الذكاء الاصطناعي (AI)", lock_rule_en: "Locked until the Worker is deployed with its AI binding",
    enforced_by: ["POST /api/janna/media/look, /api/janna/media/ticket, /api/advisor/media/look → 503 feature_off", "POST /api/janna/session (agent janna): no media_ticket", "site"] },
  { key: "janna_web_search", default: true, scope: "server",
    label_ar: "بحث جنة على الإنترنت والبحث عن فرص", label_en: "Janna's web search and opportunity hunt",
    desc_ar: "جنة بتدوّر على الإنترنت لأي زائر (مسجّل أو لأ) على مناقصات وطلبات أسعار وعملاء ومشاريع جديدة لمنتجه لما بيانات المنصة مش كفاية، وبتقول المعلومة نفسها وخلاص: عمرها ما تقول اسم موقع ولا لينك ولا مصدر ولا إنها من الإنترنت، والمصدر بيتحفظ لفريق المنصة بس. بتاخد من الحد اليومي لبحث الإنترنت لحد «حد جنة» بس، علشان أعضاء باسم مايتأثروش. محتاجة مفتاح بحث في «مفاتيح الخدمات» ودوسة «🔗 وصّل البحث بجنة وباسم» (بتعمل «سر أدوات جنة»).",
    desc_en: "Janna searches the web for any visitor (registered or not) for tenders, RFQs, buyers and new projects for their product when the platform's data is not enough, and says the information itself: never a site, a link, a source or that it comes from the web; the source is kept for the platform team only. She uses the daily web-search cap only up to «Janna's share», so Bassem's members are never affected. Needs a search key in «Service keys» and a press on «🔗 Connect web search to Janna and Bassem» (it makes «Janna's tool secret»).",
    lock_rule_ar: "مقفول لحد ما يتحط مفتاح بحث الإنترنت في «مفاتيح الخدمات»", lock_rule_en: "Locked until a web-search key is saved in «Service keys»",
    enforced_by: ["POST /api/janna/web → feature_off (200)", "POST /api/janna/hunt → feature_off (200)"] },
  { key: "web_leads", default: true, scope: "server",
    label_ar: "حفظ نتايج الإنترنت لمكتب البيانات", label_en: "Keep web results for the data desk",
    desc_ar: "الفرص اللي جنة وباسم بيلاقوها على الإنترنت (الرابط والعنوان والموقع ونبذة قصيرة، من غير تليفونات ولا إيميلات) بتتحفظ في «🌐 فرص من الإنترنت» على مكتب البيانات — المصدر واللينك للفريق بس. الفرصة نفسها (من غير مصدر) بتتنشر على طول في «فرص السوق» وبتقولها جنة وباسم لو المفتاحين اللي تحت شغّالين، والفريق بيشيل الغلط بدوسة. لو شروط مزود البحث بتاعك مابتسمحش بحفظ النتايج، اقفله (ولو مابتسمحش بعرضها، اقفل المفتاحين اللي تحت): البحث نفسه بيفضل شغّال.",
    desc_en: "The opportunities Janna and Bassem find on the web (link, title, site and a short snippet, without phone numbers or e-mails) are kept in «🌐 Web leads» on the data desk — the source and the link are for the team only. The opportunity itself (without any source) is published at once on «Market opportunities» and said by Janna and Bassem while the two switches below are on, and the team removes anything wrong with one press. If your search provider's terms do not allow keeping results, switch it off (if they do not allow showing them, switch the two below off): the search itself keeps working.",
    lock_rule_ar: "مقفول لحد ما ملف قاعدة البيانات 0012_web_leads.sql يتشغّل (GitHub ← Actions ← d1-migrate)", lock_rule_en: "Locked until the database file 0012_web_leads.sql is applied (GitHub → Actions → d1-migrate)",
    enforced_by: ["web results are stored for the data desk (web-leads.js)", "GET|PUT /api/team/desk/leads"] },
  /* «فرص السوق» (owner 2026-11-20: web data «تظهر علطول», no review; «ميكتبش مصدر اي معلومه», «ميقولوش حاجه ولا من بره بيانات المنصه
     ولاغيره هما يقولوا المعلومه وخلاص»): the web leads published on the platform (web-public.js) — the opportunity itself, never its source.
     ON by default (the owner's decision), locked until migration 0012 like web_leads; the team hides a wrong one on the data desk. */
  { key: "web_leads_public", default: true, scope: "both",
    label_ar: "صفحة «فرص السوق» على المنصة", label_en: "The «Market opportunities» page on the platform",
    desc_ar: "الفرص اللي جنة وباسم بيلاقوها على الإنترنت (مناقصات وطلبات أسعار وعملاء محتملين ومشاريع جديدة وأخبار) بتتنشر على طول، من غير مراجعة، لو مصدرها رسمي (موقع الجهة أو الشركة نفسها، أو صفحة جهة حكومية أو عامة، أو وكالة أنباء رسمية للأخبار)، في صفحة «فرص السوق» (/market-opportunities/) ولينكها في القايمة: الفرصة نفسها بس — نوعها وعنوان قصير والجهة أو الشركة والمنتج والسوق وحالتها وتاريخ ما المنصة لقيتها — من غير أي مصدر ولا لينك ولا تليفون ولا إيميل. المناقصة أو طلب السعر بيتنشر بس لو آخر ميعاد ليه لسه جاي، وبيختفي يوم ما الميعاد يعدّي؛ والخبر بس لو مش أقدم من شهر. الزائر بيشوف العنوان بس، والتفاصيل للأعضاء المشتركين. فريق البيانات بيشيل أي فرصة غلط بدوسة «🙈 إخفاء من المنصة» في مكتب البيانات. لو قفلته، الصفحة ولينكها بيختفوا.",
    desc_en: "The opportunities Janna and Bassem find on the web (tenders, RFQs, potential buyers, new projects, news) are published at once, without a review, when their source is official (the body's or the company's own site, a government or public body's page, or an official news agency for news), on the «Market opportunities» page (/market-opportunities/) and its menu link: the opportunity itself only — its type, a short title, the entity or company, the product, the market, its status and the day the platform found it — with no source, link, phone number or e-mail. A tender or an RFQ is published only while its closing date is ahead and leaves the day it passes; a news item only while it is under a month old. A visitor sees the title only; the details are for subscribed members. The data team removes any wrong opportunity with «🙈 Hide from the platform» on the data desk. Off: the page and its link disappear.",
    lock_rule_ar: "مقفول لحد ما ملف قاعدة البيانات 0012_web_leads.sql يتشغّل (GitHub ← Actions ← d1-migrate)", lock_rule_en: "Locked until the database file 0012_web_leads.sql is applied (GitHub → Actions → d1-migrate)",
    enforced_by: ["GET /api/janna/opportunities → off (web-public.js)", "site"] },
  { key: "web_leads_lookup", default: true, scope: "server",
    label_ar: "جنة وباسم بيقولوا «فرص السوق»", label_en: "Janna and Bassem say the «Market opportunities»",
    desc_ar: "لما جنة أو باسم بيدوّروا في المنصة على مناقصات أو طلبات أسعار أو عملاء أو مشاريع أو أخبار، بيقولوا كمان فرص «فرص السوق» المنشورة اللي تطابق الكلام — بعد نتايج المنصة نفسها وبعددها لوحدها (أعداد المنصة ماتكبرش بيها) — كمعلومة وبس، من غير أي مصدر، ومن غير ما يقولوا إنها من بيانات المنصة أو إن الشركة مسجّلة. اللي اتخفت من مكتب البيانات مابتتقالش (خلال 10 دقايق). لو قفلته، بيقولوا نتايج المنصة بس.",
    desc_en: "When Janna or Bassem search the platform for tenders, RFQs, customers, projects or news, they also say the published «Market opportunities» that match — after the platform's own results and counted apart (the platform's counts never grow with them) — as information only, with no source, and without saying they come from the platform's data or that the company is registered. What the data desk hides is no longer said (within 10 minutes). Off: they say the platform's results only.",
    lock_rule_ar: "مقفول لحد ما ملف قاعدة البيانات 0012_web_leads.sql يتشغّل (GitHub ← Actions ← d1-migrate)", lock_rule_en: "Locked until the database file 0012_web_leads.sql is applied (GitHub → Actions → d1-migrate)",
    enforced_by: ["POST /api/janna/lookup (sections tenders, rfqs, customers, projects, news): the published opportunities after the platform's results (index.js)"] },
  /* «بحث وكتابة عميقة» (owner 2026-11-20 «أنا عايز جنه وباسم يبقوا زي شات جي بي تي كده في البحث والتطوير والرد والعمل», his OK «اعمله»
     2026-11-21; design part A, Bassem first): OFF by default — the owner switches it on after «🧪 تجربة موديل نصي» and after he approved
     the texts word for word (docs/app/OWNER-APPROVAL-AR.md §9). Locked without the AI binding, the Workflow binding or migration 0014. */
  { key: "research_bassem", default: false, scope: "both",
    label_ar: "بحث أعمق ومستندات من باسم", label_en: "Deeper research & documents by Bassem",
    desc_ar: "في مكالمة باسم، العضو يطلب بحث أوسع أو حاجة مكتوبة، وباسم بيكمّل كلام عادي وهو شغّال (من 20 ثانية لدقيقة ونص) وبعدين يقول النتيجة، والمستند بيظهر على الشاشة: مشترين لمنتجه، مناقصات وطلبات أسعار، خطة تصدير لسوق، ملف شركة، مسودة عرض سعر، بوستات، إيميلات للمشترين، ترجمة، أو ملخص مناقصة أو سوق. بيدوّر في المنصة ومركز المعلومات (والبحث على النت لو «بحث باسم على الإنترنت» شغّال) ويكتب بموديل واحد من Workers AI، وكل معلومة لازم ليها مصدر متخزّن وإلا بتتشال. مفيش أي مصدر ولا اسم موقع ولا لينك بيظهر للعضو — المصادر لفريق البيانات بس («🔎 أبحاث جنة وباسم»). المستند بيتحفظ سنة، والعضو يقدر يطلبه على إيميله. شغّله بعد ما تجرّب «🧪 تجربة موديل نصي» وتوافق على النصوص.",
    desc_en: "In Bassem's call a member asks for a wider search or something written; Bassem keeps talking while it runs (20 to 90 seconds), then tells the result, and the document appears on the screen: buyers for his product, tenders and RFQs, an export plan for one market, a company profile, a quotation draft, posts, e-mails to buyers, a translation, or a summary of a tender or a market. It searches the platform and the Information Center (and the web while «Bassem's web search» is on) and writes with one Workers AI model; every fact needs a stored source or it is removed. No source, site name or link is ever shown to the member — the sources are for the data team only («🔎 Janna & Bassem research»). The document is kept a year and the member can have it e-mailed. Switch it on after «🧪 Test a text model» and after you approve the texts.",
    lock_rule_ar: "مقفول لحد ما الـ Worker يتنشر بربط الذكاء الاصطناعي وربط البحث الأعمق (Workflow «migate-research») وملف قاعدة البيانات 0014_research.sql يتشغّل (GitHub ← Actions ← d1-migrate)",
    lock_rule_en: "Locked until the Worker runs with its AI and research (Workflow «migate-research») bindings and 0014_research.sql is applied (GitHub → Actions → d1-migrate)",
    enforced_by: ["POST /api/advisor/research action start → 503 feature_off", "site"] },
  /* «استشارات» (owner 2026-12-30: a «استشارات» button — reading tender booklets, extracting the requirements, building the technical
     proposal's structure; members by plan; Claude from Anthropic): OFF by default — the owner switches it on after he saved the Anthropic
     key in «مفاتيح الخدمات» (its «اختبار» passed), set the monthly analyses of each plan in «الباقات» (matrix key consult) and approved
     the page's texts. Locked without migration 0022 or the key. */
  { key: "consult_tool", default: false, scope: "both",
    label_ar: "استشارات: قراءة الكراسات وتفريغ المتطلبات وهيكل العرض الفني", label_en: "Consultations: booklet reading, requirements and the technical proposal outline",
    desc_ar: "زرار «استشارات» في القائمة وصفحة /consult/: العضو يرفع كراسة الشروط (PDF أو Word أو نص لحد 15 ميجا) وClaude من Anthropic يقراها ويطلّع: ملخص الكراسة، كل المتطلبات في جدول امتثال، نقاط الاستبعاد، معايير التقييم، جدول الكميات من غير أسعار، المستندات والكوادر المطلوبة، أسئلة الاستفسار، وهيكل العرض الفني. عدد التحليلات في الشهر من «الباقات» (مفتاح consult)، والحد اليومي للمنصة كلها من «مفاتيح الخدمات». الملف نفسه مابيتحفظش؛ النتيجة بتتحفظ للعضو بس 90 يوم ويقدر يمسحها.",
    desc_en: "The «Consultations» menu button and the /consult/ page: a member uploads a tender booklet (PDF, Word or text, up to 15 MB) and Claude from Anthropic reads it: a summary, every requirement in a compliance table, the exclusion risks, the evaluation criteria, the bill of quantities without prices, the documents and staff required, clarification questions and the technical proposal's structure. Analyses a month come from «Plans» (key consult), the platform's daily cap from «Service keys». The file itself is never stored; the result is kept for the member only, 90 days, and he can delete it.",
    lock_rule_ar: "مقفول لحد ما ملف قاعدة البيانات 0022_consult.sql يتشغّل (GitHub ← Actions ← d1-migrate) ومفتاح Anthropic يتحفظ في «مفاتيح الخدمات»",
    lock_rule_en: "Locked until the database file 0022_consult.sql is applied (GitHub → Actions → d1-migrate) and the Anthropic key is saved in «Service keys»",
    enforced_by: ["POST /api/me/consult → 503 feature_off", "site"] },
  /* «فرص مناسبة لمصنعك» (owner 2026-11-26: every new opportunity matched to each member's company profile automatically, with a score and
     an alert, «so the member finds them ready»): ON by default since 2026-11-28 (the owner asked for it after migration 0016 was applied;
     he can still switch it off in «المطوّر»). Locked until 0016 is applied. */
  { key: "opp_matching", default: true, scope: "server",
    label_ar: "فرص مناسبة لمصنعك (مطابقة تلقائية)", label_en: "Opportunities that fit your factory (automatic matching)",
    desc_ar: "كل مناقصة أو طلب عرض سعر أو مشروع جديد بيوصل المنصة (مركز المعلومات، ومناقصات وطلبات أسعار المنصة نفسها، و«فرص السوق» المنشورة) بيتقارن أوتوماتيك بملف كل عضو باقته فيها باسم: منتجاته (بالمرادفات وأشكال الكلمة)، وقطاعه، والسوق لازم يكون جوه باقته، والشهادات اللي الإعلان طالبها قصاد شهاداته، وإن آخر ميعاد لسه ماعداش. كل فرصة بتاخد درجة من 100 وأسباب المطابقة واللي ناقص، وبتظهر للعضو في حسابه، وباسم بيعرف أهم 3 فرص لسه ماشافهاش (من غير ما يذكر أي مصدر)، والفرص اللي درجتها 70 أو أكتر بتوصله في إيميل الصبح («فرص جديدة مناسبة لمصنعك»، 5 بالكتير في اليوم، لو ملخص المتابعات اليومي شغّال وهو مش موقّف الإيميلات). مفيش فرص متألّفة، وفرصة آخر ميعادها عدّى ماتتحسبش. مقفول: مفيش مطابقة ولا إيميل ولا سطر عند باسم.",
    desc_en: "Every new tender, RFQ or project that reaches the platform (the Information Center, the platform's own tenders and RFQs, and the published «Market opportunities») is compared automatically with the profile of every member whose plan includes Bassem: his products (with synonyms and word forms), his sector, the market — which must be inside his plan — the certificates the notice asks for against his own, and a deadline that has not passed. Each opportunity gets a score out of 100 with the reasons it fits and what is missing; it appears in the member's account, Bassem knows the top 3 the member has not seen yet (without naming any source), and those scoring 70 or more reach him in the morning e-mail («New opportunities that fit your factory», at most 5 a day, while the daily follows digest is on and he has not turned the e-mails off). No invented opportunities; an opportunity whose deadline passed is never counted. Off: no matching, no e-mail and no line for Bassem.",
    lock_rule_ar: "مقفول لحد ما ملف قاعدة البيانات 0016_opp_matches.sql يتشغّل (GitHub ← Actions ← d1-migrate)", lock_rule_en: "Locked until the database file 0016_opp_matches.sql is applied (GitHub → Actions → d1-migrate)",
    enforced_by: ["platform cron: no matching (matching-opps.js oppCron)", "the daily alert e-mail (template opp_matches)", "GET|POST /api/me/opportunities → 503 feature_off", "POST /api/janna/session (agent bassem): no opportunities line"] },
  /* ---- the platform's own apps (app/: Android + iPhone, user agent «MIGApp/<v> (ios|android)», app-ua.js) and the store rules (app parity
     plan 2026-11-20). The defaults keep the apps EXACTLY like the website; the texts behind the rows that ship OFF wait for the owner's
     word-for-word approval (docs/app/OWNER-APPROVAL-AR.md). ---- */
  { key: "app_buy_ios", default: true, scope: "both",
    label_ar: "الأسعار والدفع جوه تطبيق الآيفون", label_en: "Prices and payment inside the iPhone app",
    desc_ar: "شغّالة = تطبيق الآيفون زي الموقع بالظبط: الباقات وأسعارها و«ادفع الآن» والتجديد والترقية. لو قفلتها (مراجعة App Store، قاعدة Apple 3.1.1)، كل ده بيختفي جوه تطبيق الآيفون بس — الموقع وتطبيق الأندرويد زي ما هم — وجنة ماتتكلمش في أسعار جوه التطبيق، والسيرفر بيرفض أي دفع جاي من التطبيق. التسجيل بيفضل شغّال، والفريق بيتابع الباقة مع العضو.",
    desc_en: "On = the iPhone app is exactly like the website: plans and prices, «Pay now», renewal and upgrade. Off (App Store review, Apple rule 3.1.1): all of it disappears inside the iPhone app only — the website and the Android app stay as they are — Janna talks about no prices in the app, and the server refuses any payment coming from the app. Registration keeps working, and the team settles the plan with the member.",
    enforced_by: ["POST /api/me/invoices, POST /api/pay/checkout from the iPhone app → 403 app_buy_off", "POST /api/janna/session from the iPhone app → a «no prices» line", "site"] },
  { key: "app_buy_android", default: true, scope: "both",
    label_ar: "الأسعار والدفع جوه تطبيق الأندرويد", label_en: "Prices and payment inside the Android app",
    desc_ar: "شغّالة = تطبيق الأندرويد زي الموقع بالظبط: الباقات وأسعارها و«ادفع الآن» والتجديد والترقية. لو قفلتها (سياسة الدفع في Google Play)، كل ده بيختفي جوه تطبيق الأندرويد بس — الموقع وتطبيق الآيفون زي ما هم — وجنة ماتتكلمش في أسعار جوه التطبيق، والسيرفر بيرفض أي دفع جاي من التطبيق. التسجيل بيفضل شغّال، والفريق بيتابع الباقة مع العضو.",
    desc_en: "On = the Android app is exactly like the website: plans and prices, «Pay now», renewal and upgrade. Off (Google Play payments policy): all of it disappears inside the Android app only — the website and the iPhone app stay as they are — Janna talks about no prices in the app, and the server refuses any payment coming from the app. Registration keeps working, and the team settles the plan with the member.",
    enforced_by: ["POST /api/me/invoices, POST /api/pay/checkout from the Android app → 403 app_buy_off", "POST /api/janna/session from the Android app → a «no prices» line", "site"] },
  { key: "account_delete", default: false, scope: "both",
    label_ar: "طلب حذف الحساب", label_en: "Account deletion requests",
    desc_ar: "زرار «🗑 طلب حذف الحساب» في لوحة العضو وصفحة /delete-account/ (رابط Google Play). الطلب نفسه مابيمسحش أي حاجة: بيوصلك في «الأعضاء والاشتراكات» ← «طلبات حذف الحساب»، وإنت بتنفّذ الحذف المسجّل خلال 30 يوم. شغّله بعد ما توافق على النصوص (docs/app/OWNER-APPROVAL-AR.md).",
    desc_en: "The «🗑 Request account deletion» button in the member dashboard and the /delete-account/ page (Google Play's link). The request deletes nothing by itself: it reaches you in «Members & subscriptions» → «Account deletion requests», and you run the audited deletion within 30 days. Switch it on after you approve the texts (docs/app/OWNER-APPROVAL-AR.md).",
    lock_rule_ar: "مقفول لحد ما ملف قاعدة البيانات 0010_delete_requests.sql يتشغّل (GitHub ← Actions ← d1-migrate)", lock_rule_en: "Locked until the database file 0010_delete_requests.sql is applied (GitHub → Actions → d1-migrate)",
    enforced_by: ["GET|POST /api/me/delete-request → 503 feature_off", "site"] },
  { key: "visitor_erase_request", default: false, scope: "both",
    label_ar: "طلب مسح كلام الزائر مع جنة", label_en: "Visitor requests to erase their Janna conversations",
    desc_ar: "استثناء من قاعدة «ذاكرة جنة دايمة» (قرارك): زائر من غير حساب يقدر يطلب من صفحة /delete-account/ مسح كلامه مع جنة على الجهاز ده. الطلب بيسجّل رقم الزائر العشوائي بس، ومابيمسحش حاجة لوحده: إنت بتنفّذ المسح المسجّل من «ذاكرة جنة وباسم».",
    desc_en: "An exception to the «Janna's memory is permanent» rule (your decision): a visitor without an account can ask on the /delete-account/ page to erase their conversations with Janna on this device. The request records only the random visitor id and deletes nothing by itself: you run the audited erasure from «Janna & Bassem memory».",
    lock_rule_ar: "مقفول لحد ما ملف قاعدة البيانات 0010_delete_requests.sql يتشغّل (GitHub ← Actions ← d1-migrate)", lock_rule_en: "Locked until the database file 0010_delete_requests.sql is applied (GitHub → Actions → d1-migrate)",
    enforced_by: ["POST /api/janna/memory/erase-request → 503 feature_off", "site"] },
  { key: "store_review_signin", default: false, scope: "server",
    label_ar: "دخول مراجعي المتاجر", label_en: "App-store reviewer sign-in",
    desc_ar: "علشان مراجع App Store أو Google Play يدخل بحساب عضو من غير كود على الإيميل: إيميل واحد وكود ثابت من 6 أرقام بتحطهم تحت، صالحين 30 يوم بالكتير. كل دخول بيتسجّل في السجل. فعّل باقة حقيقية على الحساب ده وقت المراجعة، واقفل المفتاح بعد الموافقة.",
    desc_en: "So an App Store or Google Play reviewer can sign in to a member account without an e-mailed code: one address and a fixed 6-digit code you set below, valid 30 days at most. Every sign-in is logged. Activate a real plan on that account for the review, and switch this off after the approval.",
    lock_rule_ar: "مقفول لحد ما تحفظ إيميل المراجعة والكود (تحت) وتاريخ انتهائهم لسه ماجاش", lock_rule_en: "Locked until you save the review address and code (below) and they have not expired",
    enforced_by: ["POST /api/auth/request + /verify for that address with that code → a normal session, audited review.signin"] },
  { key: "call_consent_app", default: false, scope: "both",
    label_ar: "موافقة قبل مكالمة الذكاء الاصطناعي — جوه التطبيق", label_en: "Consent before the AI call — inside the app",
    desc_ar: "قبل أول مكالمة مع جنة أو باسم جوه التطبيق بتظهر رسالة إن المكالمة مع مساعد بالذكاء الاصطناعي وإن الصوت بيروح لمزوّد المحادثة المرئية (Anam)، والعضو بيوافق (قاعدة Apple 5.1.2). شغّله بعد ما توافق على نص الرسالة (docs/app/OWNER-APPROVAL-AR.md). السيرفر بيرفض أي مكالمة من التطبيق من غير الموافقة.",
    desc_en: "Before the first call with Janna or Bassem inside the app, a message says the call is with an AI assistant and the voice goes to the video-chat provider (Anam), and the member agrees (Apple rule 5.1.2). Switch it on after you approve the message (docs/app/OWNER-APPROVAL-AR.md). The server refuses any call from the app without that consent.",
    enforced_by: ["POST /api/janna/session from the app without consent → 400 consent_required", "site"] },
  { key: "call_consent_web", default: false, scope: "both",
    label_ar: "موافقة قبل مكالمة الذكاء الاصطناعي — على الموقع", label_en: "Consent before the AI call — on the website",
    desc_ar: "نفس رسالة الموافقة قبل أول مكالمة مع جنة أو باسم، على الموقع في المتصفح (قانون حماية البيانات 151 لسنة 2020). شغّله بعد ما توافق على النص. السيرفر بيرفض أي مكالمة من الموقع من غير الموافقة.",
    desc_en: "The same consent message before the first call with Janna or Bassem, on the website in a browser (Egypt's data protection law 151/2020). Switch it on after you approve the text. The server refuses any call from the website without that consent.",
    enforced_by: ["POST /api/janna/session from a browser without consent → 400 consent_required", "site"] },
  { key: "app_janna_autovoice", default: false, scope: "client",
    label_ar: "جنة بتتكلم لوحدها أول ما التطبيق يفتح", label_en: "Janna speaks by herself when the app opens",
    desc_ar: "مقفولة = زي المتصفحات على الموبايل بالظبط: صندوق جنة بيقول «🔊 اسمع صوتي» وصوتها بيبدأ أول ما الزائر يلمس الشاشة. شغّالة = جنة بتتكلم بصوت عالي لوحدها مع كل فتحة للتطبيق (والآيفون ممكن يشغّل صوتها حتى وهو على الصامت).",
    desc_en: "Off = exactly like phone browsers: Janna's box says «🔊 Hear my voice» and her voice starts at the visitor's first tap. On = Janna speaks aloud by herself every time the app opens (an iPhone may play it even on silent).",
    enforced_by: ["site"] },
].map(f => Object.freeze({ ...f, ...(f.lock_rule_ar ? { locked: f.lock_rule_ar + " / " + f.lock_rule_en } : {}), enforced_by: Object.freeze([...f.enforced_by]) })));
/* registry shape: {key, label_ar, label_en, desc_ar, desc_en, default, scope: server|client|both, locked?: "<ar> / <en>" (the rule of a row
   that can be locked — whether it is locked NOW is stateOf(), returned by the API as `locked: null | {code, ar, en}`), enforced_by} */
export const FEATURE_KEYS = Object.freeze(FEATURES.map(f => f.key));
const BY = new Map(FEATURES.map(f => [f.key, f]));
export const featureDef = k => (typeof k === "string" && BY.has(k) ? BY.get(k) : null);

/* the two privacy rules (owner decisions 2026-11-19): permanent policy, shown on the panel, never a switch (PUT → 422 code policy) */
export const POLICIES = Object.freeze([
  Object.freeze({ key: "visitor_links_signed_in", permanent: true,
    label_ar: "ربط زائر جنة بحساب عضو بدخول العضو نفسه بس", label_en: "A Janna visitor is linked to a member only by that member's own sign-in",
    desc_ar: "ذاكرة جنة عن زائر بتتربط بحساب عضو بس لما العضو نفسه يكون داخل بحسابه بكود على الإيميل. إيميل أو رقم قاله الزائر لجنة مابيربطش أي حاجة. دي قاعدة خصوصية ثابتة ومش زرار.",
    desc_en: "Janna's memory of a visitor is linked to a member account only when that member is signed in with an e-mail code. An e-mail or number a visitor told Janna never links anything. A permanent privacy rule, not a switch." }),
  Object.freeze({ key: "knowledge_team_approved", permanent: true,
    label_ar: "بنك المعلومات: إجابات الفريق بس", label_en: "Knowledge bank: team-approved answers only",
    desc_ar: "جنة وباسم بيستخدموا من «بنك المعلومات» بس الإجابات اللي الفريق كتبها أو وافق عليها؛ أي حاجة جاية من الزوار مابتوصلش للمساعدين من غير مراجعة إنسان. قاعدة ثابتة ومش زرار.",
    desc_en: "Janna and Bassem use only the knowledge-bank answers the team wrote or approved; nothing reported by visitors reaches the assistants without a person's review. A permanent rule, not a switch." }),
]);
const POLICY_KEYS = new Set(POLICIES.map(p => p.key));
export const isPolicy = k => POLICY_KEYS.has(k);

/* the public «feature_off» answer text of a switched-off feature */
export function offMessage(key) {
  if (key === "registrations") return "التسجيل الجديد موقوف مؤقتاً — جرّب تاني بعد شوية / New registrations are paused for now — please try again later";
  const d = featureDef(key);
  return d ? `${d.label_ar}: موقوفة مؤقتاً / ${d.label_en}: paused for now` : "الخدمة دي موقوفة مؤقتاً / this service is paused for now";
}

/* ---------- the stored value ---------- */
/* cc_settings.v → {values, changed}: only known keys, only booleans; the plain form {key: bool} is read too */
export function parseStore(s) {
  let o = null; try { o = JSON.parse(String(s == null ? "" : s)); } catch (e) { o = null; }
  const values = {}, changed = {};
  if (!o || typeof o !== "object" || Array.isArray(o)) return { values, changed };
  const src = o.values && typeof o.values === "object" && !Array.isArray(o.values) ? o.values : o;
  for (const k of FEATURE_KEYS) if (typeof src[k] === "boolean") values[k] = src[k];
  const ch = o.changed && typeof o.changed === "object" && !Array.isArray(o.changed) ? o.changed : {};
  for (const k of FEATURE_KEYS) { const c = ch[k]; if (c && typeof c === "object") changed[k] = { at: String(c.at || "").slice(0, 40), by: String(c.by || "").slice(0, 254) }; }
  return { values, changed };
}
export const storeJson = (values, changed) => {
  const v = {}, c = {};
  for (const k of FEATURE_KEYS) { if (typeof values[k] === "boolean") v[k] = values[k]; if (changed && changed[k]) c[k] = { at: String(changed[k].at || ""), by: String(changed[k].by || "") }; }
  return JSON.stringify({ v: 1, values: v, changed: c });
};

const EMPTY = Object.freeze({ loaded: false, values: Object.freeze({}), changed: Object.freeze({}), updated_at: "", updated_by: "" });
const MEMO = new WeakMap(); // env.DB → {at, v}
const dbOf = env => (env && env.DB && typeof env.DB.prepare === "function" ? env.DB : null);
const noTable = e => /no such table/i.test(String((e && e.message) || e));
async function readStore(db) {
  // scope 'system' only: a 'custom' row of the same name (acc-plans.js reserves the name now) never counts
  const r = await db.prepare("SELECT v, updated_at, updated_by FROM cc_settings WHERE k = ? AND scope = 'system'").bind(FEATURES_KEY).first();
  if (!r) return { ...EMPTY, loaded: true };
  const p = parseStore(r.v);
  return { loaded: true, values: Object.freeze(p.values), changed: Object.freeze(p.changed), updated_at: String(r.updated_at || ""), updated_by: String(r.updated_by || "") };
}
/* → the view (never throws); memo 30 s per database; `fresh` re-reads (after a write, the crons' and WhatsApp's last checks) */
export async function loadFeatures(env, { fresh = false } = {}) {
  const db = dbOf(env); if (!db) return EMPTY;
  const hit = MEMO.get(db);
  if (!fresh && hit && Date.now() - hit.at < FLAGS_MEMO_MS) return hit.v;
  try { const v = Object.freeze(await readStore(db)); MEMO.set(db, { at: Date.now(), v }); return v; }
  catch (e) {
    if (noTable(e)) { const v = Object.freeze({ ...EMPTY, loaded: true }); MEMO.set(db, { at: Date.now(), v }); return v; } // no 0006 tables: the defaults
    return hit ? hit.v : EMPTY; // a read error: the last good view (not refreshed: the next call tries again), else the defaults
  }
}
export const forgetFeatures = env => { const db = dbOf(env); if (db) MEMO.delete(db); };
/* the owner's choice of one feature in a view: the stored value, else the default (an unknown key → false) */
export function valueOf(view, key) {
  const d = featureDef(key); if (!d) return false;
  const v = view && view.values ? view.values[key] : undefined;
  return typeof v === "boolean" ? v : d.default;
}
export async function featureOn(env, key, opts) {
  const d = featureDef(key); if (!d) return false;
  try { return valueOf(await loadFeatures(env, opts), key); } catch (e) { return d.default; }
}
/* sync — from the last loaded view (EMPTY = the defaults before ccBoot loaded it for this database) */
export function featureSync(env, key) {
  const db = dbOf(env), hit = db && MEMO.get(db);
  return valueOf(hit ? hit.v : EMPTY, key);
}

/* ---------- locks & what a row still waits for (the panel and the PUT guard; enforcement of the keys stays where it was) ---------- */
const NONE = Object.freeze({ locked: null, needs: null, ready: true });
const dryEnvOn = env => { const v = String(env && env.WA_DRY_RUN != null ? env.WA_DRY_RUN : "").trim(); return v !== "" && v !== "0"; };
/* → {locked: null | {code, ar, en}, needs: null | {code, ar, en}, ready} — never throws, never returns a value of a key */
export async function stateOf(env, d) {
  try {
    if (d.key === "whatsapp_send") {
      const v = await loadServiceKeys(env);
      if (!respondioToken(env)) return { locked: T("no_token", "مقفول: مفيش توكن respond.io لسه — حطّه واختبره في «مفاتيح الخدمات»", "Locked: no respond.io token yet — save and test it in «Service keys»"), needs: null, ready: false };
      if (dryEnvOn(env)) return { locked: T("dry_run_env", "مقفول من إعدادات الـ Worker (WA_DRY_RUN = 1) — محتاج نشر جديد بـ 0", "Locked by the Worker setting WA_DRY_RUN = 1 — a new deploy with 0 is needed"), needs: null, ready: false };
      if (!v.wa_test_ok_at) return { locked: T("token_test_required", d.lock_rule_ar, d.lock_rule_en), needs: null, ready: false };
      if (!v.wa_live) return { locked: null, needs: T("switch_off", "مستني زرار «تشغيل إرسال واتساب الحقيقي» في «مفاتيح الخدمات» (بعد رسالة التجربة)", "Waiting for «switch real WhatsApp sending on» in «Service keys» (after the test message)"), ready: false };
      return NONE;
    }
    if (d.key === "bassem_web_search" || d.key === "janna_web_search") {
      const c = await webSearchConfig(env), J = d.key === "janna_web_search";
      if (!c.key) return { locked: c.reason === "key_unreadable" || c.janna_reason === "key_unreadable" ? T("key_unreadable", "مقفول: مفتاح بحث الإنترنت المحفوظ مش مقروء — دخّله تاني في «مفاتيح الخدمات»", "Locked: the saved web-search key cannot be read — enter it again in «Service keys»") : T("no_key", d.lock_rule_ar, d.lock_rule_en), needs: null, ready: false };
      if (!(J ? c.janna_secret : c.tool_secret)) return { locked: J ? T("no_tool_secret", "مقفول لحد ما تدوس «🔗 وصّل البحث بجنة وباسم» في «مفاتيح الخدمات» (بيعمل «سر أدوات جنة»)", "Locked until «🔗 Connect web search to Janna and Bassem» is pressed in «Service keys» (it makes «Janna's tool secret»)")
        : T("no_tool_secret", "مقفول لحد ما يتحط «سر أدوات باسم» في «مفاتيح الخدمات»", "Locked until «Bassem's tool secret» is saved in «Service keys»"), needs: null, ready: false };
      if (!c.provider) return { locked: null, needs: T("no_provider", "اختار مزود البحث (Tavily / Serper / Brave) في «مفاتيح الخدمات»", "Choose the search provider (Tavily / Serper / Brave) in «Service keys»"), ready: false };
      if (c.cap <= 0) return { locked: null, needs: T("cap_zero", "الحد اليومي للبحث = 0 في «مفاتيح الخدمات»", "The daily search cap is 0 in «Service keys»"), ready: false };
      if (J && c.cap_janna <= 0) return { locked: null, needs: T("cap_janna_zero", "حد جنة اليومي = 0 في «مفاتيح الخدمات»", "Janna's daily share is 0 in «Service keys»"), ready: false };
      if (!(await connectedOf(env))[J ? "janna" : "bassem"]) return { locked: null, needs: T("not_connected", "دوس «🔗 وصّل البحث بجنة وباسم» في «مفاتيح الخدمات»", "Press «🔗 Connect web search to Janna and Bassem» in «Service keys»"), ready: false };
      return NONE;
    }
    // the server's search for the member himself (member-web.js): only the search key, provider and cap (no tool secret: not a tool)
    if (d.key === "bassem_member_web") {
      const c = await webSearchConfig(env);
      if (!c.key) return { locked: c.reason === "key_unreadable" || c.janna_reason === "key_unreadable" ? T("key_unreadable", "مقفول: مفتاح بحث الإنترنت المحفوظ مش مقروء — دخّله تاني في «مفاتيح الخدمات»", "Locked: the saved web-search key cannot be read — enter it again in «Service keys»") : T("no_key", d.lock_rule_ar, d.lock_rule_en), needs: null, ready: false };
      if (!c.provider) return { locked: null, needs: T("no_provider", "اختار مزود البحث (Tavily / Serper / Brave) في «مفاتيح الخدمات»", "Choose the search provider (Tavily / Serper / Brave) in «Service keys»"), ready: false };
      if (c.cap <= 0) return { locked: null, needs: T("cap_zero", "الحد اليومي للبحث = 0 في «مفاتيح الخدمات»", "The daily search cap is 0 in «Service keys»"), ready: false };
      return NONE;
    }
    // 📎 photos: the Worker's Workers AI binding ([ai] in worker/wrangler.toml) — without it nothing can read a photo
    if (d.key === "chat_photos") return env && env.AI && typeof env.AI.run === "function" ? NONE : { locked: T("no_ai", d.lock_rule_ar, d.lock_rule_en), needs: null, ready: false };
    // «بحث وكتابة عميقة»: the AI binding, the Workflow binding (wrangler.toml [[workflows]] RESEARCH) and migration 0014 — all three
    if (d.key === "research_bassem") {
      if (!(env && env.AI && typeof env.AI.run === "function")) return { locked: T("no_ai", "مقفول: الـ Worker لسه مالوش ربط بالذكاء الاصطناعي (AI)", "Locked: the Worker has no AI binding yet"), needs: null, ready: false };
      if (!(env.RESEARCH && typeof env.RESEARCH.create === "function")) return { locked: T("no_runner", "مقفول: ربط البحث الأعمق (Workflow «migate-research») لسه مش في الـ Worker — بيتضاف بنشر بعد تأكيد صلاحية التوكن", "Locked: the research Workflow binding («migate-research») is not on the Worker yet — it comes with a deploy once the token permission is confirmed"), needs: null, ready: false };
      if (!(await researchStoreOn(env))) return { locked: T("migration_needed", "مقفول لحد ما ملف قاعدة البيانات 0014_research.sql يتشغّل (GitHub ← Actions ← d1-migrate)", "Locked until the database file 0014_research.sql is applied (GitHub → Actions → d1-migrate)"), needs: null, ready: false };
      return NONE;
    }
    if (d.key === "member_daily_report" || d.key === "request_teasers" || d.key === "owner_daily_report" || d.key === "inbox_auto_reply") return (await mailStoreOn(env)) ? NONE : { locked: T("migration_needed", d.lock_rule_ar, d.lock_rule_en), needs: null, ready: false };
    if (d.key === "consult_tool") {
      if (!(await consultStoreOn(env))) return { locked: T("migration_needed", "مقفول لحد ما ملف قاعدة البيانات 0022_consult.sql يتشغّل (GitHub ← Actions ← d1-migrate)", "Locked until the database file 0022_consult.sql is applied (GitHub → Actions → d1-migrate)"), needs: null, ready: false };
      const k = await consultKey(env);
      if (!k.key) return { locked: k.set ? T("key_unreadable", "مقفول: مفتاح Anthropic المحفوظ مش مقروء — دخّله تاني في «مفاتيح الخدمات»", "Locked: the saved Anthropic key cannot be read — enter it again in «Service keys»") : T("no_key", "مقفول لحد ما مفتاح Anthropic يتحفظ في «مفاتيح الخدمات»", "Locked until the Anthropic key is saved in «Service keys»"), needs: null, ready: false };
      return NONE;
    }
    if (d.key === "opp_matching") return (await oppStoreOn(env)) ? NONE : { locked: T("migration_needed", d.lock_rule_ar, d.lock_rule_en), needs: null, ready: false };
    if (d.key === "web_leads" || d.key === "web_leads_public" || d.key === "web_leads_lookup") return (await leadsStoreOn(env)) ? NONE : { locked: T("migration_needed", d.lock_rule_ar, d.lock_rule_en), needs: null, ready: false };
    // the daily calls report (calls-report.js): an e-mail route (the e-mail center's config, RESEND_API_KEY or the SEND_EMAIL binding) and a recipient
    if (d.key === "calls_report") {
      if (!mailReady(env)) return { locked: T("no_route", "مقفول: مفيش طريقة إرسال إيميل شغّالة — شغّلها من «البريد»", "Locked: no working e-mail route — set it up in «E-mail»"), needs: null, ready: false };
      if (!(await callsReportTo(env)).length) return { locked: T("no_recipient", "مقفول: مفيش مستلم للتقرير — حطّه في «المطوّر» ← «تقرير المكالمات»", "Locked: the report has no recipient — set one in «Developer» → «Calls report»"), needs: null, ready: false };
      return NONE;
    }
    // the copy-attempt alerts (guard.js): an e-mail route — the attempts are recorded either way (featureOn ignores locks)
    if (d.key === "site_guard_alerts") return mailReady(env) ? NONE : { locked: T("no_route", "مقفول: مفيش طريقة إرسال إيميل شغّالة — شغّلها من «البريد»", "Locked: no working e-mail route — set it up in «E-mail»"), needs: null, ready: false };
    // the app's store rows: the deletion requests need their table (migration 0010); the reviewer sign-in needs its address + code, unexpired
    if (d.key === "account_delete" || d.key === "visitor_erase_request") {
      return (await deleteStoreOn(env)) ? NONE : { locked: T("migration_needed", d.lock_rule_ar, d.lock_rule_en), needs: null, ready: false };
    }
    if (d.key === "store_review_signin") {
      const r = await readReview(env);
      if (!r) return { locked: T("no_review_account", d.lock_rule_ar, d.lock_rule_en), needs: null, ready: false };
      if (!r.live) return { locked: T("review_expired", "مقفول: مدة إيميل المراجعة والكود خلصت — حطّهم تاني بمدة جديدة (30 يوم بالكتير)", "Locked: the review address and code have expired — save them again with a new period (30 days at most)"), needs: null, ready: false };
      return NONE;
    }
  } catch (e) { return { locked: T("state_unknown", "مش قادرين نتأكد من المفاتيح دلوقتي", "The keys cannot be checked right now"), needs: null, ready: false }; }
  return NONE;
}

/* ---------- the app's store rows: what their locks read (leaf helpers; review-signin.js and delete-requests.js use the same) ---------- */
/* migration 0010 (cc_delete_requests) applied? A table that exists stays known for the isolate; a missing one is asked again after 60 s */
const DEL_MEMO = new WeakMap(); // env.DB → {ok, at}
export async function deleteStoreOn(env) {
  const db = dbOf(env); if (!db) return false;
  const m = DEL_MEMO.get(db); if (m && (m.ok || Date.now() - m.at < 60000)) return m.ok;
  let ok = false; try { await db.prepare("SELECT 1 AS x FROM cc_delete_requests LIMIT 1").first(); ok = true; } catch (e) { ok = false; }
  DEL_MEMO.set(db, { ok, at: Date.now() }); return ok;
}
/* migration 0012 (web_leads, the data desk's «🌐 فرص من الإنترنت») applied? the same memo rule (web-leads.js reads it from here) */
const LEADS_MEMO = new WeakMap(); // env.DB → {ok, at}
export async function leadsStoreOn(env) {
  const db = dbOf(env); if (!db) return false;
  const m = LEADS_MEMO.get(db); if (m && (m.ok || Date.now() - m.at < 60000)) return m.ok;
  let ok = false; try { await db.prepare("SELECT 1 AS x FROM web_leads LIMIT 1").first(); ok = true; } catch (e) { ok = false; }
  LEADS_MEMO.set(db, { ok, at: Date.now() }); return ok;
}
export const forgetLeadsStore = env => { const db = dbOf(env); if (db) LEADS_MEMO.delete(db); };
/* migration 0015 (mail_sends, the owner's 2026-11-28 mail decisions) applied? the same memo rule */
const MAIL_MEMO = new WeakMap(); // env.DB → {ok, at}
export async function mailStoreOn(env) {
  const db = dbOf(env); if (!db) return false;
  const m = MAIL_MEMO.get(db); if (m && (m.ok || Date.now() - m.at < 60000)) return m.ok;
  let ok = false; try { await db.prepare("SELECT 1 AS x FROM mail_sends LIMIT 1").first(); ok = true; } catch (e) { ok = false; }
  MAIL_MEMO.set(db, { ok, at: Date.now() }); return ok;
}
/* migration 0014 (research_jobs, «بحث وكتابة عميقة») applied? the same memo rule */
const RESEARCH_MEMO = new WeakMap(); // env.DB → {ok, at}
export async function researchStoreOn(env) {
  const db = dbOf(env); if (!db) return false;
  const m = RESEARCH_MEMO.get(db); if (m && (m.ok || Date.now() - m.at < 60000)) return m.ok;
  let ok = false; try { await db.prepare("SELECT 1 AS x FROM research_jobs LIMIT 1").first(); ok = true; } catch (e) { ok = false; }
  RESEARCH_MEMO.set(db, { ok, at: Date.now() }); return ok;
}
/* migration 0022 (consult_jobs, «استشارات») applied? the same memo rule */
const CONSULT_MEMO = new WeakMap(); // env.DB → {ok, at}
export async function consultStoreOn(env) {
  const db = dbOf(env); if (!db) return false;
  const m = CONSULT_MEMO.get(db); if (m && (m.ok || Date.now() - m.at < 60000)) return m.ok;
  let ok = false; try { await db.prepare("SELECT 1 AS x FROM consult_jobs LIMIT 1").first(); ok = true; } catch (e) { ok = false; }
  CONSULT_MEMO.set(db, { ok, at: Date.now() }); return ok;
}
/* migration 0016 (opp_matches, «فرص مناسبة لمصنعك») applied? the same memo rule (matching-opps.js reads it from here) */
const OPP_MEMO = new WeakMap(); // env.DB → {ok, at}
export async function oppStoreOn(env) {
  const db = dbOf(env); if (!db) return false;
  const m = OPP_MEMO.get(db); if (m && (m.ok || Date.now() - m.at < 60000)) return m.ok;
  let ok = false; try { await db.prepare("SELECT 1 AS x FROM opp_matches LIMIT 1").first(); await db.prepare("SELECT 1 AS x FROM opp_cursors LIMIT 1").first(); ok = true; } catch (e) { ok = false; }
  OPP_MEMO.set(db, { ok, at: Date.now() }); return ok;
}
export const forgetOppStore = env => { const db = dbOf(env); if (db) OPP_MEMO.delete(db); };
/* «🔗 وصّل البحث بجنة وباسم»: are the web tools on the personas? (cc_settings websearch.connect, written by acc-wsconnect.js: v2
   {connected: {bassem, janna}}; a v1 state = Bassem's search alone, without the hunt → not connected) — display only (the needs) */
export async function connectedOf(env) {
  const db = dbOf(env); if (!db) return { bassem: false, janna: false };
  try {
    const r = await db.prepare("SELECT v FROM cc_settings WHERE k = 'websearch.connect' AND scope = 'system'").first();
    const o = r ? JSON.parse(String(r.v || "")) : null, c = o && o.v === 2 && o.connected && typeof o.connected === "object" ? o.connected : {};
    return { bassem: c.bassem === true, janna: c.janna === true };
  } catch (e) { return { bassem: false, janna: false }; }
}
/* «دخول مراجعي المتاجر»: cc_settings k = REVIEW_KEY (scope 'system'; dev.* is reserved for the owner's /dev API, acc-plans.js RESERVED):
   {v:1, email, code_hash (HMAC of the code with CONFIG_SECRET — never the code), until (ISO, ≤ 30 days after it was set), by, at}.
   → null (nothing saved / unreadable) | {email, code_hash, until, by, at, live: until is still ahead} — never throws */
export const REVIEW_KEY = "dev.review_signin", REVIEW_MAX_DAYS = 30;
export async function readReview(env) {
  const db = dbOf(env); if (!db) return null;
  try {
    const r = await db.prepare("SELECT v FROM cc_settings WHERE k = ? AND scope = 'system'").bind(REVIEW_KEY).first();
    const o = r ? JSON.parse(String(r.v || "")) : null;
    if (!o || typeof o !== "object" || typeof o.email !== "string" || !o.email || typeof o.code_hash !== "string" || !/^[A-Za-z0-9_-]{20,128}$/.test(o.code_hash)) return null;
    const until = String(o.until || ""), t = Date.parse(until);
    return { email: o.email, code_hash: o.code_hash, until, by: String(o.by || ""), at: String(o.at || ""), live: t > Date.now() };
  } catch (e) { return null; }
}

/* «تقرير المكالمات اليومي» (calls-report.js): cc_settings k = CALLS_REPORT_KEY (scope 'system'; dev.* is reserved for the owner's /dev API) —
   the recipients the owner saved (JSON `to`, ≤ 5), else the platform's own mailboxes TEAM_EMAIL + ADMIN_EMAILS (common.js adminEmails).
   → [addresses] (lower case) — never throws */
export const CALLS_REPORT_KEY = "dev.calls_report";
const MAIL_RX = /^[^\s@<>()",;:\\[\]]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,62}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,62}[A-Za-z0-9])?)+$/; // advisor.js isEmail
const mailOk = e => typeof e === "string" && e.length <= 254 && MAIL_RX.test(e);
export async function callsReportTo(env) {
  const db = dbOf(env); let to = [];
  if (db) try { const r = await db.prepare("SELECT v FROM cc_settings WHERE k = ? AND scope = 'system'").bind(CALLS_REPORT_KEY).first(); const o = r ? JSON.parse(String(r.v || "")) : null; if (o && Array.isArray(o.to)) to = o.to.map(x => String(x || "").trim().toLowerCase()).filter(mailOk).slice(0, 5); } catch (e) { to = []; }
  if (to.length) return to;
  return [...new Set([String((env && env.TEAM_EMAIL) || ""), ...String((env && env.ADMIN_EMAILS) || "").split(/[\s,;]+/)].map(x => x.replace(/[\r\n\t]+/g, " ").trim().slice(0, 254).toLowerCase()).filter(mailOk))];
}

/* ---------- the views ---------- */
/* the panel (owner): every row with its value, effective state, lock and what it waits for */
export async function featuresView(env, { fresh = true } = {}) {
  const view = await loadFeatures(env, { fresh });
  const features = [];
  for (const d of FEATURES) {
    const st = await stateOf(env, d), value = valueOf(view, d.key), ch = view.changed[d.key] || null;
    features.push({ key: d.key, label_ar: d.label_ar, label_en: d.label_en, desc_ar: d.desc_ar, desc_en: d.desc_en, default: d.default, scope: d.scope,
      value, overridden: typeof view.values[d.key] === "boolean", effective: !!(value && !st.locked && st.ready), locked: st.locked, needs: value && !st.locked ? st.needs : null,
      ...(d.lock_rule_ar ? { lock_rule_ar: d.lock_rule_ar, lock_rule_en: d.lock_rule_en } : {}),
      enforced_by: [...d.enforced_by], updated_at: ch ? ch.at : "", updated_by: ch ? ch.by : "" });
  }
  return { features, policies: POLICIES.map(p => ({ ...p })), updated_at: view.updated_at, updated_by: view.updated_by, public: { path: "/api/settings", field: "features" } };
}
/* the site (GET /api/settings): scope client | both, effective values only — no server row, no lock text, no key state */
export async function publicFeatures(env) {
  const view = await loadFeatures(env), features = {};
  for (const d of FEATURES) {
    if (d.scope === "server") continue;
    const st = await stateOf(env, d);
    features[d.key] = !!(valueOf(view, d.key) && !st.locked && st.ready);
  }
  return { features, features_v: view.updated_at || "" };
}
