/* mando.js — manejar a Roli por Bluetooth, ver qué va pasando y anotar qué funcionó (mando.html). Sello: mando-20 (29-dic-2026: el diagnóstico cuenta también la lectura de «info»); mando-19 (29-dic-2026: 🩺 revisar el medidor de batería y mandar el resultado al chat); mando-18 (26-dic-2026: el cartel de la batería, en todas las solapas); mando-17 (25-dic-2026: «🧩 Programar», armar una secuencia tocando los pasos; programar.js y secuencia.js); mando-16 (25-dic-2026: la música la toca Roli solo, y se cambia en «Cambiar el ritmo»); mando-14 (25-dic-2026: 🥁 Hacer música, la clave de candombe); mando-13 (25-dic-2026: Roli no oye su bocina: el cartel no dice que sonó); mando-12 (25-dic-2026: las respuestas de Roli llegan también en Bluefy; flechas como las del teclado en vez de la palanca); mando-11 (25-dic-2026: la pregunta de la versión es corta, y si el navegador guardó una página vieja se renueva sola; en el iPad la lista sale completa desde el primer toque); mando-10 (25-dic-2026: la palanca, lo que ve Roli en vivo y la nota de la bocina); mando-9 (Bluefy en el iPad: los servicios van con el UUID entero, con el número «no entiende el pedido»; si Roli no aparece, el segundo intento muestra todos los aparatos).
   El módulo de Roli dice «HC-06» pero es BLE (servicio FFE0, característica FFE1): en Chrome se habla con Web Bluetooth y en la APK de Casa de Puntos, cuyo
   WebView no lo trae, con el puente CasaNativa.roli* (Roli.java). Una conexión por vez: la laptop o el teléfono, no los dos.
   SEGURIDAD: mientras se aprieta una flecha se manda «manejar …» (o «adelante 0.8», con el programa de antes) a cada rato; si se corta la conexión, se suelta o se cambia de app, Roli frena solo en
   menos de un segundo. La base entra sólo para guardar pruebas y traer órdenes: sin cuenta o sin señal, se maneja igual. */
import * as O from "./ordenes.js?v=12";
import { editor } from "./ritmo.js?v=5";
import { programar } from "./programar.js?v=1";
export const VERSION = "mando-20";
const $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const FFE0 = "0000ffe0-0000-1000-8000-00805f9b34fb", FFE1 = "0000ffe1-0000-1000-8000-00805f9b34fb";   // enteros: Bluefy no acepta el número corto
const nat = window.CasaNativa && window.CasaNativa.mandoRoli ? window.CasaNativa : null;

const IPAD = /iPad|iPhone/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);   // el iPad dice «Macintosh»

// ── La conexión: dos caminos, la misma cara ──
const C = { si: false, car: null, disp: null, cola: Promise.resolve(), grabando: false, todos: IPAD };
let resto = "", oyentes = new Set(), registro = [], t0 = Date.now(), callar = false;
const estado = (t, cl = "") => { const e = $("estado"); e.textContent = t; e.className = "estado " + cl; $("conectar").textContent = C.si ? "Desconectar" : "Conectar"; };
function anotar(q, t) { const l = ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + (q === "yo" ? " > " : "   ") + t; registro.push(l); if (registro.length > 600) registro.splice(0, 200); const c = $("consola"); c.textContent = registro.slice(-200).join("\n"); c.scrollTop = c.scrollHeight; }
function llego(trozo) {
  resto += trozo; let i;
  while ((i = resto.search(/[\r\n]/)) >= 0) { const l = resto.slice(0, i).trim(); resto = resto.slice(i + 1); if (!l) continue; const c = (mudo && mudo.test(l)) || /^(m \d|distancia:|atras:)/.test(l); if (!c) anotar("roli", l); for (const f of [...oyentes]) f(l); mirar(l); leer(l); if ((!c || S.corriendo) && !/^(m \d|ok |->|paso |Escribe ayuda|Grabando|Cuando termines|Programa guardado|ejecutando|programa terminado|proteccion|freno a |regla:|sin regla|velocidad izq=)/.test(l)) { burbuja(l); prog.dijo(l); } }
}
const burbuja = (t) => { const b = $("burbuja"); b.hidden = false; b.textContent = "🤖 " + t; };
function corto(t) { const antes = C.si; C.si = false; C.car = null; C.enRobot = ""; soltar(false); V.nuevo = null; V.pedido = null; V.pausa = V.bat = 0; Object.assign(V.ve, NADA, { bateria: "" }); quitarCartel(); pintarVe(); $("marchas").hidden = true; if (S.corriendo) S.corriendo.cancelado = "se cortó la conexión"; for (const f of [...oyentes]) f(null); estado(t, antes ? "mal" : ""); }
window.__roli = (tipo, texto) => {   // lo que cuenta el puente de la APK
  if (tipo === "dato") llego(texto);
  else if (tipo === "conectado") listo();
  else if (tipo === "cortado") corto(texto || "Se cortó la conexión con Roli.");
  else if (tipo === "estado") estado(texto);
  else if (tipo === "error") corto(texto);
};
function listo() { C.si = true; resto = ""; estado("Conectado con Roli.", "si"); anotar("roli", "[conectado]"); if (C.grabando) { C.grabando = false; enviar("fin"); } enviar("hola"); prepHecho("conectar"); latir(); }
// Con addEventListener y antes de pedir los avisos: la forma corta (`oncharacteristicvaluechanged = …`) no la entienden todos (Bluefy, en el iPad: Roli obedecía y
// ninguna respuesta llegaba a la página; mando-12). Las mismas funciones siempre, para no quedar anotadas dos veces al reconectar.
let deco = new TextDecoder(), oidos = 0;
const oir = (x, que, f) => { x.removeEventListener(que, f); x.addEventListener(que, f); };
const seCorto = () => corto("Se cortó la conexión con Roli. Tocá «Conectar».");
const dato = (e) => { const v = (e.target && e.target.value) || (C.car && C.car.value); if (!v) return; oidos++; llego(deco.decode(v.buffer ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : new Uint8Array(v), { stream: true })); };
/** Si Roli obedece pero no se lo oye, se piden los avisos otra vez; y si sigue igual, se dice. */
async function comprobar(car) {
  const antes = oidos; for (let i = 0; i < 2; i++) { await dormir(2500); if (oidos !== antes || C.car !== car) return; anotar("yo", "[no llegan respuestas: las pido otra vez]"); try { await car.stopNotifications(); await car.startNotifications(); } catch (_) {} enviar("hola"); }
  await dormir(2000); if (oidos === antes && C.car === car) estado("Conectado, pero no me llegan las respuestas de Roli: se puede manejar, sin medidas. Desconectá, apagá y prendé a Roli y conectá otra vez.", "mal");
}
async function conectar() {
  if (C.si) { parar(); await dormir(250); if (nat) nat.roliCortar(); else if (C.disp) C.disp.gatt.disconnect(); return; }
  if (nat) { estado("Buscando a Roli…"); nat.roliConectar(); return; }
  if (window.CasaNativa) return estado("Esta app es la de antes y no sabe hablar con Roli: hay que instalar la nueva encima (Casa de Puntos → 🎮 explica cómo).", "mal");
  // iPad y iPhone: ni Safari ni Chrome tienen Bluetooth (Apple no deja); sí la app de Casa de Puntos para iPad y el navegador Bluefy. El iPad dice «Macintosh».
  if (!navigator.bluetooth && IPAD) return estado("En el iPad, ni Safari ni Chrome pueden usar el Bluetooth. Abrila con la app Casa de Puntos para iPad o con Bluefy (gratis en la App Store).", "mal");
  if (!navigator.bluetooth) return estado("Este navegador no puede usar el Bluetooth. En el teléfono, abrila en Chrome o en la app Casa de Puntos; en la laptop, con la app «Escuela y Puntos».", "mal");
  try {
    estado("Elegí «HC-06» en la lista."); C.disp = null;
    C.disp = await navigator.bluetooth.requestDevice(C.todos ? { acceptAllDevices: true, optionalServices: [FFE0] } : { filters: [{ services: [FFE0] }, { namePrefix: "HC-0" }, { namePrefix: "HM" }, { namePrefix: "BT0" }, { namePrefix: "JDY" }, { namePrefix: "Roli" }], optionalServices: [FFE0] });
    C.todos = IPAD;   // en Bluefy el filtro deja la lista vacía aunque Roli esté: ahí va siempre la completa
    oir(C.disp, "gattserverdisconnected", seCorto);
    estado("Conectando…");
    const g = await C.disp.gatt.connect(), s = await g.getPrimaryService(FFE0); C.car = await s.getCharacteristic(FFE1);
    deco = new TextDecoder(); oir(C.car, "characteristicvaluechanged", dato);
    await C.car.startNotifications(); listo(); comprobar(C.car);
  } catch (e) {
    if (C.disp && C.disp.gatt.connected) C.disp.gatt.disconnect();
    // Bluefy (iPad) no dice «NotFoundError»: cuando se cierra la lista sin elegir, o el Bluetooth está apagado, contesta un 2 pelado.
    const ninguno = !C.disp && ((e && e.name === "NotFoundError") || /^2$/.test(String((e && e.message) || e)));
    if (ninguno) C.todos = true;   // el próximo intento no filtra: Roli puede aparecer con otro nombre
    estado(ninguno ? "No elegiste ninguno. ¿Está prendido Roli, y el teléfono y la laptop desconectados de él? ¿Está activado el Bluetooth? Tocá «Conectar» otra vez: ahora la lista muestra todos los aparatos; elegí «HC-06»." : "No me pude conectar. Apagá y prendé a Roli, y probá de nuevo. (" + ((e && e.message) || e) + ")", "mal");
  }
}
function enviar(linea) {
  if (!C.si) { estado("Primero tocá «Conectar».", "mal"); return Promise.resolve(false); }
  const t = (linea === "parar" ? "\n" : "") + linea.trim() + "\n"; if (!callar) anotar("yo", linea.trim());
  if (/^(programa|nuevo|borrar)\b/.test(linea)) C.enRobot = "";   // lo que Roli tenía en la memoria ya no es la música
  V.ult = Date.now(); if (/^(manejar -?[1-9]|adelante|atras|izq|der|girar|avanzar|retroceder|ejecutar|explorar|calibrar recto|ruedas probar|probar)/.test(linea)) V.movio = V.ult;
  if (nat) { nat.roliEnviar(t); return Promise.resolve(true); }
  const b = new TextEncoder().encode(t);
  return (C.cola = C.cola.then(async () => {
    for (let i = 0; i < b.length; i += 20) { const x = b.slice(i, i + 20); if (!C.car) return false; if (C.car.properties.writeWithoutResponse) await C.car.writeValueWithoutResponse(x); else await C.car.writeValueWithResponse(x); await dormir(30); }
    return true;
  }).catch(() => { corto("Se cortó la conexión con Roli."); return false; }));
}
/** Espera una línea que cumpla `ok` (o null si se corta o pasa el tiempo). */
const esperar = (ok, ms) => new Promise((r) => { const fin = (v) => { clearTimeout(t); oyentes.delete(f); r(v); }, f = (l) => { if (l === null) fin(null); else if (ok(l)) fin(l); }, t = setTimeout(() => fin(null), ms); oyentes.add(f); });

