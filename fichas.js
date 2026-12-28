/* fichas.js — la ficha del día, vista del chico, con la cara de Casa de Puntos (chicos.css).
   fichas-7 (7-dic-2026, Mauro): el chico puede escribir una OBSERVACIÓN en cualquier punto de la ficha (`observacion`) y se guarda qué consignas tildó (`hechos`) y el área.
   Sello: fichas-3 (5-dic-2026, Mauro: «La interfaz para la presentación de las fichas de trabajo de cada día de los niños tienen
   que corresponder con la interfaz de casaPuntos que ellos ya utilizan desde la propia apk»). Se abre desde la tarjeta
   «📘 La ficha de hoy» de Casa de Puntos: `fichas.html?chico=<nombre>&desde=puntos` (el nombre, no el id: las dos bases no
   comparten ids; igual que la agenda de Timón). fichas-2: las fotos se suman de a una, hasta 6, reducidas en el aparato.
   Quién la ve:
     · casa (la sesión del aparato de los chicos): elige al chico arriba, como en Casa de Puntos, y entrega a su nombre;
     · nino: sólo la suya;
     · admin o adulto: la de cada chico; también la entregan, junto con él (queda a nombre del chico, con el adulto en `por`).
   El chico nunca ve el objetivo ni la clave (`asignadas` no los trae). Las consignas que se tocan quedan tildadas sólo en
   pantalla (nada en el aparato: ni localStorage ni sessionStorage).
   fichas-4 (Mauro, 5-dic: «los niños tienen el acceso a la apk con la pantalla bloqueada entonces la propia apk tiene que oficiar
   de interfaz para mostrarles la ficha»): dentro de la APK de Casa de Puntos (`CasaNativa.camaraAdentro`) la foto se saca ACÁ, con
   la cámara dentro de la página (getUserMedia), porque la cámara y la galería del teléfono son otras apps y con la pantalla
   bloqueada piden desbloquear. Fuera de la APK sigue el botón de siempre. */
import * as F from "./firebase-init.js";
import { ctx, esc, explicar, salir, rolDe, VERSION as VA } from "./acceso.js";
import * as E from "./educacion.js";
import * as Q from "./secuencia.js";

export const VERSION = "fichas-14";   // fichas-14 (27-dic-2026, Mauro: «toqué terminé 2 veces y no agregaron los puntos»): un adulto también entrega, y al entregar se va a Casa de Puntos, que suma los puntos sola   // fichas-13 (27-dic-2026): «▶ Paso a paso» abre la guía de a una pantalla   // fichas-9 (22-dic-2026): «Pasárselas a Roli»   // fichas-8 (8-dic-2026, Mauro: «no quedó el cierre de la ficha»): una ficha pendiente de un día anterior se muestra y se puede cerrar; #cerrar baja a «Cuando termines»   // fichas-5 (7-dic-2026): el enlace a la guía completa para el adulto
const $ = (s) => document.querySelector(s);
const S = { kidId: null, nino: null, ninos: [], asignadas: [], trabajos: [], fotos: [], hechos: new Set(), auto: "", inicio: Date.now(), msg: "", malMsg: false, cfg: null, previa: false, guias: new Set(), obs: "" };
const quien = () => ({ uid: ctx.user.uid, nombre: S.previa ? (ctx.persona && ctx.persona.nombre) || "" : S.nino ? S.nino.alias : (ctx.persona && ctx.persona.nombre) || "" });
const COLORES = ["#ff7a59", "#3b4cf0", "#1fa971", "#b05cff", "#e0a800", "#d6455d"];
const color = (n) => COLORES[Math.max(0, S.ninos.indexOf(n)) % COLORES.length];   // uno distinto por chico, en el orden de la lista
const plano = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
const params = new URLSearchParams(location.search);

