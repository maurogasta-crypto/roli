/* mando.js — manejar a Roli por Bluetooth, ver qué va pasando y anotar qué funcionó (mando.html). Sello: mando-9 (25-dic-2026: Bluefy en el iPad: los servicios van con el UUID entero, con el número «no entiende el pedido»; si Roli no aparece, el segundo intento muestra todos los aparatos).
   El módulo de Roli dice «HC-06» pero es BLE (servicio FFE0, característica FFE1): en Chrome se habla con Web Bluetooth y en la APK de Casa de Puntos, cuyo
   WebView no lo trae, con el puente CasaNativa.roli* (Roli.java). Una conexión por vez: la laptop o el teléfono, no los dos.
   SEGURIDAD: mientras se aprieta una flecha se manda «adelante 0.8» cada 0,4 s; si se corta la conexión, se suelta o se cambia de app, Roli frena solo en
   menos de un segundo. La base entra sólo para guardar pruebas y traer órdenes: sin cuenta o sin señal, se maneja igual. */
import * as O from "./ordenes.js";
export const VERSION = "mando-9";
const $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const FFE0 = "0000ffe0-0000-1000-8000-00805f9b34fb", FFE1 = "0000ffe1-0000-1000-8000-00805f9b34fb";   // enteros: Bluefy no acepta el número corto
const nat = window.CasaNativa && window.CasaNativa.mandoRoli ? window.CasaNativa : null;

// ── La conexión: dos caminos, la misma cara ──
const C = { si: false, car: null, disp: null, cola: Promise.resolve(), grabando: false };
let resto = "", oyentes = new Set(), registro = [], t0 = Date.now(), callar = false;
const estado = (t, cl = "") => { const e = $("estado"); e.textContent = t; e.className = "estado " + cl; $("conectar").textContent = C.si ? "Desconectar" : "Conectar"; };
function anotar(q, t) { const l = ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + (q === "yo" ? " > " : "   ") + t; registro.push(l); if (registro.length > 600) registro.splice(0, 200); const c = $("consola"); c.textContent = registro.slice(-200).join("\n"); c.scrollTop = c.scrollHeight; }
function llego(trozo) {
  resto += trozo; let i;
  while ((i = resto.search(/[\r\n]/)) >= 0) { const l = resto.slice(0, i).trim(); resto = resto.slice(i + 1); if (!l) continue; if (!(callar && /^ok /.test(l))) anotar("roli", l); for (const f of [...oyentes]) f(l); mirar(l); if (!/^(ok |->|paso )/.test(l)) burbuja(l); }
}
const burbuja = (t) => { const b = $("burbuja"); b.hidden = false; b.textContent = "🤖 " + t; };
function corto(t) { const antes = C.si; C.si = false; C.car = null; soltar(false); if (S.corriendo) S.corriendo.cancelado = "se cortó la conexión"; for (const f of [...oyentes]) f(null); estado(t, antes ? "mal" : ""); }
window.__roli = (tipo, texto) => {   // lo que cuenta el puente de la APK
  if (tipo === "dato") llego(texto);
  else if (tipo === "conectado") listo();
  else if (tipo === "cortado") corto(texto || "Se cortó la conexión con Roli.");
  else if (tipo === "estado") estado(texto);
  else if (tipo === "error") corto(texto);
};
function listo() { C.si = true; resto = ""; estado("Conectado con Roli.", "si"); anotar("roli", "[conectado]"); if (C.grabando) { C.grabando = false; enviar("fin"); } enviar("hola"); prepHecho("conectar"); }
async function conectar() {
  if (C.si) { parar(); await dormir(250); if (nat) nat.roliCortar(); else if (C.disp) C.disp.gatt.disconnect(); return; }
  if (nat) { estado("Buscando a Roli…"); nat.roliConectar(); return; }
  if (window.CasaNativa) return estado("Esta app es la de antes y no sabe hablar con Roli: hay que instalar la nueva encima (Casa de Puntos → 🎮 explica cómo).", "mal");
  // iPad y iPhone: ni Safari ni Chrome tienen Bluetooth (Apple no deja); sí la app de Casa de Puntos para iPad y el navegador Bluefy. El iPad dice «Macintosh».
  if (!navigator.bluetooth && (/iPad|iPhone/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))) return estado("En el iPad, ni Safari ni Chrome pueden usar el Bluetooth. Abrila con la app Casa de Puntos para iPad o con Bluefy (gratis en la App Store).", "mal");
  if (!navigator.bluetooth) return estado("Este navegador no puede usar el Bluetooth. En el teléfono, abrila en Chrome o en la app Casa de Puntos; en la laptop, con la app «Escuela y Puntos».", "mal");
  try {
    estado("Elegí «HC-06» en la lista."); C.disp = null;
    C.disp = await navigator.bluetooth.requestDevice(C.todos ? { acceptAllDevices: true, optionalServices: [FFE0] } : { filters: [{ services: [FFE0] }, { namePrefix: "HC-0" }, { namePrefix: "HM" }, { namePrefix: "BT0" }, { namePrefix: "JDY" }, { namePrefix: "Roli" }], optionalServices: [FFE0] });
    C.todos = false;
    C.disp.ongattserverdisconnected = () => corto("Se cortó la conexión con Roli. Tocá «Conectar».");
    estado("Conectando…");
    const g = await C.disp.gatt.connect(), s = await g.getPrimaryService(FFE0); C.car = await s.getCharacteristic(FFE1);
    await C.car.startNotifications(); const d = new TextDecoder();
    C.car.oncharacteristicvaluechanged = (e) => llego(d.decode(e.target.value, { stream: true }));
    listo();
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
  const t = linea.trim() + "\n"; if (!callar) anotar("yo", linea.trim());
  if (nat) { nat.roliEnviar(t); return Promise.resolve(true); }
  const b = new TextEncoder().encode(t);
  return (C.cola = C.cola.then(async () => {
    for (let i = 0; i < b.length; i += 20) { const x = b.slice(i, i + 20); if (!C.car) return false; if (C.car.properties.writeWithoutResponse) await C.car.writeValueWithoutResponse(x); else await C.car.writeValueWithResponse(x); await dormir(30); }
    return true;
  }).catch(() => { corto("Se cortó la conexión con Roli."); return false; }));
}
/** Espera una línea que cumpla `ok` (o null si se corta o pasa el tiempo). */
const esperar = (ok, ms) => new Promise((r) => { const fin = (v) => { clearTimeout(t); oyentes.delete(f); r(v); }, f = (l) => { if (l === null) fin(null); else if (ok(l)) fin(l); }, t = setTimeout(() => fin(null), ms); oyentes.add(f); });

