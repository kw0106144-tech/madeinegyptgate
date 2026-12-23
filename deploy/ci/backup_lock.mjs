// The database backup of a migration is never kept readable (khaled 2026-12-23): deploy/ci/ci-d1-migrate.sh locks the D1 export with the owner's
// public key (tools/sources/lock.pub: AES-256-GCM over the gzipped SQL, its key wrapped with RSA-OAEP-SHA256) before the workflow keeps
// it. Only the private key, kept by the owner outside every repository, opens it.
//   node deploy/ci/backup_lock.mjs lock <export.sql> <out.locked> <lock.pub>       writes, reads back, then deletes the readable export
//   node deploy/ci/backup_lock.mjs open <file.locked> <private.pem> <out.sql>
import fs from "node:fs"; import crypto from "node:crypto"; import zlib from "node:zlib";
const [mode, a, b, c] = process.argv.slice(2), sha = x => crypto.createHash("sha256").update(x).digest("hex");
const RSA = key => ({ key, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" });
const unlock = (x, key) => { const d = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(x.iv, "base64")); d.setAuthTag(Buffer.from(x.tag, "base64")); return zlib.gunzipSync(Buffer.concat([d.update(Buffer.from(x.ct, "base64")), d.final()])); };
if (mode === "lock" && a && b && c) {
  const sql = fs.readFileSync(a), pub = crypto.createPublicKey(fs.readFileSync(c)), key = crypto.randomBytes(32), iv = crypto.randomBytes(12);
  if (!sql.length) throw new Error("the export is empty");
  const e = crypto.createCipheriv("aes-256-gcm", key, iv), ct = Buffer.concat([e.update(zlib.gzipSync(sql, { level: 9 })), e.final()]);
  const x = { v: 1, at: new Date().toISOString(), bytes: sql.length, sha256: sha(sql), ek: crypto.publicEncrypt(RSA(pub), key).toString("base64"), iv: iv.toString("base64"), tag: e.getAuthTag().toString("base64"), ct: ct.toString("base64") };
  fs.writeFileSync(b, JSON.stringify(x) + "\n");
  const y = JSON.parse(fs.readFileSync(b, "utf8"));   // read back from the disk
  if (sha(unlock(y, key)) !== sha(sql)) { fs.rmSync(b); throw new Error("the locked backup does not open to the same export"); }
  fs.rmSync(a);
  console.log("backup locked and read back: " + sql.length + " bytes");
  // the proof the owner's key opens it, without the file: the wrapped key and the hash of the key (neither opens anything without the private key)
  console.log("backup proof " + JSON.stringify({ file: sha(fs.readFileSync(b)), sql: x.sha256, key: sha(key), ek: x.ek }));
} else if (mode === "open" && a && b && c) {
  const x = JSON.parse(fs.readFileSync(a, "utf8")), sql = unlock(x, crypto.privateDecrypt(RSA(crypto.createPrivateKey(fs.readFileSync(b))), Buffer.from(x.ek, "base64")));
  if (sha(sql) !== x.sha256) throw new Error("the opened export is not the one that was locked");
  fs.writeFileSync(c, sql, { mode: 0o600 }); console.log("opened: " + sql.length + " bytes");
} else { console.error("usage: backup_lock.mjs lock <export.sql> <out.locked> <lock.pub> | open <file.locked> <private.pem> <out.sql>"); process.exit(2); }
