// herramientas/informe.mjs — el INFORME automático de la escuela, leído por el agente (educacion-10, 7-dic-2026). SÓLO LEE.
//
// Mauro: «la consulta a la base de datos por parte de la IA para sacar datos estadísticos y resúmenes de actividades… que sirva para cuantificar la evolución y el trabajo
// cotidiano de los niños… para entregar a un asistente o un orientador pedagógico… o ante una inspección».
// Usa la MISMA cuenta que la pestaña «Informe» de padres.html (`informeEscuela` de educacion.js): el chat y la página no pueden dar números distintos.
//
//   node herramientas/informe.mjs [--desde AAAA-MM-DD] [--hasta AAAA-MM-DD] [--chico <alias>] [--json] [--html <archivo>]
//        sin fechas: los últimos 90 días. Imprime un resumen en texto (o el json entero). Con --html escribe el informe imprimible en ese archivo:
//        ese archivo lleva cómo se llaman los chicos y lo que escribieron — va a una carpeta temporal o a la bodega privada, NUNCA a un repo público.
//
// Necesita FB_ROLI_* o FB_PANEL_* en el entorno (nunca en un archivo). No escribe nada en la base.
import fs from "node:fs";
import * as E from "../educacion.js";

const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : undefined; };
const hoy = E.hoyISO(), hasta = opt("hasta") || hoy, desde = opt("desde") || E.sumarDias(hasta, -90);
const K = "AIzaSyBJHfPcCoYZkm7As--nMxeVieqFEKduAMk", P = "roli-467a4";
const base = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents`;
const mail = process.env.FB_ROLI_MAIL || process.env.FB_AGENTE_MAIL || process.env.FB_PANEL_MAIL, clave = process.env.FB_ROLI_CLAVE || process.env.FB_AGENTE_CLAVE || process.env.FB_PANEL_CLAVE;
if (!mail || !clave) { console.error("Faltan las credenciales del agente en el entorno."); process.exit(2); }
const j0 = await (await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + K, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: mail, password: clave, returnSecureToken: true }) })).json();
if (!j0.idToken) { console.error("No se pudo entrar:", j0.error && j0.error.message); process.exit(1); }
const H = { authorization: "Bearer " + j0.idToken };
const js = (v) => "nullValue" in v ? null : "booleanValue" in v ? v.booleanValue : "integerValue" in v ? Number(v.integerValue) : "doubleValue" in v ? v.doubleValue
  : "stringValue" in v ? v.stringValue : "arrayValue" in v ? (v.arrayValue.values || []).map(js) : "mapValue" in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, js(x)])) : undefined;
const leerDoc = (d) => ({ id: d.name.split("/").pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, js(x)])) });
// `trabajos` trae la miniatura en base64: se pide sin ella (mask) para no bajar fotos que el informe no usa.
const lista = async (col, campos) => { const out = []; let pt = ""; const m = campos ? campos.map((c) => "mask.fieldPaths=" + c).join("&") + "&" : "";
  do { const r = await fetch(`${base}/${col}?${m}pageSize=300${pt ? "&pageToken=" + pt : ""}`, { headers: H }); const j = await r.json(); if (!r.ok) { console.error("✖ " + col + " → " + ((j.error && j.error.status) || r.status)); process.exit(1); } out.push(...(j.documents || []).map(leerDoc)); pt = j.nextPageToken || ""; } while (pt);
  return out; };
const CAMPOS_TRABAJO = ["kidId", "fecha", "asignadaId", "fichaId", "fichaVersion", "tipo", "titulo", "enunciado", "respuesta", "fotos", "autoeval", "minutos", "reemplaza", "observacion", "hechos", "area", "proyectoId", "por", "creado"];
const [ninos, trabajos, evaluaciones, objetivos, fichas, proyectos, asignadas] = await Promise.all([lista("ninos"), lista("trabajos", CAMPOS_TRABAJO), lista("evaluaciones"), lista("objetivos"),
  lista("fichas", ["titulo", "area", "objetivos", "estado", "version"]), lista("proyectos", ["titulo"]), lista("asignadas", ["kidId", "fecha", "fichaId"])]);
const quien = opt("chico"), kid = quien ? (ninos.find((n) => String(n.alias).toLowerCase() === quien.toLowerCase()) || {}).id : "";
if (quien && !kid) { console.error("No hay un chico con ese nombre en la base."); process.exit(1); }
const inf = E.informeEscuela({ ninos, trabajos, evaluaciones, objetivos, fichas, proyectos, asignadas, desde, hasta, kidId: kid || "", hoy });
if (opt("html")) { fs.writeFileSync(opt("html"), '<!DOCTYPE html><html lang="es"><meta charset="utf-8"><title>Informe de la escuela en casa</title><link rel="stylesheet" href="https://maurogasta-crypto.github.io/roli/estilos.css"><main>' + E.informeHTML(inf) + "</main></html>"); console.log("✓ informe imprimible en " + opt("html")); }
if (args.includes("--json")) { console.log(JSON.stringify(inf, null, 1)); process.exit(0); }
const h = (m) => (m >= 60 ? Math.floor(m / 60) + " h " + (m % 60) + " min" : m + " min");
const T = inf.total;
console.log(`INFORME ${inf.desde} → ${inf.hasta} (${inf.habiles} días hábiles hasta ${inf.corte})`);
console.log(`  ${T.actividades} actividades · ${h(T.minutos)} · programadas ${T.programadas}, hechas ${T.hechas} · ${T.evaluadas} con observación de un adulto · ${T.fotos} fotos · ${inf.fichasUsadas} fichas distintas`);
for (const c of inf.chicos) {
  console.log(`\n▸ ${c.alias} (${c.edad} años): ${c.actividades} actividades en ${c.diasActivos}/${c.habiles} días · ${h(c.minutos)} (${h(c.minutosPorDia)} por día activo) · cumplimiento ${c.cumplimiento === null ? "—" : c.cumplimiento + " %"} (${c.hechas}/${c.programadas})`);
  console.log("  por tipo: " + (Object.entries(c.porTipo).map(([k, v]) => `${k} ${v.actividades} (${h(v.minutos)})`).join(" · ") || "—"));
  console.log("  por área: " + (Object.entries(c.porArea).map(([k, v]) => `${k} ${v.actividades}`).join(" · ") || "—"));
  console.log(`  objetivos: ${c.objetivos.logrados} logrados · ${c.objetivos.proceso} en proceso · ${c.objetivos.sin} sin evidencia (de ${c.objetivos.total}) — ` + c.objetivos.porLinea.map((l) => `${l.linea} ${l.logrados}+${l.proceso}/${l.total}`).join(" · "));
  if (c.evolucion.length) console.log("  evolución: " + c.evolucion.map((e) => `${e.codigo} ${e.de}→${e.a}`).join(" · "));
  console.log(`  evaluadas ${c.evaluadas}/${c.actividades}` + (c.logroMedio !== null ? ` · logro medio ${c.logroMedio}` : "") + ` · autoevaluación 😓${c.autoeval[1]} 🙂${c.autoeval[2]} 😎${c.autoeval[3]} · ${c.conObservacion} observaciones propias · ${c.fotos} fotos`);
  for (const a of c.avisos) console.log(`  ⚠ ${a.codigo}: ${a.texto}`);
  for (const w of c.semanas) console.log(`    semana ${w.semana}: ${w.actividades} act. · ${w.dias} días · ${h(w.minutos)}`);
}
