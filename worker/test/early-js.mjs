// The pages' shared early script (site.py EARLY_JS: MIGTODAY / MIGLEFT / MIGOPEN / MIGTSTATUS / MIGOFFEREND / MIGOFFEROK) as the browser
// gets it, read from site.py for the tests (the Python literal → the JavaScript text; %d = seo/config.json offer_default_days), and run
// in a context whose clock the test pins.
import vm from "node:vm";
import { readFileSync } from "node:fs";
const root = f => readFileSync(new URL("../../" + f, import.meta.url), "utf8");
export function earlyJs() {
  const m = /\nEARLY_JS = \(([\s\S]*?)\)\n/.exec(root("site.py"));
  if (!m) throw new Error("EARLY_JS is not in site.py");
  const days = JSON.parse(root("seo/config.json")).offer_default_days;
  return m[1].split("\n").map(l => l.trim().replace(/^'/, "").replace(/'( % OFFER_DAYS)?$/, "")).join("").replace(/\\\\/g, "\\").replace("%d", String(days));
}
export function earlyBox(nowMs) {
  class D extends Date { constructor(...a) { if (a.length) super(...a); else super(nowMs); } static now() { return nowMs; } }
  const box = { Date: D, Intl }; box.window = box; vm.createContext(box); vm.runInContext(earlyJs(), box);
  return box;
}
