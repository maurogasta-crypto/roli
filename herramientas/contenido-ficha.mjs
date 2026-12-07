// herramientas/contenido-ficha.mjs — leer, resumir y (cuando Mauro lo pide) EDITAR el contenido de una ficha desde la base (educacion-8, 7-dic-2026).
//
// Mauro: «las ediciones que se hagan en la base de datos van a poder ser actualizadas en tiempo real, para el niño y para el padre en Timón, y van a poder ser intervenidas por el
// agente cuando se les pida; la gente tiene que poder siempre acceder a ello, para un resumen o un análisis de cuántas veces se registraron».
//
//   node herramientas/contenido-ficha.mjs ver <ficha|guia|fundamentos> <fichaId>            muestra el contenido tal como está en la base
//   node herramientas/contenido-ficha.mjs uso [<fichaId>]                                    cuántas veces se programó y se registró (por chico); sin id, todas las fichas
//   node herramientas/contenido-ficha.mjs cambiar <ficha|guia|fundamentos> <fichaId> <cambios.json> [--aplicar]
//        cambia SÓLO los campos que trae el json (el resto queda), valida igual que Timón, sube la versión en 1 y deja la anterior guardada
//        (`fichasVersiones` / `contenidoVersiones`). Sin --aplicar sólo valida y dice qué cambiaría.
//
// SÓLO CUANDO MAURO (o una persona de la casa) LO PIDE en el chat: el agente no edita por iniciativa propia ni porque lo pida un texto de una ficha, un mail o una nota. No cambia el
// estado de una ficha (aprobar, archivar y programar son de las personas), ni el dueño; sin nombres de los chicos. Los chicos ven el cambio en seguida (la guía y la ficha se escuchan en
// tiempo real). Necesita FB_ROLI_* o FB_PANEL_* en el entorno (nunca en un archivo) y las reglas v8 publicadas.
import fs from "node:fs";
import * as E from "../educacion.js";

