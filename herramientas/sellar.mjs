// herramientas/sellar.mjs — los SELLOS DE TIEMPO de las evidencias de la escuela (sellar-1, 7-dic-2026).
//
// Mauro: «una validación irrefutable de la temporalidad de un archivo al momento de guardarlo… que los documentos que se guarden como prueba del avance de los
// niños tengan este sello»; «armalo con los dos métodos».
// Cada corrida toma los registros NUEVOS de `trabajos`, `fotos` y `evaluaciones` (los que se crean y nunca se editan), calcula la huella SHA-256 del texto exacto de
// cada uno (`textoSellado` de educacion.js) y sella la LISTA de huellas con dos métodos independientes: una autoridad RFC 3161 (Sectigo; si falla, DigiCert) y
// OpenTimestamps (dos calendarios; se ancla en Bitcoin horas después). Queda en `sellos/{id}` (lo crea sólo el agente; nadie lo edita ni lo borra: reglas v10).
// Lo único que sale de la casa son 32 bytes de huella: ni el contenido, ni los nombres.
//
//   node herramientas/sellar.mjs [--aplicar] [--bodega <copia de la bodega>]   sella lo nuevo (sin --aplicar sólo dice qué sellaría; no llama a nadie)
//   node herramientas/sellar.mjs completar [--aplicar] [--bodega <…>]          baja el anclaje en Bitcoin de los sellos pendientes
//   node herramientas/sellar.mjs verificar <coleccion>/<id>                   rehace la huella del registro y la comprueba contra su sello
//   node herramientas/sellar.mjs exportar <idSello> <carpeta> [--con-registros] la carpeta para verificar SIN nosotros (LEEME.txt dice cómo). Con --con-registros
//        lleva el texto de cada registro, con lo que escribieron los chicos: a una carpeta temporal o a la bodega privada, NUNCA a un repo.
// Con --bodega deja en `escuela/sellos/<id>/` la lista y los dos sellos (sin el contenido de los registros), para que haya una copia fuera de la base.
// Necesita FB_ROLI_* o FB_PANEL_* en el entorno (nunca en un archivo).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import * as E from "../educacion.js";
import * as R from "./sello-red.mjs";

const args = process.argv.slice(2), aplicar = args.includes("--aplicar"), opt = (k) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : undefined; };
const sueltos = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && ["--bodega"].includes(args[i - 1])));
const orden = ["completar", "verificar", "exportar"].includes(sueltos[0]) ? sueltos[0] : "sellar";
const sha = (t) => crypto.createHash("sha256").update(t).digest();

