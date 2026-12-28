'use strict';
/* Écriture et lecture de fichiers : ZIP (projets .album, lots de JPG), PDF d'impression, base locale. */

/* ---------- Destination d'écriture : fichier choisi par l'utilisateur, sinon téléchargement ---------- */
class DownloadSink {
  constructor(name, type) { this.name = name; this.type = type; this.parts = []; this.size = 0; }
  async write(d) { const b = d instanceof Blob ? d : new Blob([d]); this.parts.push(b); this.size += b.size; }
  async close() {
    const u = URL.createObjectURL(new Blob(this.parts, { type: this.type })), a = document.createElement('a');
    a.href = u; a.download = this.name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 120000);
  }
  async abort() { this.parts = []; }
}
class HandleSink {
  constructor(handle, stream) { this.handle = handle; this.name = handle.name; this.stream = stream; this.size = 0; }
  static async open(handle) {
    if (handle.requestPermission && await handle.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error("L'accès au fichier a été refusé.");
    return new HandleSink(handle, await handle.createWritable());
  }
  async write(d) { const b = d instanceof Blob ? d : new Blob([d]); await this.stream.write(b); this.size += b.size; }
  async close() { await this.stream.close(); }
  async abort() { try { await this.stream.abort(); } catch (e) { /* déjà fermé */ } }
}
/* Renvoie null si l'utilisateur annule. */
async function openSink(name, type, ext, label) {
  if (window.showSaveFilePicker) {
    try {
      return await HandleSink.open(await window.showSaveFilePicker({ suggestedName: name, types: [{ description: label, accept: { [type]: [ext] } }] }));
    } catch (e) { if (e.name === 'AbortError') return null; if (e.name !== 'SecurityError') throw e; }
  }
  return new DownloadSink(name, type);
}

/* ---------- ZIP sans compression (les photos sont déjà compressées) ---------- */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
class ZipWriter {
  constructor(sink) { this.sink = sink; this.dir = []; this.off = 0; }
  static head(sig, f, central) {
    const n = f.nameB.length, v = new DataView(new ArrayBuffer(central ? 46 : 30));
    let p = 0; const u16 = x => { v.setUint16(p, x, true); p += 2; }, u32 = x => { v.setUint32(p, x, true); p += 4; };
    u32(sig); if (central) u16(20); u16(20); u16(0x0800); u16(0); u16(0); u16(0x21);
    u32(f.crc); u32(f.size); u32(f.size); u16(n); u16(0);
    if (central) { u16(0); u16(0); u16(0); u32(0); u32(f.off); }
    return v.buffer;
  }
  async add(name, blob) {
    const buf = new Uint8Array(await blob.arrayBuffer()), f = { nameB: new TextEncoder().encode(name), crc: crc32(buf), size: buf.length, off: this.off };
    if (this.off + buf.length > 0xFFF00000) throw new Error('Le fichier dépasse 4 Go : allège le projet en retirant des photos.');
    const b = new Blob([ZipWriter.head(0x04034b50, f), f.nameB, buf]);
    await this.sink.write(b); this.off += b.size; this.dir.push(f);
  }
  async end() {
    const c = new Blob(this.dir.flatMap(f => [ZipWriter.head(0x02014b50, f, true), f.nameB])), v = new DataView(new ArrayBuffer(22));
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, this.dir.length, true); v.setUint16(10, this.dir.length, true);
    v.setUint32(12, c.size, true); v.setUint32(16, this.off, true);
    await this.sink.write(new Blob([c, v.buffer]));
  }
}
async function readZip(file) {
  const tail = file.slice(Math.max(0, file.size - 65557)), t = new DataView(await tail.arrayBuffer());
  let e = t.byteLength - 22; while (e >= 0 && t.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("Ce fichier n'est pas un projet d'album valide.");
  const n = t.getUint16(e + 10, true), cs = t.getUint32(e + 12, true), co = t.getUint32(e + 16, true);
  const d = new DataView(await file.slice(co, co + cs).arrayBuffer()), out = new Map(); let p = 0;
  for (let i = 0; i < n; i++) {
    const size = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), off = d.getUint32(p + 42, true);
    if (d.getUint16(p + 10, true) !== 0) throw new Error('Ce projet a été recompressé par un autre logiciel : il ne peut pas être ouvert.');
    const name = new TextDecoder().decode(new Uint8Array(d.buffer, p + 46, nl));
    const h = new DataView(await file.slice(off, off + 30).arrayBuffer()), st = off + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    out.set(name, file.slice(st, st + size)); p += 46 + nl + xl + cl;
  }
  return out;
}

