/* padres.js — panel de los padres. Sello: padres-15 (25-dic-2026: la secuencia de Roli); padres-14 (23-dic-2026: pestaña «📘 Hoy», con la ficha, la preparación de Roli y las descargas); padres-13 (9-dic-2026, Mauro: «falta… la posibilidad de agregar las fotos» a un trabajo: «Registrar una experiencia» acepta fotos y Revisión puede sumar fotos a cualquier trabajo); padres-12 (9-dic-2026: Importar también carga las IMÁGENES de la guía —por el nombre de archivo, que es el id que nombra el JSON—); padres-11 (9-dic-2026: Importar trae el «paquete para el chat» —paquete-chat.js— y guarda la guía y los fundamentos que vengan con la ficha); padres-10 (8-dic-2026: la clase de música de BandoMaps se lee en Revisión y en el Registro —`textoMusica`—); padres-9 (8-dic-2026: el Informe marca 🔒 cada evidencia con su sello de tiempo —`sellos/`—); padres-8 (7-dic-2026: pestaña «Informe» —el informe automático para el orientador o una inspección, `informeEscuela`—; padres-7, el mismo día: pestaña «Registro» —la tabla de actividades de los chicos con filtros, resumen y CSV— y «Registrar una experiencia»; padres-6, 5-dic-2026: el rol «casa» —la sesión del aparato de los chicos, como en Casa de Puntos—;
   padres-5: más de un administrador —se da el rol «admin» desde Accesos— y la persona crea su cuenta
   en la puerta; padres-4: las misiones de «Roli va a la escuela» se editan enteras acá —área,
   referencia, materiales, orden—; padres-3: el programa completo, los objetivos y las fichas viven SÓLO en la
   base y se editan acá —nada de contenido en el sitio público—; el cupo de las fotos en Inicio. padres-2: dentro del repo roli, base roli-467a4;
   las fichas de persona son `usuarios/` —las mismas de Roli—, con el rol «colaborador» para quien sólo usa Roli).
   Todo el contenido se edita desde acá y vive en Firestore (nada sensible en GitHub). */
import * as F from "./firebase-init.js";
import { ctx, esc, avisoEn as aviso, explicar, salir, rolDe } from "./acceso.js";
import * as E from "./educacion.js";
import * as PQ from "./paquete-chat.js";
import { PREP } from "./ordenes.js";

const S = { imgs: [], exFotos: [], inf: { kidId: "", desde: "", hasta: "" }, reg: { kidId: "", tipo: "", area: "", desde: "", hasta: "", objetivo: "", evaluada: "", q: "" }, tab: "hoy", d: {}, semana: E.hoyISO(), edit: null, fotos: {}, msg: "" };
const $ = (s, r = document) => r.querySelector(s);
const quien = () => ({ uid: ctx.user.uid, nombre: (ctx.persona && ctx.persona.nombre) || "" });
const COLS = ["ninos", "fichas", "asignadas", "trabajos", "evaluaciones", "objetivos", "proyectos", "decisiones", "misiones", "programa", "usuarios", "cambios", "carpetas", "sellos"];
const TABS = [["hoy", "📘 Hoy"], ["inicio", "Inicio"], ["cronograma", "Cronograma"], ["fichas", "Fichas"], ["importar", "Importar"], ["revision", "Revisión"], ["registro", "Registro"], ["evolucion", "Evolución"], ["programa", "Programa"], ["roli", "Roli"], ["chicos", "Chicos y accesos"], ["informe", "Informe"], ["carpeta", "Carpeta orientador"], ["cambios", "Historial"]];

async function leer(c) { const s = await F.getDocs(F.collection(F.db, c)); return s.docs.map((x) => ({ id: x.id, ...x.data() })); }
async function cargar() {
  const r = await Promise.allSettled(COLS.map(leer));
  // los pedidos de acceso los lee sólo un administrador; sin las reglas v15 no hay ninguno que mostrar
  S.d.solicitudes = rolDe() === "admin" ? await leer("solicitudes").catch(() => []) : [];
  COLS.forEach((c, i) => { S.d[c] = r[i].status === "fulfilled" ? r[i].value : []; if (r[i].status === "rejected") S.msg = "No se pudo leer «" + c + "»: " + explicar(r[i].reason); });
}
const nino = (id) => (S.d.ninos || []).find((n) => n.id === id) || { alias: "?", edad: 0 };
const ninos = () => (S.d.ninos || []).filter((n) => n.activo !== false).sort((a, b) => a.alias.localeCompare(b.alias));
const ficha = (id) => (S.d.fichas || []).find((f) => f.id === id);
const programaGeneral = () => (S.d.programa || []).find((x) => x.id === "general") || { orientacion: "", documento: "", version: 1 };
const hechas = () => { const e = new Set((S.d.evaluaciones || []).map((x) => x.trabajoId)); return e; };

async function guardar(col, id, data, tipoCambio, detalle, antes) {
  const ref = id ? F.doc(F.db, col, id) : F.doc(F.collection(F.db, col));
  await F.setDoc(ref, data);
  if (tipoCambio) await F.addDoc(F.collection(F.db, "cambios"), E.docCambio(tipoCambio, detalle, antes ? JSON.stringify(antes).slice(0, 2000) : "", quien()));
  return ref.id;
}
async function refrescar(msg) { await cargar(); if (msg) S.msg = msg; pintar(); }
const chips = (f) => '<span class="chip ' + f.estado + '">' + E.esc(E.ESTADOS_FICHA[f.estado] || f.estado) + "</span>";
const opts = (obj, sel) => Object.entries(obj).map(([k, v]) => '<option value="' + esc(k) + '"' + (k === sel ? " selected" : "") + ">" + esc(v) + "</option>").join("");
const lineas = (a) => (a || []).join("\n");
const dib = (svg) => { const s = E.sanearSvg(svg); return s ? '<div class="dib">' + s + "</div>" : ""; };

/** Las fotos contra el GiB gratuito de Firestore (cota de arriba: cada foto contada al máximo permitido). */
function cupo() {
  const n = E.fotosGuardadas(S.d.trabajos), usado = n * (E.FOTO.max + 400), anio = E.cupoFotos({ chicos: Math.max(1, ninos().length), fotosPorDia: 4 });
  const pct = (x) => (x * 100).toFixed(x < 0.1 ? 1 : 0) + " %";
  return '<div class="card"><h3>Fotos y cupo gratuito</h3><p>' + n + " fotos guardadas: como mucho " + Math.round(usado / 1048576) + " MB (" + pct(usado / E.CUPO_BYTES) + " del GiB gratuito de la base).</p>"
    + '<p class="mut">Cada foto se reduce en el aparato antes de subir (hasta ' + E.FOTO.lados[0] + " px y " + Math.round(E.FOTO.max * 3 / 4 / 1024) + " KB). Con 4 fotos por chico por día hábil se usa como mucho " + pct(anio.partes) + " por año.</p></div>";
}

