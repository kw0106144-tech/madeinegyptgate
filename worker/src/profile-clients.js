/* profile-clients.js — the company's own account on «لوحة بروفايلات الشركات» (owner 2026-12-16):
   «عاوز يبقا لكل بروفايل يوزر نيم وباسورد اسلمهم للعميل عشان لو حب يعدل بروفايلو».
   The profiles team (role profiles, or owner / admin) creates or changes a user name + password for one profile of the board; the team
   hands them to the company, which signs in at /profiles-desk/ and edits THAT profile only (live at once, audited as
   «حساب الشركة <user>»). No e-mail is sent, no member account is made: the login is tied to the profile, not to a person.
   Table cc_profile_clients (migration 0021, fail soft: 503 clients_off until it is applied).
   Token «pc1.<b64url(user)>.<exp>.<sig>», HMAC(AUTH_SECRET, "pc1|user|exp|<first 16 of the password hash>") — a new password ends every
   session of that account. 12 hours. Wrong password: one message; 10 wrong in a Cairo day lock the account until the next day;
   20 tries per 10 minutes per network. */
import { line, now, hmac, safeEq, secretOf, b64url, unb64url, rateOk, ipHash, cairoDay } from "./common.js";
import { hashPassword, checkPassword } from "./member-password.js";

export const PC_TABLE = "cc_profile_clients";
const TTL = 12 * 3600, FAILS_DAY = 10, USER_RX = /^[a-z0-9][a-z0-9._-]{2,39}$/;
const te = new TextEncoder();
export const PC_WRONG = "اسم المستخدم أو الباسورد غلط. / Wrong user name or password.";

const err = (status, code, error, extra) => Object.assign(new Error(error), { status, code, extra });
async function on(env) {
  try { await env.DB.prepare(`SELECT 1 FROM ${PC_TABLE} LIMIT 1`).first(); return true; } catch (e) { return false; }
}
async function needOn(env) { if (!env || !env.DB || !(await on(env))) throw err(503, "clients_off", "حسابات الشركات لسه مش متفعّلة على السيرفر / company accounts are not enabled yet (migration 0021)"); }

/* the rules for a user name the team chooses / a password it types */
export function userProblem(u) { return USER_RX.test(u) ? "" : "اسم المستخدم: حروف إنجليزية صغيرة وأرقام و . _ - (3–40) / user name: a-z, 0-9, . _ - (3–40 characters)"; }
export function passProblem(pw, user) {
  pw = String(pw == null ? "" : pw);
  if (pw.length < 8 || pw.length > 128 || !pw.trim()) return "الباسورد من 8 لـ 128 حرف / the password must be 8–128 characters";
  if (pw.toLowerCase() === String(user || "").toLowerCase()) return "الباسورد مينفعش يبقى نفس اسم المستخدم / the password cannot be the user name";
  return "";
}

/* clientInfo(env, profileId) → {username, created_at, updated_at, last_login, disabled} | null (never the hash) */
export async function clientInfo(env, profileId) {
  if (!env || !env.DB || !(await on(env))) return null;
  const r = await env.DB.prepare(`SELECT username, created_by, created_at, updated_at, last_login, disabled_at FROM ${PC_TABLE} WHERE profile_id = ?`).bind(line(profileId, 40)).first();
  return r ? { username: r.username, created_by: r.created_by, created_at: r.created_at, updated_at: r.updated_at, last_login: r.last_login || "", disabled: !!r.disabled_at } : null;
}

/* clientSet(env, {profileId, username, password, by}) → {username, created} — creates the profile's account or changes its user name /
   password (a blank password keeps the old one on a change). One account per profile; a user name belongs to one profile. */
