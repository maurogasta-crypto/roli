// prueba.mjs — cargador.js contra un Arduino UNO simulado con su cargador real: carga, comprueba y cortes. Uso: node pruebas/usb/prueba.mjs
// Necesita: apt-get install -y gcc gcc-avr avr-libc libsimavr-dev libelf-dev arduino-core-avr. Sin robot ni navegador.
import { spawn, execFileSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { cargar, leerPrograma, PAGINA } from "../../cargador.js";
const R = new URL("../../", import.meta.url).pathname, W = fs.mkdtempSync(path.join(os.tmpdir(), "uno-")), HEX = W + "/ob.hex";
const OB = "/usr/share/arduino/hardware/arduino/avr/bootloaders/optiboot/";   // el .hex que trae Debian sale de más de 512 bytes y no arranca el programa: se compila de su código, desde 0x7c00
execFileSync("avr-gcc", ["-Os", "-w", "-fno-inline-small-functions", "-fno-split-wide-types", "-mmcu=atmega328p", "-DF_CPU=16000000L", "-DLED_START_FLASHES=3", "-DBAUD_RATE=115200", OB + "optiboot.c", "-Wl,--section-start=.text=0x7c00", "-Wl,--section-start=.version=0x7ffe", "-Wl,--relax", "-nostartfiles", "-nostdlib", "-o", W + "/ob.elf"]);
execFileSync("avr-objcopy", ["-j", ".text", "-j", ".data", "-O", "ihex", W + "/ob.elf", HEX]);
execFileSync("gcc", ["-O2", "-w", R + "pruebas/usb/uno.c", "-o", W + "/uno", "-lsimavr", "-lelf", "-lm"]);
let mal = 0; const ok = (c, t) => { console.log((c ? "✔ " : "✖ ") + t); if (!c) mal++; };
// Un SerialPort como el del navegador, enchufado al simulador. `falla` corta el cable a los n bytes; `mudo` no contesta.
class Puerto {
  constructor({ falla = Infinity, mudo = false, volcado = "" } = {}) { Object.assign(this, { falla, mudo, van: 0, dtr: false }); this.h = spawn(W + "/uno", [HEX, volcado].filter(Boolean)); this.h.stdout.on("data", (d) => { if (this.c && !this.mudo) try { this.c.enqueue(new Uint8Array(d)); } catch (_) {} }); this.h.stdin.on("error", () => {}); }
  async open({ baudRate }) { if (this.abierto) throw new Error("The port is already open."); this.abierto = true; this.t(["B".charCodeAt(0), baudRate === 115200 ? 1 : 2]); this.readable = new ReadableStream({ start: (c) => { this.c = c; } });
    this.writable = new WritableStream({ write: (b) => { this.van += b.length; if (this.van > this.falla) { this.falla = Infinity; const c = this.c; this.c = null; c.error(new Error("The device has been lost.")); return; } for (let i = 0; i < b.length; i += 200) { const p = b.subarray(i, i + 200); this.t([68, p.length, ...p]); } } }); }
  t(a) { this.h.stdin.write(Uint8Array.from(a)); }
  async setSignals({ dataTerminalReady: d }) { if (d && !this.dtr) this.t([82]); this.dtr = d; }
  async close() { if (this.readable.locked || this.writable.locked) throw new Error("Cannot close: locked"); this.abierto = false; this.c = null; }
  fin() { return new Promise((r) => { this.h.on("exit", r); this.h.stdin.end(); }); }
}
const j = JSON.parse(fs.readFileSync(R + "firmware/roli_programa.json")), prog = await leerPrograma(j);
const bien = async () => { const vol = W + "/v.bin", p = new Puerto({ volcado: vol }), fases = []; const t = Date.now(), dijo = await cargar(p, prog, (f) => { if (fases.at(-1) !== f) fases.push(f); });
  ok(!p.abierto && fases.join() === "despertar,grabar,comprobar,arrancar", "graba, comprueba y suelta el puerto (" + ((Date.now() - t) / 1000).toFixed(1) + " s)"); ok(/^Roli listo\. NIVEL 6 MAPA 1/.test(dijo), "el programa arranca y saluda: " + dijo);
  await p.fin(); const v = fs.readFileSync(vol); ok(Buffer.compare(v.subarray(0, prog.length), Buffer.from(prog)) === 0, "la memoria quedó igual al programa, byte por byte"); };
const corte = async () => { const p = new Puerto({ falla: 9000 }); let e = ""; await cargar(p, prog).catch((x) => { e = x.message; }); ok(/desconectó el cable/.test(e) && !p.abierto, "si se corta el cable, lo dice: " + e); const d = await cargar(p, prog); ok(/Roli listo/.test(d), "y volviendo a tocar «Cargar» queda bien"); await p.fin(); };
const mudo = async () => { const p = new Puerto({ mudo: true }); let e = ""; await cargar(p, prog).catch((x) => { e = x.message; }); ok(/no contesta/.test(e) && !p.abierto, "puerto equivocado: " + e); await p.fin(); };
let e = ""; await leerPrograma({ ...j, bin: j.bin.slice(0, -400) }).catch((x) => { e = x.message; }); ok(/no llegó entero/.test(e), "un programa cortado no se carga");
const seguro = (f) => f().catch((x) => ok(false, f.name + ": " + x.stack)); await Promise.all([bien, corte, mudo].map(seguro));
fs.rmSync(W, { recursive: true }); console.log(mal ? mal + " FALLAS" : "TODO BIEN"); process.exit(mal ? 1 : 0);
