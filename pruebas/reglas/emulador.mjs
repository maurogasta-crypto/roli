// pruebas/reglas/emulador.mjs — las reglas v4 (firestore.rules) contra el EMULADOR de Firestore, caso por caso.
// Es lo que el banco estático (pruebas-sitio.mjs) no puede ver: que la base de verdad diga sí o no.
// No toca la base real. Necesita Java y, una vez, `npm install` en esta carpeta (la excepción al «sin npm»
// es esta carpeta de pruebas, como `pruebas/panel/` en datos; el sitio sigue sin npm). Correr:
//   cd pruebas/reglas && npm install && npx firebase emulators:exec --only firestore --project demo-roli "node emulador.mjs"
import fs from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, collection, getDocs, query, where, serverTimestamp } from "firebase/firestore";

const MAURO = "uid-mauro", AGENTE = "uid-agente";
const reglas = fs.readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8").replaceAll("TU-UID-ACA", MAURO).replaceAll("UID-DEL-AGENTE", AGENTE);
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
const env = await initializeTestEnvironment({ projectId: "demo-roli", firestore: { rules: reglas, host, port: Number(port) } });

const ficha = (uid, estado) => ({ titulo: "t", area: "mat", linea: "MAT", objetivos: [], q7: ["a"], q10: ["b"], img: "", roli: { mision: "", comandos: [], nota: "" }, clave: "", fuentes: [], aviso: "", estado, version: 1, orden: 0, uid, por: "x", creado: 1, actualizado: 1 });
// Las fichas de persona y algunos datos, cargados salteando las reglas
await env.withSecurityRulesDisabled(async (c) => {
  const d = c.firestore();
  await setDoc(doc(d, "usuarios", MAURO), { activo: true, rol: "admin", nombre: "Mauro" });
  await setDoc(doc(d, "usuarios", "adulto"), { activo: true, rol: "adulto", nombre: "A" });
  await setDoc(doc(d, "usuarios", "mama"), { activo: true, rol: "admin", nombre: "M" });
  await setDoc(doc(d, "usuarios", "casa"), { activo: true, rol: "casa", nombre: "La casa" });
  await setDoc(doc(d, "fichas", "fa"), ficha(AGENTE, "revision"));
  await setDoc(doc(d, "fichas", "fb"), ficha(MAURO, "revision"));
  await setDoc(doc(d, "fichas", "fc"), ficha(AGENTE, "aprobada"));
  await setDoc(doc(d, "fichas", "fa2"), ficha(AGENTE, "revision"));
  await setDoc(doc(d, "fichas", "fzz"), ficha(AGENTE, "archivada"));
  await setDoc(doc(d, "usuarios", "colab"), { activo: true, rol: "colaborador", nombre: "C" });
  await setDoc(doc(d, "usuarios", "chico7"), { activo: true, rol: "nino", nombre: "k7", kidId: "k7" });
  await setDoc(doc(d, "usuarios", "chico10"), { activo: true, rol: "nino", nombre: "k10", kidId: "k10" });
  await setDoc(doc(d, "usuarios", "baja"), { activo: false, rol: "adulto", nombre: "B" });
  await setDoc(doc(d, "ninos", "k7"), { alias: "x", edad: 7, activo: true });
  await setDoc(doc(d, "ninos", "k10"), { alias: "y", edad: 10, activo: true });
  await setDoc(doc(d, "fichas", "f1"), { titulo: "t", clave: "SECRETA", objetivos: ["MAT7-1"], estado: "aprobada", uid: MAURO, creado: 1 });
  await setDoc(doc(d, "objetivos", "MAT7-1"), { codigo: "MAT7-1", edad: 7, texto: "t" });
  await setDoc(doc(d, "evaluaciones", "e1"), { kidId: "k7", trabajoId: "t1", objetivos: [] });
  await setDoc(doc(d, "asignadas", "2026-12-07_k7"), { kidId: "k7", fecha: "2026-12-07", items: ["a"], puntos: 2 });
  await setDoc(doc(d, "asignadas", "2026-12-07_k10"), { kidId: "k10", fecha: "2026-12-07", items: ["b"], puntos: 2 });
  await setDoc(doc(d, "trabajos", "t1"), { kidId: "k7", fecha: "2026-12-07", tipo: "ficha", fotos: [], uid: "chico7", creado: 1 });
  await setDoc(doc(d, "jugadores", "j1"), { nombre: "n", uid: "colab", creado: 1, activo: true, edad: 7, nota: "", por: "C" });
  await setDoc(doc(d, "partidas", "p1"), { juego: "j", equipo: ["a", "b"], uid: "colab", creado: 1 });
  await setDoc(doc(d, "config", "general"), { casaPuntosUrl: "" });
  await setDoc(doc(d, "misiones", "m1"), { titulo: "m", comandos: [] });
});
const pedido = (uid, extra = {}) => ({ tema: "Fracciones con una receta", area: "mat", para: ["k7"], fecha: "2026-12-09", adjuntos: 1, estado: "pedida", fichaId: "", nota: "", uid, por: "x", creado: 1, actualizado: 1, ...extra });
const guia = (uid) => ({ titulo: "T", intro: "i", materiales: ["m"], seguridad: ["s"], etapas: [{ titulo: "Uno", texto: "t", pasos: ["a"], aviso: "", imagenes: [] }], version: 1, uid, por: "x", creado: 1, actualizado: 1 });
const fund = (uid) => ({ enfoque: "e", programa: "p", objetivos: [{ codigo: "MAT7-1", como: "c" }], orientaciones: ["o"], observar: ["x"], version: 1, uid, por: "x", creado: 1, actualizado: 1 });
const sello = (uid, extra = {}) => ({ formato: "sello-1", manifiesto: "a".repeat(64) + "  trabajos_t1.json\n", huella: "b".repeat(64), n: 1, desde: 0, hasta: 1, tsa: "http://timestamp.sectigo.com", tsaHora: "2026-12-08T03:00:00Z", tsr: "MII=", ots: [{ cal: "c", nonce: "n", resp: "r", completo: false }], otsEstado: "pendiente", uid, creado: 1, actualizado: 1, ...extra });
const db = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const trabajo = (uid, kidId, extra = {}) => ({ kidId, fecha: "2026-12-07", asignadaId: "2026-12-07_" + kidId, tipo: "ficha", titulo: "t", enunciado: ["a"], respuesta: { texto: "r" }, fotos: [], uid, por: "x", creado: Date.now(), ...extra });

