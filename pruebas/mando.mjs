// pruebas/mando.mjs — mando.html de verdad (Chromium) hablando con el programa de Roli de verdad (sim_mando.cpp), por los dos caminos: Web Bluetooth y el puente
// de la APK. Uso: node pruebas/mando.mjs [carpeta para capturas]. Necesita playwright y g++. No toca la base (Firebase se bloquea).
import { createRequire } from "node:module"; import { spawn, execFileSync } from "node:child_process"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const { chromium } = createRequire(import.meta.url)("playwright"), aca = path.dirname(new URL(import.meta.url).pathname), raiz = path.join(aca, ".."), capturas = process.argv[2];
const bin = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "roli-")), "sim");
const compilar = (ino, a) => execFileSync("g++", ["-w", "-fpermissive", "-I" + aca, '-DSKETCH="' + ino + '"', path.join(aca, "sim_mando.cpp"), "-o", a]);
const ino = path.join(raiz, "firmware/roli_programa.ino"); compilar(ino, bin);
// El programa de antes (sin «manejar»): lo que tiene un Roli que todavía no se recargó. Es el de ahora con esa palabra cambiada.
fs.writeFileSync(bin + "-antes.ino", fs.readFileSync(ino, "utf8").replaceAll('"manejar"', '"m4nejar"').replace("| manejar 110 80", "")); compilar(bin + "-antes.ino", bin + "-antes");
const tipos = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const srv = http.createServer((q, r) => { const f = path.join(raiz, new URL(q.url, "http://x").pathname); if (!f.startsWith(path.resolve(raiz)) || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { "content-type": tipos[path.extname(f)] || "text/plain" }).end(fs.readFileSync(f)); }).listen(0);
await new Promise((r) => srv.once("listening", r)); const url = "http://localhost:" + srv.address().port + "/mando.html";
let mal = 0; const ok = (c, t) => { console.log((c ? "  ✓ " : "  ✖ ") + t); if (!c) mal++; }, dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await chromium.launch();
async function abrir(camino, velocidad, hash = "", programa = bin, pantalla = { width: 412, height: 860 }) {
  const p = await b.newPage({ viewport: pantalla }), roli = spawn(programa, { env: { ...process.env, VELOCIDAD: String(velocidad) } }), R = { p, roli, movs: [], recibido: "", errores: [] };
  roli.stdin.on("error", () => {});   // al cerrar puede quedar una orden en camino
  p.setDefaultTimeout(8000); p.on("pageerror", (e) => R.errores.push(e.message)); await p.route(/gstatic|googleapis|github\.io/, (r) => r.abort());
  await p.exposeFunction("aRoli", (t) => { R.recibido += t; (R.horas ||= []).push([Date.now(), t]); roli.stdin.write(t); });
  await p.addInitScript((c) => {
    if (c === "apk") window.CasaNativa = { mandoRoli: () => true, roliConectar: () => setTimeout(() => window.__roli("conectado", ""), 50), roliEnviar: (t) => window.aRoli(t), roliCortar: () => window.__roli("cortado", "Desconectado.") };
    if (c === "vieja") window.CasaNativa = { abreEscuela: () => true };
    if (c === "web") { const car = new EventTarget(); Object.assign(car, { properties: { writeWithoutResponse: true }, startNotifications: async () => {}, writeValueWithoutResponse: async (x) => { if (x.length > 20) throw new Error("paquete de más de 20"); await window.aRoli(new TextDecoder().decode(x)); } });
      let avisa = false; car.startNotifications = async () => { avisa = true; };   // como Bluefy: sólo addEventListener, y el valor es un DataView
      window.__dato = (t) => { if (!avisa) return; const u = new TextEncoder().encode("##" + t); car.value = new DataView(u.buffer, 2); car.dispatchEvent(new Event("characteristicvaluechanged")); };
      const disp = Object.assign(new EventTarget(), { gatt: { connected: true, connect: async () => ({ getPrimaryService: async () => ({ getCharacteristic: async () => car }) }), disconnect: () => disp.dispatchEvent(new Event("gattserverdisconnected")) } }); window.__disp = disp;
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
const texto = (p, id) => p.textContent(id), hasta = (p, f, a) => p.waitForFunction(f, a, { timeout: 8000 });
const centro = async (p, t) => { const c = await (await p.$('[data-tecla="Arrow' + t + '"]')).boundingBox(); return [c.x + c.width / 2, c.y + c.height / 2]; };
const apretar = async (p, t) => { await p.mouse.move(...await centro(p, t)); await p.mouse.down(); };
async function flechas() {   // a velocidad real, con el programa nuevo
  const R = await abrir("web", 1, "", bin, { width: 834, height: 1112 }), p = R.p; await p.click("#conectar"); await p.waitForSelector("#marchas:not([hidden])");
  await hasta(p, () => /cm/.test(document.getElementById("radar").textContent) && /cm/.test(document.getElementById("dAtras").textContent) && /%/.test(document.getElementById("dBat").textContent)); ok(true, "flechas: quieto, muestra solo los cm de adelante y atrás y la batería");
  ok(!/distancia/.test(await texto(p, "#consola")) && !R.movs.length, "flechas: preguntar no llena el registro ni lo mueve");
  const ult = () => (R.recibido.match(/manejar (-?\d+) (-?\d+)\n/g) || []).at(-1).match(/-?\d+/g).map(Number);
  await apretar(p, "Down"); await dormir(700); let u = ult(); ok(u[0] < 0 && u[0] === u[1] && R.movs.at(-1)[1] === "M", "flechas: para abajo, marcha atrás " + u);
  let t; await p.mouse.up(); await apretar(p, "Right"); await dormir(350); u = ult(); ok(u[0] > 0 && u[1] === -u[0], "flechas: a la derecha, gira en el lugar " + u);
  await p.keyboard.down("ArrowUp"); await dormir(250); u = ult(); ok(u[0] > u[1] && u[1] >= 0, "flechas: dos flechas a la vez (▲ y ▶), una curva " + u); if (capturas) await p.screenshot({ path: path.join(capturas, "flechas-ipad.png") });
  const n = (R.recibido.match(/manejar/g) || []).length; await dormir(1000); const f = (R.recibido.match(/manejar/g) || []).length - n; ok(f >= 6 && f <= 16, "flechas: " + f + " órdenes por segundo, sin amontonarse");
  await p.mouse.up(); await hasta(p, () => /Frenó: hay algo a \d+ cm/.test(document.getElementById("aviso").textContent)); ok(R.movs.at(-1)[1] === "S", "flechas: hacia una pared frena y lo dice: " + await texto(p, "#aviso")); if (capturas) await p.screenshot({ path: path.join(capturas, "flechas-pared.png") });
  await p.keyboard.up("ArrowUp"); await apretar(p, "Down"); await dormir(600); ok(R.movs.at(-1)[1] === "M", "flechas: y puede salir para atrás");
  t = Date.now(); await p.mouse.up(); await dormir(500); ok(R.movs.at(-1)[1] === "S" && R.movs.at(-1)[0] - t < 300, "flechas: al soltar frena en " + (R.movs.at(-1)[0] - t) + " ms");
  await p.click("[data-q=bocina]"); await hasta(p, () => /tocó la bocina/.test(document.getElementById("aviso").textContent)); await p.click("[data-q=mirar]"); await hasta(p, () => /más lugar/.test(document.getElementById("aviso").textContent)); ok((await texto(p, "#radar")).match(/cm|libre/g).length === 3, "botones: la bocina confirma y mirar llena los tres lados");
  await p.click('[data-v="2"]'); const kt = Date.now(); await p.keyboard.down("ArrowUp"); while (ult()[0] !== 210 && Date.now() - kt < 2000) await dormir(10); await dormir(100); u = ult(); await p.keyboard.down("ArrowLeft"); await dormir(300); const w = ult(); await p.keyboard.up("ArrowLeft"); await p.keyboard.up("ArrowUp"); await dormir(400);
  ok(u[0] === 210 && w[0] < w[1] && R.movs.at(-1)[1] === "S", "teclado: rápido " + u + ", curva " + w + " y frena");
  await apretar(p, "Down"); await dormir(400); const q = Date.now(); await p.evaluate(() => { window.aRoli = () => {}; }); await dormir(1300); ok(R.movs.at(-1)[1] === "S" && R.movs.at(-1)[0] - q < 900, "flechas: si se corta la conexión, frena solo en " + (R.movs.at(-1)[0] - q) + " ms"); await p.mouse.up();
  ok(!R.errores.length, "flechas: sin errores " + R.errores.join(" / ")); await R.cerrar();
}
async function perdidas() {   // Roli no oye mientras habla: se pierde la mitad de lo que se le manda, también «parar»
  const R = await abrir("web", 1), p = R.p; await p.click("#conectar"); await p.waitForSelector("#marchas:not([hidden])"); await p.evaluate(() => { const f = window.aRoli; let n = 0; window.aRoli = (t) => (/parar/.test(t) && n++ < 2 ? null : f(t)); });
  await apretar(p, "Down"); await dormir(500); const t = Date.now(); await p.mouse.up(); await dormir(1100);
  ok(R.movs.at(-1)[1] === "S" && R.movs.at(-1)[0] - t < 800 && /ok parar/.test(R.recibido) === false && (R.recibido.match(/parar/g) || []).length >= 1, "si «parar» se pierde dos veces, lo repite hasta que frena (" + (R.movs.at(-1)[0] - t) + " ms)"); await R.cerrar();
}
async function antes() {   // las mismas flechas con el programa que Roli ya tenía: cuatro direcciones
  const R = await abrir("apk", 1, "", bin + "-antes"), p = R.p; await p.click("#conectar"); await hasta(p, () => /programa de antes/.test(document.getElementById("aviso").textContent));
  ok(await p.isHidden("#marchas") && await p.isHidden("#burbuja") || !/No se esa/.test(await texto(p, "#burbuja")), "programa de antes: lo dice, sin mensajes raros");
  await apretar(p, "Right"); await dormir(1500); let m = R.movs.map((x) => x[1]).join(""); ok(m === "R", "programa de antes: gira sin cortes (" + m + ")");
  await p.mouse.up(); await apretar(p, "Down"); await dormir(900); ok(R.movs.map((x) => x[1]).join("") === "RSB" && R.movs.at(-1)[1] === "B", "programa de antes: cambia de dirección"); ok(/cm/.test(await texto(p, "#dAtras")), "programa de antes: también muestra los cm andando"); if (capturas) await p.screenshot({ path: path.join(capturas, "flechas-celular.png"), fullPage: true });
  const t = Date.now(); await p.mouse.up(); await dormir(500); ok(R.movs.at(-1)[1] === "S" && R.movs.at(-1)[0] - t < 350, "programa de antes: al soltar frena en " + (R.movs.at(-1)[0] - t) + " ms");
  ok(!R.errores.length && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "programa de antes: sin errores y entra en el teléfono"); await R.cerrar();
}
async function sordo() {   // las respuestas no llegan: lo dice y se puede manejar igual
  const R = await abrir("web", 1), p = R.p; await p.evaluate(() => { window.__dato = () => {}; }); await p.click("#conectar"); await p.waitForFunction(() => /no me llegan las respuestas/.test(document.getElementById("estado").textContent), null, { timeout: 12000 });
  await apretar(p, "Down"); await dormir(700); await p.mouse.up(); await dormir(500); ok(R.movs.map((x) => x[1]).join("") === "BS", "si no llegan las respuestas, lo dice y se maneja igual"); await R.cerrar();
}
async function musica() {   // se le pasa el ritmo una vez y lo toca Roli solo; se cambia en la pantallita
  const R = await abrir("web", 1, "", bin, { width: 834, height: 1112 }), p = R.p, aviso = (re) => p.waitForFunction((s) => new RegExp(s).test(document.getElementById("aviso").textContent), re, { timeout: 15000 }), va = () => R.recibido; await p.click("#conectar"); await p.waitForSelector("#marchas:not([hidden])");
  await p.click("[data-q=musica]"); await aviso("PARAR la corta"); await dormir(300); const n = va().length; await dormir(1500); ok(/programa\nbocina 70\nesperar 0\.\d{4}\n[\s\S]*fin\nejecutar 4\n$/.test(va()) && va().length === n, "música: se la pasa entera y mientras toca no le habla");
  await aviso("Mantené apretada"); ok(/programa terminado/.test(await texto(p, "#consola")) === false && /musica 130 0 2\.92/.test(await texto(p, "#consola")), "música: termina sola y no llena el registro");
  let k = va().length; await p.click("[data-q=musica]"); await aviso("PARAR la corta"); await dormir(300); ok(!/programa/.test(va().slice(k)) && /ejecutar 4/.test(va().slice(k)), "música: la segunda vez arranca en el acto"); await p.click("#parar"); await dormir(700); k = va().length; await dormir(700); ok(/parar/.test(va()) && /distancia/.test(va().slice(k)), "música: PARAR la corta y las medidas siguen");
  await p.click(".ritmo summary"); await p.click("[data-molde='2']"); ok(await p.$$eval("#rPista button", (x) => x.length) === 6, "ritmo: un molde pone sus golpes");
  const b = await (await p.$('#rPista [data-g="1"]')).boundingBox(), P = await (await p.$("#rPista")).boundingBox(); await p.mouse.move(b.x + 22, b.y + 22); await p.mouse.down(); await p.mouse.move(b.x + 22 + P.width / 16, b.y + 22, { steps: 5 }); await p.mouse.up(); ok(/Golpe 2: \d+ ms adelantado/.test(await texto(p, "#rCual")), "ritmo: un golpe se arrastra: " + await texto(p, "#rCual"));
  await p.click("[data-r1=despues]"); await p.click("[data-r1=quitar]"); ok(await p.$$eval("#rPista button", (x) => x.length) === 5, "ritmo: se quita"); await p.mouse.click(P.x + P.width * 4 / 16, P.y + 10); ok(/Golpe 2: justo/.test(await texto(p, "#rCual")), "ritmo: se agrega tocando un lugar vacío");
  await p.fill("#rBpm", "110"); k = va().length; await p.click("[data-r1=roli]"); await aviso("PARAR la corta"); ok(/programa/.test(va().slice(k)) && /110 por minuto/.test(await texto(p, "#ritmo")), "ritmo: el cambio va a Roli"); if (capturas) await (await p.$("#sJugar")).screenshot({ path: path.join(capturas, "ritmo.png") }); await p.keyboard.press("Escape");
  await p.click("[data-r1=aca]"); await p.click("[data-r1=dedo]"); await (await p.$("#rPad")).scrollIntoViewIfNeeded(); const c = await (await p.$("#rPad")).boundingBox(); await p.mouse.move(c.x + 50, c.y + 50); for (const g of [0, 337, 351, 448, 254, 456]) { await dormir(Math.max(0, g - 8)); await p.mouse.down(); await p.mouse.up(); } if (capturas) await p.screenshot({ path: path.join(capturas, "ritmo-dedo.png") });
  await p.click("[data-r1=listo]"); ok(/Así lo tocaste/.test(await texto(p, "#rMsj")) && await p.$$eval("#rPista button", (x) => x.length) === 5, "ritmo: tocado con el dedo, " + await texto(p, "#rBpmN")); await p.click("[data-r1=guardar]"); await hasta(p, () => /cuenta de la escuela/.test(document.getElementById("rMsj").textContent)); ok(true, "ritmo: sin cuenta, dice qué falta para guardarlo");
  await p.click("#tabOrdenes"); k = va().length; await p.fill("#linea", "Música 120 0 4 8 12"); await p.press("#linea", "Enter"); await dormir(1500); ok(/ejecutar 4/.test(va().slice(k)) && !/No se esa/.test(await texto(p, "#consola")), "música: también escribiéndola con sus golpes");
  await p.setViewportSize({ width: 360, height: 740 }); await p.click("#tabJugar"); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "ritmo: entra en el teléfono"); if (capturas) await (await p.$(".ritmo")).screenshot({ path: path.join(capturas, "ritmo-tel.png") });
  ok(!R.errores.length, "música: sin errores " + R.errores.join(" / ")); await R.cerrar();
}
async function bocina() {   // buscar la nota más fuerte y guardarla
  const R = await abrir("web", 3, "#preparar"), p = R.p; await p.click("#conectar"); await dormir(400); await p.click("[data-a=notas]"); await hasta(p, () => /Cuál sonó/.test(document.getElementById("prep").textContent)); ok((R.recibido.match(/bocina 700/g) || []).length === 8, "bocina: suenan las ocho notas");
  await p.click('[data-nota="0"]'); await p.waitForSelector("[data-a=nota-guardar]"); await hasta(p, () => /Elegida: la 1/.test(document.getElementById("prep").textContent)); if (capturas) await (await p.$('[data-paso=bocina]')).screenshot({ path: path.join(capturas, "bocina.png") }); await p.click("[data-a=nota-guardar]"); await hasta(p, () => /Guardada/.test(document.getElementById("prep").textContent)); ok(/bocina tono 0\n/.test(R.recibido) && await p.getAttribute('[data-paso="bocina"]', "class") === "ya", "bocina: la elegida queda guardada en el robot"); await R.cerrar();
}
async function frenos() {   // PARAR en cualquier momento
  const R = await abrir("web", 2, "#o=" + encodeURIComponent("girar der 360|esperar 5|girar der 360|di fin1")), p = R.p; await p.click("#conectar"); await dormir(400);
  await p.click("#ejecutar"); await p.waitForFunction(() => /paso 2/.test(document.getElementById("consola").textContent)); await p.click("#pararFijo"); await p.waitForSelector("#feedback:not([hidden])");
  await dormir(800); ok(!R.movs.length && /fin\n+parar\n/.test(R.recibido) && !/paso \d+: parar/.test(await p.textContent("#consola")), "PARAR mientras se graba: cierra la grabación y no queda «parar» como paso");
  await p.click("#ejecutar"); await p.waitForFunction(() => /-> girar der/.test(document.getElementById("consola").textContent)); await dormir(200); await p.click("#pararFijo"); await dormir(1500);
  ok(R.movs.map((x) => x[1]).join("") === "RS", "PARAR andando: frena y no sigue con el resto"); ok((await p.$$(".fallo")).length === 1, "y marca el paso donde se paró");
  await p.click("#ejecutar"); await p.waitForFunction(() => /-> girar der/.test(document.getElementById("consola").textContent)); await p.evaluate(() => window.__disp.gatt.disconnect()); await p.waitForSelector("#feedback:not([hidden])");
  ok(/Se cortó/.test(await p.textContent("#estado")) && !(await p.$("#ejecutar:disabled")), "si se corta en el medio, lo dice y se puede volver a empezar"); await R.cerrar();
}
async function preparar() {   // los pasos antes de armar un recorrido
  const R = await abrir("apk", 4, "#preparar"), p = R.p; const li = (id) => p.getAttribute('[data-paso="' + id + '"]', "class");
  ok(await p.isVisible("#sPreparar") && (await p.$$("#prep > li")).length === 10 && R.recibido === "", "preparar: abre con los 10 pasos y no manda nada solo"); if (capturas) await p.screenshot({ path: path.join(capturas, "preparar.png"), fullPage: true });
  await p.click('[data-a=conectar]'); await dormir(500); ok(await li("conectar") === "ya", "preparar: al conectar, el paso se tilda solo");
  await p.click('[data-a=version]'); await p.waitForFunction(() => /es el nuevo/.test(document.getElementById("prep").textContent)); ok(await li("programa") === "ya" && !R.movs.length, "preparar: reconoce el programa nuevo sin moverlo");
  for (let i = 0; i < 3; i++) { await p.click('[data-prep=f-ruedas]'); await p.waitForSelector("#feedback:not([hidden])"); await p.click("#aPasos"); await p.evaluate(() => window.aRoli("girar der 90\n")); await dormir(500); }
  ok(await li("ruedas") === "ya", "preparar: tres BIEN seguidos tildan las ruedas");
  await p.click('[data-prep=f-giro]'); await p.waitForSelector("#feedback:not([hidden])", { timeout: 20000 }); ok(((await p.textContent("#consola")).match(/-> girar der 90/g) || []).length === 4 && (await p.$$eval("#pasos button", (x) => x.every((e) => e.className === "ya"))), "preparar: hace los cuatro giros"); await p.click("#aPasos"); await p.click('[data-ok=giro]');
  await p.click('[data-prep=f-guardar]'); await p.waitForSelector("#feedback:not([hidden])"); await p.click("#aPasos"); ok(await li("guardar") === "ya" && await li("giro") === "ya", "preparar: guardar lo confirma Roli");
  await p.click('[data-nota="0"]'); await p.waitForSelector("[data-a=nota-guardar]"); await dormir(900); await p.click("[data-a=nota-guardar]"); await dormir(600); for (const x of ["flechas", "recto", "freno"]) await p.click('[data-ok=' + x + ']'); ok(/Roli está listo/.test(await p.textContent("#prep")) && !R.errores.length && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "preparar: con todo hecho, avisa que está listo"); if (capturas) await p.screenshot({ path: path.join(capturas, "preparar2.png") }); await R.cerrar();
  const V = await abrir("web", 4, "#preparar", bin + "-antes"); await V.p.click("#conectar"); await dormir(300); await V.p.click('[data-a=version]'); await V.p.waitForFunction(() => /tiene el anterior/.test(document.getElementById("prep").textContent)); ok(true, "preparar: si tiene el programa anterior, lo dice"); await V.cerrar();
}
async function varios() {
  const V = await abrir("vieja", 1); await V.p.click("#conectar"); ok(/instalar la nueva/.test(await V.p.textContent("#estado")), "una APK de antes dice que hay que actualizarla"); await V.cerrar();
  const M = await abrir("web", 1, "#o=" + encodeURIComponent("volar 3|girar derecha noventa grados")); await M.p.click("#ejecutar"); ok(/no conoce la palabra «volar»/.test(await M.p.textContent("#errores")) && /más larga/.test(await M.p.textContent("#errores")), "una orden que no existe o no entra se avisa antes de mandarla");
  ok(await M.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && Object.keys(localStorage).length === 0), "entra en la pantalla y no guarda nada en el aparato"); await M.cerrar();
}
async function cartelBateria() {   // el cartel: por franjas, confirmado, en todas las solapas. La lectura falsa se cambia con «#n» (V de las dos pilas × 102,3)
  const R = await abrir("web", 1, "#programar", bin, { width: 390, height: 844 }), p = R.p, pila = async (v) => { R.roli.stdin.write("#" + Math.round(v * 102.3)); await dormir(150); }, ve = () => p.isVisible("#cartelBat"), txt = () => p.textContent("#cartelBat");
  await p.evaluate(() => { const D = Date.now; window.__mas = 0; Date.now = () => D() + window.__mas; }); const minuto = () => p.evaluate(() => { window.__mas += 50000; }), sale = (x) => p.waitForFunction((x) => { const c = document.getElementById("cartelBat"); return !c.hidden && c.textContent.includes(x); }, x, { timeout: 15000 });
  await pila(7.6); await p.click("#conectar"); await p.waitForFunction(() => /Conectado/.test(document.getElementById("estado").textContent));
  await dormir(6500); ok(/bateria/.test(R.recibido) && !(await ve()), "batería: en «Programar» también la mira, y con carga no molesta");
  await pila(7.15); await minuto(); await sale("Es hora de cargar"); const n = (R.recibido.match(/bateria/g) || []).length; ok(/\(2\d %\)/.test(await txt()) && n >= 3, "batería: al 30 % aparece el cartel, después de confirmarlo"); if (capturas) await p.screenshot({ path: path.join(capturas, "bateria-tel.png") });
  await p.click("#cartelBat button"); ok(!(await ve()), "batería: «Entendido» lo saca");
  await p.click("#tabJugar"); await hasta(p, () => document.getElementById("dBat").className === "cargar"); await minuto(); await dormir(2500); ok(!(await ve()), "batería: en la misma franja no vuelve a aparecer");
  await pila(6.9); await minuto(); await sale("dejá de usarlo"); ok(/\(1\d %\)/.test(await txt()), "batería: por debajo del 20 %, en «Manejar», el cartel rojo"); if (capturas) await p.screenshot({ path: path.join(capturas, "bateria-baja.png") });
  await pila(6.4); await minuto(); await sale("Apagá a Roli ya"); ok(true, "batería: casi vacía, manda a apagarlo");
  ok(!R.errores.length && !R.movs.length, "batería: sin errores y sin mover a Roli " + R.errores.join(" / ")); await R.cerrar();
}
async function medidor() {   // 🩺 el medidor de batería, por el camino de la APK (el Note 9 desde Casa de Puntos)
  const R = await abrir("apk", 1, "#preparar", bin, { width: 390, height: 844 }), p = R.p, pila = async (v) => { R.roli.stdin.write("#" + Math.round(v * 102.3)); await dormir(150); }, titulo = (x) => p.waitForFunction((x) => { const r = document.getElementById("medRes"); return !r.hidden && r.textContent.includes(x); }, x, { timeout: 30000 });
  await p.click("#medir"); ok(/Primero tocá/.test(await p.textContent("#estado")), "medidor: sin conectar, dice qué falta");
  await pila(8.1); await p.click("#conectar"); await p.waitForFunction(() => /Conectado/.test(document.getElementById("estado").textContent)); await p.click("#medir"); await titulo("parece andar bien");
  await pila(5.2); await p.fill("#tester", "8,1"); await p.click("#medir"); await p.waitForFunction(() => document.getElementById("medRes").hidden); await titulo("mide de menos"); ok(!(await p.isVisible("#cartelBat")), "medidor: con el tester sabe que no son las pilas, y mientras mide no salta el cartel");
  await p.evaluate(() => { navigator.share = undefined; navigator.clipboard.writeText = async (x) => { window.__cp = x; }; }); await p.click("[data-a=medidor-compartir]"); await dormir(200); const c = await p.evaluate(() => window.__cp);
  ok(/Medidor de batería/.test(c) && /volts: 5\.\d+ /.test(c) && /tester 8\.1/.test(c) && /medidor: a2=\d+/.test(c) && /NIVEL 6/.test(c), "medidor: lo que se comparte lleva las lecturas, el tester y lo que dijo Roli");
  ok(!R.errores.length && !R.movs.length && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "medidor: sin errores, sin mover a Roli y entra en la pantalla " + R.errores.join(" / ")); if (capturas) await p.screenshot({ path: path.join(capturas, "medidor.png"), fullPage: true }); await R.cerrar();
}
async function programarPasos() {   // «🧩 Programar»: armar tocando, probar, ver el paso que va, cambiar
  const cu = "#programar&t=" + encodeURIComponent("El cuadrado") + "&o=" + encodeURIComponent("programa|adelante 1|girar der 90|esperar 0,5|fin|ejecutar 4");
  const R = await abrir("web", 4, cu, bin, { width: 834, height: 1112 }), p = R.p, filas = () => p.$$eval(".blo code", (x) => x.map((e) => e.textContent).join("|")), aviso = () => p.textContent("#gAviso");
  ok(await p.isVisible("#sProgramar") && await filas() === "adelante 1|girar der 90|esperar 0.5" && /4 veces/.test(await p.textContent(".pVueltas")) && /El cuadrado/.test(await p.textContent(".pTitulo")) && R.recibido === "", "programar: la ficha llega armada, con sus vueltas, sin «programa» ni «fin», y no se mueve sola");
  ok(await p.$$eval(".pCamino path", (x) => x.length) === 5 && /vuelve a donde empezó/.test(await p.textContent(".pCamino")), "programar: dibuja el camino antes de probar"); if (capturas) await p.screenshot({ path: path.join(capturas, "programar-ipad.png"), fullPage: true });
  await p.click("#gVa"); ok(/Primero tocá/.test(await p.textContent("#estado")), "programar: sin conectar, dice qué falta"); await p.click("#conectar"); await p.waitForFunction(() => /Conectado/.test(document.getElementById("estado").textContent)); await dormir(300);
  await p.click("#gVa"); await p.waitForFunction(() => /vuelta 3 de 4/.test(document.getElementById("gAviso").textContent) && document.querySelector(".blo.va"), null, { timeout: 30000 }); ok(/Parar/.test(await p.textContent("#gVa")), "programar: enciende el paso que está haciendo y cuenta la vuelta");
  await p.waitForSelector("#feedback:not([hidden])", { timeout: 30000 }); ok(R.movs.map((m) => m[1]).join("").replace(/S/g, "") === "FRFRFRFR" && /Hizo lo que pensabas/.test(await p.textContent("#titFeedback")) && /Listo/.test(await aviso()), "programar: Roli hizo el cuadrado");
  await p.click("[data-r=medias]"); ok(/cambiá UNA cosa/.test(await p.textContent("#queTocar")), "programar: después propone cambiar una sola cosa");
  await p.click('.cara-paso[data-i="1"]'); await p.click("[data-g=mas]"); ok(await filas() === "adelante 1|girar der 120|esperar 0.5" && /girar der 120/.test(decodeURIComponent(await p.evaluate(() => location.hash))), "programar: + cambia el número y queda en la dirección");
  await p.click("[data-g=sube]"); ok(await filas() === "girar der 120|adelante 1|esperar 0.5", "programar: el paso sube"); await p.click("[data-g=deshacer]"); ok(await filas() === "adelante 1|girar der 120|esperar 0.5", "programar: deshacer");
  let n = R.movs.length; await p.click('.cara-paso[data-i="0"]'); await p.click("[data-g=este]"); await p.waitForFunction(() => /Listo/.test(document.getElementById("gAviso").textContent), null, { timeout: 9000 }); ok(R.movs.slice(n).map((m) => m[1]).join("") === "FS", "programar: «Sólo éste» prueba un paso");
  await p.click("[data-mas=decir]"); await p.fill("#gTexto", "Mañana llueve ¡sí!"); ok(await filas() === "adelante 1|di manana llueve si!|girar der 120|esperar 0.5", "programar: el paso nuevo entra después del elegido, y el texto va sin tildes: " + await filas()); ok(await p.evaluate(() => document.activeElement.id === "gTexto"), "programar: escribir no saca el cursor");
  await p.click("[data-g=saca]"); await p.click("[data-g=misiones]"); ok((await p.$$(".mis")).length >= 18, "programar: están las misiones"); if (capturas) await p.screenshot({ path: path.join(capturas, "misiones-ipad.png"), fullPage: true });
  await p.click('.mis:has-text("¿A cuánto está?")'); ok(await filas() === "distancia", "programar: se abre una misión"); await p.click("#gVa"); await p.waitForFunction(() => /distancia: \d+ cm/.test(document.getElementById("gDijo").textContent)); ok(true, "programar: lo que mide se lee en la misma pantalla");
  await p.waitForSelector("#feedback:not([hidden])"); await p.click("[data-g=vaciar]"); for (const x of ["adelante", "derecha"]) await p.click("[data-mas=" + x + "]"); for (let i = 0; i < 3; i++) await p.click("[data-g=masV]"); await p.click("#gVa"); await p.waitForFunction(() => document.querySelector(".blo.va"), null, { timeout: 9000 }); await dormir(200); await p.click("#pararFijo"); await p.waitForSelector("#feedback:not([hidden])"); await dormir(400); n = R.movs.length; await dormir(700);
  ok(R.movs.at(-1)[1] === "S" && R.movs.length === n && /Se detuvo/.test(await aviso()) && (await p.$$(".blo.mal")).length === 1, "programar: PARAR frena y marca dónde quedó");
  await p.click("#tabJugar"); ok(await p.isHidden("#feedback") && !(await p.evaluate(() => location.hash)), "programar: al irse a Manejar no queda nada colgado"); await p.click("#tabProgramar"); await p.reload(); ok(await filas() === "adelante 1|girar der 90", "programar: al recargar no se pierde");
  await p.setViewportSize({ width: 360, height: 740 }); await p.click('.cara-paso[data-i="0"]'); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && Object.keys(localStorage).length === 0 && [...document.querySelectorAll("#programar button")].every((x) => x.getBoundingClientRect().height >= 43)), "programar: entra en el teléfono, con botones para el dedo, y no guarda nada en el aparato"); if (capturas) await p.screenshot({ path: path.join(capturas, "programar-tel.png"), fullPage: true });
  ok(!R.errores.length, "programar: sin errores " + R.errores.join(" / ")); await R.cerrar();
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
for (const g of [[usb, sordo, musica, () => lista("apk"), () => lista("web"), frenos, varios], [flechas, perdidas, antes, bocina, preparar, programarPasos, cartelBateria, medidor]]) await Promise.all(g.filter((f) => !process.env.SOLO || process.env.SOLO.includes(f.name)).map((f) => f().catch((e) => ok(false, (f.name || "lista") + ": " + e.message.split("\n")[0]))));
await b.close(); srv.close(); console.log(mal ? mal + " FALLAS" : "TODO BIEN"); process.exit(mal ? 1 : 0);
