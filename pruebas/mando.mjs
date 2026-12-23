// pruebas/mando.mjs — mando.html de verdad (Chromium) hablando con el programa de Roli de verdad (sim_mando.cpp), por los dos caminos: Web Bluetooth y el puente
// de la APK. Uso: node pruebas/mando.mjs [carpeta para capturas]. Necesita playwright y g++. No toca la base (Firebase se bloquea).
import { createRequire } from "node:module"; import { spawn, execFileSync } from "node:child_process"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const { chromium } = createRequire(import.meta.url)("playwright"), aca = path.dirname(new URL(import.meta.url).pathname), raiz = path.join(aca, ".."), capturas = process.argv[2];
const bin = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "roli-")), "sim");
execFileSync("g++", ["-w", "-fpermissive", "-I" + aca, '-DSKETCH="' + path.join(raiz, "firmware/roli_programa.ino") + '"', path.join(aca, "sim_mando.cpp"), "-o", bin]);
const tipos = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const srv = http.createServer((q, r) => { const f = path.join(raiz, new URL(q.url, "http://x").pathname); if (!f.startsWith(path.resolve(raiz)) || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { "content-type": tipos[path.extname(f)] || "text/plain" }).end(fs.readFileSync(f)); }).listen(0);
await new Promise((r) => srv.once("listening", r)); const url = "http://localhost:" + srv.address().port + "/mando.html";
let mal = 0; const ok = (c, t) => { console.log((c ? "  ✓ " : "  ✖ ") + t); if (!c) mal++; }, dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await chromium.launch();
async function abrir(camino, velocidad, hash = "") {
  const p = await b.newPage({ viewport: { width: 412, height: 860 } }), roli = spawn(bin, { env: { ...process.env, VELOCIDAD: String(velocidad) } }), R = { p, roli, movs: [], recibido: "", errores: [] };
  p.setDefaultTimeout(8000); p.on("pageerror", (e) => R.errores.push(e.message)); await p.route(/gstatic|googleapis|github\.io/, (r) => r.abort());
  await p.exposeFunction("aRoli", (t) => { R.recibido += t; roli.stdin.write(t); });
  await p.addInitScript((c) => {
    if (c === "apk") window.CasaNativa = { mandoRoli: () => true, roliConectar: () => setTimeout(() => window.__roli("conectado", ""), 50), roliEnviar: (t) => window.aRoli(t), roliCortar: () => window.__roli("cortado", "Desconectado.") };
    if (c === "vieja") window.CasaNativa = { abreEscuela: () => true };
    if (c === "web") { const car = new EventTarget(); Object.assign(car, { properties: { writeWithoutResponse: true }, startNotifications: async () => {}, writeValueWithoutResponse: async (x) => { if (x.length > 20) throw new Error("paquete de más de 20"); await window.aRoli(new TextDecoder().decode(x)); } });
      window.__dato = (t) => car.oncharacteristicvaluechanged({ target: { value: new TextEncoder().encode(t) } });
      const disp = { gatt: { connected: true, connect: async () => ({ getPrimaryService: async () => ({ getCharacteristic: async () => car }) }), disconnect: () => disp.ongattserverdisconnected() } }; window.__disp = disp;
      Object.defineProperty(navigator, "bluetooth", { value: { requestDevice: async () => disp } }); }
  }, camino);
  let q = Promise.resolve(), resto = "";
  roli.stdout.on("data", (d) => { resto += d; const c = resto.lastIndexOf("\n"); if (c < 0) return; const ls = resto.slice(0, c + 1).split("\n").slice(0, -1); resto = resto.slice(c + 1); const t = ls.filter((l) => { if (/^@.$/.test(l)) { R.movs.push([Date.now(), l[1]]); return false; } return true; }).map((l) => l + "\r\n").join("");
    for (let i = 0; i < t.length; i += 20) { const x = t.slice(i, i + 20); q = q.then(() => p.evaluate(([c, x]) => (c === "web" ? window.__dato && window.__dato(x) : window.__roli("dato", x)), [camino, x]).catch(() => {})); } });
  await p.goto(url + hash); R.cerrar = async () => { roli.kill(); await p.close(); }; return R;
}
const LAB = ["proteccion 15", "programa", ..."adelante 4,girar izq 90,adelante 4,girar izq 90,adelante 4,girar der 90,adelante 4,girar der 90,adelante 4,girar izq 90,adelante 4,di puerta".split(","), "fin", "ejecutar", "girar izq 90", "adelante 1", "di meta"];

