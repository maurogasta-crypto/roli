// herramientas/cargar-contenido.mjs — siembra la base con los CONTENIDOS de la escuela desde la copia PRIVADA (5-dic-2026).
//
// Mauro: «Todos los contenidos como el programa general de educación … tiene que estar publicado en la base y no en el html
// público». El programa, los objetivos y las fichas iniciales no están en este repositorio (es público): están en el repo
// privado `maurogasta-crypto/bodega`, carpeta `escuela/` (programa, objetivos, fichas y, desde la v5, las misiones de Roli). Esto los lleva a `roli-467a4` con el usuario del agente.
//
// SÓLO CREA LO QUE FALTA (`currentDocument.exists=false`): nunca pisa lo que los padres ya editaron. Las reglas v4 dicen lo
// mismo: el agente crea `programa/general` y `objetivos/` sólo si no existen, y las fichas entran EN REVISIÓN (las aprueban
// los padres). Los documentos se arman con los constructores de educacion.js: la forma es la de las reglas.
//
//   node herramientas/cargar-contenido.mjs --desde ../bodega/escuela            (mira qué haría; no escribe)
//   node herramientas/cargar-contenido.mjs --desde ../bodega/escuela --aplicar  (escribe)
//   … --aplicar --completar   además COMPLETA las fichas que ya están (reglas v5): sólo las del agente, sólo si siguen en
//                             borrador o revisión y NADIE las tocó (actualizado == creado, versión 1), y sólo los campos
//                             que cambian (objetivos, clave, línea, comandos de Roli…). Lo que editaron los padres no se pisa.
//   … --solo fichas           sólo esa colección (programa, objetivos, misiones o fichas).
// Las fichas salen de TODOS los `fichas*.json` de la carpeta (las iniciales, las del lunes, …), cada una con su `id`.
// Necesita FB_ROLI_MAIL/FB_ROLI_CLAVE o FB_PANEL_MAIL/FB_PANEL_CLAVE en el entorno (nunca en un archivo).
import fs from "node:fs";
import path from "node:path";
import * as E from "../educacion.js";

const args = process.argv.slice(2), desde = args[args.indexOf("--desde") + 1], aplicar = args.includes("--aplicar"), completar = args.includes("--completar"), solo = args.includes("--solo") ? args[args.indexOf("--solo") + 1] : null;
if (!args.includes("--desde") || !desde) { console.error("uso: node herramientas/cargar-contenido.mjs --desde <carpeta escuela/ de la bodega> [--aplicar]"); process.exit(2); }
const leer = (f) => fs.readFileSync(path.join(desde, f), "utf8");

// ── Armar los documentos (sin red) ──
const documento = leer("PROGRAMA.md");
const objetivos = JSON.parse(leer("objetivos.json")).objetivos;
const archivosFichas = fs.readdirSync(desde).filter((f) => /^fichas.*\.json$/.test(f)).sort();
const fichas = [];
for (const a of archivosFichas) {
  const imp = E.leerImportacion(leer(a), { codigos: objetivos.map((o) => o.codigo) });
  if (!imp.ok) { console.error(a + ": las fichas no validan:\n" + imp.fichas.filter((f) => !f.ok).map((f) => "  " + f.n + ": " + f.errores.join(" ")).join("\n")); process.exit(1); }
  const ids = (JSON.parse(leer(a)).fichas || []).map((f) => f.id);
  imp.fichas.forEach((f, i) => { if (!ids[i] || !/^[\w-]{3,60}$/.test(ids[i])) { console.error(a + ": la ficha " + (i + 1) + " no tiene un id válido"); process.exit(1); } fichas.push([ids[i], f.ficha]); });
}
const misiones = fs.existsSync(path.join(desde, "misiones.json")) ? JSON.parse(leer("misiones.json")).misiones : [];   // desde el 5-dic-2026 (roli_escuela.html)

const K = "AIzaSyBJHfPcCoYZkm7As--nMxeVieqFEKduAMk", P = "roli-467a4";
const mail = process.env.FB_ROLI_MAIL || process.env.FB_AGENTE_MAIL || process.env.FB_PANEL_MAIL, clave = process.env.FB_ROLI_CLAVE || process.env.FB_AGENTE_CLAVE || process.env.FB_PANEL_CLAVE;
let token = null, uid = "agente";
if (aplicar) {
  if (!mail || !clave) { console.error("Faltan las credenciales del agente en el entorno."); process.exit(2); }
  const r = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + K, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: mail, password: clave, returnSecureToken: true }) });
  const j = await r.json(); if (!j.idToken) { console.error("No se pudo entrar:", j.error && j.error.message); process.exit(1); }
  token = j.idToken; uid = j.localId;
}
const quien = { uid, nombre: "Claude" }, ahora = Date.now();
const docs = [
  ["programa", "general", E.docPrograma({ orientacion: "", documento, version: 1 }, quien, ahora)],
  ...objetivos.map((o) => ["objetivos", o.codigo, E.docObjetivo({ codigo: o.codigo, texto: o.texto }, quien, ahora)]),
  ...misiones.map((m) => ["misiones", m.id, E.docMision(m, quien, ahora)]),
  ...fichas.map(([id, f]) => ["fichas", id, E.docFicha({ ...f, estado: "revision" }, quien, ahora)]),
];

