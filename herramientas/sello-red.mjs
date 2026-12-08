// herramientas/sello-red.mjs — los dos métodos de SELLO DE TIEMPO, sin dependencias (sello-red-1, 7-dic-2026). Lo usa herramientas/sellar.mjs.
//
// 1. RFC 3161 (una autoridad de sellado de tiempo firma «esta huella existía a esta hora»): `sellarTSA(digest)` arma el pedido DER a mano y prueba Sectigo y después
//    DigiCert (SELLO.tsa de educacion.js). La respuesta es el archivo .tsr de siempre: se verifica con `openssl ts -verify -data <lista> -in <sello.tsr> -CAfile <certificados>`.
// 2. OpenTimestamps (la huella queda anclada en la cadena de Bitcoin, sin depender de ninguna empresa): `sellarOTS(digest)` la manda a dos calendarios, cada uno con su
//    nonce (como el cliente oficial: el calendario no ve la huella real), y `archivoOTS` arma el .ots estándar (se verifica en opentimestamps.org o con `ots verify`).
//    Al principio el sello queda «pendiente»; horas después el calendario lo ancla en un bloque y `completarOTS` lo baja (`completo: true`).
// Lo que sale de la casa es SÓLO la huella (32 bytes), nunca el contenido.
import crypto from "node:crypto";

export const VERSION = "sello-red-1";
const sha256 = (b) => crypto.createHash("sha256").update(b).digest();

// ── RFC 3161 ──────────────────────────────────────────────────────────────────
const der = (tag, cuerpo) => { const n = cuerpo.length; const l = n < 128 ? Buffer.from([n]) : n < 256 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 255]); return Buffer.concat([Buffer.from([tag]), l, cuerpo]); };
/** El pedido TimeStampReq (v1, SHA-256, con nonce y pidiendo el certificado). */
export function pedidoTSA(digest, nonce = crypto.randomBytes(8)) {
  const nn = Buffer.from(nonce); nn[0] = (nn[0] & 0x7f) | 0x01;   // entero positivo y sin ceros adelante
  const alg = der(0x30, Buffer.concat([der(0x06, Buffer.from("608648016503040201", "hex")), Buffer.from([0x05, 0x00])]));
  return der(0x30, Buffer.concat([der(0x02, Buffer.from([1])), der(0x30, Buffer.concat([alg, der(0x04, digest)])), der(0x02, nn), Buffer.from([0x01, 0x01, 0xff])]));
}
/** Lee lo mínimo de una respuesta: si se concedió, la hora (GeneralizedTime) y si trae nuestra huella. */
export function leerTSA(resp, digest) {
  const b = Buffer.from(resp); if (b[0] !== 0x30) return { ok: false, motivo: "no es una respuesta RFC 3161" };
  let i = 1; i += b[i] & 0x80 ? 1 + (b[i] & 0x7f) : 1;                  // largo de la respuesta
  if (b[i] !== 0x30) return { ok: false, motivo: "sin estado" };
  i += b[i + 1] & 0x80 ? 2 + (b[i + 1] & 0x7f) : 2;                       // dentro de PKIStatusInfo
  if (b[i] !== 0x02) return { ok: false, motivo: "sin estado" };
  const estado = b[i + 2];
  if (estado !== 0 && estado !== 1) return { ok: false, motivo: "la autoridad no lo concedió (estado " + estado + ")" };
  if (!b.includes(Buffer.from(digest))) return { ok: false, motivo: "la respuesta no trae nuestra huella" };
  const m = /\x18[\x0f-\x18](\d{14}(?:\.\d+)?Z)/.exec(b.toString("latin1"));
  if (!m) return { ok: false, motivo: "sin hora" };
  const t = m[1]; return { ok: true, hora: `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}T${t.slice(8, 10)}:${t.slice(10, 12)}:${t.slice(12)}` };
}
/** Prueba cada autoridad hasta que una conceda. Devuelve { url, hora, tsr (base64) } o null (y los motivos en `fallas`). */
export async function sellarTSA(digest, urls, fallas = []) {
  for (const url of urls) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/timestamp-query" }, body: pedidoTSA(digest), signal: AbortSignal.timeout(20000) });
      const b = Buffer.from(await r.arrayBuffer()); const l = leerTSA(b, digest);
      if (r.ok && l.ok) return { url, hora: l.hora, tsr: b.toString("base64") };
      fallas.push(url + ": " + (r.ok ? l.motivo : "HTTP " + r.status));
    } catch (e) { fallas.push(url + ": " + e.message); }
  }
  return null;
}

