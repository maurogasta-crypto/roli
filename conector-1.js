/* ═══════════════════════════════════════════════════════════════════════
   conector-1.js — EL CONTRATO DE LA ESCUELA CON TIMÓN. Sello: conector-1.0 (7-dic-2026)

   Mauro, 7-dic-2026: «las próximas propuestas y aprobaciones de fichas tienen que ser desde Timón: todo lo que tenga que
   ver con la coordinación de las actividades de la familia de los niños, agendas, etcétera, tiene que tener su correspondencia
   en Timón». Por acá, y sólo por acá, Timón lee y actúa sobre la escuela (misma regla que `conector-1.js` de Casa de Puntos).

   · QUIÉN ENTRA: cada persona con SU cuenta de la escuela (Mauro o Florencia, rol admin/adulto), no una cuenta común: queda
     registrado quién aprobó (`cambios`). Las reglas no cambian: aprobar, archivar y programar son de un adulto (`adulto()`);
     el agente sigue proponiendo fichas en revisión y las personas deciden.
   · LA CUENTA se hace UNA vez, acá (`resumen`, puro: sin DOM ni red); Timón sólo la muestra. Un cambio incompatible es un
     `conector-2.js`.
   · EL SDK no se toca acá: Timón pasa la dirección de SU SDK (`cargar({ sdk })`), igual que Casa de Puntos, y esto abre una app
     con nombre propio («escuela») para no pisar la sesión de Timón. La configuración es la de `firebase-init.js` (única copia).
   · LAS FICHAS se arman y se validan con `educacion.js` (la misma forma que las reglas): ni una ficha aprobada ni una fecha
     programada salen de acá con otra forma que la de padres.html.
   ═══════════════════════════════════════════════════════════════════════ */

import * as E from "./educacion.js";
import { firebaseConfig } from "./firebase-init.js";

export const VERSION = "conector-1.0";
export const OFRECE = Object.freeze({
  base: Object.freeze(["estado", "entrar", "salir", "escuchar", "aprobar", "archivar", "programar", "quitar"]),
});
export const PUNTOS_POR_FICHA = 2;   // lo que suma una ficha hecha: el mismo número que padres.js al programar

/** Lo que Timón muestra, ya armado (regla 3: la cuenta vive acá). `st` = { fichas, ninos, asignadas, yo }. */
export function resumen(st, hoy) {
  const ninos = (st.ninos || []).filter((n) => n.activo !== false).sort((a, b) => String(a.alias).localeCompare(String(b.alias)));
  const alias = (id) => (ninos.find((n) => n.id === id) || { alias: "?" }).alias;
  const porOrden = (a, b) => (a.orden || 0) - (b.orden || 0) || String(a.titulo).localeCompare(String(b.titulo));
  const fichas = (st.fichas || []).slice().sort(porOrden);
  const liviana = (f) => ({ id: f.id, titulo: f.titulo, area: f.area, areaNombre: E.AREAS[f.area] || "", estado: f.estado, por: f.por || "", version: f.version || 1,
    ejercicios7: (f.q7 || []).length, ejercicios10: (f.q10 || []).length, roli: (f.roli && f.roli.mision) || "", falta: E.faltaParaAprobar(f) });
  const programadas = (st.asignadas || []).filter((a) => a.fecha >= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha) || String(a.kidId).localeCompare(String(b.kidId)))
    .map((a) => ({ id: a.id, fecha: a.fecha, kidId: a.kidId, alias: alias(a.kidId), titulo: a.titulo, fichaId: a.fichaId }));
  return {
    hoy,
    yo: st.yo || null,
    ninos: ninos.map((n) => ({ id: n.id, alias: n.alias, edad: n.edad })),
    enRevision: fichas.filter((f) => f.estado === "revision" || f.estado === "borrador").map(liviana),
    aprobadas: fichas.filter((f) => f.estado === "aprobada").map(liviana),
    programadas,
    deHoy: programadas.filter((a) => a.fecha === hoy),
  };
}

