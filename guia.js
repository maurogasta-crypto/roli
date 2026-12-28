/* guia.js — pinta la GUÍA COMPLETA de una ficha desde la base (guias/{fichaId} y sus fotos). Sello: guia-5 (27-dic-2026). guia-3: todo se escucha en TIEMPO REAL (`onSnapshot`). guia-2: arriba, los FUNDAMENTOS pedagógicos (`fundamentos/{fichaId}`, sólo adultos: si la sesión no los puede leer, no se muestran).
   La plantilla es siempre la misma y no lleva contenido: etapas con título, descripción, pasos tildables, aviso y fotos. Todo texto se escapa; una foto sólo se
   acepta si es una data URL de imagen. Lo que se tilda vale mientras la página está abierta: no se guarda en el navegador (el banco lo comprueba). */
import * as F from "./firebase-init.js";
import { esc, explicar } from "./acceso.js";

export const VERSION = "guia-6";   // guia-6 (27-dic-2026): el botón del final dice que falta entregar (con «Terminé» parecía que ya estaba)   // guia-5 (27-dic-2026, Mauro: «que se pueda ir avanzando la pantalla de cada paso»): «▶ Paso a paso», una cosa por pantalla, y el molde para imprimir
//   // guia-4 (8-dic-2026, Mauro): al final de la guía, «Terminé: cerrar la ficha» (comentario, foto y cómo te fue)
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

// ── PASO A PASO (guia-5): cada paso de la guía es una pantalla, con su dibujo. Sale del mismo documento, así que anda con todas las guías.
// Si la etapa tiene tantas fotos como pasos, cada paso lleva la suya; si no, se muestran todas las de la etapa.
export function pantallas(g, fotos = {}) {
  const xs = [];
  if ((g.seguridad || []).length || (g.materiales || []).length) xs.push({ antes: true, titulo: "Antes de empezar", materiales: g.materiales || [], seguridad: g.seguridad || [] });
  (g.etapas || []).forEach((e, n) => {
    const pasos = (e.pasos || []).length ? e.pasos : [""], todas = e.imagenes || [], ve = (l) => l.filter((im) => imgOk(fotos[im.id]));
    pasos.forEach((p, i) => xs.push({ etapa: n + 1, titulo: e.titulo, paso: p, i: i + 1, de: pasos.length, tilde: (e.pasos || []).length ? "e" + n + "p" + i : "", texto: i === 0 ? e.texto || "" : "", aviso: e.aviso || "", fotos: ve(todas.length === pasos.length ? [todas[i]] : todas) }));
  });
  return xs;
}
export function pantalla(xs, n, fotos = {}) {   // n desde 1; la última + 1 es el final
  const total = xs.length, x = xs[n - 1], barra = '<div class="avance" role="progressbar" aria-label="Avance" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + Math.min(n, total) + '"><i style="width:' + Math.round(Math.min(n - 1, total) / total * 100) + '%"></i></div>';
  if (!x) return barra + '<section class="pantalla fin-pasos"><h1 tabindex="-1">🎉 ¡Llegaste al final!</h1><p class="grande">Mirá lo que hiciste. ¿Qué parte te gustó más?</p></section>';
  if (x.antes) return barra + '<section class="pantalla"><h1 tabindex="-1">Antes de empezar</h1>' + (x.materiales.length ? "<h2>🧰 Juntá todo</h2>" + lista(x.materiales, "m") : "") + (x.seguridad.length ? '<div class="ojo"><h2>⚠️ Leélo con un adulto</h2>' + lista(x.seguridad, "s") + "</div>" : "") + "</section>";
  return barra + '<section class="pantalla"><p class="donde">' + esc(x.titulo) + (x.de > 1 ? " <b>· paso " + x.i + " de " + x.de + "</b>" : "") + "</p>"
    + x.fotos.map((im) => '<figure><img alt="' + esc(im.pie || x.paso || x.titulo) + '" src="' + fotos[im.id] + '">' + (im.pie ? "<figcaption>" + esc(im.pie) + "</figcaption>" : "") + "</figure>").join("")
    + '<p class="grande" tabindex="-1">' + esc(x.paso || x.texto) + "</p>" + (x.paso && x.texto ? '<p class="mut">' + esc(x.texto) + "</p>" : "") + (x.aviso ? '<div class="aviso-et">⚠️ ' + esc(x.aviso) + "</div>" : "") + "</section>";
}
// Los moldes para imprimir en tamaño real (PDF, sin nada de la ficha ni de personas). Dentro de la app de los chicos no se imprime: ahí se dice dónde.
export const MOLDES = { "portarretratos-de-carton": "moldes/portarretratos.pdf" };
const molde = (id) => { const m = MOLDES[id]; return !m ? "" : '<div class="bloque noimp"><b>📐 Molde en tamaño real</b> ' + (typeof window !== "undefined" && window.CasaNativa ? "<br>Se imprime desde la computadora: pedíselo a un adulto." : '<br>Tres hojas A4. Al imprimir, elegí «100 %» o «tamaño real».<br><a class="btn" href="' + m + '" target="_blank" rel="noopener">Abrir el molde</a>') + "</div>"; };