/** Las imágenes elegidas para la guía importada: id (del nombre del archivo) y una miniatura. */
const listaImgs = () => S.imgs.length ? S.imgs.map((i) => '<figure style="margin:.2rem;text-align:center;font-size:.8rem"><img alt="" src="' + esc(i.datos) + '" style="height:64px;border-radius:6px"><figcaption><code>' + esc(i.id) + '</code> <button type="button" class="link mal" data-a="quitarImg" data-id="' + esc(i.id) + '" aria-label="Quitar ' + esc(i.id) + '">✕</button></figcaption></figure>').join("") : '<span class="mut">Ninguna elegida.</span>';
/** Reduce una imagen a JPEG antes de guardarla (lados y calidades de mayor a menor hasta entrar en E.GUIA.imagenMax caracteres). */
function reducirImg(file) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => { URL.revokeObjectURL(url);
      for (const lado of [E.GUIA.imagenLado, 900, 720, 560]) { const k = Math.min(1, lado / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        for (const q of [0.75, 0.65, 0.55, 0.45, 0.35]) { const d = c.toDataURL("image/jpeg", q); if (d.length <= E.GUIA.imagenMax) return ok(d); } }
      mal(new Error("«" + file.name + "» no entra en el tamaño permitido.")); };
    im.onerror = () => { URL.revokeObjectURL(url); mal(new Error("No se pudo leer «" + file.name + "».")); }; im.src = url;
  });
}
/** Reduce una foto a JPEG ANTES de subirla, con los topes de las fotos de los chicos (p = E.FOTO o E.MINI). Nunca sube el original. */
function reducirFoto(file, p) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => { URL.revokeObjectURL(url);
      for (const lado of p.lados) { const k = Math.min(1, lado / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        for (const q of p.calidades) { const d = c.toDataURL("image/jpeg", q); if (d.length <= p.max) return ok(d); } }
      mal(new Error("«" + file.name + "» no entra en el tamaño permitido: probá con una foto más de cerca.")); };
    im.onerror = () => { URL.revokeObjectURL(url); mal(new Error("No se pudo leer «" + file.name + "».")); }; im.src = url;
  });
}
/** Las fotos elegidas para una experiencia nueva (`exFotos`), con su miniatura. */
const listaExFotos = () => S.exFotos.length ? S.exFotos.map((f, i) => '<figure style="margin:.2rem;text-align:center"><img alt="foto ' + (i + 1) + '" src="' + esc(f.d) + '" style="height:64px;border-radius:6px"><figcaption><button type="button" class="link mal" data-a="quitarExFoto" data-i="' + i + '" aria-label="Quitar la foto ' + (i + 1) + '">✕</button></figcaption></figure>').join("") : '<span class="mut">Sin fotos todavía.</span>';
/* ───────── pantallas ───────── */
const APK = "https://github.com/maurogasta-crypto/casapuntos/releases/download/ultimo/CasaDePuntos.apk";   // el release «ultimo» siempre es el más nuevo; el QR (iconos/qr-apk.svg) lleva esta misma dirección
const V = {
  // padres-14 (23-dic-2026, Mauro: «agrega una pestaña donde se descargue la APK y donde se pueda ver esta ficha»): la ficha de hoy entera, la preparación de Roli y las descargas.
  hoy() {
    const hoy = E.hoyISO(), del = (S.d.asignadas || []).filter((a) => a.fecha === hoy), porFicha = new Map(); for (const a of del) porFicha.set(a.fichaId, [...(porFicha.get(a.fichaId) || []), a]);
    const conRoli = del.some((a) => a.roli && (a.roli.comandos || []).length), hecha = (a) => (S.d.trabajos || []).some((t) => t.asignadaId === a.id);
    const fichas = [...porFicha].map(([id, as]) => '<div class="card"><h2>' + esc(as[0].titulo) + "</h2>" + dib(as[0].img)
      + '<div class="row"><a class="btn" href="guia.html?ficha=' + encodeURIComponent(id) + '">📖 Guía paso a paso</a>' + as.map((a) => '<a class="btn" href="fichas.html?chico=' + encodeURIComponent(nino(a.kidId).alias) + '">👀 Como la ve ' + esc(nino(a.kidId).alias) + "</a>").join("") + "</div>"
      + '<div class="grid">' + as.map((a) => "<div><h3>" + esc(nino(a.kidId).alias) + (hecha(a) ? " ✅ entregada" : " ⏳ sin entregar") + "</h3><ol>" + (a.items || []).map((t) => "<li>" + esc(t) + "</li>").join("") + "</ol></div>").join("") + "</div>"
      + (as[0].roli && as[0].roli.mision ? "<p><b>🤖 Con Roli:</b> " + esc(as[0].roli.mision) + "</p>" + (as[0].roli.nota ? '<p class="mut">' + esc(as[0].roli.nota) + "</p>" : "") : "") + "</div>").join("");
    const fichaHoy = '<div id="hoyFicha">' + (fichas || '<div class="card"><p>No hay ficha programada para hoy.</p><button data-a="tab" data-v="cronograma">Ir al cronograma</button></div>') + "</div>";
    const preparar = '<div class="card" id="hoyRoli"><h2>🔧 Preparar a Roli' + (conRoli ? " antes de empezar" : "") + '</h2><p class="mut">En orden: si un paso no sale, no sigan al otro.</p><ol>' + PREP.map((p) => "<li><b>" + p.t + "</b>" + (p.quien ? ' <span class="mut">(' + p.quien + ")</span>" : "") + "<ul>" + p.li.map((x) => "<li>" + x + "</li>").join("") + "</ul>" + (p.mal ? '<p class="mut">' + p.mal + "</p>" : "") + "</li>").join("") + "</ol>"
      + '<p><a class="btn pri" href="mando.html#preparar">🎮 Abrir los pasos con sus botones</a></p><p class="mut">Los botones hablan con Roli por Bluetooth: usalos en el teléfono, con la app de abajo. Firefox no puede.</p></div>';
    const descargas = '<div class="card" id="hoyBajar"><h2>📲 Descargas</h2><div class="grid"><div><h3>Casa de Puntos, para el teléfono</h3><p>La app de los chicos: los puntos, la ficha de hoy y el mando de Roli.</p><p><a class="btn pri" href="' + APK + '">Descargar la app (APK)</a></p><p class="mut">Si estás en la laptop, apuntá la cámara del teléfono a este código:</p><img src="iconos/qr-apk.svg" alt="Código QR para descargar la app en el teléfono" width="180" height="180" style="background:#fff;border-radius:8px"></div>'
      + '<div><h3>Programa de Roli</h3><p>Se carga desde la laptop, por USB.</p><p><a class="btn" href="firmware/roli_programa.ino" download>Descargar roli_programa.ino</a></p><h3>App para Lubuntu</h3><p>Casa de Puntos, la ficha, Roli y la escuela en una ventana.</p><p><a class="btn" href="laptop/escuela-en-casa.deb" download>Descargar escuela-en-casa.deb</a></p><pre>sudo apt install ./escuela-en-casa.deb</pre></div></div></div>';
    return '<div class="row">' + (conRoli ? '<button data-a="ir" data-v="hoyRoli">🔧 Preparar a Roli</button>' : "") + '<button data-a="ir" data-v="hoyFicha">📘 La ficha de hoy</button><button data-a="ir" data-v="hoyBajar">📲 Descargar la app</button></div>'
      + (conRoli ? preparar + fichaHoy + descargas : fichaHoy + descargas + preparar);
  },
  inicio() {
    const rev = (S.d.fichas || []).filter((f) => f.estado === "revision"), sinEval = (S.d.trabajos || []).filter((t) => !hechas().has(t.id) && t.tipo !== "asamblea"), dec = (S.d.decisiones || []).filter((d) => !d.elegida);
    const hoy = E.hoyISO(), delDia = (S.d.asignadas || []).filter((a) => a.fecha === hoy);
    return '<div class="grid"><div class="card"><h3>Hoy</h3>' + (delDia.length ? delDia.map((a) => "<p><b>" + esc(nino(a.kidId).alias) + "</b>: " + esc(a.titulo) + (S.d.trabajos.some((t) => t.asignadaId === a.id) ? " ✅" : " ⏳") + "</p>").join("") : '<p class="mut">No hay fichas programadas para hoy.</p>') + '</div>'
      + '<div class="card"><h3>Para revisar</h3><p>' + sinEval.length + ' trabajos sin evaluar</p><button data-a="tab" data-v="revision">Ir a Revisión</button></div>'
      + '<div class="card"><h3>Fichas en revisión</h3><p>' + rev.length + " esperando tu aprobación</p>" + rev.slice(0, 4).map((f) => "<div>• " + esc(f.titulo) + "</div>").join("") + '<button data-a="tab" data-v="fichas">Ver fichas</button></div>'
      + '<div class="card"><h3>Decisiones abiertas</h3><p>' + dec.length + "</p>" + dec.slice(0, 3).map((d) => "<div>• " + esc(d.pregunta) + "</div>").join("") + '<button data-a="tab" data-v="programa">Ir al programa</button></div></div>'
      + cupo()
      + (ninos().length ? "" : '<div class="card aviso">Todavía no hay chicos cargados: andá a «Chicos y accesos».</div>');
  },
  cronograma() {
    const dias = E.semana(S.semana), aprobadas = (S.d.fichas || []).filter((f) => f.estado === "aprobada").sort((a, b) => (a.orden || 0) - (b.orden || 0));
    const celda = (n, d) => { const a = (S.d.asignadas || []).find((x) => x.id === E.idAsignada(d, n.id)); return '<div class="dia">' + (a ? "<b>" + esc(a.titulo) + '</b> <button class="link mal" data-a="quitar" data-id="' + esc(a.id) + '">quitar</button>' : '<select data-a="programar" data-k="' + esc(n.id) + '" data-d="' + d + '"><option value="">+ programar…</option>' + aprobadas.map((f) => '<option value="' + esc(f.id) + '">' + esc(f.titulo) + "</option>").join("") + "</select>") + "</div>"; };
    return '<div class="card"><div class="row"><button data-a="sem" data-v="-7">◀</button><b class="f">Semana del ' + esc(dias[0]) + '</b><button data-a="sem" data-v="7">▶</button></div>'
      + '<table><tr><th></th>' + dias.map((d) => "<th>" + E.etiquetaDia(d) + "</th>").join("") + "</tr>" + ninos().map((n) => "<tr><td><b>" + esc(n.alias) + "</b><br><span class='mut'>" + n.edad + " años</span></td>" + dias.map((d) => "<td>" + celda(n, d) + "</td>").join("") + "</tr>").join("") + "</table>"
      + '<p class="mut">Sólo se pueden programar fichas «aprobadas». Cada chico ve los ejercicios de su edad, sin objetivo ni clave.</p></div>';
  },
  fichas() {
    const e = S.edit;
    if (e) return V.editor(e === "nueva" ? { titulo: "", area: "mat", linea: "", objetivos: [], q7: [], q10: [], img: "", roli: { mision: "", comandos: [], nota: "" }, clave: "", fuentes: [], aviso: "Ejercicio de elaboración propia: sin fuente.", estado: "borrador", version: 1, orden: 0 } : ficha(e), e);
    const g = (est) => (S.d.fichas || []).filter((f) => f.estado === est).sort((a, b) => (a.orden || 0) - (b.orden || 0));
    return '<div class="row"><button class="pri" data-a="editar" data-id="nueva">+ Nueva ficha</button><button data-a="tab" data-v="importar">Importar desde Claude</button></div>'
      + ["revision", "borrador", "aprobada", "archivada"].map((est) => '<h3>' + E.ESTADOS_FICHA[est] + " (" + g(est).length + ')</h3><div class="grid">' + g(est).map((f) => '<div class="card"><b>' + esc(f.titulo) + "</b> " + chips(f) + '<div class="mut">' + esc(E.AREAS[f.area] || "") + " · v" + f.version + " · " + esc((f.objetivos || []).join(", ") || "sin objetivo") + '</div><button data-a="editar" data-id="' + esc(f.id) + '">Abrir / editar</button></div>').join("") + "</div>").join("");
  },
  editor(f, id) {
    const objs = (S.d.objetivos || []).filter((o) => o.activo !== false).sort((a, b) => a.codigo.localeCompare(b.codigo, "es", { numeric: true }));
    const falta = E.faltaParaAprobar(f);
    return '<div class="card" data-ed="' + esc(id) + '"><h2>' + (id === "nueva" ? "Nueva ficha" : esc(f.titulo)) + " " + (id !== "nueva" ? chips(f) : "") + '</h2><div class="aviso" hidden id="avEd"></div>'
      + '<label>Título<input name="titulo" value="' + esc(f.titulo) + '" maxlength="100"></label>'
      + '<div class="row"><label class="f">Área<select name="area">' + opts(E.AREAS, f.area) + '</select></label><label class="f">Línea<select name="linea"><option value="">—</option>' + opts(E.LINEAS, f.linea) + '</select></label><label class="f">Estado<select name="estado">' + opts(E.ESTADOS_FICHA, f.estado) + '</select></label><label>Orden<input name="orden" type="number" value="' + (f.orden || 0) + '" style="width:5rem"></label></div>'
      + '<label>Objetivos (ocultos para el chico; hasta 3)</label><div class="row">' + objs.map((o) => '<label class="chip"><input type="checkbox" name="obj" value="' + esc(o.codigo) + '"' + ((f.objetivos || []).includes(o.codigo) ? " checked" : "") + ' style="width:auto"> ' + esc(o.codigo) + "</label>").join("") + (objs.length ? "" : '<span class="mut">Cargá los objetivos en «Programa».</span>') + "</div>"
      + '<div class="row"><label class="f">Ejercicios 7 años (uno por renglón)<textarea name="q7">' + esc(lineas(f.q7)) + '</textarea></label><label class="f">Ejercicios 10 años (uno por renglón)<textarea name="q10">' + esc(lineas(f.q10)) + "</textarea></label></div>"
      + '<label>Dibujo (SVG; sólo formas, líneas y texto)<textarea name="img">' + esc(f.img) + "</textarea></label>" + dib(f.img)
      + '<h3>Puente con Roli</h3><label>Misión<input name="mision" value="' + esc(f.roli.mision) + '"></label><label>Secuencia: un paso por renglón, sin tildes ni «programa»/«fin»; para repetir todo, «ejecutar 3» al final<textarea name="comandos">' + esc(lineas(f.roli.comandos)) + '</textarea></label><label>Nota<input name="nota" value="' + esc(f.roli.nota) + '"></label>'
      + '<label>Clave de respuestas (oculta para el chico)<textarea name="clave">' + esc(f.clave) + '</textarea></label><label>Fuentes (una por renglón)<textarea name="fuentes">' + esc(lineas(f.fuentes)) + '</textarea></label><label>Aviso<input name="aviso" value="' + esc(f.aviso) + '"></label>'
      + (falta.length && f.estado !== "aprobada" ? '<p class="mut">Para aprobar falta: ' + esc(falta.join(", ")) + ".</p>" : "")
      + '<div class="row"><button class="pri" data-a="guardarFicha">Guardar</button><button data-a="aprobar">Aprobar</button><button data-a="editar" data-id="">Cerrar</button>' + (id !== "nueva" ? '<button data-a="archivar" class="mal">Archivar</button>' : "") + "</div></div>";
  },
  importar() {
    return '<div class="card"><h2>1 · Armar la ficha con un chat</h2><p class="mut">Descargá el <b>paquete para el chat</b>: un .zip con el programa, los objetivos, las fichas que ya hay (sin claves) y las órdenes de Roli, más las instrucciones para que el chat te ayude a armar <b>una ficha con su guía y sus fundamentos</b> y te la devuelva lista para pegar acá abajo. Los nombres de los chicos se tapan; no lleva trabajos, fotos ni evaluaciones. <b>Es el contenido de tu programa: pasalo sólo al chat que elijas.</b></p><div class="row"><button class="pri" data-a="paquete">📦 Descargar el paquete para el chat</button></div></div>'
      + '<div class="card"><h2>2 · Importar lo que devolvió el chat</h2><p class="mut">Pegá el JSON (formato <code>edu-ficha-1</code>), tocá «Revisar» y guardá. Entra como «en revisión» —con su guía y sus fundamentos si los trae—: nada llega a un chico sin tu aprobación.</p><textarea id="imp" style="min-height:12rem" placeholder="{ &quot;formato&quot;:&quot;edu-ficha-1&quot;, &quot;fichas&quot;:[…] }"></textarea>'
      + '<h3>Imágenes de la guía</h3><p class="mut">Si el JSON nombra imágenes (<code>"imagenes": [{ "id": "etapa-1-cables" }]</code>), elegí acá las fotos <b>con ese nombre de archivo</b> (<code>etapa-1-cables.jpg</code>). Se unen por el nombre y quedan en la etapa, en el orden del JSON. Se reducen en este aparato antes de guardarse.</p><input type="file" id="impImgs" accept="image/*" multiple><div id="impImgsLista" class="row">' + listaImgs() + '</div>'
      + '<div class="row"><button class="pri" data-a="validar">Revisar</button></div><div id="impRes"></div></div>';
  },
  revision() {
    const ev = hechas(), pend = (S.d.trabajos || []).filter((t) => !ev.has(t.id)).sort((a, b) => b.creado - a.creado), cods = (S.d.objetivos || []);
    return pend.length ? pend.map((t) => {
      const f = ficha(t.fichaId), lista = (f && f.objetivos) || [], k = nino(t.kidId);
      return '<div class="card" data-t="' + esc(t.id) + '"><h3>' + esc(t.titulo) + ' <span class="mut">· ' + esc(k.alias) + " · " + esc(t.fecha) + " · " + esc(E.TIPOS_TRABAJO[t.tipo] || t.tipo) + (t.minutos ? " · " + t.minutos + " min" : "") + '</span></h3>'
        + "<ol>" + (t.enunciado || []).map((x) => "<li>" + esc(x) + "</li>").join("") + "</ol>" + (t.musica ? "<p><b>🎵 La clase:</b> " + esc(E.textoMusica(t.musica)) + "</p>" : "") + (t.respuesta && t.respuesta.texto ? "<p><b>Respuesta:</b> " + esc(t.respuesta.texto) + "</p>" : "") + (t.observacion ? "<p><b>💭 Lo que contó:</b> " + esc(t.observacion) + "</p>" : "") + (Array.isArray(t.hechos) && (t.enunciado || []).length ? '<p class="mut">Tildó ' + t.hechos.length + " de " + t.enunciado.length + " consignas.</p>" : "") + (t.respuesta && t.respuesta.roli ? "<p class='mut'>Roli: " + esc(JSON.stringify(t.respuesta.roli)) + "</p>" : "")
        + (t.autoeval ? '<p class="mut">Cómo se sintió: ' + "★".repeat(t.autoeval) + "</p>" : "") + (f && f.clave ? '<details><summary>Clave</summary><pre style="white-space:pre-wrap">' + esc(f.clave) + "</pre></details>" : "")
        + '<div class="row"><button data-a="fotos" data-id="' + esc(t.id) + '">Ver fotos' + ((t.fotos || []).length ? " (" + t.fotos.length + ")" : "") + '</button><label class="mut">📷 Agregar fotos <input type="file" accept="image/*" multiple data-foto-para="' + esc(t.id) + '"></label></div><div data-fotos="' + esc(t.id) + '">' + (S.fotos[t.id] || "") + "</div>"
        + "<h4>Objetivos</h4>" + lista.map((c) => '<div class="row"><b style="width:6rem">' + esc(c) + '</b><span class="f mut">' + esc(((cods.find((o) => o.codigo === c) || {}).texto) || "") + '</span><select data-obj="' + esc(c) + '"><option value="">—</option>' + E.NIVELES.map((n, i) => '<option value="' + i + '">' + i + " · " + esc(n) + "</option>").join("") + "</select></div>").join("") + (lista.length ? "" : '<p class="mut">La ficha no tiene objetivos: elegí uno abajo.</p>')
        + '<div class="row"><select data-extra><option value="">+ otro objetivo…</option>' + cods.filter((o) => o.edad === k.edad && !lista.includes(o.codigo)).map((o) => '<option value="' + esc(o.codigo) + '">' + esc(o.codigo) + " " + esc(o.texto) + "</option>").join("") + '</select></div><label>Comentario<input name="com"></label><button class="pri" data-a="evaluar" data-id="' + esc(t.id) + '">Guardar evaluación</button></div>';
    }).join("") : '<div class="card">No hay trabajos pendientes de revisión.</div>';
  },
  registro() {
    const f = S.reg, filas = E.filtrarRegistro(E.registroActividades({ trabajos: S.d.trabajos || [], fichas: S.d.fichas || [], evaluaciones: S.d.evaluaciones || [], ninos: S.d.ninos || [], proyectos: S.d.proyectos || [] }), f), r = E.resumenRegistro(filas);
    const sel = (n, opts, v) => '<select class="f" data-a="filtroReg" data-n="' + n + '"><option value="">' + opts[0] + "</option>" + opts[1].map(([k, t]) => '<option value="' + esc(k) + '"' + (k === v ? " selected" : "") + ">" + esc(t) + "</option>").join("") + "</select>";
    const tipos = Object.entries(E.TIPOS_TRABAJO), areas = Object.entries(E.AREAS), cods = [...new Set((S.d.objetivos || []).map((o) => o.codigo))].sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
    const lg = (n) => (n === null ? "·" : ["0", "1", "2", "3"][n]);
    return '<div class="card"><h2>Registro de actividades</h2><p class="mut">Una fila por cada actividad que hizo un chico (fichas, Roli, proyectos, exploraciones y vida cotidiana), con su ficha, su objetivo y lo que observó él y lo que observaste vos. Es la misma tabla de la que sale la evolución y la carpeta.</p>'
      + '<div class="row">' + sel("kidId", ["Todos los chicos", ninos().map((n) => [n.id, n.alias])], f.kidId) + sel("tipo", ["Todos los tipos", tipos], f.tipo) + sel("area", ["Todas las áreas", areas], f.area) + sel("objetivo", ["Cualquier objetivo", cods.map((c) => [c, c])], f.objetivo) + sel("evaluada", ["Evaluadas o no", [["si", "Evaluadas"], ["no", "Sin evaluar"]]], f.evaluada) + "</div>"
      + '<div class="row"><label>Desde <input type="date" id="rgD" value="' + esc(f.desde) + '"></label><label>Hasta <input type="date" id="rgH" value="' + esc(f.hasta) + '"></label><input class="f" id="rgQ" placeholder="Buscar en título, respuesta u observación" value="' + esc(f.q) + '"><button data-a="aplicarReg">Buscar</button><button data-a="csvReg">⬇ CSV</button></div></div>'
      + '<div class="card"><h3>' + r.total + " actividades · " + r.sinEvaluar + " sin evaluar</h3><p class='mut'>" + Object.entries(r.porTipo).map(([k, v]) => esc(k) + ": " + v).join(" · ") + (Object.keys(r.porArea).length ? " — " + Object.entries(r.porArea).map(([k, v]) => esc(k || "sin área") + ": " + v).join(" · ") : "") + "</p>"
      + Object.entries(r.porChico).map(([k, v]) => "<p><b>" + esc(k) + "</b>: " + v.actividades + " actividades · " + v.minutos + " min · " + v.fotos + " fotos · " + v.conObservacion + " con observación propia</p>").join("")
      + (Object.keys(r.porObjetivo).length ? "<p class='mut'>Objetivos trabajados: " + Object.entries(r.porObjetivo).sort(([a], [b]) => a.localeCompare(b, "es", { numeric: true })).map(([c, v]) => esc(c) + " ×" + v.veces + (v.ultimoLogro !== null ? " (últ. " + v.ultimoLogro + ")" : "")).join(" · ") + "</p>" : "") + "</div>"
      + '<div class="card" style="overflow:auto"><table><tr><th>Fecha</th><th>Chico</th><th>Tipo</th><th>Actividad</th><th>Área</th><th>Objetivos (logro)</th><th>Min</th><th>Fotos</th><th>Lo que contó</th></tr>'
      + filas.slice(0, 300).map((x) => "<tr><td>" + esc(x.fecha) + "</td><td>" + esc(x.nino) + "</td><td>" + esc(x.tipoNombre) + "</td><td>" + esc(x.titulo) + (x.proyecto ? ' <span class="mut">· ' + esc(x.proyecto) + "</span>" : "") + (x.fichaId ? ' <span class="mut">· ficha ' + esc(x.fichaId) + " v" + esc(x.fichaVersion || "") + "</span>" : "") + "</td><td>" + esc(x.areaNombre) + "</td><td>" + x.objetivos.map((o) => esc(o.codigo) + " " + lg(o.logro)).join(", ") + "</td><td>" + x.minutos + "</td><td>" + x.fotos + "</td><td>" + esc((x.observacion || x.texto || x.musica).slice(0, 140)) + (x.musica && (x.observacion || x.texto) ? '<br><span class="mut">🎵 ' + esc(x.musica.slice(0, 140)) + "</span>" : "") + (x.comentarioAdulto ? '<br><span class="mut">👩‍🏫 ' + esc(x.comentarioAdulto.slice(0, 120)) + "</span>" : "") + "</td></tr>").join("") + "</table>" + (filas.length > 300 ? '<p class="mut">Se muestran 300; afiná el filtro.</p>' : "") + "</div>"
      + '<details class="card"><summary><b>＋ Registrar una experiencia</b> (proyecto, exploración o vida cotidiana)</summary><div class="row"><select id="exK" class="f">' + ninos().map((n) => '<option value="' + esc(n.id) + '">' + esc(n.alias) + "</option>").join("") + '</select><input type="date" id="exF" value="' + E.hoyISO() + '"><select id="exT">' + ["exploracion", "vida", "proyecto"].map((k) => '<option value="' + k + '">' + esc(E.TIPOS_TRABAJO[k]) + "</option>").join("") + '</select><select id="exA"><option value="">Área…</option>' + areas.map(([k, t]) => '<option value="' + k + '">' + esc(t) + "</option>").join("") + '</select><select id="exP"><option value="">Proyecto (opcional)…</option>' + (S.d.proyectos || []).map((p) => '<option value="' + esc(p.id) + '">' + esc(p.titulo) + "</option>").join("") + "</select></div>"
      + '<input class="f" id="exTi" placeholder="Qué hicieron (título)"><textarea id="exTx" placeholder="Qué pasó: lo que hicieron, lo que se preguntaron, lo que descubrieron"></textarea><textarea id="exOb" placeholder="Tu observación pedagógica (cómo lo vivieron, qué mirar la próxima vez)"></textarea><label>📷 Fotos del trabajo (hasta ' + E.FOTOS_POR_TRABAJO + '; se reducen en este aparato antes de guardarse)<input type="file" id="exFotos" accept="image/*" multiple></label><div id="exFotosLista" class="row">' + listaExFotos() + '</div><div class="row"><input type="number" id="exM" min="0" max="600" placeholder="Minutos" style="width:7rem"><button class="pri" data-a="nuevaExperiencia">Guardar la experiencia</button></div><p class="mut">Después la evaluás en Revisión con los objetivos que trabajó, como cualquier otra actividad.</p></details>';
  },
  evolucion() {
    const niv = E.nivelesPorObjetivo(S.d.evaluaciones || []);
    return ninos().map((n) => { const os = (S.d.objetivos || []).filter((o) => o.edad === n.edad && o.activo !== false).sort((a, b) => a.codigo.localeCompare(b.codigo, "es", { numeric: true })), nv = niv[n.id] || {}, av = E.avisosEvolucion(nv, os.map((o) => o.codigo));
      return '<div class="card"><h3>' + esc(n.alias) + " · " + n.edad + " años</h3><table>" + os.map((o) => { const x = nv[o.codigo]; return "<tr><td><b>" + esc(o.codigo) + "</b></td><td>" + esc(o.texto) + '</td><td><span class="nivel n' + (x ? x.nivel : 0) + '">' + (x ? x.nivel : "·") + "</span>" + (x && x.pendiente3 ? ' <span class="mut">(falta 2ª muestra para nivel 3)</span>' : "") + '</td><td class="mut">' + (x ? x.muestras.length + " muestras · " + esc(x.ultima) : "sin evidencia") + "</td></tr>"; }).join("") + "</table>"
        + (av.filter((a) => a.tipo !== "sin-evidencia").length ? "<h4>Avisos</h4>" + av.filter((a) => a.tipo !== "sin-evidencia").map((a) => "<p>• <b>" + esc(a.codigo) + "</b>: " + esc(a.texto) + "</p>").join("") : "") + "</div>"; }).join("") || '<div class="card">Cargá primero los chicos.</div>';
  },
  programa() {
    const p = programaGeneral(), os = (S.d.objetivos || []).sort((a, b) => a.codigo.localeCompare(b.codigo, "es", { numeric: true }));
    return '<div class="card"><h2>Programa general</h2><p class="mut">El programa vive sólo en la base (no en el sitio público). Lo ven y lo editan los adultos; los chicos no.</p>'
      + (S.editDoc ? '<label>Documento (markdown: # títulos, - listas, | tablas |, **negrita**)<textarea id="doc" style="min-height:28rem;font-family:ui-monospace,monospace">' + esc(p.documento || "") + '</textarea></label><div class="row"><button class="pri" data-a="guardarDocumento">Guardar el programa</button><button data-a="editarDoc" data-v="">Cancelar</button></div>'
        : (p.documento ? '<div class="row"><button data-a="editarDoc" data-v="1">✏️ Editar el programa</button><span class="mut">v' + esc(p.version || 1) + (p.por ? " · " + esc(p.por) : "") + '</span></div><details open><summary>Leer el programa</summary><div class="programa">' + E.mdAHtml(p.documento) + "</div></details>"
          : '<p class="aviso">Todavía no hay programa cargado en la base. Lo carga Claude desde la copia privada (repo bodega) o lo escribís acá.</p><button data-a="editarDoc" data-v="1">✏️ Escribir el programa</button>'))
      + '<label>Orientación (cómo se lo presenta; va a la carpeta)<textarea name="orientacion" id="orient">' + esc(p.orientacion) + '</textarea></label><button data-a="guardarPrograma" class="pri">Guardar la orientación</button></div>'
      + '<div class="card"><h2>Objetivos (' + os.length + ")</h2>" + (os.length ? "" : '<p class="aviso">Todavía no hay objetivos en la base: los carga Claude desde la copia privada, o se agregan abajo.</p>') + "<table>" + os.map((o) => '<tr data-o="' + esc(o.codigo) + '"><td><b>' + esc(o.codigo) + '</b></td><td><input data-f="texto" value="' + esc(o.texto) + '"></td><td><input data-f="uy" placeholder="UY" value="' + esc(o.equivalencias.uy) + '"></td><td><input data-f="br" placeholder="BR" value="' + esc(o.equivalencias.br) + '"></td><td><input data-f="ar" placeholder="AR" value="' + esc(o.equivalencias.ar) + '"></td><td><button data-a="guardarObjetivo" data-id="' + esc(o.codigo) + '">💾</button></td></tr>').join("") + '</table>'
      + '<div class="row"><input id="noC" placeholder="Código (ej. MAT7-6)" style="width:9rem"><input class="f" id="noT" placeholder="Texto del objetivo"><button data-a="nuevoObjetivo">Agregar objetivo</button></div><p class="mut">Las equivalencias con UY, BR y AR están por completar y verificar contra las fuentes oficiales: ninguna viene verificada.</p></div>'
      + '<div class="card"><h2>Proyectos pedagógicos</h2>' + (S.d.proyectos || []).map((x) => '<div class="row" data-p="' + esc(x.id) + '"><input class="f" data-f="titulo" value="' + esc(x.titulo) + '"><select data-f="estado">' + E.ESTADOS_PROYECTO.map((e) => '<option' + (e === x.estado ? " selected" : "") + ">" + e + "</option>").join("") + '</select><input class="f" data-f="nota" placeholder="nota" value="' + esc(x.nota) + '"><button data-a="guardarProyecto" data-id="' + esc(x.id) + '">💾</button></div>').join("") + '<div class="row"><input class="f" id="npT" placeholder="Nuevo proyecto"><button data-a="nuevoProyecto">Agregar</button></div></div>'
      + '<div class="card"><h2>Decisiones</h2>' + (S.d.decisiones || []).map((d) => '<div data-dc="' + esc(d.id) + '"><b>' + esc(d.pregunta) + "</b><div class='row'>" + d.opciones.map((o) => '<button data-a="elegir" data-id="' + esc(d.id) + '" data-v="' + esc(o) + '"' + (o === d.elegida ? ' class="on"' : "") + ">" + esc(o) + "</button>").join("") + '<button class="link mal" data-a="borrarDec" data-id="' + esc(d.id) + '">quitar</button></div></div>').join("") + '<div class="row"><input class="f" id="ndQ" placeholder="Pregunta"><input class="f" id="ndO" placeholder="Opciones separadas por |"><button data-a="nuevaDecision">Agregar</button></div></div>';
  },
  roli() {
    const ms = (S.d.misiones || []).slice().sort((a, b) => (a.orden || 0) - (b.orden || 0) || String(a.titulo).localeCompare(b.titulo));
    return '<div class="card"><h2>Roli: misiones</h2><p class="mut">Las misiones de «Roli va a la escuela» viven sólo en la base y se editan acá; la página <a href="roli_escuela.html">Roli va a la escuela</a> las muestra con login (también a los chicos: no llevan objetivos ni claves). Las actividades que hacen los chicos con Roli quedan como trabajos de tipo «Roli». Lo de Roli que no es de la escuela sigue en su lugar: <a href="roli.html">registro de Roli</a> · <a href="jugar.html">A jugar con Roli</a> · <a href="roli_misiones.html">misiones de los niveles</a>.</p>'
      + ms.map((m) => '<details class="card" data-m="' + esc(m.id) + '"><summary><b>' + esc(m.orden || "") + " · " + esc(m.titulo) + '</b> <span class="mut">' + esc(E.AREAS[m.area] || "") + (m.activa === false ? " · oculta" : "") + '</span></summary>'
        + '<label>Título<input data-f="titulo" value="' + esc(m.titulo) + '"></label><div class="row"><label class="f">Área<select data-f="area">' + opts(E.AREAS, m.area) + '</select></label><label class="f">Referencia<input data-f="referencia" value="' + esc(m.referencia || "") + '"></label><label>Orden<input data-f="orden" type="number" value="' + (m.orden || 0) + '" style="width:5rem"></label><label>Visible<select data-f="activa"><option value="1"' + (m.activa !== false ? " selected" : "") + '>sí</option><option value="0"' + (m.activa === false ? " selected" : "") + '>no</option></select></label></div>'
        + '<label>Materiales<input data-f="materiales" value="' + esc(m.materiales || "") + '"></label><label>Secuencia: un paso por renglón, sin tildes ni «programa»/«fin»; para repetir todo, «ejecutar 3» al final<textarea data-f="comandos">' + esc(lineas(m.comandos)) + '</textarea></label><label>7 años (una pregunta por renglón)<textarea data-f="q7">' + esc(lineas(m.q7)) + '</textarea></label><label>10 años<textarea data-f="q10">' + esc(lineas(m.q10)) + '</textarea></label><label>Nota<input data-f="nota" value="' + esc(m.nota || "") + '"></label><button class="pri" data-a="guardarMision" data-id="' + esc(m.id) + '">Guardar</button></details>').join("")
      + '<div class="row"><input class="f" id="nmT" placeholder="Nueva misión"><button data-a="nuevaMision">Agregar</button></div></div>';
  },
  chicos() {
    return '<div class="card"><h2>Chicos</h2>' + (S.d.ninos || []).map((n) => '<div class="row" data-n="' + esc(n.id) + '"><input class="f" data-f="alias" value="' + esc(n.alias) + '"><select data-f="edad"><option' + (n.edad === 7 ? " selected" : "") + '>7</option><option' + (n.edad === 10 ? " selected" : "") + ">10</option></select><input class='f' data-f='intereses' placeholder='intereses, separados por coma' value='" + esc((n.intereses || []).join(", ")) + "'><button data-a=\"guardarNino\" data-id=\"" + esc(n.id) + '">💾</button></div>').join("")
      + '<div class="row"><input class="f" id="nnA" placeholder="Cómo se lo llama"><select id="nnE"><option>7</option><option>10</option></select><button data-a="nuevoNino">Agregar chico</button></div><p class="mut">El código interno (kidId) lo genera la base; usalo abajo para darle acceso.</p></div>'
      + '<div class="card"><h2>Accesos (toda la plataforma)</h2><p class="mut">Un solo lugar para los permisos de la escuela y de Roli. La persona entra a esta página (o a Timón → Conexiones), toca «Crear mi cuenta» y su pedido aparece acá; un administrador elige el rol y le da acceso. Dáselo sólo a quien sepas que lo pidió. <b>admin</b>: todo, también dar accesos y borrar · <b>adulto</b>: la escuela y Roli · <b>colaborador</b>: sólo Roli · <b>nino</b>: sólo su ficha del día · <b>casa</b>: la sesión del aparato de los chicos (la APK de Casa de Puntos): la ficha del día de cada uno, que se elige en pantalla.</p><table>' + (S.d.usuarios || []).map((p) => "<tr><td>" + esc(p.nombre) + "</td><td>" + esc(p.rol) + "</td><td>" + (p.kidId ? esc(nino(p.kidId).alias) : "") + "</td><td>" + (p.activo ? "activo" : "inactivo") + '</td><td class="mut">' + esc(p.id.slice(0, 6)) + "…</td><td>" + (rolDe() === "admin" && p.id !== ctx.user.uid ? '<button class="link" data-a="activar" data-id="' + esc(p.id) + '" data-v="' + (p.activo ? "0" : "1") + '">' + (p.activo ? "quitar acceso" : "devolver acceso") + "</button>" : "") + "</td></tr>").join("") + "</table>"
      + ((S.d.solicitudes || []).length ? "<h3>🔑 Piden entrar</h3>" + S.d.solicitudes.map((p) => '<div class="row" data-sol="' + esc(p.id) + '"><span class="f"><b>' + esc(p.nombre) + '</b> <span class="mut">' + esc(p.mail) + '</span></span><select data-f="rol"><option value="adulto">adulto</option><option value="admin">admin (todo)</option><option value="colaborador">colaborador (sólo Roli)</option><option value="casa">casa (aparato de los chicos)</option></select><button class="pri" data-a="aprobarSol" data-id="' + esc(p.id) + '">Dar acceso</button><button data-a="rechazarSol" data-id="' + esc(p.id) + '">No</button></div>').join("") : "")
      + (rolDe() === "admin" ? '<details><summary class="mut">Dar acceso con el código de la cuenta, o a un chico</summary><div class="row"><input class="f" id="pU" placeholder="UID de la cuenta"><input class="f" id="pN" placeholder="Nombre"><select id="pR"><option value="adulto">adulto</option><option value="admin">admin (todo, como papá o mamá)</option><option value="colaborador">colaborador (sólo Roli)</option><option value="nino">nino</option><option value="casa">casa (aparato de los chicos)</option></select><select id="pK"><option value="">— chico —</option>' + (S.d.ninos || []).map((n) => '<option value="' + esc(n.id) + '">' + esc(n.alias) + "</option>").join("") + '</select><button data-a="darAcceso" class="pri">Dar acceso</button></div></details>' : '<p class="mut">Sólo el administrador da accesos.</p>') + "</div>";
  },
  informe() {
    const hoy = E.hoyISO(), f = S.inf, desde = f.desde || E.sumarDias(hoy, -90), hasta = f.hasta || hoy;
    let cuerpo;
    try { cuerpo = E.informeHTML(E.informeEscuela({ ninos: S.d.ninos || [], trabajos: S.d.trabajos || [], evaluaciones: S.d.evaluaciones || [], objetivos: S.d.objetivos || [], fichas: S.d.fichas || [], proyectos: S.d.proyectos || [], asignadas: S.d.asignadas || [], sellos: S.d.sellos || [], desde, hasta, kidId: f.kidId, hoy })); }
    catch (e) { cuerpo = '<p class="err">' + esc(e.message) + "</p>"; }
    return '<div class="card noprint"><h2>Informe automático</h2><p class="mut">Se arma solo con lo que quedó registrado: lo que hizo cada chico, cuánto tiempo, qué se programó y se cumplió, los logros que observaron los adultos y cómo evolucionaron los objetivos del programa. Sirve para el orientador pedagógico o para mostrar el trabajo en una inspección. Para el resumen narrado de un chico, con observaciones y próximos pasos, está «Carpeta orientador».</p>'
      + '<div class="row"><select class="f" id="iK"><option value="">Todos los chicos</option>' + ninos().map((n) => '<option value="' + esc(n.id) + '"' + (n.id === f.kidId ? " selected" : "") + ">" + esc(n.alias) + "</option>").join("") + '</select><label>Desde <input type="date" id="iD" value="' + esc(desde) + '"></label><label>Hasta <input type="date" id="iH" value="' + esc(hasta) + '"></label><button class="pri" data-a="aplicarInf">Actualizar</button><button data-a="imprimir">Imprimir / guardar PDF</button></div></div>' + cuerpo;
  },
  carpeta() {
    const hoy = E.hoyISO();
    return '<div class="card noprint"><h2>Carpeta para el orientador</h2><div class="row"><select id="cK" class="f">' + ninos().map((n) => '<option value="' + esc(n.id) + '">' + esc(n.alias) + "</option>").join("") + '</select><input type="date" id="cD" value="' + E.sumarDias(hoy, -90) + '"><input type="date" id="cH" value="' + hoy + '"></div><label>Observaciones<textarea id="cO"></textarea></label><label>Próximos pasos<textarea id="cP"></textarea></label><div class="row"><button class="pri" data-a="armar">Armar</button><button data-a="imprimir">Imprimir / guardar PDF</button></div><p class="mut">Sin nombre completo ni datos de contacto: sólo cómo se llama al chico.</p></div><div id="carpeta"></div>';
  },
  cambios() { return '<div class="card"><h2>Historial de cambios</h2><table>' + (S.d.cambios || []).sort((a, b) => b.creado - a.creado).slice(0, 80).map((c) => "<tr><td class='mut'>" + esc(E.hoyISO(new Date(c.creado))) + "</td><td>" + esc(c.tipo) + "</td><td>" + esc(c.detalle) + "</td><td class='mut'>" + esc(c.por) + "</td></tr>").join("") + "</table></div>"; },
};