// ── Manejar con las flechas ──
let dedo = null;
function apretar(m, b) {
  if (dedo) soltar(); if (!C.si) return void enviar("");
  if (S.corriendo) { parar(); return; }
  callar = true; anotar("yo", "[aprieta " + m + "]"); b.classList.add("on");
  const cada = () => enviar(m + " 0.8"); cada();
  dedo = { b, m, t: setInterval(cada, 400), desde: Date.now() };
  dedo.f = (l) => { if (l && /^No avanzo|^OBSTACULO/.test(l)) { clearInterval(dedo && dedo.t); } }; oyentes.add(dedo.f);
}
function soltar(frenar = true) {
  if (!dedo) return; const d = dedo; dedo = null; clearInterval(d.t); oyentes.delete(d.f); d.b.classList.remove("on");
  if (frenar) enviar("parar"); callar = false; anotar("yo", "[suelta " + d.m + " a los " + ((Date.now() - d.desde) / 1000).toFixed(1) + " s]");
}
/** PARAR gana siempre: si Roli estaba grabando un programa, «parar» se guardaría como un paso, así que primero se cierra. */
function parar() { soltar(false); if (S.corriendo) S.corriendo.cancelado = "lo paraste"; if (!C.si) return; if (C.grabando) { C.grabando = false; enviar("fin"); } enviar("parar"); }

