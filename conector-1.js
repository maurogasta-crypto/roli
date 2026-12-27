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

export const VERSION = "conector-1.10";   // 1.10 (24-dic-2026): «Crear mi cuenta»: `registrar` y `olvide`, y `estado` distingue la cuenta que espera permiso (`cb(null, { espera: true, mail })`) y avisa solo cuando se lo dan; 1.9 (8-dic-2026): la clase de música también con UNA sesión compartida (la cuenta de la casa, o la de un adulto): `miChico(kidId)` y `registrarClase({ kidId })`, el chico se elige; 1.8 (8-dic-2026): BandoMaps manda la CLASE DE MÚSICA (`OFRECE.musica`: `miChico`, `musicaDeHoy`, `registrarClase`, `modalidades`), con la cuenta del chico; 1.7 1.7 (7-dic-2026): las áreas (`areas`) salen del contrato, para que Timón no las copie (se sumó «Música y arte»); 1.6 (7-dic-2026): lo hecho y lo que falta revisar (`hecha`, `porRevisar`), para que Timón lo ponga en el día del adulto a cargo;   // 1.1 (7-dic-2026): los pedidos de ficha; 1.2 (7-dic-2026): editar la ficha y su guía completa (`abrirFicha`, `guardarFicha`, `guardarGuia`, `subirImagen`)
export const OFRECE = Object.freeze({
  // 1.8: lo que usa BandoMaps (la app de música), con la cuenta del CHICO (rol nino): sólo crea su clase como un `trabajo` de tipo `musica`.
  musica: Object.freeze(["estado", "entrar", "registrar", "olvide", "salir", "miChico", "musicaDeHoy", "registrarClase", "modalidades"]),
  base: Object.freeze(["estado", "entrar", "registrar", "olvide", "salir", "escuchar", "aprobar", "archivar", "programar", "quitar", "pedirFicha", "descartarPedido", "limites", "abrirFicha", "guardarFicha", "guardarGuia", "subirImagen", "limitesGuia", "guardarFundamentos", "limitesFundamentos", "usoDeFicha", "areas"]),
});
export const PUNTOS_POR_FICHA = 2;   // lo que suma una ficha hecha: el mismo número que padres.js al programar

