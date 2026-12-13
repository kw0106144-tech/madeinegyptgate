/* «الدخول بالباسورد» for members (owner request 2026-12-13): when the platform team creates a member account in the Control Center it may
   give it a password. That member then signs in with e-mail + password OR with the e-mail code as before; a member without a password
   keeps the e-mail code only. Staff / admin accounts never get one (they always sign in with a code).

   - storage: table member_passwords (migration 0018), one row per member: PBKDF2-SHA256, 100,000 iterations, 16-byte random salt
     ("pbkdf2$<iter>$<salt b64url>$<hash b64url>"). The password itself is never stored, logged, echoed or audited.
   - POST /api/auth/password {email, password, turnstile?} → the same {token, expires_at, user, scope:"full"} as an e-mail code.
     Every refusal of a wrong address or password is the same 401 invalid_login (no hint whether the mailbox exists or has a password).
     Limits: 20 tries / 10 min per network, 10 wrong passwords / day per mailbox (counted before the compare), Turnstile when on.
     A password does not prove the mailbox: email_verified_at is not set and loose requests are not attached (only a code does that).
   - fail soft: until 0018 is applied the sign-in answers 503 password_off and the Control Center refuses to set one (503). */
import { json, err, readJson, bodyErr, line, now, emailKey, ipHash, rateOk, rateCount, isBlocked, human, membersByMailbox, b64url, unb64url, safeEq, isAdmin } from "./common.js";
import { paidRow, staffRow, issueSession } from "./auth.js";

export const PW_TABLE = "member_passwords";
const ITER = 100000, MIN = 8, MAX = 128, NET_10MIN = 20, FAILS_DAY = 10;
const te = new TextEncoder();
export const WRONG = "الإيميل أو الباسورد غلط. لو مالكش باسورد ادخل بكود على الإيميل. / Wrong e-mail or password. No password? Sign in with an e-mail code.";

