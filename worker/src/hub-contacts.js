/* hub-contacts.js — the company's phones, WhatsApp numbers and e-mails typed on the team's SEO hub (gcctendersgate.org/seo-hub)
   go to that company's profile on «لوحة بروفايلات الشركات» (owner 2026-12-19: «اه»), and data/pf-box.js shows them in «تواصل مع الشركة»
   at runtime — never in the page's HTML or JSON-LD (owner rule 2026-12-16, CLAUDE.md 2.5).
   Reachable ONLY through the Pages project's service binding (functions/_lib/seo-api.js PUT /api/seo/contacts, which checks the hub key
   or an admin / seo session): the hostname hubcontacts.binding.invalid has no route on the zone, so nothing on the internet reaches it.
   PUT {path, phones[], whatsapp[], emails[], by} → {ok, id, state, item} · only a «profiles» company page (/factories/<slug>-<8>/). */
import { audit } from "./acc-base.js";

export const HUB_HOST = "hubcontacts.binding.invalid";
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const list = (v, n) => (Array.isArray(v) ? v : typeof v === "string" ? v.split(/[\n,،;]+/) : []).map(x => String(x == null ? "" : x).trim()).filter(Boolean).slice(0, n);

export function profileIdOf(path) {
  let p = String(path || "");
  try { p = decodeURIComponent(p); } catch (e) { /* keep */ }
  const m = /^(?:\/en)?\/factories\/[^/]*-([a-z0-9]{8})\/?$/.exec(p.normalize("NFC"));
  return m ? "c-" + m[1] : "";
}

export async function handleHubContacts(req, env, CC) {
  if (new URL(req.url).hostname !== HUB_HOST) return J({ error: "not found", code: "not_found" }, 404);
  if (req.method !== "PUT") return J({ error: "method not allowed", code: "method" }, 405);
  let b; try { b = await req.json(); } catch (e) { return J({ error: "bad json", code: "bad_json" }, 400); }
  const id = profileIdOf(b && b.path);
  if (!id) return J({ error: "الأرقام والإيميلات بتتحفظ لصفحات الشركات بس (/factories/…) / contacts are saved for company pages only", code: "not_company" }, 422);
  const row = env.DB ? await env.DB.prepare("SELECT source, deleted FROM cc_content WHERE id = ? AND coll = 'fac'").bind(id).first() : null;
  if (!row || row.deleted || row.source !== "profiles")
    return J({ error: "الشركة دي مش من لوحة بروفايلات الشركات — ضيفها هناك الأول وبعدين احفظ أرقامها / this company is not on the profiles board", code: "not_profile" }, 404);
  const by = String((b && b.by) || "").trim().toLowerCase().slice(0, 120) || "seo-hub";
  const actor = { actor_id: "seo-hub", actor_email: "seo-hub:" + by, actor_role: "seo" };
  const auditFn = (action, type, tid, before, after, summary) => audit(env, { ...actor, action, target_type: type, target_id: tid, before, after, summary: "لوحة SEO — " + summary, ip_hash: "" });
  const item = { phones: list(b.phones, 5), whatsapp: list(b.whatsapp, 3), emails: list(b.emails, 5) };
  try {
    const r = await CC.content.profileSave(env, item, { id, by: "seo-hub@madeinegyptgate.com", any: true, audit: auditFn, CC });
    return J({ ok: true, id: r.id, state: r.state, phones: r.item.phones || [], whatsapp: r.item.whatsapp || [], emails: r.item.emails || [] });
  } catch (e) {
    return J({ error: (e && e.message) || "error", code: (e && e.code) || "server", errors: e && e.extra && e.extra.errors }, (e && e.status) || 500);
  }
}
