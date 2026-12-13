/* The thin shim between the unified-taxonomy modules ported from madeinuaegate (taxonomy-tree.js, taxonomy-rules.js; their UAE originals
   import ApiError from functions/_lib/db.js) and this Worker's own helpers (common.js err). No second HTTP, auth or membership layer:
   sign-in is auth.js (authUser, staffRow) in src/taxonomy.js. */
import { err } from "./common.js";

export class ApiError extends Error {
  constructor(status, code, msg, extra) { super(msg || code); this.status = status; this.code = code; this.extra = extra || {}; }
}

/* the tables of migration 0018 are missing (the Worker deploys before anyone runs the migration) */
export const OFF_MSG = "التصنيف الموحد لسه مش متاح على المنصة — جرّب بعدين / The unified taxonomy is not available on the platform yet — please try later";
export const taxOff = () => err(503, "taxonomy_off", OFF_MSG);
export const noTable = e => /no such table|no such column|no such view/i.test(String((e && e.message) || e || ""));

/* any thrown error → a JSON answer (never a stack or a body in the response) */
export function errOut(e) {
  if (e instanceof ApiError) return err(e.status, e.code, e.message, e.extra);
  if (noTable(e)) return taxOff();
  console.error("taxonomy api error", (e && e.message) || e);
  return err(500, "server_error", "حصل خطأ غير متوقع، جرّب تاني / Something went wrong, please try again");
}