// ── Manejar con las flechas, como las del teclado de una computadora, y lo que ve Roli (25-dic-2026; Mauro probó una palanca y pidió volver «a un comando
// clásico de teclado de computadora»; «devolviendo valores en la pantalla en tiempo real para poder manejar Rolly a ciegas») ──
// El Bluetooth de Roli va para un lado por vez: mientras contesta no oye. Por eso `latir` pregunta de a UNA cosa y espera la respuesta antes de seguir; soltar y
// PARAR no esperan a nadie, y se repiten hasta que Roli dice que frenó. Con el programa nuevo va «manejar izq der» (curvas y velocidades; la respuesta trae los
// cm); con el de antes, las cuatro direcciones de siempre con «adelante 0.8». Los dos frenan solos en menos de un segundo si dejan de llegar órdenes.
const J = { x: 0, y: 0, on: false, desde: 0 }, MARCHAS = [["🐢 Tranqui", 115], ["🚶 Normal", 155], ["🐇 Rápido", 210]];
const D = { va: false, doc: null };   // el diagnóstico del medidor de batería
const V = { nuevo: null, late: false, pausa: 0, pedido: null, frena: null, marcha: 0, ritmo: O.RITMO, dir: "", vez: 0, bat: 0, movio: 0, ult: 0, fr: "", duda: false, pideBat: null, mudos: 0, ve: {} };
let mudo = null;
const NADA = { frente: null, izq: null, der: null, atras: null };
Object.assign(V.ve, NADA, { bateria: "" });
/** Manda una orden y espera su respuesta; lo que cumpla `calla` no ensucia el registro. */
async function pedir(linea, ok, ms, calla = ok) { mudo = calla; const antes = callar; callar = !!calla; const r = esperar((l) => ok.test(l), ms); enviar(linea); callar = antes; const l = await r; if (mudo === calla) mudo = null; return l; }
const avisar = (t, mal = false) => { const a = $("aviso"); if (a.textContent !== t) a.textContent = t; a.classList.toggle("mal", mal); };
const MIN_CM = 20;
function leer(l) {   // toda línea que diga un número lo lleva al tablero, la haya pedido quien la haya pedido
  let m; const v = V.ve;
  if ((m = /^m (\d+)( !)?$/.exec(l))) { v[V.dir === "atras" ? "atras" : "frente"] = +m[1]; if (J.on) choque(m[2] ? +m[1] : 0); }
  else if ((m = /^distancia: (\d+)/.exec(l))) v.frente = +m[1];
  else if ((m = /^atras: (\d+)/.exec(l))) v.atras = +m[1];
  else if (/^no veo nada/.test(l)) v[V.dir === "atras" ? "atras" : "frente"] = 0;
  else if ((m = /^izq=(\d+) frente=(\d+) der=(\d+)/.exec(l))) { v.izq = +m[1]; v.frente = +m[2]; v.der = +m[3]; }
  else if ((m = /^Bateria: ([\d.]+) V\s+\(aprox\. (-?\d+)%/.exec(l))) bateria(+m[1], +m[2]);
  else if ((m = /^OBSTACULO( ATRAS)? a (\d+)|^No avanzo: obstaculo a (\d+)/.exec(l))) { v[m[1] ? "atras" : "frente"] = +(m[2] || m[3]); if (J.on) choque(+(m[2] || m[3])); }
  else return;
  pintarVe();
}
function choque(cm) { const p = $("cruz"), ya = p.classList.contains("freno"); p.classList.toggle("freno", !!cm); if (cm) { avisar("✋ Frenó: hay algo a " + cm + " cm. Probá para otro lado.", true); if (!ya && navigator.vibrate) navigator.vibrate(80); } else if (ya) avisar(haciaDonde()); }
const nivel = (d) => (d && d < MIN_CM ? "cerca" : d && d < 50 ? "medio" : "lejos"), cm = (d) => (d == null ? "—" : d === 0 ? "libre" : d + " cm");
function pintarVe() {
  const v = V.ve, P = (a, r) => (150 + r * Math.sin(a * Math.PI / 180)).toFixed(1) + " " + (158 - r * Math.cos(a * Math.PI / 180)).toFixed(1);
  const gajo = (a, r, c) => '<path class="' + c + '" d="M150 158L' + P(a - 28, r) + "A" + r + " " + r + " 0 0 1 " + P(a + 28, r) + 'Z"/>';
  $("radar").innerHTML = [[-58, v.izq], [0, v.frente], [58, v.der]].map(([a, d]) => { const [x, y] = P(a, 96).split(" "); return gajo(a, 145, "fondo") + (d == null ? "" : gajo(a, d === 0 ? 145 : Math.max(24, Math.min(145, d * 1.45)), nivel(d))) + '<text x="' + x + '" y="' + y + '">' + cm(d) + "</text>"; }).join("") + '<circle class="yo" cx="150" cy="158" r="13"/>';
  $("dAtras").className = v.atras ? nivel(v.atras) : ""; $("dAtras").lastElementChild.textContent = cm(v.atras); $("dBat").lastElementChild.textContent = v.bateria || "—"; $("dBat").className = V.fr;
  $("radar").setAttribute("aria-label", "Lo que ve Roli: adelante " + cm(v.frente) + ", izquierda " + cm(v.izq) + ", derecha " + cm(v.der));
}
/** De las flechas (x a la derecha, y adelante, de -1 a 1) a la fuerza de cada rueda. A los costados gira en el lugar; en diagonal hace una curva, también marcha atrás. */
export function ruedas(x, y, tope) {
  const m = Math.min(1, Math.hypot(x, y)); if (m < 0.2) return [0, 0];
  const f = (k) => (k < 0.12 ? 0 : Math.round((80 + (tope - 80) * k) / 5) * 5);
  if (Math.abs(y) < Math.abs(x) * 0.4) { const g = f(m * 0.7) * Math.sign(x); return [g, -g]; }
  const s = Math.sign(y), a = f(m), k = Math.round(a * (1 - 0.6 * Math.abs(x) / Math.hypot(x, y)) / 5) * 5, b = k < 65 ? 0 : k;   // con menos de 65 el motor no arranca
  return x > 0 ? [s * a, s * b] : [s * b, s * a];
}
const rumbo = () => (Math.hypot(J.x, J.y) < 0.2 ? "" : Math.abs(J.y) >= Math.abs(J.x) * (V.nuevo ? 0.4 : 1) ? (J.y > 0 ? "adelante" : "atras") : J.x > 0 ? "derecha" : "izquierda");
const curva = () => V.nuevo && J.y && Math.abs(J.x) > Math.abs(J.y) * 0.35;
const haciaDonde = () => (rumbo() === "adelante" && curva() ? (J.x > 0 ? "↗ Curva a la derecha" : "↖ Curva a la izquierda") : rumbo() === "atras" && curva() ? (J.x > 0 ? "↘ Atrás y a la derecha" : "↙ Atrás y a la izquierda") : { "": "Mantené apretada una flecha. Al soltarla, Roli frena.", adelante: "⬆ Adelante", atras: "⬇ Para atrás", derecha: "↻ Gira a la derecha", izquierda: "↺ Gira a la izquierda" }[rumbo()]);
// ── La batería (Mauro, 26-dic-2026: «que aparezca un cartel cuando lleguen estas franjas en la carga») ──
// Con los motores andando la tensión cae: se pregunta quieto, y una franja más baja se confirma con otra lectura antes de mostrar el cartel.
function bateria(volt, pct) {
  const v = V.ve; if (volt < 3) { v.bateria = "—"; return quitarCartel(); }   // sólo el USB: no hay pilas que medir
  v.bateria = pct + " %"; if (D.va) return; const f = O.franja(pct, V.fr), n = (x) => (x ? O.FRANJAS.findIndex((y) => y.id === x) : 9), baja = n(f) < n(V.fr);
  if (baja && !V.duda) { V.duda = true; V.bat = Date.now() - 41000; return; }   // se vuelve a preguntar en 4 s
  V.duda = false; if (f === V.fr) return; V.fr = f; if (baja) cartel(pct); else $("cartelBat").hidden = true;
}
function cartel(pct) { const f = O.FRANJAS.find((x) => x.id === V.fr), c = $("cartelBat"); c.className = "cartel " + f.id; c.innerHTML = '<span class="ic" aria-hidden="true">' + f.ic + "</span><div><b>" + esc(f.t) + " (" + pct + " %)</b><p>" + esc(f.d) + '</p></div><button type="button">Entendido</button><button type="button" data-a="medidor">🩺 Tienen carga: revisar el medidor</button>'; c.hidden = false; anotar("yo", "[cartel de batería: " + pct + " %]"); if (navigator.vibrate) navigator.vibrate(f.id === "cargar" ? 120 : [200, 100, 200]); }
function quitarCartel() { V.fr = ""; V.duda = false; $("cartelBat").hidden = true; }
$("cartelBat").addEventListener("click", (e) => { if (e.target.closest("button")) $("cartelBat").hidden = true; });
const tocaBat = (t) => t - V.bat > 45000 && (t - V.movio > 1500 || t - V.bat > 120000);
function pedirBat() { V.bat = Date.now(); return (V.pideBat = pedir("bateria", /^\((Medila|Falta)/, 900, /^(Bateria|No tengo medidor|\()/).finally(() => { V.pideBat = null; })); }
// En «Manejar» la pide `latir`; en las otras solapas, este reloj, sólo si Roli está quieto y nadie le habló hace un rato.
setInterval(() => { const t = Date.now(); if (C.si && $("sJugar").hidden && !document.hidden && !D.va && !V.late && !S.corriendo && !C.grabando && !V.musica && !V.frena && !V.pideBat && !H.suena && t - V.ult > 3500 && t - V.movio > 6000 && tocaBat(t)) pedirBat(); }, 1000);
const quiereLatir = () => C.si && !D.va && !$("sJugar").hidden && !document.hidden && !S.corriendo && !C.grabando;
async function esNuevo() { for (let i = 0; V.nuevo === null && C.si && i < 3; i++) { const r = await pedir("manejar 0 0", /^m \d|^No se esa palabra/, 1200); if (r) V.nuevo = r[0] === "m"; } $("marchas").hidden = !V.nuevo; return V.nuevo; }
async function latir() {
  if (V.late) return; V.late = true;
  try {
    while (quiereLatir()) {
      const t = Date.now(); let r = "x";
      if (V.frena) await V.frena;
      else if (V.nuevo === null) { await dormir(500); if (!J.on && (await esNuevo()) === null && C.si) V.nuevo = false; if (V.nuevo === false) avisar("Roli tiene el programa de antes: anda en cuatro direcciones. Con el nuevo hace curvas (🔧 Preparar, paso 1)."); }
      else if (V.pedido) { const p = V.pedido; V.pedido = null; await p(); }
      else if (J.on && rumbo()) {
        const d = rumbo(), cambia = d !== V.dir || t - V.vez > 380; V.dir = d;
        if (V.nuevo) r = await pedir("manejar " + ruedas(J.x, J.y, MARCHAS[V.marcha][1]).join(" "), /^m \d/, 350);
        else if (cambia) { V.vez = t; r = await pedir(d + " 0.8", /^ok |^No avanzo/, 350); }
        else r = await pedir("distancia" + (d === "atras" ? " atras" : ""), /^distancia:|^atras:|^no (veo|hay)/, 350);
        if (!V.nuevo && cambia && r && r[0] === "o") choque(0);
      }
      else if (V.moviendo) { V.moviendo = false; frenar(); continue; }   // la bolita volvió al centro sin soltarla
      else if (t < V.pausa) { await dormir(150); continue; }
      else if (tocaBat(t)) r = await pedirBat();
      else { V.dir = V.dir === "atras" ? "" : "atras"; r = await pedir(V.dir ? "distancia atras" : "distancia", /^distancia:|^atras:|^no (veo|hay)/, 500); if (!J.on) await hasta(() => J.on || V.pedido, 250); }
      if (J.on && rumbo()) V.moviendo = true;
      V.mudos = r ? 0 : V.mudos + 1; if (V.mudos === 5) estado("Roli no contesta. Acercate, o apagalo y prendelo.", "mal"); else if (r && V.avisado && C.si) estado("Conectado con Roli.", "si"); V.avisado = V.mudos >= 5;
      await dormir(Math.max(5, 70 - (Date.now() - t)));
    }
  } finally { V.late = false; }
}
const hasta = async (f, ms) => { const t = Date.now() + ms; while (Date.now() < t && !f()) await dormir(20); };
/** Frenar: sale ya, sin esperar turno, y se repite hasta que Roli contesta (mientras Roli habla no oye). */
function frenar() { if (!C.si) return; V.moviendo = false; const f = (async () => { for (let i = 0; i < 4 && C.si; i++) if (await pedir("parar", /^ok parar/, 250)) break; })(); V.frena = f; f.finally(() => { if (V.frena === f) V.frena = null; }); return f; }
function mover(x, y) {
  const m = Math.max(1, Math.hypot(x, y)); J.x = x / m; J.y = y / m;
  if (!J.on) {
    if (!C.si) { estado("Primero tocá «Conectar».", "mal"); return false; }
    if (S.corriendo) { parar(); return false; }
    J.on = true; J.desde = Date.now(); V.pausa = 0; Object.assign(V.ve, { izq: null, der: null }); anotar("yo", "[empieza a manejar]"); latir();
  }
  if (!$("cruz").classList.contains("freno")) avisar(haciaDonde()); return true;
}
function soltar(frena = true) {
  if (!J.on) return; J.on = false; J.x = J.y = 0; teclas.clear(); $("cruz").classList.remove("freno"); pintarFlechas(); avisar(haciaDonde());
  if (frena) frenar(); anotar("yo", "[suelta a los " + ((Date.now() - J.desde) / 1000).toFixed(1) + " s]");
}
/** PARAR gana siempre: si Roli estaba grabando un programa, «parar» se guardaría como un paso, así que primero se cierra. */
function parar() { V.musica = null; soltar(false); V.pausa = 0; V.pedido = null; if (S.corriendo) S.corriendo.cancelado = "lo paraste"; if (!C.si) return; if (C.grabando) { C.grabando = false; enviar("fin"); } anotar("yo", "parar"); return frenar(); }
const teclas = new Set(), FLECHA = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const pintarFlechas = () => { for (const b of $("cruz").children) b.classList.toggle("on", teclas.has(b.dataset.tecla)); };
/** La música (Mauro, 25-dic-2026: una clave de candombe). Se le pasa a Roli como un programa y la toca él: así el Bluetooth no le mueve los tiempos. Si ya la tiene, arranca en el acto. */
const MUDO = /^(->|ok bocina|paso \d|ejecutando|programa terminado|Grabando|Cuando termines|Programa guardado)/;
async function musica(r = V.ritmo) {
  if (V.musica || J.on || !C.si) return false; const { pasos, error } = O.pasosDe(r); if (error) { avisar(error, true); return false; }
  const yo = V.musica = {}, sigue = () => V.musica === yo && C.si && !J.on && !document.hidden, clave = pasos.join(); let bien = true, dijo = "";
  anotar("yo", O.escribirRitmo(r));
  try {
    if (C.enRobot !== clave) {
      avisar("🥁 Le paso el ritmo a Roli…"); bien = !!(await pedir("programa", /^Grabando/, 1500, MUDO)); if (bien) C.grabando = true;
      for (const p of pasos) { if (!bien || !sigue()) break; bien = ((await pedir(p, /^paso \d+:/, 1500, MUDO)) || "").endsWith(": " + p); }
      if (C.grabando) { C.grabando = false; const f = await pedir("fin", /^Programa guardado/, 1500, MUDO); if (bien && f && f.includes(": " + pasos.length + " ")) C.enRobot = clave; else bien = false; }
      if (!bien) dijo = "Roli no entendió bien el ritmo. Acercate y probá otra vez.";
    }
    if (bien && sigue()) {
      avisar("🥁 Música. PARAR la corta."); let fin = false; const f = (l) => { if (l === null || /^programa terminado/.test(l)) fin = true; }; oyentes.add(f);
      bien = !!(await pedir("ejecutar " + O.VUELTAS, /^(ejecutando|->)/, 1500, MUDO)); mudo = MUDO; const hastaCuando = Date.now() + O.VUELTAS * 240000 / r.bpm + 2500;
      while (bien && !fin && sigue() && Date.now() < hastaCuando) await dormir(30); oyentes.delete(f); if (mudo === MUDO) mudo = null;
      if (!bien) dijo = "Roli no contestó. Probá otra vez."; else if (!sigue()) { bien = false; if (C.si && V.musica === yo) await frenar(); }
    } else bien = false;
  } finally { if (V.musica === yo) V.musica = null; }
  if (!J.on) avisar(dijo || haciaDonde(), !!dijo); return bien;
}
/** Guarda el ritmo en la base, como una lista más: lo reciben todos los aparatos. */
async function guardarRitmo(r) {
  if (!B.si) { $("cuenta").open = true; return ["Para guardarlo hay que entrar con la cuenta de la escuela (abajo). Mientras no cierres esta pantalla, queda éste.", true]; }
  const x = B.ritmo, u = B.ctx.user, d = O.docOrden({ nombre: "🥁 La música de Roli", para: "El ritmo de «Hacer música». Se cambia en Jugar.", nota: "Se cambió desde Jugar.", lineas: [O.escribirRitmo(r)], version: ((x && x.version) || 0) + 1, creado: x && x.creado }, { uid: u.uid, nombre: (B.ctx.persona && B.ctx.persona.nombre) || "" });
  try { const q = await Promise.race([B.I.setDoc(B.I.doc(B.I.db, "mandoOrdenes", "musica"), d).then(() => 1), dormir(6000)]); return [q ? "Guardado: es la música de Roli en todos los aparatos." : "Sin señal: se guarda cuando vuelva, si no cerrás esta pantalla."]; }
  catch (e) { return [e && e.code === "permission-denied" ? "Con esta cuenta no se puede guardar: lo guarda un adulto." : "No se pudo guardar: " + ((e && e.message) || e), true]; }
}
const HACER = {   // los botones de «Jugar»: esperan su turno entre dos preguntas y dicen en la pantalla qué pasó
  bocina: async () => { const r = await pedir("bocina 300", /^ok bocina/, 1300); if (!J.on) avisar(r ? "📣 Roli tocó la bocina. ¿No se oyó? Buscale su nota en 🔧 Preparar, paso 4." : "La bocina no contestó. Probá otra vez.", !r); },
  mirar: async () => { if (J.on) return; avisar("👀 Mirando a los lados…"); const r = await pedir("escanear", /^izq=/, 4500), v = V.ve; avisar(r ? (([m, d]) => "👀 Hay más lugar " + d + ".")([[v.izq || 999, "a la izquierda"], [v.frente || 999, "adelante"], [v.der || 999, "a la derecha"]].reduce((a, b) => (b[0] > a[0] ? b : a))) : "No contestó. Probá otra vez.", !r); },
  vuelta: async () => { if (J.on) return; avisar("↺ Media vuelta"); V.pausa = Date.now() + 2600; Object.assign(V.ve, NADA); await pedir("girar izq 180", /^ok girar/, 900); },
  musica: () => musica(),
  explora: async () => { if (J.on) return; avisar("🧭 Explora solo 20 segundos. PARAR lo frena."); V.pausa = Date.now() + 21000; Object.assign(V.ve, NADA); await pedir("explorar 20", /^Explorando/, 1200); },
};

// ── Ejecutar una lista y seguirla paso a paso ──
const S = { orden: null, corriendo: null, prueba: null, ordenes: [], vistas: new Map() };
const marca = { espera: "·", va: "▶", ya: "✓", fallo: "✖" };
function pintarPasos(P) {
  if (P.marcar) return P.marcar(P);
  const o = $("pasos"); o.hidden = !P.lineas.length;
  o.innerHTML = P.lineas.map((l, i) => '<li><button type="button" data-p="' + i + '" class="' + (P.paso === i ? "fallo" : P.est[i]) + '"><span class="m">' + (P.paso === i ? marca.fallo : marca[P.est[i]]) + "</span><span>" + esc(l) + "</span><small>" + esc(P.dijo[i] || "") + "</small></button></li>").join("");
}
/** Con `sec` ({ lineas, nombre, marcar }) corre la secuencia de «🧩 Programar»; sin nada, la lista escrita en «Órdenes». */
async function ejecutar(sec) {
  const { lineas, tandas, errores } = O.partir(sec ? sec.lineas : $("texto").value), er = $("errores"), dice = errores.map((e) => "Línea " + (e.n + 1) + " «" + e.texto + "»: " + e.por + ".").join(" ");
  if (!sec) { er.hidden = !errores.length; er.textContent = dice; } else if (errores.length) return { cancelado: dice, paso: errores[0].n };
  if (errores.length || !lineas.length || S.corriendo) return;
  if (!C.si) { estado("Primero tocá «Conectar».", "mal"); $("estado").scrollIntoView({ block: "center" }); return; }
  registro = []; t0 = Date.now();
  const o = !sec && S.orden && O.limpiar(S.orden.lineas).join("\n") === lineas.join("\n") ? S.orden : null;
  const P = S.prueba = S.corriendo = { ordenId: o ? o.id : "", nombre: sec ? sec.nombre : o ? o.nombre : (S.orden ? S.orden.nombre + " (cambiada)" : "Escrita a mano"), version: o ? o.version || 0 : 0, lineas, est: lineas.map(() => "espera"), dijo: [], paso: -1, motivos: [], resultado: "", cancelado: "", marcar: sec && sec.marcar };
  $("feedback").hidden = true; if (!sec) $("ejecutar").textContent = "■ Parar"; pintarPasos(P);
  if (V.pideBat) await V.pideBat;   // mientras Roli contesta no oye
  let ahora = -1; const decir = (l) => { if (l && ahora >= 0 && !/^(->|ok |paso )/.test(l)) { P.dijo[ahora] = l.slice(0, 60); pintarPasos(P); } }; oyentes.add(decir);
  const va = (n) => { if (ahora >= 0 && P.est[ahora] === "va") P.est[ahora] = "ya"; ahora = n; if (n >= 0) P.est[n] = "va"; pintarPasos(P); };
  for (const t of tandas) {
    if (P.cancelado) break;
    if (/^musica\b/.test(t.linea || "")) { va(t.n); if (!(await musica(O.leerRitmo(t.linea) || V.ritmo))) P.cancelado = P.cancelado || "se cortó la música"; continue; }
    if (t.tipo === "suelta") {
      va(t.n); const probar = /^ruedas probar/.test(t.linea), exp = /^explorar/.test(t.linea), r = esperar(probar ? (l) => /^(BIEN|MAL|DUDOSO|MUY CORTA)/.test(l) : exp ? () => false : () => true, probar ? 6000 : exp ? O.espera(t) : 2500);
      await enviar(t.linea); await r; if (!exp) await dormir(300); continue;
    }
    ahora = -1;
    let r = esperar((l) => /^Grabando/.test(l), 3000); C.grabando = true; await enviar("programa");
    if (!(await r)) { P.cancelado = P.cancelado || "Roli no contestó"; break; }
    for (const p of t.pasos) { if (P.cancelado) break; r = esperar((l) => /^paso \d+:/.test(l), 3000); await enviar(p.texto); if (!(await r)) P.cancelado = P.cancelado || "Roli no contestó"; }
    if (P.cancelado) break;
    r = esperar((l) => /^Programa guardado/.test(l), 3000); await enviar("fin"); C.grabando = false; await r;
    if (P.cancelado) break;
    let k = 0; const sigue = (l) => { if (l && /^-> /.test(l) && t.pasos[k]) va(t.pasos[k++].n); }; oyentes.add(sigue);
    r = esperar((l) => /^programa terminado/.test(l) || !!P.cancelado, O.espera(t)); await enviar("ejecutar"); const ok = await r; oyentes.delete(sigue);
    if (!ok && !P.cancelado) { P.cancelado = "no terminó a tiempo"; if (C.si) enviar("parar"); }
  }
  if (P.cancelado) { if (C.si && C.grabando) parar(); if (ahora >= 0) P.paso = ahora; anotar("yo", "[" + P.cancelado + "]"); } else va(-1);
  if (!P.cancelado) P.est = P.est.map(() => "ya");   // también programa, fin y ejecutar, que los maneja el teléfono
  await dormir(300); oyentes.delete(decir); S.corriendo = null; V.movio = Date.now(); $("ejecutar").textContent = "▶ Ejecutar"; pintarPasos(P); preguntar(); return P;
}

// ── ¿Funcionó? ──
function preguntar() {
  const P = S.prueba; $("feedback").hidden = false; $("feedback").dataset.de = P.marcar ? "programar" : "ordenes"; $("titFeedback").textContent = P.marcar ? "¿Hizo lo que pensabas?" : "¿Funcionó?"; $("queTocar").textContent = P.marcar ? "Tocá arriba el paso que salió distinto, cambiá UNA cosa y probá otra vez. ¿Qué pasó?" : "Tocá arriba el paso donde falló. ¿Qué pasó?"; $("nota").value = ""; $("guardar").disabled = true; $("msjGuardar").hidden = true; $("detalle").hidden = true;
  document.querySelectorAll("#caras .cara").forEach((b) => b.setAttribute("aria-pressed", "false")); if (P.cancelado) $("detalle").hidden = false; pintarMotivos();
}
function pintarMotivos() {
  const P = S.prueba; $("motivos").innerHTML = O.MOTIVOS.map(([id, t]) => '<button type="button" data-m="' + id + '" aria-pressed="' + P.motivos.includes(id) + '">' + t + "</button>").join("");
  const c = O.MOTIVOS.filter(([id, , cmd]) => cmd && P.motivos.includes(id));
  $("corregir").innerHTML = c.length ? '<p class="mut">Se puede corregir ahora, sin recargar el programa:</p><div class="chips">' + c.map(([, , cmd]) => '<button type="button" data-c="' + cmd + '">🔧 ' + cmd + "</button>").join("") + '<button type="button" data-c="calibrar guardar">💾 Que lo recuerde</button></div>' : "";
}
const armar = () => O.docPrueba({ ...S.prueba, nota: $("nota").value, registro: registro.join("\n") }, { uid: (B.ctx && B.ctx.user && B.ctx.user.uid) || "", nombre: (B.ctx && B.ctx.persona && B.ctx.persona.nombre) || "" });
const msj = (t, mal) => { const m = $("msjGuardar"); m.hidden = false; m.textContent = t; m.classList.toggle("mal", !!mal); };
async function guardar() {
  if (!B.si) { $("cuenta").open = true; return msj("Para guardarla hay que entrar con la cuenta de la escuela (abajo). O copiala para el chat.", true); }
  $("guardar").disabled = true; msj("Guardando…");
  try { const p = B.I.addDoc(B.I.collection(B.I.db, "mandoPruebas"), armar()); const r = await Promise.race([p.then(() => "ok"), dormir(6000).then(() => "tarda")]); msj(r === "ok" ? "Guardada. Ya la puede leer el chat." : "Sin señal: se guarda cuando vuelva, si no cerrás esta pantalla. También podés copiarla."); }
  catch (e) { $("guardar").disabled = false; msj(e && e.code === "permission-denied" ? "La base todavía no acepta pruebas: falta publicar las reglas nuevas. Copiala para el chat." : "No se pudo guardar: " + ((e && e.message) || e), true); }
}
async function copiar() { const t = O.textoPrueba(armar()); try { await navigator.clipboard.writeText(t); msj("Copiada. Pegala en el chat."); } catch (_) { const a = $("nota"); a.removeAttribute("maxlength"); a.value = t; a.select(); msj("Copiala de la caja de arriba."); } }

// ── La base: órdenes que se corrigen desde el chat (llegan en vivo) ──
const B = { si: false, I: null, ctx: null, soltar: null };
function pintarOrdenes() {
  const todas = [...S.ordenes, ...O.FABRICA.filter((f) => !S.ordenes.some((o) => o.id === f.base))];
  $("ordenes").innerHTML = todas.map((o) => { const v = S.vistas.get(o.id), nueva = v && o.version > v; return '<div class="orden"><b>' + esc(o.nombre) + (o.version ? ' <span class="mut">v' + o.version + "</span>" : "") + "</b>" + (o.para ? '<p class="mut">' + esc(o.para) + "</p>" : "") + (o.nota ? '<p class="' + (nueva ? "nueva" : "mut") + '">' + (nueva ? "🆕 " : "") + "Qué cambió: " + esc(o.nota) + "</p>" : "") + '<div class="btns"><button type="button" class="pri" data-ej="' + esc(o.id) + '">▶ Ejecutar</button><button type="button" data-ver="' + esc(o.id) + '">Ver las órdenes</button></div></div>'; }).join("");
}
const cual = (id) => [...S.ordenes, ...O.FABRICA].find((o) => o.id === id);
function solapa(s) { if (s !== "jugar") soltar(); for (const x of ["preparar", "jugar", "programar", "ordenes"]) { const T = x[0].toUpperCase() + x.slice(1); $("s" + T).hidden = x !== s; $("tab" + T).setAttribute("aria-selected", String(x === s)); } $("pararFijo").hidden = s === "jugar"; $("feedback").hidden = !(S.prueba && !S.corriendo && $("feedback").dataset.de === s); if (s === "programar") prog.enDireccion(); else if (/^#programar/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search); latir(); }
function traer(o) { $("aPasos").hidden = true; solapa("ordenes"); S.orden = o; $("texto").value = o.lineas.join("\n"); $("titPrograma").textContent = o.nombre; $("errores").hidden = true; $("secPrograma").scrollIntoView({ block: "start" }); }
async function base() {
  try {
    const [A, I] = await Promise.all([import("./acceso.js"), import("./firebase-init.js")]); B.I = I; B.ctx = A.ctx;
    A.abrir($("puerta"), ({ ficha }) => {
      I.getDocs(I.collection(I.db, "misiones")).then((s) => prog.escuela(s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((m) => m.activa !== false && (m.comandos || []).length).sort((a, b) => (a.orden || 0) - (b.orden || 0)).map((m) => ({ ...m, piensa: [(m.q7 || [])[0] && "7 años: " + m.q7[0], (m.q10 || [])[0] && "10 años: " + m.q10[0]].filter(Boolean).join(" · ") })))).catch(() => {});
      B.si = true; $("quien").textContent = ficha.nombre || "adentro"; $("puerta").innerHTML = '<button type="button" class="gear" id="salir">Salir</button>'; $("salir").onclick = A.salir;
      B.soltar = I.onSnapshot(I.collection(I.db, "mandoOrdenes"), (s) => {
        for (const o of S.ordenes) S.vistas.set(o.id, Math.max(S.vistas.get(o.id) || 0, 0) || o.version);
        S.ordenes = s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((o) => o.activa).sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
        const o = S.orden && S.ordenes.find((x) => x.id === S.orden.id);
        if (o && o.version > S.orden.version && !S.corriendo && $("texto").value.trim() === S.orden.lineas.join("\n")) { S.orden = o; $("texto").value = o.lineas.join("\n"); estado("Llegó la versión " + o.version + " de «" + o.nombre + "».", C.si ? "si" : ""); }
        B.ritmo = S.ordenes.find((x) => x.id === "musica"); const rit = B.ritmo && O.leerRitmo(B.ritmo.lineas[0]); if (rit && !O.pasosDe(rit).error && poner(rit)) V.ritmo = rit;
        pintarOrdenes();
      }, () => { S.ordenes = []; pintarOrdenes(); });
    }, () => { B.si = false; if (B.soltar) B.soltar(); B.soltar = null; $("quien").textContent = "sin entrar"; });
  } catch (_) { $("quien").textContent = "sin señal"; }
}

// ── Preparar a Roli (mando-3, 23-dic-2026; Mauro: «los pasos completos en un link en la ficha de hoy para configurar a roli y hacer las pruebas antes de armar el laberinto») ──
// Lo que se puede comprobar solo, se comprueba (conexión, programa cargado, tres BIEN); lo que hay que mirar con los ojos lo tilda la persona. Nada se guarda en el aparato.
const H = { ya: new Set(), bien: 0, version: "" };
const prepHecho = (id, si = true) => { if (si) H.ya.add(id); else H.ya.delete(id); pintarPrep(); };
function mirar(l) {
  if (/^(BIEN|MAL|DUDOSO|MUY CORTA)/.test(l)) { if (/^MUY/.test(l)) return; H.bien = /^BIEN/.test(l) ? H.bien + 1 : 0; prepHecho("ruedas", H.bien >= 3); }
  else if (/^calibracion guardada/.test(l)) prepHecho("guardar");
}
async function preguntarVersion() {   // con una orden corta que sólo sabe el programa nuevo: la ayuda es larga y por Bluetooth se le pierden pedazos (mando-11)
  if (!C.si) return void enviar(""); H.version = "Preguntando…"; pintarPrep(); V.nuevo = null; const r = await esNuevo();
  H.version = r ? "Sí, es el nuevo." : !C.si ? "" : r === false ? "Todavía tiene el anterior: volvé al paso 1." : "Roli no contestó. Acercate y preguntale otra vez."; if (r) H.ya.add("programa"); prepHecho("version", !!r);
}
// La bocina (mando-10; Mauro: «hacerla sonar lo más fuerte posible»): cada zumbador tiene una nota en la que suena fuerte. Se escuchan, se elige y queda en el robot.
const hz = (n) => (n ? "bocina 700 " + n : "bocina 700 0");
async function puedeNotas() { if (!C.si) { enviar(""); return false; } if (!(await esNuevo())) { H.nota = "Para esto hace falta el programa nuevo (paso 1)."; pintarPrep(); return false; } return true; }
async function nota(n) { if (H.suena || !(await puedeNotas())) return; H.suena = true; H.elegida = n; H.nota = "🔊 Suena la " + (O.NOTAS.indexOf(n) + 1); pintarPrep(); await pedir(hz(n), /^ok bocina/, 2000); H.nota = "Elegida: la " + (O.NOTAS.indexOf(n) + 1) + ". Si es la más fuerte, guardala."; H.suena = false; pintarPrep(); }
async function notas() { if (H.suena || !(await puedeNotas())) return; H.suena = true; for (const n of O.NOTAS) { if (!C.si) break; H.nota = "🔊 Suena la " + (O.NOTAS.indexOf(n) + 1); pintarPrep(); await pedir(hz(n), /^ok bocina/, 2000); await dormir(500); } H.suena = false; H.nota = "¿Cuál sonó más fuerte? Tocá su número para escucharla otra vez."; pintarPrep(); }
async function guardarNota() { if (H.suena || H.elegida == null || !C.si) return; const r = await pedir("bocina tono " + H.elegida, /^bocina en/, 2000, null); H.nota = r ? "Guardada: Roli ya la usa siempre, aunque se apague." : "No contestó. Probá otra vez."; prepHecho("bocina", !!r); }
// Cargar el programa por USB, sin el Arduino IDE (mando-6; cargador.js): sólo donde hay Web Serial (Chrome o Chromium de la laptop).
const USB = !!navigator.serial && !window.CasaNativa, U = { va: false, t: "", mal: false };
const FASES = { despertar: "Buscando a Roli…", grabar: "Cargando", comprobar: "Comprobando", arrancar: "Arrancando…" };
const decirUSB = (t, mal = false) => { U.t = t; U.mal = mal; const r = document.querySelector('[data-paso="programa"] .res'); if (r) { r.textContent = t; r.classList.toggle("mal", mal); } else pintarPrep(); };
async function cargarUSB() {
  if (U.va) return; let puerto;
  const K = await import("./cargador.js").catch(() => null); if (!K) return decirUSB("No se pudo abrir el cargador. Fijate si hay internet.", true);
  try { puerto = await navigator.serial.requestPort({ filters: K.PUERTOS }); } catch (e) { return decirUSB(/no port selected/i.test(e.message) ? "No se eligió ningún puerto. Si la lista estaba vacía, revisá el cable USB. Si Roli está enchufado y no aparece, abrí una terminal y escribí: sudo snap connect chromium:raw-usb" : "El navegador no dejó usar el USB: " + e.message, true); }
  U.va = true; H.ya.delete("programa"); U.t = "Buscando a Roli…"; U.mal = false; pintarPrep(); const aviso = (e) => { e.preventDefault(); e.returnValue = ""; }; addEventListener("beforeunload", aviso);
  try {
    const r = await fetch("firmware/roli_programa.json", { cache: "no-cache" }); if (!r.ok) throw Object.assign(new Error("No se pudo bajar el programa. Fijate si hay internet."), { propio: true });
    const dijo = await K.cargar(puerto, await K.leerPrograma(await r.json()), (f, x) => decirUSB(FASES[f] + (x ? " " + Math.round(x * 100) + " %" : "")));
    U.t = "Listo: programa cargado y comprobado." + (dijo ? " Roli contestó: «" + dijo + "»." : ""); U.va = false; prepHecho("programa");
  } catch (e) { U.va = false; U.t = e.propio ? e.message : "No se pudo cargar (" + e.message + "). Desenchufá y enchufá el USB, y probá otra vez."; U.mal = true; pintarPrep(); }
  removeEventListener("beforeunload", aviso);
}
function pintarPrep() {
  $("prep").innerHTML = O.PREP.map((p, i) => { const ya = H.ya.has(p.id), res = p.id === "programa" ? U.t : p.id === "version" ? H.version : p.id === "bocina" ? H.nota || "" : p.id === "ruedas" && H.bien ? "BIEN: " + Math.min(H.bien, 3) + " de 3" : "";
    return '<li class="' + (ya ? "ya" : "") + '" data-paso="' + p.id + '"><h3><span>' + (ya ? "✅" : i + 1 + ".") + "</span><span>" + p.t + "</span>" + (p.quien ? "<small>" + p.quien + "</small>" : "") + "</h3><ul>" + (USB && p.usb || p.li).map((x) => "<li>" + x.replace("roli_programa.ino", window.CasaNativa ? "está en Escuela → 📘 Hoy" : '<a href="firmware/roli_programa.ino" download>roli_programa.ino</a>') + "</li>").join("") + "</ul>"
      + (p.mal ? '<p class="mut">' + p.mal + "</p>" : "") + (res ? '<p class="res' + (/anterior|no contestó/.test(res) || (p.id === "programa" && U.mal) ? " mal" : "") + '" role="status">' + res + "</p>" : "")
      + '<div class="btns">' + (USB && p.usb ? '<button type="button" class="pri" data-a="usb"' + (U.va ? " disabled" : "") + ">🔌 Cargar por USB</button>" : "") + (p.b || []).map(([t, a]) => '<button type="button" class="pri" data-a="' + a + '">' + t + "</button>").join("") + (p.id === "bocina" ? O.NOTAS.map((n, i) => '<button type="button" data-nota="' + n + '" aria-pressed="' + (H.elegida === n) + '">' + (i + 1) + "</button>").join("") + (H.elegida != null ? '<button type="button" class="pri" data-a="nota-guardar">💾 Ésta es la más fuerte</button>' : "") : "") + (p.lista ? '<button type="button" class="pri" data-prep="' + p.lista + '">' + (p.id === "guardar" ? "💾 Guardar" : "▶ Probar") + "</button>" : "")
      + (p.tilde ? '<button type="button" data-ok="' + p.id + '" aria-pressed="' + ya + '">' + (ya ? "Desmarcar" : "✔ " + p.tilde) + "</button>" : "") + "</div></li>"; }).join("")
    + (O.PREP.every((p) => H.ya.has(p.id)) ? '<li class="ya"><h3><span>🎉</span><span>Roli está listo. ¡A armar el laberinto!</span></h3></li>' : "");
}

// ── 🩺 El medidor de batería (Mauro, 29-dic-2026: «haz un botón que nos pueda compartir el diagnóstico… para detectar por qué puede estar fallando esto») ──
// Con Roli quieto: ocho lecturas de «bateria», «medidor» si el programa lo sabe, e «info». Lo que quiere decir lo resuelve `medidorDice` (ordenes.js). Va al chat como una prueba más.
async function revisarMedidor() {
  if (D.va) return; solapa("preparar"); $("cartelBat").hidden = true; $("secMedidor").scrollIntoView({ block: "start" });
  if (!C.si) { estado("Primero tocá «Conectar».", "mal"); return $("estado").scrollIntoView({ block: "center" }); }
  if (S.corriendo) return decirMed("Roli está haciendo una lista. Esperá a que termine.", true);
  D.va = true; D.doc = null; $("medRes").hidden = true; $("medir").disabled = true; decirMed("Midiendo… Dejá a Roli quieto.");
  try {
    for (let i = 0; i < 40 && (V.late || V.pideBat); i++) await dormir(100);
    registro = []; t0 = Date.now(); let volts = [], medidor = null;
    for (let i = 0; i < 8 && C.si; i++) {
      decirMed("Midiendo… " + (i + 1) + " de 8. Dejá a Roli quieto."); V.bat = Date.now();
      await pedir("bateria", /^Bateria:|^No tengo medidor/, 1500, null); await dormir(900);
    }
    for (let i = 0; i < 3 && C.si && !medidor; i++) { const l = await pedir("medidor", /^medidor:|^No se esa palabra/, 1500, null); medidor = O.leerMedidor(l); await dormir(500); if (/^No se/.test(l || "")) break; }
    if (C.si) { await pedir("info", /^Roli \|/, 1500, null); await dormir(900); }
    volts = [...registro.join("\n").matchAll(/Bateria: ([\d.]+) V/g)].map((x) => +x[1]);   // las ocho y la de «info»
    const tester = parseFloat($("tester").value.replace(",", ".")) || 0, r = O.medidorDice({ volts, medidor, tester });
    const datos = [volts.length ? "volts: " + volts.join(" ") : "sin lecturas", medidor ? "a2 " + medidor.a2 + ", tirando " + medidor.tirando + ", placa " + medidor.placa + " mV" : "programa sin «medidor»", tester ? "tester " + tester + " V" : ""].filter(Boolean).join(" · ");
    D.doc = { nombre: "🩺 Medidor de batería", lineas: ["bateria", "medidor", "info"], resultado: r.id === "bien" ? "bien" : r.id === "mudo" ? "mal" : "medias", motivos: ["medidor-" + r.id], nota: r.t + " · " + datos, registro: registro.join("\n") };
    $("medRes").hidden = false; $("medRes").firstElementChild.innerHTML = "<h3>" + esc(r.t) + "</h3><p>" + esc(r.d) + "</p>" + (r.pasos.length ? "<ol>" + r.pasos.map((p) => "<li>" + esc(p) + "</li>").join("") + "</ol>" : "") + '<p class="mut">' + esc(datos) + "</p>" + (medidor || r.id === "mudo" ? "" : '<p class="mut">Con el programa nuevo cargado (paso 1) se ve además si el cable está suelto.</p>');
    decirMed(""); if (B.si) await mandarMed(); else decirMed("Para que lo lea el chat: tocá «Compartir», o entrá con la cuenta de la escuela (abajo) y tocá «Mandar al chat».");
  } catch (e) { decirMed("No se pudo terminar: " + ((e && e.message) || e), true); }
  D.va = false; $("medir").disabled = false; latir();
}
const decirMed = (t, mal = false) => { const m = $("medMsj"); m.hidden = !t; m.textContent = t; m.classList.toggle("mal", mal); };
const docMed = () => O.docPrueba({ ...D.doc, version: 0, paso: -1 }, { uid: (B.ctx && B.ctx.user && B.ctx.user.uid) || "", nombre: (B.ctx && B.ctx.persona && B.ctx.persona.nombre) || "" });
async function mandarMed() {
  if (!D.doc) return; if (D.doc.ya) return decirMed("Ya está mandado. En el chat decí: «mirá las pruebas de Roli».");
  if (!B.si) { $("cuenta").open = true; $("cuenta").scrollIntoView({ block: "center" }); return decirMed("Entrá con la cuenta de la escuela (abajo) y tocá otra vez, o usá «Compartir».", true); }
  const doc = D.doc; doc.ya = true;
  try { const q = await Promise.race([B.I.addDoc(B.I.collection(B.I.db, "mandoPruebas"), docMed()).then(() => 1), dormir(6000)]); decirMed(q ? "Mandado ✓. En el chat decí: «mirá las pruebas de Roli»." : "Sin señal: se manda cuando vuelva, si no cerrás esta pantalla."); }
  catch (e) { doc.ya = false; decirMed("No se pudo mandar (" + ((e && e.code) || e) + "). Usá «Compartir».", true); }
}
async function compartirMed() {
  if (!D.doc) return; const t = O.textoPrueba(docMed());
  try { if (navigator.share) return await navigator.share({ title: "Medidor de batería de Roli", text: t }); } catch (e) { if (e && e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(t); decirMed("Copiado. Pegalo en el chat."); } catch (_) { const a = $("medTexto"); a.hidden = false; a.value = t; a.focus(); a.select(); decirMed("Copiá el texto de abajo y pegalo en el chat."); }
}

// ── Arranque ──
$("conectar").onclick = conectar; $("parar").onclick = $("pararFijo").onclick = parar; $("ejecutar").onclick = () => (S.corriendo ? parar() : ejecutar()); $("guardar").onclick = guardar; $("copiar").onclick = copiar;
{ // Dos flechas a la vez hacen una curva (▲ + ▶), con los dedos o con el teclado.
  const tecla = () => { if (!teclas.size) return soltar(); let x = 0, y = 0; for (const t of teclas) { x += FLECHA[t][0]; y += FLECHA[t][1]; } if (!mover(x, y)) teclas.clear(); pintarFlechas(); };
  for (const b of $("cruz").children) {
    const t = b.dataset.tecla, suelta = () => { if (teclas.delete(t)) tecla(); };
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) {} teclas.add(t); tecla(); });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, suelta);
    b.addEventListener("contextmenu", (e) => e.preventDefault()); b.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });   // iPad: que no aparezca la lupa
    b.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); teclas.add(t); tecla(); } }); b.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") suelta(); }); b.addEventListener("blur", suelta);
  }
  const vale = (e) => !$("sJugar").hidden && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !e.ctrlKey && !e.altKey && !e.metaKey;
  addEventListener("keydown", (e) => { if (e.key === "Escape") parar(); else if (FLECHA[e.key] && vale(e)) { e.preventDefault(); if (!e.repeat) { teclas.add(e.key); tecla(); } } });
  addEventListener("keyup", (e) => { if (FLECHA[e.key] && teclas.delete(e.key)) tecla(); }); addEventListener("blur", () => soltar()); }
