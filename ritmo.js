/* ritmo.js — la pantallita para cambiar el ritmo que toca Roli (mando.html → Jugar → «Cambiar el ritmo»). Sello: ritmo-2 (25-dic-2026).
   Mauro: «una pequeña pantalla en la que yo pueda hacer una modificación de los tiempos de esas notas». Se corren los golpes en una vuelta de cuatro tiempos, se
   cambia la velocidad, se escucha en el aparato, o se toca con el dedo y queda así, con el sincopado de quien lo tocó. La cuenta (golpes → pasos de Roli) está en ordenes.js. */
import { RITMOS, pasosDe } from "./ordenes.js?v=10";
export const VERSION = "ritmo-2";
const redondo = (x) => Math.round(x * 100) / 100, $ = (id) => document.getElementById(id);

/** De los toques del dedo (ms) al ritmo: el último es el primer golpe de la vuelta siguiente, y con eso se sabe la velocidad. */
export function deToques(t) {
  if (t.length < 3) return { error: "Hacen falta al menos dos golpes y, para cerrar, el primero de la vuelta siguiente." };
  const T = t.at(-1) - t[0], bpm = Math.round(240000 / T); if (bpm < 60 || bpm > 180) return { error: "Quedó a " + bpm + " por minuto. Tocá UNA sola vuelta y cerrá con el primer golpe de la siguiente." };
  const r = { bpm, golpes: t.slice(0, -1).map((x) => redondo((x - t[0]) / T * 16)) }, p = pasosDe(r); return p.error ? { error: p.error } : r;
}

