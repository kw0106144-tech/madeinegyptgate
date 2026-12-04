/* ONE rule for «open» (owner decision 2026-12-04 «مفتوحة لاخر يومها», replacing the 2026-11-29 «closes today = closed»): a tender, an
   RFQ, a buyer request or a retail offer is OPEN THROUGH its closing date — open until the end of that day in Egypt, closed from the
   next day. The closing date is a calendar day (YYYY-MM-DD) and «today» is the Cairo day (common.js cairoDay: Africa/Cairo with its
   summer time), never the visitor's or the server's own zone.
   Every reader of the Worker asks this module: Janna's / Bassem's lookup (index.js tenderStatus, at request time) and item details
   (janna-item.js), the opportunities found outside (web-public.js), the research desk (research-render.js), the «ابعتلي» mail packs
   (notify-items.js), the members' daily report and the owner's report (daily-mail.js), the matching engine and its notices
   (matching-opps.js), the data desk's import (acc-import.js) and the teaser's closing date (teasers.js). The pages use the same rule in
   the browser (site.py MIGOPEN / MIGLEFT, the generated pages' refresh script in seo_build.part.py) and the build in Python
   (seo_build.part.py tender status, tools/daily_media/merge.py); the intel centre has its own copy (worker-intel/src/util.js
   statusFor). worker/test/owner-decisions-2026-11-29.test.mjs holds them together. Pure functions: no storage, no network. */
import { cairoDay } from "./common.js";
const ISO = /^(\d{4})-(\d{2})-(\d{2})/;
export const SOON_DAYS = 7;                                   // «تنتهي قريباً»: at most 7 days left (0 = its last day, today)

/* today's calendar day in Egypt */
export const localDay = (nowMs = Date.now()) => cairoDay(nowMs);
/* the closing day of a value ("2026-12-01", "2026-12-01T10:00:00Z" → "2026-12-01"); "" when it names no day */
export const closingDay = v => { const m = ISO.exec(String(v == null ? "" : v).trim()); return m ? m[0] : ""; };
/* calendar days from today to the closing day (0 = it closes today: still open, its last day; negative = closed); null without a date */
export function daysLeft(deadline, nowMs = Date.now()) {
  const m = ISO.exec(String(deadline == null ? "" : deadline).trim()); if (!m) return null;
  const d = localDay(nowMs).split("-").map(Number);
  return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(d[0], d[1] - 1, d[2])) / 864e5);
}
/* THE rule: open = a closing date today or later (open through its last day; a notice without a date is not «open»: its status is unknown) */
export const isOpen = (deadline, nowMs = Date.now()) => { const c = closingDay(deadline); return !!c && c >= localDay(nowMs); };
/* closed = it has a closing date and that day is before today */
export const isClosed = (deadline, nowMs = Date.now()) => { const c = closingDay(deadline); return !!c && c < localDay(nowMs); };
/* "open" | "closing_soon" (open, at most SOON_DAYS days left, today included) | "closed" | "unknown" (no date) */
export function statusOf(deadline, nowMs = Date.now()) {
  const n = daysLeft(deadline, nowMs);
  return n === null ? "unknown" : n < 0 ? "closed" : n <= SOON_DAYS ? "closing_soon" : "open";
}
/* a list's item that has no closing date may still be listed (its status is unknown); one with a date only while it is open */
export const openOrUndated = (deadline, nowMs = Date.now()) => !isClosed(deadline, nowMs);
/* the last day a notice is open: its closing date itself ("" without a date) */
export const lastOpenDay = deadline => closingDay(deadline);

/* Retail offers (owner 2026-11-29: an ended offer is never listed or offered): an offer is current THROUGH its valid_to (its last day);
   one without an end date counts as current for OFFER_DAYS after it was checked — the generated pages' rule (seo/config.json
   offer_default_days, seo_build.part.py) and the pages' (site.py EARLY_JS MIGOFFEROK). today = "YYYY-MM-DD" in Cairo. */
export const OFFER_DAYS = 14;
export function offerEnd(validTo, checked) {
  const v = closingDay(validTo); if (v) return v;
  const c = closingDay(checked); return c ? new Date(Date.parse(c + "T12:00:00Z") + OFFER_DAYS * 864e5).toISOString().slice(0, 10) : "";
}
export const offerCurrent = (validTo, checked, today = localDay()) => { const e = offerEnd(validTo, checked); return !e || e >= today; };