async function datos() {
  const q = (c) => F.getDocs(F.query(F.collection(F.db, c), F.where("kidId", "==", S.kidId)));
  const [a, t] = await Promise.all([q("asignadas"), q("trabajos")]);
  S.asignadas = a.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => x.fecha.localeCompare(y.fecha));
  S.trabajos = t.docs.map((d) => ({ id: d.id, ...d.data() }));
  S.nino = S.ninos.find((n) => n.id === S.kidId) || { id: S.kidId, alias: "", edad: 0 };
  // ¿la ficha de hoy (o la próxima) tiene su guía completa? Sólo se pregunta por una (la que se muestra) y si falla, el enlace simplemente no aparece.
  const hoy0 = E.hoyISO(), mostrada = S.asignadas.find((x) => x.fecha === hoy0) || S.asignadas.filter((x) => x.fecha > hoy0)[0];
  if (mostrada && mostrada.fichaId && !S.guias.has(mostrada.fichaId)) { try { const g = await F.getDoc(F.doc(F.db, "guias", mostrada.fichaId)); if (g.exists()) S.guias.add(mostrada.fichaId); } catch (e) { /* sin guía o sin permiso: no se muestra */ } }
  if (!S.cfg) { try { const c = await F.getDoc(F.doc(F.db, "config", "general")); S.cfg = c.exists() ? c.data() : {}; } catch (e) { S.cfg = {}; } }
}
const hecho = (a) => S.trabajos.some((t) => t.asignadaId === a.id);

/** Reduce una foto a JPEG ANTES de subirla: prueba lados y calidades de mayor a menor hasta entrar en `p.max` caracteres
 *  (p = E.FOTO o E.MINI). Nunca sube el original. */
export function reducir(file, p) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      URL.revokeObjectURL(url);
      for (const lado of p.lados) {
        const k = Math.min(1, lado / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        for (const q of p.calidades) { const d = c.toDataURL("image/jpeg", q); if (d.length <= p.max) return ok(d); }
      }
      mal(new Error("La foto no entra en el tamaño permitido: probá sacarla más de cerca."));
    };
    im.onerror = () => { URL.revokeObjectURL(url); mal(new Error("No se pudo leer la foto.")); }; im.src = url;
  });
}

/** ¿Estamos en la APK nueva, que deja usar la cámara adentro de la página? */
const camaraAdentro = () => !!(window.CasaNativa && window.CasaNativa.camaraAdentro && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

/** Un aviso al lado de las fotos, sin redibujar (redibujar borraría lo escrito). */
function avisoFoto(t) {
  let d = $("#fotoMsj");
  if (!d) { d = document.createElement("div"); d.id = "fotoMsj"; d.className = "msj-chico mal"; $("#fotos").before(d); }
  d.textContent = t;
}

/** La cámara dentro de la página: cada «Sacar» suma una foto (reducida acá, como las otras); «Listo» la cierra. */
async function camara() {
  let flujo;
  try { flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1600 } }, audio: false }); }
  catch (e) { return avisoFoto("No se pudo abrir la cámara: un adulto tiene que darle a Casa de Puntos el permiso de la cámara."); }
  const caja = document.createElement("div"); caja.className = "camara"; caja.setAttribute("role", "dialog"); caja.setAttribute("aria-label", "Cámara");
  caja.innerHTML = '<video playsinline autoplay muted></video><div class="cam-pie"><span id="camCuenta"></span><button type="button" class="redeem" id="camSacar">📸 Sacar</button><button type="button" class="volver" id="camListo">Listo</button></div>';
  document.body.appendChild(caja);
  const v = caja.querySelector("video"); v.srcObject = flujo;
  const cuenta = () => { caja.querySelector("#camCuenta").textContent = S.fotos.length + " de " + E.FOTOS_POR_TRABAJO; };
  const cerrar = () => { flujo.getTracks().forEach((t) => t.stop()); caja.remove(); pintarFotos(); };
  cuenta();
  caja.querySelector("#camListo").onclick = cerrar;
  caja.querySelector("#camSacar").onclick = async (ev) => {
    if (!v.videoWidth) return;
    const b = ev.currentTarget; b.disabled = true;
    const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0);
    try {
      const blob = await new Promise((ok, mal) => c.toBlob((x) => (x ? ok(x) : mal(new Error("No se pudo sacar la foto."))), "image/jpeg", 0.92));
      S.fotos.push({ d: await reducir(blob, E.FOTO), m: await reducir(blob, E.MINI) });
    } catch (e) { avisoFoto(e.message); }
    b.disabled = false; cuenta();
    if (S.fotos.length >= E.FOTOS_POR_TRABAJO) cerrar();
  };
}