function pintar() {
  $("#tabs").innerHTML = TABS.map(([k, t]) => '<button data-a="tab" data-v="' + k + '"' + (k === S.tab ? ' class="on"' : "") + ">" + t + "</button>").join("");
  $("#app").innerHTML = (S.msg ? '<p class="aviso">' + esc(S.msg) + "</p>" : "") + V[S.tab](); S.msg = "";
}

/* ───────── acciones ───────── */
const valor = (r, n) => { const e = r.querySelector('[name="' + n + '"]'); return e ? e.value : ""; };
const rl = (t) => String(t || "").split("\n").map((x) => x.trim()).filter(Boolean);
function leerEditor() {
  const r = $("[data-ed]");
  return { titulo: valor(r, "titulo"), area: valor(r, "area"), linea: valor(r, "linea"), estado: valor(r, "estado"), orden: Number(valor(r, "orden")) || 0, objetivos: [...r.querySelectorAll('[name="obj"]:checked')].map((x) => x.value), q7: rl(valor(r, "q7")), q10: rl(valor(r, "q10")), img: valor(r, "img"), roli: { mision: valor(r, "mision"), comandos: rl(valor(r, "comandos")), nota: valor(r, "nota") }, clave: valor(r, "clave"), fuentes: rl(valor(r, "fuentes")), aviso: valor(r, "aviso") };
}
const contenido = (f) => JSON.stringify([f.titulo, f.objetivos, f.q7, f.q10, E.sanearSvg(f.img), f.roli, f.clave]);
async function guardarFicha(forzar) {
  const id = S.edit, previo = id === "nueva" ? null : ficha(id), av = $("#avEd");
  const v = E.validarFicha({ ...leerEditor(), version: previo ? previo.version : 1 }, { codigos: (S.d.objetivos || []).map((o) => o.codigo), nombres: (S.d.ninos || []).map((n) => n.alias) });
  if (!v.ok) return aviso(av, v.errores.join(" "), "mal");
  const f = v.ficha; if (forzar) f.estado = forzar;
  if (f.estado === "aprobada") { const fa = E.faltaParaAprobar(f); if (fa.length) return aviso(av, "Para aprobar falta: " + fa.join(", ") + ".", "mal"); }
  if (previo && contenido(previo) !== contenido(f)) f.version = previo.version + 1;
  const ahora = Date.now(), nuevoId = await guardar("fichas", id === "nueva" ? null : id, E.docFicha(f, quien(), ahora, previo), previo ? "ficha" : "ficha-nueva", f.titulo + " (" + f.estado + ", v" + f.version + ")", previo);
  if (!previo || previo.version !== f.version) await F.addDoc(F.collection(F.db, "fichasVersiones"), E.docFichaVersion(nuevoId, f, quien(), ahora));
  S.edit = null; await refrescar("Ficha guardada.");
}
const ACC = {
  ir: (el) => { const d = $("#" + el.dataset.v); d.style.scrollMarginTop = "150px"; d.scrollIntoView(); },
  tab: (el) => { S.tab = el.dataset.v; S.edit = null; pintar(); },
  sem: (el) => { S.semana = E.sumarDias(S.semana, Number(el.dataset.v)); pintar(); },
  editar: (el) => { S.edit = el.dataset.id || null; pintar(); },
  guardarFicha: () => guardarFicha(),
  aprobar: () => guardarFicha("aprobada"),
  archivar: () => guardarFicha("archivada"),
  async quitar(el) { await F.deleteDoc(F.doc(F.db, "asignadas", el.dataset.id)); await refrescar("Quitada del cronograma."); },
  async validar() {
    const r = E.leerImportacion($("#imp").value, { codigos: (S.d.objetivos || []).map((o) => o.codigo), nombres: (S.d.ninos || []).map((n) => n.alias), imagenes: S.imgs.map((i) => i.id) }), el = $("#impRes");
    if (r.errores.length) return (el.innerHTML = '<p class="aviso mal">' + esc(r.errores.join(" ")) + "</p>");
    const usadas = new Set(r.fichas.flatMap((f) => (f.guia ? f.guia.etapas : []).flatMap((e) => e.imagenes.map((i) => i.id)))), sobran = S.imgs.filter((i) => !usadas.has(i.id)).map((i) => i.id);
    S.imp = r; el.innerHTML = (usadas.size ? '<p class="mut">🖼️ ' + usadas.size + " imagen(es) referenciadas en las guías." + (sobran.length ? " Sobran (no las nombra el JSON, no se guardan): " + esc(sobran.join(", ")) + "." : "") + "</p>" : (S.imgs.length ? '<p class="aviso">Elegiste imágenes pero el JSON no nombra ninguna: no se van a guardar.</p>' : "")) + r.fichas.map((f) => '<div class="card"><b>' + esc(f.ficha ? f.ficha.titulo : "Ficha " + f.n) + "</b> " + (f.ok ? "✅" : "❌") + (f.guia ? " · con guía (" + f.guia.etapas.length + " etapas)" : "") + (f.fundamentos ? " · con fundamentos" : "") + (f.errores.length ? "<ul>" + f.errores.map((x) => "<li class='mal'>" + esc(x) + "</li>").join("") + "</ul>" : "") + (f.avisos.length ? '<p class="mut">' + esc(f.avisos.join(" ")) + "</p>" : "") + "</div>").join("") + (r.ok ? '<button class="pri" data-a="importar">Guardar ' + r.fichas.length + " ficha(s) en revisión</button>" : '<p class="aviso mal">Corregí lo marcado y volvé a revisar.</p>');
  },
  quitarImg(el) { S.imgs = S.imgs.filter((i) => i.id !== el.dataset.id); $("#impImgsLista").innerHTML = listaImgs(); },
  async paquete(el) {
    el.disabled = true;
    try {
      const hoy = E.hoyISO(), archivos = PQ.armarPaquete({ programa: programaGeneral(), objetivos: S.d.objetivos || [], fichas: S.d.fichas || [], nombres: (S.d.ninos || []).map((n) => n.alias), fecha: hoy });
      const url = URL.createObjectURL(new Blob([PQ.zip(archivos)], { type: "application/zip" })), a = document.createElement("a");
      a.href = url; a.download = "paquete-para-el-chat-" + hoy + ".zip"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      S.msg = "Paquete descargado (" + archivos.length + " archivos). Subilo al chat y, cuando termine, pegá el resultado acá abajo.";
    } catch (e) { S.msg = "No se pudo armar el paquete: " + explicar(e); }
    el.disabled = false; pintar();
  },
  async importar(el) {
    el.disabled = true; let n = 0; const ids = (() => { try { const o = JSON.parse($("#imp").value.replace(/^﻿/, "").trim().replace(/^```(?:json)?\s*|\s*```$/g, "")); return (Array.isArray(o) ? o : o.fichas || [o]).map((x) => x && x.id); } catch (e) { return []; } })();
    for (const [i, x] of S.imp.fichas.entries()) { const id = ids[i] && /^[\w-]{3,60}$/.test(ids[i]) && !ficha(ids[i]) ? ids[i] : null, ahora = Date.now(), nid = await guardar("fichas", id, E.docFicha(x.ficha, quien(), ahora), "importar", x.ficha.titulo); await F.addDoc(F.collection(F.db, "fichasVersiones"), E.docFichaVersion(nid, x.ficha, quien(), ahora));
      if (x.guia) {
        await F.setDoc(F.doc(F.db, "guias", nid), E.docGuia(x.guia, quien(), ahora));
        const citadas = [...new Set(x.guia.etapas.flatMap((e) => e.imagenes.map((i) => i.id)))];
        for (const iid of citadas) { const im = S.imgs.find((k) => k.id === iid); if (im) await F.setDoc(F.doc(F.db, "guias", nid, "imagenes", iid), E.docImagenGuia({ nombre: im.nombre, datos: im.datos }, quien(), ahora)); }
      }
      if (x.fundamentos) await F.setDoc(F.doc(F.db, "fundamentos", nid), E.docFundamentos(x.fundamentos, quien(), ahora));
      n++; }
    S.imgs = []; S.tab = "fichas"; await refrescar(n + " ficha(s) importadas en revisión.");
  },
  async fotos(el) {
    const id = el.dataset.id, s = await F.getDocs(F.query(F.collection(F.db, "fotos"), F.where("trabajoId", "==", id)));
    S.fotos[id] = s.docs.map((d) => '<img alt="foto del trabajo" style="max-width:100%;margin:.4rem 0" src="' + esc(d.data().datos) + '">').join("") || "<p class='mut'>Sin fotos.</p>";
    const c = document.querySelector('[data-fotos="' + id + '"]'); if (c) c.innerHTML = S.fotos[id]; else pintar();   // sin redibujar: no se pierde lo que se tildó en la evaluación
  },
  async evaluar(el) {
    const r = el.closest("[data-t]"), t = (S.d.trabajos || []).find((x) => x.id === r.dataset.t), os = [];
    r.querySelectorAll("[data-obj]").forEach((s) => { if (s.value !== "") os.push({ codigo: s.dataset.obj, logro: Number(s.value) }); });
    const ex = r.querySelector("[data-extra]").value; if (ex) os.push({ codigo: ex, logro: 1 });
    try { await F.addDoc(F.collection(F.db, "evaluaciones"), E.docEvaluacion({ trabajoId: t.id, kidId: t.kidId, objetivos: os.map((o) => ({ ...o, texto: ((S.d.objetivos || []).find((x) => x.codigo === o.codigo) || {}).texto || "" })), comentario: valor(r, "com") }, quien())); await refrescar("Evaluación guardada."); } catch (e) { S.msg = e.message || explicar(e); pintar(); }
  },
  async programar(el) { if (!el.value) return; const f = ficha(el.value), n = nino(el.dataset.k), cfg = (S.d.config || [])[0]; try { await F.setDoc(F.doc(F.db, "asignadas", E.idAsignada(el.dataset.d, el.dataset.k)), E.proyectarAsignada(f, { kidId: el.dataset.k, edad: n.edad }, el.dataset.d, 2, quien())); await refrescar("Programada."); } catch (e) { S.msg = e.message || explicar(e); pintar(); } },
  async guardarPrograma() { const p = programaGeneral(); await guardar("programa", "general", E.docPrograma({ ...p, orientacion: $("#orient").value }, quien()), "programa", "Orientación", { orientacion: p.orientacion }); await refrescar("Guardado."); },
  editarDoc: (el) => { S.editDoc = !!el.dataset.v; pintar(); },
  async guardarDocumento() {
    const p = programaGeneral(), nuevo = $("#doc").value;
    if (nuevo === (p.documento || "")) { S.editDoc = false; return pintar(); }
    const v = (Number(p.version) || 1) + 1, ahora = Date.now();
    try { await guardar("programa", "general", E.docPrograma({ ...p, documento: nuevo, version: v }, quien(), ahora), "programa", "Documento del programa → v" + v);
      await F.addDoc(F.collection(F.db, "programaVersiones"), E.docProgramaVersion({ version: v, documento: nuevo }, quien(), ahora)); S.editDoc = false; await refrescar("Programa guardado."); } catch (e) { S.msg = e.message || explicar(e); pintar(); }
  },
  async nuevoObjetivo() { const c = $("#noC").value.trim().toUpperCase(); if ((S.d.objetivos || []).some((o) => o.codigo === c)) { S.msg = "Ese código ya existe."; return pintar(); } try { await guardar("objetivos", c, E.docObjetivo({ codigo: c, texto: $("#noT").value }, quien()), "objetivo", c + " (nuevo)"); await refrescar("Objetivo agregado."); } catch (e) { S.msg = e.message; pintar(); } },
  async guardarObjetivo(el) { const r = el.closest("[data-o]"), g = (n) => r.querySelector('[data-f="' + n + '"]').value; await guardar("objetivos", el.dataset.id, E.docObjetivo({ codigo: el.dataset.id, texto: g("texto"), equivalencias: { uy: g("uy"), br: g("br"), ar: g("ar") } }, quien()), "objetivo", el.dataset.id); await refrescar("Objetivo guardado."); },
  filtroReg(el) { if ($("#rgD")) { S.reg.desde = $("#rgD").value; S.reg.hasta = $("#rgH").value; S.reg.q = $("#rgQ").value; } S.reg[el.dataset.n] = el.value; pintar(); },
  aplicarReg() { S.reg.desde = $("#rgD").value; S.reg.hasta = $("#rgH").value; S.reg.q = $("#rgQ").value; pintar(); },
  csvReg() {
    const filas = E.filtrarRegistro(E.registroActividades({ trabajos: S.d.trabajos || [], fichas: S.d.fichas || [], evaluaciones: S.d.evaluaciones || [], ninos: S.d.ninos || [], proyectos: S.d.proyectos || [] }), S.reg);
    const c = (v) => '"' + String(v === null || v === undefined ? "" : v).replace(/"/g, '""') + '"', cab = ["fecha", "chico", "tipo", "actividad", "area", "ficha", "version", "proyecto", "objetivos", "evaluada", "logro_medio", "minutos", "autoeval", "fotos", "respuesta", "observacion_del_chico", "comentario_adulto"];
    const csv = [cab.join(",")].concat(filas.map((x) => [x.fecha, x.nino, x.tipoNombre, x.titulo, x.areaNombre, x.fichaId, x.fichaVersion, x.proyecto, x.objetivos.map((o) => o.codigo + (o.logro === null ? "" : ":" + o.logro)).join(" "), x.evaluada ? "si" : "no", x.logroMedio, x.minutos, x.autoeval, x.fotos, x.texto, x.observacion, x.comentarioAdulto].map(c).join(","))).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" })); a.download = "registro-actividades.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  async nuevaExperiencia() {
    const k = $("#exK").value, titulo = $("#exTi").value.trim(); if (!k || !titulo) { S.msg = "Elegí el chico y escribí qué hicieron."; return pintar(); }
    const ref = F.doc(F.collection(F.db, "trabajos")), ids = [], ahora = Date.now();
    for (const f of S.exFotos) { const r = await F.addDoc(F.collection(F.db, "fotos"), E.docFoto({ kidId: k, trabajoId: ref.id, datos: f.d }, quien(), ahora)); ids.push(r.id); }
    const d = E.docTrabajo({ asignada: { kidId: k, fecha: $("#exF").value || E.hoyISO() }, tipo: $("#exT").value, titulo, respuesta: { texto: $("#exTx").value }, observacion: $("#exOb").value, minutos: $("#exM").value, area: $("#exA").value, proyectoId: $("#exP").value, fotos: ids, miniatura: S.exFotos[0] && S.exFotos[0].m }, quien(), ahora);
    await F.setDoc(ref, d); await F.addDoc(F.collection(F.db, "cambios"), E.docCambio("trabajo", E.TIPOS_TRABAJO[d.tipo] + ": " + titulo, "", quien()));
    const n = S.exFotos.length; S.exFotos = []; await refrescar("Experiencia registrada" + (n ? " con " + n + " foto" + (n > 1 ? "s" : "") : "") + ": ya está en Revisión para evaluarla.");
  },
  quitarExFoto(el) { S.exFotos.splice(Number(el.dataset.i), 1); const l = $("#exFotosLista"); if (l) l.innerHTML = listaExFotos(); },
  async nuevoProyecto() { const t = $("#npT").value; try { await guardar("proyectos", null, E.docProyecto({ titulo: t }, quien()), "proyecto", t); await refrescar("Proyecto agregado."); } catch (e) { S.msg = e.message; pintar(); } },
  async guardarProyecto(el) { const r = el.closest("[data-p]"), g = (n) => r.querySelector('[data-f="' + n + '"]').value, x = (S.d.proyectos || []).find((p) => p.id === el.dataset.id); await guardar("proyectos", el.dataset.id, E.docProyecto({ ...x, titulo: g("titulo"), estado: g("estado"), nota: g("nota"), objetivos: (x.objetivos || []).join(" ") }, quien()), "proyecto", g("titulo"), x); await refrescar("Proyecto guardado."); },
  async nuevaDecision() { try { await guardar("decisiones", null, E.docDecision({ pregunta: $("#ndQ").value, opciones: $("#ndO").value.split("|") }, quien())); await refrescar("Decisión agregada."); } catch (e) { S.msg = e.message; pintar(); } },
  async elegir(el) { const d = (S.d.decisiones || []).find((x) => x.id === el.dataset.id); await guardar("decisiones", d.id, E.docDecision({ ...d, elegida: el.dataset.v }, quien()), "decision", d.pregunta + " → " + el.dataset.v); await refrescar(); },
  async borrarDec(el) { if (rolDe() !== "admin") { S.msg = "Sólo el administrador borra."; return pintar(); } await F.deleteDoc(F.doc(F.db, "decisiones", el.dataset.id)); await refrescar(); },
  async nuevaMision() { try { const orden = Math.max(0, ...(S.d.misiones || []).map((m) => m.orden || 0)) + 1; await guardar("misiones", null, E.docMision({ titulo: $("#nmT").value, orden }, quien()), "mision", $("#nmT").value); await refrescar("Misión agregada."); } catch (e) { S.msg = e.message; pintar(); } },
  async guardarMision(el) { const r = el.closest("[data-m]"), g = (n) => r.querySelector('[data-f="' + n + '"]').value, m = (S.d.misiones || []).find((x) => x.id === el.dataset.id); try { await guardar("misiones", m.id, E.docMision({ ...m, titulo: g("titulo"), area: g("area"), referencia: g("referencia"), orden: g("orden"), activa: g("activa") === "1", materiales: g("materiales"), comandos: g("comandos"), q7: g("q7"), q10: g("q10"), nota: g("nota") }, quien()), "mision", g("titulo"), m); await refrescar("Misión guardada."); } catch (e) { S.msg = e.message; pintar(); } },
  async nuevoNino() { try { await guardar("ninos", null, E.docNino({ alias: $("#nnA").value, edad: $("#nnE").value }, quien())); await refrescar("Chico agregado."); } catch (e) { S.msg = e.message; pintar(); } },
  async guardarNino(el) { const r = el.closest("[data-n]"), g = (n) => r.querySelector('[data-f="' + n + '"]').value; try { await guardar("ninos", el.dataset.id, E.docNino({ alias: g("alias"), edad: g("edad"), intereses: g("intereses").split(",") }, quien())); await refrescar("Guardado."); } catch (e) { S.msg = e.message; pintar(); } },
  async darAcceso() { const u = $("#pU").value.trim(), r = $("#pR").value, k = $("#pK").value; if (!u) return (S.msg = "Falta el UID."), pintar(); if (r === "nino" && !k) return (S.msg = "Elegí el chico."), pintar(); let d; try { d = E.docUsuario({ activo: true, rol: r, nombre: $("#pN").value.trim() || r, kidId: k }); } catch (e) { S.msg = e.message; return pintar(); } try { await F.setDoc(F.doc(F.db, "usuarios", u), d); await refrescar("Acceso dado."); } catch (e) { S.msg = explicar(e); pintar(); } },
  // primero la ficha y después se borra el pedido: si algo se corta, el pedido sigue a la vista
  async aprobarSol(el) { const p = (S.d.solicitudes || []).find((x) => x.id === el.dataset.id); if (!p) return; const rol = el.closest("[data-sol]").querySelector('[data-f="rol"]').value; el.disabled = true; try { await F.setDoc(F.doc(F.db, "usuarios", p.id), E.docUsuario({ activo: true, rol, nombre: p.nombre })); await F.deleteDoc(F.doc(F.db, "solicitudes", p.id)); await refrescar(p.nombre + " ya puede entrar."); } catch (e) { S.msg = explicar(e); pintar(); } },
  async rechazarSol(el) { if (!confirm("¿Quitar este pedido? No se le da acceso.")) return; try { await F.deleteDoc(F.doc(F.db, "solicitudes", el.dataset.id)); await refrescar("Pedido quitado."); } catch (e) { S.msg = explicar(e); pintar(); } },
  async activar(el) { const p = (S.d.usuarios || []).find((x) => x.id === el.dataset.id); if (!p) return; const d = E.docUsuario({ ...p, activo: el.dataset.v === "1" }); try { await F.setDoc(F.doc(F.db, "usuarios", p.id), d); await refrescar(d.activo ? "Acceso devuelto." : "Acceso quitado (la ficha queda, inactiva)."); } catch (e) { S.msg = explicar(e); pintar(); } },
  async armar() {
    const k = nino($("#cK").value), id = $("#cK").value, desde = $("#cD").value, hasta = $("#cH").value;
    $("#carpeta").innerHTML = E.armarCarpeta({ nino: { ...k, kidId: id }, desde, hasta, trabajos: S.d.trabajos || [], evaluaciones: S.d.evaluaciones || [], objetivos: S.d.objetivos || [], observaciones: $("#cO").value, proximos: $("#cP").value });
    try { await F.addDoc(F.collection(F.db, "carpetas"), E.docCarpeta({ kidId: id, incluye: ["resumen"], formato: "html", desde, hasta }, quien())); } catch (e) { /* el registro es secundario */ }
  },
  aplicarInf() { S.inf = { kidId: $("#iK").value, desde: $("#iD").value, hasta: $("#iH").value }; pintar(); },
  imprimir: () => window.print(),
};

export async function iniciar() {
  $("#quien").textContent = (ctx.persona && ctx.persona.nombre) || "";
  $("#salir").hidden = false; $("#salir").onclick = () => salir().then(() => location.reload());
  if (!["admin", "adulto"].includes(rolDe())) { $("#app").hidden = false; $("#app").innerHTML = '<div class="card">Esta pantalla es para los padres. <a href="fichas.html">Ir a la ficha del día</a></div>'; return; }
  const h = location.hash.slice(1); if (TABS.some(([k]) => k === h)) S.tab = h;   // roli.html manda a «#chicos» para dar permisos
  $("#tabs").hidden = false; $("#app").hidden = false; $("#app").innerHTML = '<p class="mut">Cargando…</p>';
  await cargar(); pintar();
  document.addEventListener("click", async (ev) => { const el = ev.target.closest("[data-a]"); if (!el || el.tagName === "SELECT" || !ACC[el.dataset.a]) return; try { await ACC[el.dataset.a](el); } catch (e) { S.msg = explicar(e); pintar(); } });
  document.addEventListener("change", async (ev) => {
    const t = ev.target;
    if (t.id === "exFotos") {      // fotos de una experiencia nueva: se reducen acá y se suben al guardarla
      const lista = $("#exFotosLista"); lista.innerHTML = '<span class="mut">Reduciendo…</span>'; let falla = "";
      for (const f of [...t.files]) {
        if (S.exFotos.length >= E.FOTOS_POR_TRABAJO) { falla = "Hasta " + E.FOTOS_POR_TRABAJO + " fotos por trabajo."; break; }
        try { S.exFotos.push({ d: await reducirFoto(f, E.FOTO), m: await reducirFoto(f, E.MINI) }); } catch (e) { falla = e.message; }
      }
      t.value = ""; lista.innerHTML = listaExFotos() + (falla ? ' <span class="mal">' + esc(falla) + "</span>" : ""); return;
    }
    if (t.dataset && t.dataset.fotoPara) {   // fotos de un trabajo que ya está: un registro nuevo por foto (el trabajo no se toca)
      const id = t.dataset.fotoPara, tr = (S.d.trabajos || []).find((x) => x.id === id), caja = t.closest("[data-t]").querySelector("[data-fotos]");
      if (!tr) return; caja.innerHTML = '<p class="mut">Reduciendo y guardando…</p>'; let n = 0, falla = "";
      try {
        const ya = (await F.getDocs(F.query(F.collection(F.db, "fotos"), F.where("trabajoId", "==", id)))).size, ahora = Date.now();
        for (const f of [...t.files]) {
          if (ya + n >= E.FOTOS_POR_TRABAJO) { falla = "Hasta " + E.FOTOS_POR_TRABAJO + " fotos por trabajo."; break; }
          await F.addDoc(F.collection(F.db, "fotos"), E.docFoto({ kidId: tr.kidId, trabajoId: id, datos: await reducirFoto(f, E.FOTO) }, quien(), ahora)); n++;
        }
        if (n) await F.addDoc(F.collection(F.db, "cambios"), E.docCambio("foto", n + " foto" + (n > 1 ? "s" : "") + " agregada" + (n > 1 ? "s" : "") + " a «" + tr.titulo + "»", "", quien()));
      } catch (e) { falla = explicar(e); }
      t.value = ""; await ACC.fotos({ dataset: { id } }); const c2 = document.querySelector('[data-fotos="' + id + '"]'); if (c2 && (falla || n)) c2.insertAdjacentHTML("afterbegin", '<p class="' + (falla ? "mal" : "ok") + '">' + esc(falla || n + " foto" + (n > 1 ? "s agregadas" : " agregada") + ".") + "</p>"); return;
    }
    if (ev.target.id !== "impImgs") return;
    const lista = $("#impImgsLista"); lista.innerHTML = '<span class="mut">Reduciendo…</span>';
    for (const f of [...ev.target.files]) {
      const id = PQ.idImagen(f.name); if (!id) continue;
      try { const datos = await reducirImg(f); S.imgs = S.imgs.filter((k) => k.id !== id).concat({ id, nombre: f.name.slice(0, 120), datos }); }
      catch (e) { S.msg = e.message; }
    }
    ev.target.value = ""; lista.innerHTML = listaImgs(); if (S.msg) { aviso($("#impRes"), S.msg, "mal"); S.msg = ""; }
  });
  document.addEventListener("change", async (ev) => { const el = ev.target.closest("select[data-a]"); if (el && ACC[el.dataset.a]) try { await ACC[el.dataset.a](el); } catch (e) { S.msg = explicar(e); pintar(); } });
}
