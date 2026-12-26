// ritmo.mjs — el ritmo que arma ordenes.js, tocado por el programa DE VERDAD en un UNO simulado: mide a cuánto de su lugar cae cada golpe. Uso: node pruebas/usb/ritmo.mjs (necesita lo mismo que prueba.mjs)
import { execFileSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { RITMOS, pasosDe } from "../../ordenes.js";
const R = new URL("../../", import.meta.url).pathname, W = fs.mkdtempSync(path.join(os.tmpdir(), "ritmo-")); let mal = 0;
execFileSync("gcc", ["-O2", "-w", R + "pruebas/usb/ritmo.c", "-o", W + "/ritmo", "-lsimavr", "-lelf", "-lm"]); fs.writeFileSync(W + "/p.bin", Buffer.from(JSON.parse(fs.readFileSync(R + "firmware/roli_programa.json")).bin, "base64"));
for (const r of [...RITMOS.map((x) => ({ bpm: 130, ...x })), { bpm: 100, ...RITMOS[2] }, { bpm: 150, ...RITMOS[1] }, { nombre: "golpes pegados", bpm: 130, golpes: [0, 1, 2, 3.6, 6, 7, 9, 12] }]) {
  const { pasos, error } = pasosDe(r); if (error) { console.log("✖ " + r.nombre + ": " + error); mal++; continue; }
  const g = execFileSync(W + "/ritmo", [W + "/p.bin", "14"], { input: ["programa", ...pasos, "fin", "ejecutar 2", ""].join("\n") }).toString().trim().split("\n").map((l) => Number(l.split(" ")[0])).filter((t) => t > 3000), n = r.golpes.length;
  const peor = Math.max(...g.map((t, i) => Math.abs(t - g[0] - ((i / n | 0) * 16 + r.golpes[i % n] - r.golpes[0]) * 15000 / r.bpm))), ok = g.length === 2 * n && peor < 6;   // en dos vueltas
  if (!ok) mal++;
  console.log((ok ? "✔ " : "✖ ") + r.nombre + " a " + r.bpm + ": " + g.length + " golpes, el peor a " + peor.toFixed(1) + " ms de su lugar");
}
fs.rmSync(W, { recursive: true }); console.log(mal ? mal + " FALLAS" : "TODO BIEN"); process.exit(mal ? 1 : 0);