const mision = (uid) => ({ titulo: "Medir", area: "mat", referencia: "MAT", materiales: "", comandos: ["adelante 1"], q7: ["a"], q10: ["b"], nota: "", orden: 1, activa: true, uid, actualizado: 1 });
const casos = [
  // ── la ficha de persona ──
  ["sin sesión no lee nada", () => assertFails(getDoc(doc(db(null), "usuarios", MAURO)))],
  ["cada uno lee su ficha", () => assertSucceeds(getDoc(doc(db("chico7"), "usuarios", "chico7")))],
  ["un chico no lista las fichas", () => assertFails(getDocs(collection(db("chico7"), "usuarios")))],
  ["un adulto lista las fichas (Chicos y accesos)", () => assertSucceeds(getDocs(collection(db("adulto"), "usuarios")))],
  ["sólo Mauro da permisos", () => assertSucceeds(setDoc(doc(db(MAURO), "usuarios", "nuevo"), { activo: true, rol: "colaborador", nombre: "N" }))],
  ["un adulto NO da permisos", () => assertFails(setDoc(doc(db("adulto"), "usuarios", "nuevo2"), { activo: true, rol: "adulto", nombre: "N" }))],
  ["el agente NO da permisos", () => assertFails(setDoc(doc(db(AGENTE), "usuarios", "nuevo3"), { activo: true, rol: "adulto", nombre: "N" }))],
  ["un chico sin kidId no se puede crear", () => assertFails(setDoc(doc(db(MAURO), "usuarios", "nuevo4"), { activo: true, rol: "nino", nombre: "N" }))],
  ["un rol inventado no entra", () => assertFails(setDoc(doc(db(MAURO), "usuarios", "nuevo5"), { activo: true, rol: "jefe", nombre: "N" }))],
  // ── Roli: lo de v2 sigue igual para el equipo, y un chico no ve nombres ──
  ["el colaborador lee partidas y jugadores (como en v2)", async () => { await assertSucceeds(getDocs(collection(db("colab"), "partidas"))); await assertSucceeds(getDocs(collection(db("colab"), "jugadores"))); }],
  ["un adulto también usa Roli", () => assertSucceeds(getDocs(collection(db("adulto"), "partidas")))],
  ["un chico NO lee jugadores ni partidas", async () => { await assertFails(getDocs(collection(db("chico7"), "jugadores"))); await assertFails(getDocs(collection(db("chico7"), "partidas"))); }],
  ["una ficha inactiva no entra a Roli", () => assertFails(getDocs(collection(db("baja"), "partidas")))],
  ["el colaborador guarda una calibración a su nombre", () => assertSucceeds(addDoc(collection(db("colab"), "calibraciones"), { valores: { KICK_VEL: 150 }, programa: "", nota: "", uid: "colab", por: "C", creado: 1 }))],
  ["un chico NO guarda calibraciones", () => assertFails(addDoc(collection(db("chico7"), "calibraciones"), { valores: { KICK_VEL: 150 }, programa: "", nota: "", uid: "chico7", por: "k", creado: 1 }))],
  // ── la escuela: lo oculto ──
  ["el colaborador NO ve nada de la escuela", async () => { await assertFails(getDoc(doc(db("colab"), "fichas", "f1"))); await assertFails(getDocs(collection(db("colab"), "trabajos"))); await assertFails(getDoc(doc(db("colab"), "asignadas", "2026-12-07_k7"))); }],
  ["un chico NO lee la ficha completa (objetivo y clave)", () => assertFails(getDoc(doc(db("chico7"), "fichas", "f1")))],
  ["un chico NO lee objetivos ni evaluaciones", async () => { await assertFails(getDoc(doc(db("chico7"), "objetivos", "MAT7-1"))); await assertFails(getDoc(doc(db("chico7"), "evaluaciones", "e1"))); }],
  ["un chico lee SU ficha del día", () => assertSucceeds(getDoc(doc(db("chico7"), "asignadas", "2026-12-07_k7")))],
  ["un chico NO lee la del otro", () => assertFails(getDoc(doc(db("chico7"), "asignadas", "2026-12-07_k10")))],
  ["un chico consulta lo suyo con where kidId (como fichas.js)", async () => { await assertSucceeds(getDocs(query(collection(db("chico7"), "asignadas"), where("kidId", "==", "k7")))); await assertSucceeds(getDocs(query(collection(db("chico7"), "trabajos"), where("kidId", "==", "k7")))); }],
  ["un chico NO lista todas las asignadas", () => assertFails(getDocs(collection(db("chico7"), "asignadas")))],
  ["un chico lee config, misiones y su propio niño", async () => { await assertSucceeds(getDoc(doc(db("chico7"), "config", "general"))); await assertSucceeds(getDoc(doc(db("chico7"), "misiones", "m1"))); await assertSucceeds(getDoc(doc(db("chico7"), "ninos", "k7"))); await assertFails(getDoc(doc(db("chico7"), "ninos", "k10"))); }],
  // ── la escuela: lo que se crea ──
  ["un chico entrega un trabajo a su nombre", () => assertSucceeds(addDoc(collection(db("chico7"), "trabajos"), trabajo("chico7", "k7")))],
  ["un chico NO entrega a nombre del otro", () => assertFails(addDoc(collection(db("chico7"), "trabajos"), trabajo("chico7", "k10")))],
  ["un trabajo no se edita", () => assertFails(updateDoc(doc(db("adulto"), "trabajos", "t1"), { tipo: "roli" }))],
  ["un trabajo con un campo de más no entra", () => assertFails(addDoc(collection(db("chico7"), "trabajos"), trabajo("chico7", "k7", { clave: "x" })))],
  ["un chico sube una foto a su nombre", () => assertSucceeds(addDoc(collection(db("chico7"), "fotos"), { kidId: "k7", trabajoId: "t", tipo: "image/jpeg", datos: "data:image/jpeg;base64,AA", uid: "chico7", por: "k", creado: 1 }))],
  ["un chico NO se evalúa", () => assertFails(addDoc(collection(db("chico7"), "evaluaciones"), { trabajoId: "t1", kidId: "k7", objetivos: [], comentario: "", uid: "chico7", por: "k", creado: 1 }))],
  ["un adulto evalúa", () => assertSucceeds(addDoc(collection(db("adulto"), "evaluaciones"), { trabajoId: "t1", kidId: "k7", objetivos: [{ codigo: "MAT7-1", texto: "t", logro: 2 }], comentario: "", uid: "adulto", por: "A", creado: 1 }))],
  ["un adulto programa una ficha del día", () => assertSucceeds(setDoc(doc(db("adulto"), "asignadas", "2026-12-08_k7"), { kidId: "k7", fecha: "2026-12-08", fichaId: "f1", fichaVersion: 1, titulo: "t", area: "mat", items: ["a"], img: "", roli: { mision: "", comandos: [], nota: "" }, puntos: 2, uid: "adulto", por: "A", creado: 1 }))],
  ["una asignada no puede llevar la clave", () => assertFails(setDoc(doc(db("adulto"), "asignadas", "2026-12-09_k7"), { kidId: "k7", fecha: "2026-12-09", items: ["a"], puntos: 2, clave: "x", uid: "adulto", creado: 1 }))],
  // ── el agente: desde la v11 edita los contenidos como un adulto (a pedido en el chat); no da permisos, no borra, no toca evidencias ni evaluaciones ──
  ["el agente lee todo", async () => { await assertSucceeds(getDoc(doc(db(AGENTE), "fichas", "f1"))); await assertSucceeds(getDocs(collection(db(AGENTE), "trabajos"))); await assertSucceeds(getDocs(collection(db(AGENTE), "partidas"))); }],
  ["el agente propone una ficha en revisión", () => assertSucceeds(addDoc(collection(db(AGENTE), "fichas"), ficha(AGENTE, "revision")))],
  ["v11: el agente crea una ficha aprobada, pero no a nombre de otro", async () => { await assertSucceeds(addDoc(collection(db(AGENTE), "fichas"), ficha(AGENTE, "aprobada"))); await assertFails(addDoc(collection(db(AGENTE), "fichas"), ficha(MAURO, "aprobada"))); }],
  ["v11: el agente programa y quita una ficha del día; NO evalúa ni crea trabajos", async () => {
    await assertSucceeds(setDoc(doc(db(AGENTE), "asignadas", "2026-12-10_k7"), { kidId: "k7", fecha: "2026-12-10", fichaId: "f1", fichaVersion: 1, titulo: "t", area: "mat", items: ["a"], img: "", roli: { mision: "", comandos: [], nota: "" }, puntos: 2, uid: AGENTE, por: "Claude", creado: 1 }));
    await assertFails(setDoc(doc(db(AGENTE), "asignadas", "2026-12-11_k7"), { kidId: "k7", fecha: "2026-12-10", items: ["a"], puntos: 2, uid: AGENTE, creado: 1 }));
    await assertSucceeds(deleteDoc(doc(db(AGENTE), "asignadas", "2026-12-10_k7")));
    await assertFails(addDoc(collection(db(AGENTE), "evaluaciones"), { trabajoId: "t1", kidId: "k7", objetivos: [], comentario: "", uid: AGENTE, por: "C", creado: 1 }));
    await assertFails(addDoc(collection(db(AGENTE), "trabajos"), trabajo(AGENTE, "k7"))); }],
  ["v11: el agente aprueba una ficha en revisión de un adulto", async () => { await assertSucceeds(setDoc(doc(db("adulto"), "fichas", "fr"), ficha("adulto", "revision"))); await assertSucceeds(updateDoc(doc(db(AGENTE), "fichas", "fr"), { estado: "aprobada" })); }],
  // ── v4: los contenidos viven en la base; el agente siembra sin pisar; fotos reducidas ──
  ["el agente siembra el programa si no existe", () => assertSucceeds(setDoc(doc(db(AGENTE), "programa", "general"), { orientacion: "", documento: "# Programa", lineas: {}, version: 1, uid: AGENTE, por: "Claude", actualizado: 1 }))],
  ["v11: el agente cambia el programa que ya está (a pedido)", () => assertSucceeds(setDoc(doc(db(AGENTE), "programa", "general"), { orientacion: "", documento: "# Otro", lineas: {}, version: 2, uid: AGENTE, por: "Claude", actualizado: 2 }))],
  ["un adulto edita el programa", () => assertSucceeds(setDoc(doc(db("adulto"), "programa", "general"), { orientacion: "o", documento: "# Programa v2", lineas: {}, version: 2, uid: "adulto", por: "A", actualizado: 2 }))],
  ["un programa de más de 200.000 letras no entra", () => assertFails(setDoc(doc(db("adulto"), "programa", "general"), { orientacion: "", documento: "x".repeat(200001), lineas: {}, version: 3, uid: "adulto", por: "A", actualizado: 3 }))],
  ["un chico y un colaborador NO leen el programa", async () => { await assertFails(getDoc(doc(db("chico7"), "programa", "general"))); await assertFails(getDoc(doc(db("colab"), "programa", "general"))); }],
  ["cada versión del programa queda y no se edita", async () => { const r = await assertSucceeds(addDoc(collection(db("adulto"), "programaVersiones"), { version: 2, documento: "# v2", uid: "adulto", por: "A", creado: 1 })); await assertFails(updateDoc(doc(db("adulto"), "programaVersiones", r.id), { documento: "otro" })); }],
  ["el agente siembra un objetivo que falta", () => assertSucceeds(setDoc(doc(db(AGENTE), "objetivos", "LEN7-1"), { codigo: "LEN7-1", linea: "LEN", edad: 7, texto: "t", equivalencias: { uy: "", br: "", ar: "" }, activo: true, uid: AGENTE, actualizado: 1 }))],
  ["v11: el agente corrige un objetivo que ya está (a pedido)", () => assertSucceeds(setDoc(doc(db(AGENTE), "objetivos", "MAT7-1"), { codigo: "MAT7-1", linea: "MAT", edad: 7, texto: "otro", equivalencias: { uy: "", br: "", ar: "" }, activo: true, uid: AGENTE, actualizado: 1 }))],
  ["una foto reducida (≤120.000) entra; una sin reducir, no", async () => {
    const f = (n) => ({ kidId: "k7", trabajoId: "t", tipo: "image/jpeg", datos: "data:image/jpeg;base64," + "A".repeat(n), uid: "chico7", por: "k", creado: 1 });
    await assertSucceeds(addDoc(collection(db("chico7"), "fotos"), f(100000))); await assertFails(addDoc(collection(db("chico7"), "fotos"), f(130000))); }],
  ["un trabajo lleva hasta 6 fotos, no 7", async () => { await assertSucceeds(addDoc(collection(db("chico7"), "trabajos"), trabajo("chico7", "k7", { fotos: ["1", "2", "3", "4", "5", "6"] }))); await assertFails(addDoc(collection(db("chico7"), "trabajos"), trabajo("chico7", "k7", { fotos: ["1", "2", "3", "4", "5", "6", "7"] }))); }],
  // ── v5: las misiones de «Roli va a la escuela» viven en la base ──
  ["el agente siembra una misión que falta (con referencia y orden)", () => assertSucceeds(setDoc(doc(db(AGENTE), "misiones", "nueva"), mision(AGENTE)))],
  ["v11: el agente corrige una misión que ya está (a pedido)", () => assertSucceeds(setDoc(doc(db(AGENTE), "misiones", "m1"), mision(AGENTE)))],
  ["un adulto edita una misión; un colaborador y un chico, no", async () => { await assertSucceeds(setDoc(doc(db("adulto"), "misiones", "m1"), mision("adulto"))); await assertFails(setDoc(doc(db("colab"), "misiones", "m1"), mision("colab"))); await assertFails(setDoc(doc(db("chico7"), "misiones", "m1"), mision("chico7"))); }],
  ["el colaborador lee las misiones; sin cuenta, no", async () => { await assertSucceeds(getDocs(collection(db("colab"), "misiones"))); await assertFails(getDocs(collection(db(null), "misiones"))); }],
  ["una misión con un campo de más no entra", () => assertFails(setDoc(doc(db("adulto"), "misiones", "m2"), { ...mision("adulto"), clave: "x" }))],
  // ── v5: más de un administrador ──
  ["un admin (la mamá) da acceso; un adulto, no", async () => { await assertSucceeds(setDoc(doc(db("mama"), "usuarios", "nuevo"), { activo: true, rol: "adulto", nombre: "N" })); await assertFails(setDoc(doc(db("adulto"), "usuarios", "otro"), { activo: true, rol: "admin", nombre: "O" })); }],
  ["un admin no toca la ficha de Mauro; Mauro sí", async () => { await assertFails(setDoc(doc(db("mama"), "usuarios", MAURO), { activo: false, rol: "admin", nombre: "x" })); await assertFails(deleteDoc(doc(db("mama"), "usuarios", MAURO))); await assertSucceeds(setDoc(doc(db(MAURO), "usuarios", MAURO), { activo: true, rol: "admin", nombre: "Mauro" })); }],
  ["sin ficha no se crea una de administrador", () => assertFails(setDoc(doc(db("cualquiera"), "usuarios", "cualquiera"), { activo: true, rol: "admin", nombre: "x" }))],
  ["un admin borra; un adulto, no", async () => { await assertFails(deleteDoc(doc(db("adulto"), "partidas", "p1"))); await assertSucceeds(deleteDoc(doc(db("mama"), "partidas", "p1"))); }],
  // ── v5: el agente completa SUS fichas en revisión ──
  ["el agente completa una ficha suya en revisión", () => assertSucceeds(setDoc(doc(db(AGENTE), "fichas", "fa"), { ...ficha(AGENTE, "revision"), objetivos: ["MAT7-1"], clave: "64 - 25 = 39", actualizado: 2 }))],
  ["v11: el agente aprueba su ficha", () => assertSucceeds(setDoc(doc(db(AGENTE), "fichas", "fa"), { ...ficha(AGENTE, "aprobada"), actualizado: 3 }))],
  ["v11: el agente edita la ficha de otro (sin cambiarle el dueño) y crea una aprobada", async () => { await assertSucceeds(setDoc(doc(db(AGENTE), "fichas", "fb"), { ...ficha(MAURO, "revision"), clave: "x" })); await assertFails(setDoc(doc(db(AGENTE), "fichas", "fb"), { ...ficha(AGENTE, "revision"), clave: "y" })); await assertSucceeds(setDoc(doc(db(AGENTE), "fichas", "fc"), { ...ficha(AGENTE, "aprobada"), clave: "x" })); }],
  ["el agente no cambia de dueño ni la fecha de creación", () => assertFails(setDoc(doc(db(AGENTE), "fichas", "fa"), { ...ficha(AGENTE, "revision"), por: "otro", creado: 5 }))],
  // ── v5: la sesión de la casa (el aparato de los chicos, como Casa de Puntos) ──
  ["la casa ve la ficha del día de los dos chicos y sus niños", async () => { await assertSucceeds(getDoc(doc(db("casa"), "asignadas", "2026-12-07_k7"))); await assertSucceeds(getDoc(doc(db("casa"), "asignadas", "2026-12-07_k10"))); await assertSucceeds(getDocs(query(collection(db("casa"), "asignadas"), where("kidId", "==", "k10")))); await assertSucceeds(getDocs(collection(db("casa"), "ninos"))); }],
  ["la casa entrega un trabajo y una foto a nombre de cualquiera", async () => { await assertSucceeds(addDoc(collection(db("casa"), "trabajos"), trabajo("casa", "k10"))); await assertSucceeds(addDoc(collection(db("casa"), "fotos"), { kidId: "k7", trabajoId: "t", tipo: "image/jpeg", datos: "data:image/jpeg;base64,AAAA", uid: "casa", por: "k", creado: 1 })); }],
  ["la casa no ve claves, objetivos, evaluaciones ni lo de Roli con nombres", async () => { await assertFails(getDoc(doc(db("casa"), "fichas", "f1"))); await assertFails(getDoc(doc(db("casa"), "objetivos", "MAT7-1"))); await assertFails(getDoc(doc(db("casa"), "evaluaciones", "e1"))); await assertFails(getDoc(doc(db("casa"), "jugadores", "j1"))); }],
  ["la casa no da accesos ni programa fichas", async () => { await assertFails(setDoc(doc(db("casa"), "usuarios", "x"), { activo: true, rol: "admin", nombre: "x" })); await assertFails(setDoc(doc(db("casa"), "asignadas", "2026-12-08_k7"), { kidId: "k7", fecha: "2026-12-08", items: ["a"], puntos: 2, uid: "casa", creado: 1 })); }],
  // ── v6: los pedidos de ficha que se hacen desde Timón ──
  ["un adulto pide una ficha (y le adjunta un archivo)", async () => { await assertSucceeds(setDoc(doc(db("adulto"), "pedidosFichas", "p1"), pedido("adulto"))); await assertSucceeds(setDoc(doc(db("adulto"), "pedidosFichas", "p1", "adjuntos", "a1"), { nombre: "x.png", tipo: "image/png", datos: "data:image/png;base64,AAA", uid: "adulto", creado: 1 })); }],
  ["un chico, la casa y un colaborador no piden fichas", async () => { for (const u of ["chico7", "casa", "colab"]) await assertFails(setDoc(doc(db(u), "pedidosFichas", "p9"), pedido(u))); }],
  ["el pedido no entra con un campo de más, sin chicos, ya «lista» o con un adjunto gigante", async () => { await assertFails(setDoc(doc(db("adulto"), "pedidosFichas", "p2"), { ...pedido("adulto"), clave: "x" })); await assertFails(setDoc(doc(db("adulto"), "pedidosFichas", "p2"), pedido("adulto", { para: [] }))); await assertFails(setDoc(doc(db("adulto"), "pedidosFichas", "p2"), pedido("adulto", { estado: "lista" }))); await assertFails(setDoc(doc(db("adulto"), "pedidosFichas", "p1", "adjuntos", "a2"), { nombre: "g", tipo: "x", datos: "x".repeat(600001), uid: "adulto", creado: 1 })); }],
  ["v9: un pedido puede ser de «Música y arte»; un área inventada no entra", async () => { await assertSucceeds(setDoc(doc(db("adulto"), "pedidosFichas", "p7"), pedido("adulto", { area: "art" }))); await assertFails(setDoc(doc(db("adulto"), "pedidosFichas", "p6"), pedido("adulto", { area: "xyz" }))); }],
  ["el agente lee el pedido y sus adjuntos; la casa y un chico no", async () => { await assertSucceeds(getDoc(doc(db(AGENTE), "pedidosFichas", "p1"))); await assertSucceeds(getDocs(collection(db(AGENTE), "pedidosFichas", "p1", "adjuntos"))); await assertFails(getDoc(doc(db("casa"), "pedidosFichas", "p1"))); await assertFails(getDoc(doc(db("chico7"), "pedidosFichas", "p1"))); }],
  ["el agente marca el pedido como listo con su ficha y (v11) crea uno a pedido; no lo crea a nombre de otro", async () => { await assertSucceeds(setDoc(doc(db(AGENTE), "pedidosFichas", "p1"), pedido("adulto", { estado: "lista", fichaId: "f9", nota: "armada", actualizado: 2 }))); await assertSucceeds(setDoc(doc(db(AGENTE), "pedidosFichas", "p3"), pedido(AGENTE))); await assertFails(setDoc(doc(db(AGENTE), "pedidosFichas", "p8"), pedido("adulto"))); }],
  ["el agente no cambia el tema de un pedido", async () => { await assertSucceeds(setDoc(doc(db("adulto"), "pedidosFichas", "p4"), pedido("adulto"))); await assertFails(setDoc(doc(db(AGENTE), "pedidosFichas", "p4"), pedido("adulto", { tema: "otra cosa", estado: "lista", actualizado: 2 }))); }],
  ["un adulto descarta un pedido que sigue pedido; no lo edita", async () => { await assertSucceeds(setDoc(doc(db("adulto"), "pedidosFichas", "p4"), pedido("adulto", { estado: "descartada", actualizado: 2 }))); await assertSucceeds(setDoc(doc(db("adulto"), "pedidosFichas", "p5"), pedido("adulto"))); await assertFails(setDoc(doc(db("adulto"), "pedidosFichas", "p5"), pedido("adulto", { tema: "otro" }))); }],
  // ── v7: la guía completa de cada ficha ──
  ["un adulto escribe la guía de una ficha y le suma una foto", async () => { await assertSucceeds(setDoc(doc(db("adulto"), "guias", "fa"), guia("adulto"))); await assertSucceeds(setDoc(doc(db("adulto"), "guias", "fa", "imagenes", "i1"), { nombre: "a.jpg", datos: "data:image/jpeg;base64,AA", uid: "adulto", creado: 1 })); }],
  ["la casa y un chico leen la guía y sus fotos; sin cuenta y un colaborador, no", async () => { for (const u of ["casa", "chico7", "adulto"]) { await assertSucceeds(getDoc(doc(db(u), "guias", "fa"))); await assertSucceeds(getDoc(doc(db(u), "guias", "fa", "imagenes", "i1"))); } await assertFails(getDoc(doc(db(null), "guias", "fa"))); await assertFails(getDoc(doc(db("colab"), "guias", "fa"))); }],
  ["la casa y un chico no escriben guías", async () => { for (const u of ["casa", "chico7"]) await assertFails(setDoc(doc(db(u), "guias", "fx"), guia(u))); }],
  ["v11: el agente escribe y edita guías como un adulto, sin cambiarles el dueño", async () => { await assertSucceeds(setDoc(doc(db(AGENTE), "guias", "fa2"), guia(AGENTE))); await assertSucceeds(setDoc(doc(db(AGENTE), "guias", "fa"), { ...guia("adulto"), intro: "otra", actualizado: 5 })); await assertFails(setDoc(doc(db(AGENTE), "guias", "fa"), { ...guia(AGENTE), intro: "mía", actualizado: 6 })); await assertSucceeds(setDoc(doc(db(AGENTE), "guias", "fa2", "imagenes", "i1"), { nombre: "a", datos: "data:x", uid: AGENTE, creado: 1 })); }],
  ["un adulto edita la guía sin cambiar de dueño; una foto no se edita ni entra gigante", async () => { await assertSucceeds(setDoc(doc(db("adulto"), "guias", "fa"), { ...guia("adulto"), intro: "nueva", version: 2, actualizado: 3 })); await assertFails(setDoc(doc(db("adulto"), "guias", "fa"), { ...guia("otro"), version: 3 })); await assertFails(setDoc(doc(db("adulto"), "guias", "fa", "imagenes", "i1"), { nombre: "b", datos: "x", uid: "adulto", creado: 2 })); await assertFails(setDoc(doc(db("adulto"), "guias", "fa", "imagenes", "i9"), { nombre: "g", datos: "x".repeat(200001), uid: "adulto", creado: 1 })); }],
  ["fundamentos: un adulto y (v11) el agente los escriben y los editan; la casa y los chicos ni los leen", async () => {
    await assertSucceeds(setDoc(doc(db("adulto"), "fundamentos", "fa"), fund("adulto")));
    await assertSucceeds(setDoc(doc(db("adulto"), "fundamentos", "fa"), { ...fund("adulto"), enfoque: "otro", version: 2, actualizado: 3 }));
    await assertSucceeds(getDoc(doc(db("adulto"), "fundamentos", "fa"))); await assertSucceeds(getDoc(doc(db(AGENTE), "fundamentos", "fa")));
    for (const u of ["casa", "chico7"]) { await assertFails(getDoc(doc(db(u), "fundamentos", "fa"))); await assertFails(setDoc(doc(db(u), "fundamentos", "fx"), fund(u))); }
    await assertSucceeds(setDoc(doc(db(AGENTE), "fundamentos", "fa2"), fund(AGENTE)));
    await assertSucceeds(setDoc(doc(db(AGENTE), "fundamentos", "fa2"), { ...fund(AGENTE), enfoque: "cambiado", actualizado: 9 }));
    await assertFails(setDoc(doc(db(AGENTE), "fundamentos", "fa"), { ...fund(AGENTE), enfoque: "de otro dueño", actualizado: 9 }));
  }],
  ["unos fundamentos sin enfoque, sin orientaciones o con un campo de más no entran", async () => {
    await assertFails(setDoc(doc(db("adulto"), "fundamentos", "fz"), { ...fund("adulto"), enfoque: "" })); await assertFails(setDoc(doc(db("adulto"), "fundamentos", "fz"), { ...fund("adulto"), orientaciones: [] }));
    await assertFails(setDoc(doc(db("adulto"), "fundamentos", "fz"), { ...fund("adulto"), clave: "x" })); await assertFails(setDoc(doc(db("adulto"), "fundamentos", "fz"), { ...fund("adulto"), objetivos: [1, 2, 3, 4] }));
  }],
  ["v8/v11: el agente edita una guía y unos fundamentos ya guardados sin cambiar dueño", async () => {
    await assertSucceeds(setDoc(doc(db(AGENTE), "guias", "fa2"), { ...guia(AGENTE), intro: "editada", version: 2, actualizado: 4 }));
    await assertFails(setDoc(doc(db(AGENTE), "guias", "fa2"), { ...guia("otro"), version: 3, actualizado: 5 }));
    await assertSucceeds(setDoc(doc(db(AGENTE), "fundamentos", "fa2"), { ...fund(AGENTE), enfoque: "mejor", version: 2, actualizado: 4 }));
  }],
  ["v8/v11: el agente edita el contenido y el estado de una ficha (no su dueño ni su fecha) y deja la anterior en fichasVersiones", async () => {
    await assertSucceeds(setDoc(doc(db(AGENTE), "fichas", "fc"), { ...ficha(AGENTE, "aprobada"), titulo: "otro título", version: 2, actualizado: 5 }));
    await assertSucceeds(setDoc(doc(db(AGENTE), "fichas", "fc"), { ...ficha(AGENTE, "archivada"), titulo: "otro", version: 3, actualizado: 6 }));
    await assertFails(setDoc(doc(db(AGENTE), "fichas", "fc"), { ...ficha(MAURO, "aprobada"), titulo: "x", version: 4, actualizado: 7 }));
    await assertFails(setDoc(doc(db(AGENTE), "fichas", "fc"), { ...ficha(AGENTE, "aprobada"), titulo: "x", version: 4, actualizado: 7, creado: 99 }));
    await assertSucceeds(addDoc(collection(db(AGENTE), "fichasVersiones"), { fichaId: "fc", version: 1, contenido: { titulo: "t" }, uid: AGENTE, creado: 1 }));
  }],
  ["v8: contenidoVersiones guarda la versión anterior de una guía o fundamentos; sólo se crea, la leen adultos y agente", async () => {
    const v = (uid, extra = {}) => ({ fichaId: "fa", tipo: "guia", version: 1, datos: "{}", uid, por: "x", creado: 1, ...extra });
    await assertSucceeds(addDoc(collection(db("adulto"), "contenidoVersiones"), v("adulto"))); await assertSucceeds(addDoc(collection(db(AGENTE), "contenidoVersiones"), v(AGENTE)));
    await assertFails(addDoc(collection(db("casa"), "contenidoVersiones"), v("casa"))); await assertFails(addDoc(collection(db("adulto"), "contenidoVersiones"), v("adulto", { tipo: "ficha" })));
    await assertFails(getDocs(collection(db("chico7"), "contenidoVersiones"))); await assertSucceeds(getDocs(collection(db(AGENTE), "contenidoVersiones")));
  }],
  ["v8: el chico entrega con su observación y las consignas que hizo; la observación no pasa de 600 letras y el tipo tiene que existir", async () => {
    const t = (extra) => ({ ...trabajo("chico7", "k7"), ...extra });
    await assertSucceeds(setDoc(doc(db("chico7"), "trabajos", "tobs"), t({ observacion: "me sorprendió", hechos: [0, 1], area: "cie" })));
    await assertFails(setDoc(doc(db("chico7"), "trabajos", "tobs2"), t({ observacion: "x".repeat(601) })));
    await assertFails(setDoc(doc(db("chico7"), "trabajos", "tobs3"), t({ tipo: "otro" })));
    await assertFails(setDoc(doc(db("chico7"), "trabajos", "tobs4"), t({ hechos: [0, 1, 2, 3, 4, 5, 6, 7, 8] })));
    await assertSucceeds(setDoc(doc(db("adulto"), "trabajos", "texp"), { ...trabajo("adulto", "k7"), tipo: "exploracion", proyectoId: "p1", observacion: "salimos a mirar" }));
    await assertSucceeds(setDoc(doc(db("adulto"), "trabajos", "tvida"), { ...trabajo("adulto", "k7"), tipo: "vida" }));
    await assertFails(setDoc(doc(db("chico7"), "trabajos", "tobs5"), t({ nota: "campo de más" })));
  }],
  ["una guía vacía o con un campo de más no entra", async () => { await assertFails(setDoc(doc(db("adulto"), "guias", "fz"), { ...guia("adulto"), etapas: [] })); await assertFails(setDoc(doc(db("adulto"), "guias", "fz"), { ...guia("adulto"), clave: "x" })); }],
  // ── v10 (8-dic-2026): sellos de tiempo ──
  ["v10: el agente crea un sello; un adulto lo lee; la casa y un chico no", async () => { await assertSucceeds(setDoc(doc(db(AGENTE), "sellos", "s1"), sello(AGENTE))); await assertSucceeds(getDoc(doc(db("adulto"), "sellos", "s1"))); await assertFails(getDoc(doc(db("casa"), "sellos", "s1"))); await assertFails(getDoc(doc(db("chico7"), "sellos", "s1"))); }],
  ["v10: un adulto no crea sellos; el agente no los crea a nombre de otro, con un campo de más ni con otra forma", async () => { await assertFails(setDoc(doc(db("adulto"), "sellos", "s2"), sello("adulto"))); await assertFails(setDoc(doc(db(AGENTE), "sellos", "s3"), sello("adulto"))); await assertFails(setDoc(doc(db(AGENTE), "sellos", "s4"), { ...sello(AGENTE), extra: 1 })); await assertFails(setDoc(doc(db(AGENTE), "sellos", "s5"), sello(AGENTE, { huella: "corta" }))); }],
  ["v10: el agente sólo completa el anclaje en Bitcoin; la lista, la huella y el sello RFC 3161 no cambian", async () => { await assertSucceeds(updateDoc(doc(db(AGENTE), "sellos", "s1"), { ots: [{ cal: "c", nonce: "n", resp: "otra", completo: true }], otsEstado: "bitcoin", actualizado: 2 })); await assertFails(updateDoc(doc(db(AGENTE), "sellos", "s1"), { manifiesto: "otra lista" })); await assertFails(updateDoc(doc(db(AGENTE), "sellos", "s1"), { tsr: "otro" })); await assertFails(updateDoc(doc(db(AGENTE), "sellos", "s1"), { ots: [] })); await assertFails(updateDoc(doc(db(MAURO), "sellos", "s1"), { otsEstado: "pendiente" })); }],
  ["v10: nadie borra un sello, ni Mauro", async () => { await assertFails(deleteDoc(doc(db(MAURO), "sellos", "s1"))); await assertFails(deleteDoc(doc(db(AGENTE), "sellos", "s1"))); }],
  // ── borrar ──
  ["v12: la SONDA dice qué versión está publicada y si el agente entra, sin datos", async () => {
    const sello = reglas.match(/allow get: if v == "([^"]+)"/)[1];
    await assertSucceeds(getDoc(doc(db(null), "_reglas/" + sello)));
    await assertFails(getDoc(doc(db(null), "_reglas/v0-00000000")));
    await assertSucceeds(getDoc(doc(db(AGENTE), "_reglas/agente")));
    await assertFails(getDoc(doc(db(MAURO), "_reglas/agente")));
    await assertFails(getDocs(collection(db(AGENTE), "_reglas")));
    await assertFails(setDoc(doc(db(AGENTE), "_reglas/" + sello), { x: 1 }));
  }],
  ["v13: la clase de música de BandoMaps la entrega el chico, con su detalle y nada más", async () => {
    const { docTrabajo } = await import("../../educacion.js");
    const m = (musica, extra = {}) => ({ ...docTrabajo({ asignada: { kidId: "k7", fecha: "2026-12-08", fichaId: "musica-libre" }, tipo: "musica", titulo: "Clase de música", minutos: 20, area: "art", musica }, { uid: "chico7", nombre: "x" }), ...extra });
    const bien = { modalidad: "libre", instrumento: "Acordeón", herramientas: { acordeon: 12, cancion: 5 }, ejercicios: [{ id: "acordeon-n1", a: 4, f: 1 }], canciones: ["c1"], inicio: 1, fin: 2 };
    await assertSucceeds(addDoc(collection(db("chico7"), "trabajos"), m(bien)));
    await assertFails(addDoc(collection(db("chico7"), "trabajos"), { ...m(bien), kidId: "k10" }));
    await assertFails(addDoc(collection(db("chico7"), "trabajos"), m(bien, { musica: { ...bien, modalidad: "otra" } })));
    await assertFails(addDoc(collection(db("chico7"), "trabajos"), m(bien, { musica: { ...bien, nombre: "campo de más" } })));
    await assertFails(addDoc(collection(db("chico7"), "trabajos"), m(bien, { musica: { ...bien, canciones: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] } })));
    await assertFails(addDoc(collection(db("chico7"), "trabajos"), { ...trabajo("chico7", "k7"), musica: bien }));   // el detalle sólo en un trabajo de música
    await assertFails(addDoc(collection(db(AGENTE), "trabajos"), { ...m(bien), uid: AGENTE }));
  }],
  ["v14: el MANDO: las órdenes las corrigen un adulto o el agente, con versión que sube de a uno; las leen la casa y los chicos", async () => {
    const { docOrden } = await import("../../ordenes.js"); const o = (uid, version = 1, extra = {}) => ({ ...docOrden({ nombre: "Sector azul", lineas: ["adelante 1", "girar izq 90"], version }, { uid, nombre: "x" }, 5), ...extra });
    await assertSucceeds(setDoc(doc(db(AGENTE), "mandoOrdenes", "o1"), o(AGENTE)));
    await assertSucceeds(setDoc(doc(db("adulto"), "mandoOrdenes", "o1"), o("adulto", 2)));
    await assertFails(setDoc(doc(db(AGENTE), "mandoOrdenes", "o1"), o(AGENTE, 2)));   // pisaría una versión
    await assertFails(setDoc(doc(db("casa"), "mandoOrdenes", "o1"), o("casa", 3)));
    await assertFails(setDoc(doc(db(AGENTE), "mandoOrdenes", "o2"), o(AGENTE, 1, { clave: "x" }))); await assertFails(setDoc(doc(db(AGENTE), "mandoOrdenes", "o3"), o(AGENTE, 1, { lineas: [] })));
    for (const q of ["casa", "chico7", "adulto", AGENTE]) await assertSucceeds(getDocs(collection(db(q), "mandoOrdenes")));
    await assertFails(getDocs(collection(db(null), "mandoOrdenes")));
  }],
  ["v14: las PRUEBAS las crea quien maneja, a su nombre; las leen los adultos y el agente; el agente no las inventa y nadie las edita", async () => {
    const { docPrueba } = await import("../../ordenes.js"); const x = (uid, extra = {}) => ({ ...docPrueba({ nombre: "Sector azul", version: 1, lineas: ["adelante 1"], registro: "ok", resultado: "mal", paso: 0, motivos: ["choco"], nota: "" }, { uid, nombre: "x" }, 5), ...extra });
    for (const q of ["casa", "chico7", "adulto"]) await assertSucceeds(setDoc(doc(db(q), "mandoPruebas", "p-" + q), x(q)));
    await assertFails(setDoc(doc(db("casa"), "mandoPruebas", "p1"), x("adulto"))); await assertFails(setDoc(doc(db("casa"), "mandoPruebas", "p2"), x("casa", { resultado: "otro" })));
    await assertFails(setDoc(doc(db("casa"), "mandoPruebas", "p3"), x("casa", { registro: "x".repeat(8001) })));
    await assertFails(setDoc(doc(db(AGENTE), "mandoPruebas", "p4"), x(AGENTE))); await assertFails(updateDoc(doc(db("adulto"), "mandoPruebas", "p-adulto"), { nota: "y" }));
    await assertSucceeds(getDoc(doc(db(AGENTE), "mandoPruebas", "p-casa"))); await assertFails(getDoc(doc(db("chico7"), "mandoPruebas", "p-casa")));
  }],
  ["v11: el agente NO da permisos, NO borra contenidos y NO toca evidencias ni evaluaciones", async () => {
    await assertFails(setDoc(doc(db(AGENTE), "usuarios", "nuevo9"), { activo: true, rol: "nino", nombre: "x", kidId: "k7" }));
    await assertFails(deleteDoc(doc(db(AGENTE), "fichas", "f1"))); await assertFails(deleteDoc(doc(db(AGENTE), "guias", "fa")));
    await assertFails(addDoc(collection(db(AGENTE), "fotos"), { kidId: "k7", trabajoId: "t", tipo: "image/jpeg", datos: "data:x", uid: AGENTE, por: "C", creado: 1 }));
  }],
  ["v15: «Crear mi cuenta» deja UN pedido propio, con el mail de la cuenta; no da permiso, nadie lo edita y lo ve y lo borra sólo un administrador", async () => {
    const con = (uid, email) => env.authenticatedContext(uid, email ? { email } : {}).firestore(), n = con("nueva", "ana@ejemplo.com");
    const p = (extra = {}) => ({ nombre: "Ana", mail: "ana@ejemplo.com", creadoEn: serverTimestamp(), ...extra });
    await assertFails(setDoc(doc(n, "solicitudes", "otra"), p())); await assertFails(setDoc(doc(n, "solicitudes", "nueva"), p({ mail: "mauro@ejemplo.com" })));
    await assertFails(setDoc(doc(n, "solicitudes", "nueva"), p({ rol: "admin" }))); await assertFails(setDoc(doc(con("anon"), "solicitudes", "anon"), p({ mail: "" })));
    await assertSucceeds(getDoc(doc(n, "solicitudes", "nueva"))); await assertSucceeds(setDoc(doc(n, "solicitudes", "nueva"), p())); await assertFails(updateDoc(doc(n, "solicitudes", "nueva"), { nombre: "Otra" }));
    await assertFails(setDoc(doc(n, "usuarios", "nueva"), { activo: true, rol: "adulto", nombre: "Ana" }));
    for (const q of ["adulto", "casa", "chico7"]) await assertFails(getDocs(collection(db(q), "solicitudes")));
    await assertSucceeds(getDocs(collection(db(AGENTE), "solicitudes"))); await assertFails(deleteDoc(doc(db(AGENTE), "solicitudes", "nueva")));
    await assertSucceeds(getDocs(collection(db("mama"), "solicitudes"))); await assertSucceeds(setDoc(doc(db("mama"), "usuarios", "nueva"), { activo: true, rol: "adulto", nombre: "Ana" })); await assertSucceeds(deleteDoc(doc(db("mama"), "solicitudes", "nueva")));
  }],
  ["sólo Mauro borra", async () => { await assertFails(deleteDoc(doc(db("adulto"), "trabajos", "t1"))); await assertSucceeds(deleteDoc(doc(db(MAURO), "trabajos", "t1"))); }],
  ["una colección inventada está cerrada", () => assertFails(getDocs(collection(db(MAURO), "inventada")))],
];
let mal = 0;
for (const [n, f] of casos) { try { await f(); console.log("  ✓ " + n); } catch (e) { mal++; console.log("  ✖ " + n + "\n      " + String(e.message).split("\n")[0]); } }
console.log(`\n${casos.length - mal}/${casos.length} casos contra el emulador`);
await env.cleanup(); process.exit(mal ? 1 : 0);
