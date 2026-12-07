// herramientas/cargar-guia.mjs — la GUÍA completa y los FUNDAMENTOS pedagógicos de una ficha (educacion-7, 7-dic-2026), para que el agente la proponga junto con la ficha.
//
// Mauro: «tiene que generarse por la ficha un html que contenga las imágenes… todas las etapas con fotos, descripciones y pasos… para que el adulto pueda ir
// siguiendo y acompañando con los niños esa actividad… guardando los datos en una base de datos para no dejarlos expuestos en los buscadores».
// La guía es un documento `guias/{fichaId}` (con sus fotos en `guias/{fichaId}/imagenes`); la página `guia.html` es una plantilla vacía que la pinta después de entrar.
// El agente PROPONE: sólo puede crear la guía de una ficha en borrador o en revisión (las reglas v7) y sólo si todavía no hay una; las personas la editan desde Timón.
//
//   node herramientas/cargar-guia.mjs <fichaId> <guia.json> [--aplicar]    valida y (con --aplicar) crea la guía y sube sus fotos
//
// Los FUNDAMENTOS (educacion-8, Mauro: «la misma ficha tendrá dos contenidos: el que se muestra a los niños y los argumentos, fundamentos pedagógicos y orientaciones para el padre,
// siempre ligados al programa y a los objetivos de la ficha») van en la misma `guia.json`, en `fundamentos: { enfoque, programa, objetivos: [{codigo, como}], orientaciones[], observar[] }`;
// van a `fundamentos/{fichaId}`, que SÓLO leen los adultos. Un json con `fundamentos` y sin `etapas` carga sólo los fundamentos.
// `guia.json`: { intro, materiales[], seguridad[], etapas: [{ titulo, texto, pasos[], aviso, imagenes: [{ archivo, pie }] }] }. Cada `archivo` es una foto (jpg/png/webp) que está
// en la carpeta hermana con el nombre del json sin extensión (`armamos-a-roli.json` → `armamos-a-roli/<archivo>.jpg`), YA reducida: hasta 200.000 caracteres en base64 (~145 KB).
// Sin nombres de los chicos (el validador lo rechaza). Necesita FB_ROLI_* o FB_PANEL_* en el entorno (nunca en un archivo).
import fs from "node:fs";
import path from "node:path";
import * as E from "../educacion.js";

const args = process.argv.slice(2), aplicar = args.includes("--aplicar");
const [fichaId, archivo] = args.filter((a) => !a.startsWith("--"));
if (!fichaId || !archivo) { console.error("uso: cargar-guia.mjs <fichaId> <guia.json> [--aplicar]"); process.exit(2); }

// ── lo que no necesita la red: leer, validar y juntar las fotos ──
const crudo = JSON.parse(fs.readFileSync(archivo, "utf8")), carpeta = archivo.replace(/\.json$/i, "");
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const fotos = new Map();   // id → { nombre, datos }
const etapas = (crudo.etapas || []).map((e) => ({ ...e, imagenes: (e.imagenes || []).map((m) => {
  const nombre = String(m.archivo || ""), ext = path.extname(nombre).slice(1).toLowerCase() || "jpg", base = path.basename(nombre, path.extname(nombre));
  const id = base.replace(/[^\w-]/g, "").slice(0, 60), ruta = fs.existsSync(path.join(carpeta, nombre)) ? path.join(carpeta, nombre) : path.join(carpeta, base + "." + ext);
  if (!fotos.has(id)) {
    if (!MIME[ext] || !fs.existsSync(ruta)) { console.error("No encuentro la foto «" + nombre + "» en " + carpeta); process.exit(1); }
    const datos = "data:" + MIME[ext] + ";base64," + fs.readFileSync(ruta).toString("base64");
    if (datos.length > E.GUIA.imagenMax) { console.error("La foto «" + nombre + "» pesa " + datos.length + " caracteres (tope " + E.GUIA.imagenMax + "): reducila antes."); process.exit(1); }
    fotos.set(id, { nombre: base + "." + ext, datos });
  }
  return { id, pie: m.pie };
}) }));
const hayGuia = etapas.length > 0, v0 = hayGuia ? E.validarGuia({ ...crudo, etapas }, { imagenes: [...fotos.keys()] }) : { ok: true, guia: null };
if (!v0.ok) { console.error("La guía no valida:\n  " + v0.errores.join("\n  ")); process.exit(1); }
const vf = crudo.fundamentos ? E.validarFundamentos(crudo.fundamentos, {}) : null;
if (vf && !vf.ok) { console.error("Los fundamentos no validan:\n  " + vf.errores.join("\n  ")); process.exit(1); }
if (!hayGuia && !vf) { console.error("El json no trae ni etapas ni fundamentos."); process.exit(1); }
if (vf) console.log(`  fundamentos · ${vf.fundamentos.objetivos.length} objetivos · ${vf.fundamentos.orientaciones.length} orientaciones`);
if (hayGuia) console.log(`  guía de «${fichaId}» · ${v0.guia.etapas.length} etapas · ${v0.guia.etapas.reduce((n, e) => n + e.pasos.length, 0)} pasos · ${fotos.size} fotos (${Math.round([...fotos.values()].reduce((n, f) => n + f.datos.length, 0) / 1000)} k)`);
if (!aplicar) { console.log("(sin --aplicar: no se escribió nada)"); process.exit(0); }