const pintarMarchas = () => { $("marchas").innerHTML = MARCHAS.map(([t], i) => '<button type="button" data-v="' + i + '" aria-pressed="' + (i === V.marcha) + '">' + t + "</button>").join(""); };
document.addEventListener("visibilitychange", () => { if (!document.hidden) latir(); else if (C.si) parar(); }); addEventListener("pagehide", () => { if (C.si) parar(); });
$("rapidas").innerHTML = [["🥁 Hacer música", "musica"], ["↺ Media vuelta", "vuelta"], ["🧭 Que explore solo", "explora"]].map(([t, q]) => '<button type="button" data-q="' + q + '">' + t + "</button>").join(""); pintarMarchas(); pintarVe();
const poner = editor($("ritmo"), { cambio: (r) => { V.ritmo = r; }, tocar: (r) => { if (!C.si) { estado("Primero tocá «Conectar».", "mal"); return $("estado").scrollIntoView({ block: "center" }); } if (V.musica) return parar(); V.pedido = () => musica(r); latir(); }, guardar: guardarRitmo }); poner(V.ritmo);
document.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (d.s) solapa(d.s);
  else if (d.q) { if (!C.si) estado("Primero tocá «Conectar».", "mal"); else V.pedido = HACER[d.q]; latir(); }
  else if (d.v) { V.marcha = Number(d.v); pintarMarchas(); }
  else if (d.nota) nota(Number(d.nota)); else if (d.a === "notas") notas(); else if (d.a === "nota-guardar") guardarNota();
  else if (d.a) { if (d.a === "conectar") { if (!C.si) conectar(); scrollTo({ top: 0 }); } else if (d.a === "version") preguntarVersion(); else if (d.a === "usb") cargarUSB(); else if (d.a === "medidor") revisarMedidor(); else if (d.a === "medidor-mandar") mandarMed(); else if (d.a === "medidor-compartir") compartirMed(); else solapa(d.a); }
  else if (d.ok) prepHecho(d.ok, !H.ya.has(d.ok));
  else if (d.prep) { const f = cual(d.prep), o = S.ordenes.find((q) => q.id === f.base) || f; if (!S.corriendo) { traer(o); $("aPasos").hidden = false; ejecutar(); } }
  else if (d.c && !S.corriendo) enviar(d.c);
  else if (d.ej || d.ver) { const o = cual(d.ej || d.ver); if (o && !S.corriendo) { S.vistas.set(o.id, o.version || 0); traer(o); pintarOrdenes(); if (d.ej) ejecutar(); } }
  else if (d.p != null && S.prueba && !S.corriendo) { const n = Number(d.p); S.prueba.paso = S.prueba.paso === n ? -1 : n; pintarPasos(S.prueba); }
  else if (d.r) { S.prueba.resultado = d.r; if (d.r === "bien") { S.prueba.paso = -1; S.prueba.motivos = []; pintarPasos(S.prueba); pintarMotivos(); } $("detalle").hidden = d.r === "bien"; $("guardar").disabled = false; document.querySelectorAll("#caras .cara").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }
  else if (d.m) { const m = S.prueba.motivos, i = m.indexOf(d.m); if (i < 0) m.push(d.m); else m.splice(i, 1); pintarMotivos(); }
});
$("una").onsubmit = (e) => { e.preventDefault(); const l = O.limpiar($("linea").value)[0]; if (!l) return; if (l === "parar") parar(); else if (/^(programa|fin)\b/.test(l)) estado("Para un programa usá «Escribir órdenes»."); else if (/^musica\b/.test(l) && C.si) { const { errores } = O.partir(l); if (errores.length) estado(errores[0].por, "mal"); else if (!S.corriendo) musica(O.leerRitmo(l) || V.ritmo); } else if (!S.corriendo) enviar(l); $("linea").value = ""; };
const hash0 = location.hash;
const prog = programar($("programar"), { parar, correr: (lineas, nombre, marcar) => ejecutar({ lineas, nombre, marcar }), eligio: (n) => { const P = S.prueba; if (P && P.marcar && !P.cancelado && P.resultado && P.resultado !== "bien" && n < P.lineas.length) P.paso = n; } });
solapa((/^#(preparar|ordenes|programar)/.exec(hash0) || [0, "jugar"])[1]); pintarPrep();
if (/\/fichas\.html/.test(document.referrer) && document.referrer.startsWith(location.origin)) { $("atras").href = document.referrer; $("atras").textContent = "← La ficha"; }
const h = /[#&]o=([^&]*)/.exec(hash0), hT = /[#&]t=([^&]*)/.exec(hash0); if (h) { try { if (/^#programar/.test(hash0)) prog.abrir(hT ? decodeURIComponent(hT[1]) : "", decodeURIComponent(h[1]).split("|")); else traer({ id: "", nombre: "De la ficha", version: 0, lineas: O.limpiar(decodeURIComponent(h[1]).split("|")).slice(0, O.TOPES.lineas) }); } catch (_) {} }
$("sello").textContent = VERSION + " · " + O.VERSION;
pintarOrdenes(); base();
// Bluefy guarda copias de la página: si la publicada es más nueva y todavía no se conectó, se abre ésa.
fetch("mando.html", { cache: "no-store" }).then((r) => (r.ok ? r.text() : "")).then((t) => { const n = Number((/mando\.js\?v=(\d+)/.exec(t) || [])[1]); if (n > Number(VERSION.split("-")[1]) && !C.si && !new URLSearchParams(location.search).has("v", String(n))) location.replace("mando.html?v=" + n + location.hash); }).catch(() => {});