export async function clientSet(env, { profileId, username, password, by }) {
  await needOn(env);
  const pid = line(profileId, 40), u = line(username, 40).toLowerCase(), pw = password == null ? "" : String(password);
  const errors = [];
  const up = userProblem(u); if (up) errors.push({ field: "username", code: "invalid_value", msg: up });
  const cur = await env.DB.prepare(`SELECT * FROM ${PC_TABLE} WHERE profile_id = ?`).bind(pid).first();
  if (!cur || pw) { const pp = passProblem(pw, u); if (pp) errors.push({ field: "password", code: "invalid_value", msg: pp }); }
  if (errors.length) throw err(422, "invalid_value", errors.map(e => e.msg).join(" · "), { errors });
  const other = await env.DB.prepare(`SELECT profile_id FROM ${PC_TABLE} WHERE username = ?`).bind(u).first();
  if (other && other.profile_id !== pid) throw err(409, "username_taken", "اسم المستخدم ده محجوز لشركة تانية — اختار اسم تاني / this user name is taken");
  const t = now();
  if (!cur) {
    await env.DB.prepare(`INSERT INTO ${PC_TABLE} (username, profile_id, pw, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`).bind(u, pid, await hashPassword(pw), line(by, 254), t, t).run();
    return { username: u, created: true };
  }
  const hash = pw ? await hashPassword(pw) : cur.pw;
  await env.DB.prepare(`UPDATE ${PC_TABLE} SET username = ?, pw = ?, updated_at = ?, fails = 0, fail_day = '', disabled_at = '' WHERE profile_id = ?`).bind(u, hash, t, pid).run();
  return { username: u, created: false };
}

/* clientOff(env, profileId) → {ok} — the team stops the company's account (its sessions end at once) */
export async function clientOff(env, profileId) {
  await needOn(env);
  await env.DB.prepare(`UPDATE ${PC_TABLE} SET disabled_at = ?, updated_at = ? WHERE profile_id = ?`).bind(now(), now(), line(profileId, 40)).run();
  return { ok: true };
}

async function sign(env, u, exp, pw) {
  const s = secretOf(env); if (!s) throw err(503, "auth_off", "sign-in is not configured");
  return hmac(s, `pc1|${u}|${exp}|${String(pw).slice(0, 16)}`);
}
async function issue(env, row) {
  const exp = Math.floor(Date.now() / 1000) + TTL;
  return "pc1." + b64url(te.encode(row.username)) + "." + exp + "." + (await sign(env, row.username, exp, row.pw));
}

/* clientLogin(req, env, {username, password}) → {token, exp, profile_id, username} */
export async function clientLogin(req, env, b) {
  await needOn(env);
  const ih = await ipHash(req, env);
  if (!(await rateOk(env, "pc-login|" + ih, 20, 600))) throw err(429, "rate_limited", "محاولات كتير — استنى 10 دقايق / too many tries, wait 10 minutes");
  const u = line(b && b.username, 40).toLowerCase(), pw = String((b && b.password) || "");
  if (!u || !pw) throw err(401, "wrong", PC_WRONG);
  const row = await env.DB.prepare(`SELECT * FROM ${PC_TABLE} WHERE username = ?`).bind(u).first();
  const day = cairoDay();
  if (!row || row.disabled_at) { await checkPassword(pw, "pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAA"); throw err(401, "wrong", PC_WRONG); }
  if (row.fail_day === day && (+row.fails || 0) >= FAILS_DAY) throw err(429, "locked", "الحساب اتقفل النهارده بعد محاولات غلط كتير — جرّب بكرة أو كلّم فريق المنصة / locked for today after too many wrong tries");
  if (!(await checkPassword(pw, row.pw))) {
    const n = row.fail_day === day ? (+row.fails || 0) + 1 : 1;
    await env.DB.prepare(`UPDATE ${PC_TABLE} SET fails = ?, fail_day = ? WHERE username = ?`).bind(n, day, u).run();
    throw err(401, "wrong", PC_WRONG);
  }
  await env.DB.prepare(`UPDATE ${PC_TABLE} SET fails = 0, fail_day = '', last_login = ? WHERE username = ?`).bind(now(), u).run();
  const token = await issue(env, row);
  return { token, exp: +token.split(".")[2], profile_id: row.profile_id, username: u };
}

/* clientAuth(req, env) → {username, profile_id} | null — a valid «pc1» Bearer token of an active account */
export async function clientAuth(req, env) {
  const m = /^Bearer\s+(pc1\.[A-Za-z0-9_-]+\.\d+\.[A-Za-z0-9_-]+)$/.exec(req.headers.get("Authorization") || "");
  if (!m || !env || !env.DB || !(await on(env))) return null;
  const [, b, exp, sig] = m[1].split(".");
  if (+exp < Math.floor(Date.now() / 1000)) return null;
  let u = ""; try { u = new TextDecoder().decode(unb64url(b)); } catch (e) { return null; }
  if (!USER_RX.test(u)) return null;
  const row = await env.DB.prepare(`SELECT * FROM ${PC_TABLE} WHERE username = ?`).bind(u).first();
  if (!row || row.disabled_at) return null;
  if (!safeEq(sig, await sign(env, u, exp, row.pw))) return null;
  return { username: u, profile_id: row.profile_id };
}
