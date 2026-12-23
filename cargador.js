/* cargador.js — cargarle a Roli su programa por USB desde el navegador, sin el Arduino IDE. Sin DOM. Sello: cargador-1 (23-dic-2026).
   Mauro: que la app de la laptop sea «un interconectador entre la laptop y Roli». Usa Web Serial (Chrome/Chromium de escritorio; ni Firefox ni el teléfono) y habla
   STK500v1 con Optiboot, el cargador de fábrica del Arduino UNO (115200). Graba de a 128 bytes, LEE todo de vuelta y lo compara. No toca la EEPROM: la calibración
   guardada queda. Si se corta en el medio no se rompe nada: el cargador del Arduino no se pisa, y se vuelve a empezar.
   El programa ya compilado es firmware/roli_programa.json (lo arma `bash firmware/compilar.sh`; el banco comprueba que salga del .ino publicado). */
export const VERSION = "cargador-1";
export const PAGINA = 128, TOPE = 32256;
const FIRMA = [0x1e, 0x95, 0x0f];   // ATmega328P
export const PUERTOS = [0x1a86, 0x2341, 0x2a03, 0x0403, 0x10c4].map((usbVendorId) => ({ usbVendorId }));   // CH340 (el de Roli), Arduino, FTDI, CP210x
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const fallo = (t) => Object.assign(new Error(t), { propio: true });

/** El programa compilado, entero y comprobado: si llegó cortado o cambiado, no se carga. */
export async function leerPrograma(j) {
  const b = Uint8Array.from(atob(j.bin), (c) => c.charCodeAt(0));
  if (!b.length || b.length > TOPE || b.length !== j.bytes || hex(await crypto.subtle.digest("SHA-256", b)) !== j.sha) throw fallo("El programa no llegó entero. Tocá ⟳ Actualizar y probá otra vez.");
  return b;
}

class Linea {   // un puerto abierto, con lo que va llegando en una cola
  constructor(p) { this.p = p; this.q = []; this.vivo = true; }
  async abrir(baudios) { await this.p.open({ baudRate: baudios, bufferSize: 1024 }); this.vivo = true; this.q = []; this.r = this.p.readable.getReader(); this.bucle = this.leer(); this.w = this.p.writable.getWriter(); }
  async leer() { try { for (;;) { const { value, done } = await this.r.read(); if (done) break; this.q.push(...value); if (this.avisa) this.avisa(); } } catch (_) { /* se desconectó */ } this.vivo = false; if (this.avisa) this.avisa(); }
  async traer(n, ms) { const fin = Date.now() + ms; while (this.q.length < n) { const resta = fin - Date.now(); if (resta <= 0 || !this.vivo) return null; await new Promise((ok) => { const t = setTimeout(ok, resta); this.avisa = () => { clearTimeout(t); ok(); }; }); this.avisa = null; } return this.q.splice(0, n); }
  mandar(a) { return this.w.write(Uint8Array.from(a)); }
  async cerrar() { try { await this.r.cancel(); } catch (_) {} try { await this.bucle; this.r.releaseLock(); } catch (_) {} try { this.w.releaseLock(); } catch (_) {} try { await this.p.close(); } catch (_) {} }
}
const OK0 = 0x14, OK1 = 0x10, FIN = 0x20;
async function orden(L, bytes, espera = 0, ms = 1500) {
  await L.mandar([...bytes, FIN]); const r = await L.traer(espera + 2, ms);
  if (!r || r[0] !== OK0 || r[espera + 1] !== OK1) throw fallo(L.vivo ? "Roli dejó de contestar mientras se cargaba. Dejá el cable quieto y volvé a tocar «Cargar»: no se rompe nada." : "Se desconectó el cable USB. Volvé a enchufarlo y tocá «Cargar» otra vez: no se rompe nada.");
  return r.slice(1, 1 + espera);
}
async function despertar(L) {   // reinicia el Arduino (DTR) y saluda al cargador, que escucha sólo un ratito
  for (let v = 0; v < 4; v++) {
    await L.p.setSignals({ dataTerminalReady: false, requestToSend: false }); await dormir(250); await L.p.setSignals({ dataTerminalReady: true, requestToSend: true }); await dormir(60); L.q.length = 0;
    for (let i = 0; i < 6; i++) {
      await L.mandar([0x30, FIN]); const r = await L.traer(2, 200);
      if (r && r[0] === OK0 && r[1] === OK1) { await dormir(60); L.q.length = 0; return; }
      L.q.length = 0; if (!L.vivo) throw fallo("Se desconectó el cable USB.");
    }
  }
  throw fallo("El Arduino no contesta. Fijate que sea el puerto de Roli, que el cable USB sea de datos y que el Arduino IDE esté cerrado.");
}

/** Graba y comprueba. `avisar(fase, parte)`: fase «despertar», «grabar», «comprobar» o «arrancar»; parte de 0 a 1. Devuelve lo que dijo Roli al arrancar («» si no habló). */
export async function cargar(puerto, prog, avisar = () => {}) {
  if (!prog.length || prog.length > TOPE) throw fallo("El programa no entra en el Arduino.");
  const L = new Linea(puerto); avisar("despertar", 0);
  try { await L.abrir(115200); } catch (e) {
    throw fallo(/already open/i.test(e.message) ? "El puerto ya está abierto. Recargá la página." : "No pude abrir el puerto. Cerrá el Arduino IDE. Si sigue, en una terminal: sudo usermod -aG dialout $USER, y reiniciá la laptop.");
  }
  try {
    await despertar(L);
    const f = await orden(L, [0x75], 3); if (f.some((x, i) => x !== FIRMA[i])) throw fallo("Esta placa no es un Arduino UNO: no cargué nada.");
    await orden(L, [0x50]);
    const dir = (d) => orden(L, [0x55, (d >> 1) & 255, (d >> 9) & 255]);
    for (let d = 0; d < prog.length; d += PAGINA) { const t = Array(PAGINA).fill(0xff); prog.subarray(d, d + PAGINA).forEach((x, i) => { t[i] = x; }); await dir(d); await orden(L, [0x64, 0, PAGINA, 0x46, ...t]); avisar("grabar", Math.min(1, (d + PAGINA) / prog.length)); }
    for (let d = 0; d < prog.length; d += PAGINA) { await dir(d); const r = await orden(L, [0x74, 0, PAGINA, 0x46], PAGINA), t = prog.subarray(d, d + PAGINA); if (t.some((x, i) => x !== r[i])) throw fallo("Lo grabado no quedó igual. Volvé a tocar «Cargar»."); avisar("comprobar", Math.min(1, (d + PAGINA) / prog.length)); }
    await orden(L, [0x51]).catch(() => {});
  } finally { await L.cerrar(); }
  // Ahora habla el programa, a 9600: al abrir el puerto el Arduino se reinicia y saluda.
  avisar("arrancar", 0); const D = new Linea(puerto); let dijo = "";
  try { await D.abrir(9600); await D.p.setSignals({ dataTerminalReady: false, requestToSend: false }); await dormir(100); D.q.length = 0; await D.p.setSignals({ dataTerminalReady: true, requestToSend: true });
    const fin = Date.now() + 7000; while (Date.now() < fin && !/NIVEL \d+ MAPA \d+/.test(dijo)) { const b = await D.traer(1, Math.max(1, fin - Date.now())); if (!b) break; dijo += String.fromCharCode(...b, ...D.q.splice(0)); }
  } catch (_) { /* ya quedó grabado y comprobado: esto es sólo el saludo */ } finally { await D.cerrar(); }
  return (/Roli listo[^\r\n]*/.exec(dijo) || [""])[0];
}
