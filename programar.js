/* programar.js — «🧩 Programar» de mando.html: armar, probar y cambiar una secuencia tocando los pasos. Sello: programar-1 (25-dic-2026).
   Mauro: «que la dinámica sea más intuitiva y simple para los niños y les permita trabajar siempre en una secuencia de comandos fácil de comprender y editar».
   Un paso elegido muestra sus botones; los demás quedan limpios. Nada se guarda en el aparato: la secuencia va en la dirección de la página, así no se pierde al recargar.
   No conoce el Bluetooth ni la base: mando.js le pasa `correr`, `parar` y `cambio`, y le cuenta por dónde va Roli con `marcar`. */
import * as Q from "./secuencia.js?v=1";
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function programar(caja, { correr, parar, eligio }) {
  let sec = { pasos: [], vueltas: 1 }, sel = -1, atras = [], mision = null, escuela = [], va = null, lista = false, aviso = "", dichos = [];
  const $ = (q) => caja.querySelector(q), copia = () => ({ pasos: [...sec.pasos], vueltas: sec.vueltas });
  const nombre = () => (mision ? mision.titulo : "Mi secuencia");
  const enDireccion = () => { const b = document.getElementById("sProgramar"); if (b && !b.hidden) { const h = sec.pasos.length ? Q.enlace(nombre(), Q.escribirSecuencia(sec)).slice("mando.html".length) : "#programar"; try { history.replaceState(null, "", location.pathname + location.search + h); } catch (_) {} } };
  function cambiar(f, foco) { if (va) return; atras.push([copia(), sel]); if (atras.length > 40) atras.shift(); aviso = ""; f(); pintar(foco); enDireccion(); }

  function filaPaso(l, i) {
    const p = Q.leerPaso(l), c = Q.CLASES[p.clase], ojo = i === sel, n = sec.pasos.length, b = (a, t, al, si = true) => '<button type="button" data-g="' + a + '" aria-label="' + al + '"' + (si ? "" : " disabled") + ">" + t + "</button>";
    const vale = !c || (!c.sube && !c.texto) ? "" : c.texto ? '<label class="vale">Que diga <input id="gTexto" maxlength="' + Q.LARGO_DECIR + '" value="' + esc(p.valor) + '" autocomplete="off" spellcheck="false"></label>'
      : '<div class="vale">' + b("menos", "−", "Menos", Q.moverValor(l, -1) !== p.linea) + "<b>" + esc(p.dice) + "</b>" + b("mas", "+", "Más", Q.moverValor(l, 1) !== p.linea) + "</div>";
    return '<li class="blo' + (ojo ? " sel" : "") + '" data-i="' + i + '"><button type="button" class="cara-paso" data-i="' + i + '" aria-expanded="' + ojo + '"><span class="n">' + (i + 1) + '</span><span class="ic" aria-hidden="true">' + p.icono + '</span><span class="q"><b>' + esc(p.nombre) + "</b>" + (p.dice ? " " + esc(p.dice) : "") + "<code>" + esc(p.linea) + "</code></span></button>"
      + (ojo ? '<div class="tocar">' + vale + '<div class="mover">' + b("sube", "⬆ Subir", "Subir el paso", i > 0) + b("baja", "⬇ Bajar", "Bajar el paso", i < n - 1) + b("copia", "⧉ Otro igual", "Agregar otro igual", n < Q.MAX_PASOS) + b("saca", "🗑 Sacar", "Sacar el paso") + b("este", "▶ Sólo éste", "Probar sólo este paso") + "</div></div>" : "") + "</li>";
  }
  const dichoHTML = () => dichos.map((l) => "🤖 " + esc(l)).join("<br>");
  const tarjeta = (m, tipo, i) => '<button type="button" class="mis" data-mis="' + tipo + ":" + i + '"' + (mision && mision.id === m.id ? ' aria-current="true"' : "") + "><b>" + esc(m.titulo) + "</b><small>" + Q.leerSecuencia(m.pasos || m.comandos).pasos.slice(0, 6).map((l) => Q.leerPaso(l).icono).join(" ") + "</small></button>";
  function pintar(foco) {
    const vacia = !sec.pasos.length, m = mision;
    caja.innerHTML = '<div class="pTitulo"><h2>🧩 ' + esc(nombre()) + '</h2><button type="button" class="gear" data-g="misiones" aria-expanded="' + lista + '">🗺️ ' + (lista ? "Cerrar" : "Misiones") + "</button></div>"
      + (lista ? '<div class="pMis">' + (escuela.length ? "<h3>📘 De la escuela</h3><div>" + escuela.map((x, i) => tarjeta(x, "e", i)).join("") + "</div>" : "") + Q.ETAPAS.map(([ic, t], e) => "<h3>" + ic + " " + (e + 1) + ". " + t + "</h3><div>" + Q.MISIONES.map((x, i) => (x.etapa === e ? tarjeta(x, "m", i) : "")).join("") + "</div>").join("") + "</div>" : "")
      + '<div class="pDos"><div class="pIzq">'
      + '<p class="pMom"><b>🤔 Pensá.</b> ' + esc((m && m.piensa) || Q.MOMENTOS[0][2]) + "</p>"
      + '<p class="pMom"><b>🧩 Armá.</b> ' + (vacia ? "Tocá un paso de abajo para empezar." : "Tocá un paso para cambiarlo.") + "</p>"
      + (vacia ? "" : '<ol class="blos">' + sec.pasos.map(filaPaso).join("") + "</ol>")
      + '<div class="paleta" role="group" aria-label="Agregar un paso">' + Q.PALETA.map((k) => '<button type="button" data-mas="' + k + '"' + (sec.pasos.length >= Q.MAX_PASOS ? " disabled" : "") + '><span aria-hidden="true">' + Q.CLASES[k].icono + "</span>" + Q.CLASES[k].nombre + "</button>").join("") + "</div></div>"
      + '<div class="pDer"><div class="pVueltas"><span>🔁 Hacer todo</span><button type="button" data-g="menosV" aria-label="Una vuelta menos"' + (sec.vueltas > 1 ? "" : " disabled") + ">−</button><b>" + (sec.vueltas === 1 ? "1 vez" : sec.vueltas + " veces") + '</b><button type="button" data-g="masV" aria-label="Una vuelta más"' + (sec.vueltas < Q.MAX_VUELTAS ? "" : " disabled") + ">+</button></div>"
      + (Q.camino(sec).tramos.length ? '<figure class="pCamino">' + Q.svgCamino(sec, sel) + "<figcaption>" + (Q.camino(sec).vuelve ? "En el papel, vuelve a donde empezó. ¿Y en el piso?" : "Así sería en el papel. ¿Y en el piso?") + "</figcaption></figure>" : "")
      + '<button type="button" class="redeem" id="gVa" data-g="va"' + (vacia ? " disabled" : "") + ">" + (va ? "■ Parar" : "▶ Que Roli lo haga") + '</button><p class="pAviso" id="gAviso" role="status">' + esc(aviso) + "</p>" + '<div class="burbuja" id="gDijo"' + (dichos.length ? "" : " hidden") + ">" + dichoHTML() + "</div>"
      + '<div class="pDeshacer"><button type="button" data-g="deshacer"' + (atras.length ? "" : " disabled") + '>↶ Deshacer</button><button type="button" data-g="vaciar"' + (vacia ? " disabled" : "") + ">Empezar de cero</button></div>"
      + (vacia ? "" : '<p class="pMom"><b>🔧 Cambiá.</b> ' + esc((m && m.cambia) || Q.MOMENTOS[3][2]) + "</p>") + (m && m.nota ? '<p class="mut">' + esc(m.nota) + "</p>" : "") + "</div></div>";
    if (foco) { const x = $(foco); if (x) { x.focus({ preventScroll: true }); const r = x.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight - 90) x.scrollIntoView({ block: "center" }); } }
    if (va) marcar(va.P);
  }
  /** Lo que contesta Roli mientras hace la secuencia (lo que mide, lo que dice), a la vista y sin ir al registro. */
  function dijo(l) { if (!va) return; dichos = [...dichos, l].slice(-6); const d = $("#gDijo"); if (d) { d.hidden = false; d.innerHTML = dichoHTML(); } }
  const decir = (t) => { aviso = t; const a = $("#gAviso"); if (a) a.textContent = t; };
  /** mando.js cuenta por dónde va: P.est[n] de cada línea desplegada. Un paso que se repite muestra la vuelta en curso. */
  function marcar(P) {
    if (!va) return; va.P = P; if (!P) return; const n = va.solo >= 0 ? 1 : sec.pasos.length, ahora = P.est.indexOf("va"), vuelta = ahora < 0 ? -1 : Math.floor(ahora / n);
    caja.querySelectorAll(".blo").forEach((li) => { const i = va.solo >= 0 ? (Number(li.dataset.i) === va.solo ? 0 : -1) : Number(li.dataset.i), k = i < 0 ? -1 : (vuelta < 0 ? P.vueltaFin || 0 : vuelta) * n + i, e = k < 0 ? "" : P.est[k]; li.classList.toggle("va", e === "va"); li.classList.toggle("ya", e === "ya"); });
    if (ahora >= 0) { P.vueltaFin = vuelta; decir("Paso " + (ahora % n + 1) + (P.lineas.length > n ? " · vuelta " + (vuelta + 1) + " de " + Math.round(P.lineas.length / n) : "")); }
  }
  async function hacer(solo = -1) {
    if (va) return parar();
    const lineas = solo >= 0 ? [sec.pasos[solo]] : Q.desplegar(sec); if (lineas.length > 60) return decir("Son " + lineas.length + " pasos en total y Roli llega hasta 60. Poné menos vueltas.");
    dichos = []; va = { solo, P: null }; aviso = "Le paso los pasos a Roli…"; pintar(); let r;
    try { r = await correr(lineas, nombre(), marcar); } finally { va = null; }
    aviso = !r ? "" : r.cancelado ? "Se detuvo: " + r.cancelado + "." : "¡Listo! ¿Hizo lo que pensabas?"; pintar();
    if (r) caja.querySelectorAll(".blo").forEach((li) => { const n = Number(li.dataset.i), p = solo >= 0 ? 0 : r.paso % sec.pasos.length; if (r.paso >= 0 && n === (solo >= 0 ? solo : p)) li.classList.add("mal"); });
  }
  caja.addEventListener("input", (e) => { if (e.target.id !== "gTexto" || va || sel < 0) return; sec.pasos[sel] = Q.conTexto(e.target.value); const p = Q.leerPaso(sec.pasos[sel]), q = $(".blo.sel .q"); if (q) q.innerHTML = "<b>" + esc(p.nombre) + "</b> " + esc(p.dice) + "<code>" + esc(p.linea) + "</code>"; enDireccion(); });
  caja.addEventListener("focusin", (e) => { if (e.target.id === "gTexto" && !va) atras.push([copia(), sel]); });
  caja.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || b.disabled) return; e.stopPropagation(); const d = b.dataset, i = sel;
    if (d.i != null) { if (va) return; const n = Number(d.i); sel = sel === n ? -1 : n; pintar('.cara-paso[data-i="' + n + '"]'); if (eligio) eligio(n); }
    else if (d.mas) cambiar(() => { const k = i >= 0 ? i + 1 : sec.pasos.length; sec.pasos.splice(k, 0, Q.nuevoPaso(d.mas)); sel = k; }, '[data-mas="' + d.mas + '"]');
    else if (d.mis) { const [t, n] = d.mis.split(":"), x = (t === "e" ? escuela : Q.MISIONES)[Number(n)]; lista = false; abrir(x.titulo, x.comandos || [...x.pasos, "ejecutar " + (x.vueltas || 1)], x); caja.scrollIntoView({ block: "start" }); }
    else if (d.g === "misiones") { lista = !lista; pintar("[data-g=misiones]"); }
    else if (d.g === "va") hacer(); else if (d.g === "este") hacer(i);
    else if (d.g === "deshacer" && !va) { const [s, x] = atras.pop(); sec = s; sel = x; aviso = ""; pintar("[data-g=deshacer]"); enDireccion(); }
    else if (d.g === "vaciar") cambiar(() => { sec = { pasos: [], vueltas: 1 }; sel = -1; mision = null; });
    else if (d.g === "masV" || d.g === "menosV") cambiar(() => { sec.vueltas += d.g === "masV" ? 1 : -1; }, "[data-g=" + d.g + "]");
    else if (i < 0) return;
    else if (d.g === "mas" || d.g === "menos") cambiar(() => { sec.pasos[i] = Q.moverValor(sec.pasos[i], d.g === "mas" ? 1 : -1); }, "[data-g=" + d.g + "]");
    else if (d.g === "sube" || d.g === "baja") cambiar(() => { const k = i + (d.g === "sube" ? -1 : 1); [sec.pasos[i], sec.pasos[k]] = [sec.pasos[k], sec.pasos[i]]; sel = k; }, "[data-g=" + d.g + "]");
    else if (d.g === "copia") cambiar(() => { sec.pasos.splice(i + 1, 0, sec.pasos[i]); sel = i + 1; }, "[data-g=copia]");
    else if (d.g === "saca") cambiar(() => { sec.pasos.splice(i, 1); sel = -1; });
  });
  /** Trae una secuencia (de una misión, de la ficha del día, de un juego). No la ejecuta. */
  function abrir(titulo, lineas, x = {}) { if (va) return; if (sec.pasos.length) atras.push([copia(), -1]); sec = Q.leerSecuencia(lineas); sel = -1; aviso = ""; dichos = []; mision = { ...Q.MISIONES.concat(escuela).find((m) => m.titulo === titulo), ...x, titulo: titulo || "Mi secuencia" }; pintar(); enDireccion(); }
  pintar();
  return { abrir, dijo, enDireccion, escuela: (l) => { escuela = l; const m = mision && !mision.id && l.find((y) => y.titulo === mision.titulo); if (m) mision = m; if (!va && document.activeElement?.id !== "gTexto") pintar(); } };
}
