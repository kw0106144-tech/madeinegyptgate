/* ONE rule for «open» (owner decision 2026-11-29): a tender, an RFQ or a buyer request is OPEN only while its closing date is STRICTLY
   AFTER today's date in Egypt — a notice that closes today is CLOSED, everywhere. The closing date is a calendar day (YYYY-MM-DD) and
   «today» is the Cairo day (common.js cairoDay: Africa/Cairo with its summer time), never the visitor's or the server's own zone.
   Every reader of the Worker asks this module: Janna's / Bassem's lookup (index.js tenderStatus, at request time) and item details
   (janna-item.js), the opportunities found outside (web-public.js), the research desk (research-render.js), the «ابعتلي» mail packs
   (notify-items.js), the members' daily report and the owner's report (daily-mail.js), the matching engine and its notices
   (matching-opps.js), the data desk's import (acc-import.js) and the teaser's closing date (teasers.js). The pages use the same rule in
   the browser (site.py MIGOPEN / MIGLEFT, the generated pages' refresh script in seo_build.part.py) and the build in Python
   (seo_build.part.py tender status, tools/daily_media/merge.py); the intel centre has its own copy (worker-intel/src/util.js
   deadlineStatus). worker/test/open-rule.test.mjs holds them together. Pure functions: no storage, no network. */
import { cairoDay } from "./common.js";
const ISO = /^(\d{4})-(\d{2})-(\d{2})/;
export const SOON_DAYS = 7;                                   // «تنتهي قريباً»: the last 7 open days

/* today's calendar day in Egypt */
export const localDay = (nowMs = Date.now()) => cairoDay(nowMs);
/* the closing day of a value ("2026-12-01", "2026-12-01T10:00:00Z" → "2026-12-01"); "" when it names no day */
export const closingDay = v => { const m = ISO.exec(String(v == null ? "" : v).trim()); return m ? m[0] : ""; };
/* calendar days from today to the closing day (0 = it closes today, negative = past); null without a date */
export function daysLeft(deadline, nowMs = Date.now()) {
  const m = ISO.exec(String(deadline == null ? "" : deadline).trim()); if (!m) return null;
  const d = localDay(nowMs).split("-").map(Number);
  return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(d[0], d[1] - 1, d[2])) / 864e5);
}
/* THE rule: open = a closing date strictly after today (a notice without a date is not «open»: its status is unknown) */
export const isOpen = (deadline, nowMs = Date.now()) => { const c = closingDay(deadline); return !!c && c > localDay(nowMs); };
/* closed = it has a closing date and that day is today or earlier */
export const isClosed = (deadline, nowMs = Date.now()) => { const c = closingDay(deadline); return !!c && c <= localDay(nowMs); };
/* "open" | "closing_soon" (open, at most SOON_DAYS days left) | "closed" | "unknown" (no date) */
export function statusOf(deadline, nowMs = Date.now()) {
  const n = daysLeft(deadline, nowMs);
  return n === null ? "unknown" : n <= 0 ? "closed" : n <= SOON_DAYS ? "closing_soon" : "open";
}
/* a list's item that has no closing date may still be listed (its status is unknown); one with a date only while it is open */
export const openOrUndated = (deadline, nowMs = Date.now()) => !isClosed(deadline, nowMs);
/* the last day a notice is open: the day before its closing date ("" without a date) */
export const lastOpenDay = deadline => { const c = closingDay(deadline); return c ? new Date(Date.parse(c + "T00:00:00Z") - 864e5).toISOString().slice(0, 10) : ""; };

/* Retail offers (owner 2026-11-29: an ended offer is never listed or offered): an offer is current THROUGH its valid_to (its last day);
   one without an end date counts as current for OFFER_DAYS after it was checked — the generated pages' rule (seo/config.json
   offer_default_days, seo_build.part.py) and the pages' (site.py EARLY_JS MIGOFFEROK). today = "YYYY-MM-DD" in Cairo. */
export const OFFER_DAYS = 14;
export function offerEnd(validTo, checked) {
  const v = closingDay(validTo); if (v) return v;
  const c = closingDay(checked); return c ? new Date(Date.parse(c + "T12:00:00Z") + OFFER_DAYS * 864e5).toISOString().slice(0, 10) : "";
}
export const offerCurrent = (validTo, checked, today = localDay()) => { const e = offerEnd(validTo, checked); return !e || e >= today; };
