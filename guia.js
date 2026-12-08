/* guia.js — pinta la GUÍA COMPLETA de una ficha desde la base (guias/{fichaId} y sus fotos). Sello: guia-3 (7-dic-2026). guia-3: todo se escucha en TIEMPO REAL (`onSnapshot`). guia-2: arriba, los FUNDAMENTOS pedagógicos (`fundamentos/{fichaId}`, sólo adultos: si la sesión no los puede leer, no se muestran).
   La plantilla es siempre la misma y no lleva contenido: etapas con título, descripción, pasos tildables, aviso y fotos. Todo texto se escapa; una foto sólo se
   acepta si es una data URL de imagen. Lo que se tilda vale mientras la página está abierta: no se guarda en el navegador (el banco lo comprueba). */
import * as F from "./firebase-init.js";
import { esc, explicar } from "./acceso.js";

export const VERSION = "guia-4";   // guia-4 (8-dic-2026, Mauro): al final de la guía, «Terminé: cerrar la ficha» (comentario, foto y cómo te fue)
const $ = (s) => document.querySelector(s);
const imgOk = (d) => /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(d || "");
const parrafos = (t) => String(t || "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => "<p>" + esc(p) + "</p>").join("");
const lista = (xs, nombre) => '<ul class="chequeo">' + xs.map((x, i) => '<li><label><input type="checkbox" name="' + nombre + i + '"><span>' + esc(x) + "</span></label></li>").join("") + "</ul>";

export function fundamentos(f, objs = {}) {
  if (!f) return "";
  let h = '<section class="bloque fundamentos"><h2>🎓 Fundamentos pedagógicos <small>(sólo para adultos)</small></h2>';
  if (f.enfoque) h += "<h3>Por qué esta ficha</h3>" + parrafos(f.enfoque);
  if (f.programa) h += "<h3>Cómo se liga al programa</h3>" + parrafos(f.programa);
  if ((f.objetivos || []).length) h += "<h3>Objetivos que trabaja</h3><ul>" + f.objetivos.map((o) => "<li><b>" + esc(o.codigo) + "</b>" + (objs[o.codigo] ? " · " + esc(objs[o.codigo]) : "") + "<br>" + esc(o.como) + "</li>").join("") + "</ul>";
  if ((f.orientaciones || []).length) h += "<h3>Orientaciones para acompañar</h3><ul>" + f.orientaciones.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
  if ((f.observar || []).length) h += "<h3>Qué mirar (para saber si se logró)</h3><ul>" + f.observar.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
  return h + "</section>";
}

export function plantilla(g, fotos, fund = "") {
  const f = (id) => fotos[id];
  let h = "<h1>" + esc(g.titulo || "Guía de la ficha") + '</h1><p class="sub">Guía completa para el adulto que acompaña · versión ' + esc(g.version || 1) + "</p>";
  if (g.intro) h += '<div class="bloque intro">' + parrafos(g.intro) + "</div>";
  h += fund;
  if ((g.seguridad || []).length) h += '<section class="bloque seguridad"><h2>⚠️ Antes de empezar: seguridad</h2>' + lista(g.seguridad, "s") + "</section>";
  if ((g.materiales || []).length) h += '<section class="bloque"><h2>🧰 Lo que hace falta</h2>' + lista(g.materiales, "m") + "</section>";
  h += (g.etapas || []).map((e, n) => '<section class="bloque etapa" id="e' + (n + 1) + '"><h2><span class="n">' + (n + 1) + "</span>" + esc(e.titulo) + "</h2>" + parrafos(e.texto)
    + ((e.imagenes || []).filter((im) => imgOk(f(im.id))).length ? '<div class="fotos">' + e.imagenes.filter((im) => imgOk(f(im.id))).map((im) => '<figure><img alt="' + esc(im.pie || e.titulo) + '" src="' + f(im.id) + '">' + (im.pie ? "<figcaption>" + esc(im.pie) + "</figcaption>" : "") + "</figure>").join("") + "</div>" : "")
    + ((e.pasos || []).length ? lista(e.pasos, "e" + n + "p") : "") + (e.aviso ? '<div class="aviso-et">⚠️ ' + esc(e.aviso) + "</div>" : "") + "</section>").join("");
  return h + '<p class="fin">Lo que tildás acá vale mientras la página está abierta. Esta guía está guardada en la base de la escuela, no en un sitio público.</p>';
}

export async function iniciar() {
  const doc = $("#doc"), id = new URLSearchParams(location.search).get("ficha") || "";
  doc.hidden = false;
  if (!/^[\w-]{3,80}$/.test(id)) { doc.innerHTML = '<div class="bloque">Falta decir qué ficha (la dirección tiene que traer <code>?ficha=…</code>).</div>'; return; }
  // guia-3: TIEMPO REAL. La guía, sus fotos y los fundamentos se escuchan: si alguien (un padre desde Timón, o el agente cuando se lo piden) edita la ficha mientras el chico o el
  // adulto la tiene abierta, la página se actualiza sola, sin perder lo que ya se tildó.
  const E = { g: undefined, fund: undefined, fotos: {}, objs: {}, fotosListas: false };
  const pedirObjs = (f) => { for (const o of (f && f.objetivos) || []) if (!(o.codigo in E.objs)) { E.objs[o.codigo] = ""; F.getDoc(F.doc(F.db, "objetivos", o.codigo)).then((od) => { if (od.exists()) { E.objs[o.codigo] = od.data().texto || ""; pintar(); } }).catch(() => { /* sin permiso */ }); } };
  function pintar() {
    if (E.g === undefined || E.fund === undefined || !E.fotosListas) return;
    const ticks = new Set([...doc.querySelectorAll("input[type=checkbox]:checked")].map((c) => c.name));
    const fund = E.fund ? fundamentos(E.fund, E.objs) : "";
    if (!E.g && !fund) { doc.innerHTML = '<div class="bloque">Esta ficha todavía no tiene una guía completa.</div>'; return; }
    doc.innerHTML = E.g ? plantilla(E.g, E.fotos, fund) : "<h1>Fundamentos de la ficha</h1>" + fund;
    for (const c of doc.querySelectorAll("input[type=checkbox]")) if (ticks.has(c.name)) c.checked = true;
    // Al final de la guía, el camino a cerrar la ficha (los chicos trabajan desde acá y ahí no había cómo terminar)
    const ch = new URLSearchParams(location.search).get("chico");
    doc.insertAdjacentHTML("beforeend", '<div class="bloque cierre noimp" style="text-align:center"><p><b>¿Terminaste?</b> Contá lo que hiciste, sacá una foto y elegí cómo te fue.</p><a class="btn" style="display:inline-block;padding:14px 22px;border-radius:14px;background:#2f6f4f;color:#fff;text-decoration:none;font-weight:800;font-size:1.1rem" href="fichas.html?desde=puntos' + (ch ? "&chico=" + encodeURIComponent(ch) : "") + '#cerrar">✅ Terminé: cerrar la ficha</a></div>');
    document.title = ((E.g && E.g.titulo) || "Guía") + " · guía completa";
    $("#imprimir").hidden = false; $("#imprimir").onclick = () => window.print();
  }
  const mal = (e) => { doc.innerHTML = '<div class="bloque aviso mal">' + esc(explicar(e)) + "</div>"; };
  F.onSnapshot(F.doc(F.db, "guias", id), (d) => { E.g = d.exists() ? d.data() : null; pintar(); }, mal);
  F.onSnapshot(F.collection(F.db, "guias", id, "imagenes"), (q) => { E.fotos = {}; q.docs.forEach((d) => { E.fotos[d.id] = d.data().datos; }); E.fotosListas = true; pintar(); }, () => { E.fotosListas = true; pintar(); });
  // sólo los adultos leen los fundamentos: a la casa y a los chicos la base les dice que no y simplemente no se muestran
  F.onSnapshot(F.doc(F.db, "fundamentos", id), (d) => { E.fund = d.exists() ? d.data() : null; pedirObjs(E.fund); pintar(); }, () => { E.fund = null; pintar(); });
}
