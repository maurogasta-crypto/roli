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
// Necesita FB_ROLI_MAIL/FB_ROLI_CLAVE o FB_PANEL_MAIL/FB_PANEL_CLAVE en el entorno (nunca en un archivo).
import fs from "node:fs";
import path from "node:path";
import * as E from "../educacion.js";

const args = process.argv.slice(2), desde = args[args.indexOf("--desde") + 1], aplicar = args.includes("--aplicar");
if (!args.includes("--desde") || !desde) { console.error("uso: node herramientas/cargar-contenido.mjs --desde <carpeta escuela/ de la bodega> [--aplicar]"); process.exit(2); }
const leer = (f) => fs.readFileSync(path.join(desde, f), "utf8");

// ── Armar los documentos (sin red) ──
const documento = leer("PROGRAMA.md");
const objetivos = JSON.parse(leer("objetivos.json")).objetivos;
const imp = E.leerImportacion(leer("fichas-iniciales.json"), { codigos: objetivos.map((o) => o.codigo) });
if (!imp.ok) { console.error("Las fichas no validan:\n" + imp.fichas.filter((f) => !f.ok).map((f) => "  " + f.n + ": " + f.errores.join(" ")).join("\n")); process.exit(1); }
const ids = (JSON.parse(leer("fichas-iniciales.json")).fichas || []).map((f) => f.id);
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
  ...imp.fichas.map((f, i) => ["fichas", ids[i] && /^[\w-]{3,60}$/.test(ids[i]) ? ids[i] : "inicial-" + (i + 1), E.docFicha({ ...f.ficha, estado: "revision" }, quien, ahora)]),
];

// ── Firestore REST: valores ──
const val = (v) => v === null || v === undefined ? { nullValue: null } : typeof v === "boolean" ? { booleanValue: v } : typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : typeof v === "string" ? { stringValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } };
const base = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents`;

let creados = 0, estaban = 0, mal = 0;
for (const [col, id, d] of docs) {
  if (!aplicar) { console.log("  crearía " + col + "/" + id + "  (" + JSON.stringify(d).length + " bytes)"); continue; }
  // Primero se pregunta si ya está: la base mira los permisos ANTES que la condición, y para el agente cambiar algo que
  // existe es un «no» (PERMISSION_DENIED), no un «ya existe». Así lo que ya está se informa como tal y no como error.
  const ya = await fetch(`${base}/${col}/${encodeURIComponent(id)}`, { headers: { authorization: "Bearer " + token } });
  if (ya.ok) { estaban++; console.log("  · " + col + "/" + id + " ya estaba: no se toca"); continue; }
  const r = await fetch(`${base}/${col}/${encodeURIComponent(id)}?currentDocument.exists=false`, { method: "PATCH", headers: { "content-type": "application/json", authorization: "Bearer " + token }, body: JSON.stringify({ fields: val(d).mapValue.fields }) });
  if (r.ok) { creados++; console.log("  ✓ " + col + "/" + id); }
  else { const e = await r.json().catch(() => ({})), m = (e.error && e.error.status) || r.status;
    if (m === "FAILED_PRECONDITION" || m === "ALREADY_EXISTS") { estaban++; console.log("  · " + col + "/" + id + " ya estaba: no se toca"); } else { mal++; console.log("  ✖ " + col + "/" + id + " → " + m + (m === "PERMISSION_DENIED" ? " (¿están publicadas las reglas v5?)" : "")); } }
}
console.log(aplicar ? `\n${creados} creados, ${estaban} ya estaban, ${mal} con error` : `\n${docs.length} documentos. Para escribirlos: --aplicar`);
process.exit(mal ? 1 : 0);