/** `tocar(r)` lo manda a Roli; `guardar(r)` devuelve lo que hay que decir; `cambio(r)` avisa cada cambio. Devuelve `poner(r)`. */
export function editor(raiz, { tocar, guardar, cambio }) {
  let r = null, sel = 0, tocado = false, toques = null, audio = null;
  raiz.innerHTML = '<div class="chips" id="rMoldes">' + RITMOS.map((m, i) => '<button type="button" data-molde="' + i + '">' + m.nombre + "</button>").join("") + '</div>' +
    '<div class="pista" id="rPista"></div><div class="tiempos" aria-hidden="true"><span>1</span><span>2</span><span>3</span><span>4</span></div>' +
    '<p class="mut">Arrastrá un golpe para correrlo. Tocá un lugar vacío para agregar uno.</p>' +
    '<div class="rFila"><b id="rCual"></b><button type="button" data-r1="antes">◀ Antes</button><button type="button" data-r1="despues">Después ▶</button><button type="button" data-r1="quitar">🗑 Quitar</button></div>' +
    '<label class="rVel"><span>🐢</span><input type="range" id="rBpm" min="60" max="180" step="1" aria-label="Velocidad"><span>🐇</span><b id="rBpmN"></b></label>' +
    '<div class="rFila"><button type="button" class="pri" data-r1="roli">🤖 Que la toque Roli</button><button type="button" data-r1="aca">🔈 Escuchar acá</button><button type="button" data-r1="dedo">✋ Tocarla con el dedo</button><button type="button" data-r1="guardar">💾 Guardar</button></div>' +
    '<div id="rDedo" hidden><p>Tocá una vuelta entera y cerrá con <b>el primer golpe de la vuelta siguiente</b>.</p><button type="button" id="rPad"><span>Tocá acá</span><b id="rPadN"></b></button><div class="rFila"><button type="button" class="pri" data-r1="listo">Listo</button><button type="button" data-r1="otra">Otra vez</button><button type="button" data-r1="nodedo">Dejar</button></div></div>' +
    '<p class="rMsj" id="rMsj" role="status"></p>';
  const decir = (t, mal) => { $("rMsj").textContent = t; $("rMsj").classList.toggle("mal", !!mal); }, sem = () => 15000 / r.bpm, pista = $("rPista");
  function detalle() {
    const g = r.golpes[sel], d = Math.round((g - Math.round(g)) * sem());
    $("rCual").textContent = "Golpe " + (sel + 1) + ": " + (Math.abs(d) < 2 ? "justo" : Math.abs(d) + " ms " + (d < 0 ? "adelantado" : "atrasado")); $("rBpm").value = r.bpm; $("rBpmN").textContent = r.bpm + " por minuto";
    [...pista.children].forEach((b, i) => { b.style.left = r.golpes[i] / 16 * 100 + "%"; b.setAttribute("aria-pressed", String(i === sel)); });
    [...$("rMoldes").children].forEach((b, i) => b.setAttribute("aria-pressed", String(RITMOS[i].golpes.join() === r.golpes.join())));
  }
  function pintar() { sel = Math.max(0, Math.min(sel, r.golpes.length - 1)); pista.innerHTML = r.golpes.map((_, i) => '<button type="button" data-g="' + i + '" aria-label="Golpe ' + (i + 1) + '">' + (i + 1) + "</button>").join(""); detalle(); }
  /** Prueba un cambio: si Roli no lo puede tocar, dice por qué y lo deja como estaba. */
  function probar(n) { const p = pasosDe(n); if (p.error) { decir(p.error, true); return false; } r = n; tocado = true; decir(""); cambio(r); return true; }
  const correr = (i, x) => { const g = [...r.golpes], v = 50 / sem(); g[i] = redondo(Math.max(i ? g[i - 1] + v : 0, Math.min(i < g.length - 1 ? g[i + 1] - v : 16 - v + g[0], x))); if (probar({ ...r, golpes: g })) detalle(); };
  let lleva = null; const lugar = (e) => { const c = pista.getBoundingClientRect(); return (e.clientX - c.left) / c.width * 16; };
  pista.addEventListener("pointerdown", (e) => {
    e.preventDefault(); const b = e.target.closest("[data-g]");
    if (b) { sel = Number(b.dataset.g); lleva = { i: sel, d: lugar(e) - r.golpes[sel], x: e.clientX, va: false }; pista.setPointerCapture(e.pointerId); detalle(); return; }
    const x = Math.max(0, Math.min(15, Math.round(lugar(e)))), g = [...r.golpes, x].sort((a, c) => a - c); if (probar({ ...r, golpes: g })) { sel = g.indexOf(x); pintar(); }
  });
  pista.addEventListener("pointermove", (e) => { if (lleva && (lleva.va = lleva.va || Math.abs(e.clientX - lleva.x) > 3)) correr(lleva.i, lugar(e) - lleva.d); });
  for (const ev of ["pointerup", "pointercancel"]) pista.addEventListener(ev, () => { lleva = null; });
  pista.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
  pista.addEventListener("keydown", (e) => { const b = e.target.closest("[data-g]"), d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (b && d) { e.preventDefault(); e.stopPropagation(); sel = Number(b.dataset.g); correr(sel, r.golpes[sel] + d / sem()); } });
  $("rBpm").addEventListener("input", () => { if (!probar({ ...r, bpm: Number($("rBpm").value) })) $("rBpm").value = r.bpm; detalle(); });
  const clic = (cuando) => { const o = audio.createOscillator(), g = audio.createGain(); o.type = "square"; o.frequency.value = 2300; g.gain.setValueAtTime(0.25, cuando); g.gain.setValueAtTime(0, cuando + 0.07); o.connect(g).connect(audio.destination); o.start(cuando); o.stop(cuando + 0.08); return o; };
  const sonar = () => { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); return audio.currentTime + 0.1; };
  let suenan = [];
  function aca() { const t = sonar(); suenan.forEach((o) => { try { o.stop(); } catch (_) {} }); suenan = [0, 1].flatMap((v) => r.golpes.map((g) => clic(t + (v * 16 + g) * sem() / 1000))); }
  const contar = () => { $("rPadN").textContent = toques.length ? toques.length + (toques.length === 1 ? " golpe" : " golpes") : ""; };
  $("rPad").addEventListener("pointerdown", (e) => { e.preventDefault(); if (!toques) return; toques.push(e.timeStamp); clic(sonar() - 0.1); contar(); });
  $("rPad").addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
  raiz.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return; const q = b.dataset.r1;
    if (b.dataset.molde) { if (probar({ bpm: r.bpm, golpes: [...RITMOS[b.dataset.molde].golpes] })) pintar(); }
    else if (q === "antes" || q === "despues") correr(sel, r.golpes[sel] + (q === "antes" ? -5 : 5) / sem());
    else if (q === "quitar") { if (r.golpes.length > 1 && probar({ ...r, golpes: r.golpes.filter((_, i) => i !== sel) })) pintar(); }
    else if (q === "roli") tocar(r); else if (q === "aca") aca();
    else if (q === "guardar") { decir("Guardando…"); guardar(r).then(([t, mal]) => { decir(t, mal); if (!mal) tocado = false; }); }
    else if (q === "dedo" || q === "otra") { toques = []; $("rDedo").hidden = false; contar(); decir(""); }
    else if (q === "nodedo") { toques = null; $("rDedo").hidden = true; }
    else if (q === "listo") { const n = deToques(toques || []); if (n.error) { decir(n.error, true); toques = []; contar(); } else if (probar(n)) { toques = null; $("rDedo").hidden = true; pintar(); decir("Así lo tocaste. Escuchalo, o que lo toque Roli."); } }
  });
  return (n) => { if (tocado && r) return false; r = { bpm: n.bpm, golpes: [...n.golpes] }; pintar(); return true; };
}