function pintarFotos() {
  const lleno = S.fotos.length >= E.FOTOS_POR_TRABAJO;
  $("#fotos").innerHTML = S.fotos.map((f, i) => '<figure><img alt="foto ' + (i + 1) + '" src="' + f.d + '"><button type="button" data-quitar="' + i + '" aria-label="Quitar la foto ' + (i + 1) + '">✕</button></figure>').join("");
  $("#fotoTxt").textContent = lleno ? "Ya tenés " + E.FOTOS_POR_TRABAJO + " fotos" : S.fotos.length ? "📷 Sumar otra foto (" + S.fotos.length + " de " + E.FOTOS_POR_TRABAJO + ")" : ($("#foto") ? "📷 Sacar o elegir una foto de tu trabajo" : "📷 Sacar una foto de tu trabajo");
  const i = $("#foto"); if (i) i.disabled = lleno; else $("#fotoBtn").disabled = lleno;
  $("#fotoBtn").classList.toggle("lleno", lleno);
}

const fechaLinda = (iso) => { const d = new Date(iso + "T12:00:00"); return d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }); };

function selector() {
  if (S.ninos.length < 2 || rolDe() === "nino") return "";
  return '<div class="kids">' + S.ninos.map((n) => '<button class="kid" data-k="' + esc(n.id) + '" aria-pressed="' + (n.id === S.kidId) + '"><span class="avatar" style="background:' + color(n) + '">' + esc(n.alias.charAt(0).toUpperCase()) + "</span>" + esc(n.alias) + "</button>").join("") + "</div>";
}

// fichas-9 (22-dic-2026): las órdenes de la ficha pasan escritas al mando de Roli (mando.html); allá no se ejecutan solas. Una APK de antes no sabe abrirlo: no se ofrece.
// fichas-10 (23-dic-2026): si la ficha usa a Roli, arriba de todo va el enlace a los pasos para prepararlo y probarlo (mando.html#preparar). Una APK de antes dice que hay que actualizarla.
// fichas-12 (25-dic-2026): la secuencia se ve con los mismos dibujos que en el mando (secuencia.js) y se abre allá ya armada, para probarla y cambiarla.
const prepararRoli = (c) => (!c.length ? "" : '<section class="roli"><h3>🔧 ¿Roli todavía no se movió hoy?</h3>' + (window.CasaNativa && !window.CasaNativa.mandoRoli
  ? '<p class="mut">Para manejar a Roli desde acá hay que actualizar la app de Casa de Puntos. Pedíselo a un adulto.</p>'
  : '<p class="mut">Probalo primero: conectarlo, las ruedas, los giros y el freno.</p><a class="volver" href="mando.html#preparar">🔧 Preparar a Roli</a>') + "</section>");
const mandoRoli = (t, c) => (c.length && !(window.CasaNativa && !window.CasaNativa.mandoRoli) ? '<a class="volver" href="' + esc(Q.enlace(t, c)) + '">🧩 Armarla y probarla con Roli</a>' : "");

// fichas-11 (23-dic-2026): una ficha que se hace con una página propia la enlaza arriba (hoy, el cubo mágico). Una APK de antes no la deja abrir: lo dice.
const PAGINAS = { "cubo-magico": ["🧩", "El cubo, giro por giro", "Elegí tu paso y copiá cada giro con tu cubo.", "cubo.html", "abreCubo"] };
const paginaDe = (id) => { const p = PAGINAS[id]; return !p ? "" : '<section class="roli"><h3>' + p[0] + " " + p[1] + "</h3>" + (window.CasaNativa && !window.CasaNativa[p[4]]
  ? '<p class="mut">Para abrirlo desde acá hay que actualizar la app de Casa de Puntos. Pedíselo a un adulto.</p>' : '<p class="mut">' + p[2] + '</p><a class="volver" href="' + p[3] + '">' + p[0] + " Abrir</a>") + "</section>"; };