// ── OpenTimestamps ────────────────────────────────────────────────────────────
const MAGIA = Buffer.from("004f70656e54696d657374616d7073000050726f6f6600bf89e2e884e89294", "hex");
const PENDIENTE = "83dfe30d2ef90c8e", BITCOIN = "0588960d73d71901";
const varuint = (n) => { const o = []; do { let b = n & 0x7f; n = Math.floor(n / 128); if (n) b |= 0x80; o.push(b); } while (n); return Buffer.from(o); };
const leerVaruint = (b, i) => { let n = 0, f = 1, x; do { x = b[i++]; n += (x & 0x7f) * f; f *= 128; } while (x & 0x80); return [n, i]; };
/** Recorre una respuesta de calendario SIN ramas: la operación que lleva a la atestación y dónde empieza. Sólo append, prepend y sha256 (lo que usan los calendarios). */
export function recorrerOTS(resp, msg) {
  const b = Buffer.from(resp); let i = 0, m = Buffer.from(msg);
  while (i < b.length) {
    const t = b[i];
    if (t === 0xff) return { ramas: true };
    if (t === 0x00) return { compromiso: m, desde: i, tipo: b.slice(i + 1, i + 9).toString("hex") };
    i++;
    if (t === 0x08) m = sha256(m);
    else if (t === 0xf0 || t === 0xf1) { const [n, j] = leerVaruint(b, i); const arg = b.slice(j, j + n); i = j + n; m = t === 0xf0 ? Buffer.concat([m, arg]) : Buffer.concat([arg, m]); }
    else return { desconocida: t };
  }
  return { incompleta: true };
}
const tieneBitcoin = (b) => Buffer.from(b).toString("hex").includes("00" + BITCOIN);
/** Manda la huella a cada calendario (con su nonce). Devuelve [{ cal, nonce, resp (base64), completo }] de los que respondieron. */
export async function sellarOTS(digest, calendarios, fallas = []) {
  const out = [];
  for (const cal of calendarios) {
    const nonce = crypto.randomBytes(16), envio = sha256(Buffer.concat([Buffer.from(digest), nonce]));
    try {
      const r = await fetch(cal + "/digest", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/vnd.opentimestamps.v1" }, body: envio, signal: AbortSignal.timeout(20000) });
      const b = Buffer.from(await r.arrayBuffer());
      const c = r.ok ? recorrerOTS(b, envio) : null;
      if (c && c.compromiso && c.tipo === PENDIENTE) out.push({ cal, nonce: nonce.toString("hex"), resp: b.toString("base64"), completo: false });
      else fallas.push(cal + ": " + (r.ok ? "respuesta que no se entiende" : "HTTP " + r.status));
    } catch (e) { fallas.push(cal + ": " + e.message); }
  }
  return out;
}
/** Pide a cada calendario el anclaje en Bitcoin de lo pendiente. Devuelve la lista nueva y cuántos se completaron (no toca lo que ya estaba completo). */
export async function completarOTS(digest, ots, fallas = []) {
  let nuevos = 0;
  const out = await Promise.all(ots.map(async (x) => {
    if (x.completo) return x;
    const envio = sha256(Buffer.concat([Buffer.from(digest), Buffer.from(x.nonce, "hex")])), resp = Buffer.from(x.resp, "base64"), c = recorrerOTS(resp, envio);
    if (!c.compromiso) { fallas.push(x.cal + ": la respuesta guardada tiene ramas; se completa con `ots upgrade`"); return x; }
    try {
      const r = await fetch(x.cal + "/timestamp/" + c.compromiso.toString("hex"), { headers: { accept: "application/vnd.opentimestamps.v1" }, signal: AbortSignal.timeout(20000) });
      if (r.status === 404) return x;                                         // todavía no está en un bloque
      const b = Buffer.from(await r.arrayBuffer());
      if (!r.ok || !tieneBitcoin(b)) { if (!r.ok) fallas.push(x.cal + ": HTTP " + r.status); return x; }
      nuevos++; return { ...x, resp: Buffer.concat([resp.slice(0, c.desde), b]).toString("base64"), completo: true };
    } catch (e) { fallas.push(x.cal + ": " + e.message); return x; }
  }));
  return { ots: out, nuevos };
}
/** El archivo .ots estándar de la lista: la huella SHA-256 y, por cada calendario, «agregar el nonce → sha256 → lo que respondió». */
export function archivoOTS(digest, ots) {
  const ramas = ots.map((x) => Buffer.concat([Buffer.from([0xf0]), varuint(x.nonce.length / 2), Buffer.from(x.nonce, "hex"), Buffer.from([0x08]), Buffer.from(x.resp, "base64")]));
  const cuerpo = Buffer.concat(ramas.map((r, k) => (k < ramas.length - 1 ? Buffer.concat([Buffer.from([0xff]), r]) : r)));
  return Buffer.concat([MAGIA, varuint(1), Buffer.from([0x08]), Buffer.from(digest), cuerpo]);
}
