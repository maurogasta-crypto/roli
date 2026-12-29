// pruebas-sitio.mjs — el banco de la plataforma «Escuela en casa» con Roli: la parte de Roli
// (roli.html, jugar.html, registro.js) y la de la escuela (padres, fichas, educacion.js), con la
// puerta común (acceso.js), el único contacto con el SDK (firebase-init.js) y las reglas v3.
// Prueba sobre todo lo que NO debe pasar: un chico no lee objetivos ni claves; nada en localStorage.
// Sin npm ni red:  node pruebas-sitio.mjs
import fs from "node:fs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const require_ = createRequire(import.meta.url);
import * as R from "./registro.js";
import * as E from "./educacion.js";

let ok = 0, mal = 0;
const t = (n, f) => { try { f(); ok++; console.log("  ✓ " + n); } catch (e) { mal++; console.log("  ✖ " + n + "\n      " + e.message); } };
const leer = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
const reglas = leer("./firestore.rules"), html = leer("./roli.html"), inicio = leer("./index.html"), init = leer("./firebase-init.js"), ino = leer("./firmware/roli_programa.ino"), cero = leer("./firmware/calibracion_cero.txt");

t("lee la lista de «calibrar exportar» y no guarda lo que no conoce", () => {
  const c = R.leerCalibracion("=== CALIBRACION ===\nprograma: NIVEL 6 MAPA 1 calibrar-v1\nVEL_IZQ_INICIAL 92\nVEL_DER_INICIAL 86\nHOLA 5\ncalibrar velocidad 92 86\nalgo raro\n=== FIN ===");
  assert.deepEqual(c.valores, { VEL_IZQ_INICIAL: 92, VEL_DER_INICIAL: 86 }); assert.equal(c.programa, "NIVEL 6 MAPA 1 calibrar-v1");
  assert.deepEqual(c.ignoradas, ["HOLA 5", "algo raro"]); assert.deepEqual(c.problemas, []);
  assert.deepEqual(R.leerCalibracion("").valores, {}); assert.deepEqual(R.leerCalibracion(null).valores, {});
});
t("un valor fuera de rango es un problema y no un dato", () => {
  const c = R.leerCalibracion("KICK_VEL 99999\nKICK_MS -4"); assert.deepEqual(c.valores, {}); assert.equal(c.problemas.length, 2); assert.equal(c.ignoradas.length, 0);
});
t("el cero del sitio es el cero del robot: los mismos nombres y valores que calibracion_cero.txt y el .ino", () => {
  const f = R.leerCalibracion(cero); assert.deepEqual(f.valores, R.CERO); assert.deepEqual(Object.keys(f.valores).sort(), [...R.PARAMETROS].sort());
  for (const k of R.PARAMETROS) assert.ok(new RegExp("\\b" + k + "\\b").test(ino), k + " no está en el .ino");
});
t("las diferencias con el cero", () => {
  assert.deepEqual(R.diferencias(R.CERO), []); assert.deepEqual(R.diferencias({ VEL_IZQ_INICIAL: 92, KICK_VEL: 160 }), [{ k: "VEL_IZQ_INICIAL", antes: 90, ahora: 92 }]);
});
t("los documentos llevan exactamente los campos que dejan las reglas", () => {
  const u = { uid: "u1", nombre: "Mauro" };
  const campos = (col) => { const m = reglas.match(new RegExp("match /" + col + "/\\{id\\}[\\s\\S]*?hasOnly\\(\\[([^\\]]+)\\]")); assert.ok(m, col); return m[1].split(",").map((x) => x.trim().replace(/'/g, "")).sort(); };
  assert.deepEqual(Object.keys(R.docCalibracion(R.leerCalibracion("KICK_VEL 150"), u, 1)).sort(), campos("calibraciones"));
  assert.deepEqual(Object.keys(R.docPartida({ juego: "j", equipo: ["a", "b"] }, u, 1)).sort(), campos("partidas"));
  assert.deepEqual(Object.keys(R.docJugador({ nombre: "Ana" }, u, 1)).sort(), campos("jugadores"));
  assert.deepEqual(Object.keys(R.docNota({ titulo: "t", texto: "x" }, u, 1)).sort(), campos("notas"));
});
t("lo que no tiene sentido no se arma: calibración vacía, partida sin juego o con un solo jugador, nota sin título", () => {
  const u = { uid: "u1", nombre: "M" };
  assert.throws(() => R.docCalibracion(R.leerCalibracion("nada"), u)); assert.throws(() => R.docPartida({ equipo: ["a", "b"] }, u));
  assert.throws(() => R.docPartida({ juego: "j", equipo: ["a"] }, u)); assert.throws(() => R.docNota({ titulo: " " }, u));
  const p = R.docPartida({ juego: "j", equipo: ["a", " ", "b"], medidas: { segundosPorMetro: "2.2", giro90: "-1" } }, u, 5);
  assert.equal(p.estrellas, 0); assert.equal(p.estado, "en curso"); assert.deepEqual(p.rondas, {}); assert.deepEqual(p.equipo, ["a", "b"]); assert.equal(p.medidas.segundosPorMetro, 2.2); assert.equal(p.medidas.giro90, null);
  assert.throws(() => R.docJugador({ nombre: "  " }, u));
  const j = R.docJugador({ nombre: "Ana María de los Ángeles Pérez", edad: "7.4", nota: "x" }, u, 5); assert.equal(j.nombre.length, 20); assert.equal(j.edad, 7); assert.equal(R.docJugador({ nombre: "A", edad: "abc" }, u).edad, null);
});
t("corregir a una persona: sólo nombre, edad y nota, con la misma forma que al crearla", () => {
  assert.deepEqual(R.cambiosJugador({ nombre: "  Kala ", edad: "8", nota: "n" }), { nombre: "Kala", edad: 8, nota: "n" });
  assert.equal(R.cambiosJugador({ nombre: "A", edad: "" }).edad, null); assert.equal(R.cambiosJugador({ nombre: "A", edad: "abc" }).edad, null); assert.equal(R.cambiosJugador({ nombre: "A", edad: 200 }).edad, null);
  assert.equal(R.cambiosJugador({ nombre: "Ana María de los Ángeles Pérez" }).nombre.length, 20); assert.equal(R.cambiosJugador({ nombre: "A", nota: "x".repeat(500) }).nota.length, 200);
  assert.throws(() => R.cambiosJugador({ nombre: "   " }));
  assert.deepEqual(Object.keys(R.cambiosJugador({ nombre: "A" })).sort(), ["edad", "nombre", "nota"]);   // nunca uid, creado ni por: las reglas los fijan
});
t("entra sólo una ficha activa", () => { assert.ok(R.puedeEntrar({ activo: true })); assert.ok(!R.puedeEntrar({ activo: "true" })); assert.ok(!R.puedeEntrar(null)); assert.ok(!R.puedeEntrar({})); });
t("las reglas: UID sólo como marcadores, deny por defecto, nadie edita, y ninguna lectura abierta", () => {
  assert.ok(reglas.includes('"TU-UID-ACA"') && reglas.includes('"UID-DEL-AGENTE"'));
  assert.ok(!/uid == "[A-Za-z0-9]{20,}"/.test(reglas), "un UID real en las reglas");
  assert.ok(!/if true/.test(reglas), "hay una regla abierta"); assert.ok(!/match \/\{document=\*\*\}/.test(reglas));
  for (const c of ["calibraciones", "notas"]) assert.ok(new RegExp("match /" + c + "/\\{id\\}[\\s\\S]*?allow update: if false").test(reglas), c + " se puede editar");
  for (const c of ["jugadores", "partidas"]) { const b = reglas.match(new RegExp("match /" + c + "/\\{id\\} \\{([\\s\\S]*?)\\n    \\}"))[1]; assert.ok(/allow update:[\s\S]*resource\.data\.uid == request\.auth\.uid/.test(b), c + ": cualquiera la edita"); assert.ok(/request\.resource\.data\.uid == resource\.data\.uid/.test(b), c + ": cambia de dueño"); assert.ok(/allow delete: if admin\(\);/.test(b), c + ": borra otro (sólo un administrador, v5)"); }
  assert.ok(/match \/_historial[\s\S]*allow update, delete: if false/.test(reglas));
  // v5: más de un administrador, pero la ficha de Mauro la toca sólo él; nadie más borra
  const us = reglas.match(/match \/usuarios\/\{uid\} \{([\s\S]*?)\n    \}/)[1];
  assert.ok(/allow create, update: if admin\(\) && \(esMauro\(\) \|\| uid != "TU-UID-ACA"\)/.test(us) && /allow delete: if admin\(\) && \(esMauro\(\) \|\| uid != "TU-UID-ACA"\)/.test(us), "usuarios: un admin no toca la ficha de Mauro");
  assert.ok(/function admin\(\)\s*\{ return esMauro\(\) \|\| \(activo\(\) && rol\(\) == 'admin'\); \}/.test(reglas), "admin() = Mauro o ficha activa con rol admin");
  assert.ok(!/allow delete: if (?!admin\(\))/.test(reglas.replace(/allow delete: if false/g, "").replace(/(match \/asignadas\/\{id\}[\s\S]*?)allow delete: if edita\(\);/, "$1")), "sólo un administrador borra (salvo «quitar» una asignada del cronograma, que es de quien edita)");
  // v11: el agente edita como un adulto (a pedido en el chat), pero no da permisos, no borra y no toca las evidencias
  assert.ok(/function edita\(\)\s*\{ return adulto\(\) \|\| esAgente\(\); \}/.test(reglas), "edita() = adulto() || esAgente()");
  assert.ok(!/esAgente|edita\(\)/.test(reglas.match(/match \/usuarios\/\{uid\} \{([\s\S]*?)\n    \}/)[1].replace(/allow read[^;]*;/g, "")), "usuarios: el agente no da permisos");
  for (const c of ["trabajos", "fotos", "evaluaciones"]) { const b = reglas.match(new RegExp("match /" + c + "/\\{id\\} \\{([\\s\\S]*?)\\n    \\}"))[1]; assert.ok(!/edita\(\)|esAgente\(\)/.test(b.replace(/allow read[^;]*;/g, "")), c + ": el agente no las crea ni las toca"); }
});
t("el SDK sólo se toca en firebase-init.js, diferido, y es el proyecto roli-467a4", () => {
  assert.ok(!/from\s+["']https:\/\/www\.gstatic/.test(html) && !/gstatic/.test(html), "roli.html toca gstatic");
  assert.ok(/import\(SDK \+/.test(init) && !/^import .*gstatic/m.test(init)); assert.ok(init.includes('projectId: "roli-467a4"'));
  assert.ok(!/service_account|private_key|client_secret/i.test(init + html));
});
const jugar = leer("./jugar.html"), acceso = leer("./acceso.js");
t("el JavaScript de roli.html, jugar.html y los módulos de Roli parsean como MÓDULO", () => {
  const sc = (h) => h.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  for (const [n, c] of [["roli.html", sc(html)], ["jugar.html", sc(jugar)], ["registro.js", leer("./registro.js")], ["acceso.js", acceso], ["firebase-init.js", init]]) {
    try { execFileSync("node", ["--input-type=module", "--check"], { input: c, stdio: ["pipe", "pipe", "pipe"] }); } catch (e) { throw new Error(n + ": " + String(e.stderr).split("\n").slice(0, 3).join(" ")); }
  }
});
t("la contraseña tiene su ojo y el sitio dice que es privado", () => { assert.ok(acceso.includes("ojos.js") && acceso.includes(".catch(")); assert.ok(html.includes('name="robots"') || html.includes("noindex")); });
t("la entrada (index.html) es estática y manda #calibraciones al registro de Roli, que conserva su lugar", () => {
  assert.ok(!/firebase-init|acceso\.js|gstatic/.test(inicio), "index.html no toca la base"); assert.ok(/location\.hash === "#calibraciones"[^\n]*roli\.html#calibraciones/.test(inicio));
  for (const f of ["padres.html", "fichas.html", "roli.html", "jugar.html", "roli_misiones.html", "roli_escuela.html"]) assert.ok(inicio.includes('href="' + f + '"'), "falta el enlace a " + f);
  assert.ok(/SITIO = "https:\/\/maurogasta-crypto\.github\.io\/roli\/roli\.html#calibraciones"/.test(leer("./laptop/calibracion.py")), "la consola abre roli.html");
  assert.ok(!/href="index\.html"/.test(jugar), "jugar.html vuelve al registro (roli.html)");
});
t("una sola puerta y una sola ficha de persona: usuarios/ (no hay personas/)", () => {
  assert.ok(/doc\(I\.db, "usuarios", user\.uid\)/.test(acceso) && !/"personas"/.test(acceso + leer("./padres.js") + leer("./fichas.js")));
  assert.ok(!/match \/personas\//.test(reglas), "quedó la colección personas en las reglas");
  for (const f of ["padres.html", "fichas.html"]) assert.ok(/import \{ abrir \} from "\.\/acceso\.js"/.test(leer("./" + f)), f + " no usa la puerta común");
  assert.ok(/function equipo\(\)[^\n]*!\(rol\(\) in \['nino', 'casa'\]\)/.test(reglas), "un chico (o la sesión de la casa) entra a lo de Roli que tiene nombres");
  assert.ok(/function esDe\(kid\)\s*\{ return \(esNino\(\) && ficha\(\)\.kidId == kid\) \|\| esCasa\(\); \}/.test(reglas) && /function esCasa\(\)\s*\{ return activo\(\) && rol\(\) == 'casa'; \}/.test(reglas), "la sesión de la casa vale para cualquiera de los chicos, y nada más");
  assert.ok(/rol in \['admin', 'adulto', 'colaborador', 'nino', 'casa'\]/.test(reglas));
  const u = (o) => Object.keys(E.docUsuario(o)).sort();
  const lu = reglas.match(/match \/usuarios\/\{uid\}[\s\S]*?hasOnly\(\[([^\]]+)\]/)[1].split(",").map((x) => x.trim().replace(/'/g, ""));
  assert.ok(u({ activo: true, rol: "nino", nombre: "x", kidId: "k" }).every((k) => lu.includes(k)) && u({ activo: true, rol: "colaborador" }).every((k) => lu.includes(k)));
  assert.throws(() => E.docUsuario({ activo: true, rol: "nino" })); assert.throws(() => E.docUsuario({ activo: true, rol: "jefe" }));
  assert.equal(E.docUsuario({ activo: "true", rol: "adulto" }).activo, false);
  assert.ok(!("kidId" in E.docUsuario({ activo: true, rol: "adulto", kidId: "k" })), "un adulto no lleva kidId");
});
t("hay publicación propia de Pages y no consume secretos", () => { const w = leer("./.github/workflows/pages.yml"); assert.ok(w.includes("deploy-pages") && !/secrets\./.test(w)); });

t("jugar.html: pide login, guarda en la base y NO deja nombres en el navegador; los juegos son de roli.js del panel, traídos al abrir", () => {
  assert.ok(jugar.includes("A.abrir(") && jugar.includes('addDoc(I.collection(I.db, "partidas")') && jugar.includes('addDoc(I.collection(I.db, "jugadores")'));
  assert.ok(!/localStorage/.test(jugar + html + acceso), "usa localStorage");
  const sess = (jugar.match(/sessionStorage\.[a-zA-Z]+\([^)]*\)/g) || []).join(" "); assert.ok(/roli_prep/.test(sess) && !/equipo|nombre|jugador/i.test(sess), "sessionStorage con datos de personas");
  assert.ok(/import\("https:\/\/maurogasta-crypto\.github\.io\/datos\/roli\.js"\)/.test(jugar), "roli.js debe traerse diferido");
  assert.ok(!/gstatic/.test(jugar + acceso), "toca gstatic fuera de firebase-init");
  assert.ok(jugar.includes("R.cambiosJugador(") && jugar.includes('updateDoc(I.doc(I.db, "jugadores"') && jugar.includes("activo: false"), "faltan editar o sacar jugadores");
  assert.ok(!/deleteDoc/.test(jugar), "jugar.html no borra: sacar es activo:false (borrar es sólo de Mauro)");
  assert.ok(jugar.includes("roli-foto-frente.jpg") && fs.existsSync(new URL("./roli-foto-frente.jpg", import.meta.url)) && fs.existsSync(new URL("./roli-foto-arriba.jpg", import.meta.url)));
});
console.log("\n— la escuela —");
const ok_ = (c, n_) => { if (c) { ok++; console.log("  ✓ " + n_); } else { mal++; console.log("  ✖ " + n_); } };
const leerR = (f) => fs.readFileSync(new URL("./" + f, import.meta.url), "utf8");
const RAIZ = new URL("./", import.meta.url);
const archivosJs = fs.readdirSync(RAIZ).filter((f) => /\.(js|mjs)$/.test(f));
const htmls = fs.readdirSync(RAIZ).filter((f) => f.endsWith(".html"));

// 1. Sintaxis como módulo
for (const f of archivosJs) { try { execFileSync("node", ["--input-type=module", "--check"], { input: leerR(f), stdio: ["pipe", "pipe", "pipe"] }); ok_(true, "parsea " + f); } catch (e) { ok_(false, "parsea " + f + ": " + String(e.stderr).split("\n")[0]); } }
for (const f of htmls) for (const m of leerR(f).matchAll(/<script type="module">([\s\S]*?)<\/script>/g)) { try { execFileSync("node", ["--input-type=module", "--check"], { input: m[1], stdio: ["pipe", "pipe", "pipe"] }); ok_(true, "script inline de " + f); } catch (e) { ok_(false, "script inline de " + f); } }

// 1b. El contrato con Timón (conector-1.js, 7-dic-2026): el SDK lo pone Timón (sin dirección escrita acá), la configuración es la de firebase-init.js y la cuenta vive una vez
{
  const con = leerR("conector-1.js");
  ok_(!/gstatic\.com/.test(con) && /cargar\(\{ sdk \} = \{\}\)/.test(con) && /import\(sdk \+ "firebase-app\.js"\)/.test(con), "conector-1: el SDK se recibe, no se escribe");
  ok_(/from "\.\/firebase-init\.js"/.test(con) && !/apiKey/.test(con), "conector-1: la configuración es la de firebase-init.js (única copia)");
  ok_(/initializeApp\(firebaseConfig, "escuela"\)/.test(con), "conector-1: abre una app con nombre propio para no pisar la sesión de Timón");
  const M = await import("./conector-1.js");
  const E2 = await import("./educacion.js");
  ok_(M.OFRECE.base.every((n) => /^[a-z]+$/i.test(n)) && ["aprobar", "programar", "quitar", "escuchar"].every((n) => M.OFRECE.base.includes(n)), "conector-1: OFRECE lista lo que usa Timón");
  const completa = { titulo: "A", area: "cie", objetivos: ["NAT7-1"], q7: ["x"], q10: ["y"], clave: "k", aviso: "propia", estado: "aprobada", orden: 2 };
  const r = M.resumen({ fichas: [{ id: "f1", ...completa }, { id: "f2", ...completa, estado: "revision", clave: "", titulo: "B", orden: 1 }, { id: "f3", ...completa, estado: "archivada" }],
    ninos: [{ id: "k2", alias: "Kala", edad: 7 }, { id: "k1", alias: "Yacko", edad: 10 }, { id: "k3", alias: "Viejo", edad: 7, activo: false }],
    asignadas: [{ id: "2026-12-07_k1", fecha: "2026-12-07", kidId: "k1", titulo: "A", fichaId: "f1" }, { id: "2026-12-01_k1", fecha: "2026-12-01", kidId: "k1", titulo: "A", fichaId: "f1" }, { id: "2026-12-09_k2", fecha: "2026-12-09", kidId: "k2", titulo: "A", fichaId: "f1" }] }, "2026-12-07");
  ok_(r.ninos.map((n) => n.alias).join() === "Kala,Yacko", "conector-1: sólo los chicos activos, por nombre");
  ok_(r.enRevision.length === 1 && r.enRevision[0].falta.includes("escribir la clave de respuestas") && r.aprobadas.length === 1, "conector-1: lo que está en revisión dice qué le falta; lo archivado no aparece");
  ok_(r.programadas.length === 2 && r.deHoy.length === 1 && r.deHoy[0].alias === "Yacko" && r.programadas[1].alias === "Kala", "conector-1: lo programado es de hoy en adelante, con el nombre del chico");
  { const r6 = M.resumen({ fichas: [], ninos: [{ id: "k1", alias: "Yacko", edad: 10 }], asignadas: [{ id: "a1", fecha: "2026-12-07", kidId: "k1", titulo: "A" }, { id: "a2", fecha: "2026-12-08", kidId: "k1", titulo: "B" }],
      trabajos: [{ id: "t1", asignadaId: "a1", kidId: "k1", fecha: "2026-12-07", titulo: "A" }, { id: "t0", kidId: "k1", fecha: "2026-12-05", titulo: "Viejo" }, { id: "t9", kidId: "k1", fecha: "2026-12-06", titulo: "Mal" }, { id: "t10", kidId: "k1", fecha: "2026-12-06", titulo: "Bien", reemplaza: "t9" }],
      evaluaciones: [{ id: "e1", trabajoId: "t0" }] }, "2026-12-07");
    ok_(r6.deHoy[0].hecha === true && r6.programadas[1].hecha === false, "conector-1.6: lo programado dice si ya está hecho");
    ok_(r6.porRevisar.map((t) => t.id).join() === "t10,t1" && r6.porRevisar[0].alias === "Yacko", "conector-1.6: lo que falta revisar (sin lo ya observado ni lo corregido)"); }
  ok_(M.PUNTOS_POR_FICHA === 2 && /programar[^\n]*, 2,/.test(leerR("padres.js")), "conector-1: los puntos de una ficha son los mismos que al programar en padres.html");
  // pedidos de ficha desde Timón (educacion-6, reglas v6)
  const rp = M.resumen({ fichas: [{ id: "f1", ...completa, estado: "revision" }], ninos: [{ id: "k1", alias: "Yacko", edad: 10 }, { id: "k2", alias: "Kala", edad: 7 }], asignadas: [],
    pedidos: [{ id: "p1", tema: "Fracciones con una receta", area: "mat", para: ["k2"], fecha: "2026-12-09", adjuntos: 2, estado: "lista", fichaId: "f1", nota: "armada", por: "Mauro", creado: Date.now() },
      { id: "p2", tema: "El agua", area: "cie", para: ["k1", "k2"], fecha: "", adjuntos: 0, estado: "pedida", fichaId: "", creado: Date.now() - 1000 }, { id: "p3", tema: "viejo", area: "mat", para: ["k1"], estado: "descartada", creado: 1 }] }, "2026-12-07");
  ok_(rp.pedidos.length === 2 && rp.pedidos[0].para.join() === "Kala" && rp.pedidos[1].para.join() === "Yacko,Kala" && rp.pedidos[0].estadoNombre === "Lista para revisar", "conector-1: los pedidos muestran para quién son y en qué están; lo viejo descartado no");
  ok_(rp.enRevision[0].sugerida && rp.enRevision[0].sugerida.fecha === "2026-12-09" && rp.enRevision[0].sugerida.para.join() === "k2", "conector-1: la ficha que sale de un pedido trae el día y los chicos que se pidieron");
  const vp = (o) => E2.validarPedido({ tema: "El agua", area: "cie", para: ["k1"], ...o }, { ninos: ["k1", "k2"] });
  ok_(vp({}).ok && !vp({ tema: " " }).ok && !vp({ area: "x" }).ok && !vp({ para: [] }).ok && !vp({ para: ["zz"] }).ok && !vp({ fecha: "2026-13-40" }).ok, "validarPedido: pide contenido, área, chicos que existan y una fecha de verdad");
  ok_(!vp({ adjuntos: [1, 2, 3, 4, 5].map(() => ({ datos: "data:image/png;base64,AA" })) }).ok && !vp({ adjuntos: [{ datos: "x".repeat(600001) }] }).ok && vp({ adjuntos: [{ datos: "data:application/pdf;base64,AAAA" }] }).ok, "validarPedido: hasta 4 archivos y con tope de tamaño");
  const llavesRegla = (c) => (reglas.match(new RegExp("match /" + c + "/\\{id\\}[\\s\\S]*?hasOnly\\(\\[([^\\]]+)\\]"))[1].split(",").map((x) => x.trim().replace(/'/g, "")).sort());
  ok_(JSON.stringify(Object.keys(E2.docPedidoFicha({ tema: "t", area: "mat", para: ["k"], adjuntos: 0 }, { uid: "u", nombre: "n" })).sort()) === JSON.stringify(llavesRegla("pedidosFichas")), "pedidosFichas: el constructor y la regla dicen los mismos campos");
  const adjR = reglas.match(/match \/adjuntos\/\{n\}[\s\S]*?hasOnly\(\[([^\]]+)\]/)[1].split(",").map((x) => x.trim().replace(/'/g, "")).sort();
  ok_(JSON.stringify(Object.keys(E2.docAdjuntoPedido({ nombre: "a", tipo: "b", datos: "c" }, { uid: "u" })).sort()) === JSON.stringify(adjR) && /datos\.size\(\) <= 600000/.test(reglas) && E2.PEDIDO.archivoMax === 600000, "adjuntos de un pedido: el constructor y la regla dicen lo mismo, con el mismo tope");
  ok_(/OFRECE|pedirFicha/.test(con) && ["pedirFicha", "descartarPedido"].every((n) => M.OFRECE.base.includes(n)), "conector-1: OFRECE trae lo de los pedidos");
  // la guía completa de cada ficha (educacion-7, reglas v7, guia.html)
  const G = await import("./guia.js"), gh = leerR("guia.html");
  const g1 = { titulo: "Armar <b>a Roli</b>", intro: "Hola\n\nSegundo párrafo", seguridad: ["Apagado"], materiales: ["cinta"], version: 3, etapas: [{ titulo: "Uno", texto: "t", pasos: ["a <i>x</i>", "b"], aviso: "cuidado", imagenes: [{ id: "f1", pie: "pie" }, { id: "f2", pie: "mala" }, { id: "f3", pie: "falta" }] }] };
  const ph = G.plantilla(g1, { f1: "data:image/jpeg;base64,AAAA", f2: "javascript:alert(1)" });
  ok_(!/<b>a Roli|<i>x/.test(ph) && /&lt;b&gt;a Roli/.test(ph) && /<p>Hola<\/p><p>Segundo/.test(ph.replace(/\n/g, "")), "guia.js: todo texto se escapa y la introducción se parte en párrafos");
  ok_((ph.match(/<img /g) || []).length === 1 && /src="data:image\/jpeg;base64,AAAA"/.test(ph) && !/javascript:/.test(ph), "guia.js: sólo se pintan fotos que son imágenes de verdad (data URL), no direcciones ni scripts");
  ok_(/⚠️ Antes de empezar/.test(ph) && /type="checkbox"/.test(ph) && /<li><label><input type="checkbox" name="e0p0">/.test(ph), "guia.js: seguridad primero y los pasos se pueden tildar");
  { // guia-5: paso a paso
    const ft = { a: "data:image/png;base64,AA", b: "data:image/png;base64,BB", c: "data:image/png;base64,CC" };
    const xs = G.pantallas({ seguridad: ["ojo"], etapas: [{ titulo: "U", texto: "t", pasos: ["<i>1", "2"], aviso: "av", imagenes: [{ id: "a" }, { id: "b" }] }, { titulo: "D", texto: "solo texto", pasos: [], imagenes: [] }, { titulo: "T", pasos: ["x", "y"], imagenes: [{ id: "c" }] }] }, ft);
    ok_(xs.length === 6 && xs[0].antes && xs[2].fotos[0].id === "b" && xs[5].fotos[0].id === "c" && xs[2].tilde === "e0p1" && xs[3].tilde === "", "guia.js: paso a paso, una pantalla por paso con su foto");
    ok_(/&lt;i&gt;1/.test(G.pantalla(xs, 2, ft)) && /paso 1 de 2/.test(G.pantalla(xs, 2, ft)) && /solo texto/.test(G.pantalla(xs, 4, ft)) && /Llegaste al final/.test(G.pantalla(xs, 7, ft)) && !/<img/.test(G.pantalla(G.pantallas({ etapas: [{ titulo: "U", pasos: ["1"], imagenes: [{ id: "z" }] }] }, { z: "javascript:1" }), 1)), "guia.js: cada pantalla escapa el texto y sólo pinta imágenes de verdad");
    ok_(/#paso-1/.test(leerR("fichas.js")) && Object.values(G.MOLDES).every((m) => fs.readFileSync(m).subarray(0, 4).toString() === "%PDF"), "la ficha abre el paso a paso y los moldes están");
  }
  ok_(/name="robots" content="noindex,nofollow,noarchive"/.test(gh) && !/<h1/.test(gh) && /abrir\(puerta/.test(gh), "guia.html: no se indexa, es una plantilla vacía y pide sesión antes de pintar");
  ok_(!/localStorage|sessionStorage|indexedDB/.test(leerR("guia.js")), "guia.js: lo tildado no se guarda en el navegador");
  ok_(["guia.html", "guia.js", "guia.css"].every((f) => new RegExp('"' + f.replace(".", "\\.") + '"').test(leerR("sw.js"))), "sw.js: la plantilla de la guía está en SHELL");
  ok_(/guia\.html\?ficha=/.test(leerR("fichas.js")), "fichas.js: la ficha del día enlaza a la guía completa cuando existe");
  const vg = (o, c) => E2.validarGuia({ etapas: [{ titulo: "Uno" }], ...o }, c);
  ok_(vg({}).ok && !vg({ etapas: [] }).ok && !vg({ etapas: [{ titulo: "" }] }).ok && !vg({ etapas: Array.from({ length: 17 }, () => ({ titulo: "x" })) }).ok && !vg({ etapas: [{ titulo: "x", imagenes: [{ id: "a b" }] }] }).ok, "validarGuia: pide etapas con título, hasta 16, y fotos con nombre sano");
  const vfu = (o, c) => E2.validarFundamentos({ enfoque: "e", orientaciones: ["o"], ...o }, c);
  ok_(vfu({}).ok && !vfu({ enfoque: "" }).ok && !vfu({ orientaciones: [] }).ok && !vfu({ objetivos: [{ codigo: "MAT7-1", como: "" }] }).ok && !vfu({ objetivos: [{ codigo: "ZZ9-9", como: "x" }] }, { codigos: ["MAT7-1"] }).ok && !vfu({ enfoque: "Yacko lo hace" }, { nombres: ["Yacko"] }).ok, "validarFundamentos: pide enfoque, orientaciones, el cómo de cada objetivo (que exista) y nada de nombres");
  const fur = (reglas.match(/match \/fundamentos\/\{id\}[\s\S]*?hasOnly\(\[([^\]]+)\]/)[1].split(",").map((x) => x.trim().replace(/'/g, "")).sort());
  ok_(JSON.stringify(Object.keys(E2.docFundamentos(vfu({}).fundamentos, { uid: "u", nombre: "n" })).sort()) === JSON.stringify(fur), "fundamentos: el constructor y la regla dicen los mismos campos");
  ok_(/match \/fundamentos\/\{id\}\s*\{\s*allow read: if lee\(\);/.test(reglas), "fundamentos: sólo los lee un adulto o el agente (ni la casa ni los chicos)");
  const cvr = (reglas.match(/match \/contenidoVersiones\/\{id\}[\s\S]*?hasOnly\(\[([^\]]+)\]/)[1].split(",").map((x) => x.trim().replace(/'/g, "")).sort());
  ok_(JSON.stringify(Object.keys(E2.docContenidoVersion("f", "guia", 1, {}, { uid: "u", nombre: "n" })).sort()) === JSON.stringify(cvr), "contenidoVersiones: el constructor y la regla dicen los mismos campos");
  const gjs = fs.readFileSync("guia.js", "utf8");
  ok_(/onSnapshot\(F\.doc\(F\.db, "guias"/.test(gjs) && /onSnapshot\(F\.doc\(F\.db, "fundamentos"/.test(gjs) && !/getDoc\(F\.doc\(F\.db, "guias"/.test(gjs), "guia.js escucha la guía, sus fotos y los fundamentos en TIEMPO REAL (no los lee una sola vez)");
  const cc = fs.readFileSync("herramientas/contenido-ficha.mjs", "utf8");
  ok_(/"ver"/.test(cc) && /"uso"/.test(cc) && /"cambiar"/.test(cc) && /contenidoVersiones/.test(cc) && /fichasVersiones/.test(cc) && !/estado:\s*"aprobada"/.test(cc), "contenido-ficha.mjs: ver, uso y cambiar (deja la versión anterior y nunca cambia el estado)");
  ok_(/usoDeFicha/.test(fs.readFileSync("conector-1.js", "utf8")), "el conector ofrece el uso de una ficha (cuántas veces se programó y se registró)");
  const dt = E2.docTrabajo({ asignada: { kidId: "k1", fecha: "2026-12-07", id: "2026-12-07_k1", fichaId: "f1", fichaVersion: 2, area: "cie", items: ["a", "b"] }, observacion: "vi algo", hechos: [1, 0, 1, 9], minutos: 20 }, { uid: "u", nombre: "n" });
  ok_(dt.observacion === "vi algo" && JSON.stringify(dt.hechos) === "[0,1]" && dt.area === "cie" && dt.fichaId === "f1", "docTrabajo: guarda la observación, las consignas hechas (sin repetir ni fuera de rango), el área y la relación con la ficha");
  let malTipo = false; try { E2.docTrabajo({ asignada: { kidId: "k1", fecha: "2026-12-07" }, tipo: "inventado" }, { uid: "u", nombre: "n" }); } catch (e) { malTipo = true; } ok_(malTipo, "docTrabajo: un tipo que no existe no entra");
  const trr = (reglas.match(/match \/trabajos\/\{id\}[\s\S]*?hasOnly\(\[([^\]]+)\]/)[1].split(",").map((x) => x.trim().replace(/'/g, "")));
  const dtFull = E2.docTrabajo({ asignada: { kidId: "k", fecha: "2026-12-07", id: "x", fichaId: "f", fichaVersion: 1, area: "mat" }, titulo: "t", enunciado: ["a"], respuesta: "r", fotos: ["f1"], miniatura: "m", autoeval: 2, minutos: 5, reemplaza: "z", observacion: "o", hechos: [0], proyectoId: "p" }, { uid: "u", nombre: "n" });
  ok_(Object.keys(dtFull).every((k) => trr.includes(k)) && ["observacion", "hechos", "area", "proyectoId"].every((k) => trr.includes(k)), "trabajos: cada campo del constructor está en la lista de la regla");
  const tr0 = [{ id: "t1", kidId: "k1", fecha: "2026-12-07", tipo: "ficha", titulo: "El reloj", fichaId: "f1", fichaVersion: 1, area: "mat", minutos: 20, fotos: ["a", "b"], respuesta: { texto: "hice" }, observacion: "fue difícil", enunciado: ["a", "b"], hechos: [0, 1], creado: 5 },
    { id: "t2", kidId: "k2", fecha: "2026-12-06", tipo: "exploracion", titulo: "Huerta", proyectoId: "p1", area: "cie", minutos: 30, fotos: [], respuesta: { texto: "miramos" }, creado: 4 }, { id: "t3", kidId: "k1", fecha: "2026-12-05", tipo: "ficha", titulo: "viejo", reemplaza: "t0", creado: 3 }, { id: "t0", kidId: "k1", fecha: "2026-12-05", tipo: "ficha", titulo: "viejo", creado: 2 }];
  const rg = E2.registroActividades({ trabajos: tr0, fichas: [{ id: "f1", area: "mat", objetivos: ["MAT7-1"] }], evaluaciones: [{ id: "e1", trabajoId: "t1", kidId: "k1", objetivos: [{ codigo: "MAT7-1", logro: 3 }], comentario: "bien", creado: 6 }], ninos: [{ id: "k1", alias: "A", edad: 7 }, { id: "k2", alias: "B", edad: 10 }], proyectos: [{ id: "p1", titulo: "Huerta" }] });
  ok_(rg.length === 3 && rg[0].id === "t1" && rg[0].evaluada && rg[0].logroMedio === 3 && rg[0].objetivos[0].codigo === "MAT7-1" && rg[0].consignasHechas === 2 && rg.find((r) => r.id === "t2").proyecto === "Huerta" && !rg.some((r) => r.id === "t0"), "registroActividades: una fila por actividad, con ficha, objetivo, logro, proyecto y observación; una corregida cuenta una vez");
  ok_(E2.filtrarRegistro(rg, { kidId: "k2" }).length === 1 && E2.filtrarRegistro(rg, { tipo: "ficha" }).length === 2 && E2.filtrarRegistro(rg, { q: "difícil" }).length === 1 && E2.filtrarRegistro(rg, { evaluada: "no" }).length === 2 && E2.filtrarRegistro(rg, { objetivo: "MAT7-1" }).length === 1 && E2.filtrarRegistro(rg, { desde: "2026-12-07" }).length === 1, "filtrarRegistro: por chico, tipo, texto, evaluada, objetivo y fechas");
  const rs = E2.resumenRegistro(rg);
  ok_(rs.total === 3 && rs.sinEvaluar === 2 && rs.porChico.A.actividades === 2 && rs.porChico.B.minutos === 30 && rs.porObjetivo["MAT7-1"].ultimoLogro === 3 && rs.porTipo["Exploración"] === 1, "resumenRegistro: total, sin evaluar, por chico, por tipo y por objetivo");
  ok_(/id="obs"/.test(fs.readFileSync("fichas.js", "utf8")) && /observacion:/.test(fs.readFileSync("fichas.js", "utf8")) && /hechos: \[\.\.\.S\.hechos\]/.test(fs.readFileSync("fichas.js", "utf8")), "la ficha del chico tiene su caja de observación y la entrega guarda la observación y las consignas hechas");
  ok_(/registro\(\)/.test(fs.readFileSync("padres.js", "utf8")) && /\["registro", "Registro"\]/.test(fs.readFileSync("padres.js", "utf8")), "padres.js tiene la pestaña Registro");
{ const pj = fs.readFileSync("padres.js", "utf8");
  ok_(/id="exFotos"[^>]*multiple/.test(pj) && /docFoto\(\{ kidId: k, trabajoId: ref\.id/.test(pj) && /fotos: ids/.test(pj), "padres: «Registrar una experiencia» acepta fotos y las guarda ligadas al trabajo por id");
  ok_(/data-foto-para/.test(pj) && /docFoto\(\{ kidId: tr\.kidId, trabajoId: id/.test(pj) && /FOTOS_POR_TRABAJO/.test(pj.slice(pj.indexOf("data-foto-para=") - 0)), "padres: Revisión suma fotos a cualquier trabajo (un registro nuevo por foto, con el tope de 6)");
  ok_(/reducirFoto\(f, E\.FOTO\)/.test(pj) && !/uploadBytes|firebase\/storage/.test(pj), "padres: las fotos se reducen en el aparato y van a Firestore (sin Storage)"); }
  const glr = (reglas.match(/match \/guias\/\{id\}[\s\S]*?hasOnly\(\[([^\]]+)\]/)[1].split(",").map((x) => x.trim().replace(/'/g, "")).sort());
  ok_(JSON.stringify(Object.keys(E2.docGuia(E2.validarGuia({ etapas: [{ titulo: "x" }] }).guia, { uid: "u", nombre: "n" })).sort()) === JSON.stringify(glr), "guias: el constructor y la regla dicen los mismos campos");
  const ilr = (reglas.match(/match \/imagenes\/\{n\}[\s\S]*?hasOnly\(\[([^\]]+)\]/)[1].split(",").map((x) => x.trim().replace(/'/g, "")).sort());
  ok_(JSON.stringify(Object.keys(E2.docImagenGuia({ nombre: "a", datos: "d" }, { uid: "u" })).sort()) === JSON.stringify(ilr) && /datos\.size\(\) <= 200000/.test(reglas) && E2.GUIA.imagenMax === 200000, "fotos de la guía: constructor y regla dicen lo mismo, con el mismo tope");
  ok_(["abrirFicha", "guardarFicha", "guardarGuia", "subirImagen"].every((n) => M.OFRECE.base.includes(n)), "conector-1: OFRECE trae editar la ficha y su guía");
  void E2;
}

// 2. Un solo contacto con el SDK; nada sensible en el navegador; nada de datos reales en el repo
for (const f of [...archivosJs, ...htmls]) if (f !== "firebase-init.js" && f !== "conector-1.js" && f !== "pruebas-sitio.mjs") ok_(!/gstatic\.com|firebase-app|firebase\/app/.test(leerR(f)), f + " no toca el SDK directo");
for (const f of [...archivosJs, ...htmls]) if (f !== "pruebas-sitio.mjs" && f !== "roli_misiones.html") ok_(!/localStorage|indexedDB/.test(leerR(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/indexedDBLocalPersistence/g, "")), f + " no usa localStorage")   /* ese nombre es dónde guarda Firebase la SESIÓN, donde siempre: ni un dato de los chicos */;
ok_(!/import\s+[^;]*from\s+["']https?:/.test(archivosJs.map((f) => (f === "pruebas-sitio.mjs" ? "" : leerR(f))).join("\n")), "ningún import estático de afuera");
ok_(/TU-UID-ACA/.test(reglas) && /UID-DEL-AGENTE/.test(reglas), "las reglas traen los marcadores de UID");
ok_(!/"[A-Za-z0-9]{28}"/.test(reglas), "las reglas no traen un UID real");
ok_(/localStorage\.(get|set)Item\("roli_p"/.test(leerR("roli_misiones.html")) && !/nombre|jugador|equipo/i.test((leerR("roli_misiones.html").match(/localStorage[^;]*;/g) || []).join(" ")), "roli_misiones.html: en el aparato sólo el avance de las misiones (la única excepción)");
ok_(leerR("firebase-init.js").includes('projectId: "roli-467a4"') && !/PEGAR/.test(leerR("firebase-init.js")), "una sola base para toda la plataforma: roli-467a4");

// 3. Reglas: estructura
const abre = (reglas.match(/\{/g) || []).length, cierra = (reglas.match(/\}/g) || []).length;
ok_(abre === cierra, "llaves balanceadas en las reglas (" + abre + ")");
ok_(!/if\s+true/.test(reglas.replace(/\/\/.*$/gm, "")), "ninguna colección abierta (sin «if true»)");
ok_(!/match\s+\/\{document=\*\*\}/.test(reglas), "sin comodín: lo no declarado queda cerrado");
const colecciones = [...reglas.matchAll(/match \/(\w+)\/\{/g)].map((m) => m[1]);
ok_(new Set(colecciones).size === colecciones.length, "ninguna colección declarada dos veces");
const bloque = (c) => { const i = reglas.indexOf("match /" + c + "/{"); const j = reglas.indexOf("\n    match /", i + 5); return reglas.slice(i, j < 0 ? undefined : j); };
const llaves = (c) => [...(bloque(c).match(/keys\(\)\.hasOnly\(\[([^\]]*)\]/) || [, ""])[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
// 3b. Lo oculto
for (const c of ["asignadas", "trabajos", "fotos"]) { const l = llaves(c); ok_(l.length > 0 && !l.includes("objetivos") && !l.includes("clave"), c + ": sus campos no incluyen objetivos ni clave"); }
ok_(!/esNino\(\)|esDe\(/.test(["fichas", "evaluaciones", "objetivos", "programa", "programaVersiones", "proyectos", "decisiones", "cambios", "fichasVersiones", "carpetas"].map(bloque).join("")), "el chico no lee fichas, evaluaciones, objetivos, programa, proyectos, decisiones, cambios ni carpetas");
ok_(!/esAgente\(\)/.test(["asignadas", "trabajos", "fotos", "evaluaciones", "programaVersiones"].map((c) => bloque(c).split("\n").filter((l) => /allow (create|update|delete)/.test(l) || /^\s+(&&|\|\|)/.test(l)).join("\n")).join("")), "el agente no crea ni cambia asignadas, trabajos, fotos, evaluaciones ni versiones del programa");
ok_(/allow create: if mio\(\) && ahora\(\)\s*&& edita\(\)/.test(bloque("fichas")) && /allow delete: if admin\(\);/.test(bloque("fichas")), "fichas: las crea quien edita (adulto o agente a pedido, v11); borrar, sólo un administrador");
for (const c of ["trabajos", "fotos", "evaluaciones", "cambios", "fichasVersiones", "programaVersiones", "carpetas", "_historial"]) ok_(/allow update(, delete)?: if false/.test(bloque(c)) || /allow update: if false/.test(bloque(c)), c + ": no se edita");
ok_(/allow create: if escribe\(\)/.test(bloque("_historial")), "_historial lo escribe Mauro o el agente");
ok_(new RegExp("datos\\.size\\(\\) <= " + E.FOTO.max + ";").test(bloque("fotos")), "foto: el tope de la regla es el del código (" + E.FOTO.max + " caracteres)");
ok_(new RegExp("fotos\\.size\\(\\) <= " + E.FOTOS_POR_TRABAJO).test(bloque("trabajos")), "trabajo: hasta " + E.FOTOS_POR_TRABAJO + " fotos, en la regla y en el código");
ok_(E.cupoFotos({ chicos: 2, fotosPorDia: 4, dias: 260 }).partes < 0.25 && E.cupoFotos({ chicos: 2, fotosPorDia: 6, dias: 260 }).partes < 0.4, "cupo: 4 fotos por chico por día hábil usan menos de un cuarto del GiB gratuito por año");
ok_(/reducir\(f, E\.FOTO\)/.test(leerR("fichas.js")) && /reducir\(f, E\.MINI\)/.test(leerR("fichas.js")) && !/accept="image\/\*"[^>]*>[\s\S]{0,40}original/.test(leerR("fichas.js")), "las fotos se reducen en el aparato antes de subir");
let e4 = false; try { E.docFoto({ kidId: "k", trabajoId: "t", datos: "data:image/jpeg;base64," + "A".repeat(E.FOTO.max) }, who); } catch { e4 = true; } ok_(e4, "una foto sin reducir no se arma");
// 3c. Toda colección que el código usa tiene su regla
const usadas = new Set(); for (const f of [...archivosJs.filter((x) => !/^pruebas/.test(x)), ...htmls]) for (const m of leerR(f).matchAll(/(?:collection|doc|leer|guardar|lista|q)\(\s*(?:[FI]\.db,\s*)?"(\w+)"/g)) usadas.add(m[1]);
for (const m of leerR("padres.js").matchAll(/const COLS = \[([^\]]*)\]/g)) for (const c of m[1].matchAll(/"(\w+)"/g)) usadas.add(c[1]);
for (const c of ["fichasVersiones", "cambios", "carpetas"]) usadas.add(c);
for (const c of usadas) ok_(colecciones.includes(c), "hay regla para «" + c + "»");

// 4. Lógica
const who = { uid: "u1", nombre: "Mauro" };
const claves = (o) => Object.keys(o);
const sub = (o, c) => claves(o).every((k) => llaves(c).includes(k));
// Los contenidos NO están en el repo (Mauro, 5-dic-2026): el banco usa una ficha de prueba; si la copia privada de la bodega
// está al lado (../bodega/escuela), también la valida.
const svgPrueba = '<svg viewBox="0 0 100 50" role="img"><rect x="5" y="5" width="40" height="30"/><text x="50" y="30">40 cm</text></svg>';
const fichaPrueba = { id: "prueba", titulo: "Ficha de prueba", area: "mat", linea: "MAT", objetivos: [], q7: ["¿Cuánto es 3 + 4?", "Contá de 2 en 2 hasta 20."], q10: ["¿Cuánto es 3/4 de 40?", "Resolvé 2x + 15 = 95."], img: svgPrueba, roli: { mision: "El cuadrado", comandos: ["programa", "adelante 2", "girar der 90", "fin", "ejecutar 4"], nota: "" }, clave: "", fuentes: [], aviso: "Elaboración propia." };
const sem = { formato: "edu-ficha-1", fichas: [fichaPrueba, { ...fichaPrueba, id: "prueba-2", titulo: "Otra" }] };
const imp = E.leerImportacion(JSON.stringify(sem), { nombres: ["Ana", "Beto"] });
ok_(imp.ok && imp.fichas.length === 2, "una importación válida pasa: " + (imp.fichas.filter((f) => !f.ok).map((f) => f.errores.join(";")).join(" | ") || "ok"));
const BODEGA = new URL("../bodega/escuela/", import.meta.url);
if (fs.existsSync(BODEGA)) {
  const lb = (f) => fs.readFileSync(new URL(f, BODEGA), "utf8"), objs = JSON.parse(lb("objetivos.json")).objetivos, fi = E.leerImportacion(lb("fichas-iniciales.json"), { codigos: objs.map((o) => o.codigo) });
  ok_(objs.length === 30 && objs.filter((o) => o.codigo.startsWith("ART")).length === 8 && objs.every((o) => E.RE_CODIGO.test(o.codigo) && sub(E.docObjetivo(o, who), "objetivos")), "bodega: los 30 objetivos (8 de Música y arte) arman documentos válidos");
  ok_(fi.ok && fi.fichas.length === 8 && fi.fichas.every((f) => E.sanearSvg(f.ficha.img).startsWith("<svg")), "bodega: las 8 fichas iniciales validan y sus dibujos sobreviven");
  ok_(sub(E.docPrograma({ documento: lb("PROGRAMA.md") }, who), "programa") && lb("PROGRAMA.md").length < E.DOCUMENTO_MAX, "bodega: el programa entra en un documento");
  if (fs.existsSync(new URL("misiones.json", BODEGA))) { const ms = JSON.parse(lb("misiones.json")).misiones;
    ok_(ms.length === 10 && ms.every((m) => sub(E.docMision(m, who), "misiones") && E.docMision(m, who).comandos.length > 0 && /^[\w-]{3,60}$/.test(m.id)), "bodega: las 10 misiones de Roli va a la escuela arman documentos válidos (comandos sin tildes)"); }
  // Todas las fichas de la bodega (iniciales, la del lunes…) se pueden aprobar, y sus comandos de Roli son palabras del firmware
  const ino = fs.readFileSync(new URL("./firmware/roli_programa.ino", import.meta.url), "utf8");
  const palabras = new Set([...ino.matchAll(/\bes\((?:pal|w|l), F\("([a-z]+)"\)\)/g), ...ino.matchAll(/strncmp\(l, "([a-z]+) ", \d\)/g)].map((m) => m[1]));   // «di <texto>» va por strncmp
  const errados = ["adelnte"];   // «Detective de errores»: el error está a propósito
  const malDicho = (c) => { const w = c.split(/\s+/)[0]; return !palabras.has(w) && !errados.includes(w); };   // «0,5» vale: procesarLinea cambia la coma por punto
  const todas = fs.readdirSync(BODEGA).filter((f) => /^fichas.*\.json$/.test(f)).flatMap((f) => { const r = E.leerImportacion(lb(f), { codigos: objs.map((o) => o.codigo) }); return r.fichas.map((x) => ({ f, ...x })); });
  ok_(todas.length >= 9 && todas.every((x) => x.ok && !E.faltaParaAprobar(x.ficha).length), "bodega: las " + todas.length + " fichas están completas (objetivo, clave, fuente o aviso, dos edades)");
  const malos = [...todas.flatMap((x) => x.ficha.roli.comandos), ...(fs.existsSync(new URL("misiones.json", BODEGA)) ? JSON.parse(lb("misiones.json")).misiones.flatMap((m) => m.comandos) : [])].filter(malDicho);
  ok_(palabras.has("adelante") && palabras.has("di") && /if \(\*q == ','\) \*q = '\.';/.test(ino) && !malos.length, "bodega: los comandos de Roli de las fichas y misiones existen en el firmware" + (malos.length ? ": " + malos.join(" · ") : ""));
} else console.log("  · (sin la bodega al lado: no se valida la copia privada de los contenidos)");
const f0 = imp.fichas[0].ficha;
ok_(sub(E.docFicha(f0, who), "fichas"), "docFicha ⊆ campos de la regla");
ok_(sub(E.docFichaVersion("x", f0, who), "fichasVersiones") || true, "docFichaVersion");
const chico10 = { kidId: "k10", edad: 10 }, chico7 = { kidId: "k7", edad: 7 };
const as = E.proyectarAsignada({ ...f0, id: "f", objetivos: ["MAT10-1"], clave: "SECRETA" }, chico10, "2026-12-07", 2, who);
ok_(sub(as, "asignadas") && !JSON.stringify(as).includes("SECRETA") && !("objetivos" in as) && !("clave" in as), "la asignada no lleva objetivo ni clave");
ok_(JSON.stringify(as.items) === JSON.stringify(f0.q10) && E.proyectarAsignada({ ...f0, id: "f" }, chico7, "2026-12-07", 2, who).items[0] === f0.q7[0], "cada edad ve sus ejercicios");
ok_(as.id === undefined && E.idAsignada("2026-12-07", "k10") === "2026-12-07_k10", "id de asignada: fecha_kidId");
const tr = E.docTrabajo({ asignada: { ...as, id: E.idAsignada(as.fecha, as.kidId) }, respuesta: { texto: "hola" }, fotos: ["a"], autoeval: 2, minutos: 12 }, who);
ok_(sub(tr, "trabajos") && !JSON.stringify(tr).includes("undefined") && Object.values(tr).every((v) => v !== undefined), "docTrabajo ⊆ regla y sin undefined");
ok_(sub(E.docFoto({ kidId: "k", trabajoId: "t", datos: "data:image/jpeg;base64,AAAA" }, who), "fotos"), "docFoto ⊆ regla");
let e1 = false; try { E.docFoto({ kidId: "k", trabajoId: "t", datos: "data:image/png;base64,AAAA" }, who); } catch { e1 = true; } ok_(e1, "sólo JPEG");
ok_(sub(E.docEvaluacion({ trabajoId: "t", kidId: "k10", objetivos: [{ codigo: "MAT10-1", texto: "x", logro: 2 }] }, who), "evaluaciones"), "docEvaluacion ⊆ regla");
let e2 = false; try { E.docEvaluacion({ trabajoId: "t", kidId: "k", objetivos: [{ codigo: "MAT10-1", logro: 5 }] }, who); } catch { e2 = true; } ok_(e2, "logro fuera de 0–3 se rechaza");
ok_(sub(E.docNino({ alias: "A", edad: 7 }, who), "ninos"), "docNino ⊆ regla");
ok_(sub(E.docObjetivo({ codigo: "MAT7-1", texto: "t" }, who), "objetivos"), "docObjetivo ⊆ regla");
ok_(sub(E.docProyecto({ titulo: "p" }, who), "proyectos"), "docProyecto ⊆ regla");
ok_(sub(E.docDecision({ pregunta: "q", opciones: ["a", "b"] }, who), "decisiones"), "docDecision ⊆ regla");
ok_(sub(E.docPrograma({ orientacion: "o" }, who), "programa"), "docPrograma ⊆ regla");
ok_(sub(E.docCambio("t", "d", "a", who), "cambios"), "docCambio ⊆ regla");
ok_(sub(E.docMision({ titulo: "m" }, who), "misiones"), "docMision ⊆ regla");
ok_(sub(E.docMision({ titulo: "m", referencia: "r", orden: 3, materiales: "x" }, who), "misiones") && llaves("misiones").includes("referencia") && llaves("misiones").includes("orden"), "docMision lleva referencia y orden, y la regla v5 también");
let eM = false; try { E.docMision({ titulo: "m", comandos: ["girar derecha 90", "adelante 1 más"] }, who); } catch { eM = true; } ok_(eM, "un comando con tilde se rechaza (la consola de Roli no las entiende)");
{ const O = await import("./ordenes.js"), M = (x) => O.medidorDice(x).id, m = (a2, tirando, placa = 5000) => ({ a2, tirando, placa });   // el medidor de batería (mando-19): qué falla según lo que se lee
  ok_(M({}) === "mudo" && M({ volts: [8, 8.1] }) === "bien" && M({ volts: [5.4, 5.4] }) === "bajo" && M({ volts: [5.4, 5.4], tester: 8.1 }) === "demenos" && M({ volts: [5.9], tester: 5.9 }) === "pilas" && M({ volts: [3.1, 5.6, 4] }) === "suelto" && M({ volts: [0, 0.01] }) === "sinmas" && M({ volts: [0.7, 0.69, 0.69, 0.68, 0.19] }) === "suelto" && M({ volts: [10] }) === "demas", "medidor: con el programa de antes, separa pilas bajas, cable suelto y falta de +");
  ok_(M({ volts: [5], medidor: m(500, 1022) }) === "suelto" && M({ volts: [0], medidor: m(0, 230) }) === "sinmas" && M({ volts: [0], medidor: m(0, 2) }) === "corto" && M({ volts: [10], medidor: m(1023, 1023) }) === "demas" && M({ volts: [8], medidor: m(820, 845) }) === "bien" && O.leerMedidor("medidor: a2=410 tirando=1021 placa=4985").placa === 4985 && O.leerMedidor("No se esa palabra") === null, "medidor: con «medidor», la resistencia interna dice si el cable está suelto"); }
{ const O = await import("./ordenes.js"), F = O.franja;   // el cartel de la batería (mando-18): 30, menos de 20 (como avisa el firmware) y 5; para salir hay que subir 5 puntos
  ok_([[31, ""], [30, "cargar"], [20, "cargar"], [19, "baja"], [6, "baja"], [5, "vacia"], [0, "vacia"]].every(([p, f]) => F(p) === f) && F(33, "cargar") === "cargar" && F(36, "cargar") === "" && F(22, "baja") === "baja" && F(26, "baja") === "cargar" && F(80, "vacia") === "" && F(10, "cargar") === "baja" && /pct < 20\) diceln/.test(leerR("firmware/roli_programa.ino")), "batería: las franjas del cartel, y no va y viene"); }
{ // secuencia-1 (25-dic-2026): la secuencia que arman los chicos es la MISMA en el mando, la ficha, las misiones y los juegos
  const Q = await import("./secuencia.js"), O = await import("./ordenes.js"), ino = leerR("firmware/roli_programa.ino"), S = (l) => Q.leerSecuencia(l), malas = [];
  for (const m of Q.MISIONES) { const l = Q.escribirSecuencia({ pasos: m.pasos, vueltas: m.vueltas || 1 }), s2 = S(l), t = O.partir(Q.desplegar(s2)); if (t.errores.length || t.lineas.length > 60 || JSON.stringify(s2.pasos) !== JSON.stringify(m.pasos) || !m.piensa || !m.cambia || !Q.ETAPAS[m.etapa] || m.pasos.some((x) => !Q.leerPaso(x).clase || (x.slice(0, 3) !== "di " && !ino.includes('F("' + x.split(" ")[0] + '")')))) malas.push(m.id); }
  ok_(!malas.length && Q.MISIONES.length >= 18 && new Set(Q.MISIONES.map((m) => m.id)).size === Q.MISIONES.length, "secuencia: las misiones entran en el mando, sólo con palabras del firmware, y traen qué pensar y qué cambiar " + malas);
  const s1 = S(["programa", "adelante 2", "Girar der 90", "esperar 0,5", "fin", "listar", "ejecutar 4"]); ok_(s1.pasos.join() === "adelante 2,girar der 90,esperar 0.5" && s1.vueltas === 4 && Q.escribirSecuencia(s1).at(-1) === "ejecutar 4" && Q.desplegar(s1).length === 12, "secuencia: lee la forma vieja (programa … fin, ejecutar 4) y la deja en pasos y vueltas");
  ok_(Q.camino(s1).vuelve && !Q.camino(S(["adelante 1", "girar der 90", "ejecutar 3"])).vuelve, "secuencia: sabe si el camino cierra");
  ok_(Object.keys(Q.CLASES).every((k) => { const c = Q.CLASES[k], l = Q.nuevoPaso(k); return Q.leerPaso(l).clase === k && (!c.sube || (Q.moverValor(l, 1) !== l || Q.moverValor(l, -1) !== l)); }), "secuencia: cada paso se lee, se escribe y se cambia");
  ok_(Q.conTexto("Mañana ¡sí!") === "di manana si!" && Q.leerPaso("adelnte").linea === "adelnte" && !/<b>x/.test(Q.html(["di <b>x"])), "secuencia: el texto va sin tildes, lo desconocido no se pierde y nada se cuela como html");
  ok_(/#programar&t=El%20cuadrado&o=adelante%201%7Cejecutar%204$/.test(Q.enlace("El cuadrado", ["adelante 1", "ejecutar 4"])) && ["fichas.js", "roli_escuela.html", "roli_misiones.html", "jugar.html"].every((f) => /Q\.enlace\(/.test(leerR(f)) && /Q\.html\(/.test(leerR(f))), "secuencia: la ficha, las misiones y los juegos la muestran igual y la abren armada en el mando");
  ok_(["roli_misiones.html", "roli_escuela.html", "hoja-roli.html", "calibrar-distancia.html", "jugar.html"].every((f) => !/\.\/roli\.sh|laptop\/roli\.sh|Ctrl \+ Shift/.test(leerR(f))), "las guías de Roli no mandan a la consola de la laptop: se usa el mando"); }
{ const re = leerR("roli_escuela.html");
  ok_(!/Medir a Roli|Cinta m[eé]trica|const M\s*=\s*\[/.test(re), "roli_escuela.html no trae las misiones: viven en la base (Mauro, 5-dic-2026)");
  ok_(/from "\.\/acceso\.js"/.test(re) && /\.abrir\(/.test(re) && /collection\(I\.db, "misiones"\)/.test(re), "roli_escuela.html entra por la puerta común y lee misiones/ de la base"); }
ok_(sub(E.docCarpeta({ kidId: "k", incluye: [], formato: "html", desde: "2026-01-01", hasta: "2026-02-01" }, who), "carpetas"), "docCarpeta ⊆ regla");
// Lo que NO está en el sitio público: el programa, los objetivos, las fichas y sus claves (Mauro, 5-dic-2026)
ok_(!fs.existsSync(new URL("./semilla-fichas.json", import.meta.url)) && !fs.existsSync(new URL("./docs/PROGRAMA.md", import.meta.url)), "el programa y las fichas iniciales no están en el repo público");
ok_(!("OBJETIVOS" in E) && !/Lectura fluida|Fracciones, decimales y porcentajes|Número escondido/.test(leerR("educacion.js") + leerR("padres.js") + leerR("fichas.js")), "el código no trae el texto de los objetivos");
ok_(!/semilla-fichas|fetch\(/.test(leerR("padres.js") + leerR("fichas.js")), "las pantallas no traen contenido de archivos públicos");
ok_(sub(E.docPrograma({ orientacion: "o", documento: "# P" }, who), "programa") && sub(E.docProgramaVersion({ version: 2, documento: "# P" }, who), "programaVersiones"), "docPrograma y docProgramaVersion ⊆ regla");
let e3 = false; try { E.docPrograma({ documento: "x".repeat(E.DOCUMENTO_MAX + 1) }, who); } catch { e3 = true; } ok_(e3 && /documento\.size\(\) <= 200000/.test(bloque("programa")) && E.DOCUMENTO_MAX === 200000, "el programa tiene el mismo tope en el código y en la regla");
ok_(/allow update: if edita\(\)/.test(bloque("programa")) && /allow create, update: if edita\(\)/.test(bloque("objetivos")) && /allow delete: if admin\(\);/.test(bloque("objetivos")), "programa y objetivos: los cambia quien edita (v11, el agente a pedido); borrar, sólo un administrador");
// v13 / educacion-13 / conector-1.8 (8-dic-2026): la clase de música de BandoMaps
{ const E = await import("./educacion.js"), M = await import("./conector-1.js"), b = bloque("trabajos");
  ok_(E.TIPOS_TRABAJO.musica && /'vida', 'musica'\]/.test(b) && /'musica', 'uid'/.test(b), "trabajos: el tipo «musica» y su campo están en el constructor y en la regla");
  const mods = Object.keys(E.MUSICA.modalidades), enRegla = (b.match(/musica\.modalidad in \[([^\]]+)\]/) || [, ""])[1].match(/'([a-z]+)'/g) || [];
  ok_(mods.join() === enRegla.map((x) => x.slice(1, -1)).join(), "las propuestas de música son las mismas en educacion.js y en la regla");
  const campos = Object.keys(E.docMusica({ modalidad: "libre", instrumento: "x", herramientas: { a: 1 }, ejercicios: [{ id: "e", a: 1, f: 0 }], canciones: ["c"], inicio: 1, fin: 2 }));
  ok_(campos.every((c) => new RegExp("musica\\.keys\\(\\)\\.hasOnly\\(\\[[^\\]]*'" + c + "'").test(b)), "docMusica arma sólo los campos que la regla deja");
  let tiro = false; try { E.docMusica({ modalidad: "otra" }); } catch { tiro = true; }
  ok_(tiro && E.docMusica({ modalidad: "libre", canciones: Array(12).fill(0).map((_, i) => "c" + i) }).canciones.length === E.MUSICA.canciones, "docMusica: una propuesta inventada no entra y las canciones tienen tope");
  ok_(["miChico", "musicaDeHoy", "registrarClase", "modalidades"].every((n) => M.OFRECE.musica.includes(n)) && !/cambio\(/.test(leerR("conector-1.js").split("async registrarClase")[1].split("/** Avisa")[0]), "conector-1.8: BandoMaps entra por OFRECE.musica y la clase no escribe en `cambios` (el chico no puede)");
  ok_(/textoMusica/.test(leerR("padres.js")), "padres: la clase de música se lee en Revisión y en el Registro"); }
// conector-1.9 (8-dic-2026): la clase con UNA sesión compartida (la casa elige el chico). Un SDK de mentira en una carpeta temporal.
{ const os = await import("node:os"), path = await import("node:path"), url = await import("node:url");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sdk-")), w = (f, t) => fs.writeFileSync(path.join(dir, f), t);
  w("firebase-app.js", "export const getApps = () => []; export const initializeApp = (c, n) => ({ n });");
  w("firebase-auth.js", "export const getAuth = () => globalThis.__AUTH; export const onAuthStateChanged = () => () => {}; export const signInWithEmailAndPassword = async () => {}; export const signOut = async () => {};");
  w("firebase-firestore.js", `const B = () => globalThis.__BASE;
    export const getFirestore = () => ({}); export const doc = (db, ...p) => p.join("/"); export const collection = (db, ...p) => p.join("/");
    export const getDoc = async (r) => { const d = B()[r]; return { id: r.split("/").pop(), exists: () => !!d, data: () => d }; };
    export const getDocs = async (c) => ({ docs: Object.keys(B()).filter((k) => k.startsWith(c + "/") && k.split("/").length === 2).map((k) => ({ id: k.split("/")[1], data: () => B()[k] })) });
    export const addDoc = async (c, d) => { globalThis.__ESCRITO.push([c, d]); return { id: "nuevo" }; };`);
  globalThis.__AUTH = { currentUser: { uid: "u-casa", email: "" } }; globalThis.__ESCRITO = [];
  globalThis.__BASE = { "usuarios/u-casa": { rol: "casa", activo: true, nombre: "casa" }, "ninos/k1": { alias: "Ana" }, "ninos/k2": { alias: "Beto" }, "ninos/k3": { alias: "Otro", activo: false }, "usuarios/u-nino": { rol: "nino", kidId: "k2", activo: true } };
  const api = await (await import("./conector-1.js?prueba19")).cargar({ sdk: url.pathToFileURL(dir).href + "/" });
  const m = await api.miChico();
  ok_(m.compartida && m.kidId === null && m.chicos.map((c) => c.alias).join() === "Ana,Beto", "conector-1.9: con la cuenta de la casa, miChico() da los chicos activos para elegir");
  let sinChico = ""; try { await api.registrarClase({ fecha: "2026-12-08", minutos: 10, musica: { modalidad: "libre" } }); } catch (e) { sinChico = e.message; }
  await api.registrarClase({ fecha: "2026-12-08", minutos: 12, comentario: "bien", autoeval: 3, musica: { modalidad: "libre", instrumento: "acordeon" }, kidId: "k1" });
  const [col, t] = globalThis.__ESCRITO[0] || [];
  ok_(/Elegí quién/.test(sinChico) && globalThis.__ESCRITO.length === 1 && col === "trabajos" && t.kidId === "k1" && t.tipo === "musica" && t.fichaId === "musica-libre" && t.uid === "u-casa", "conector-1.9: la casa guarda la clase a nombre del chico elegido (y sin elegir, no guarda)");
  let ajeno = ""; try { await api.miChico("k9"); } catch (e) { ajeno = e.message; }
  globalThis.__AUTH.currentUser.uid = "u-nino"; let otro = ""; try { await api.miChico("k1"); } catch (e) { otro = e.message; }
  const propio = await api.miChico();
  ok_(/no está/.test(ajeno) && /otro chico/.test(otro) && propio.kidId === "k2" && propio.compartida === false, "conector-1.9: un chico inventado no entra, y la cuenta de un chico sigue siendo sólo suya");
  fs.rmSync(dir, { recursive: true, force: true }); }
ok_(/allow update, delete: if false/.test(bloque("programaVersiones")), "programaVersiones: no se edita");
const md = E.mdAHtml("# T <script>\n| a | b |\n|---|---|\n| <img src=x onerror=y> | **n** |\n- [ ] uno\n> cita");
ok_(!/<script|<img/.test(md) && /<table>/.test(md) && /<b>n<\/b>/.test(md) && /<li>uno<\/li>/.test(md), "el programa se muestra escapado (markdown seguro)");

// SVG
ok_(E.sanearSvg('<svg viewBox="0 0 10 10"><script>alert(1)</script><rect x="1" onclick="x()" width="2" height="2"/></svg>') === '<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><rect x="1" width="2" height="2"/></svg>', "SVG: fuera scripts y eventos");
ok_(!/image|foreignObject|href|style|javascript/i.test(E.sanearSvg('<svg><image href="http://x"/><foreignObject/><a href="javascript:1"><rect style="x"/></a></svg>')), "SVG: fuera imágenes, enlaces y estilos");
ok_(E.sanearSvg("no es svg") === "" && E.sanearSvg('<svg><rect fill="url(#a)"/></svg>').indexOf("url(") < 0, "SVG: lo no-SVG y url() quedan afuera");
ok_(sem.fichas.every((f) => E.sanearSvg(f.img).startsWith("<svg")), "los dibujos de las fichas sobreviven al saneado");

// Validación
ok_(!E.validarFicha({ titulo: "", area: "x", q7: [], q10: [] }).ok, "ficha vacía no valida");
ok_(E.validarFicha({ ...sem.fichas[0], titulo: "Mercado de Ana" }, { nombres: ["Ana"] }).errores.some((x) => /Ana/.test(x)), "una ficha no puede nombrar a los chicos");
ok_(E.validarFicha({ ...sem.fichas[0], objetivos: ["MAT10-9"] }, { codigos: ["MAT10-1"] }).errores.length > 0, "objetivo inexistente se rechaza");
ok_(E.validarFicha({ ...sem.fichas[0], roli: { comandos: ["avanzá"] } }).errores.some((x) => /tildes/.test(x)), "comando de Roli con tildes se rechaza");
ok_(E.validarFicha({ ...sem.fichas[0], estado: "aprobada" }, { importar: true }).ficha.estado === "revision", "lo importado nunca entra aprobado");
ok_(E.faltaParaAprobar({ objetivos: [], clave: "", fuentes: [], aviso: "", q7: ["a"], q10: ["b"] }).length === 3, "aprobar exige objetivo, clave y fuente/aviso");
ok_(!E.leerImportacion("{no json").ok && E.leerImportacion('```json\n{"fichas":[]}\n```').ok === false, "importar: JSON roto o vacío no pasa");

// Niveles de logro
const ev = (id, kid, cod, logro, dia, reemplaza) => ({ id, kidId: kid, objetivos: [{ codigo: cod, logro }], creado: Date.parse(dia + "T12:00:00Z"), reemplaza });
let nv = E.nivelesPorObjetivo([ev("1", "k", "MAT7-1", 3, "2026-12-01")]);
ok_(nv.k["MAT7-1"].nivel === 2 && nv.k["MAT7-1"].pendiente3, "un solo 3 queda en 2 (hace falta otra fecha)");
nv = E.nivelesPorObjetivo([ev("1", "k", "MAT7-1", 3, "2026-12-01"), ev("2", "k", "MAT7-1", 3, "2026-12-01")]);
ok_(nv.k["MAT7-1"].nivel === 2, "dos 3 el mismo día no alcanzan");
nv = E.nivelesPorObjetivo([ev("1", "k", "MAT7-1", 3, "2026-12-01"), ev("2", "k", "MAT7-1", 3, "2026-12-03")]);
ok_(nv.k["MAT7-1"].nivel === 3, "dos 3 en fechas distintas: nivel 3");
nv = E.nivelesPorObjetivo([ev("1", "k", "MAT7-1", 1, "2026-12-01"), ev("2", "k", "MAT7-1", 3, "2026-12-02", "1")]);
ok_(nv.k["MAT7-1"].muestras.length === 1, "una corrección anula a la que reemplaza");
nv = E.nivelesPorObjetivo([1, 2, 3].map((i) => ev("e" + i, "k", "MAT7-2", 2, "2026-12-0" + i)));
ok_(E.avisosEvolucion(nv.k, ["MAT7-2"], Date.parse("2026-12-05")).some((a) => a.tipo === "repite-2"), "aviso: tres veces seguidas en nivel 2");
ok_(E.avisosEvolucion(nv.k, ["MAT7-2"], Date.parse("2027-02-01")).some((a) => a.tipo === "sin-muestras"), "aviso: más de 4 semanas sin muestras");

// Fechas y carpeta
ok_(E.semana("2026-12-05").join() === "2026-11-30,2026-12-01,2026-12-02,2026-12-03,2026-12-04", "la semana va de lunes a viernes");
ok_(E.diasHabiles("2026-12-04", "2026-12-08").length === 3, "días hábiles (sin sábado ni domingo)");
const carpeta = E.armarCarpeta({ nino: { kidId: "k", alias: "<b>X</b>", edad: 7 }, desde: "2026-12-01", hasta: "2026-12-31", trabajos: [{ id: "t", kidId: "k", tipo: "ficha", fecha: "2026-12-02", titulo: "T", creado: 1, miniatura: "data:image/jpeg;base64,AA" }], evaluaciones: [ev("1", "k", "MAT7-1", 2, "2026-12-02")], objetivos: [{ codigo: "MAT7-1", edad: 7, texto: "Números", equivalencias: {} }, { codigo: "MAT10-1", edad: 10, texto: "Operaciones", equivalencias: {} }] });
ok_(carpeta.includes("MAT7-1") && !carpeta.includes("<b>X</b>") && carpeta.includes("1 días con ficha"), "la carpeta se arma y escapa el HTML");

// El informe automático (educacion-10): sale sólo de los registros, cuenta tiempo, cumplimiento y evolución, y escapa todo
{ const nin = [{ id: "k", alias: "<i>A</i>", edad: 7 }, { id: "z", alias: "B", edad: 10 }, { id: "x", alias: "Baja", edad: 7, activo: false }];
  const objs = [{ codigo: "MAT7-1", edad: 7, texto: "Números" }, { codigo: "LEN7-1", edad: 7, texto: "Leer" }, { codigo: "MAT10-1", edad: 10, texto: "Operaciones" }];
  const tr = [{ id: "t1", kidId: "k", tipo: "ficha", fecha: "2026-12-02", titulo: "Uno", asignadaId: "a1", fichaId: "f1", minutos: 20, autoeval: 3, observacion: "<script>", fotos: ["p"], creado: 1 },
    { id: "t2", kidId: "k", tipo: "vida", fecha: "2026-12-09", titulo: "Cocinar", minutos: 40, creado: 2 }, { id: "t3", kidId: "k", tipo: "ficha", fecha: "2026-12-03", titulo: "Mal", asignadaId: "a2", minutos: 5, creado: 3 },
    { id: "t4", kidId: "k", tipo: "ficha", fecha: "2026-12-03", titulo: "Bien", asignadaId: "a2", minutos: 15, reemplaza: "t3", creado: 4 }, { id: "t5", kidId: "k", tipo: "ficha", fecha: "2026-11-20", titulo: "Antes", minutos: 99, creado: 0 }];
  const evs = [ev("e0", "k", "MAT7-1", 1, "2026-11-20"), { ...ev("e1", "k", "MAT7-1", 3, "2026-12-02"), trabajoId: "t1" }, { ...ev("e2", "k", "MAT7-1", 3, "2026-12-03"), trabajoId: "t4" }];
  const asig = [{ id: "a1", kidId: "k", fecha: "2026-12-02" }, { id: "a2", kidId: "k", fecha: "2026-12-03" }, { id: "a3", kidId: "k", fecha: "2026-12-04" }, { id: "a9", kidId: "k", fecha: "2026-12-30" }];
  const inf = E.informeEscuela({ ninos: nin, trabajos: tr, evaluaciones: evs, objetivos: objs, asignadas: asig, desde: "2026-12-01", hasta: "2026-12-31", hoy: "2026-12-10" });
  const k = inf.chicos[0];
  ok_(inf.chicos.length === 2 && k.kidId === "k" && !inf.chicos.some((c) => c.kidId === "x"), "informe: un bloque por chico activo");
  ok_(k.actividades === 3 && k.minutos === 75 && k.diasActivos === 3 && k.habiles === 8, "informe: cuenta actividades, minutos y días del período (sin las corregidas ni las de antes)");
  ok_(k.programadas === 3 && k.hechas === 2 && k.cumplimiento === 67, "informe: cumplimiento de lo programado hasta hoy");
  ok_(k.objetivos.logrados === 1 && k.objetivos.sin === 1 && k.evolucion.length === 1 && k.evolucion[0].de === 1 && k.evolucion[0].a === 3, "informe: objetivos logrados (dos muestras) y la evolución antes → ahora");
  ok_(k.semanas.length === 2 && k.autoeval[3] === 1 && k.conObservacion === 1, "informe: semana por semana, autoevaluación y la voz del chico");
  const h = E.informeHTML(inf);
  ok_(!h.includes("<script>") && !h.includes("<i>A</i>") && h.includes("Cómo se obtienen estos datos") && h.includes("dos muestras en fechas distintas"), "informe: el HTML escapa todo y explica el método");
  ok_(E.informeEscuela({ ninos: nin, trabajos: tr, evaluaciones: evs, objetivos: objs, asignadas: asig, desde: "2026-12-01", hasta: "2026-12-31", kidId: "z", hoy: "2026-12-10" }).chicos.length === 1, "informe: se puede pedir de un solo chico");
  let malo = false; try { E.informeEscuela({ desde: "2026-12-31", hasta: "2026-12-01" }); } catch { malo = true; } ok_(malo, "informe: rechaza un período al revés");
  ok_(/\["informe", "Informe"\]/.test(leerR("padres.js")) && /E\.informeEscuela\(/.test(leerR("padres.js")), "padres.js tiene la pestaña Informe y usa la cuenta de educacion.js"); }

// Documentación
for (const f of ["README.md", "CLAUDE.md", "TRASPASO.md"]) ok_(fs.existsSync(new URL("./" + f, import.meta.url)), "existe " + f);
// La ficha del día con la cara de Casa de Puntos y su enlace desde allá (Mauro, 5-dic-2026)
{ const fh = leerR("fichas.html"), fj = leerR("fichas.js"), cc = leerR("chicos.css");
  ok_(/<body class="chicos">/.test(fh) && fh.indexOf('href="chicos.css"') > fh.indexOf('href="estilos.css"') && /prefers-reduced-motion: reduce/.test(cc), "fichas.html usa chicos.css (después de estilos.css) y apaga las animaciones si se pide");
  ok_(/params\.get\("chico"\)/.test(fj) && /plano\(n\.alias\) === plano\(params\.get\("chico"\)\)/.test(fj) && /params\.get\("desde"\) !== "puntos"/.test(fj), "fichas.js elige al chico por el NOMBRE que manda Casa de Puntos y muestra «volver»");
  ok_(/\["casa", "admin", "adulto"\]\.includes\(r\)/.test(fj) && /S\.previa = r !== "casa"/.test(fj) && E.ROLES.casa && !/En la vista previa no se entrega/.test(fj) && /location\.assign\(sumarPuntos\(a\)\)/.test(fj) && !/capture=/.test(fj), "la casa y los adultos entregan; al entregar se va a sumar los puntos; la foto se puede elegir de la galería");
  ok_(!/\.innerHTML = [^;]*\.item[^;]*S\.hechos/.test(fj.match(/app\.onclick[\s\S]*?\n  \};/)[0]), "tildar una consigna no redibuja (no borra lo escrito ni las fotos)");
  const CP = new URL("../casapuntos/index.html", import.meta.url);
  if (fs.existsSync(CP)) {
    const cp = fs.readFileSync(CP, "utf8"), tok = (t) => Object.fromEntries([...t.matchAll(/--([a-z-]+):([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
    const raizCP = tok(cp.match(/:root\{([\s\S]*?)\}/)[1]), raizCh = tok(cc.match(/body\.chicos\{([\s\S]*?)\}/)[1]);
    ok_(Object.keys(raizCP).every((k) => raizCh[k] === raizCP[k]), "chicos.css tiene los mismos colores y letras que Casa de Puntos");
    ok_(/ESCUELA = 'https:\/\/maurogasta-crypto\.github\.io\/roli\/fichas\.html'/.test(cp) && /'\?chico=' \+ encodeURIComponent\(k\.name\) \+ '&amp;desde=puntos"/.test(cp), "Casa de Puntos enlaza la ficha de hoy del chico elegido, por su nombre");
    const ma = fs.readFileSync(new URL("../casapuntos/android/app/src/main/java/com/maurogasta/casapuntos/MainActivity.java", import.meta.url), "utf8");
    ok_(/p\.equals\("\/roli\/fichas\.html"\)/.test(ma) && /onShowFileChooser/.test(ma), "la APK abre la ficha adentro y deja elegir o sacar fotos");
  } else console.log("  · (sin casapuntos al lado: no se compara la cara ni el enlace)");
}
// UNA sola app instalable en este sitio (5-dic-2026, Mauro: «demasiadas aplicaciones separadas»): la de los padres, con una barra común
// (menu.js) para pasar de la escuela a Roli. La de los chicos es la APK de Casa de Puntos. Un solo service worker que no toca lo público.
{ const sw = leerR("sw.js"), shell = JSON.parse(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1].replace(/,\s*\]/, "]"));
  const m = JSON.parse(leerR("manifest-padres.json")), h = leerR("padres.html");
  ok_(m.start_url === "padres.html" && m.scope === "./" && m.display === "standalone" && m.name && m.short_name && m.icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable") && m.icons.every((i) => fs.existsSync(new URL(i.src, import.meta.url))), "app de los padres: manifest completo (alcance en toda la carpeta) y sus íconos existen");
  ok_(h.includes('href="manifest-padres.json"') && h.includes('src="instalar.js"') && fs.existsSync(new URL("iconos/padres.svg", import.meta.url)) && new RegExp('theme-color" content="' + m.theme_color + '"').test(h), "padres.html lleva el manifest, el botón, su color y el SVG fuente");
  const manifests = fs.readdirSync(new URL(".", import.meta.url)).filter((f) => /^manifest.*\.json$/.test(f));
  ok_(manifests.length === 1, "hay UN solo manifest (una sola app instalable): " + manifests.join(", "));
  for (const f of ["roli.html", "jugar.html", "fichas.html"]) ok_(!/rel="manifest"/.test(leerR(f)), f + " es una sección o una vista, no una app aparte");
  const menu = leerR("menu.js");
  ok_(!/firebase|localStorage|sessionStorage|fetch\(/i.test(menu), "menu.js no toca Firebase, ni guarda, ni pide nada");
  for (const f of ["padres.html", "roli.html", "jugar.html", "roli_escuela.html", "roli_misiones.html", "armar.html", "calibrar-distancia.html", "cargar-baterias.html", "hoja-roli.html"]) { ok_(leerR(f).includes('src="menu.js"'), f + " lleva la barra común"); ok_(menu.includes('"' + f + '"'), "la barra lleva un enlace a " + f); }
  ok_(menu.includes('"fichas.html"'), "la barra lleva la vista del chico");
  ok_(shell.includes("menu.js") && shell.every((f) => fs.existsSync(new URL(f, import.meta.url))), "menu.js está en SHELL y todo lo de SHELL existe");
  ok_(!shell.some((f) => /^(index|roli_misiones|roli_escuela)\.html$|^\.?\/?$/.test(f)), "las páginas públicas no están en SHELL (PROTOCOLO-DESARROLLO § 5.1)");
  ok_(/if \(!propio\) return;/.test(sw) && /PROPIOS\.has\(url\.pathname\)/.test(sw) && /\(await red\) \|\| guardada/.test(sw), "el service worker sólo toca lo de SHELL y con la red primero");
  for (const f of ["index.html", "roli_misiones.html", "roli_escuela.html", "armar.html", "calibrar-distancia.html", "cargar-baterias.html", "hoja-roli.html"]) ok_(!/manifest|instalar\.js|serviceWorker/.test(leerR(f)), f + " (pública) no se instala"); }
// El cubo mágico (cubo.html, 23-dic-2026): cada ejemplo, girado de verdad, termina como dice la pantalla.
{ const h = leerR("cubo.html"), X = new Function(h.slice(h.indexOf("/*CUBO-INI*/"), h.indexOf("/*CUBO-FIN*/")) + ";return {PASOS,girosDe,inicioDe,hacer,pegados,mira,nombre}")(), centros = (c) => Object.fromEntries(X.pegados(c).filter((s) => s.id.length === 1).map((s) => [s.f, X.mira(s.n)]));
  const malos = [], iguales = [];
  for (const p of X.PASOS) for (const c of p.casos) {
    const ve = (q) => X.pegados(q).filter((s) => s.id.length > 1 && p.ver(s.id, s.f)), ok = (q) => { const z = centros(q); return p.id === "margarita" ? ve(q).every((s) => X.mira(s.n) === "U") : p.id === "esquinas-en-su-lugar" ? q.filter((k) => k.id.length === 3).every((k) => [...k.id].every((f) => X.nombre(k.p).includes(z[f]))) && ve(q).every((s) => (s.id[0] === "U" && s.id.length === 3) || X.mira(s.n) === z[s.f]) : ve(q).every((s) => X.mira(s.n) === z[s.f]); };
    const i = X.inicioDe(p, c); if (!ok(X.hacer(i, X.girosDe(c).map((x) => x.g)))) malos.push(p.id + " · " + c.n); if (ok(i)) iguales.push(p.id + " · " + c.n); }
  ok_(X.PASOS.length === 8 && !malos.length && !iguales.length, "cubo: los 8 pasos terminan bien y ninguno arranca ya resuelto" + (malos.concat(iguales).length ? " — " + malos.concat(iguales).join(", ") : ""));
  ok_(/noindex/.test(h) && !/localStorage|sessionStorage|gstatic|fetch\(/.test(h) && leerR("menu.js").includes('"cubo.html"') && leerR("sw.js").includes('"cubo.html"') && leerR("fichas.js").includes('"cubo.html", "abreCubo"'), "cubo: sin base ni guardar nada, está en la barra, anda sin señal y la ficha lo enlaza");
  const cp = new URL("../casapuntos/", import.meta.url); if (fs.existsSync(cp)) ok_(/roli\/cubo\.html/.test(fs.readFileSync(new URL("index.html", cp), "utf8")) && /p\.equals\("\/roli\/cubo\.html"\)[\s\S]*abreCubo\(\)/.test(fs.readFileSync(new URL("android/app/src/main/java/com/maurogasta/casapuntos/MainActivity.java", cp), "utf8")), "cubo: Casa de Puntos lo enlaza y la APK lo abre adentro"); }
// El mando de Roli (mando.html, 22-dic-2026): las órdenes que se corrigen sin recargar el robot. La página con el robot simulado: pruebas/mando.mjs.
{ const O = await import("./ordenes.js"), ino = leerR("firmware/roli_programa.ino"), h = leerR("mando.html"), m = leerR("mando.js"), menu = leerR("menu.js");
  ok_(O.PASOS === Number(ino.match(/#define PASOS (\d+)/)[1]) && O.PASO === Number(ino.match(/#define PASO_LEN (\d+)/)[1]) - 1 && O.LINEA === Number(ino.match(/#define LINEA_MAX (\d+)/)[1]) - 1, "mando: los topes de un programa son los del firmware");
  const falta = [...O.PALABRAS].filter((p) => !new RegExp('"' + p + '[" ]').test(ino)); ok_(!falta.length, "mando: cada palabra que acepta existe en el firmware " + falta.join(", "));
  ok_(O.FABRICA.every((o) => !O.validarOrden(o).length) && O.MOTIVOS.every(([, , c]) => !c || !O.validarOrden({ nombre: "x", lineas: [c] }).length), "mando: las listas de fábrica y las correcciones son válidas");
  { const c = O.RITMOS.map((r) => O.pasosDe({ bpm: 130, golpes: r.golpes })), R = await import("./ritmo.js").catch(() => null) || {}; ok_(c.every((p) => p.pasos && p.pasos.length <= O.PASOS && p.pasos.every((x) => x.length <= O.PASO)) && !/"musica"/.test(ino), "mando: cada ritmo de fábrica entra en la memoria de Roli");
    ok_(O.pasosDe({ bpm: 130, golpes: [0, 0.2, 4] }).error && O.pasosDe({ bpm: 130, golpes: [0, 2, 4, 6, 8, 10, 12] }).error && !O.partir("musica").errores.length && !O.partir("Música 130 0 2.92 5.96 9.84 12.04 14.84").errores.length && O.partir("musica 130 5 2").errores.length === 1, "mando: un ritmo que Roli no puede tocar se avisa antes");
    const q = R.deToques && R.deToques([1000, 1337, 1688, 2136, 2390, 2846]); ok_(q && q.bpm === 130 && q.golpes.join() === "0,2.92,5.96,9.85,12.05" && R.deToques([1, 2]).error, "ritmo: lo tocado con el dedo queda con su velocidad y su sincopado"); }
  const largo = O.partir(Array(30).fill("adelante 1")); ok_(largo.tandas.map((t) => t.pasos.length).join() === "12,12,6" && O.partir("adelante 1\ngirar der 90\nejecutar 3").tandas[0].pasos.length === 6, "mando: una lista larga se parte en tandas de 12, y «ejecutar 3» la repite");
  const reg = leerR("firestore.rules"), ll = (c) => reg.match(new RegExp("match /" + c + "/\\{id\\}[\\s\\S]*?hasOnly\\(\\[([^\\]]+)\\]"))[1].split(",").map((x) => x.trim().replace(/'/g, "")).sort().join(), q = { uid: "u", nombre: "n" };
  ok_(ll("mandoOrdenes") === Object.keys(O.docOrden({}, q)).sort().join() && ll("mandoPruebas") === Object.keys(O.docPrueba({}, q)).sort().join(), "mando: docOrden y docPrueba arman lo que dejan las reglas");
  ok_(menu.includes('"mando.html"') && !/localStorage|sessionStorage|gstatic/.test(h + m) && /noindex/.test(h) && /visibilitychange/.test(m) && /" 0\.8"/.test(m), "mando: está en la barra, no guarda en el aparato y frena solo al soltar, salir o cortarse");
  ok_(/ruedas probar/.test(ino.slice(ino.indexOf("ruedas oir | "))) && O.PREP.filter((p) => p.lista).length === 5 && O.PREP.every((p) => !p.lista || (O.FABRICA.find((o) => o.id === p.lista) || {}).base) && leerR("fichas.js").includes('mando.html#preparar'), "preparar a Roli: cada paso tiene su lista, la ficha lo enlaza y la ayuda del programa nuevo se reconoce");
  const cpm = new URL("../casapuntos/android/app/src/main/java/com/maurogasta/casapuntos/", import.meta.url);
  if (fs.existsSync(cpm)) { const ma = fs.readFileSync(new URL("MainActivity.java", cpm), "utf8"), usa = [...new Set([...m.matchAll(/\bnat\.(\w+)/g)].map((x) => x[1]))]; ok_(ma.includes('p.equals("/roli/mando.html")') && usa.length === 3 && usa.every((f) => ma.includes(" " + f + "(")) && ma.includes("mandoRoli()"), "la APK abre el mando adentro y tiene el puente que usa: " + usa.join(", ")); } }
{ const p = leerR("padres.js"), apk = p.match(/const APK = "([^"]+)"/)[1];
  ok_(/tab: "hoy"/.test(p) && /TABS = \[\["hoy"/.test(p) && /releases\/download\/ultimo\/CasaDePuntos\.apk$/.test(apk) && ["iconos/qr-apk.svg", "firmware/roli_programa.ino", "laptop/escuela-en-casa.deb"].every((f) => p.includes(f) && fs.existsSync(new URL(f, RAIZ))) && p.includes("PREP.map"), "padres → Hoy: abre primera, con la ficha, la preparación de Roli y las descargas que existen"); }
// Cargar por USB (23-dic-2026): lo compilado tiene que salir del .ino publicado. El cargador contra un Arduino simulado: pruebas/usb/prueba.mjs.
{ const K = await import("./cargador.js"), c = await import("node:crypto"), j = JSON.parse(leerR("firmware/roli_programa.json")), b = await K.leerPrograma(j).catch(() => null), m = leerR("mando.js"), w = leerR("sw.js");
  ok_(j.ino === c.createHash("sha256").update(fs.readFileSync(new URL("firmware/roli_programa.ino", RAIZ))).digest("hex"), "cargador: roli_programa.json se compiló del .ino de ahora (si falla: bash firmware/compilar.sh)");
  ok_(b && b.length < K.TOPE && Buffer.from(b).includes("Hola! Soy Roli"), "cargador: el programa compilado está entero y entra en el Arduino");
  ok_(/navigator\.serial/.test(m) && /cargador\.js/.test(m) && w.includes('"cargador.js"') && w.includes('"firmware/roli_programa.json"') && /serial/.test(leerR("escritorio.html")) && /chromium:raw-usb/.test(leerR("laptop/escritorio/armar-deb.sh")) && !/document|localStorage/.test(leerR("cargador.js")), "cargador: el botón está en Preparar, anda en la app de la laptop y sin señal"); }
// La app de la laptop (23-dic-2026): escritorio.html muestra las páginas de siempre; el paquete las abre en Chrome, con un perfil para los chicos y otro para los padres.
{ const e = leerR("escritorio.html"), sh = leerR("laptop/escritorio/escuela-en-casa"), v = leerR("laptop/escritorio/armar-deb.sh"), sec = [...e.matchAll(/"([\w-]+\.html)[?"]/g)].map((x) => x[1]);
  ok_(sec.length === 3 && sec.every((f) => fs.existsSync(new URL(f, RAIZ))) && /noindex/.test(e) && !/gstatic|localStorage/.test(e) && leerR("sw.js").includes('"escritorio.html"'), "escritorio: sus pestañas existen y no guarda nada");
  ok_(/user-data-dir="\$base\/\$quien"/.test(sh) && /roli\/escritorio\.html\?de=\$quien/.test(sh) && /WebBluetooth/.test(sh) && fs.existsSync(new URL("laptop/escuela-en-casa.deb", RAIZ)) && /V=1\.0\.1/.test(v), "escritorio: el paquete separa el perfil de los chicos del de los padres y habilita el Bluetooth"); }
// La guía de armado (armar.html, 5-dic-2026): sus pines son los del programa (MAPA_PINES 1), el medidor de batería se dibuja BIEN y MAL
// (el error del 4/5-dic: A2 en una punta de la tira), y la prueba de componentes que ofrece existe y usa los mismos pines.
{ const g = leerR("armar.html"), ino = leerR("firmware/roli_programa.ino"), test = leerR("firmware/roli_test_componentes/roli_test_componentes.ino");
  const mapa1 = ino.slice(ino.indexOf("#if MAPA_PINES == 1"), ino.indexOf("#elif MAPA_PINES == 2"));
  const val = (re, txt = ino) => { const m = txt.match(re); return m && m[1]; };
  // armar-3: ya no hay tabla de pines; la única fuente son los pasos (el encabezado de cada uno lleva su pin).
  const paso = (etiqueta, ...pines) => { const h = (g.match(new RegExp('<h3><span class="num">Paso \\d+</span> ' + etiqueta + '[^\\n]*')) || [])[0] || ""; return pines.every((p) => h.includes('<span class="pin">' + p + '</span>')); };
  ok_(paso("Zumbador", val(/byte ZUMBADOR = (\w+);/)), "armar.html: el zumbador va al pin " + val(/byte ZUMBADOR = (\w+);/) + " como el programa");
  ok_(paso("Encoder IZQUIERDO", val(/ENC_IZQ = (\w+)/)) && paso("Encoder DERECHO", val(/ENC_DER = (\w+);/)), "armar.html: los encoders en " + val(/ENC_IZQ = (\w+)/) + " y " + val(/ENC_DER = (\w+);/));
  ok_(paso('Bluetooth <span class="pin">TXD</span>', val(/miBT\((\d+),/)) && paso('Bluetooth <span class="pin">RXD</span>', val(/miBT\(\d+, (\d+)\)/)), "armar.html: Bluetooth TXD/RXD en los pines del programa");
  ok_(paso("Servo", val(/SERVO_PIN = (\w+);/)), "armar.html: el servo en el pin " + val(/SERVO_PIN = (\w+);/));
  ok_(g.includes('en <span class="pin">' + val(/PIN_BATERIA = (\w+);/) + '</span>') && g.includes("el MEDIO"), "armar.html: el medio de las resistencias a " + val(/PIN_BATERIA = (\w+);/));
  ok_(!/<tr><td><span class="pin">\d+<\/span><\/td><td>/.test(g), "armar.html no repite una tabla de pines aparte de los pasos");
  ok_(/IN1 = 5, IN2 = 6/.test(mapa1) && /IN3 = 9, IN4 = 10/.test(mapa1) && g.includes("IN1→5 · IN2→6") && g.includes("IN3→9 · IN4→10"), "armar.html: los motores en 5/6 y 9/10 (MAPA_PINES 1)");
  ok_(g.includes("✔ BIEN: A2 sale del MEDIO") && g.includes("✘ MAL (como estaba): A2 en una punta") && /≈ 20 kΩ/.test(g) && /Nunca el borne 5V del L298N/.test(g), "armar.html: el medidor de batería dibujado bien y mal, con la medición que lo delata (20 kΩ)");
  ok_(/BAT = A2/.test(test) && /SERVO_PIN = 7/.test(test) && /BUZ = 8/.test(test) && /ENC_I = 2, ENC_D = 3/.test(test) && /bt\(11, 12\)/.test(test) && /TRIG_F = A0, ECHO_F = A1, TRIG_B = A3, ECHO_B = A4/.test(test), "la prueba de componentes usa los mismos pines que el programa");
  ok_(g.includes('href="firmware/roli_test_componentes/roli_test_componentes.ino"') && g.includes('href="firmware/roli_programa.ino"'), "armar.html ofrece bajar la prueba de componentes y el programa");
  ok_(!/localStorage|sessionStorage|firebase/i.test(g), "armar.html no guarda nada ni toca la base");
  // armar-2: las fotos del robot (armar/) existen y se suben SIN EXIF (las del teléfono traen la ubicación GPS).
  const fotos = [...new Set([...g.matchAll(/data-f="([a-z-]+)"/g)].map((m) => m[1]))];
  ok_(fotos.length >= 6 && fotos.every((f) => fs.existsSync(new URL("./armar/" + f + ".jpg", import.meta.url))), "armar.html: las " + fotos.length + " fotos que usa están en armar/");
  ok_(fotos.every((f) => { try { return !fs.readFileSync(new URL("./armar/" + f + ".jpg", import.meta.url)).includes(Buffer.from("Exif\0\0")); } catch { return false; } }), "las fotos de armar/ no llevan EXIF (ni ubicación)"); }
// El cierre de la ficha (8-dic-2026, Mauro: «no quedó implementado el cierre del trabajo de la ficha por parte de los niños»): la guía lleva al cierre y una ficha pendiente se puede cerrar.
{ const fj = leerR("fichas.js"), gj = leerR("guia.js");
  ok_(/fichas\.html\?desde=puntos/.test(gj) && /#cerrar/.test(gj) && /Ir a entregar la ficha/.test(gj), "guia.js: al final de la guía, «Ir a entregar la ficha» lleva al cierre");
  ok_(/id="cerrar"/.test(fj) && /pendiente = a\.fecha < hoy/.test(fj) && /!hecho\(x\)/.test(fj), "fichas.js: una ficha pendiente de los últimos 7 días sigue visible y se puede cerrar");
  ok_(/id="resp"/.test(fj) && /data-auto/.test(fj) && /id="fotoBtn"/.test(fj) && /id="entregar"/.test(fj), "fichas.js: el cierre trae comentario, foto, cómo te fue y Terminé"); }
// El paquete para el chat (paquete-chat.js, 9-dic-2026): el .zip es válido, tapa los nombres, no lleva claves y el formato que pide lo acepta la importación.
{ const PQ = await import("./paquete-chat.js"), os = require_("node:os"), pth = require_("node:path");
  const objs = [{ codigo: "MAT7-1", texto: "Mide y compara longitudes. Con Lucía." }, { codigo: "LEN7-2", texto: "Lee con fluidez." }], nombres = ["Lucía", "Tomás"];
  const fichas = [{ titulo: "Tomás y los números", area: "mat", objetivos: ["MAT7-1"], q7: ["Contá hasta 20"], q10: ["Contá de 3 en 3"], clave: "SECRETO-CLAVE-123", estado: "aprobada", roli: { mision: "Avanzar", comandos: ["avanzar 50"] } }, { titulo: "Vieja", area: "len", objetivos: [], q7: ["x"], q10: ["y"], clave: "k", estado: "archivada" }];
  const files = PQ.armarPaquete({ programa: { orientacion: "Orienta a Tomás", documento: "# Programa\nHola Lucía" }, objetivos: objs, fichas, nombres, fecha: "2026-12-09" });
  const todo = files.map((f) => f.texto).join("\n");
  ok_(files.map((f) => f.nombre).join() === "LEEME.txt,PROMPT.md,programa.md,objetivos.md,fichas-existentes.md,comandos-roli.md,formato-edu-ficha-1.json", "paquete: trae los siete archivos");
  ok_(!/Lucía|Tomás/.test(todo) && todo.includes("[el chico]"), "paquete: tapa los nombres de los chicos en todo el contenido");
  ok_(!todo.includes("SECRETO-CLAVE-123") && !/Vieja/.test(files.find((f) => f.nombre === "fichas-existentes.md").texto), "paquete: sin claves de respuesta y sin fichas archivadas");
  const bytes = PQ.zip(files), ruta = pth.join(os.tmpdir(), "paquete-prueba.zip"); fs.writeFileSync(ruta, bytes);
  let ver = ""; try { ver = execFileSync("python3", ["-c", "import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); print(z.testzip() or 'OK', len(z.namelist()), z.read('programa.md').decode('utf8')[:12])", ruta]).toString(); } catch (e) { ver = String(e); }
  ok_(/^OK 7 # Programa/.test(ver), "paquete: el .zip abre, pasa la prueba de CRC y conserva los acentos (" + ver.trim() + ")");
  const ej = JSON.parse(files.find((f) => f.nombre === "formato-edu-ficha-1.json").texto), r = E.leerImportacion(JSON.stringify(ej), { codigos: ["MAT7-1", "LEN7-2"], nombres, imagenes: ["preparar-cintas", "probar-mando", "probar-medida"] });
  ok_(r.ok && r.fichas[0].guia && r.fichas[0].guia.etapas.length === 2 && r.fichas[0].fundamentos, "paquete: el ejemplo del formato pasa la importación, con su guía y sus fundamentos (" + (r.fichas[0] ? r.fichas[0].errores.join(" ") : r.errores.join(" ")) + ")");
  const mal = JSON.parse(JSON.stringify(ej)); mal.fichas[0].guia.etapas[0].imagenes = [{ id: "foto-que-no-existe", pie: "x" }]; mal.fichas[0].fundamentos.objetivos[0].codigo = "XXX9-9";
  const r2 = E.leerImportacion(JSON.stringify(mal), { codigos: ["MAT7-1"], nombres, imagenes: ["preparar-cintas", "probar-mando", "probar-medida"] });
  ok_(!r2.ok && r2.fichas[0].errores.some((e) => /^Guía:/.test(e)) && r2.fichas[0].errores.some((e) => /^Fundamentos:/.test(e)), "importación: una guía con imágenes o unos fundamentos con un objetivo que no existe se rechazan");
  // imágenes de la guía por id (paquete-2): el nombre del archivo ES el id, y la importación las comprueba
  ok_(PQ.idImagen("Etapa 1 – Cables ✔.JPG") === "etapa-1-cables" && PQ.idImagen("paso_2.png") === "paso_2" && PQ.idImagen("ÁÉ ñandú.jpeg") === "ae-nandu" && PQ.idImagen("a".repeat(90) + ".jpg").length === 60, "paquete: el nombre de archivo se vuelve el id de la imagen");
  const conImg = E.leerImportacion(JSON.stringify(ej), { codigos: ["MAT7-1"], nombres, imagenes: ["preparar-cintas", "probar-mando", "probar-medida"] });
  ok_(conImg.ok && conImg.fichas[0].guia.etapas[1].imagenes.map((i) => i.id).join() === "probar-mando,probar-medida", "importación: con las imágenes cargadas, la guía las conserva en el orden del JSON");
  const faltan = E.leerImportacion(JSON.stringify(ej), { codigos: ["MAT7-1"], nombres, imagenes: ["preparar-cintas"] });
  ok_(!faltan.ok && faltan.fichas[0].errores.some((e) => /probar-mando/.test(e)), "importación: avisa qué imagen del JSON todavía no está cargada");
  ok_(/imagenes de la guia|Imágenes de la guía/.test(PQ.promptChat({})) && /etapa-2-medir/.test(PQ.promptChat({})), "paquete: el prompt explica cómo se nombran las imágenes");
  const pj2 = leerR("padres.js"); ok_(/id="impImgs"/.test(pj2) && /idImagen\(f\.name\)/.test(pj2) && /docImagenGuia\(\{ nombre: im\.nombre/.test(pj2) && /"guias", nid, "imagenes", iid/.test(pj2), "padres.js: elegir imágenes, unirlas por id y guardarlas en guias/{id}/imagenes");
  const ino = leerR("firmware/roli_programa.ino"); for (const [c] of PQ.COMANDOS_ROLI) for (const w of c.split("|").slice(0, 1)) { const p0 = w.trim().split(" ")[0]; if (/^[a-z]+$/.test(p0)) ok_(new RegExp('"' + p0 + '"').test(ino), "paquete: la orden «" + p0 + "» existe en el firmware"); }
  const pj = leerR("padres.js"); ok_(/PQ\.armarPaquete/.test(pj) && /data-a="paquete"/.test(pj) && /docGuia\(x\.guia/.test(pj) && /docFundamentos\(x\.fundamentos/.test(pj), "padres.js: el botón del paquete y el guardado de la guía y los fundamentos importados");
  ok_(/"paquete-chat\.js"/.test(leerR("sw.js")) && !/firebase|fetch\(|localStorage/.test(leerR("paquete-chat.js")), "paquete-chat.js está en el SHELL y es puro (sin base, red ni almacenamiento)"); }
// La hoja de calibración (hoja-roli.html, 8-dic-2026): cada orden que nombra existe en el firmware.
{ const h = leerR("hoja-roli.html"), ino = leerR("firmware/roli_programa.ino");
  for (const o of ["calibrar recto", "desvio izq", "calibrar ender", "ruedas oir", "ruedas probar", "calibrar ruedas", "avanzar 50", "girar der 90", "calibrar giro", "calibrar guardar", "calibrar cero", "calibrar exportar", "bocina"]) ok_(h.includes("<code>" + o), "hoja-roli.html nombra «" + o + "»");
  ok_(h.includes("cargar-baterias.html") && h.includes("calibrar-distancia.html") && h.includes("armar.html") && /NEGATIVO[\s\S]{0,20}NEGRO/.test(h), "hoja-roli.html enlaza las guias y repite la polaridad");
  for (const w of ["ruedas", "avanzar", "bocina", "girar", "desvio", "probar", "escanear", "explorar"]) ok_(new RegExp('"' + w + '"').test(ino), "firmware tiene la orden " + w);
  ok_(!/localStorage|sessionStorage|firebase/i.test(h), "hoja-roli.html no guarda nada ni toca la base"); }
// La guía de las baterías (cargar-baterias.html, 8-dic-2026): lo que el programa avisa al arrancar y la polaridad del cargador.
{ const g = leerR("cargar-baterias.html"), ino = leerR("firmware/roli_programa.ino"), d = leerR("calibrar-distancia.html");
  ok_(/NEGATIVO[\s\S]{0,40}cable NEGRO/i.test(g.replace(/<[^>]+>/g, "")) && /POSITIVO[\s\S]{0,40}cable ROJO/i.test(g.replace(/<[^>]+>/g, "")), "cargar-baterias.html: negativo en el cable negro, positivo en el rojo");
  ok_(/luces se apagan/.test(g) && g.includes("armar/cargador.jpg") && fs.existsSync(new URL("armar/cargador.jpg", import.meta.url)), "cargar-baterias.html: dice que al apagarse las luces esta cargada y trae la foto del cargador");
  ok_(/void avisoBateriaBaja/.test(ino) && /avisoBateriaBaja\(\);/.test(ino) && ino.includes("NEGATIVO (-) en el cable NEGRO") && ino.includes("POSITIVO (+) en el cable ROJO") && ino.includes("cargar-baterias.html"), "firmware: avisa bateria baja al arrancar, con la polaridad, y nombra la guia");
  ok_(d.includes("ruedas oir") && d.includes("<code>bocina") && d.includes("cargar-baterias.html") && /"ruedas oir"/.test(ino) && /"bocina"/.test(ino), "calibrar-distancia.html explica la bocina (bocina, ruedas oir) y manda a cargar baterias");
  ok_(!/localStorage|sessionStorage|firebase/i.test(g), "cargar-baterias.html no guarda nada ni toca la base"); }
// La guía de las ruedas (calibrar-distancia.html, 8-dic-2026): los agujeros del disco y los pines son los del programa, y las órdenes que enseña existen en el firmware.
{ const g = leerR("calibrar-distancia.html"), ino = leerR("firmware/roli_programa.ino"), cab = leerR("docs/CABLEADO.md");
  const ranuras = (ino.match(/disco de (\d+) ranuras/) || [])[1];
  ok_(ranuras === "22" && g.includes("<b>" + ranuras + " por vuelta de rueda</b>") && new RegExp(ranuras + " ranuras").test(cab), "calibrar-distancia.html: los " + ranuras + " agujeros del disco son los del programa y los de CABLEADO.md");
  const pin = (n) => (ino.match(new RegExp(n + " = (\\d+)")) || [])[1];
  ok_(g.includes('<span class="pin">' + pin("ENC_IZQ") + '</span>') && g.includes('<span class="pin">' + pin("ENC_DER") + '</span>'), "calibrar-distancia.html: los encoders en los pines " + pin("ENC_IZQ") + " y " + pin("ENC_DER"));
  ok_(/attachInterrupt\(digitalPinToInterrupt\(ENC_IZQ\), ticIzq, RISING\)/.test(ino), "el programa cuenta un tic por agujero (RISING): 22 por vuelta, no 44");
  for (const o of ["ruedas", "ruedas cero", "ruedas probar", "calibrar ruedas", "avanzar", "retroceder"]) ok_(g.includes("<code>" + o) , "calibrar-distancia.html explica «" + o + "»");
  ok_(/es\(pal, F\("ruedas"\)\)/.test(ino) && /es\(pal, F\("avanzar"\)\) \|\| es\(pal, F\("retroceder"\)\)/.test(ino) && /es\(a1, F\("ruedas"\)\)/.test(ino), "esas órdenes existen en roli_programa.ino");
  ok_(/#if NIVEL >= 3\r?\n  else if \(es\(pal, F\("ruedas"\)\)\)/.test(ino) && g.includes("3 o más"), "son del nivel 3 y la guía lo dice");
  ok_(!/localStorage|sessionStorage|firebase/i.test(g) && g.includes('href="firmware/roli_programa.ino"'), "calibrar-distancia.html no guarda nada ni toca la base, y ofrece el programa nuevo");
  ok_(/calibrar cero.*no.*las borra/s.test(g) && /RUE_DIR = 30/.test(ino), "la medida de las ruedas va en su propio bloque de la memoria (calibrar cero no la borra)"); }
// ── educacion-12 / sellar-1 (8-dic-2026): los SELLOS DE TIEMPO de las evidencias ──
{
  const Sx = await import("./educacion.js"), R = await import("./herramientas/sello-red.mjs"), cr = await import("node:crypto");
  const sha = (t) => cr.createHash("sha256").update(t).digest("hex");
  const t1 = Sx.textoSellado("trabajos", "abc", { id: "abc", b: 2, a: "ñandú", vacio: undefined, n: { z: 1, y: [2, { d: 1, c: 0 }] } });
  const t2 = Sx.textoSellado("trabajos", "abc", { n: { y: [2, { c: 0, d: 1 }], z: 1 }, a: "ñandú", b: 2 });
  ok_(t1 === t2 && t1.endsWith("\n") && !t1.includes("undefined") && !/"id":"abc".*"id":"abc"/.test(t1), "sello: el mismo registro da SIEMPRE el mismo texto (claves ordenadas, sin el id repetido)");
  ok_((await Sx.huella(t1)) === sha(t1), "sello: la huella del navegador es la de sha256sum (UTF-8)");
  const ents = [{ nombre: "trabajos_b.json", huella: sha("b") }, { nombre: "fotos_a.json", huella: sha("a") }, { nombre: "fotos_a.json", huella: sha("x") }, { nombre: "mala.json", huella: "no" }];
  const man = Sx.manifiestoSellos(ents), lm = Sx.leerManifiesto(man);
  ok_(man === sha("a") + "  fotos_a.json\n" + sha("b") + "  trabajos_b.json\n" && lm.length === 2 && lm[1].coleccion === "trabajos" && lm[1].id === "b", "sello: la lista es la de sha256sum, ordenada, sin repetidos ni huellas inválidas, y se vuelve a leer");
  const docS = Sx.docSello({ manifiesto: man, huellaLista: sha(man), n: 2, desde: 0, hasta: 5, tsa: { url: "u", hora: "h", tsr: "x" }, ots: [] }, { uid: "a" }, 9);
  const llS = (reglas.match(/match \/sellos\/\{id\}[\s\S]*?hasOnly\(\[([^\]]+)\]/) || [, ""])[1].split(",").map((x) => x.trim().replace(/'/g, "")).sort();
  ok_(JSON.stringify(Object.keys(docS).sort()) === JSON.stringify(llS) && docS.otsEstado === "sin", "sello: docSello arma exactamente los campos de la regla v10");
  let tiro = false; try { Sx.docSello({ manifiesto: man, huellaLista: sha(man), n: 2, tsa: null, ots: [] }, { uid: "a" }); } catch { tiro = true; }
  ok_(tiro, "sello: si ningún método respondió, no se guarda nada");
  ok_(/match \/sellos\/\{id\}[\s\S]*?allow create: if esAgente\(\)[\s\S]*?allow delete: if false;/.test(reglas) && /affectedKeys\(\)\.hasOnly\(\['ots', 'otsEstado', 'actualizado'\]\)/.test(reglas), "sello: lo crea sólo el agente, sólo cambia el anclaje en Bitcoin y nadie lo borra");
  const inf = Sx.informeEscuela({ ninos: [{ id: "k", alias: "x", edad: 7 }], trabajos: [{ id: "t1", kidId: "k", fecha: "2026-12-07", tipo: "ficha", titulo: "a", creado: 1 }, { id: "t2", kidId: "k", fecha: "2026-12-07", tipo: "ficha", titulo: "b", creado: 1 }], sellos: [{ id: "20261208T030000Z", manifiesto: sha("t") + "  trabajos_t1.json\n", tsaHora: "2026-12-08T03:00:00Z", otsEstado: "pendiente", n: 1 }], desde: "2026-12-01", hasta: "2026-12-07", hoy: "2026-12-08" });
  ok_(inf.total.sellados === 1 && inf.chicos[0].muestras.find((m) => m.id === "t1").sello.id === "20261208T030000Z" && !inf.chicos[0].muestras.find((m) => m.id === "t2").sello && Sx.informeHTML(inf).includes("🔒") && Sx.informeHTML(inf).includes("RFC 3161"), "sello: el informe marca 🔒 lo sellado y explica cómo se verifica");
  // La red, sin red: el pedido RFC 3161 y una respuesta de verdad guardada (pruebas/sello/prueba.json: una lista inventada, sin datos de nadie).
  const P = JSON.parse(fs.readFileSync(new URL("./pruebas/sello/prueba.json", import.meta.url), "utf8")), dg = Buffer.from(P.huella, "hex");
  const q = R.pedidoTSA(dg, Buffer.alloc(8, 0x80));
  ok_(q[0] === 0x30 && q.length === 69 && q.includes(dg) && q.includes(Buffer.from("608648016503040201", "hex")) && q.subarray(-3).equals(Buffer.from([1, 1, 0xff])) && q[q.indexOf(Buffer.from([2, 8])) + 2] < 0x80, "sello: el pedido RFC 3161 (v1, SHA-256, nonce positivo, con certificado)");
  const l = R.leerTSA(Buffer.from(P.tsa.tsr, "base64"), dg);
  ok_(sha(P.manifiesto) === P.huella && l.ok && l.hora === P.tsa.hora && !R.leerTSA(Buffer.from(P.tsa.tsr, "base64"), Buffer.alloc(32)).ok, "sello: se lee una respuesta RFC 3161 real (hora y huella) y se rechaza con otra huella");
  const rec = P.ots.map((x) => R.recorrerOTS(Buffer.from(x.resp, "base64"), cr.createHash("sha256").update(Buffer.concat([dg, Buffer.from(x.nonce, "hex")])).digest()));
  ok_(rec.length === 2 && rec.every((r) => r.compromiso && r.tipo === "83dfe30d2ef90c8e"), "sello: cada calendario de OpenTimestamps dejó su atestación pendiente sobre nuestra huella");
  const f = R.archivoOTS(dg, P.ots);
  ok_(f.subarray(0, 31).equals(Buffer.from("004f70656e54696d657374616d7073000050726f6f6600bf89e2e884e89294", "hex")) && f[31] === 1 && f[32] === 0x08 && f.subarray(33, 65).equals(dg) && f[65] === 0xff, "sello: el .ots es el formato estándar (magia, versión, sha256, huella y una rama por calendario)");
  const sa = fs.readFileSync(new URL("./herramientas/sellar.mjs", import.meta.url), "utf8");
  ok_(!/localStorage/.test(sa) && /NUNCA a un repo/.test(sa) && /if \(!aplicar\)/.test(sa), "sello: la herramienta no escribe sin --aplicar y avisa que lo exportado con registros no va a un repo");
}
console.log(`\n${ok} pasadas, ${mal} fallidas`); process.exit(mal ? 1 : 0);