// ── Ejecutar una lista y seguirla paso a paso ──
const S = { orden: null, corriendo: null, prueba: null, ordenes: [], vistas: new Map() };
const marca = { espera: "·", va: "▶", ya: "✓", fallo: "✖" };
function pintarPasos(P) {
  const o = $("pasos"); o.hidden = !P.lineas.length;
  o.innerHTML = P.lineas.map((l, i) => '<li><button type="button" data-p="' + i + '" class="' + (P.paso === i ? "fallo" : P.est[i]) + '"><span class="m">' + (P.paso === i ? marca.fallo : marca[P.est[i]]) + "</span><span>" + esc(l) + "</span><small>" + esc(P.dijo[i] || "") + "</small></button></li>").join("");
}
async function ejecutar() {
  const { lineas, tandas, errores } = O.partir($("texto").value), er = $("errores");
  er.hidden = !errores.length; er.textContent = errores.map((e) => "Línea " + (e.n + 1) + " «" + e.texto + "»: " + e.por + ".").join(" ");
  if (errores.length || !lineas.length || S.corriendo) return;
  if (!C.si) { estado("Primero tocá «Conectar».", "mal"); $("estado").scrollIntoView({ block: "center" }); return; }
  registro = []; t0 = Date.now();
  const o = S.orden && O.limpiar(S.orden.lineas).join("\n") === lineas.join("\n") ? S.orden : null;
  const P = S.prueba = S.corriendo = { ordenId: o ? o.id : "", nombre: o ? o.nombre : (S.orden ? S.orden.nombre + " (cambiada)" : "Escrita a mano"), version: o ? o.version || 0 : 0, lineas, est: lineas.map(() => "espera"), dijo: [], paso: -1, motivos: [], resultado: "", cancelado: "" };
  $("feedback").hidden = true; $("ejecutar").textContent = "■ Parar"; pintarPasos(P);
  let ahora = -1; const decir = (l) => { if (l && ahora >= 0 && !/^(->|ok |paso )/.test(l)) { P.dijo[ahora] = l.slice(0, 60); pintarPasos(P); } }; oyentes.add(decir);
  const va = (n) => { if (ahora >= 0 && P.est[ahora] === "va") P.est[ahora] = "ya"; ahora = n; if (n >= 0) P.est[n] = "va"; pintarPasos(P); };
  for (const t of tandas) {
    if (P.cancelado) break;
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
  await dormir(300); oyentes.delete(decir); S.corriendo = null; $("ejecutar").textContent = "▶ Ejecutar"; pintarPasos(P); preguntar();
}

// ── ¿Funcionó? ──
function preguntar() {
  const P = S.prueba; $("feedback").hidden = false; $("nota").value = ""; $("guardar").disabled = true; $("msjGuardar").hidden = true; $("detalle").hidden = true;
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
function solapa(s) { if (s !== "jugar") soltar(); for (const x of ["preparar", "jugar", "ordenes"]) { const T = x[0].toUpperCase() + x.slice(1); $("s" + T).hidden = x !== s; $("tab" + T).setAttribute("aria-selected", String(x === s)); } $("pararFijo").hidden = s === "jugar"; }
function traer(o) { $("aPasos").hidden = true; solapa("ordenes"); S.orden = o; $("texto").value = o.lineas.join("\n"); $("titPrograma").textContent = o.nombre; $("errores").hidden = true; $("secPrograma").scrollIntoView({ block: "start" }); }
async function base() {
  try {
    const [A, I] = await Promise.all([import("./acceso.js"), import("./firebase-init.js")]); B.I = I; B.ctx = A.ctx;
    A.abrir($("puerta"), ({ ficha }) => {
      B.si = true; $("quien").textContent = ficha.nombre || "adentro"; $("puerta").innerHTML = '<button type="button" class="gear" id="salir">Salir</button>'; $("salir").onclick = A.salir;
      B.soltar = I.onSnapshot(I.collection(I.db, "mandoOrdenes"), (s) => {
        for (const o of S.ordenes) S.vistas.set(o.id, Math.max(S.vistas.get(o.id) || 0, 0) || o.version);
        S.ordenes = s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((o) => o.activa).sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
        const o = S.orden && S.ordenes.find((x) => x.id === S.orden.id);
        if (o && o.version > S.orden.version && !S.corriendo && $("texto").value.trim() === S.orden.lineas.join("\n")) { S.orden = o; $("texto").value = o.lineas.join("\n"); estado("Llegó la versión " + o.version + " de «" + o.nombre + "».", C.si ? "si" : ""); }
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
async function preguntarVersion() {   // la ayuda del programa nuevo nombra «ruedas probar»; la del anterior, no
  if (!C.si) return void enviar(""); H.version = "Preguntando…"; pintarPrep();
  const r = esperar((l) => /ruedas probar/.test(l), 5000); enviar("ayuda"); const si = !!(await r);
  H.version = si ? "Sí, es el nuevo." : C.si ? "Todavía tiene el anterior: volvé al paso 1." : ""; if (si) H.ya.add("programa"); prepHecho("version", si);
}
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
  $("prep").innerHTML = O.PREP.map((p, i) => { const ya = H.ya.has(p.id), res = p.id === "programa" ? U.t : p.id === "version" ? H.version : p.id === "ruedas" && H.bien ? "BIEN: " + Math.min(H.bien, 3) + " de 3" : "";
    return '<li class="' + (ya ? "ya" : "") + '" data-paso="' + p.id + '"><h3><span>' + (ya ? "✅" : i + 1 + ".") + "</span><span>" + p.t + "</span>" + (p.quien ? "<small>" + p.quien + "</small>" : "") + "</h3><ul>" + (USB && p.usb || p.li).map((x) => "<li>" + x.replace("roli_programa.ino", window.CasaNativa ? "está en Escuela → 📘 Hoy" : '<a href="firmware/roli_programa.ino" download>roli_programa.ino</a>') + "</li>").join("") + "</ul>"
      + (p.mal ? '<p class="mut">' + p.mal + "</p>" : "") + (res ? '<p class="res' + (/anterior/.test(res) || (p.id === "programa" && U.mal) ? " mal" : "") + '" role="status">' + res + "</p>" : "")
      + '<div class="btns">' + (USB && p.usb ? '<button type="button" class="pri" data-a="usb"' + (U.va ? " disabled" : "") + ">🔌 Cargar por USB</button>" : "") + (p.b || []).map(([t, a]) => '<button type="button" class="pri" data-a="' + a + '">' + t + "</button>").join("") + (p.lista ? '<button type="button" class="pri" data-prep="' + p.lista + '">' + (p.id === "guardar" ? "💾 Guardar" : "▶ Probar") + "</button>" : "")
      + (p.tilde ? '<button type="button" data-ok="' + p.id + '" aria-pressed="' + ya + '">' + (ya ? "Desmarcar" : "✔ " + p.tilde) + "</button>" : "") + "</div></li>"; }).join("")
    + (O.PREP.every((p) => H.ya.has(p.id)) ? '<li class="ya"><h3><span>🎉</span><span>Roli está listo. ¡A armar el laberinto!</span></h3></li>' : "");
}

// ── Arranque ──
$("conectar").onclick = conectar; $("parar").onclick = $("pararFijo").onclick = parar; $("ejecutar").onclick = () => (S.corriendo ? parar() : ejecutar()); $("guardar").onclick = guardar; $("copiar").onclick = copiar;
document.querySelectorAll("[data-mov]").forEach((b) => {
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) {} apretar(b.dataset.mov, b); });
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => soltar());
  b.addEventListener("contextmenu", (e) => e.preventDefault());
  b.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); apretar(b.dataset.mov, b); } }); b.addEventListener("keyup", () => soltar()); b.addEventListener("blur", () => soltar());
});
document.addEventListener("visibilitychange", () => { if (document.hidden && C.si) parar(); }); addEventListener("pagehide", () => { if (C.si) parar(); });
$("rapidas").innerHTML = [["📣 Bocina", "bocina"], ["↺ Media vuelta", "girar izq 180"], ["🧭 Que explore solo", "explorar 20"], ["👀 ¿Qué ves?", "distancia"], ["🔋 Batería", "bateria"]].map(([t, c]) => '<button type="button" data-c="' + c + '">' + t + "</button>").join("");
document.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (d.s) solapa(d.s);
  else if (d.a) { if (d.a === "conectar") { if (!C.si) conectar(); scrollTo({ top: 0 }); } else if (d.a === "version") preguntarVersion(); else if (d.a === "usb") cargarUSB(); else solapa(d.a); }
  else if (d.ok) prepHecho(d.ok, !H.ya.has(d.ok));
  else if (d.prep) { const f = cual(d.prep), o = S.ordenes.find((q) => q.id === f.base) || f; if (!S.corriendo) { traer(o); $("aPasos").hidden = false; ejecutar(); } }
  else if (d.c && !S.corriendo) enviar(d.c);
  else if (d.ej || d.ver) { const o = cual(d.ej || d.ver); if (o && !S.corriendo) { S.vistas.set(o.id, o.version || 0); traer(o); pintarOrdenes(); if (d.ej) ejecutar(); } }
  else if (d.p != null && S.prueba && !S.corriendo) { const n = Number(d.p); S.prueba.paso = S.prueba.paso === n ? -1 : n; pintarPasos(S.prueba); }
  else if (d.r) { S.prueba.resultado = d.r; if (d.r === "bien") { S.prueba.paso = -1; S.prueba.motivos = []; pintarPasos(S.prueba); pintarMotivos(); } $("detalle").hidden = d.r === "bien"; $("guardar").disabled = false; document.querySelectorAll("#caras .cara").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }
  else if (d.m) { const m = S.prueba.motivos, i = m.indexOf(d.m); if (i < 0) m.push(d.m); else m.splice(i, 1); pintarMotivos(); }
});
$("una").onsubmit = (e) => { e.preventDefault(); const l = O.limpiar($("linea").value)[0]; if (!l) return; if (l === "parar") parar(); else if (/^(programa|fin)\b/.test(l)) estado("Para un programa usá «Escribir órdenes»."); else if (!S.corriendo) enviar(l); $("linea").value = ""; };
solapa((/^#(preparar|ordenes)/.exec(location.hash) || [0, "jugar"])[1]); pintarPrep();
if (/\/fichas\.html/.test(document.referrer) && document.referrer.startsWith(location.origin)) { $("atras").href = document.referrer; $("atras").textContent = "← La ficha"; }
const h = /[#&]o=([^&]*)/.exec(location.hash); if (h) { try { traer({ id: "", nombre: "De la ficha", version: 0, lineas: O.limpiar(decodeURIComponent(h[1]).split("|")).slice(0, O.TOPES.lineas) }); } catch (_) {} }
$("sello").textContent = VERSION + " · " + O.VERSION;
pintarOrdenes(); base();