function pintar() {
  const hoy = E.hoyISO(), desde7 = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  // la de hoy; si no, la más reciente SIN ENTREGAR de los últimos 7 días (no se pierde); si no, la próxima
  const a = S.asignadas.find((x) => x.fecha === hoy) || S.asignadas.filter((x) => x.fecha < hoy && x.fecha >= desde7 && !hecho(x)).sort((x, y) => y.fecha.localeCompare(x.fecha))[0] || S.asignadas.filter((x) => x.fecha > hoy)[0], app = $("#app");
  app.hidden = false;
  const cab = selector() + (S.previa ? '<div class="previa">👀 Entraste con la cuenta de un adulto. Lo que entregues acá queda como trabajo de ' + esc(S.nino.alias || "el chico") + ".</div>" : "")
    + (S.msg ? '<div class="msj-chico' + (S.malMsg ? " mal" : "") + '">' + esc(S.msg) + "</div>" : "");
  const volver = '<a class="volver" href="https://maurogasta-crypto.github.io/casapuntos/">← Volver a Casa de Puntos</a>';
  if (!a) { app.innerHTML = cab + '<section class="board listo"><div class="em">🌞</div><h2>¡Hola' + (S.nino.alias ? ", " + esc(S.nino.alias) : "") + '!</h2><p class="mut">Hoy no tenés ficha. ¡Buen día!</p></section>'; return; }
  const pendiente = a.fecha < hoy, esHoy = a.fecha === hoy || pendiente, ya = hecho(a), svg = E.sanearSvg(a.img), puntos = Number(a.puntos) || 0;
  const items = a.items.map((x, i) => '<button class="item' + (S.hechos.has(i) ? " done" : "") + '" data-i="' + i + '" aria-pressed="' + S.hechos.has(i) + '"><span class="num">' + (i + 1) + "</span><span>" + esc(x) + "</span></button>").join("");
  const roli = a.roli && a.roli.mision ? '<section class="roli"><h3>🤖 Con Roli: ' + esc(a.roli.mision) + "</h3>" + (a.roli.comandos.length ? Q.html(a.roli.comandos) : "") + (a.roli.nota ? '<p class="mut">' + esc(a.roli.nota) + "</p>" : "") + mandoRoli(a.roli.mision, a.roli.comandos) + "</section>" : "";
  const listos = a.items.filter((_, i) => S.hechos.has(i)).length;
  let fin = "";
  if (ya) fin = '<section class="board listo"><div class="em">✅</div><h2>¡Listo! Ya entregaste esta ficha.</h2>' + (puntos ? '<a class="redeem" id="sumar" style="display:block;text-align:center;text-decoration:none;margin:12px 0" href="' + esc(sumarPuntos(a)) + '">⭐ Sumar los ' + puntos + " puntos</a>" : "") + volver + "</section>";
  else if (esHoy) fin = '<section class="log" id="cerrar"><h2>Cuando termines</h2>'
    + '<label class="mut" for="resp">Lo que hiciste (si querés, escribilo)</label><textarea id="resp"></textarea>'
    + (camaraAdentro() ? '<button type="button" class="foto-btn" id="fotoBtn"><span id="fotoTxt"></span></button>'
      : '<label class="foto-btn" id="fotoBtn"><input type="file" id="foto" accept="image/*" multiple><span id="fotoTxt"></span></label>') + '<div class="fotos" id="fotos"></div>'
    + '<p class="mut">¿Cómo te fue?</p><div class="caras">' + [["1", "😓", "Me costó"], ["2", "🙂", "Más o menos"], ["3", "😎", "Fácil"]].map(([v, e, t]) => '<button class="cara" data-auto="' + v + '" aria-pressed="' + (S.auto === v) + '"><span>' + e + "</span>" + t + "</button>").join("") + "</div>"
    + '<button class="redeem" id="entregar">✅ Entregar' + (puntos ? " · " + puntos + " puntos" : "") + '</button><div id="entregaMsj" role="alert"></div></section>';
  app.innerHTML = cab
    + '<section class="board"><span class="today' + (esHoy ? "" : " prox") + '">' + (pendiente ? "Quedó pendiente: " + esc(fechaLinda(a.fecha)) : esHoy ? "Hoy, " + esc(fechaLinda(a.fecha)) : "Tu próxima ficha: " + esc(fechaLinda(a.fecha))) + "</span>"
    + "<h2>" + esc(a.titulo) + "</h2>" + (svg ? '<div class="dib">' + svg + "</div>" : "") + "</section>"
    + (a.roli && esHoy && !ya ? prepararRoli(a.roli.comandos || []) : "")
    + paginaDe(a.fichaId)
    + '<div class="tasks-head"><h2>Para hacer</h2><span id="cuenta">' + (esHoy && !ya ? listos + " de " + a.items.length + " · tocá la que terminaste" : a.items.length + " consignas") + "</span></div>"
    + '<div class="items">' + items + "</div>" + (esHoy && !ya ? '<section class="obs"><label for="obs">💭 ¿Algo que notaste, te sorprendió o querés contar? <span class="mut">(lo podés escribir en cualquier momento)</span></label><textarea id="obs" maxlength="' + E.OBSERVACION_MAX + '" placeholder="Escribí lo que quieras…">' + esc(S.obs) + "</textarea></section>" : "") + roli + (S.guias.has(a.fichaId) ? ((window.CasaNativa && !window.CasaNativa.abreGuia) ? '<p class="mut" style="text-align:center">📖 Esta ficha tiene una guía completa: actualizá la app de Casa de Puntos para abrirla desde acá.</p>' : '<p class="mut" style="text-align:center"><a class="volver" href="guia.html?ficha=' + encodeURIComponent(a.fichaId) + (S.nino && S.nino.alias ? "&chico=" + encodeURIComponent(S.nino.alias) : "") + '#paso-1">▶ Paso a paso</a> &nbsp; <a class="volver" href="guia.html?ficha=' + encodeURIComponent(a.fichaId) + (S.nino && S.nino.alias ? "&chico=" + encodeURIComponent(S.nino.alias) : "") + '">📖 Guía completa de esta ficha</a></p>') : "") + fin;
  if (!ya && esHoy) {
    // Cada foto que se saca se SUMA (con la cámara del teléfono llega de a una); se reduce acá, antes de subir.
    if (!$("#foto")) $("#fotoBtn").onclick = camara;
    else $("#foto").onchange = async (ev) => {
      for (const f of [...ev.target.files]) { if (S.fotos.length >= E.FOTOS_POR_TRABAJO) break; try { S.fotos.push({ d: await reducir(f, E.FOTO), m: await reducir(f, E.MINI) }); } catch (e) { avisoFoto(e.message); } }
      ev.target.value = ""; pintarFotos();
    };
    $("#fotos").onclick = (ev) => { const b = ev.target.closest("[data-quitar]"); if (b) { S.fotos.splice(Number(b.dataset.quitar), 1); pintarFotos(); } };
    pintarFotos();
    $("#obs").oninput = (ev) => { S.obs = ev.target.value; };
    $("#entregar").onclick = () => entregar(a);
  }
}