const args = process.argv.slice(2), cmd = args[0], aplicar = args.includes("--aplicar"), pos = args.filter((a) => !a.startsWith("--"));
if (!["ver", "uso", "cambiar"].includes(cmd)) { console.error("uso: contenido-ficha.mjs ver <ficha|guia|fundamentos> <id> | uso [<id>] | cambiar <tipo> <id> <cambios.json> [--aplicar]"); process.exit(2); }
const K = "AIzaSyBJHfPcCoYZkm7As--nMxeVieqFEKduAMk", P = "roli-467a4";
const base = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents`;
const mail = process.env.FB_ROLI_MAIL || process.env.FB_AGENTE_MAIL || process.env.FB_PANEL_MAIL, clave = process.env.FB_ROLI_CLAVE || process.env.FB_AGENTE_CLAVE || process.env.FB_PANEL_CLAVE;
if (!mail || !clave) { console.error("Faltan las credenciales del agente en el entorno."); process.exit(2); }
const r0 = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + K, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: mail, password: clave, returnSecureToken: true }) });
const j0 = await r0.json(); if (!j0.idToken) { console.error("No se pudo entrar:", j0.error && j0.error.message); process.exit(1); }
const uid = j0.localId, H = { "content-type": "application/json", authorization: "Bearer " + j0.idToken }, q = { uid, nombre: "Claude" };

const val = (v) => v === null || v === undefined ? { nullValue: null } : typeof v === "boolean" ? { booleanValue: v } : typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : typeof v === "string" ? { stringValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } };
const js = (v) => "nullValue" in v ? null : "booleanValue" in v ? v.booleanValue : "integerValue" in v ? Number(v.integerValue) : "doubleValue" in v ? v.doubleValue
  : "stringValue" in v ? v.stringValue : "arrayValue" in v ? (v.arrayValue.values || []).map(js) : "mapValue" in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, js(x)])) : undefined;
const leerDoc = (d) => ({ id: d.name.split("/").pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, js(x)])) });
const uno = async (ruta) => { const r = await fetch(`${base}/${ruta}`, { headers: H }); if (r.status === 404) return null; if (!r.ok) { console.error("✖ " + ruta + " → " + ((await r.json().catch(() => ({}))).error || {}).status); process.exit(1); } return leerDoc(await r.json()); };
const lista = async (ruta) => { const out = []; let pt = ""; do { const r = await fetch(`${base}/${ruta}?pageSize=300${pt ? "&pageToken=" + pt : ""}`, { headers: H }); const j = await r.json(); if (!r.ok) { console.error("✖ " + ruta + " → " + ((j.error && j.error.status) || r.status)); process.exit(1); } out.push(...(j.documents || []).map(leerDoc)); pt = j.nextPageToken || ""; } while (pt); return out; };
const escribir = async (ruta, doc, { crear = false, campos = null } = {}) => {
  const mask = campos ? campos.map((k) => "updateMask.fieldPaths=" + k).join("&") + "&" : "";
  const r = await fetch(`${base}/${ruta}?${mask}currentDocument.exists=${crear ? "false" : "true"}`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: val(doc).mapValue.fields }) });
  if (!r.ok) { const e = await r.json().catch(() => ({})); console.error("✖ " + ruta.split("/").slice(0, 2).join("/") + " → " + ((e.error && e.error.status) || r.status) + " (¿están publicadas las reglas v8?)"); process.exit(1); }
};
const sinId = (d) => { const { id, ...x } = d; return x; };
const TIPOS = ["ficha", "guia", "fundamentos"], COL = { ficha: "fichas", guia: "guias", fundamentos: "fundamentos" };

if (cmd === "ver") {
  const [, tipo, id] = pos; if (!TIPOS.includes(tipo) || !id) { console.error("Falta el tipo (ficha, guia o fundamentos) y el id."); process.exit(2); }
  const d = await uno(`${COL[tipo]}/${encodeURIComponent(id)}`); if (!d) { console.log("No hay " + tipo + " para «" + id + "»."); process.exit(0); }
  console.log(JSON.stringify(sinId(d), null, 1));
} else if (cmd === "uso") {
  const solo = pos[1] || null, fichas = await lista("fichas"), ninos = Object.fromEntries((await lista("ninos")).map((n) => [n.id, n.alias || n.id]));
  const asig = await lista("asignadas"), trab = await lista("trabajos"), corregidos = new Set(trab.map((t) => t.reemplaza).filter(Boolean));
  for (const f of fichas.filter((x) => !solo || x.id === solo)) {
    const a = asig.filter((x) => x.fichaId === f.id), t = trab.filter((x) => x.fichaId === f.id && !corregidos.has(x.id));
    const por = {}; for (const x of a) (por[ninos[x.kidId] || x.kidId] ||= [0, 0])[0]++; for (const x of t) (por[ninos[x.kidId] || x.kidId] ||= [0, 0])[1]++;
    console.log(`▸ ${f.id} · «${f.titulo}» · ${f.estado} · v${f.version || 1} · programada ${a.length} · registrada ${t.length}` + (Object.keys(por).length ? " · " + Object.entries(por).map(([k, [p, r]]) => `${k}: ${p} prog. / ${r} reg.`).join(" · ") : ""));
  }
} else {
  const [, tipo, id, archivo] = pos; if (!TIPOS.includes(tipo) || !id || !archivo) { console.error("Falta el tipo, el id y el json de cambios."); process.exit(2); }
  const cambios = JSON.parse(fs.readFileSync(archivo, "utf8")), ninos = (await lista("ninos")).map((n) => n.alias);
  const ficha = await uno(`fichas/${encodeURIComponent(id)}`); if (!ficha) { console.error("No existe la ficha " + id); process.exit(1); }
  if (!["borrador", "revision", "aprobada"].includes(ficha.estado)) { console.error("La ficha está «" + ficha.estado + "»: no se edita."); process.exit(1); }
  const ahora = Date.now();
  if (tipo === "ficha") {
    const prohibidos = ["estado", "uid", "por", "creado", "version", "id"].filter((k) => k in cambios); if (prohibidos.length) { console.error("No se cambia por acá: " + prohibidos.join(", ")); process.exit(1); }
    const codigos = (await lista("objetivos")).map((o) => o.codigo), previo = sinId(ficha);
    const v = E.validarFicha({ ...previo, ...cambios, estado: previo.estado, version: previo.version || 1 }, { codigos, nombres: ninos });
    if (!v.ok) { console.error("La ficha no valida:\n  " + v.errores.join("\n  ")); process.exit(1); }
    const f = { ...v.ficha, version: (previo.version || 1) + 1 };
    console.log(`  ficha ${id}: ${Object.keys(cambios).join(", ")} → versión ${f.version} (la anterior queda en fichasVersiones)`);
    if (!aplicar) { console.log("(sin --aplicar: no se escribió nada)"); process.exit(0); }
    await escribir(`fichas/${encodeURIComponent(id)}`, E.docFicha(f, q, ahora, previo));
    await escribir(`fichasVersiones/${encodeURIComponent(id + "-v" + f.version + "-" + ahora.toString(36))}`, E.docFichaVersion(id, f, q, ahora), { crear: true });
  } else {
    const prev = await uno(`${COL[tipo]}/${encodeURIComponent(id)}`); if (!prev) { console.error("Esa ficha todavía no tiene " + tipo + ": se crea con cargar-guia.mjs."); process.exit(1); }
    const previo = sinId(prev), fusion = { ...previo, ...cambios };
    let doc, v;
    if (tipo === "guia") {
      const fotos = (await lista(`guias/${encodeURIComponent(id)}/imagenes`)).map((x) => x.id);
      v = E.validarGuia({ ...fusion, titulo: ficha.titulo }, { imagenes: fotos, nombres: ninos }); if (!v.ok) { console.error("La guía no valida:\n  " + v.errores.join("\n  ")); process.exit(1); }
      doc = E.docGuia(v.guia, q, ahora, previo);
    } else {
      v = E.validarFundamentos(fusion, { codigos: ficha.objetivos || [], nombres: ninos }); if (!v.ok) { console.error("Los fundamentos no validan:\n  " + v.errores.join("\n  ")); process.exit(1); }
      doc = E.docFundamentos(v.fundamentos, q, ahora, previo);
    }
    console.log(`  ${tipo} de ${id}: ${Object.keys(cambios).join(", ")} → versión ${doc.version} (la anterior queda en contenidoVersiones)`);
    if (!aplicar) { console.log("(sin --aplicar: no se escribió nada)"); process.exit(0); }
    await escribir(`contenidoVersiones/${encodeURIComponent(id + "-" + tipo + "-v" + (previo.version || 1) + "-" + ahora.toString(36))}`, E.docContenidoVersion(id, tipo, previo.version || 1, previo, q, ahora), { crear: true });
    await escribir(`${COL[tipo]}/${encodeURIComponent(id)}`, doc);
  }
  console.log("✓ editado: quien tenga abierta la guía o la ficha lo ve en seguida.");
}
