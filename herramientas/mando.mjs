// herramientas/mando.mjs — el ida y vuelta con el mando de Roli (22-dic-2026): el chat LEE lo que se probó y CORRIGE las órdenes, sin recargar el robot.
//   node herramientas/mando.mjs pruebas [--ultimas 10] [--todo]     qué se probó, qué funcionó, qué falló y dónde (--todo: con el registro entero)
//   node herramientas/mando.mjs ver [<id>]                          las listas de órdenes y su versión
//   node herramientas/mando.mjs poner <id> <orden.json> [--aplicar] crea la lista o la corrige: sube la versión en 1 y guarda la anterior en `_historial`
//   node herramientas/mando.mjs apagar <id> --aplicar               deja de mostrarse (no se borra)
// orden.json: { nombre, para, lineas: [...], nota } — `nota` dice QUÉ CAMBIÓ y se ve en el teléfono. Se valida igual que en la pantalla (ordenes.js).
// Sólo a pedido de una persona en el chat. Las pruebas las crea quien maneja: acá sólo se leen. Lo que escribieron los chicos no se copia a un repo público.
// Necesita FB_ROLI_* o FB_PANEL_* en el entorno (nunca en un archivo) y las reglas v14 publicadas.
import fs from "node:fs"; import * as O from "../ordenes.js";
const args = process.argv.slice(2), cmd = args[0], aplicar = args.includes("--aplicar"), op = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
if (!["pruebas", "ver", "poner", "apagar"].includes(cmd)) { console.error("uso: mando.mjs pruebas [--ultimas N] [--todo] | ver [<id>] | poner <id> <orden.json> [--aplicar] | apagar <id> --aplicar"); process.exit(2); }
const K = "AIzaSyBJHfPcCoYZkm7As--nMxeVieqFEKduAMk", base = "https://firestore.googleapis.com/v1/projects/roli-467a4/databases/(default)/documents";
const mail = process.env.FB_ROLI_MAIL || process.env.FB_AGENTE_MAIL || process.env.FB_PANEL_MAIL, clave = process.env.FB_ROLI_CLAVE || process.env.FB_AGENTE_CLAVE || process.env.FB_PANEL_CLAVE;
if (!mail || !clave) { console.error("Faltan las credenciales del agente en el entorno."); process.exit(2); }
const j0 = await (await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + K, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: mail, password: clave, returnSecureToken: true }) })).json();
if (!j0.idToken) { console.error("No se pudo entrar:", j0.error && j0.error.message); process.exit(1); }
const uid = j0.localId, H = { "content-type": "application/json", authorization: "Bearer " + j0.idToken };
const val = (v) => v === null || v === undefined ? { nullValue: null } : typeof v === "boolean" ? { booleanValue: v } : typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === "string" ? { stringValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : { mapValue: { fields: campos(v) } };
const campos = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, val(x)]));
const js = (v) => "booleanValue" in v ? v.booleanValue : "integerValue" in v ? Number(v.integerValue) : "doubleValue" in v ? v.doubleValue : "stringValue" in v ? v.stringValue : "arrayValue" in v ? (v.arrayValue.values || []).map(js) : "mapValue" in v ? deFb(v.mapValue) : null;
const deFb = (d) => Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, js(x)]));
const pedir = async (ruta, o = {}) => { const r = await fetch(base + ruta, { headers: H, ...o }), j = await r.json(); if (r.status === 404 && !o.method) return null; if (!r.ok) { console.error("✖ " + ((j.error && j.error.status) || r.status) + (r.status === 403 ? ": ¿están publicadas las reglas v14?" : "")); process.exit(1); } return j; };
if (cmd === "pruebas") {
  const n = Number(op("--ultimas", 10)) || 10, j = await pedir(":runQuery", { method: "POST", body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "mandoPruebas" }], orderBy: [{ field: { fieldPath: "creado" }, direction: "DESCENDING" }], limit: n } }) });
  const P = j.filter((x) => x.document).map((x) => deFb(x.document)); if (!P.length) console.log("Todavía no hay pruebas guardadas.");
  for (const p of P.reverse()) { const t = O.textoPrueba(p); console.log("\n── " + new Date(p.creado).toLocaleString("es-UY", { timeZone: "America/Montevideo" }) + " · " + (p.por || "?") + "\n" + (args.includes("--todo") ? t : t.split("\nRegistro:")[0])); }
} else if (cmd === "ver") {
  const j = await pedir("/mandoOrdenes?pageSize=100"); for (const d of (j && j.documents) || []) { const id = d.name.split("/").pop(), o = deFb(d); if (args[1] && args[1] !== id) continue; console.log("▸ " + id + " · " + o.nombre + " v" + o.version + (o.activa ? "" : " (apagada)") + (o.nota ? " · " + o.nota : "")); if (args[1]) console.log("  " + o.lineas.join("\n  ")); }
} else {
  const id = args[1]; if (!/^[a-z0-9-]{2,40}$/.test(id || "") || /^f-/.test(id)) { console.error("El id va en minúsculas, con guiones (y «f-» es de las de fábrica)."); process.exit(2); }
  const d = await pedir("/mandoOrdenes/" + id), antes = d && deFb(d); if (cmd === "apagar" && !antes) { console.error("No existe."); process.exit(1); }
  const o = cmd === "apagar" ? { ...antes, activa: false } : { ...(antes || {}), activa: true, nota: "", ...JSON.parse(fs.readFileSync(args[2], "utf8")) }, mal = O.validarOrden(o);
  if (mal.length) { console.error("✖ " + mal.join("\n✖ ")); process.exit(1); }
  if (antes && cmd === "poner" && !o.nota) { console.error("✖ falta `nota`: qué cambió (se lee en el teléfono)."); process.exit(1); }
  const nuevo = O.docOrden({ ...o, version: antes ? antes.version + 1 : 1, creado: antes && antes.creado }, { uid, nombre: "Claude" });
  console.log(id + " · " + nuevo.nombre + " v" + nuevo.version + (nuevo.nota ? " · " + nuevo.nota : "") + "\n  " + nuevo.lineas.join("\n  ")); if (!aplicar) { console.log("(sólo validado; con --aplicar se guarda)"); process.exit(0); }
  if (antes) await pedir("/_historial", { method: "POST", body: JSON.stringify({ fields: campos({ ruta: "mandoOrdenes/" + id, antes, que: "mando.mjs " + cmd, uid, creado: Date.now() }) }) });
  await pedir("/mandoOrdenes/" + id + (antes ? "?currentDocument.updateTime=" + encodeURIComponent(d.updateTime) : "?currentDocument.exists=false"), { method: "PATCH", body: JSON.stringify({ fields: campos(nuevo) }) }); console.log("✓ guardada: el teléfono la recibe al momento");
}