// ── Firestore REST: valores ──
const val = (v) => v === null || v === undefined ? { nullValue: null } : typeof v === "boolean" ? { booleanValue: v } : typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : typeof v === "string" ? { stringValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } };
const base = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents`;

// ── Firestore REST: de vuelta a JS (para comparar lo que hay con lo que se propone) ──
const js = (v) => "nullValue" in v ? null : "booleanValue" in v ? v.booleanValue : "integerValue" in v ? Number(v.integerValue) : "doubleValue" in v ? v.doubleValue
  : "stringValue" in v ? v.stringValue : "arrayValue" in v ? (v.arrayValue.values || []).map(js) : "mapValue" in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, js(x)])) : undefined;
const COMPLETABLES = ["titulo", "linea", "objetivos", "q7", "q10", "img", "roli", "clave", "fuentes", "aviso", "orden"];   // los de la regla v5
// Firestore devuelve las claves de un mapa en orden alfabético: se compara con las claves ordenadas.
const igual = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((c) => [c, x[c]])) : x));
let creados = 0, estaban = 0, mal = 0, completadas = 0;
for (const [col, id, d] of docs.filter(([c]) => !solo || c === solo)) {
  if (!aplicar) { console.log("  crearía " + col + "/" + id + "  (" + JSON.stringify(d).length + " bytes)"); continue; }
  // Primero se pregunta si ya está: la base mira los permisos ANTES que la condición, y para el agente cambiar algo que
  // existe es un «no» (PERMISSION_DENIED), no un «ya existe». Así lo que ya está se informa como tal y no como error.
  const ya = await fetch(`${base}/${col}/${encodeURIComponent(id)}`, { headers: { authorization: "Bearer " + token } });
  if (ya.ok) {
    estaban++;
    if (completar && col === "fichas") {
      const hay = js({ mapValue: { fields: (await ya.json()).fields || {} } });
      const cambia = COMPLETABLES.filter((k) => igual(hay[k]) !== igual(d[k]));
      if (hay.uid !== uid || !["borrador", "revision"].includes(hay.estado) || hay.actualizado !== hay.creado || hay.version !== 1) { console.log("  · " + col + "/" + id + " ya estaba y la tocaron los padres (o no es del agente): no se completa"); continue; }
      if (!cambia.length) { console.log("  · " + col + "/" + id + " ya estaba completa"); continue; }
      // `actualizado` queda igual a `creado` a propósito: así una segunda corrida sigue reconociendo que los padres no la tocaron.
      const mask = cambia.map((k) => "updateMask.fieldPaths=" + k).join("&");
      const r = await fetch(`${base}/${col}/${encodeURIComponent(id)}?${mask}&currentDocument.exists=true`, { method: "PATCH", headers: { "content-type": "application/json", authorization: "Bearer " + token }, body: JSON.stringify({ fields: Object.fromEntries(cambia.map((k) => [k, val(d[k])])) }) });
      if (r.ok) { completadas++; console.log("  ✎ " + col + "/" + id + " completada: " + cambia.join(", ")); }
      else { mal++; const e = await r.json().catch(() => ({})); console.log("  ✖ " + col + "/" + id + " → " + ((e.error && e.error.status) || r.status) + " (¿están publicadas las reglas v5?)"); }
      continue;
    }
    console.log("  · " + col + "/" + id + " ya estaba: no se toca"); continue;
  }
  const r = await fetch(`${base}/${col}/${encodeURIComponent(id)}?currentDocument.exists=false`, { method: "PATCH", headers: { "content-type": "application/json", authorization: "Bearer " + token }, body: JSON.stringify({ fields: val(d).mapValue.fields }) });
  if (r.ok) { creados++; console.log("  ✓ " + col + "/" + id); }
  else { const e = await r.json().catch(() => ({})), m = (e.error && e.error.status) || r.status;
    if (m === "FAILED_PRECONDITION" || m === "ALREADY_EXISTS") { estaban++; console.log("  · " + col + "/" + id + " ya estaba: no se toca"); } else { mal++; console.log("  ✖ " + col + "/" + id + " → " + m + (m === "PERMISSION_DENIED" ? " (¿están publicadas las reglas v5?)" : "")); } }
}
console.log(aplicar ? `\n${creados} creados, ${estaban} ya estaban${completar ? " (" + completadas + " fichas completadas)" : ""}, ${mal} con error` : `\n${docs.length} documentos. Para escribirlos: --aplicar`);
process.exit(mal ? 1 : 0);