/** Lo que Timón muestra, ya armado (regla 3: la cuenta vive acá). `st` = { fichas, ninos, asignadas, pedidos, trabajos, evaluaciones, yo }. */
export function resumen(st, hoy) {
  const ninos = (st.ninos || []).filter((n) => n.activo !== false).sort((a, b) => String(a.alias).localeCompare(String(b.alias)));
  const alias = (id) => (ninos.find((n) => n.id === id) || { alias: "?" }).alias;
  const porOrden = (a, b) => (a.orden || 0) - (b.orden || 0) || String(a.titulo).localeCompare(String(b.titulo));
  const fichas = (st.fichas || []).slice().sort(porOrden);
  const pedidos = (st.pedidos || []).slice().sort((a, b) => (b.creado || 0) - (a.creado || 0));
  const pedidaDe = (id) => pedidos.find((p) => p.fichaId === id && p.estado === "lista");
  const liviana = (f) => ({ sugerida: pedidaDe(f.id) ? { fecha: pedidaDe(f.id).fecha || "", para: pedidaDe(f.id).para || [], pedido: pedidaDe(f.id).tema } : null, id: f.id, titulo: f.titulo, area: f.area, areaNombre: E.AREAS[f.area] || "", estado: f.estado, por: f.por || "", version: f.version || 1,
    ejercicios7: (f.q7 || []).length, ejercicios10: (f.q10 || []).length, roli: (f.roli && f.roli.mision) || "", falta: E.faltaParaAprobar(f) });
  // 1.6: lo HECHO (hay un trabajo de esa asignación) y lo que falta REVISAR (un trabajo de los últimos 14 días sin la observación de un adulto). Una corrección anula a la que reemplaza.
  const trab = st.trabajos || [], corregidos = new Set(trab.map((t) => t.reemplaza).filter(Boolean)), vigentes = trab.filter((t) => !corregidos.has(t.id));
  const evs = st.evaluaciones || [], evAnuladas = new Set(evs.map((e) => e.reemplaza).filter(Boolean)), evaluados = new Set(evs.filter((e) => !evAnuladas.has(e.id)).map((e) => e.trabajoId));
  const hechas = new Set(vigentes.map((t) => t.asignadaId).filter(Boolean));
  const programadas = (st.asignadas || []).filter((a) => a.fecha >= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha) || String(a.kidId).localeCompare(String(b.kidId)))
    .map((a) => ({ id: a.id, fecha: a.fecha, kidId: a.kidId, alias: alias(a.kidId), titulo: a.titulo, fichaId: a.fichaId, hecha: hechas.has(a.id) }));
  const porRevisar = vigentes.filter((t) => !evaluados.has(t.id) && t.fecha >= E.sumarDias(hoy, -14) && t.fecha <= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((t) => ({ id: t.id, fecha: t.fecha, kidId: t.kidId, alias: alias(t.kidId), titulo: t.titulo || "", fichaId: t.fichaId || "", tipo: t.tipo }));
  return {
    hoy,
    yo: st.yo || null,
    ninos: ninos.map((n) => ({ id: n.id, alias: n.alias, edad: n.edad })),
    enRevision: fichas.filter((f) => f.estado === "revision" || f.estado === "borrador").map(liviana),
    aprobadas: fichas.filter((f) => f.estado === "aprobada").map(liviana),
    programadas,
    deHoy: programadas.filter((a) => a.fecha === hoy),
    porRevisar,
    // lo pedido desde Timón: lo que sigue esperando a la corrida diaria, y lo reciente (con la ficha que quedó, si ya está)
    pedidos: pedidos.filter((p) => p.estado === "pedida" || (Date.now() - (p.creado || 0)) < 14 * 864e5).slice(0, 12).map((p) => ({ id: p.id, tema: p.tema, area: p.area, areaNombre: E.AREAS[p.area] || "", para: (p.para || []).map(alias), paraIds: p.para || [], fecha: p.fecha || "", adjuntos: p.adjuntos || 0,
      estado: p.estado, estadoNombre: (E.PEDIDO.estados[p.estado] || p.estado), fichaId: p.fichaId || "", nota: p.nota || "", por: p.por || "" })),
  };
}