/** A dónde se va al entregar: Casa de Puntos suma los puntos una sola vez por ficha (el movimiento lleva el id de la asignada). */
const sumarPuntos = (a) => "https://maurogasta-crypto.github.io/casapuntos/?" + new URLSearchParams({ ficha: a.id, chico: S.nino.alias || "", pts: String(Number(a.puntos) || 0), titulo: a.titulo || "" });

async function entregar(a) {
  const b = $("#entregar"), rotulo = b.textContent; $("#entregaMsj").textContent = ""; b.disabled = true; b.textContent = "Entregando…";
  try {
    const ref = F.doc(F.collection(F.db, "trabajos")), ids = [], ahora = Date.now();
    for (const f of S.fotos) { const r = await F.addDoc(F.collection(F.db, "fotos"), E.docFoto({ kidId: S.kidId, trabajoId: ref.id, datos: f.d }, quien(), ahora)); ids.push(r.id); }
    await F.setDoc(ref, E.docTrabajo({ asignada: a, respuesta: { texto: $("#resp").value }, fotos: ids, miniatura: S.fotos[0] && S.fotos[0].m, autoeval: S.auto, observacion: ($("#obs") || { value: S.obs }).value, hechos: [...S.hechos], area: a.area, minutos: Math.round((Date.now() - S.inicio) / 60000) }, quien(), ahora));
    S.fotos = []; S.hechos = new Set(); S.auto = ""; S.obs = ""; await datos(); S.msg = "¡Muy bien! Entregado."; S.malMsg = false; pintar(); scrollTo(0, 0);
    if (Number(a.puntos) > 0) location.assign(sumarPuntos(a));
  } catch (e) {   // al lado del botón y sin redibujar: arriba no se veía, y se perdía lo escrito
    const m = $("#entregaMsj"); if (!m) { S.msg = explicar(e); S.malMsg = true; return pintar(); }
    m.className = "msj-chico mal"; m.textContent = "No se pudo entregar: " + explicar(e) + " Tocá de nuevo para probar otra vez."; b.disabled = false; b.textContent = rotulo;
  }
}