// ── La base, por REST, con la cuenta del agente ──
const K = "AIzaSyBJHfPcCoYZkm7As--nMxeVieqFEKduAMk", P = "roli-467a4";
const base = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents`;
const mail = process.env.FB_ROLI_MAIL || process.env.FB_AGENTE_MAIL || process.env.FB_PANEL_MAIL, clave = process.env.FB_ROLI_CLAVE || process.env.FB_AGENTE_CLAVE || process.env.FB_PANEL_CLAVE;
if (!mail || !clave) { console.error("Faltan las credenciales del agente en el entorno."); process.exit(2); }
const j0 = await (await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + K, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: mail, password: clave, returnSecureToken: true }) })).json();
if (!j0.idToken) { console.error("No se pudo entrar:", j0.error && j0.error.message); process.exit(1); }
const H = { authorization: "Bearer " + j0.idToken, "content-type": "application/json" }, uid = j0.localId;
const js = (v) => "nullValue" in v ? null : "booleanValue" in v ? v.booleanValue : "integerValue" in v ? Number(v.integerValue) : "doubleValue" in v ? v.doubleValue
  : "stringValue" in v ? v.stringValue : "timestampValue" in v ? v.timestampValue : "arrayValue" in v ? (v.arrayValue.values || []).map(js) : "mapValue" in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, js(x)])) : null;
const leerDoc = (d) => ({ id: d.name.split("/").pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, js(x)])) });
const val = (v) => v === null || v === undefined ? { nullValue: null } : typeof v === "boolean" ? { booleanValue: v } : typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : typeof v === "string" ? { stringValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } };
async function consulta(col, filtros = [], ordenar = null, limite = 0, campos = null, tolerar = false) {
  const q = { from: [{ collectionId: col }] };
  if (filtros.length) q.where = filtros.length === 1 ? { fieldFilter: filtros[0] } : { compositeFilter: { op: "AND", filters: filtros.map((f) => ({ fieldFilter: f })) } };
  if (ordenar) q.orderBy = [{ field: { fieldPath: ordenar[0] }, direction: ordenar[1] }];
  if (limite) q.limit = limite;
  if (campos) q.select = { fields: campos.map((c) => ({ fieldPath: c })) };
  const r = await fetch(base + ":runQuery", { method: "POST", headers: H, body: JSON.stringify({ structuredQuery: q }) }); const j = await r.json();
  if (!r.ok && tolerar) { console.log("  · " + col + " no se puede leer todavía (¿reglas v10 sin publicar?): se toma como vacío"); return []; }
  if (!r.ok) { console.error("✖ " + col + " → " + ((j[0] && j[0].error && j[0].error.status) || (j.error && j.error.status) || r.status)); process.exit(1); }
  return j.filter((x) => x.document).map((x) => leerDoc(x.document));
}
const desdeNum = (campo, op, n) => ({ field: { fieldPath: campo }, op, value: { integerValue: String(Math.floor(n)) } });
async function leerUno(col, id) { const r = await fetch(`${base}/${col}/${id}`, { headers: H }); if (r.status === 404) return null; const j = await r.json(); if (!r.ok) { console.error("✖ " + col + "/" + id + " → " + (j.error && j.error.status)); process.exit(1); } return leerDoc(j); }
async function escribir(col, id, doc, { crear = false, campos = null } = {}) {
  const q = crear ? "?currentDocument.exists=false" : "?" + campos.map((c) => "updateMask.fieldPaths=" + c).join("&") + "&currentDocument.exists=true";
  const r = await fetch(`${base}/${col}/${id}${q}`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(doc).map(([k, x]) => [k, val(x)])) }) });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(col + "/" + id + " → " + ((j.error && j.error.status) || r.status) + (r.status === 403 ? " (¿están publicadas las reglas v10?)" : "")); }
}
const aBodega = (s) => { const dir = opt("bodega"); if (!dir) return; const d = path.join(dir, "escuela", "sellos", s.id); fs.mkdirSync(d, { recursive: true }); escribirPrueba(d, s); console.log("  copia en " + path.relative(dir, d)); };
function escribirPrueba(d, s) {
  fs.writeFileSync(path.join(d, "lista.sha256"), s.manifiesto);
  if (s.tsr) fs.writeFileSync(path.join(d, "lista.sha256.tsr"), Buffer.from(s.tsr, "base64"));
  if ((s.ots || []).length) fs.writeFileSync(path.join(d, "lista.sha256.ots"), R.archivoOTS(Buffer.from(s.huella, "hex"), s.ots));
}

// ── sellar: lo nuevo desde el último sello (con un margen, por lo que llega tarde sin señal) ──
if (orden === "sellar") {
  const hasta = Date.now(), [ultimo] = await consulta("sellos", [], ["hasta", "DESCENDING"], 1, ["hasta"], !aplicar);
  const desde = ultimo ? ultimo.hasta - E.SELLO.margenDias * 864e5 : 0;
  const recientes = ultimo ? await consulta("sellos", [desdeNum("hasta", "GREATER_THAN_OR_EQUAL", desde - 864e5)], null, 0, ["manifiesto"]) : [];
  const ya = new Set(recientes.flatMap((s) => E.leerManifiesto(s.manifiesto).map((e) => e.nombre)));
  const entradas = [];
  for (const col of E.SELLO.colecciones) {
    const docs = await consulta(col, [desdeNum("creado", "GREATER_THAN_OR_EQUAL", desde), desdeNum("creado", "LESS_THAN", hasta)]);
    for (const d of docs) { const nombre = E.nombreSellado(col, d.id); if (!ya.has(nombre)) entradas.push({ nombre, huella: await E.huella(E.textoSellado(col, d.id, d)) }); }
  }
  console.log(`SELLOS · desde ${desde ? new Date(desde).toISOString() : "el principio"} · ${entradas.length} registros nuevos (` + E.SELLO.colecciones.map((c) => c + " " + entradas.filter((e) => e.nombre.startsWith(c + "_")).length).join(", ") + ")");
  if (!entradas.length) { console.log("  nada nuevo para sellar."); process.exit(0); }
  const manifiesto = E.manifiestoSellos(entradas), digest = sha(manifiesto), id = E.idSello(hasta);
  console.log(`  lista ${id}: ${entradas.length} líneas · huella ${digest.toString("hex")}`);
  if (!aplicar) { console.log("(sin --aplicar: no se llamó a nadie ni se escribió nada)"); process.exit(0); }
  const fallas = [], tsa = await R.sellarTSA(digest, E.SELLO.tsa, fallas), ots = await R.sellarOTS(digest, E.SELLO.calendarios, fallas);
  for (const f of fallas) console.log("  ⚠ " + f);
  const doc = E.docSello({ manifiesto, huellaLista: digest.toString("hex"), n: entradas.length, desde, hasta, tsa, ots }, { uid });   // tira si ningún método respondió
  await escribir("sellos", id, doc, { crear: true });
  console.log(`✓ sellos/${id}: ${tsa ? "RFC 3161 de " + new URL(tsa.url).hostname + " a las " + tsa.hora : "SIN RFC 3161"} · OpenTimestamps ${ots.length}/${E.SELLO.calendarios.length} calendarios (pendiente de Bitcoin)`);
  aBodega({ id, ...doc });
}

// ── completar: el anclaje en Bitcoin de lo pendiente ──
if (orden === "completar") {
  const pend = await consulta("sellos", [{ field: { fieldPath: "otsEstado" }, op: "EQUAL", value: { stringValue: "pendiente" } }]);
  console.log(`SELLOS PENDIENTES DE BITCOIN: ${pend.length}`);
  for (const s of pend) {
    const fallas = [], { ots, nuevos } = await R.completarOTS(Buffer.from(s.huella, "hex"), s.ots || [], fallas);
    for (const f of fallas) console.log("  ⚠ " + s.id + ": " + f);
    if (!nuevos) { console.log(`  ${s.id}: todavía pendiente`); continue; }
    const estado = ots.some((x) => x.completo) ? "bitcoin" : "pendiente";
    console.log(`  ${s.id}: ${nuevos} calendario(s) ya anclados en Bitcoin` + (aplicar ? "" : " (sin --aplicar: no se escribió)"));
    if (aplicar) { await escribir("sellos", s.id, { ots, otsEstado: estado, actualizado: Date.now() }, { campos: ["ots", "otsEstado", "actualizado"] }); aBodega({ ...s, ots }); }
  }
}

// ── verificar: un registro contra su sello ──
if (orden === "verificar") {
  const [col, id] = String(sueltos[1] || "").split("/");
  if (!E.SELLO.colecciones.includes(col) || !id) { console.error("Uso: verificar <" + E.SELLO.colecciones.join("|") + ">/<id>"); process.exit(2); }
  const d = await leerUno(col, id); if (!d) { console.error("✖ no existe " + col + "/" + id); process.exit(1); }
  const nombre = E.nombreSellado(col, id), h = await E.huella(E.textoSellado(col, id, d));
  const s = (await consulta("sellos", [], ["hasta", "ASCENDING"], 0)).find((x) => E.leerManifiesto(x.manifiesto).some((e) => e.nombre === nombre));
  if (!s) { console.log(`✖ ${nombre} todavía no tiene sello (se sella en la próxima corrida).`); process.exit(1); }
  const e = E.leerManifiesto(s.manifiesto).find((x) => x.nombre === nombre), digest = sha(s.manifiesto);
  const ok = (c, t) => { console.log((c ? "  ✓ " : "  ✖ ") + t); return c; };
  let todo = ok(e.huella === h, `el registro sigue igual que cuando se selló (huella ${h.slice(0, 16)}…)`);
  todo = ok(digest.toString("hex") === s.huella, `la lista ${s.id} es la que se selló (${s.n} registros)`) && todo;
  if (s.tsr) {
    const l = R.leerTSA(Buffer.from(s.tsr, "base64"), digest); todo = ok(l.ok, `RFC 3161 de ${s.tsa}: ${l.ok ? "existía a más tardar el " + l.hora : l.motivo}`) && todo;
    const ca = ["/etc/ssl/certs/ca-certificates.crt", path.join(process.env.PREFIX || "/", "etc/tls/cert.pem"), "/etc/ssl/cert.pem"].find((f) => fs.existsSync(f));
    try { const t = fs.mkdtempSync(path.join(os.tmpdir(), "sello-")); escribirPrueba(t, s);
      const r = execFileSync("openssl", ["ts", "-verify", "-data", path.join(t, "lista.sha256"), "-in", path.join(t, "lista.sha256.tsr"), "-CAfile", ca], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      todo = ok(/Verification: OK/.test(r), "la firma de la autoridad es válida (openssl ts -verify)") && todo;
    } catch (x) { console.log("  · no se pudo correr openssl ts -verify acá: " + String(x.stderr || x.message).split("\n")[0]); }
  }
  console.log(`  ${s.otsEstado === "bitcoin" ? "✓ OpenTimestamps: anclado en Bitcoin" : "· OpenTimestamps: " + (s.otsEstado === "pendiente" ? "pendiente del bloque (se completa en la corrida siguiente)" : "sin sello")} — se comprueba subiendo lista.sha256 y su .ots a opentimestamps.org (\`exportar\`)`);
  process.exit(todo ? 0 : 1);
}

