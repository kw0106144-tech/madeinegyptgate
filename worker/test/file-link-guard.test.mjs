// file-guard.js + link-guard.js (owner 2026-12-03: «فحص لل spam او ال hack» — files, images, links and e-mails sent to the assistants).
// The same unit tests run on the six platforms (only the import path differs); crafted samples, nothing fetched, nothing sent.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { checkFile, sniff, hiddenCode, pdfProblem, nameProblem, attachmentRisk, servedHeaders, guardMessage, storedName, IMAGES } from "../src/file-guard.js";
import { linkRisk, neutralizeLinks, spamCheck, emailRisk, findLinks, isLookalike, hrefMismatch, OWN_DOMAINS } from "../src/link-guard.js";

const B = s => new Uint8Array(Buffer.from(s, "latin1"));
const cat = (...p) => new Uint8Array(Buffer.concat(p.map(x => Buffer.from(x))));
/* real 8×8 pictures written by Pillow */
const JPEG = new Uint8Array(Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDkaKKK8o/Sz//Z", "base64"));
const PNG = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGM8IafBgA0wYRUdtBIA2HwBHmyUUMcAAAAASUVORK5CYII=", "base64"));
/* a Windows program: MZ, e_lfanew → «PE\0\0» */
function exe() { const b = Buffer.alloc(256); b.write("MZ", 0, "latin1"); b.writeUInt32LE(0x80, 0x3c); b.write("PE\0\0", 0x80, "latin1"); b.write("This program cannot be run in DOS mode", 0x40, "latin1"); return new Uint8Array(b); }
const ZIP = B("PK\x03\x04\x14\x00\x00\x00\x08\x00" + "\0".repeat(20) + "a.txtPK\x01\x02" + "\0".repeat(40) + "PK\x05\x06" + "\0".repeat(18));
const ENC_ZIP = B("PK\x03\x04\x14\x00\x01\x00\x08\x00" + "\0".repeat(20) + "secret.docPK\x05\x06" + "\0".repeat(18));
const MACRO_DOCX = B("PK\x03\x04\x14\x00\x00\x00\x08\x00" + "\0".repeat(18) + "[Content_Types].xml ... word/vbaProject.bin ...PK\x05\x06" + "\0".repeat(18));
const pdf = body => B("%PDF-1.7\n" + body + "\ntrailer << /Root 1 0 R >>\n%%EOF\n");
const PLAIN_PDF = pdf("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj");
function objStmPdf(inner) {
  const z = zlib.deflateSync(Buffer.from(inner, "latin1"));
  return cat(Buffer.from(`%PDF-1.7\n5 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length ${z.length} >>\nstream\n`, "latin1"), z, Buffer.from("\nendstream\nendobj\n%%EOF\n", "latin1"));
}

describe("file-guard: the type from the bytes", () => {
  test("a real tiny JPEG and PNG pass (by magic bytes, whatever the declared type says when it agrees)", async () => {
    assert.deepEqual(await checkFile(JPEG, { declared: "image/jpeg", name: "photo.jpg" }), { ok: true, mime: "image/jpeg", ext: "jpg" });
    assert.deepEqual(await checkFile(PNG, { declared: "image/png" }), { ok: true, mime: "image/png", ext: "png" });
    assert.equal((await checkFile(PNG, { declared: "image/jpeg" })).code, "type_mismatch");
    assert.equal((await checkFile(PNG, { allow: ["image/jpeg"] })).code, "type_not_allowed");
  });
  test("SVG with a script, HTML, XML, EXE, ELF, ZIP, RAR, 7z, Office and RTF are refused whatever the name or the declared type", async () => {
    const cases = [
      [B('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>'), "svg"],
      [B('<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>'), "svg"], [B("\xef\xbb\xbf<!DOCTYPE html><html><script>alert(1)</script>"), "html"],
      [B("<?xml version='1.0'?><root/>"), "xml"], [B("#!/bin/sh\nrm -rf /"), "script"], [B("<?php system($_GET['c']); ?>"), "script"],
      [exe(), "exe"], [B("\x7fELF\x02\x01\x01\0"), "exe"], [B("\xcf\xfa\xed\xfe\x07\0\0\x01"), "exe"], [ZIP, "zip"], [B("Rar!\x1a\x07\x01\0xxxx"), "rar"],
      [B("7z\xbc\xaf\x27\x1c\0\x04"), "7z"], [B("\x1f\x8b\x08\0\0\0\0\0"), "gz"], [B("\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + "\0".repeat(40)), "office"], [MACRO_DOCX, "office"], [B("{\\rtf1\\ansi x}"), "rtf"],
    ];
    for (const [b, kind] of cases) {
      assert.equal(sniff(b), kind, kind);
      const r = await checkFile(b, { declared: "image/png", name: "photo.png", allow: [...IMAGES, "application/pdf"] });
      assert.equal(r.ok, false); assert.equal(r.code, "dangerous_type", kind); assert.equal(r.status, 415); assert.equal(r.why, kind);
      assert.match(r.error, /غير مسموح لأسباب أمنية.* \/ This kind of file is not allowed for security reasons/);
    }
  });
  test("polyglots: a valid picture with <script, <?php, <html, a Windows program or a zip inside → refused", async () => {
    const cases = [
      [cat(JPEG, B("<?php system($_GET[1]); ?>")), "hidden_script"], [cat(PNG, B("<script>alert(1)</script>")), "hidden_script"],
      [cat(B("\xff\xd8\xff\xfe\x00\x20<html><body onload=x>"), JPEG.subarray(2)), "hidden_script"], [cat(JPEG, exe()), "hidden_program"],
      [cat(PNG, ZIP), "hidden_archive"], [cat(JPEG, B("Rar!\x1a\x07\x01\0")), "hidden_archive"],
    ];
    for (const [b, why] of cases) {
      assert.equal(hiddenCode(b, sniff(b)), why);
      const r = await checkFile(b, { declared: sniff(b) });
      assert.deepEqual([r.ok, r.code, r.status], [false, why, 422]);
    }
    assert.match(guardMessage("hidden_script"), /^الملف يحتوي على شيفرة مخفية ولا يمكن قبوله \/ The file contains hidden code/);
    assert.equal(hiddenCode(JPEG, "image/jpeg"), ""); assert.equal(hiddenCode(PNG, "image/png"), "");
  });
  test("PDF: /JavaScript, /J#61vaScript, /JS, /Launch, /EmbeddedFile, /AA, /XFA, an OpenAction script and a script hidden in a compressed object stream → refused", async () => {
    assert.deepEqual(await checkFile(PLAIN_PDF, { allow: ["application/pdf"], declared: "application/pdf", name: "receipt.pdf" }), { ok: true, mime: "application/pdf", ext: "pdf" });
    assert.equal((await checkFile(PLAIN_PDF)).code, "type_not_allowed", "a PDF only where PDFs are accepted");
    for (const body of ["1 0 obj << /Type /Catalog /Names << /JavaScript 3 0 R >> >> endobj", "1 0 obj << /S /J#61vaScript /JS (app.alert(1)) >> endobj", "2 0 obj << /S /Launch /F (cmd.exe) >> endobj",
      "3 0 obj << /Type /EmbeddedFile /Length 3 >> endobj", "1 0 obj << /Type /Catalog /AA << /O 4 0 R >> >> endobj", "1 0 obj << /AcroForm << /XFA 5 0 R >> >> endobj",
      "1 0 obj << /OpenAction << /S /JavaScript /JS (x) >> >> endobj", "4 0 obj << /S /URI /URI (javascript:alert(1)) >> endobj"]) {
      const r = await checkFile(pdf(body), { allow: ["application/pdf"] });
      assert.deepEqual([r.ok, r.code], [false, "pdf_active"], body);
    }
    assert.equal(await pdfProblem(objStmPdf("6 0 << /S /JavaScript /JS (this.exportDataObject()) >>")), "pdf_active");
    assert.equal(await pdfProblem(objStmPdf("6 0 << /Type /Page /MediaBox [0 0 612 792] >>")), "");
    assert.equal(await pdfProblem(cat(objStmPdf("x"), B("\n9 0 obj << /Encrypt 10 0 R >> endobj"))), "pdf_encrypted");
    assert.match(guardMessage("pdf_active"), /سكربت أو إجراء تلقائي.* \/ The PDF contains a script/);
  });
  test("names: double extensions, a bidi override, control characters, a space before the extension → refused; ordinary names pass", async () => {
    for (const n of ["invoice.pdf.exe", "photo.jpg.exe", "scan.jpg.html", "doc‮fdp.exe", "a\u0000.png", "receipt .pdf", "x..png", "setup.exe", "page.html", "img.svg", "x.png."])
      assert.equal(nameProblem(n), "bad_name", n);
    for (const n of ["", "photo.jpg", "IMG_2026-12-03.jpeg", "Screenshot 2026-12-03 at 10.30.45.png", "تحويل بنكي.pdf", "logo.final.png", "photo.jpg.png"]) assert.equal(nameProblem(n), "", n);
    assert.equal((await checkFile(JPEG, { name: "cat.jpg.exe" })).code, "bad_name");
  });
  test("size and emptiness; the stored name and the headers are the server's", async () => {
    const r = await checkFile(JPEG, { max: 100 }); assert.deepEqual([r.code, r.status, r.limit], ["too_large", 413, 100]);
    assert.equal((await checkFile(new Uint8Array(0))).code, "empty");
    assert.equal(storedName("ab../cd", "image/png"), "abcd.png");
    const h = servedHeaders("image/png", { filename: "r-1.png" });
    assert.equal(h["X-Content-Type-Options"], "nosniff"); assert.equal(h["Content-Disposition"], 'inline; filename="r-1.png"'); assert.match(h["Content-Security-Policy"], /sandbox/);
    assert.equal(servedHeaders("text/html")["Content-Type"], "application/octet-stream"); assert.match(servedHeaders("text/html")["Content-Disposition"], /^attachment/);
  });
});

describe("file-guard: e-mail attachments", () => {
  test("by name, type and content: .html, .pdf.exe, a program named .pdf, an encrypted archive, a macro document, a PDF with a script", () => {
    assert.equal(attachmentRisk([{ filename: "Invoice.html", mimeType: "text/html", disposition: "attachment" }]), "dangerous_attachment");
    for (const n of ["x.iso", "x.img", "x.lnk", "x.scr", "x.js", "x.vbs", "x.bat", "x.cmd", "x.ps1", "x.hta", "x.jar", "x.apk", "x.msi", "x.docm", "x.xlsm", "x.pptm", "payment.pdf.exe"])
      assert.equal(attachmentRisk([{ filename: n }]), "dangerous_attachment", n);
    assert.equal(attachmentRisk([{ filename: "invoice.pdf", mimeType: "application/pdf", content: exe() }]), "dangerous_attachment");
    assert.equal(attachmentRisk([{ filename: "files.zip", content: ENC_ZIP }]), "encrypted_archive");
    assert.equal(attachmentRisk([{ filename: "offer.docx", content: MACRO_DOCX }]), "dangerous_attachment");
    assert.equal(attachmentRisk([{ filename: "po.pdf", content: pdf("1 0 obj << /OpenAction << /S /JavaScript /JS (x) >> >> endobj") }]), "pdf_active");
    assert.equal(attachmentRisk([{ filename: "photos.zip", content: ZIP }]), "archive", "a plain archive: the caller decides");
    assert.equal(attachmentRisk([{ filename: "quotation.pdf", mimeType: "application/pdf", content: PLAIN_PDF }, { filename: "product.jpg", content: JPEG }]), "");
  });
});

describe("link-guard", () => {
  test("each risky kind of link is named; ordinary links have no risk", () => {
    const cases = [["javascript:alert(document.cookie)", "script_scheme"], ["data:text/html;base64,PHNjcmlwdD4=", "script_scheme"], ["http://192.168.1.10/login", "ip_host"], ["http://3232235786/", "ip_host"],
      ["https://xn--madeinegyptgte-9db.com/", "punycode"], ["https://mаdeinuaegate.ae/", "mixed_script"], ["https://rnadeinegyptgate.com/login", "lookalike"], ["https://madeinsaudigate.com.verify-account.ru/", "lookalike"],
      ["https://madeinkuwait-gate.net", "lookalike"], ["https://bit.ly/3abc", "shortener"], ["tinyurl.com/x1", "shortener"], ["https://t.co/xyz", "shortener"], ["https://is.gd/a", "shortener"], ["https://cutt.ly/a", "shortener"],
      ["https://goo.gl/a", "shortener"], ["https://madeinqatar.qa@evil.example/", "userinfo"], ["https://files.example.com/invoice.exe", "download"], ["https://x.example/a.zip", "download"],
      ["https://x.example/?q=" + "%41".repeat(30), "long_encoded"]];
    for (const [u, why] of cases) assert.ok(linkRisk(u).includes(why), u + " → " + linkRisk(u).join(","));
    for (const u of ["https://madeinegyptgate.com/factories/", "https://www.madeinuaegate.ae/register.html", "https://www.ezzsteel.com/products", "www.elsewedyelectric.com"]) assert.deepEqual(linkRisk(u), [], u);
    for (const d of OWN_DOMAINS) assert.equal(isLookalike(d), false, d);
  });
  test("findLinks: schemes, www and bare hosts; e-mail addresses, sizes and versions are not links", () => {
    assert.deepEqual(findLinks("e.g. 3.5mm steel, ahmed@gmail.com, version 1.2.3 — see example.com.").map(l => l.raw), ["example.com"]);
    assert.deepEqual(findLinks("جرب https://a.example/x?y=1، وwww.b.example و javascript:alert(1)").map(l => l.raw), ["https://a.example/x?y=1", "www.b.example", "javascript:alert(1)"]);
  });
  test("neutralizeLinks: readable for the assistant, harmless for the team; the platforms' own links stay", () => {
    assert.equal(neutralizeLinks("شوفوا https://evil.example/p?a=1 و https://madeinegyptgate.com/x و bit.ly/zz."),
      "شوفوا (رابط / link: evil.example) و https://madeinegyptgate.com/x و (رابط مشبوه حُذف / suspicious link removed).");
    assert.equal(neutralizeLinks("see https://evil.example/path and bit.ly/zz", { mode: "defang" }), "see hxxps://evil[.]example/path and [رابط مشبوه / suspicious link: bit[.]ly]");
    assert.equal(neutralizeLinks("no links here, 3.5 mm"), "no links here, 3.5 mm");
  });
  test("spamCheck: links + phishing wording (Arabic and English) → spam; an ordinary request with a link → not", () => {
    for (const t of ["تم تعليق حسابك، اضغط على الرابط https://a.example/x https://b.example/y", "Verify your account now: https://a.example https://b.example", "مبروك ربحت جائزة! ادخل bit.ly/gift",
      "Bitcoin guaranteed profit http://198.51.100.7/x", "https://a.example https://b.example https://c.example https://d.example https://e.example https://f.example"]) assert.equal(spamCheck(t).spam, true, t);
    for (const t of ["نحتاج 500 طن حديد تسليح، المواصفات على https://www.ezzsteel.com/products", "Please quote 2,000 PET bottles, 1 L", "عايز أعرف أسعار الباقات وكلمة المرور بتاعة حسابي مش شغالة"]) assert.equal(spamCheck(t).spam, false, t);
  });
  test("emailRisk: href ≠ visible domain, a lookalike sender, the platform's name from outside, an invoice with a link, urgency + payment", () => {
    const r = emailRisk({ from: "billing@madeinuae-gate.com", fromName: "Made in UAE Gate", subject: "Invoice overdue — final notice", text: "Pay immediately by bank transfer",
      html: '<p>Pay here: <a href="https://evil.example/x">https://www.madeinuaegate.ae/pay</a></p>' }, { own: ["madeinuaegate.ae"] });
    for (const k of ["href_mismatch", "lookalike_sender", "name_spoof", "invoice_link", "urgent_payment"]) assert.ok(r.reasons.includes(k), k);
    assert.equal(hrefMismatch('<a href="https://www.madeinegyptgate.com/x">www.madeinegyptgate.com</a>'), false);
    assert.deepEqual(emailRisk({ from: "ali@factory.example", fromName: "Ali", subject: "Quotation request", text: "We need 200 wooden pallets, 120×100 cm." }), { suspicious: false, reasons: [] });
    assert.deepEqual(emailRisk({ from: "info@madeinuaegate.ae", fromName: "Made in UAE Gate", subject: "x", text: "y" }, { own: ["madeinuaegate.ae"] }).reasons, []);
    const sig = "Best regards\nAli\nhttps://factory.example https://facebook.com/factory https://instagram.com/factory https://linkedin.com/company/factory https://x.com/factory https://youtube.com/@factory";
    assert.deepEqual(emailRisk({ from: "ali@factory.example", fromName: "Ali", subject: "Quotation request", text: "We need 200 pallets.\n" + sig }).reasons, [], "a signature's many links alone are not spam");
  });
});