export async function iniciar() {
  const doc = $("#doc"), id = new URLSearchParams(location.search).get("ficha") || "";
  doc.hidden = false;
  if (!/^[\w-]{3,80}$/.test(id)) { doc.innerHTML = '<div class="bloque">Falta decir qué ficha (la dirección tiene que traer <code>?ficha=…</code>).</div>'; return; }
  // guia-3: TIEMPO REAL. La guía, sus fotos y los fundamentos se escuchan: si alguien (un padre desde Timón, o el agente cuando se lo piden) edita la ficha mientras el chico o el
  // adulto la tiene abierta, la página se actualiza sola, sin perder lo que ya se tildó.
  const E = { g: undefined, fund: undefined, fotos: {}, objs: {}, fotosListas: false };
  const pedirObjs = (f) => { for (const o of (f && f.objetivos) || []) if (!(o.codigo in E.objs)) { E.objs[o.codigo] = ""; F.getDoc(F.doc(F.db, "objetivos", o.codigo)).then((od) => { if (od.exists()) { E.objs[o.codigo] = od.data().texto || ""; pintar(); } }).catch(() => { /* sin permiso */ }); } };
  // Lo tildado y el paso valen mientras la página está abierta; el paso va también en la dirección (#paso-7), así sobrevive a una recarga sin guardar nada en el aparato.
  const ticks = new Set(), pasoDe = () => { const m = /^#paso-(\d{1,3})$/.exec(location.hash); return m ? Math.max(1, +m[1]) : 0; };
  let paso = pasoDe(), despierta = null;
  doc.addEventListener("change", (ev) => { if (ev.target.type === "checkbox") ticks[ev.target.checked ? "add" : "delete"](ev.target.name); });
  const ir = (n) => { paso = n; history.replaceState(null, "", location.pathname + location.search + (n ? "#paso-" + n : "")); pintar(); scrollTo(0, 0); const f = n && doc.querySelector(".pantalla [tabindex]"); if (f) f.focus({ preventScroll: true }); };
  window.addEventListener("hashchange", () => { paso = pasoDe(); pintar(); });
  window.addEventListener("keydown", (ev) => { if (!paso || /INPUT|TEXTAREA/.test(ev.target.tagName)) return; const b = ev.key === "ArrowRight" ? "#sig" : ev.key === "ArrowLeft" ? "#ant" : ""; if (b && $(b) && !$(b).disabled) $(b).click(); });
  // con las manos ocupadas, que la pantalla no se apague (si el aparato lo permite)
  const vela = () => { if (paso && !despierta && navigator.wakeLock && !document.hidden) { despierta = navigator.wakeLock.request("screen").then((w) => { w.addEventListener("release", () => { despierta = null; }); return w; }).catch(() => { despierta = null; }); } else if (!paso && despierta) despierta.then((w) => w && w.release()).catch(() => {}); };
  document.addEventListener("visibilitychange", vela);
  const cerrar = () => { const ch = new URLSearchParams(location.search).get("chico"); return "fichas.html?desde=puntos" + (ch ? "&chico=" + encodeURIComponent(ch) : "") + "#cerrar"; };
  function pintar() {
    if (E.g === undefined || E.fund === undefined || !E.fotosListas) return;
    vela();
    if (paso && E.g && (E.g.etapas || []).length) {
      const xs = pantallas(E.g, E.fotos), n = Math.min(paso, xs.length + 1), x = xs[n - 1];
      doc.innerHTML = '<div class="pasos">' + pantalla(xs, n, E.fotos) + (x ? "" : '<p style="text-align:center"><a class="btn pri" href="' + esc(cerrar()) + '">Ir a entregar la ficha ▶</a></p>') + '<nav class="mover noimp"><button id="ant"' + (n === 1 ? " disabled" : "") + '>◀ Atrás</button><button id="todo">☰ Ver todo</button>' + (x ? '<button id="sig" class="pri">' + (x.antes ? "Empezar ▶" : "Siguiente ▶") + "</button>" : "<span></span>") + "</nav></div>";
      for (const c of doc.querySelectorAll("input[type=checkbox]")) c.checked = ticks.has(c.name);
      $("#ant").onclick = () => ir(n - 1); $("#todo").onclick = () => ir(0); if (x) $("#sig").onclick = () => { if (x.tilde) ticks.add(x.tilde); ir(n + 1); };
      document.title = (E.g.titulo || "Guía") + " · paso a paso"; $("#imprimir").hidden = true; return;
    }
    const fund = E.fund ? fundamentos(E.fund, E.objs) : "";
    if (!E.g && !fund) { doc.innerHTML = '<div class="bloque">Esta ficha todavía no tiene una guía completa.</div>'; return; }
    doc.innerHTML = E.g ? plantilla(E.g, E.fotos, fund) : "<h1>Fundamentos de la ficha</h1>" + fund;
    for (const c of doc.querySelectorAll("input[type=checkbox]")) if (ticks.has(c.name)) c.checked = true;
    if (E.g && (E.g.etapas || []).length) { const h1 = doc.querySelector("h1 + .sub") || doc.querySelector("h1"); h1.insertAdjacentHTML("afterend", '<p class="noimp"><button class="pri arrancar" id="pasoapaso">▶ Paso a paso <small>una cosa por pantalla</small></button></p>' + molde(id)); $("#pasoapaso").onclick = () => ir(1); }
    // Al final de la guía, el camino a cerrar la ficha (los chicos trabajan desde acá y ahí no había cómo terminar)
    doc.insertAdjacentHTML("beforeend", '<div class="bloque cierre noimp" style="text-align:center"><p><b>¿Terminaste?</b> Contá lo que hiciste, sacá una foto y elegí cómo te fue.</p><a class="btn" style="display:inline-block;padding:14px 22px;border-radius:14px;background:#2f6f4f;color:#fff;text-decoration:none;font-weight:800;font-size:1.1rem" href="' + esc(cerrar()) + '">Ir a entregar la ficha ▶</a></div>');
    document.title = ((E.g && E.g.titulo) || "Guía") + " · guía completa";
    $("#imprimir").hidden = false; $("#imprimir").onclick = () => window.print();
  }
  const mal = (e) => { doc.innerHTML = '<div class="bloque aviso mal">' + esc(explicar(e)) + "</div>"; };
  F.onSnapshot(F.doc(F.db, "guias", id), (d) => { E.g = d.exists() ? d.data() : null; pintar(); }, mal);
  F.onSnapshot(F.collection(F.db, "guias", id, "imagenes"), (q) => { E.fotos = {}; q.docs.forEach((d) => { E.fotos[d.id] = d.data().datos; }); E.fotosListas = true; pintar(); }, () => { E.fotosListas = true; pintar(); });
  // sólo los adultos leen los fundamentos: a la casa y a los chicos la base les dice que no y simplemente no se muestran
  F.onSnapshot(F.doc(F.db, "fundamentos", id), (d) => { E.fund = d.exists() ? d.data() : null; pedirObjs(E.fund); pintar(); }, () => { E.fund = null; pintar(); });
}
