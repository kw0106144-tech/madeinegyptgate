/* «استشارات» — the Anthropic key's READER (leaf module: imports crypto.js only, so flags.js, acc-keys.js and consult.js can all use it
   without a load-time cycle). A Worker secret wins over the owner's sealed panel slot (the same rule as every other service key);
   the decrypted value is never logged, never returned to a browser. */
import { getSecret } from "./crypto.js";

export const CONSULT_SLOT = "anthropic.api_key", CONSULT_ENV = "ANTHROPIC_API_KEY";
export async function consultKey(env) {
  if (env && env[CONSULT_ENV]) return { key: String(env[CONSULT_ENV]), source: "env", set: true, readable: true };
  let v = "";
  try { v = env && env.DB ? await getSecret(env, CONSULT_SLOT) : ""; }
  catch (e) { return { key: "", source: "none", set: !!(e && e.code === "config_secret_missing"), readable: false }; }
  if (v === null) return { key: "", source: "none", set: true, readable: false };
  return v ? { key: v, source: "panel", set: true, readable: true } : { key: "", source: "none", set: false, readable: false };
}
