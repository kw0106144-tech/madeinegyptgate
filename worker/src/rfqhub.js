// POST /api/inquiries/hub?action=<list|health> — read-only feed of the buyer requests (inquiries, kind rfq / basket) for the operator's
// central RFQ Desk (rfq.elhousenigroup.com). Owner decision 2026-12-04: «اعملي داش بورد خاصه ب rfqs … مربوطه بي كل المنصات … وضيف عليها
// كمان made in كلها». The Desk calls it every few minutes with the header X-Hub-Key; only the SHA-256 of that key lives here (the key is
// on the Desk's server, never in this repository). Nothing is written: routing, quotes, orders and reminders of inquiries.js are untouched.
// It rides the existing /api/inquiries* route (worker/wrangler.toml), so no new route.
import { safeEq } from "./common.js";
import { tenderAction } from "./tenderdesk.js";

export const HUB_KEY_SHA256 = "0dd4e3f0a556428af6dc1a2045e3f32fe1d2726cea4f3daf494497b7adc2e71c";
export const isHubPath = p => /^\/api\/inquiries\/hub\/?$/.test(p);
const H = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const out = (status, body) => new Response(JSON.stringify(body), { status, headers: H });
const enc = new TextEncoder();
async function sha256(s) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(String(s))))].map(b => b.toString(16).padStart(2, "0")).join(""); }
const s = (v, max) => String(v == null ? "" : v).slice(0, max || 5000);
const jp = (t, d) => { try { const v = JSON.parse(t || ""); return v && typeof v === "object" ? v : d; } catch (e) { return d; } };

export async function handleRfqHub(req, env, keySha = HUB_KEY_SHA256) {
  if (req.method !== "POST") return out(405, { ok: false, error: "method" });
  const key = req.headers.get("X-Hub-Key") || "";
  if (!key || !safeEq(await sha256(key), keySha)) return out(403, { ok: false, error: "key" });
  const action = new URL(req.url).searchParams.get("action") || "";
  if (action === "health") return out(200, { ok: true });
  /* the Tender Desk (worker/src/tenderdesk.js): the platform's tenders and the «طلب مناقصة محددة» requests */
  if (/^t(meta|list|get|save|hide|reqs)$/.test(action)) {
    if (!env.DB) return out(503, { ok: false, error: "db_off" });
    let b = {}; try { b = await req.json(); } catch (e) { b = {}; }
    try { return out(200, await tenderAction(action, b && typeof b === "object" ? b : {}, env, req.headers.get("X-Hub-User") || "desk")); }
    catch (e) {
      if (e && e.status && e.code) return out(200, { ok: false, error: e.code, field: (e.errors && e.errors[0] && e.errors[0].field) || (e.extra && e.extra.field) || "", msg: String(e.message || "").slice(0, 200) });
      if (/no such table/i.test(String(e && e.message))) return out(503, { ok: false, error: "db_off" });
      console.error("tenderdesk", action, e && e.message);
      return out(500, { ok: false, error: "error" });
    }
  }
  if (action !== "list") return out(200, { ok: false, error: "not_supported" });
  if (!env.DB) return out(503, { ok: false, error: "db_off" });
  try {
    const { results } = await env.DB.prepare("SELECT ref, kind, status, name, company, email, phone, message, payload_json, items_json, sector, governorate, lang, created_at FROM inquiries WHERE kind IN ('rfq', 'basket') ORDER BY created_at DESC LIMIT 500").all();
    const subs = (results || []).map(x => {
      const p = jp(x.payload_json, {}), items = Array.isArray(jp(x.items_json, [])) ? jp(x.items_json, []) : [];
      let details = s(x.message);
      if (items.length) details += (details ? "\n\n" : "") + items.map((it, i) => (i + 1) + ". " + s(it.name || it.product, 200) + (it.qty != null && it.qty !== "" ? " — " + s(it.qty, 40) + (it.unit ? " " + s(it.unit, 30) : "") : "") + (it.specs ? " — " + s(it.specs, 500) : "") + (it.delivery ? " (" + s(it.delivery, 40) + ")" : "")).join("\n");
      const title = s(p.product || p.title, 200) || (x.kind === "basket" ? "طلب سلة منتجات" : "طلب عرض سعر");
      return { id: x.ref, at: x.created_at, lang: x.lang, status: x.status,
        f: { name: s(x.name, 120), company: s(x.company, 160), email: s(x.email, 254), phone: s(x.phone, 30), rtitle: title, product: title, details,
          qty: s(p.qty || p.quantity, 80), location: [s(p.city, 100), s(x.governorate, 40)].filter(Boolean).join(" · "), sector: s(x.sector || p.sector, 100),
          deadline: /^\d{4}-\d{2}-\d{2}$/.test(s(p.deadline, 20)) ? s(p.deadline, 10) : "" },
        files: [] };
    });
    return out(200, { ok: true, subs, desk: [], quotes: [], hold: true });
  } catch (e) {
    if (/no such table/i.test(String(e && e.message))) return out(503, { ok: false, error: "db_off" });
    console.error("rfqhub list", e && e.message);
    return out(500, { ok: false, error: "error" });
  }
}