/* ---------- PDF : une image JPEG par page, avec zones de coupe et de fond perdu ---------- */
class PdfWriter {
  constructor(sink) { this.sink = sink; this.off = 0; this.xref = []; this.kids = []; this.next = 4; }
  async raw(d) { const b = d instanceof Blob ? d : new Blob([d]); this.off += b.size; await this.sink.write(b); }
  async obj(n, ...parts) { this.xref[n] = this.off; await this.raw(new Blob([`${n} 0 obj\n`, ...parts, '\nendobj\n'])); }
  begin() { return this.raw(new Blob(['%PDF-1.4\n%', new Uint8Array([0xE2, 0xE3, 0xCF, 0xD3]), '\n'])); }
  /* Dimensions en mm, origine en haut à gauche. trim, bleed et img : [x, y, largeur, hauteur]. */
  async page({ w, h, trim, bleed, img, blob, pw, ph, marks = [] }) {
    const k = 72 / 25.4, f = x => +(x * k).toFixed(4), box = ([x, y, bw, bh]) => `[${f(x)} ${f(h - y - bh)} ${f(x + bw)} ${f(h - y)}]`;
    const [pg, ct, im] = [this.next++, this.next++, this.next++];
    let c = `q ${f(img[2])} 0 0 ${f(img[3])} ${f(img[0])} ${f(h - img[1] - img[3])} cm /I Do Q\n`;
    if (marks.length) c += '0.25 w 0 0 0 RG\n' + marks.map(m => `${f(m[0])} ${f(h - m[1])} m ${f(m[2])} ${f(h - m[3])} l S`).join('\n') + '\n';
    await this.obj(im, `<< /Type /XObject /Subtype /Image /Width ${pw} /Height ${ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${blob.size} >>\nstream\n`, blob, '\nendstream');
    await this.obj(ct, `<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
    await this.obj(pg, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(w)} ${f(h)}] /BleedBox ${box(bleed)} /TrimBox ${box(trim)} /Resources << /XObject << /I ${im} 0 R >> >> /Contents ${ct} 0 R >>`);
    this.kids.push(pg);
  }
  async end(title) {
    const hex = '<FEFF' + [...title].flatMap(ch => ch.split('')).map(u => u.charCodeAt(0).toString(16).padStart(4, '0')).join('') + '>';
    await this.obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    await this.obj(2, `<< /Type /Pages /Count ${this.kids.length} /Kids [${this.kids.map(k => k + ' 0 R').join(' ')}] >>`);
    await this.obj(3, `<< /Title ${hex} /Producer (Atelier Album) >>`);
    const at = this.off, n = this.next;
    let x = `xref\n0 ${n}\n0000000000 65535 f \n`;
    for (let i = 1; i < n; i++) x += String(this.xref[i]).padStart(10, '0') + ' 00000 n \n';
    await this.raw(x + `trailer\n<< /Size ${n} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${at}\n%%EOF\n`);
  }
}
/* Inscrit la résolution (dpi) dans l'en-tête JFIF d'un JPEG. */
async function jpegDpi(blob, dpi) {
  const h = new Uint8Array(await blob.slice(0, 20).arrayBuffer());
  if (h[2] !== 0xFF || h[3] !== 0xE0) return blob;
  h[13] = 1; h[14] = h[16] = dpi >> 8; h[15] = h[17] = dpi & 255;
  return new Blob([h, blob.slice(20)], { type: 'image/jpeg' });
}

/* ---------- Base locale du navigateur (copie de secours automatique) ---------- */
const DB = {
  open() {
    return this.p ||= new Promise((ok, ko) => {
      const r = indexedDB.open('atelier-album', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('assets'); };
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    });
  },
  async run(store, mode, fn) {
    const db = await this.open();
    return new Promise((ok, ko) => { const t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => ko(t.error); });
  },
  get(s, k) { return this.run(s, 'readonly', o => o.get(k)); },
  all(s) { return this.run(s, 'readonly', o => o.getAll()); },
  put(s, k, v) { return this.run(s, 'readwrite', o => o.put(v, k)); },
  clear(s) { return this.run(s, 'readwrite', o => o.clear()); }
};
