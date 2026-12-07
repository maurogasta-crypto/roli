// herramientas/ficha-pedida.mjs — las fichas que se PIDEN desde Timón, para la corrida diaria (7-dic-2026).
//
// Mauro: «se tiene que poder solicitar el armado de una ficha en base a un contenido o un material, se tiene que poder agregar una imagen o documento
// para que llegue con el pedido de la generación en la corrida diaria. Se devuelve la propuesta de la IA al panel en Timón».
// El pedido es un documento `pedidosFichas/{id}` (con sus adjuntos en `adjuntos/`) que escribe un adulto desde Timón. El agente lo lee, arma UNA ficha y la
// deja EN REVISIÓN (nunca aprobada: aprobar y programar es de las personas, desde Timón); y marca el pedido como «lista» con la ficha que quedó.
//
//   node herramientas/ficha-pedida.mjs listar [--bajar <carpeta>]   los pedidos que esperan (con --bajar, deja los adjuntos como archivos para mirarlos)
//   node herramientas/ficha-pedida.mjs crear <pedidoId> <ficha.json> [--aplicar]   valida la ficha, la crea en revisión y marca el pedido lista (sin --aplicar sólo valida)
//   node herramientas/ficha-pedida.mjs descartar <pedidoId> "<por qué>" --aplicar   no se puede armar (falta material, es ambiguo): lo dice en la nota
//
// `ficha.json`: UNA ficha con los campos de las fichas (titulo, area, linea, objetivos, q7, q10, clave, aviso o fuentes, img, roli); el estado lo pone esta herramienta.
// El área, el título del pedido y los chicos los decide la persona: la ficha respeta el área pedida. Sin nombres de chicos (el validador lo rechaza).
// Necesita FB_ROLI_MAIL/FB_ROLI_CLAVE o FB_PANEL_MAIL/FB_PANEL_CLAVE en el entorno (nunca en un archivo).
import fs from "node:fs";
import path from "node:path";
import * as E from "../educacion.js";