export async function pwStoreOn(env) {
  if (!env || !env.DB) return false;
  try { await env.DB.prepare(`SELECT 1 AS x FROM ${PW_TABLE} LIMIT 1`).first(); return true; } catch (e) { return false; }
}
async function derive(pw, salt, iter) {
  const key = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256));
}
export async function hashPassword(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64url(salt)}$${b64url(await derive(pw, salt, ITER))}`;
}
export async function checkPassword(pw, stored) {
  const p = String(stored || "").split("$");
  if (p.length !== 4 || p[0] !== "pbkdf2") return false;
  const iter = parseInt(p[1], 10); if (!(iter >= 10000 && iter <= ITER)) return false;
  let salt; try { salt = unb64url(p[2]); } catch (e) { return false; }
  return safeEq(b64url(await derive(pw, salt, iter)), p[3]);
}
/* the rule for a password the team types: 8–128 characters, not only spaces, not the e-mail itself. Returns an error text or "" */
export function pwProblem(pw, email) {
  if (typeof pw !== "string") return "الباسورد لازم يكون نص / the password must be text";
  if (pw.length < MIN) return `الباسورد ${MIN} حروف على الأقل / at least ${MIN} characters`;
  if (pw.length > MAX) return `الباسورد ${MAX} حرف بالكتير / at most ${MAX} characters`;
  if (!pw.trim()) return "الباسورد مينفعش يكون مسافات بس / the password cannot be only spaces";
  if (email && pw.trim().toLowerCase() === String(email).toLowerCase()) return "الباسورد مينفعش يكون هو الإيميل / the password cannot be the e-mail";
  return "";
}
/* statements for the Control Center (the caller batches them with its audit row) */
export async function setPasswordStmt(env, memberId, pw, by) {
  const t = now();
  return env.DB.prepare(`INSERT INTO ${PW_TABLE} (member_id, hash, set_by, set_at) VALUES (?, ?, ?, ?) ON CONFLICT(member_id) DO UPDATE SET hash = excluded.hash, set_by = excluded.set_by, set_at = excluded.set_at`)
    .bind(memberId, await hashPassword(pw), line(by || "", 120), t);
}
export const clearPasswordStmt = (env, memberId) => env.DB.prepare(`DELETE FROM ${PW_TABLE} WHERE member_id = ?`).bind(memberId);
/* {set, set_at} for one member; {} when the table is missing */
export async function passwordInfo(env, memberId) {
  if (!(await pwStoreOn(env))) return { available: false, set: false, set_at: "" };
  const r = await env.DB.prepare(`SELECT set_at FROM ${PW_TABLE} WHERE member_id = ?`).bind(memberId).first();
  return { available: true, set: !!r, set_at: (r && r.set_at) || "" };
}
/* the member ids (of a list) that have a password — for the members table */
export async function withPassword(env, ids) {
  const out = new Set(); if (!ids.length || !(await pwStoreOn(env))) return out;
  for (let i = 0; i < ids.length; i += 90) {
    const part = ids.slice(i, i + 90), { results } = await env.DB.prepare(`SELECT member_id FROM ${PW_TABLE} WHERE member_id IN (${part.map(() => "?").join(",")})`).bind(...part).all();
    for (const r of results || []) out.add(r.member_id);
  }
  return out;
}
const staffLike = async (env, m) => !!(m && (m.role === "admin" || m.role === "seo" || isAdmin(env, { ...m, email_verified_at: "x" }) || (await staffRow(env, m))));

/* POST /api/auth/password */
export async function passwordLogin(req, env) {
  const b = await readJson(req, 8192); const be = bodyErr(b); if (be) return be;
  const email = line(b.email, 254).toLowerCase(), pw = typeof b.password === "string" ? b.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return err(400, "invalid_email", "valid email required");
  if (!pw || pw.length > MAX) return err(400, "invalid_password", "password required");
  if (!(await pwStoreOn(env))) return err(503, "password_off", "الدخول بالباسورد مش متاح دلوقتي — ادخل بكود على الإيميل / password sign-in is not available yet — sign in with an e-mail code");
  const h = await human(req, env, b); if (h) return h;
  const key = emailKey(email), ih = await ipHash(req, env), day = new Date().toISOString().slice(0, 10);
  if (!(await rateOk(env, "authpw|" + ih, NET_10MIN, 600))) return err(429, "rate_limited", "too many attempts, try again later");
  if ((await rateCount(env, "authpwf|" + key + "|" + day, 2 * 86400)) >= FAILS_DAY) return err(429, "locked", "too many wrong passwords for this address today — sign in with an e-mail code");
  const wrong = async () => { await rateOk(env, "authpwf|" + key + "|" + day, 100000, 2 * 86400); await new Promise(r => setTimeout(r, 200)); return err(401, "invalid_login", WRONG); };
  if (await isBlocked(env, { email, ip_hash: ih })) return wrong();
  // the rows of this mailbox the platform verified (the team's accounts), the one with a password; staff never sign in with one
  const rows = (await membersByMailbox(env, email)).filter(m => m.verified || m.email_verified_at);
  if (!rows.length) return wrong();
  const ids = rows.map(m => m.id), has = await withPassword(env, ids);
  const cand = rows.filter(m => has.has(m.id));
  if (!cand.length) return wrong();
  let hit = null;
  for (const m of cand) {
    const r = await env.DB.prepare(`SELECT hash FROM ${PW_TABLE} WHERE member_id = ?`).bind(m.id).first();
    if (r && (await checkPassword(pw, r.hash))) { hit = m; break; }
  }
  if (!hit) return wrong();
  if (await staffLike(env, hit)) return err(403, "use_email_code", "الحساب ده لازم يدخل بكود على الإيميل / this account signs in with an e-mail code", { login: "code" });
  // «مفيش حساب من غير دفع»: the same rule as the code sign-in (a paid package, in force or expired: an expired member signs in to renew)
  if (!paidRow(hit)) return err(403, "not_registered", "الحساب ده لسه مالوش باقة — تواصل مع فريق المنصة / this account has no package yet — contact the platform team");
  await env.DB.prepare("UPDATE members SET last_seen_at = ? WHERE id = ?").bind(now(), hit.id).run();
  const m = await env.DB.prepare("SELECT * FROM members WHERE id = ?").bind(hit.id).first();
  return json(await issueSession(env, m));
}