export async function cargar({ sdk } = {}) {
  if (!sdk) throw new Error("Falta la dirección del SDK de Firebase: la pone quien llama (Timón).");
  const [a, fs, au] = await Promise.all([import(sdk + "firebase-app.js"), import(sdk + "firebase-firestore.js"), import(sdk + "firebase-auth.js")]);
  const app = a.getApps().find((x) => x.name === "escuela") || a.initializeApp(firebaseConfig, "escuela");
  const db = fs.getFirestore(app), auth = au.getAuth(app);
  const yoDoc = async () => { const s = await fs.getDoc(fs.doc(db, "usuarios", auth.currentUser.uid)); return s.exists() ? s.data() : {}; };
  const quien = async () => { const u = await yoDoc(); return { uid: auth.currentUser.uid, nombre: u.nombre || (auth.currentUser.email || "").split("@")[0] }; };
  const cambio = async (tipo, detalle, antes, q) => fs.addDoc(fs.collection(db, "cambios"), E.docCambio(tipo, detalle + " (desde Timón)", antes ? JSON.stringify(antes).slice(0, 2000) : "", q));
  const leerFicha = async (id) => { const s = await fs.getDoc(fs.doc(db, "fichas", id)); if (!s.exists()) throw new Error("Esa ficha ya no existe."); return { id, ...s.data() }; };
  const pasarA = async (id, estado) => {
    const previo = await leerFicha(id), q = await quien();
    const v = E.validarFicha({ ...previo, estado }, {});
    if (!v.ok) throw new Error(v.errores.join(" "));
    if (estado === "aprobada") { const falta = E.faltaParaAprobar(v.ficha); if (falta.length) throw new Error("Para aprobar falta: " + falta.join(", ") + "."); }
    await fs.setDoc(fs.doc(db, "fichas", id), E.docFicha({ ...v.ficha, estado, version: previo.version || 1 }, q, Date.now(), previo));
    await cambio("ficha", v.ficha.titulo + " → " + estado, { estado: previo.estado }, q);
  };
  return {
    /** Avisa si hay una sesión de la escuela (`{ mail }`) o no (`null`). Devuelve con qué dejar de escuchar. */
    estado: (cb) => au.onAuthStateChanged(auth, (u) => cb(u ? { mail: u.email || "" } : null)),
    entrar: (mail, clave) => au.signInWithEmailAndPassword(auth, mail, clave),
    salir: () => au.signOut(auth),
    /** Escucha las fichas, los chicos y lo programado, y entrega el `resumen` cada vez que algo cambia. */
    escuchar(cb, hoyFn, alFallar = () => {}) {
      const st = { fichas: null, ninos: [], asignadas: [], yo: null };
      const dar = () => { if (st.fichas) cb(resumen(st, hoyFn())); };
      const lista = (s) => s.docs.map((d) => Object.assign(d.data(), { id: d.id }));
      const subs = [
        fs.onSnapshot(fs.collection(db, "fichas"), (s) => { st.fichas = lista(s); dar(); }, alFallar),
        fs.onSnapshot(fs.collection(db, "ninos"), (s) => { st.ninos = lista(s); dar(); }, alFallar),
        fs.onSnapshot(fs.collection(db, "asignadas"), (s) => { st.asignadas = lista(s); dar(); }, alFallar),
        fs.onSnapshot(fs.doc(db, "usuarios", auth.currentUser.uid), (s) => { const u = s.exists() ? s.data() : {}; st.yo = { rol: u.rol || "", nombre: u.nombre || "", activo: u.activo === true }; dar(); }, alFallar),
      ];
      return () => subs.forEach((u) => { try { u(); } catch (e) { /* ya estaba cerrado */ } });
    },
    /** Aprobar una ficha en revisión (se valida igual que en padres.html: objetivos, clave, fuente o aviso, ejercicios de las dos edades). */
    aprobar: (id) => pasarA(id, "aprobada"),
    archivar: (id) => pasarA(id, "archivada"),
    /** La ficha de UN día para UN chico (la edad decide los ejercicios). Sólo fichas aprobadas. Es lo que ve en Casa de Puntos. */
    async programar(fichaId, fecha, kidId) {
      const f = await leerFicha(fichaId), q = await quien();
      if (f.estado !== "aprobada") throw new Error("Sólo se programan fichas aprobadas.");
      const n = await fs.getDoc(fs.doc(db, "ninos", kidId)); if (!n.exists()) throw new Error("Ese chico no está cargado.");
      const asig = E.proyectarAsignada(f, { kidId, edad: n.data().edad }, fecha, PUNTOS_POR_FICHA, q);
      await fs.setDoc(fs.doc(db, "asignadas", E.idAsignada(fecha, kidId)), asig);
      await cambio("programar", f.titulo + " · " + fecha + " · " + n.data().alias, null, q);
    },
    quitar: async (fecha, kidId) => { const q = await quien(); await fs.deleteDoc(fs.doc(db, "asignadas", E.idAsignada(fecha, kidId))); await cambio("programar", "se quitó la ficha del " + fecha, null, q); },
  };
}