// ── con la red ──
const K = "AIzaSyBJHfPcCoYZkm7As--nMxeVieqFEKduAMk", P = "roli-467a4";
const base = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents`;
const mail = process.env.FB_ROLI_MAIL || process.env.FB_AGENTE_MAIL || process.env.FB_PANEL_MAIL, clave = process.env.FB_ROLI_CLAVE || process.env.FB_AGENTE_CLAVE || process.env.FB_PANEL_CLAVE;
if (!mail || !clave) { console.error("Faltan las credenciales del agente en el entorno."); process.exit(2); }
const r0 = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + K, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: mail, password: clave, returnSecureToken: true }) });
const j0 = await r0.json(); if (!j0.idToken) { console.error("No se pudo entrar:", j0.error && j0.error.message); process.exit(1); }
const uid = j0.localId, H = { "content-type": "application/json", authorization: "Bearer " + j0.idToken };
const val = (x) => x === null || x === undefined ? { nullValue: null } : typeof x === "boolean" ? { booleanValue: x } : typeof x === "number" ? (Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x })
  : typeof x === "string" ? { stringValue: x } : Array.isArray(x) ? { arrayValue: { values: x.map(val) } } : { mapValue: { fields: Object.fromEntries(Object.entries(x).map(([k, y]) => [k, val(y)])) } };
const crear = async (ruta, doc) => {
  const r = await fetch(`${base}/${ruta}?currentDocument.exists=false`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: val(doc).mapValue.fields }) });
  if (!r.ok) { const e = await r.json().catch(() => ({})); console.error("✖ " + ruta.split("/").slice(0, 2).join("/") + " → " + ((e.error && e.error.status) || r.status) + " (¿está publicada la regla v7 y la ficha sigue en borrador o revisión?)"); process.exit(1); }
};
const rf = await fetch(`${base}/fichas/${encodeURIComponent(fichaId)}`, { headers: H }), jf = await rf.json();
if (!rf.ok) { console.error("No existe la ficha " + fichaId); process.exit(1); }
const codigosFicha = ((jf.fields && jf.fields.objetivos && jf.fields.objetivos.arrayValue && jf.fields.objetivos.arrayValue.values) || []).map((x) => x.stringValue);
if (vf) for (const o of vf.fundamentos.objetivos) if (!codigosFicha.includes(o.codigo)) { console.error("«" + o.codigo + "» no es un objetivo de la ficha (" + codigosFicha.join(", ") + ")."); process.exit(1); }
const titulo = jf.fields && jf.fields.titulo && jf.fields.titulo.stringValue || "";
const q = { uid, nombre: "Claude" }, ahora = Date.now();
const nombresNinos = (((await (await fetch(`${base}/ninos?pageSize=50`, { headers: H })).json()).documents) || []).map((d) => d.fields && d.fields.alias && d.fields.alias.stringValue).filter(Boolean);
if (vf) { const w = E.validarFundamentos(crudo.fundamentos, { nombres: nombresNinos }); if (!w.ok) { console.error("Los fundamentos no validan:\n  " + w.errores.join("\n  ")); process.exit(1); } }
if (hayGuia) { const w = E.validarGuia({ ...crudo, etapas }, { imagenes: [...fotos.keys()], nombres: nombresNinos }); if (!w.ok) { console.error("La guía no valida:\n  " + w.errores.join("\n  ")); process.exit(1); } }
if (vf) { await crear(`fundamentos/${encodeURIComponent(fichaId)}`, E.docFundamentos(vf.fundamentos, q, ahora, null)); console.log("✓ fundamentos creados (sólo los ven los adultos)."); }
if (hayGuia) for (const [id, f] of fotos) await crear(`guias/${encodeURIComponent(fichaId)}/imagenes/${id}`, E.docImagenGuia(f, q, ahora));
if (hayGuia) await crear(`guias/${encodeURIComponent(fichaId)}`, E.docGuia({ ...v0.guia, titulo }, q, ahora, null));
if (hayGuia) console.log("✓ guía creada: se abre desde Timón → Escuela → ✏️ Editar → «Abrir la guía completa» y desde la ficha del día del adulto.");