async function lista(camino) {   // una lista larga, de punta a punta
  const R = await abrir(camino, 8, "#o=" + encodeURIComponent(LAB.join("|"))), p = R.p;
  ok((await p.inputValue("#texto")).split("\n").length === LAB.length && R.recibido === "", camino + ": la lista de la ficha llega escrita y NO se ejecuta sola");
  await p.click("#conectar"); await p.waitForFunction(() => /Conectado/.test(document.getElementById("estado").textContent));
  await p.waitForFunction(() => /Soy Roli/.test(document.getElementById("consola").textContent)); await p.click("#ejecutar");
  await p.waitForSelector("#feedback:not([hidden])", { timeout: 30000 });
  const t = await p.textContent("#consola");
  ok((t.match(/programa terminado/g) || []).length === 2 && /\bmeta\b/.test(t) && !/Memoria llena/.test(t), camino + ": 15 pasos en dos tandas, sin llenar la memoria, hasta la meta");
  ok(R.movs.filter((m) => m[1] === "F").length === 7 && R.movs.filter((m) => "LR".includes(m[1])).length === 6, camino + ": Roli hizo los 7 tramos y los 6 giros");
  const cl = await p.$$eval("#pasos button", (x) => x.map((e) => e.className)), sm = await p.textContent("#pasos");
  if (!cl.every((c) => c === "ya") || !/OBST/.test(sm)) console.log(cl, sm);
  ok(cl.every((c) => c === "ya") && /OBSTACULO a 1\d cm/.test(sm), camino + ": cada paso queda marcado y dice por qué frenó");
  await p.click('[data-r=medias]'); await p.click('[data-p="5"]'); await p.click('[data-m="giro-menos"]'); await p.click('[data-c="calibrar giro mas"]'); await dormir(300);
  ok(/giro 9 ms por grado/.test(await p.textContent("#consola")), camino + ": la corrección se manda ahí mismo y Roli la toma sin recargar");
  await p.evaluate(() => { navigator.clipboard.writeText = async (x) => { window.__cp = x; }; }); await p.fill("#nota", "se quedó corto"); await p.click("#copiar"); const c = await p.evaluate(() => window.__cp);
  ok(/A MEDIAS/.test(c) && /línea 6: girar izq 90/.test(c) && /Giró de menos/.test(c) && /se quedó corto/.test(c) && /OBSTACULO/.test(c), camino + ": la prueba se copia para el chat con el paso, el motivo, la nota y el registro");
  await p.click("#guardar"); ok(/cuenta de la escuela/.test(await p.textContent("#msjGuardar")), camino + ": sin cuenta, dice qué falta para guardarla");
  ok(!R.errores.length, camino + ": sin errores " + R.errores.join(" / ")); if (capturas && camino === "apk") { await p.evaluate(() => document.querySelector("#cuenta").open = false); await p.screenshot({ path: path.join(capturas, "mando.png"), fullPage: true }); } await R.cerrar();
}
async function flechas() {   // a velocidad real: el freno de seguridad
  const R = await abrir("apk", 1), p = R.p; await p.click("#conectar"); await dormir(500);
  ok(await p.isVisible("#sJugar") && !(await p.isVisible("#sOrdenes")), "abre en Jugar, con las flechas a la vista"); if (capturas) await p.screenshot({ path: path.join(capturas, "jugar.png") });
  await p.hover("[data-mov=derecha]"); await p.mouse.down(); await dormir(1500); let m = R.movs.map((x) => x[1]).join("");
  ok(m === "R", "apretada: gira sin cortes (" + m + ")"); const t = Date.now(); await p.mouse.up(); await dormir(500);
  ok(R.movs.at(-1)[1] === "S" && R.movs.at(-1)[0] - t < 300, "al soltar frena en " + (R.movs.at(-1)[0] - t) + " ms");
  await p.hover("[data-mov=atras]"); await p.mouse.down(); await dormir(600); const c = Date.now(); await p.evaluate(() => window.CasaNativa.roliEnviar = () => {}); await dormir(1500);
  ok(R.movs.at(-1)[1] === "S" && R.movs.at(-1)[0] - c < 1000, "si se corta la conexión con la flecha apretada, Roli frena solo en " + (R.movs.at(-1)[0] - c) + " ms"); await p.mouse.up(); await R.cerrar();
}
async function frenos() {   // PARAR en cualquier momento
  const R = await abrir("web", 2, "#o=" + encodeURIComponent("girar der 360|esperar 5|girar der 360|di fin1")), p = R.p; await p.click("#conectar"); await dormir(400);
  await p.click("#ejecutar"); await p.waitForFunction(() => /paso 2/.test(document.getElementById("consola").textContent)); await p.click("#pararFijo"); await p.waitForSelector("#feedback:not([hidden])");
  await dormir(800); ok(!R.movs.length && /fin\nparar\n/.test(R.recibido) && !/paso \d+: parar/.test(await p.textContent("#consola")), "PARAR mientras se graba: cierra la grabación y no queda «parar» como paso");
  await p.click("#ejecutar"); await p.waitForFunction(() => /-> girar der/.test(document.getElementById("consola").textContent)); await dormir(200); await p.click("#pararFijo"); await dormir(1500);
  ok(R.movs.map((x) => x[1]).join("") === "RS", "PARAR andando: frena y no sigue con el resto"); ok((await p.$$(".fallo")).length === 1, "y marca el paso donde se paró");
  await p.click("#ejecutar"); await p.waitForFunction(() => /-> girar der/.test(document.getElementById("consola").textContent)); await p.evaluate(() => window.__disp.gatt.disconnect()); await p.waitForSelector("#feedback:not([hidden])");
  ok(/Se cortó/.test(await p.textContent("#estado")) && !(await p.$("#ejecutar:disabled")), "si se corta en el medio, lo dice y se puede volver a empezar"); await R.cerrar();
}
async function preparar() {   // los pasos antes de armar un recorrido
  const R = await abrir("apk", 4, "#preparar"), p = R.p; const li = (id) => p.getAttribute('[data-paso="' + id + '"]', "class");
  ok(await p.isVisible("#sPreparar") && (await p.$$("#prep > li")).length === 9 && R.recibido === "", "preparar: abre con los 9 pasos y no manda nada solo"); if (capturas) await p.screenshot({ path: path.join(capturas, "preparar.png"), fullPage: true });
  await p.click('[data-a=conectar]'); await dormir(500); ok(await li("conectar") === "ya", "preparar: al conectar, el paso se tilda solo");
  await p.click('[data-a=version]'); await p.waitForFunction(() => /es el nuevo/.test(document.getElementById("prep").textContent)); ok(await li("programa") === "ya" && !R.movs.length, "preparar: reconoce el programa nuevo sin moverlo");
  for (let i = 0; i < 3; i++) { await p.click('[data-prep=f-ruedas]'); await p.waitForSelector("#feedback:not([hidden])"); await p.click("#aPasos"); await p.evaluate(() => window.aRoli("girar der 90\n")); await dormir(500); }
  ok(await li("ruedas") === "ya", "preparar: tres BIEN seguidos tildan las ruedas");
  await p.click('[data-prep=f-giro]'); await p.waitForSelector("#feedback:not([hidden])", { timeout: 20000 }); ok(((await p.textContent("#consola")).match(/-> girar der 90/g) || []).length === 4 && (await p.$$eval("#pasos button", (x) => x.every((e) => e.className === "ya"))), "preparar: hace los cuatro giros"); await p.click("#aPasos"); await p.click('[data-ok=giro]');
  await p.click('[data-prep=f-guardar]'); await p.waitForSelector("#feedback:not([hidden])"); await p.click("#aPasos"); ok(await li("guardar") === "ya" && await li("giro") === "ya", "preparar: guardar lo confirma Roli");
  for (const x of ["flechas", "recto", "freno"]) await p.click('[data-ok=' + x + ']'); ok(/Roli está listo/.test(await p.textContent("#prep")) && !R.errores.length && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "preparar: con todo hecho, avisa que está listo"); if (capturas) await p.screenshot({ path: path.join(capturas, "preparar2.png") }); await R.cerrar();
  const V = await abrir("web", 4, "#preparar"); await V.p.click("#conectar"); await dormir(300); await V.p.evaluate(() => { const d = window.__dato; window.__dato = (t) => d(t.replace(/[pb]/g, "x")); }); await V.p.click('[data-a=version]'); await V.p.waitForFunction(() => /tiene el anterior/.test(document.getElementById("prep").textContent)); ok(true, "preparar: si tiene el programa anterior, lo dice"); await V.cerrar();
}
async function varios() {
  const V = await abrir("vieja", 1); await V.p.click("#conectar"); ok(/instalar la nueva/.test(await V.p.textContent("#estado")), "una APK de antes dice que hay que actualizarla"); await V.cerrar();
  const M = await abrir("web", 1, "#o=" + encodeURIComponent("volar 3|girar derecha noventa grados")); await M.p.click("#ejecutar"); ok(/no conoce la palabra «volar»/.test(await M.p.textContent("#errores")) && /más larga/.test(await M.p.textContent("#errores")), "una orden que no existe o no entra se avisa antes de mandarla");
  ok(await M.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && Object.keys(localStorage).length === 0), "entra en la pantalla y no guarda nada en el aparato"); await M.cerrar();
}
async function usb() {   // «Cargar por USB»: la página con un Arduino de mentira que habla lo mínimo de STK500 (el de verdad, con su cargador, en pruebas/usb/prueba.mjs)
  for (const placa of ["uno", "otra", "ninguna"]) {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 } }), errores = []; p.on("pageerror", (e) => errores.push(e.message)); await p.route(/gstatic|googleapis|github\.io/, (r) => r.abort());
    await p.addInitScript((placa) => { const mem = new Uint8Array(32768).fill(255); let dir = 0, c, baud; window.__mem = mem;
      const pt = { open: async (o) => { baud = o.baudRate; pt.readable = new ReadableStream({ start: (x) => { c = x; } }); pt.writable = new WritableStream({ write: (w) => { const d = (...x) => c.enqueue(Uint8Array.from([0x14, ...x, 0x10])); if (baud !== 115200) return;
        if (w[0] === 0x55) dir = (w[1] | (w[2] << 8)) * 2; if (w[0] === 0x64) mem.set(w.slice(4, 4 + w[2]), dir); if (w[0] === 0x74) d(...mem.slice(dir, dir + w[2])); else if (w[0] === 0x75) d(0x1e, placa === "uno" ? 0x95 : 0x98, placa === "uno" ? 0x0f : 0x01); else d(); } }); },
        close: async () => {}, setSignals: async (x) => { if (baud === 9600 && x.dataTerminalReady) setTimeout(() => c.enqueue(new TextEncoder().encode("Roli listo. NIVEL 6 MAPA 1\r\n")), 50); } };
      Object.defineProperty(navigator, "serial", { value: { requestPort: async () => { if (placa === "ninguna") throw new DOMException("Failed to execute 'requestPort' on 'Serial': No port selected by the user.", "NotFoundError"); return pt; } } }); }, placa);
    await p.goto(url + "#preparar"); await p.click("[data-a=usb]"); await p.waitForFunction(() => /Listo|no es un Arduino|ningún puerto/.test((document.querySelector('[data-paso="programa"] .res') || {}).textContent || ""), null, { timeout: 25000 });
    const t = await p.textContent('[data-paso="programa"] .res'), ya = await p.getAttribute('[data-paso="programa"]', "class") === "ya", n = await p.evaluate(() => window.__mem.filter((x) => x !== 255).length);
    ok(!errores.length && (placa === "uno" ? /comprobado/.test(t) && /NIVEL 6/.test(t) && ya && n > 25000 : !ya && n === 0), "usb, placa " + placa + ": " + t); if (capturas && placa === "uno") await p.screenshot({ path: path.join(capturas, "usb.png") }); await p.close();
  }
}
await Promise.all([usb(), lista("apk"), lista("web"), flechas(), frenos(), preparar(), varios()]);
await b.close(); srv.close(); console.log(mal ? mal + " FALLAS" : "TODO BIEN"); process.exit(mal ? 1 : 0);