async function elegir(id) {
  S.kidId = id; S.fotos = []; S.hechos = new Set(); S.auto = ""; S.obs = ""; S.msg = ""; S.inicio = Date.now();
  await datos(); pintar();
  if (location.hash === "#cerrar" && !S.yaBajo) { S.yaBajo = true; const c = $("#cerrar"); if (c) c.scrollIntoView(); }   // desde «Terminé» de la guía
}

export async function iniciar() {
  $("#salir").hidden = false; $("#salir").onclick = () => salir().then(() => location.reload());
  $("#volver").hidden = params.get("desde") !== "puntos";
  $("#sello").textContent = [VERSION, E.VERSION || "", VA].filter(Boolean).join(" · ");
  const app = $("#app");
  // Un solo escucha para toda la pantalla: elegir chico, tildar una consigna, la carita.
  app.onclick = (ev) => {
    const k = ev.target.closest("[data-k]"); if (k) { elegir(k.dataset.k).catch((e) => { S.msg = explicar(e); S.malMsg = true; pintar(); }); return; }
    // Tildar una consigna cambia SÓLO esa tarjeta y el contador (redibujar borraría lo escrito y las fotos elegidas).
    const it = ev.target.closest(".item[data-i]"); if (it) {
      const i = Number(it.dataset.i), si = !S.hechos.has(i); if (si) S.hechos.add(i); else S.hechos.delete(i);
      it.classList.toggle("done", si); it.setAttribute("aria-pressed", si); it.classList.remove("pop"); if (si) { void it.offsetWidth; it.classList.add("pop"); }
      const c = $("#cuenta"); if (c) c.textContent = S.hechos.size + " de " + app.querySelectorAll(".item[data-i]").length + " · tocá la que terminaste"; return;
    }
    const c = ev.target.closest("[data-auto]"); if (c) { S.auto = S.auto === c.dataset.auto ? "" : c.dataset.auto; app.querySelectorAll("[data-auto]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.auto === S.auto)); }
  };
  try {
    const r = rolDe();
    if (r === "nino") { const n = await F.getDoc(F.doc(F.db, "ninos", ctx.persona.kidId)); S.ninos = [{ id: ctx.persona.kidId, ...(n.exists() ? n.data() : { alias: "" }) }]; return await elegir(ctx.persona.kidId); }
    if (!["casa", "admin", "adulto"].includes(r)) { app.hidden = false; app.innerHTML = '<section class="board">Tu cuenta no tiene un rol para esta pantalla.</section>'; return; }
    S.previa = r !== "casa"; $("#aPadres").hidden = !S.previa;
    const s = await F.getDocs(F.collection(F.db, "ninos"));
    S.ninos = s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((n) => n.activo !== false).sort((x, y) => x.alias.localeCompare(y.alias));
    if (!S.ninos.length) { app.hidden = false; app.innerHTML = '<section class="board">Todavía no hay chicos cargados.</section>'; return; }
    const pedido = S.ninos.find((n) => plano(n.alias) === plano(params.get("chico")));
    await elegir((pedido || S.ninos[0]).id);
  } catch (e) { app.hidden = false; app.innerHTML = '<div class="msj-chico mal">' + esc(explicar(e)) + "</div>"; }
}
