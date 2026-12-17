// «شيل المصادر من الملفات» (owner khaled 2026-12-17): the source of a tender or a contract award (its link, its site, the page it was
// read on) is never kept in plain text in this public repository. tools/daily_media/merge.py hands this script the sources of the rows
// it is about to write; the script locks them with the PUBLIC key next to it (lock.pub) and appends ONE line to the vault
// (data/sources-vault.jsonl: in data/ because the daily update commits data/ only; deploy/build.sh never publishes it). Only the private key, kept by the owner outside every repository (see private-sources/README.md in madeinuaegate), opens it.
// RFQs keep their source in the data as before (owner correction 2026-12-17).
//   node tools/sources/seal.mjs <vault.jsonl> [lock.pub]  < [{"row": {ref,title_ar,…}, "source": {source_url,…}}, …]
// Prints the number of rows locked. Exits non-zero (and writes nothing) on any error, so merge.py never writes a source in plain text.
import fs from "fs"; import path from "path"; import crypto from "crypto"; import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));
const [vault, pubPath = path.join(here, "lock.pub")] = process.argv.slice(2);
if (!vault) { console.error("usage: seal.mjs <vault.jsonl> [lock.pub] < items.json"); process.exit(2); }
const items = JSON.parse(fs.readFileSync(0, "utf8") || "[]");
if (!Array.isArray(items)) { console.error("seal: the input is not a list"); process.exit(2); }
if (!items.length) { console.log(0); process.exit(0); }
const pub = crypto.createPublicKey(fs.readFileSync(pubPath));
const key = crypto.randomBytes(32), iv = crypto.randomBytes(12);
const c = crypto.createCipheriv("aes-256-gcm", key, iv);
const ct = Buffer.concat([c.update(JSON.stringify(items), "utf8"), c.final()]);
const ek = crypto.publicEncrypt({ key: pub, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, key);
const line = { v: 1, at: new Date().toISOString(), n: items.length, ek: ek.toString("base64"), iv: iv.toString("base64"),
  tag: c.getAuthTag().toString("base64"), ct: ct.toString("base64") };
fs.mkdirSync(path.dirname(path.resolve(vault)), { recursive: true });
fs.appendFileSync(vault, JSON.stringify(line) + "\n");
console.log(items.length);
