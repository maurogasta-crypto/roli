/* guia.js — pinta la GUÍA COMPLETA de una ficha desde la base (guias/{fichaId} y sus fotos). Sello: guia-1 (7-dic-2026).
   La plantilla es siempre la misma y no lleva contenido: etapas con título, descripción, pasos tildables, aviso y fotos. Todo texto se escapa; una foto sólo se
   acepta si es una data URL de imagen. Lo que se tilda vale mientras la página está abierta: no se guarda en el navegador (el banco lo comprueba). */
import * as F from "./firebase-init.js";
import { esc, explicar } from "./acceso.js";

export const VERSION = "guia-1";
const $ = (s) => document.querySelector(s);
const imgOk = (d) => /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(d || "");
const parrafos = (t) => String(t || "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => "<p>" + esc(p) + "</p>").join("");
const lista = (xs, nombre) => '<ul class="chequeo">' + xs.map((x, i) => '<li><label><input type="checkbox" name="' + nombre + i + '"><span>' + esc(x) + "</span></label></li>").join("") + "</ul>";

export function plantilla(g, fotos) {
  const f = (id) => fotos[id];
  let h = "<h1>" + esc(g.titulo || "Guía de la ficha") + '</h1><p class="sub">Guía completa para el adulto que acompaña · versión ' + esc(g.version || 1) + "</p>";
  if (g.intro) h += '<div class="bloque intro">' + parrafos(g.intro) + "</div>";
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
  try {
    const g = await F.getDoc(F.doc(F.db, "guias", id));
    if (!g.exists()) { doc.innerHTML = '<div class="bloque">Esta ficha todavía no tiene una guía completa.</div>'; return; }
    const im = await F.getDocs(F.collection(F.db, "guias", id, "imagenes")), fotos = {};
    im.docs.forEach((d) => { fotos[d.id] = d.data().datos; });
    doc.innerHTML = plantilla(g.data(), fotos);
    document.title = (g.data().titulo || "Guía") + " · guía completa";
    $("#imprimir").hidden = false; $("#imprimir").onclick = () => window.print();
  } catch (e) { doc.innerHTML = '<div class="bloque aviso mal">' + esc(explicar(e)) + "</div>"; }
}