const args = process.argv.slice(2), cmd = args[0], aplicar = args.includes("--aplicar");
const K = "AIzaSyBJHfPcCoYZkm7As--nMxeVieqFEKduAMk", P = "roli-467a4";
const base = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents`;
const mail = process.env.FB_ROLI_MAIL || process.env.FB_AGENTE_MAIL || process.env.FB_PANEL_MAIL, clave = process.env.FB_ROLI_CLAVE || process.env.FB_AGENTE_CLAVE || process.env.FB_PANEL_CLAVE;
if (!["listar", "crear", "descartar"].includes(cmd)) { console.error("uso: ficha-pedida.mjs listar [--bajar <carpeta>] | crear <pedidoId> <ficha.json> [--aplicar] | descartar <pedidoId> \"<por qué>\" --aplicar"); process.exit(2); }
if (!mail || !clave) { console.error("Faltan las credenciales del agente en el entorno."); process.exit(2); }
const r0 = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + K, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: mail, password: clave, returnSecureToken: true }) });
const j0 = await r0.json(); if (!j0.idToken) { console.error("No se pudo entrar:", j0.error && j0.error.message); process.exit(1); }
const token = j0.idToken, uid = j0.localId, H = { "content-type": "application/json", authorization: "Bearer " + token };

const val = (v) => v === null || v === undefined ? { nullValue: null } : typeof v === "boolean" ? { booleanValue: v } : typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : typeof v === "string" ? { stringValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } };
const js = (v) => "nullValue" in v ? null : "booleanValue" in v ? v.booleanValue : "integerValue" in v ? Number(v.integerValue) : "doubleValue" in v ? v.doubleValue
  : "stringValue" in v ? v.stringValue : "arrayValue" in v ? (v.arrayValue.values || []).map(js) : "mapValue" in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, js(x)])) : undefined;
const leerDoc = (d) => ({ id: d.name.split("/").pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, js(x)])) });
const lista = async (ruta) => { const out = []; let pt = ""; do { const r = await fetch(`${base}/${ruta}?pageSize=200${pt ? "&pageToken=" + pt : ""}`, { headers: H }); const j = await r.json(); if (!r.ok) { console.error("✖ " + ruta + " → " + ((j.error && j.error.status) || r.status)); process.exit(1); } out.push(...(j.documents || []).map(leerDoc)); pt = j.nextPageToken || ""; } while (pt); return out; };
const uno = async (ruta) => { const r = await fetch(`${base}/${ruta}`, { headers: H }); if (!r.ok) return null; return leerDoc(await r.json()); };

const marcar = async (id, estado, fichaId, nota) => {
  const campos = { estado, fichaId, nota: String(nota || "").slice(0, 300), actualizado: Date.now() };
  const mask = Object.keys(campos).map((k) => "updateMask.fieldPaths=" + k).join("&");
  const r = await fetch(`${base}/pedidosFichas/${encodeURIComponent(id)}?${mask}&currentDocument.exists=true`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, val(v)])) }) });
  if (!r.ok) { const e = await r.json().catch(() => ({})); console.error("✖ no se pudo marcar el pedido → " + ((e.error && e.error.status) || r.status) + " (¿están publicadas las reglas v6?)"); process.exit(1); }
};

if (cmd === "listar") {
  const bajar = args.includes("--bajar") ? args[args.indexOf("--bajar") + 1] : null;
  const ninos = Object.fromEntries((await lista("ninos")).map((n) => [n.id, n]));
  const pedidos = (await lista("pedidosFichas")).filter((p) => p.estado === "pedida").sort((a, b) => a.creado - b.creado);
  if (!pedidos.length) { console.log("No hay pedidos de ficha esperando."); process.exit(0); }
  for (const p of pedidos) {
    console.log(`\n▸ ${p.id} · área ${p.area} · para ${(p.para || []).map((k) => (ninos[k] ? ninos[k].alias + " (" + ninos[k].edad + " años)" : k)).join(" y ")}${p.fecha ? " · para el " + p.fecha : ""} · pidió ${p.por}\n  ${p.tema}`);
    const ad = p.adjuntos ? await lista(`pedidosFichas/${encodeURIComponent(p.id)}/adjuntos`) : [];
    for (const a of ad) {
      const m = /^data:([^;]*);base64,(.*)$/s.exec(a.datos || ""); const destino = bajar && m ? path.join(bajar, p.id + "-" + a.id + "-" + String(a.nombre).replace(/[^\w.-]/g, "_")) : null;
      if (destino) { fs.mkdirSync(bajar, { recursive: true }); fs.writeFileSync(destino, Buffer.from(m[2], "base64")); }
      console.log(`  📎 ${a.nombre} (${a.tipo}, ${Math.round((a.datos || "").length / 1000)} k)${destino ? " → " + destino : ""}`);
    }
  }
  console.log(`\n${pedidos.length} pedido(s). Para cada uno: armá la ficha, \`crear <id> <ficha.json> --aplicar\`.`);
} else if (cmd === "crear") {
  const [id, archivo] = [args[1], args[2]]; if (!id || !archivo) { console.error("Falta el pedido o la ficha."); process.exit(2); }
  const ped = await uno(`pedidosFichas/${encodeURIComponent(id)}`); if (!ped) { console.error("No existe el pedido " + id); process.exit(1); }
  if (ped.estado !== "pedida") { console.error("El pedido ya está «" + ped.estado + "»: no se arma otra ficha."); process.exit(1); }
  const crudo = JSON.parse(fs.readFileSync(archivo, "utf8")), objetivos = (await lista("objetivos")).map((o) => o.codigo);
  const ninos = (await lista("ninos")).map((n) => n.alias);
  const v = E.validarFicha({ ...crudo, area: ped.area, estado: "revision" }, { codigos: objetivos, nombres: ninos, importar: true });
  if (!v.ok) { console.error("La ficha no valida:\n  " + v.errores.join("\n  ")); process.exit(1); }
  const fichaId = "pedida-" + id.replace(/[^\w-]/g, "").slice(0, 40), falta = E.faltaParaAprobar(v.ficha);
  console.log(`  ficha ${fichaId} · «${v.ficha.titulo}» · área ${v.ficha.area} · ${v.ficha.q7.length}+${v.ficha.q10.length} ejercicios${falta.length ? " · le falta para aprobar: " + falta.join(", ") : " · lista para aprobar"}`);
  if (!aplicar) { console.log("(sin --aplicar: no se escribió nada)"); process.exit(0); }
  const d = E.docFicha({ ...v.ficha, estado: "revision" }, { uid, nombre: "Claude" }, Date.now());
  const r = await fetch(`${base}/fichas/${encodeURIComponent(fichaId)}?currentDocument.exists=false`, { method: "PATCH", headers: H, body: JSON.stringify({ fields: val(d).mapValue.fields }) });
  if (!r.ok) { const e = await r.json().catch(() => ({})); console.error("✖ no se pudo crear la ficha → " + ((e.error && e.error.status) || r.status)); process.exit(1); }
  await marcar(id, "lista", fichaId, "Armada en revisión: " + v.ficha.titulo);
  console.log("✓ ficha creada en revisión y pedido marcado lista: aparece en Timón → Escuela.");
} else {
  const [id, porque] = [args[1], args[2]]; if (!id || !porque || porque.startsWith("--")) { console.error("Falta el pedido o el porqué."); process.exit(2); }
  if (!aplicar) { console.log("(sin --aplicar: no se escribió nada)"); process.exit(0); }
  await marcar(id, "descartada", "", porque); console.log("✓ pedido descartado, con la razón a la vista en Timón.");
}
