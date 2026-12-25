/* ═══════════════════════════════════════════════════════════════════════
   educacion.js — la lógica del programa educativo, SIN DOM NI RED.
   Sello: educacion-13 (8-dic-2026: la CLASE DE MÚSICA que llega de BandoMaps —tipo `musica`, campo `musica`, `MUSICA`, `docMusica`, `textoMusica`—); educacion-12 (7-dic-2026: SELLOS DE TIEMPO —`canonico`, `textoSellado`, `huella`, `manifiestoSellos`, `leerManifiesto`, `docSello`, y el 🔒 en el informe—); educacion-11 (7-dic-2026: el área «Música y arte» —`art`— y la línea de objetivos `ART`, para el trabajo cotidiano con instrumentos y BandoMaps); educacion-10 (7-dic-2026: el INFORME automático —`informeEscuela`, `informeHTML`— para el orientador o una inspección); educacion-5 (5-dic-2026: el rol «casa», la sesión de la casa en el aparato de los chicos;
   educacion-4: las misiones de «Roli va a la escuela» también viven en la base: `referencia` y `orden`;
   educacion-3: los contenidos salen del código y viven sólo en la base; el presupuesto de las fotos;
   educacion-2: `docUsuario`). Se prueba con `node pruebas-sitio.mjs`.

   Qué hace: arma los documentos con EXACTAMENTE los campos que dejan las
   reglas (`firestore.rules`), valida las fichas que se importan o se editan,
   proyecta la ficha de un día para un chico (sin objetivo ni clave), calcula
   los niveles de logro y arma la carpeta para el orientador.

   Nada de esto toca Firebase: el contacto con el SDK es sólo `firebase-init.js`.
   ═══════════════════════════════════════════════════════════════════════ */
export const VERSION = "educacion-15";   // educacion-15 (9-dic-2026): las etapas de la guía importada nombran imágenes por id y la importación las comprueba contra las cargadas (`ctx.imagenes`); educacion-14: la importación acepta la guía y los fundamentos de cada ficha; educacion-13 la clase de música

export const AREAS = { mat: "Matemática", cie: "Ciencias", len: "Lengua", vid: "Vida diaria", art: "Música y arte" };   // art: educacion-11 (7-dic-2026, Mauro: «el aprendizaje dentro del área musical artística… un trabajo cotidiano con instrumentos»)
export const LINEAS = { LEN: "Lengua y bilingüismo", MAT: "Matemática y pensamiento computacional", NAT: "Ciencias naturales y ambiente", SOC: "Ciencias sociales y ciudadanía", DEM: "Vida democrática y autonomía", PRO: "Proyectos", ART: "Música y educación artística" };
export const ESTADOS_FICHA = { borrador: "Borrador", revision: "En revisión", aprobada: "Aprobada", archivada: "Archivada" };
export const ESTADOS_PROYECTO = ["Idea", "En diseño", "Aprobado", "En curso", "Terminado"];
export const NIVELES = ["Sin evidencia", "En exploración", "Con ayuda", "Por sí solo"];
export const TIPOS_TRABAJO = { ficha: "Ficha", roli: "Roli", proyecto: "Proyecto", asamblea: "Asamblea", exploracion: "Exploración", vida: "Vida cotidiana", musica: "Música" };

/* LOS CONTENIDOS NO VIVEN ACÁ (Mauro, 5-dic-2026: «tiene que estar publicado en la base y no en el html público»).
   El programa (`programa/general.documento`), los objetivos (`objetivos/`) y las fichas (`fichas/`) están sólo en la base
   `roli-467a4` y se editan desde padres.html. La copia de partida está en el repo PRIVADO `bodega` (escuela/) y se carga con
   `herramientas/cargar-contenido.mjs`. Acá queda sólo la FORMA: áreas, líneas, estados, niveles y cómo es un código. */
export const lineaDe = (codigo) => String(codigo || "").slice(0, 3);
export const RE_CODIGO = /^[A-Z]{3}\d{1,2}-\d{1,2}$/;

export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const limpiar = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const txt = (x, max) => String(x == null ? "" : x).trim().slice(0, max);

/* ── Fechas (siempre «AAAA-MM-DD»; la cuenta es en UTC para que no dependa de la zona) ─────────── */
const P = (iso) => { const [y, m, d] = String(iso).split("-").map(Number); return Date.UTC(y, m - 1, d); };
const F = (ms) => new Date(ms).toISOString().slice(0, 10);
const p2 = (n) => String(n).padStart(2, "0");
export const hoyISO = (d = new Date()) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
export const esFecha = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && F(P(s)) === s;
export const sumarDias = (iso, n) => F(P(iso) + n * 864e5);
export const diaSemana = (iso) => new Date(P(iso)).getUTCDay();
export const lunesDe = (iso) => { const d = diaSemana(iso); return sumarDias(iso, d === 0 ? -6 : 1 - d); };
export const semana = (iso) => [0, 1, 2, 3, 4].map((i) => sumarDias(lunesDe(iso), i));
export const etiquetaDia = (iso) => ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][diaSemana(iso)] + " " + Number(String(iso).slice(8));
export const diasHabiles = (desde, hasta) => { const out = []; for (let d = desde; d <= hasta; d = sumarDias(d, 1)) if (diaSemana(d) % 6 !== 0) out.push(d); return out; };
export const idAsignada = (fecha, kidId) => fecha + "_" + kidId;
export const fechaDeMs = (ms) => hoyISO(new Date(ms));