export async function cargar({ sdk } = {}) {
  if (!sdk) throw new Error("Falta la dirección del SDK de Firebase: la pone quien llama (Timón).");
  const [a, fs, au] = await Promise.all([import(sdk + "firebase-app.js"), import(sdk + "firebase-firestore.js"), import(sdk + "firebase-auth.js")]);
  const app = a.getApps().find((x) => x.name === "escuela") || a.initializeApp(firebaseConfig, "escuela");
  const db = fs.getFirestore(app);
  // 27-dic-2026: sin la ventanita de Google, que en Safari (el iPad) deja la sesión esperando
  const auth = ((x) => { try { return au.initializeAuth(x, { persistence: [au.indexedDBLocalPersistence, au.browserLocalPersistence, au.browserSessionPersistence] }); } catch { return au.getAuth(x); } })(app);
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
    /** Los topes de un pedido (cuántos archivos, de qué tamaño), para que la pantalla reduzca antes de mandar. */
    limites: E.PEDIDO,
    /** Las áreas de la escuela ({ mat: "Matemática", …, art: "Música y arte" }): las mismas de educacion.js. */
    areas: E.AREAS,
    /** Los topes de la guía (etapas, pasos, tamaño de cada foto), para armar el editor. */
    limitesGuia: E.GUIA,
    /** Los topes de los fundamentos pedagógicos de una ficha. */
    limitesFundamentos: E.FUND,
    /** 1.8 · Las propuestas de música ({ entrenamiento: { ficha, nombre }, … }): cada una es una ficha de la escuela con su guía y sus fundamentos. */
    modalidades: E.MUSICA.modalidades,
    /** 1.8/1.9 · De quién es esta sesión. Cuenta de un chico: { kidId, alias, compartida: false }. Cuenta de la casa o de un adulto (1.9, Mauro 8-dic:
     *  «es una sola sesión y cada uno elige quién es»): sin `kidId`, { kidId: null, alias: "", compartida: true, chicos: [{ kidId, alias }] } para elegir;
     *  con `kidId`, ese chico (si está cargado y activo). Si no, un error que lo dice. */
    async miChico(kidId) {
      const u = await yoDoc();
      if (u.activo !== true) throw new Error("Esta cuenta de la escuela todavía no está habilitada.");
      if (u.rol === "nino" && u.kidId) {
        if (kidId && kidId !== u.kidId) throw new Error("Esta es la cuenta de otro chico.");
        const n = await fs.getDoc(fs.doc(db, "ninos", u.kidId));
        return { kidId: u.kidId, alias: n.exists() ? n.data().alias || "" : "", compartida: false };
      }
      if (!["casa", "adulto", "admin"].includes(u.rol)) throw new Error("Esta cuenta de la escuela no puede guardar clases.");
      const chicos = (await fs.getDocs(fs.collection(db, "ninos"))).docs.map((d) => ({ kidId: d.id, alias: d.data().alias || "", activo: d.data().activo !== false }))
        .filter((c) => c.activo).map(({ kidId: k, alias }) => ({ kidId: k, alias })).sort((a, b) => a.alias.localeCompare(b.alias));
      if (!kidId) return { kidId: null, alias: "", compartida: true, chicos };
      const c = chicos.find((x) => x.kidId === kidId); if (!c) throw new Error("Ese chico no está en la escuela.");
      return { ...c, compartida: true, chicos };
    },
    /** 1.8 · Si hoy hay programada una ficha de música para este chico: { asignadaId, fichaId, fichaVersion, titulo, modalidad }; si no, null. */
    async musicaDeHoy(fecha, kidId) {
      const s = await fs.getDoc(fs.doc(db, "asignadas", E.idAsignada(fecha, kidId))); if (!s.exists()) return null;
      const a = s.data(), mod = Object.entries(E.MUSICA.modalidades).find(([, m]) => m.ficha === a.fichaId);
      if (a.area !== "art" && !mod) return null;
      return { asignadaId: s.id, fichaId: a.fichaId, fichaVersion: a.fichaVersion || null, titulo: a.titulo || "", modalidad: mod ? mod[0] : null };
    },
    /** 1.8 · «Terminé la clase» en BandoMaps: un `trabajo` de tipo `musica` (área Música y arte) a nombre del chico, ligado a la ficha de la propuesta
     *  —o a la de hoy, si hay una de música programada—. `musica` = { modalidad, instrumento, herramientas, ejercicios, canciones, inicio, fin } (`docMusica`).
     *  Se sella esa noche con las demás evidencias. Devuelve el id. 1.9: con la sesión compartida (casa o adulto), `kidId` dice de quién es (obligatorio). */
    async registrarClase({ fecha, minutos, comentario = "", autoeval, musica, kidId }) {
      const yo = await this.miChico(kidId), q = await quien();
      if (!yo.kidId) throw new Error("Elegí quién tomó la clase.");
      const mod = E.MUSICA.modalidades[musica && musica.modalidad]; if (!mod) throw new Error("Elegí qué propuesta fue.");
      const hoy = await this.musicaDeHoy(fecha, yo.kidId).catch(() => null);
      const deHoy = hoy && (!hoy.modalidad || hoy.modalidad === musica.modalidad) ? hoy : null;
      const asignada = { kidId: yo.kidId, fecha, id: deHoy ? deHoy.asignadaId : undefined, fichaId: deHoy ? deHoy.fichaId : mod.ficha, fichaVersion: deHoy ? deHoy.fichaVersion || undefined : undefined, area: "art" };
      const t = E.docTrabajo({ asignada, tipo: "musica", titulo: (deHoy && deHoy.titulo) || "Música · " + mod.nombre, enunciado: [], respuesta: { texto: comentario }, minutos, autoeval, area: "art", musica }, q);
      const r = await fs.addDoc(fs.collection(db, "trabajos"), t);
      return r.id;
    },
    /** Avisa si hay una sesión de la escuela CON PERMISO (`cb({ mail })`) o no (`cb(null)`). Una cuenta creada que espera permiso: `cb(null, { espera: true, mail })`;
     *  cuando se lo dan avisa solo. Sin señal vale la sesión, como siempre. Devuelve con qué dejar de escuchar. */
    estado(cb) {
      let dejar = null, ultimo;
      const dar = (clave, ...a) => { if (clave !== ultimo) { ultimo = clave; cb(...a); } };
      const soltar = () => { if (dejar) { dejar(); dejar = null; } };
      const fin = au.onAuthStateChanged(auth, (u) => {
        soltar(); ultimo = undefined;
        if (!u) return dar("no", null);
        const mail = u.email || "";
        dejar = fs.onSnapshot(fs.doc(db, "usuarios", u.uid), (s) => {
          if ((s.exists() && s.data().activo === true) || (!s.exists() && s.metadata.fromCache)) dar("si", { mail });
          else dar("espera", null, { espera: true, mail });
        }, () => dar("si", { mail }));
      });
      return () => { soltar(); fin(); };
    },
    entrar: (mail, clave) => au.signInWithEmailAndPassword(auth, mail, clave),
    /** «Crear mi cuenta» (alta.js de `datos`): crea la cuenta y deja el pedido; el permiso lo da un administrador. Devuelve { estado, texto }. */
    async registrar(mail, clave, nombre) {
      const A = await import("https://maurogasta-crypto.github.io/datos/alta.js");
      const r = await A.registrar(Object.assign({ auth, db }, au, fs), { mail, clave, nombre });
      return { estado: r.estado, texto: A.decir(r) };
    },
    olvide: (mail) => au.sendPasswordResetEmail(auth, mail),
    salir: () => au.signOut(auth),
    /** Escucha las fichas, los chicos y lo programado, y entrega el `resumen` cada vez que algo cambia. */
    escuchar(cb, hoyFn, alFallar = () => {}) {
      const st = { fichas: null, ninos: null, asignadas: null, pedidos: [], trabajos: [], evaluaciones: [], yo: null };
      // 1.6: sólo lo reciente de lo hecho y lo observado (dos consultas por un campo, sin índices compuestos); la miniatura viaja, pero son pocas.
      const desdeT = E.sumarDias(hoyFn(), -14), desdeE = Date.now() - 30 * 864e5;
      // 1.5: no avisa hasta tener fichas, chicos y asignaciones (antes la tarjeta decía un instante «hoy no hay ficha»)
      const dar = () => { if (st.fichas && st.ninos && st.asignadas) cb(resumen(st, hoyFn())); };
      const lista = (s) => s.docs.map((d) => Object.assign(d.data(), { id: d.id }));
      const subs = [
        fs.onSnapshot(fs.collection(db, "fichas"), (s) => { st.fichas = lista(s); dar(); }, alFallar),
        fs.onSnapshot(fs.collection(db, "ninos"), (s) => { st.ninos = lista(s); dar(); }, alFallar),
        fs.onSnapshot(fs.collection(db, "asignadas"), (s) => { st.asignadas = lista(s); dar(); }, alFallar),
        fs.onSnapshot(fs.collection(db, "pedidosFichas"), (s) => { st.pedidos = lista(s); dar(); }, alFallar),
        fs.onSnapshot(fs.query(fs.collection(db, "trabajos"), fs.where("fecha", ">=", desdeT)), (s) => { st.trabajos = lista(s); dar(); }, alFallar),
        fs.onSnapshot(fs.query(fs.collection(db, "evaluaciones"), fs.where("creado", ">=", desdeE)), (s) => { st.evaluaciones = lista(s); dar(); }, alFallar),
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
    /** Pedir el armado de una ficha: un contenido o material (texto) y, si hace falta, imágenes o documentos ya reducidos (`{ nombre, tipo, datos }`, `datos` = data URL).
     *  La corrida diaria la arma y la deja EN REVISIÓN: vuelve acá como una ficha para aprobar, con el día y los chicos que se pidieron. */
    async pedirFicha({ tema, area, para, fecha = "", adjuntos = [] }) {
      const v = E.validarPedido({ tema, area, para, fecha, adjuntos });
      if (!v.ok) throw new Error(v.errores.join(" "));
      const q = await quien();
      const r = await fs.addDoc(fs.collection(db, "pedidosFichas"), E.docPedidoFicha(v.pedido, q));
      for (const [i, a] of adjuntos.entries()) await fs.setDoc(fs.doc(db, "pedidosFichas", r.id, "adjuntos", "a" + (i + 1)), E.docAdjuntoPedido(a, q));
      await cambio("pedido", "se pidió una ficha: " + v.pedido.tema.slice(0, 120), null, q);
      return r.id;
    },
    /** Una ficha ENTERA para editarla (con la clave: sólo la ven los adultos), su guía completa y las fotos de la guía. */
    async abrirFicha(id) {
      const f = await leerFicha(id), g = await fs.getDoc(fs.doc(db, "guias", id)), im = await fs.getDocs(fs.collection(db, "guias", id, "imagenes"));
      const fu = await fs.getDoc(fs.doc(db, "fundamentos", id)), os = await fs.getDocs(fs.collection(db, "objetivos"));
      const textos = Object.fromEntries(os.docs.map((d) => [d.id, d.data().texto || ""]));
      return { ficha: f, guia: g.exists() ? g.data() : null, fundamentos: fu.exists() ? fu.data() : null, objetivos: (f.objetivos || []).map((c) => ({ codigo: c, texto: textos[c] || "" })), imagenes: im.docs.map((d) => ({ id: d.id, nombre: d.data().nombre, datos: d.data().datos })) };
    },
    /** Guardar lo que se editó de la ficha. Si cambió el contenido sube la versión y queda la anterior en `fichasVersiones` (igual que en padres.html). */
    async guardarFicha(id, cambios) {
      const previo = await leerFicha(id), q = await quien();
      const codigos = (await fs.getDocs(fs.collection(db, "objetivos"))).docs.map((d) => d.id), nombres = (await fs.getDocs(fs.collection(db, "ninos"))).docs.map((d) => d.data().alias);
      const v = E.validarFicha({ ...previo, ...cambios, estado: previo.estado, version: previo.version || 1 }, { codigos, nombres });
      if (!v.ok) throw new Error(v.errores.join(" "));
      const f = v.ficha, contenido = (x) => JSON.stringify([x.titulo, x.objetivos, x.q7, x.q10, E.sanearSvg(x.img), x.roli, x.clave]);
      if (contenido(previo) !== contenido(f)) f.version = (previo.version || 1) + 1;
      const ahora = Date.now();
      await fs.setDoc(fs.doc(db, "fichas", id), E.docFicha(f, q, ahora, previo));
      if (f.version !== (previo.version || 1)) await fs.addDoc(fs.collection(db, "fichasVersiones"), E.docFichaVersion(id, f, q, ahora));
      await cambio("ficha", f.titulo + " (editada, v" + f.version + ")", { version: previo.version }, q);
      return f.version;
    },
    /** Una foto para la guía (ya reducida: `datos` es una data URL de hasta `E.GUIA.imagenMax` caracteres). Devuelve su id, para ponerla en una etapa. */
    async subirImagen(id, { nombre, datos }) {
      if (!/^data:image\//.test(datos || "") || datos.length > E.GUIA.imagenMax) throw new Error("La imagen es demasiado grande o no es una imagen.");
      const q = await quien(), iid = "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      await fs.setDoc(fs.doc(db, "guias", id, "imagenes", iid), E.docImagenGuia({ nombre, datos }, q));
      return iid;
    },
    /** Guardar la guía completa (etapas con texto, pasos y fotos). Valida que cada foto nombrada esté cargada y que no haya nombres de chicos. */
    async guardarGuia(id, guia) {
      const q = await quien(), im = await fs.getDocs(fs.collection(db, "guias", id, "imagenes")), nombres = (await fs.getDocs(fs.collection(db, "ninos"))).docs.map((d) => d.data().alias);
      const f = await leerFicha(id), v = E.validarGuia({ ...guia, titulo: f.titulo }, { imagenes: im.docs.map((d) => d.id), nombres });
      if (!v.ok) throw new Error(v.errores.join(" "));
      const ref = fs.doc(db, "guias", id), prev = await fs.getDoc(ref);
      if (prev.exists()) await fs.addDoc(fs.collection(db, "contenidoVersiones"), E.docContenidoVersion(id, "guia", prev.data().version, prev.data(), q));
      await fs.setDoc(ref, E.docGuia(v.guia, q, Date.now(), prev.exists() ? prev.data() : null));
      await cambio("guia", "guía de la ficha " + id + " (editada)", null, q);
    },
    /** Los fundamentos pedagógicos de la ficha (el porqué, cómo se liga al programa y a sus objetivos, orientaciones para el adulto). Sólo los leen los adultos. */
    async guardarFundamentos(id, fund) {
      const q = await quien(), f = await leerFicha(id), nombres = (await fs.getDocs(fs.collection(db, "ninos"))).docs.map((d) => d.data().alias);
      const v = E.validarFundamentos(fund, { codigos: f.objetivos || [], nombres });
      if (!v.ok) throw new Error(v.errores.join(" "));
      const ref = fs.doc(db, "fundamentos", id), prev = await fs.getDoc(ref);
      if (prev.exists()) await fs.addDoc(fs.collection(db, "contenidoVersiones"), E.docContenidoVersion(id, "fundamentos", prev.data().version, prev.data(), q));
      await fs.setDoc(ref, E.docFundamentos(v.fundamentos, q, Date.now(), prev.exists() ? prev.data() : null));
      await cambio("fundamentos", "fundamentos de la ficha " + id + " (editados)", null, q);
    },
    /** Cuántas veces se programó y se registró una ficha (por chico), para resumir o analizar: lo que sale de `asignadas` y `trabajos` con su `fichaId`. */
    async usoDeFicha(id) {
      const ninos = Object.fromEntries((await fs.getDocs(fs.collection(db, "ninos"))).docs.map((d) => [d.id, d.data().alias || d.id]));
      const asig = (await fs.getDocs(fs.query(fs.collection(db, "asignadas"), fs.where("fichaId", "==", id)))).docs.map((d) => d.data());
      const trab = (await fs.getDocs(fs.query(fs.collection(db, "trabajos"), fs.where("fichaId", "==", id)))).docs.map((d) => ({ id: d.id, ...d.data() }));
      const corregidos = new Set(trab.map((t) => t.reemplaza).filter(Boolean));   // un trabajo corregido cuenta una sola vez (el nuevo)
      const por = {};
      for (const a of asig) (por[ninos[a.kidId] || a.kidId] ||= { programadas: 0, registros: 0, ultima: "" }).programadas++;
      for (const t of trab.filter((x) => !corregidos.has(x.id))) { const r = (por[ninos[t.kidId] || t.kidId] ||= { programadas: 0, registros: 0, ultima: "" }); r.registros++; if ((t.fecha || "") > r.ultima) r.ultima = t.fecha; }
      return { programadas: asig.length, registros: trab.length - corregidos.size, porChico: por };
    },
    descartarPedido: async (id) => { const s = await fs.getDoc(fs.doc(db, "pedidosFichas", id)); if (!s.exists()) throw new Error("Ese pedido ya no existe."); await fs.setDoc(fs.doc(db, "pedidosFichas", id), { ...s.data(), estado: "descartada", actualizado: Date.now() }); },
    quitar: async (fecha, kidId) => { const q = await quien(); await fs.deleteDoc(fs.doc(db, "asignadas", E.idAsignada(fecha, kidId))); await cambio("programar", "se quitó la ficha del " + fecha, null, q); },
  };
}