// ── exportar: la carpeta para verificar sin nosotros ──
if (orden === "exportar") {
  const [, id, carpeta] = sueltos;
  if (!id || !carpeta) { console.error("Uso: exportar <idSello> <carpeta> [--con-registros]"); process.exit(2); }
  const s = await leerUno("sellos", id); if (!s) { console.error("✖ no existe sellos/" + id); process.exit(1); }
  fs.mkdirSync(carpeta, { recursive: true }); escribirPrueba(carpeta, s);
  let n = 0;
  if (args.includes("--con-registros")) for (const e of E.leerManifiesto(s.manifiesto)) { const d = await leerUno(e.coleccion, e.id); if (d) { fs.writeFileSync(path.join(carpeta, e.nombre), E.textoSellado(e.coleccion, e.id, d)); n++; } }
  fs.writeFileSync(path.join(carpeta, "LEEME.txt"), `Sello de tiempo ${id} de la escuela en casa (${s.n} registros).

Esta carpeta se verifica SIN depender de la escuela, con herramientas comunes:

1. Los registros no cambiaron (si la carpeta los trae, ${n} de ${s.n}):
     sha256sum -c lista.sha256 --ignore-missing
   Cada archivo <coleccion>_<id>.json es el registro tal como está guardado (JSON con las claves ordenadas).

2. La lista existía a más tardar el ${s.tsaHora || "(sin sello RFC 3161)"} (UTC), firmado por una autoridad de sellado de tiempo (${s.tsa || "—"}):
     openssl ts -verify -data lista.sha256 -in lista.sha256.tsr -CAfile /etc/ssl/certs/ca-certificates.crt
   Tiene que decir «Verification: OK». Para ver la hora: openssl ts -reply -in lista.sha256.tsr -text

3. La misma lista está anclada en la cadena de Bitcoin (OpenTimestamps; estado: ${s.otsEstado}):
     subir lista.sha256 y lista.sha256.ots a https://opentimestamps.org (o: ots verify lista.sha256.ots)
   Si dice «pendiente», el bloque todavía no estaba cuando se exportó: se vuelve a exportar más tarde.

Huella SHA-256 de la lista: ${s.huella}
`);
  console.log(`✓ ${carpeta}: lista, ${s.tsr ? "sello RFC 3161, " : ""}${(s.ots || []).length ? "sello OpenTimestamps, " : ""}LEEME.txt` + (n ? ` y ${n} registros (llevan lo que escribieron los chicos: no va a un repo)` : ""));
}