/* ── El dibujo de una ficha: SVG saneado con lista de etiquetas y atributos permitidos ─────────── */
const SVG_TAGS = new Set(["svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text"]);
const SVG_ATTRS = new Set(["viewBox", "xmlns", "role", "aria-label", "x", "y", "x1", "x2", "y1", "y2", "cx", "cy", "r", "rx", "ry", "width", "height", "d", "points", "fill", "stroke", "stroke-width", "stroke-linejoin", "stroke-linecap", "stroke-dasharray", "transform", "font-size", "font-family", "font-weight", "text-anchor", "opacity"]);
/** Devuelve el SVG limpio, o "" si no hay un <svg> usable. Sin scripts, estilos, imágenes, enlaces ni eventos. */
export function sanearSvg(src) {
  const s = String(src || "");
  if (!/<svg[\s>]/i.test(s)) return "";
  let out = "", pila = [], i = 0;
  const re = /<\/?([a-zA-Z][\w:-]*)((?:\s+[^<>]*?)?)\s*(\/?)>/g;
  let m, ultimo = 0;
  while ((m = re.exec(s))) {
    const texto = s.slice(ultimo, m.index); ultimo = re.lastIndex;
    if (texto.trim() && pila[pila.length - 1] === "text") out += esc(texto);
    const cierre = m[0][1] === "/", tag = m[1].toLowerCase();
    if (!SVG_TAGS.has(tag)) continue;
    if (cierre) { if (pila[pila.length - 1] === tag) { out += "</" + tag + ">"; pila.pop(); } continue; }
    let attrs = "";
    for (const a of m[2].matchAll(/([a-zA-Z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      const n = a[1] === "viewbox" ? "viewBox" : a[1], v = a[2] != null ? a[2] : a[3];
      if (!SVG_ATTRS.has(n) || /javascript:|url\(|data:|[<>]|&#|expression\(/i.test(v)) continue;
      attrs += " " + n + '="' + esc(v) + '"';
    }
    if (tag === "svg" && !pila.length) attrs = attrs.replace(/ xmlns="[^"]*"/, "") + ' xmlns="http://www.w3.org/2000/svg"';
    if (m[3] === "/") out += "<" + tag + attrs + "/>"; else { out += "<" + tag + attrs + ">"; pila.push(tag); }
  }
  while (pila.length) out += "</" + pila.pop() + ">";
  return /^<svg[\s>]/.test(out) ? out.slice(0, 20000) : "";
}

/* ── Validar una ficha (al importarla desde Claude o al editarla) ──────────────────────────────── */
const lista = (x, max, largo, nombre, errores) => {
  if (x == null || x === "") return [];
  if (!Array.isArray(x)) { errores.push(nombre + " tiene que ser una lista."); return []; }
  if (x.length > max) errores.push(nombre + ": máximo " + max + " renglones.");
  return x.slice(0, max).map((r, i) => { const t = String(r == null ? "" : r).trim(); if (t.length > largo) errores.push(nombre + " " + (i + 1) + ": pasa de " + largo + " letras."); return t.slice(0, largo); }).filter(Boolean);
};
/** ctx: { codigos: Set|Array de objetivos que existen (opcional), nombres: [alias de los chicos], importar: true si viene de afuera }.
 *  Devuelve { ok, errores, avisos, ficha } y nunca tira. */
export function validarFicha(o, ctx = {}) {
  const errores = [], avisos = [];
  if (!o || typeof o !== "object" || Array.isArray(o)) return { ok: false, errores: ["La ficha tiene que ser un objeto."], avisos, ficha: null };
  const titulo = txt(o.titulo, 100); if (!titulo) errores.push("Falta el título.");
  if (String(o.titulo || "").trim().length > 100) errores.push("El título pasa de 100 letras.");
  const area = String(o.area || ""); if (!AREAS[area]) errores.push("El área tiene que ser " + Object.keys(AREAS).join(", ") + ".");
  const objetivos = lista(o.objetivos, 3, 20, "objetivos", errores);
  const codigos = ctx.codigos ? new Set(ctx.codigos) : null;
  for (const c of objetivos) { if (!RE_CODIGO.test(c)) errores.push("«" + c + "» no parece un código de objetivo (ej. MAT7-2)."); else if (codigos && codigos.size && !codigos.has(c)) errores.push("El objetivo «" + c + "» no existe en el programa."); }
  const q7 = lista(o.q7, 8, 400, "q7", errores), q10 = lista(o.q10, 8, 400, "q10", errores);
  if (!q7.length) errores.push("Faltan los ejercicios de 7 años (q7)."); if (!q10.length) errores.push("Faltan los ejercicios de 10 años (q10).");
  const r = o.roli && typeof o.roli === "object" ? o.roli : {};
  const comandos = lista(r.comandos, 30, 80, "roli.comandos", errores);
  for (const c of comandos) if (/[^\x20-\x7E]/.test(c)) errores.push("El comando «" + c + "» tiene tildes o signos raros: las órdenes de Roli van sin tildes.");
  const roli = { mision: txt(r.mision, 100), comandos, nota: txt(r.nota, 300) };
  const clave = txt(o.clave, 2000), aviso = txt(o.aviso, 200);
  let fuentes = lista((o.fuentes || []).map ? (o.fuentes || []).map((f) => (f && typeof f === "object" ? [f.titulo, f.url, f.fecha].filter(Boolean).join(" · ") : f)) : o.fuentes, 6, 300, "fuentes", errores);
  const img = o.img ? sanearSvg(o.img) : ""; if (o.img && !img) errores.push("El dibujo no es un SVG válido (sólo se aceptan formas, líneas y texto).");
  const estado = ctx.importar ? (["borrador", "revision"].includes(o.estado) ? o.estado : "revision") : (ESTADOS_FICHA[o.estado] ? o.estado : "borrador");
  const prohibidos = (ctx.nombres || []).map((n) => String(n).trim()).filter((n) => n.length >= 3);
  const todo = [titulo, ...q7, ...q10, clave, roli.nota, aviso, ...fuentes].join(" \n ").toLowerCase();
  for (const n of prohibidos) if (new RegExp("(^|[^a-záéíóúñ])" + n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^a-záéíóúñ])").test(todo)) errores.push("El texto menciona el nombre «" + n + "»: las fichas no llevan nombres de los chicos.");
  if (!fuentes.length && !aviso) avisos.push("Sin fuentes ni aviso de «elaboración propia».");
  const linea = LINEAS[o.linea] ? o.linea : "";
  const ficha = { titulo, area, linea, objetivos, q7, q10, img, roli, clave, fuentes, aviso, estado, version: Number.isFinite(Number(o.version)) && Number(o.version) >= 1 ? Math.floor(Number(o.version)) : 1, orden: Number.isFinite(Number(o.orden)) ? Number(o.orden) : 0 };
  return { ok: !errores.length, errores, avisos, ficha };
}

/** Lo que falta para aprobar una ficha (lista de pendientes; vacía = se puede aprobar). */
export function faltaParaAprobar(f) {
  const falta = [];
  if (!f.objetivos || !f.objetivos.length) falta.push("elegir al menos un objetivo");
  if (!f.clave) falta.push("escribir la clave de respuestas");
  if (!(f.fuentes && f.fuentes.length) && !f.aviso) falta.push("poner la fuente o el aviso de elaboración propia");
  if (!f.q7 || !f.q7.length || !f.q10 || !f.q10.length) falta.push("ejercicios para las dos edades");
  return falta;
}

/** Entiende lo que pega la persona: el formato `edu-ficha-1`, una lista o una sola ficha. */
export function leerImportacion(texto, ctx = {}) {
  let o; try { o = JSON.parse(String(texto || "").replace(/^﻿/, "").trim().replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch (e) { return { ok: false, errores: ["No es un JSON válido: " + e.message], fichas: [] }; }
  const lista = Array.isArray(o) ? o : Array.isArray(o && o.fichas) ? o.fichas : o && typeof o === "object" ? [o] : [];
  if (!lista.length) return { ok: false, errores: ["No encontré ninguna ficha."], fichas: [] };
  const fichas = lista.map((x, i) => {
    const v = { n: i + 1, ...validarFicha(x, { ...ctx, importar: true }) };
    // educacion-14/15 (9-dic-2026): una ficha puede traer su GUÍA y sus FUNDAMENTOS; las imágenes de la guía se nombran por id y llegan aparte (ctx.imagenes); se validan igual que al editarlas y se guardan con la ficha
    if (x && x.guia != null) { const g = validarGuia({ ...x.guia, titulo: v.ficha ? v.ficha.titulo : "" }, { nombres: ctx.nombres, imagenes: ctx.imagenes || [] }); v.guia = g.ok ? g.guia : null; for (const e of g.errores) v.errores.push("Guía: " + e); }
    if (x && x.fundamentos != null) { const g = validarFundamentos(x.fundamentos, { codigos: ctx.codigos, nombres: ctx.nombres }); v.fundamentos = g.ok ? g.fundamentos : null; for (const e of g.errores) v.errores.push("Fundamentos: " + e); }
    v.ok = !v.errores.length; return v;
  });
  return { ok: fichas.every((f) => f.ok), errores: [], fichas };
}

/* ── Los documentos, con exactamente los campos de las reglas ──────────────────────────────────── */
export const docFicha = (f, { uid, nombre }, ahora = Date.now(), previo = null) => ({
  titulo: f.titulo, area: f.area, linea: f.linea || "", objetivos: f.objetivos || [], q7: f.q7, q10: f.q10, img: f.img || "", roli: f.roli || { mision: "", comandos: [], nota: "" },
  clave: f.clave || "", fuentes: f.fuentes || [], aviso: f.aviso || "", estado: f.estado, version: f.version, orden: f.orden || 0,
  uid: previo ? previo.uid : uid, por: previo ? previo.por : txt(nombre, 40), creado: previo ? previo.creado : ahora, actualizado: ahora,
});
export const docFichaVersion = (id, f, { uid, nombre }, ahora = Date.now()) => ({ fichaId: id, version: f.version, contenido: { titulo: f.titulo, area: f.area, linea: f.linea || "", objetivos: f.objetivos || [], q7: f.q7, q10: f.q10, img: f.img || "", roli: f.roli, clave: f.clave || "", fuentes: f.fuentes || [], aviso: f.aviso || "" }, uid, por: txt(nombre, 40), creado: ahora });

/** La ficha de un día para un chico: la edad decide los ejercicios; NO lleva objetivos ni clave. */
export function proyectarAsignada(f, nino, fecha, puntos, { uid, nombre }, ahora = Date.now()) {
  if (!esFecha(fecha)) throw new Error("La fecha no es válida.");
  if (!nino || !nino.kidId) throw new Error("Falta elegir al chico.");
  const items = Number(nino.edad) === 7 ? f.q7 : f.q10;
  if (!items || !items.length) throw new Error("La ficha no tiene ejercicios para " + nino.edad + " años.");
  return { kidId: nino.kidId, fecha, fichaId: f.id, fichaVersion: f.version, titulo: f.titulo, area: f.area, items: items.slice(0, 8), img: sanearSvg(f.img), roli: { mision: (f.roli && f.roli.mision) || "", comandos: (f.roli && f.roli.comandos) || [], nota: (f.roli && f.roli.nota) || "" }, puntos: Number(puntos) || 0, uid, por: txt(nombre, 40), creado: ahora };
}

export const docNino = ({ alias, edad, intereses, activo = true }, { uid }, ahora = Date.now()) => {
  const a = txt(alias, 30); if (!a) throw new Error("Falta cómo se lo llama."); if (![7, 10].includes(Number(edad))) throw new Error("La edad del programa es 7 o 10.");
  return { alias: a, edad: Number(edad), intereses: (intereses || []).map((x) => txt(x, 30)).filter(Boolean).slice(0, 8), activo: !!activo, uid, actualizado: ahora };
};
export const docObjetivo = ({ codigo, texto, equivalencias, activo = true }, { uid }, ahora = Date.now()) => {
  if (!RE_CODIGO.test(codigo)) throw new Error("El código tiene que ser como MAT7-2."); const t = txt(texto, 200); if (!t) throw new Error("Falta el texto del objetivo.");
  const e = equivalencias || {};
  return { codigo, linea: lineaDe(codigo), edad: /\d+/.exec(codigo)[0] === "7" ? 7 : 10, texto: t, equivalencias: { uy: txt(e.uy, 200), br: txt(e.br, 200), ar: txt(e.ar, 200) }, activo: !!activo, uid, actualizado: ahora };
};
export const docProyecto = ({ titulo, estado, objetivos, edades, duracion, roli, nota }, { uid }, ahora = Date.now()) => {
  const t = txt(titulo, 100); if (!t) throw new Error("Falta el título del proyecto.");
  return { titulo: t, estado: ESTADOS_PROYECTO.includes(estado) ? estado : "Idea", objetivos: String(objetivos || "").split(/[,\s]+/).filter((c) => RE_CODIGO.test(c)).slice(0, 8), edades: txt(edades, 20), duracion: txt(duracion, 80), roli: txt(roli, 200), nota: txt(nota, 1000), uid, actualizado: ahora };
};
export const docDecision = ({ pregunta, opciones, elegida }, { uid }, ahora = Date.now()) => {
  const q = txt(pregunta, 200); if (!q) throw new Error("Falta la pregunta.");
  const o = (Array.isArray(opciones) ? opciones : String(opciones || "").split("\n")).map((x) => txt(x, 120)).filter(Boolean).slice(0, 6);
  return { pregunta: q, opciones: o, elegida: o.includes(elegida) ? elegida : "", uid, actualizado: ahora };
};
/** El programa general: la orientación (va a la carpeta) y el DOCUMENTO completo (markdown), que vive sólo en la base. */
export const DOCUMENTO_MAX = 200000;
export const docPrograma = ({ orientacion, documento, lineas, version }, { uid, nombre }, ahora = Date.now()) => {
  const d = String(documento == null ? "" : documento);
  if (d.length > DOCUMENTO_MAX) throw new Error("El programa pasa de " + DOCUMENTO_MAX + " letras.");
  return { orientacion: txt(orientacion, 2000), documento: d, lineas: lineas || LINEAS, version: Number(version) || 1, uid, por: txt(nombre, 40), actualizado: ahora };
};

export const docProgramaVersion = ({ version, documento }, { uid, nombre }, ahora = Date.now()) => ({ version: Number(version) || 1, documento: String(documento || "").slice(0, DOCUMENTO_MAX), uid, por: txt(nombre, 40), creado: ahora });

/** Markdown sencillo a HTML SEGURO (todo se escapa primero): títulos, listas, tablas, citas, separadores, negrita, cursiva y código.
 *  Los enlaces se muestran como texto (no se abre nada desde el programa). */
export function mdAHtml(md) {
  const enLinea = (t) => esc(t).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>").replace(/&lt;br&gt;/g, "<br>");
  const out = [], L = String(md || "").replace(/\r/g, "").split("\n");
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    if (!l.trim()) continue;
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)$/))) { out.push("<h" + (m[1].length + 1) + ">" + enLinea(m[2]) + "</h" + (m[1].length + 1) + ">"); continue; }
    if (/^\s*(---|\*\*\*)\s*$/.test(l)) { out.push("<hr>"); continue; }
    if (/^\s*\|/.test(l)) {
      const filas = []; while (i < L.length && /^\s*\|/.test(L[i])) filas.push(L[i++]); i--;
      const celdas = (f) => f.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const cuerpo = filas.filter((f) => !/^\s*\|[\s:|-]+\|\s*$/.test(f));
      out.push("<table>" + cuerpo.map((f, k) => "<tr>" + celdas(f).map((c) => (k ? "<td>" : "<th>") + enLinea(c) + (k ? "</td>" : "</th>")).join("") + "</tr>").join("") + "</table>"); continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const it = []; while (i < L.length && /^\s*([-*]|\d+\.)\s+/.test(L[i])) it.push(L[i++].replace(/^\s*([-*]|\d+\.)\s+(\[[ x]\]\s*)?/, "")); i--;
      out.push("<ul>" + it.map((x) => "<li>" + enLinea(x) + "</li>").join("") + "</ul>"); continue;
    }
    if (/^>\s?/.test(l)) { out.push("<blockquote>" + enLinea(l.replace(/^>\s?/, "")) + "</blockquote>"); continue; }
    const par = [l]; while (i + 1 < L.length && L[i + 1].trim() && !/^(#|\s*\||\s*[-*]\s|\s*\d+\.\s|>|---)/.test(L[i + 1])) par.push(L[++i]);
    out.push("<p>" + enLinea(par.join(" ")) + "</p>");
  }
  return out.join("\n");
}
/** La GUÍA COMPLETA de una ficha (educacion-7, 7-dic-2026, Mauro: «tiene que generarse por la ficha un html que contenga las imágenes […] con todas las etapas, fotos,
 *  descripciones y pasos, para que el adulto pueda ir siguiendo y acompañando con los niños esa actividad»). Vive en la base (`guias/{fichaId}`, con las fotos en
 *  `guias/{fichaId}/imagenes/{id}`): nada de su contenido está en el HTML, que es una plantilla (`guia.html`) que lo pinta tras iniciar sesión y no se deja indexar.
 *  El agente la propone junto con la ficha y las personas la editan desde Timón antes de aprobar. NO lleva la clave de respuestas (esa sigue sólo en `fichas`). */
export const GUIA = { intro: 800, materiales: 14, material: 120, seguridad: 8, aviso: 300, etapas: 16, titulo: 100, texto: 1500, pasos: 14, paso: 300, imagenesPorEtapa: 4, pie: 200, imagenMax: 200000, imagenLado: 1100 };
export const emptyGuia = () => ({ titulo: "", intro: "", materiales: [], seguridad: [], etapas: [] });
export function validarGuia(g, ctx = {}) {
  const errores = [], o = g && typeof g === "object" ? g : {};
  const lista = (v, max, largo) => (Array.isArray(v) ? v : []).map((x) => txt(x, largo)).filter(Boolean).slice(0, max);
  const ids = ctx.imagenes ? new Set(ctx.imagenes) : null;
  const etapas = (Array.isArray(o.etapas) ? o.etapas : []).slice(0, GUIA.etapas).map((e, n) => {
    const t = txt(e && e.titulo, GUIA.titulo); if (!t) errores.push("La etapa " + (n + 1) + " no tiene título.");
    const imagenes = (Array.isArray(e && e.imagenes) ? e.imagenes : []).slice(0, GUIA.imagenesPorEtapa).map((im) => ({ id: txt(im && im.id, 60), pie: txt(im && im.pie, GUIA.pie) })).filter((im) => im.id);
    for (const im of imagenes) { if (!/^[\w-]{1,60}$/.test(im.id)) errores.push("La imagen «" + im.id + "» tiene un nombre raro."); else if (ids && !ids.has(im.id)) errores.push("La etapa " + (n + 1) + " nombra una imagen que no está cargada («" + im.id + "»)."); }
    return { titulo: t, texto: txt(e && e.texto, GUIA.texto), pasos: lista(e && e.pasos, GUIA.pasos, GUIA.paso), aviso: txt(e && e.aviso, GUIA.aviso), imagenes };
  });
  if ((Array.isArray(o.etapas) ? o.etapas.length : 0) > GUIA.etapas) errores.push("Hasta " + GUIA.etapas + " etapas.");
  const guia = { titulo: txt(o.titulo, GUIA.titulo), intro: txt(o.intro, GUIA.intro), materiales: lista(o.materiales, GUIA.materiales, GUIA.material), seguridad: lista(o.seguridad, GUIA.seguridad, GUIA.aviso), etapas };
  const prohibidos = (ctx.nombres || []).map((n) => String(n).trim()).filter((n) => n.length >= 3);
  const todo = [guia.intro, ...guia.materiales, ...guia.seguridad, ...etapas.flatMap((e) => [e.titulo, e.texto, e.aviso, ...e.pasos, ...e.imagenes.map((i) => i.pie)])].join(" \n ").toLowerCase();
  for (const n of prohibidos) if (new RegExp("(^|[^a-záéíóúñ])" + n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^a-záéíóúñ])").test(todo)) errores.push("El texto menciona el nombre «" + n + "»: las guías no llevan nombres de los chicos.");
  if (!guia.etapas.length) errores.push("Falta al menos una etapa.");
  return { ok: !errores.length, errores, guia };
}
export const docGuia = (g, { uid, nombre }, ahora = Date.now(), previo = null) => ({ titulo: g.titulo || "", intro: g.intro, materiales: g.materiales, seguridad: g.seguridad, etapas: g.etapas, version: previo ? (previo.version || 1) + 1 : 1,
  uid: previo ? previo.uid : uid, por: previo ? previo.por : txt(nombre, 40), creado: previo ? previo.creado : ahora, actualizado: ahora });
export const docImagenGuia = ({ nombre, datos }, { uid }, ahora = Date.now()) => ({ nombre: txt(nombre, 120), datos: String(datos || ""), uid, creado: ahora });

/** Los FUNDAMENTOS de una ficha (educacion-8, 7-dic-2026, Mauro: «la misma ficha tendrá guardado dos contenidos: el que se muestra a los niños y otro que son los argumentos,
 *  fundamentos pedagógicos y orientaciones para el padre… siempre ligados a la propuesta del programa y a las orientaciones pedagógicas que se buscan en cada ficha y en el proyecto general»).
 *  Documento `fundamentos/{fichaId}`: SÓLO lo leen los adultos y el agente (los chicos no ven objetivos ni fundamentos). Cada objetivo de la ficha lleva su «cómo lo trabaja». */
export const FUND = { enfoque: 1500, programa: 1000, objetivos: 3, como: 400, orientaciones: 10, orientacion: 400, observar: 8, observa: 300 };
export const emptyFundamentos = () => ({ enfoque: "", programa: "", objetivos: [], orientaciones: [], observar: [] });
export function validarFundamentos(g, ctx = {}) {
  const errores = [], o = g && typeof g === "object" ? g : {};
  const lista = (v, max, largo) => (Array.isArray(v) ? v : []).map((x) => txt(x, largo)).filter(Boolean).slice(0, max);
  const cods = ctx.codigos ? new Set(ctx.codigos) : null;
  const objetivos = (Array.isArray(o.objetivos) ? o.objetivos : []).slice(0, FUND.objetivos).map((x) => ({ codigo: txt(x && x.codigo, 30), como: txt(x && x.como, FUND.como) })).filter((x) => x.codigo);
  for (const x of objetivos) { if (cods && !cods.has(x.codigo)) errores.push("«" + x.codigo + "» no es un objetivo del programa."); if (!x.como) errores.push("Falta decir cómo trabaja la ficha el objetivo " + x.codigo + "."); }
  const f = { enfoque: txt(o.enfoque, FUND.enfoque), programa: txt(o.programa, FUND.programa), objetivos, orientaciones: lista(o.orientaciones, FUND.orientaciones, FUND.orientacion), observar: lista(o.observar, FUND.observar, FUND.observa) };
  if (!f.enfoque) errores.push("Falta el enfoque: por qué se propone esta ficha.");
  if (!f.orientaciones.length) errores.push("Falta al menos una orientación para el adulto.");
  const prohibidos = (ctx.nombres || []).map((n) => String(n).trim()).filter((n) => n.length >= 3);
  const todo = [f.enfoque, f.programa, ...objetivos.map((x) => x.como), ...f.orientaciones, ...f.observar].join(" \n ").toLowerCase();
  for (const n of prohibidos) if (new RegExp("(^|[^a-záéíóúñ])" + n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^a-záéíóúñ])").test(todo)) errores.push("El texto menciona el nombre «" + n + "»: los fundamentos no llevan nombres de los chicos.");
  return { ok: !errores.length, errores, fundamentos: f };
}
export const docFundamentos = (f, { uid, nombre }, ahora = Date.now(), previo = null) => ({ enfoque: f.enfoque, programa: f.programa, objetivos: f.objetivos, orientaciones: f.orientaciones, observar: f.observar, version: previo ? (previo.version || 1) + 1 : 1,
  uid: previo ? previo.uid : uid, por: previo ? previo.por : txt(nombre, 40), creado: previo ? previo.creado : ahora, actualizado: ahora });

/** La versión ANTERIOR de una guía o de unos fundamentos, guardada antes de cada edición (educacion-8): `contenidoVersiones` sólo se crea, nunca se cambia. */
export const docContenidoVersion = (fichaId, tipo, version, contenido, { uid, nombre }, ahora = Date.now()) => ({ fichaId, tipo, version: Number(version) || 1, datos: JSON.stringify(contenido).slice(0, 299000), uid, por: txt(nombre, 40), creado: ahora });

/** Un PEDIDO de ficha (educacion-6, 7-dic-2026, Mauro: «solicitar el armado de una ficha en base a un contenido o un material […] se puede agregar una imagen o documento
 *  para que llegue con el pedido en la corrida diaria»). Lo escribe un adulto desde Timón; la corrida diaria lo lee y el agente deja UNA ficha en revisión (`fichaId`).
 *  Los adjuntos van aparte (`pedidosFichas/{id}/adjuntos`): cada uno es un documento con su dato en texto (imagen reducida o archivo en base64). */
export const PEDIDO = { temaMax: 600, adjuntosMax: 4, imagenLado: 1000, imagenMax: 120000, archivoMax: 600000, estados: { pedida: "Pedida", lista: "Lista para revisar", descartada: "Descartada" } };
export function validarPedido(o, ctx = {}) {
  const errores = [], tema = txt(o && o.tema, PEDIDO.temaMax);
  if (!tema) errores.push("Contá qué contenido o material tiene que tener la ficha.");
  const area = String((o && o.area) || ""); if (!AREAS[area]) errores.push("Elegí el área.");
  const ids = new Set(ctx.ninos || []), para = [...new Set(Array.isArray(o && o.para) ? o.para.map(String) : [])];
  if (!para.length) errores.push("Elegí para quién es (uno de los chicos o los dos).");
  else if (ids.size) for (const k of para) if (!ids.has(k)) errores.push("«" + k + "» no es un chico cargado.");
  const fecha = o && o.fecha ? String(o.fecha) : ""; if (fecha && !esFecha(fecha)) errores.push("La fecha no es válida.");
  const adjuntos = Array.isArray(o && o.adjuntos) ? o.adjuntos : [];
  if (adjuntos.length > PEDIDO.adjuntosMax) errores.push("Hasta " + PEDIDO.adjuntosMax + " archivos por pedido.");
  adjuntos.forEach((a, i) => { const esImg = /^data:image\//.test(a && a.datos || ""); if (!a || !a.datos || String(a.datos).length > (esImg ? PEDIDO.imagenMax : PEDIDO.archivoMax)) errores.push("El archivo " + (i + 1) + " está vacío o es demasiado grande."); });
  return { ok: !errores.length, errores, pedido: { tema, area, para, fecha, adjuntos: adjuntos.length } };
}
export const docPedidoFicha = ({ tema, area, para, fecha, adjuntos }, { uid, nombre }, ahora = Date.now()) => ({ tema: txt(tema, PEDIDO.temaMax), area: AREAS[area] ? area : "mat", para: (para || []).map(String).slice(0, 4), fecha: fecha || "", adjuntos: Number(adjuntos) || 0, estado: "pedida", fichaId: "", nota: "", uid, por: txt(nombre, 40), creado: ahora, actualizado: ahora });
export const docAdjuntoPedido = ({ nombre, tipo, datos }, { uid }, ahora = Date.now()) => ({ nombre: txt(nombre, 120), tipo: txt(tipo, 80), datos: String(datos || ""), uid, creado: ahora });

export const docCambio = (tipo, detalle, antes, { uid, nombre }, ahora = Date.now()) => ({ tipo: txt(tipo, 40), detalle: txt(detalle, 300), antes: txt(antes, 2000), uid, por: txt(nombre, 40), creado: ahora });
/** Una misión de Roli para la escuela (lo que antes estaba escrito en roli_escuela.html; desde el 5-dic-2026 vive sólo en la base).
 *  `referencia`: de qué misión o guía de Roli sale («Misión 3.1 del nivel 3»). Los comandos van sin tildes y sin «programa» ni «fin» (los pone el mando); «ejecutar N» al final repite todo. */
export const docMision = ({ titulo, area, referencia, materiales, comandos, q7, q10, nota, orden, activa = true }, { uid }, ahora = Date.now()) => {
  const t = txt(titulo, 100); if (!t) throw new Error("Falta el título de la misión.");
  const L = (x, n, l) => (Array.isArray(x) ? x : String(x || "").split("\n")).map((r) => txt(r, l)).filter(Boolean).slice(0, n);
  const cs = L(comandos, 30, 80); for (const c of cs) if (/[^\x20-\x7E]/.test(c)) throw new Error("El comando «" + c + "» tiene tildes o signos raros: las órdenes de Roli van sin tildes.");
  return { titulo: t, area: AREAS[area] ? area : "mat", referencia: txt(referencia, 100), materiales: txt(materiales, 200), comandos: cs, q7: L(q7, 4, 400), q10: L(q10, 4, 400), nota: txt(nota, 300), orden: Number.isFinite(Number(orden)) ? Number(orden) : 0, activa: activa !== false, uid, actualizado: ahora };
};

/** La ficha de una persona (`usuarios/{uid}`, común a la escuela y a Roli). La escribe sólo Mauro.
 *  admin y adulto: la escuela y Roli · colaborador: sólo Roli · nino: sólo su ficha del día (con kidId). */
export const ROLES = { admin: "Administrador", adulto: "Adulto", colaborador: "Colaborador (sólo Roli)", nino: "Chico", casa: "La casa (el aparato de los chicos)" };
export const docUsuario = ({ activo, rol, nombre, kidId }) => {
  if (!ROLES[rol]) throw new Error("El rol tiene que ser admin, adulto, colaborador, nino o casa.");
  const d = { activo: activo === true, rol, nombre: txt(nombre, 40) || rol };
  if (rol === "nino") { if (!kidId) throw new Error("Un chico necesita su código (kidId)."); d.kidId = txt(kidId, 60); }
  return d;
};

/** Lo que crea el chico al terminar. `asignada` trae su id. Sin undefined: Firestore no los acepta. */
export function docTrabajo({ asignada, tipo = "ficha", titulo, enunciado, respuesta, fotos = [], miniatura, autoeval, minutos, reemplaza, observacion, hechos, area, proyectoId, musica }, { uid, nombre }, ahora = Date.now()) {
  const a = asignada || {};
  if (!a.kidId) throw new Error("Falta de quién es el trabajo.");
  if (!TIPOS_TRABAJO[tipo]) throw new Error("Ese tipo de trabajo no existe.");
  const r = respuesta && typeof respuesta === "object" ? respuesta : { texto: String(respuesta || "") };
  const resp = limpiar({ texto: txt(r.texto, 4000), roli: r.roli && typeof r.roli === "object" ? limpiar({ prediccion: txt(r.roli.prediccion, 300), programa: (r.roli.programa || []).map((x) => txt(x, 80)).slice(0, 30), lecturas: (r.roli.lecturas || []).map((x) => txt(x, 40)).slice(0, 20), error: txt(r.roli.error, 100), ecuacion: txt(r.roli.ecuacion, 200) }) : undefined });
  const m = Number(minutos), e = Number(autoeval);
  return limpiar({ kidId: a.kidId, fecha: a.fecha, asignadaId: a.id, fichaId: a.fichaId, fichaVersion: a.fichaVersion, tipo, titulo: txt(titulo || a.titulo, 100), enunciado: (enunciado || a.items || []).map((x) => txt(x, 400)).slice(0, 8), respuesta: resp, fotos: fotos.slice(0, FOTOS_POR_TRABAJO), miniatura: miniatura || undefined, autoeval: [1, 2, 3].includes(e) ? e : undefined, minutos: Number.isFinite(m) && m >= 0 && m <= 600 ? Math.round(m) : undefined, reemplaza: reemplaza || undefined, observacion: txt(observacion, OBSERVACION_MAX) || undefined, hechos: Array.isArray(hechos) ? [...new Set(hechos.map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i < 8))].sort((x, y) => x - y) : undefined, area: AREAS[area || a.area] ? (area || a.area) : undefined, proyectoId: txt(proyectoId, 60) || undefined, musica: tipo === "musica" ? docMusica(musica) : undefined, uid, por: txt(nombre, 40), creado: ahora });
}
export const OBSERVACION_MAX = 600;
/* ── La clase de música que llega de BandoMaps (educacion-13, 8-dic-2026, Mauro: «un registro de la clase tomada, del tiempo de lo que trabajó, que se
   guarde como evolución dentro de la escuela… registro sellado del proceso… que se suscriba a una propuesta de aprendizaje musical —experimentación libre,
   entrenamiento, etcétera— que vaya junto con una ficha para los padres»). Es un `trabajo` de tipo `musica` (área `art`) con su detalle en `musica`; lo crea
   el chico con SU cuenta desde BandoMaps al tocar «Terminé la clase» (`registrarClase` de conector-1.js). Se sella cada noche como cualquier evidencia.
   Cada propuesta es una FICHA de la escuela (con guía y fundamentos para los padres); acá están sólo sus ids. */
export const MUSICA = Object.freeze({
  modalidades: Object.freeze({
    entrenamiento: Object.freeze({ ficha: "musica-cotidiana", nombre: "Entrenamiento" }),
    cancion: Object.freeze({ ficha: "musica-cancion", nombre: "Canción" }),
    libre: Object.freeze({ ficha: "musica-libre", nombre: "Experimentación libre" }),
    clase: Object.freeze({ ficha: "musica-clase", nombre: "Clase con el profe" }),
  }),
  herramientas: 12, ejercicios: 20, canciones: 8,
});
const ent = (x, max = 100000) => { const n = Math.round(Number(x)); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0; };
const clave = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
/** El detalle de la clase, con la forma de la regla (`musica`, a lo sumo 8 campos): modalidad, instrumento, minutos por herramienta, ejercicios con aciertos
 *  y fallos, canciones tocadas, y la hora de empezar y terminar. */
export function docMusica({ modalidad, instrumento, herramientas = {}, ejercicios = [], canciones = [], inicio, fin } = {}) {
  if (!MUSICA.modalidades[modalidad]) throw new Error("Esa propuesta de música no existe.");
  const h = Object.fromEntries(Object.entries(herramientas || {}).map(([k, v]) => [clave(k), Math.round(Number(v) * 10) / 10]).filter(([k, v]) => k && Number.isFinite(v) && v > 0).sort((a, b) => b[1] - a[1]).slice(0, MUSICA.herramientas).map(([k, v]) => [k, Math.min(v, 600)]));
  const ej = (ejercicios || []).map((e) => ({ id: clave(e.id), a: ent(e.a), f: ent(e.f) })).filter((e) => e.id && e.a + e.f > 0).sort((x, y) => (y.a + y.f) - (x.a + x.f)).slice(0, MUSICA.ejercicios);
  const ini = Number(inicio), fn = Number(fin);
  return limpiar({ modalidad, instrumento: txt(instrumento, 40) || undefined, herramientas: h, ejercicios: ej, canciones: [...new Set((canciones || []).map((c) => txt(c, 80)).filter(Boolean))].slice(0, MUSICA.canciones),
    inicio: Number.isFinite(ini) && ini > 0 ? Math.round(ini) : undefined, fin: Number.isFinite(fn) && fn > 0 ? Math.round(fn) : undefined });
}
/** Una línea para leer la clase (Revisión, Registro, informe): «Entrenamiento · acordeon 18 min, cancion 7 min · 34 bien / 5 mal · canciones: …». */
export function textoMusica(m) {
  if (!m || typeof m !== "object") return "";
  const mod = (MUSICA.modalidades[m.modalidad] || {}).nombre || m.modalidad || "";
  const h = Object.entries(m.herramientas || {}).map(([k, v]) => k + " " + Math.round(v) + " min").join(", ");
  const a = (m.ejercicios || []).reduce((s, e) => s + (e.a || 0), 0), f = (m.ejercicios || []).reduce((s, e) => s + (e.f || 0), 0);
  return [mod + (m.instrumento ? " (" + m.instrumento + ")" : ""), h, a + f ? a + " bien / " + f + " mal en " + (m.ejercicios || []).length + " ejercicio(s)" : "", (m.canciones || []).length ? "canciones: " + m.canciones.join(", ") : ""].filter(Boolean).join(" · ");
}

/* ── Las fotos: dentro de Firestore, reducidas en el aparato ANTES de subir (Mauro, 5-dic-2026: «cada día de trabajo por cada
   niño va a tener mínimo unas cuatro fotos; hay que reducir el tamaño de la imagen antes de cargar»).
   El cupo gratuito de Firestore es 1 GiB para TODA la base. Una foto es un JPEG de hasta 1.000 px de lado mayor (baja a 860 y a
   720 si no entra) y hasta FOTO.max caracteres (~90 KB de imagen): una hoja escrita se sigue leyendo. Cuenta en `cupoFotos`. */
export const FOTO = { lados: [1000, 860, 720], max: 120000, calidades: [0.7, 0.6, 0.5, 0.42, 0.35] };
export const MINI = { lados: [200], max: 20000, calidades: [0.6, 0.45, 0.3] };
export const FOTOS_POR_TRABAJO = 6;
export const CUPO_BYTES = 1024 ** 3;
/** Cuánto ocupan las fotos en un año: `fotosPorDia` por chico, `dias` hábiles, cada foto como mucho `FOTO.max` (más la miniatura).
 *  Devuelve { bytes, partes } — `partes` = qué fracción del GiB gratuito se va por año. */
export function cupoFotos({ chicos = 2, fotosPorDia = 4, dias = 260, porFoto = FOTO.max } = {}) {
  const bytes = chicos * dias * (fotosPorDia * (porFoto + 400) + MINI.max + 3000);
  return { bytes, partes: bytes / CUPO_BYTES };
}
/** Lo usado hasta ahora (cota de arriba): cada foto contada al máximo. `trabajos` con su lista `fotos`. */
export const fotosGuardadas = (trabajos) => (trabajos || []).reduce((n, t) => n + ((t.fotos || []).length), 0);
export const docFoto = ({ kidId, trabajoId, datos }, { uid, nombre }, ahora = Date.now()) => {
  if (!/^data:image\/jpeg;base64,/.test(datos || "")) throw new Error("La foto tiene que ser un JPEG."); if (datos.length > FOTO.max) throw new Error("La foto es demasiado grande: hay que reducirla antes de subirla.");
  return { kidId, trabajoId, tipo: "image/jpeg", datos, uid, por: txt(nombre, 40), creado: ahora };
};
/** El objetivo de cada logro se guarda CON SU TEXTO: si el programa cambia, el registro no. */
export function docEvaluacion({ trabajoId, kidId, objetivos, comentario, reemplaza }, { uid, nombre }, ahora = Date.now()) {
  const os = (objetivos || []).slice(0, 3).map((o) => { const l = Number(o.logro); if (![0, 1, 2, 3].includes(l)) throw new Error("El nivel de logro va de 0 a 3."); if (!RE_CODIGO.test(o.codigo)) throw new Error("Código de objetivo inválido."); return { codigo: o.codigo, texto: txt(o.texto, 200), logro: l }; });
  if (!os.length) throw new Error("Falta al menos un objetivo con su nivel.");
  return limpiar({ trabajoId, kidId, objetivos: os, comentario: txt(comentario, 1000), reemplaza: reemplaza || undefined, uid, por: txt(nombre, 40), creado: ahora });
}
export const docCarpeta = ({ kidId, incluye, formato, desde, hasta }, { uid, nombre }, ahora = Date.now()) => ({ kidId, incluye: incluye || [], formato: txt(formato, 10), desde, hasta, uid, por: txt(nombre, 40), creado: ahora });

/* ── Evolución: nivel de logro por objetivo ────────────────────────────────────────────────────── */
/** `evals`: evaluaciones con `id`. Una corrección (`reemplaza`) anula a la que reemplaza.
 *  Regla del programa: para marcar nivel 3 hacen falta DOS muestras en fechas distintas; con una sola queda en 2. */
export function nivelesPorObjetivo(evals) {
  const reemp = new Set(evals.map((e) => e.reemplaza).filter(Boolean));
  const out = {};
  for (const e of evals.filter((x) => !reemp.has(x.id)).sort((a, b) => a.creado - b.creado))
    for (const o of e.objetivos || []) (((out[e.kidId] ||= {})[o.codigo] ||= { muestras: [] }).muestras.push({ logro: o.logro, dia: fechaDeMs(e.creado), ms: e.creado }));
  for (const k of Object.keys(out)) for (const c of Object.keys(out[k])) {
    const m = out[k][c].muestras, ultimo = m[m.length - 1].logro, dias3 = new Set(m.filter((x) => x.logro === 3).map((x) => x.dia)).size;
    let seguidos2 = 0; for (let i = m.length - 1; i >= 0 && m[i].logro === 2; i--) seguidos2++;
    Object.assign(out[k][c], { nivel: ultimo === 3 && dias3 < 2 ? 2 : ultimo, pendiente3: ultimo === 3 && dias3 < 2, ultima: m[m.length - 1].dia, ms: m[m.length - 1].ms, seguidos2 });
  }
  return out;
}
/* ── El REGISTRO de actividades (educacion-9, 7-dic-2026) ─────────────────────────────────────────
   Mauro: «la actividad realizada por el niño genera su propia lista, con todos los parámetros para llenar la página; se usa desde la gestión de la escuela, el cumplimiento del
   programa, la realización de actividades y la búsqueda en la misma tabla de referencias… proyectos, experiencias exploratorias y de la vida cotidiana, con análisis, reflexión y observación».
   La lista ES `trabajos` (una fila por actividad realizada, con `fichaId`/`fichaVersion`/`asignadaId`/`proyectoId` como relaciones por id); `evaluaciones` le suma lo que un adulto
   observó y el nivel de logro por objetivo. Esta función los junta en filas planas (sin red ni DOM) para la tabla de la gestión, los filtros y el resumen del programa. */
export function registroActividades({ trabajos = [], fichas = [], evaluaciones = [], ninos = [], proyectos = [], fotosPorTrabajo = null }) {
  const reemp = new Set(evaluaciones.map((e) => e.reemplaza).filter(Boolean)), vigentes = evaluaciones.filter((e) => !reemp.has(e.id));
  const corregidos = new Set(trabajos.map((t) => t.reemplaza).filter(Boolean));
  const fx = Object.fromEntries(fichas.map((f) => [f.id, f])), nx = Object.fromEntries(ninos.map((n) => [n.id, n])), px = Object.fromEntries(proyectos.map((p) => [p.id, p]));
  return trabajos.filter((t) => !corregidos.has(t.id)).map((t) => {
    const ev = vigentes.filter((e) => e.trabajoId === t.id), ficha = fx[t.fichaId], logros = {};
    for (const e of ev) for (const o of e.objetivos || []) logros[o.codigo] = o.logro;
    const codigos = [...new Set([...(ficha ? ficha.objetivos || [] : []), ...Object.keys(logros)])];
    const vals = Object.values(logros), area = t.area || (ficha && ficha.area) || "";
    return { id: t.id, fecha: t.fecha, kidId: t.kidId, nino: (nx[t.kidId] || {}).alias || t.kidId, edad: (nx[t.kidId] || {}).edad || null, tipo: t.tipo, tipoNombre: TIPOS_TRABAJO[t.tipo] || t.tipo,
      titulo: t.titulo, area, areaNombre: AREAS[area] || "", fichaId: t.fichaId || "", fichaVersion: t.fichaVersion || null, asignadaId: t.asignadaId || "", proyectoId: t.proyectoId || "", proyecto: (px[t.proyectoId] || {}).titulo || "",
      objetivos: codigos.map((c) => ({ codigo: c, logro: c in logros ? logros[c] : null })), evaluada: ev.length > 0, logroMedio: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10) / 10 : null,
      minutos: t.minutos || 0, autoeval: t.autoeval || null, fotos: (t.fotos || []).length, texto: (t.respuesta && t.respuesta.texto) || "", observacion: t.observacion || "", musica: t.musica ? textoMusica(t.musica) : "",
      consignasHechas: Array.isArray(t.hechos) ? t.hechos.length : null, consignas: (t.enunciado || []).length, comentarioAdulto: ev.map((e) => e.comentario).filter(Boolean).join(" · "), por: t.por || "", creado: t.creado || 0 };
  }).sort((a, b) => (b.fecha || "").localeCompare(a.fecha || "") || b.creado - a.creado);
}
/** Filtros de la tabla: chico, tipo, área, rango de fechas, objetivo, evaluada o no y un texto que se busca en título, respuesta, observación y comentario. */
export function filtrarRegistro(filas, { kidId, tipo, area, desde, hasta, objetivo, evaluada, q } = {}) {
  const b = String(q || "").trim().toLowerCase();
  return filas.filter((r) => (!kidId || r.kidId === kidId) && (!tipo || r.tipo === tipo) && (!area || r.area === area) && (!desde || r.fecha >= desde) && (!hasta || r.fecha <= hasta)
    && (!objetivo || r.objetivos.some((o) => o.codigo === objetivo)) && (evaluada === undefined || evaluada === "" || r.evaluada === (evaluada === true || evaluada === "si"))
    && (!b || [r.titulo, r.texto, r.observacion, r.comentarioAdulto, r.proyecto].join(" ").toLowerCase().includes(b)));
}
/** El resumen para mirar el cumplimiento: cuántas actividades, por tipo, área, chico (con minutos y fotos) y por objetivo (cuántas veces y el último logro). */
export function resumenRegistro(filas) {
  const por = (k) => filas.reduce((o, r) => { o[r[k]] = (o[r[k]] || 0) + 1; return o; }, {}), ch = {}, ob = {};
  for (const r of filas) {
    const c = (ch[r.nino] ||= { actividades: 0, minutos: 0, fotos: 0, conObservacion: 0 }); c.actividades++; c.minutos += r.minutos; c.fotos += r.fotos; if (r.observacion) c.conObservacion++;
    for (const o of r.objetivos) { const x = (ob[o.codigo] ||= { veces: 0, evaluadas: 0, ultimoLogro: null, ultima: "" }); x.veces++; if (o.logro !== null) { x.evaluadas++; if (r.fecha >= x.ultima) { x.ultima = r.fecha; x.ultimoLogro = o.logro; } } }
  }
  return { total: filas.length, sinEvaluar: filas.filter((r) => !r.evaluada).length, porTipo: por("tipoNombre"), porArea: por("areaNombre"), porChico: ch, porObjetivo: ob };
}
/** Avisos para los adultos (PROGRAMA.md § 11): sin muestras en 4 semanas, o tres veces seguidas en nivel 2. */
export function avisosEvolucion(nivelesDelChico, codigosDeSuEdad, ahoraMs = Date.now()) {
  const av = [];
  for (const c of codigosDeSuEdad) {
    const n = nivelesDelChico && nivelesDelChico[c];
    if (!n) av.push({ codigo: c, tipo: "sin-evidencia", texto: "Sin ninguna muestra todavía." });
    else { if (ahoraMs - n.ms > 28 * 864e5) av.push({ codigo: c, tipo: "sin-muestras", texto: "Sin muestras hace más de 4 semanas." }); if (n.seguidos2 >= 3) av.push({ codigo: c, tipo: "repite-2", texto: "Tres veces seguidas en nivel 2: conviene otra variante con más apoyo concreto." }); }
  }
  return av;
}
/** Días con ficha hecha sobre días hábiles posibles del período. */
export function regularidad(trabajos, kidId, desde, hasta) {
  const posibles = diasHabiles(desde, hasta), hechos = new Set(trabajos.filter((t) => t.kidId === kidId && t.tipo === "ficha" && t.fecha >= desde && t.fecha <= hasta).map((t) => t.fecha));
  return { hechos: hechos.size, posibles: posibles.length };
}

/* ── La carpeta para el orientador (PROGRAMA.md § 12): un solo HTML imprimible ─────────────────── */
export function armarCarpeta({ nino, desde, hasta, trabajos, evaluaciones, objetivos, observaciones = "", proximos = "", fecha = hoyISO() }) {
  const mios = trabajos.filter((t) => t.kidId === nino.kidId && t.fecha >= desde && t.fecha <= hasta).sort((a, b) => a.creado - b.creado);
  const niveles = (nivelesPorObjetivo(evaluaciones.filter((e) => e.kidId === nino.kidId))[nino.kidId]) || {};
  const objs = objetivos.filter((o) => o.edad === Number(nino.edad) && o.activo !== false).sort((a, b) => a.codigo.localeCompare(b.codigo, "es", { numeric: true }));
  const reg = regularidad(mios, nino.kidId, desde, hasta), porTipo = {};
  for (const t of mios) porTipo[t.tipo] = (porTipo[t.tipo] || 0) + 1;
  const porLinea = {}; for (const [c, n] of Object.entries(niveles)) { const l = lineaDe(c); porLinea[l] = (porLinea[l] || 0) + n.muestras.length; }
  const estado = (o) => { const n = niveles[o.codigo]; return !n ? "sin" : n.nivel >= 3 ? "logrado" : "proceso"; };
  const grupo = (e) => objs.filter((o) => estado(o) === e);
  const fila = (o) => "<tr><td><b>" + esc(o.codigo) + "</b></td><td>" + esc(o.texto) + "</td><td>" + esc(NIVELES[(niveles[o.codigo] || {}).nivel || 0]) + "</td><td>" + esc([o.equivalencias && o.equivalencias.uy && "UY: " + o.equivalencias.uy, o.equivalencias && o.equivalencias.br && "BR: " + o.equivalencias.br, o.equivalencias && o.equivalencias.ar && "AR: " + o.equivalencias.ar].filter(Boolean).join(" · ") || "por completar") + "</td></tr>";
  const tabla = (l) => l.length ? "<table><tr><th>Código</th><th>Objetivo</th><th>Nivel</th><th>Equivalencias</th></tr>" + l.map(fila).join("") + "</table>" : "<p>—</p>";
  const destacadas = mios.filter((t) => t.miniatura).slice(-5).reverse();
  const comentarios = evaluaciones.filter((e) => e.kidId === nino.kidId && e.comentario && mios.some((t) => t.id === e.trabajoId));
  const asambleas = mios.filter((t) => t.tipo === "asamblea").length;
  return '<article class="carpeta"><h1>Resumen de trayectoria — ' + esc(nino.alias) + "</h1>"
    + "<h2>1. Datos y período</h2><p>Edad del programa: " + esc(nino.edad) + " años · Período: " + esc(desde) + " a " + esc(hasta) + " · Generado el " + esc(fecha) + "</p>"
    + "<h2>2. Panorama y regularidad</h2><p>Fichas: " + (porTipo.ficha || 0) + " · Actividades con Roli: " + (porTipo.roli || 0) + " · Proyectos: " + (porTipo.proyecto || 0) + " · Asambleas: " + (porTipo.asamblea || 0) + "</p><p>Regularidad: " + reg.hechos + " días con ficha sobre " + reg.posibles + " días hábiles posibles.</p><p>Muestras evaluadas por línea: " + (Object.entries(porLinea).map(([l, n]) => esc(l) + " " + n).join(" · ") || "—") + "</p>"
    + "<h2>3. Objetivos</h2><h3>Logrados</h3>" + tabla(grupo("logrado")) + "<h3>En proceso</h3>" + tabla(grupo("proceso")) + "<h3>Sin evidencia</h3>" + tabla(grupo("sin"))
    + "<h2>4. Muestras destacadas</h2>" + (destacadas.length ? destacadas.map((t) => '<figure><img alt="Foto del trabajo" src="' + esc(t.miniatura) + '"><figcaption>' + esc(t.fecha) + " · " + esc(t.titulo) + "</figcaption></figure>").join("") : "<p>Sin fotos en el período.</p>")
    + "<h2>5. Evolución</h2><p>" + (Object.entries(niveles).filter(([, n]) => n.muestras.length > 1).map(([c, n]) => esc(c) + ": " + n.muestras.map((m) => esc(m.dia) + " nivel " + m.logro).join(" → ")).join("<br>") || "Todavía no hay objetivos con dos o más muestras.") + "</p>"
    + "<h2>6. Observaciones</h2><p>" + (esc(observaciones) || "—") + "</p>" + (comentarios.length ? "<ul>" + comentarios.map((e) => "<li>" + esc(e.comentario) + "</li>").join("") + "</ul>" : "")
    + "<h2>7. Próximos pasos</h2><p>" + (esc(proximos) || "—") + "</p>"
    + "<h2>8. Bilingüismo y vida democrática</h2><p>Asambleas registradas: " + asambleas + ". Objetivos LEN (bilingüismo) y DEM (asamblea) en las tablas de arriba.</p></article>";
}

/* ── El INFORME AUTOMÁTICO (educacion-10, 7-dic-2026) ─────────────────────────────────────────────
   Mauro: «una página que muestre los resúmenes automáticos sobre las actividades realizadas, el tiempo dedicado, las aprobaciones del niño… que sirva para
   cuantificar la evolución y el trabajo cotidiano de los niños y tener una documentación valorable en caso de tener que mostrar o llevar el planteo ante una inspección».
   Todo sale de los registros tal como están en la base (nada se teclea): `trabajos` (lo hecho), `asignadas` (lo programado), `evaluaciones` (los logros que observó un adulto) y
   `objetivos` (el programa). La carpeta del orientador (`armarCarpeta`) es la versión narrada de UN chico; esto es la cuenta, de uno o de todos, y se imprime.
   `informeEscuela` devuelve los números (los usa también `herramientas/informe.mjs`); `informeHTML` los dibuja. Sin red ni DOM. */
export function informeEscuela({ ninos = [], trabajos = [], evaluaciones = [], objetivos = [], fichas = [], proyectos = [], asignadas = [], sellos = [], desde, hasta, kidId = "", hoy = hoyISO() }) {
  const sellado = indiceSellos(sellos);   // educacion-12: qué registro tiene su sello de tiempo
  if (!esFecha(desde) || !esFecha(hasta) || desde > hasta) throw new Error("El período no es válido.");
  const corte = hasta < hoy ? hasta : hoy, finMs = ((y, m, d) => new Date(y, m - 1, d, 23, 59, 59, 999).getTime())(...hasta.split("-").map(Number));
  const enRango = (f) => f >= desde && f <= hasta;
  const filas = registroActividades({ trabajos, fichas, evaluaciones, ninos, proyectos }).filter((r) => enRango(r.fecha || ""));
  const reemp = new Set(evaluaciones.map((e) => e.reemplaza).filter(Boolean)), vigentes = evaluaciones.filter((e) => !reemp.has(e.id));
  const habiles = desde <= corte ? diasHabiles(desde, corte).length : 0;
  const lista = ninos.filter((n) => n.activo !== false && (!kidId || n.id === kidId)).sort((a, b) => String(a.alias).localeCompare(String(b.alias)));
  const porCod = Object.fromEntries(objetivos.map((o) => [o.codigo, o]));
  const chicos = lista.map((n) => {
    const mias = filas.filter((r) => r.kidId === n.id).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creado - b.creado);
    const dias = new Set(mias.map((r) => r.fecha)), minutos = mias.reduce((s, r) => s + (r.minutos || 0), 0);
    const semanas = {}; for (const r of mias) { const w = (semanas[lunesDe(r.fecha)] ||= { semana: lunesDe(r.fecha), actividades: 0, minutos: 0, dias: new Set() }); w.actividades++; w.minutos += r.minutos || 0; w.dias.add(r.fecha); }
    const hechasIds = new Set(mias.map((r) => r.asignadaId).filter(Boolean));
    const prog = asignadas.filter((a) => a.kidId === n.id && a.fecha >= desde && a.fecha <= corte), hechas = prog.filter((a) => hechasIds.has(a.id)).length;
    const porTipo = {}, porArea = {};
    for (const r of mias) { const t = (porTipo[r.tipoNombre] ||= { actividades: 0, minutos: 0 }); t.actividades++; t.minutos += r.minutos || 0; const a = (porArea[r.areaNombre || "Sin área"] ||= { actividades: 0, minutos: 0 }); a.actividades++; a.minutos += r.minutos || 0; }
    const ev = vigentes.filter((e) => e.kidId === n.id);
    const cierre = (nivelesPorObjetivo(ev.filter((e) => e.creado <= finMs))[n.id]) || {}, inicio = (nivelesPorObjetivo(ev.filter((e) => fechaDeMs(e.creado) < desde))[n.id]) || {};
    const evPeriodo = ev.filter((e) => enRango(fechaDeMs(e.creado))), logros = evPeriodo.flatMap((e) => (e.objetivos || []).map((o) => o.logro)).filter((x) => Number.isFinite(x));
    const objs = objetivos.filter((o) => o.edad === Number(n.edad) && o.activo !== false).sort((a, b) => a.codigo.localeCompare(b.codigo, "es", { numeric: true }));
    const estado = (c) => { const x = cierre[c]; return !x ? "sin" : x.nivel >= 3 ? "logrado" : "proceso"; };
    const porLinea = {}; for (const o of objs) { const l = (porLinea[lineaDe(o.codigo)] ||= { linea: lineaDe(o.codigo), nombre: LINEAS[lineaDe(o.codigo)] || lineaDe(o.codigo), total: 0, logrados: 0, proceso: 0, sin: 0 }); l.total++; l[estado(o.codigo) === "logrado" ? "logrados" : estado(o.codigo) === "proceso" ? "proceso" : "sin"]++; }
    const evolucion = Object.entries(cierre).filter(([c, x]) => (inicio[c] ? inicio[c].nivel : 0) !== x.nivel).map(([c, x]) => ({ codigo: c, texto: (porCod[c] || {}).texto || "", de: inicio[c] ? inicio[c].nivel : 0, a: x.nivel, muestras: x.muestras.filter((m) => enRango(m.dia)).length }))
      .sort((a, b) => a.codigo.localeCompare(b.codigo, "es", { numeric: true }));
    const auto = { 1: 0, 2: 0, 3: 0 }; for (const r of mias) if (auto[r.autoeval] !== undefined) auto[r.autoeval]++;
    return { kidId: n.id, alias: n.alias, edad: Number(n.edad) || null, actividades: mias.length, diasActivos: dias.size, habiles, minutos, minutosPorDia: dias.size ? Math.round(minutos / dias.size) : 0,
      semanas: Object.values(semanas).sort((a, b) => a.semana.localeCompare(b.semana)).map((w) => ({ semana: w.semana, actividades: w.actividades, minutos: w.minutos, dias: w.dias.size })),
      programadas: prog.length, hechas, cumplimiento: prog.length ? Math.round(hechas / prog.length * 100) : null, porTipo, porArea, fotos: mias.reduce((s, r) => s + r.fotos, 0),
      evaluadas: mias.filter((r) => r.evaluada).length, logroMedio: logros.length ? Math.round(logros.reduce((a, b) => a + b, 0) / logros.length * 10) / 10 : null, autoeval: auto,
      conObservacion: mias.filter((r) => r.observacion).length, conComentario: mias.filter((r) => r.texto).length,
      voz: mias.filter((r) => r.observacion || r.texto).slice(-4).reverse().map((r) => ({ fecha: r.fecha, titulo: r.titulo, texto: r.observacion || r.texto })),
      objetivos: { total: objs.length, logrados: objs.filter((o) => estado(o.codigo) === "logrado").length, proceso: objs.filter((o) => estado(o.codigo) === "proceso").length, sin: objs.filter((o) => estado(o.codigo) === "sin").length, porLinea: Object.values(porLinea) },
      sellados: mias.filter((r) => sellado["trabajos_" + r.id + ".json"]).length,
      evolucion, avisos: avisosEvolucion(cierre, objs.map((o) => o.codigo), finMs).filter((a) => a.tipo !== "sin-evidencia"),
      muestras: mias.map((r) => ({ id: r.id, sello: sellado["trabajos_" + r.id + ".json"] || null, fecha: r.fecha, tipo: r.tipoNombre, titulo: r.titulo, area: r.areaNombre, objetivos: r.objetivos, minutos: r.minutos, fotos: r.fotos, evaluada: r.evaluada, fichaId: r.fichaId, fichaVersion: r.fichaVersion })) };
  });
  const suma = (k) => chicos.reduce((s, c) => s + c[k], 0);
  return { desde, hasta, corte, generado: hoy, habiles, chicos, total: { actividades: suma("actividades"), minutos: suma("minutos"), fotos: suma("fotos"), evaluadas: suma("evaluadas"), programadas: suma("programadas"), hechas: suma("hechas"), sellados: suma("sellados") },
    sellos: sellos.filter((x) => x.tsaHora || x.creado).map((x) => ({ id: x.id, n: x.n || 0, hora: x.tsaHora || "", bitcoin: x.otsEstado === "bitcoin", huella: x.huella || "" })).sort((a, b) => a.id.localeCompare(b.id)),
    fichasUsadas: [...new Set(filas.filter((r) => lista.some((n) => n.id === r.kidId)).map((r) => r.fichaId).filter(Boolean))].length };
}
const horas = (m) => (m >= 60 ? Math.floor(m / 60) + " h " + (m % 60 ? (m % 60) + " min" : "") : m + " min").trim();
const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
/** El informe dibujado: un HTML imprimible (la pestaña «Informe» de padres.html). Todo escapado. */
export function informeHTML(inf) {
  const barra = (v, max, t) => '<div class="ibar"><span style="width:' + Math.min(100, pct(v, max)) + '%"></span><em>' + esc(t) + "</em></div>";
  const tabla = (cab, filas) => filas.length ? '<table class="itab"><tr>' + cab.map((c) => "<th>" + esc(c) + "</th>").join("") + "</tr>" + filas.map((f) => "<tr>" + f.map((x) => "<td>" + x + "</td>").join("") + "</tr>").join("") + "</table>" : '<p class="mut">—</p>';
  const T = inf.total;
  const chico = (c) => {
    const maxSem = Math.max(1, ...c.semanas.map((w) => w.minutos));
    return '<section class="ichico"><h2>' + esc(c.alias) + (c.edad ? " · programa de " + esc(c.edad) + " años" : "") + "</h2>"
      + '<div class="icifras">' + [[c.actividades, "actividades"], [c.diasActivos + " / " + c.habiles, "días con actividad / hábiles"], [horas(c.minutos), "de trabajo registrado"], [c.cumplimiento === null ? "—" : c.cumplimiento + " %", "de lo programado, hecho (" + c.hechas + " de " + c.programadas + ")"], [c.objetivos.logrados + " / " + c.objetivos.total, "objetivos logrados (nivel 3)"]].map(([v, t]) => "<div><b>" + esc(v) + "</b><span>" + esc(t) + "</span></div>").join("") + "</div>"
      + "<h3>Tiempo dedicado, semana por semana</h3>" + (c.semanas.length ? c.semanas.map((w) => barra(w.minutos, maxSem, "Semana del " + w.semana + ": " + w.actividades + " actividades en " + w.dias + " días · " + horas(w.minutos))).join("") : '<p class="mut">Sin actividades en el período.</p>')
      + '<p class="mut">Promedio por día con actividad: ' + horas(c.minutosPorDia) + ". Los minutos de una ficha se miden solos (desde que el chico la abre hasta que la entrega); los demás los anota el adulto.</p>"
      + "<h3>Qué hizo</h3>" + tabla(["Tipo", "Actividades", "Tiempo"], Object.entries(c.porTipo).map(([k, v]) => [esc(k), v.actividades, horas(v.minutos)])) + tabla(["Área", "Actividades", "Tiempo"], Object.entries(c.porArea).map(([k, v]) => [esc(k), v.actividades, horas(v.minutos)]))
      + "<h3>Objetivos del programa</h3><p>" + c.objetivos.logrados + " logrados · " + c.objetivos.proceso + " en proceso · " + c.objetivos.sin + " todavía sin evidencia (de " + c.objetivos.total + " de su edad).</p>"
      + c.objetivos.porLinea.map((l) => barra(l.logrados + l.proceso, l.total, l.nombre + ": " + l.logrados + " logrados, " + l.proceso + " en proceso de " + l.total)).join("")
      + "<h3>Evolución en el período</h3>" + tabla(["Objetivo", "", "Antes", "Ahora", "Muestras"], c.evolucion.map((e) => ["<b>" + esc(e.codigo) + "</b>", esc(e.texto), esc(NIVELES[e.de]), esc(NIVELES[e.a]), e.muestras]))
      + '<p class="mut">' + c.evaluadas + " de " + c.actividades + " actividades tienen la observación de un adulto" + (c.logroMedio !== null ? " · logro medio observado: " + c.logroMedio + " de 3" : "") + ". Cómo le pareció a él: «me costó» " + c.autoeval[1] + " · «más o menos» " + c.autoeval[2] + " · «fácil» " + c.autoeval[3] + ".</p>"
      + (c.avisos.length ? "<h3>Para atender</h3><ul>" + c.avisos.map((a) => "<li><b>" + esc(a.codigo) + "</b>: " + esc(a.texto) + "</li>").join("") + "</ul>" : "")
      + "<h3>Su voz</h3><p>" + c.conComentario + " comentarios al terminar y " + c.conObservacion + " observaciones propias.</p>" + (c.voz.length ? "<ul>" + c.voz.map((v) => "<li>" + esc(v.fecha) + " · <i>" + esc(v.titulo) + "</i>: «" + esc(v.texto) + "»</li>").join("") + "</ul>" : "")
      + "<h3>Registro de evidencias</h3>" + tabla(["Fecha", "Tipo", "Actividad", "Área", "Objetivos (logro)", "Min", "Fotos", "Sello"], c.muestras.slice(-80).map((m) => [esc(m.fecha), esc(m.tipo), esc(m.titulo) + (m.fichaId ? ' <span class="mut">(ficha ' + esc(m.fichaId) + " v" + esc(m.fichaVersion || 1) + ")</span>" : ""), esc(m.area), m.objetivos.map((o) => esc(o.codigo) + (o.logro === null ? "" : " (" + o.logro + ")")).join(", "), m.minutos, m.fotos, m.sello ? '<span title="' + esc(m.sello.id + " · " + m.sello.hora) + '">🔒 ' + esc(m.sello.id.slice(0, 10)) + "</span>" : '<span class="mut">—</span>']))
      + (c.muestras.length > 80 ? '<p class="mut">Se muestran las últimas 80; la lista completa está en Registro (CSV).</p>' : "") + "</section>";
  };
  return '<article class="informe"><h1>Informe de la escuela en casa</h1><p>Período: <b>' + esc(inf.desde) + "</b> a <b>" + esc(inf.hasta) + "</b> · " + inf.habiles + " días hábiles · generado el " + esc(inf.generado) + "</p>"
    + '<div class="icifras">' + [[T.actividades, "actividades registradas"], [horas(T.minutos), "de trabajo"], [T.programadas ? pct(T.hechas, T.programadas) + " %" : "—", "de las fichas programadas, hechas"], [T.evaluadas, "actividades con observación de un adulto"], [T.fotos, "fotos de evidencia"], [inf.fichasUsadas, "fichas distintas usadas"]].map(([v, t]) => "<div><b>" + esc(v) + "</b><span>" + esc(t) + "</span></div>").join("") + "</div>"
    + inf.chicos.map(chico).join("")
    + '<section class="imetodo"><h2>Cómo se obtienen estos datos</h2><ul><li>Cada actividad hecha es un registro que se crea en el momento (fecha, quién lo cargó, a qué ficha y versión corresponde) y <b>no se edita ni se borra</b>: una corrección es un registro nuevo que reemplaza al anterior, y queda la huella de los dos.</li>'
    + "<li>Lo programado es la ficha que un adulto asignó para un día; «hecho» es que hay una actividad entregada de esa asignación.</li><li>Los niveles de logro (0 sin evidencia · 1 en exploración · 2 con ayuda · 3 por sí solo) los observa un adulto en cada actividad. <b>El nivel 3 exige dos muestras en fechas distintas</b>; con una sola queda en 2.</li>"
    + "<li>Los objetivos son los del programa de la escuela para la edad de cada chico; el programa completo, las fichas, sus fundamentos pedagógicos y las versiones anteriores están guardados en la base y se pueden mostrar.</li><li>Este informe se calcula solo a partir de esos registros: no tiene números escritos a mano.</li>"
    + "<li><b>Sello de tiempo (🔒)</b>: cada noche se calcula la huella SHA-256 de cada registro nuevo (actividad, foto y observación del adulto, tal como quedaron guardados) y la lista de huellas del día se sella con dos métodos independientes: una <b>autoridad de sellado de tiempo</b> (RFC 3161: Sectigo o DigiCert) y <b>OpenTimestamps</b> (anclado en la cadena de Bitcoin). Prueba que ese registro existía, exactamente así, a más tardar en esa fecha, y que no cambió después. Se verifica sin depender de esta escuela: con <code>sha256sum</code>, <code>openssl ts -verify</code> y opentimestamps.org, sobre la carpeta que se exporta de cada sello."
    + (inf.sellos && inf.sellos.length ? " En este período: " + inf.sellos.length + " sellos, " + (T.sellados || 0) + " de " + T.actividades + " actividades selladas." : "") + "</li></ul></section></article>";
}

// ── Sellos de tiempo (educacion-12, 7-dic-2026, Mauro: «una validación irrefutable de la temporalidad de un archivo al momento de guardarlo… que los documentos que se
// guarden como prueba del avance de los niños tengan este sello»). Cada noche la corrida (herramientas/sellar.mjs) arma la HUELLA de cada registro nuevo y sella la LISTA del día
// con dos métodos: una autoridad RFC 3161 y OpenTimestamps (Bitcoin). Acá vive lo que se puede rehacer sin red: el texto exacto que se sella y cómo se lee.
export const SELLO = Object.freeze({ formato: "sello-1", colecciones: Object.freeze(["trabajos", "fotos", "evaluaciones"]), margenDias: 3, manifiestoMax: 900000,
  tsa: Object.freeze(["http://timestamp.sectigo.com", "http://timestamp.digicert.com"]),
  calendarios: Object.freeze(["https://alice.btc.calendar.opentimestamps.org", "https://bob.btc.calendar.opentimestamps.org"]) });
/** JSON canónico: claves ordenadas, sin `undefined`. El mismo objeto da SIEMPRE el mismo texto (y la misma huella). */
export function canonico(v) {
  if (v === null || v === undefined) return "null";
  if (typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonico).join(",") + "]";
  return "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canonico(v[k])).join(",") + "}";
}
/** El nombre con que un registro aparece en la lista (y en la carpeta exportada). */
export const nombreSellado = (coleccion, id) => coleccion + "_" + id + ".json";
/** El texto EXACTO de un registro que se sella: su colección, su id y sus campos (sin el id repetido), en JSON canónico y con un salto final. */
export function textoSellado(coleccion, id, datos) { const d = { ...(datos || {}) }; delete d.id; return canonico({ coleccion, id, datos: d }) + "\n"; }
/** SHA-256 en hexadecimal (la del navegador o la de node 19+; las dos dan lo mismo). */
export async function huella(texto) {
  const b = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
/** La lista del día, en el formato de `sha256sum` (se comprueba con `sha256sum -c`): una línea «huella  nombre» por registro, ordenada por nombre. */
export function manifiestoSellos(entradas) {
  const vistas = new Set();
  return entradas.filter((e) => /^[0-9a-f]{64}$/.test(e.huella) && !vistas.has(e.nombre) && vistas.add(e.nombre)).sort((a, b) => (a.nombre < b.nombre ? -1 : 1)).map((e) => e.huella + "  " + e.nombre + "\n").join("");
}
/** Lee una lista sellada: [{ huella, nombre, coleccion, id }]. */
export function leerManifiesto(texto) {
  return String(texto || "").split("\n").map((l) => /^([0-9a-f]{64})  (([a-z]+)_(.+)\.json)$/.exec(l)).filter(Boolean).map((m) => ({ huella: m[1], nombre: m[2], coleccion: m[3], id: m[4] }));
}
/** nombre → { id, hora, bitcoin } de los sellos (para marcar 🔒 en el informe). */
export function indiceSellos(sellos) {
  const out = {};
  for (const s of [...(sellos || [])].sort((a, b) => String(a.id).localeCompare(String(b.id)))) for (const e of leerManifiesto(s.manifiesto)) if (!out[e.nombre]) out[e.nombre] = { id: s.id, hora: s.tsaHora || "", bitcoin: s.otsEstado === "bitcoin", huella: e.huella };
  return out;
}
/** El documento `sellos/{id}`. `tsa` = { url, hora, tsr (base64) } o null; `ots` = [{ cal, nonce (hex), resp (base64), completo }]. Hace falta al menos un método. */
export function docSello({ manifiesto, huellaLista, n, desde, hasta, tsa, ots }, { uid }, ahora = Date.now()) {
  if (!manifiesto || manifiesto.length > SELLO.manifiestoMax) throw new Error("La lista del día está vacía o es demasiado grande.");
  if (!/^[0-9a-f]{64}$/.test(huellaLista || "")) throw new Error("Falta la huella de la lista.");
  const o = (ots || []).filter((x) => x && x.cal && x.resp).map((x) => ({ cal: String(x.cal), nonce: String(x.nonce || ""), resp: String(x.resp), completo: !!x.completo }));
  if (!(tsa && tsa.tsr) && !o.length) throw new Error("Ningún método de sellado respondió: no se guarda nada.");
  return { formato: SELLO.formato, manifiesto, huella: huellaLista, n: Number(n) || 0, desde: Number(desde) || 0, hasta: Number(hasta) || 0,
    tsa: tsa && tsa.tsr ? String(tsa.url) : "", tsaHora: tsa && tsa.tsr ? String(tsa.hora || "") : "", tsr: tsa && tsa.tsr ? String(tsa.tsr) : "",
    ots: o, otsEstado: !o.length ? "sin" : o.some((x) => x.completo) ? "bitcoin" : "pendiente", uid, creado: ahora, actualizado: ahora };
}
/** El id de un sello: el corte en UTC, legible y ordenable (20261208T031500Z). */
export const idSello = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
