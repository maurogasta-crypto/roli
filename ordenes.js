/* ordenes.js — las ÓRDENES de Roli que viven fuera del robot: cómo se parten, cómo se siguen y cómo se guardan. Sin DOM, sin red.
   Sello: ordenes-12 (29-dic-2026: una medida baja que no es cero es un cable al aire); ordenes-11 (29-dic-2026: qué le pasa al medidor de batería, `medidorDice`); ordenes-10 (26-dic-2026: las franjas de la batería); ordenes-9 (25-dic-2026: «musica», la clave de candombe, que toca el propio robot; las flechas y las notas de la bocina). Mauro: «un control interactivo de lo que va sucediendo y un feedback de lo que funcionó y no funcionó […] leídos por este
   chat y actualizando los comandos […] sin tener que estar cargando nuevamente el programa todas las veces».
   Una orden (`mandoOrdenes`) es una lista de líneas del firmware con nombre y versión: la corrige el chat o un adulto y el teléfono la recibe al momento.
   Una prueba (`mandoPruebas`) es lo que se mandó, lo que contestó Roli y si funcionó. Los límites PASOS y PASO son los del firmware (el banco los compara).
   Lo usan mando.js y herramientas/mando.mjs. Si cambia docOrden o docPrueba, cambia la regla en la misma tanda. */
export const VERSION = "ordenes-12";
export const PASOS = 12, PASO = 21, LINEA = 39;
export const TOPES = { lineas: 60, nombre: 60, para: 200, nota: 300, notaPrueba: 500, registro: 8000, motivos: 8 };
export const RESULTADOS = ["bien", "medias", "mal"];
// Lo que puede ir adentro de un programa del robot; lo demás se manda suelto, de a una línea.
const DE_PROGRAMA = new Set(["adelante", "atras", "izquierda", "derecha", "girar", "avanzar", "retroceder", "esperar", "di", "bocina", "parar"]);
export const PALABRAS = new Set([...DE_PROGRAMA, "hola", "ayuda", "calibrar", "desvio", "proteccion", "velocidad", "rumbo", "zigzag", "ruedas", "distancia", "bateria", "medidor", "explorar", "probar", "mirar", "cuando", "listar", "borrar", "nuevo", "info", "led", "parpadear", "escanear", "manejar"]);
/** Las notas para buscar en cuál suena más fuerte la bocina (Hz; 0 = seguido, para los zumbadores que suenan solos). Se guarda con «bocina tono N». */
export const NOTAS = [0, 2000, 2300, 2500, 2700, 3000, 3500, 4000];

/** «musica» no la conoce el robot: el teléfono la vuelve un programa de «bocina» y «esperar», y Roli lo toca SOLO (mando-15). Mandar golpe por golpe por Bluetooth no
 *  sirve: cada uno llega cuando puede. Un ritmo es { bpm, golpes }: la velocidad (negras por minuto) y dónde cae cada golpe en una vuelta de 16 semicorcheas, con
 *  decimales: 2.92 es la cuarta semicorchea un poco adelantada. Escrito: «musica 130 0 2.92 5.96 9.84 12.04»; «musica» sola es la que está guardada.
 *  Los tiempos de fábrica son los MEDIDOS en un repique tocando madera (dataset IEMP; Mishra y otros, «Learning Microrhythm in Uruguayan Candombe», fig. 6 y 7: golpes
 *  a 73, 149, 246 o 225, 301 y 371 % de la negra), no los de la partitura; y las llamadas que midieron Jure y Rocamora (2022) andan casi todas cerca de 130. */
export const DEL_TELEFONO = new Set(["musica"]);
export const RITMOS = [{ nombre: "Clave", golpes: [0, 2.92, 5.96, 9.84, 12.04] }, { nombre: "Clave con remate", golpes: [0, 2.92, 5.96, 9.84, 12.04, 14.84] }, { nombre: "Madera de repique", golpes: [0, 2.92, 5.96, 9, 12.04, 14.84] }];
export const RITMO = { bpm: 130, golpes: RITMOS[0].golpes }, VUELTAS = 4;
export const escribirRitmo = (r) => "musica " + r.bpm + " " + r.golpes.join(" ");
export function leerRitmo(linea) {
  const [p, bpm, ...g] = String(linea || "").split(" ").map((x, i) => (i ? Number(x) : x));
  return p === "musica" && bpm >= 60 && bpm <= 180 && g.length && g.every((x, i) => x >= 0 && x < 16 && (!i || x > g[i - 1])) ? { bpm, golpes: g } : null;
}
/** El programa que toca UNA vuelta (se repite con «ejecutar N»): { pasos } o { error }. Roli cuenta en voz alta cada paso y eso tarda: 1,04 ms por letra (9600 baudios).
 *  Se descuenta acá; medido en el chip simulado con el programa de verdad (pruebas/usb/ritmo.mjs), cada golpe cae a menos de 3 ms de su lugar por vuelta, con el programa de antes y con el optimizado (el cuarto decimal es para que Roli, que corta, no pierda una milésima). */
export function pasosDe(r) {
  const L = 10 / 9.6, sem = 15000 / r.bpm, n = r.golpes.length, falta = (i) => ((i < n - 1 ? r.golpes[i + 1] : 16 + r.golpes[0]) - r.golpes[i]) * sem, AIRE = 0.4, CON = 44 * L + AIRE, SIN = 25 * L + 0.5;
  const dur = r.golpes.map((_, i) => { const f = falta(i); return Math.round(f >= CON + 170 ? 70 : f >= CON + 140 ? f - CON - 100 : f - SIN); });   // si no entra una espera (Roli no espera menos de 0.1), el golpe se estira hasta el que sigue
  if (dur.some((d) => d < 20)) return { error: "Hay dos golpes demasiado juntos: la bocina no llega a cortar." };
  const pasos = []; let t = 0, debe = 0;
  r.golpes.forEach((_, i) => {
    const f = falta(i), habla = (11 + 5 + ("bocina " + dur[(i + 1) % n]).length) * L, espera = f >= CON + 140; debe += f;
    if (!espera) dur[i] = Math.max(20, Math.round(debe - t - habla - 0.5)); const base = dur[i] + habla; pasos.push("bocina " + dur[i]);
    if (espera) { const e = Math.max(100, Math.round(debe - t - base - 19 * L - AIRE)); pasos.push("esperar " + (e / 1000 + 0.0004).toFixed(4)); t += base + 19 * L + AIRE + e; } else t += base + 0.5;
  });
  return pasos.length > PASOS ? { error: "No entran tantos golpes en la memoria de Roli: hasta 6 por vuelta." } : { pasos };
}

/** Limpia lo escrito: minúsculas, sin tildes ni comentarios (#), una orden por línea. */
export const limpiar = (texto) => (Array.isArray(texto) ? texto : String(texto || "").split(/\n/))
  .map((l) => String(l).replace(/#.*/, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\x20-\x7e]/g, "").replace(/\s+/g, " ").trim()).filter(Boolean);

/** Parte una lista en tandas: { tipo: "suelta", linea } o { tipo: "programa", pasos: [{ texto, n }] } de hasta 12 pasos.
 *  `programa`, `fin` y `ejecutar` escritos a mano se sacan: los pone el teléfono (así una lista larga entra aunque la memoria del robot sea corta). */
export function partir(lineas) {
  const out = [], errores = []; let actual = null, inicio = 0;
  const cerrar = () => { if (actual) { out.push(actual); actual = null; } };
  const L = limpiar(lineas);
  const poner = (texto, n) => { if (!actual) actual = { tipo: "programa", pasos: [] }; actual.pasos.push({ texto, n }); if (actual.pasos.length === PASOS) cerrar(); };
  L.forEach((l, n) => {
    const p = l.split(" ")[0];
    if (p === "programa") { cerrar(); inicio = n + 1; return; }
    if (p === "fin") return;
    if (p === "ejecutar") {
      const veces = Math.min(20, Math.max(1, parseInt(l.split(" ")[1], 10) || 1)), cuerpo = L.slice(inicio, n).map((t, i) => [t, inicio + i]).filter(([t]) => DE_PROGRAMA.has(t.split(" ")[0]));
      for (let v = 1; v < veces; v++) for (const [t, i] of cuerpo) poner(t, i);
      cerrar(); inicio = n + 1; return;
    }
    if (DE_PROGRAMA.has(p)) { if (l.length > PASO) errores.push({ n, texto: l, por: "es más larga que lo que entra en un paso (" + PASO + " letras)" }); poner(l, n); return; }
    if (p === "musica") { const r = leerRitmo(l), q = r && pasosDe(r); if (l !== p && (!r || q.error)) errores.push({ n, texto: l, por: r ? q.error : "se escribe «musica», la velocidad y dónde cae cada golpe (de 0 a 16)" }); }
    else if (l.length > LINEA) errores.push({ n, texto: l, por: "es más larga que lo que lee Roli (" + LINEA + " letras)" });
    if (!PALABRAS.has(p) && !DEL_TELEFONO.has(p)) errores.push({ n, texto: l, por: "Roli no conoce la palabra «" + p + "»" });
    cerrar(); out.push({ tipo: "suelta", linea: l, n });
  });
  cerrar();
  return { lineas: L, tandas: out, errores };
}
/** Cuánto esperar como mucho a que termine una tanda (ms): lo que suman sus tiempos, con margen. */
export function espera(tanda) {
  const seg = (l) => { const [p, a, b] = l.split(" "); const x = parseFloat(a) || 0;
    return p === "explorar" ? (x || 60) + 2 : p === "avanzar" || p === "retroceder" ? 21 : p === "girar" ? Math.ceil((parseFloat(b) || 90) * 0.03) : ["adelante", "atras", "izquierda", "derecha", "esperar"].includes(p) ? (x || 1) : 1; };
  return 1000 * (tanda.tipo === "programa" ? 6 + tanda.pasos.reduce((s, p) => s + seg(p.texto) + 0.6, 0) : seg(tanda.linea));
}

/** Lo que se marca al decir cómo salió, y la corrección que se puede mandar ahí mismo (el robot la recuerda con «calibrar guardar»). */
export const MOTIVOS = [
  ["giro-menos", "Giró de menos", "calibrar giro mas"], ["giro-mas", "Giró de más", "calibrar giro menos"],
  ["torcio-izq", "Se fue a la izquierda", "desvio izq"], ["torcio-der", "Se fue a la derecha", "desvio der"],
  ["choco", "Chocó", ""], ["freno-antes", "Frenó antes", ""], ["no-arranco", "No arrancó", ""], ["patino", "Patinó", ""],
];
export const FABRICA = [
  // Las cinco de «🔧 Preparar» (mando.js). `base`: el id de la misma lista en la base; si está, se usa ésa, que es la que se corrige desde el chat.
  { id: "f-ruedas", base: "config-1-ruedas", nombre: "1 · Revisar las ruedas", para: "Un metro libre adelante. Tiene que decir BIEN. Repetila 3 veces.", lineas: ["proteccion 15", "ruedas probar"] },
  { id: "f-recto", base: "config-2-derecho", nombre: "2 · ¿Va derecho?", para: "Un metro libre y una cinta recta en el piso. Si se tuerce, decile para qué lado y repetí.", lineas: ["rumbo 1", "proteccion 15", "adelante 2"] },
  { id: "f-giro", base: "config-3-giros", nombre: "3 · ¿Gira justo?", para: "Con 4 giros tiene que quedar mirando igual que al principio.", lineas: ["girar der 90", "esperar 1", "girar der 90", "esperar 1", "girar der 90", "esperar 1", "girar der 90"] },
  { id: "f-freno", base: "config-4-freno", nombre: "4 · ¿Frena ante la pared?", para: "Un cartón parado a 60 cm, bien de frente. Tiene que frenar antes de tocarlo.", lineas: ["proteccion 15", "rumbo 1", "adelante 4"] },
  { id: "f-guardar", base: "config-5-guardar", nombre: "5 · Guardar lo que quedó bien", para: "Cuando va derecho y gira justo: lo recuerda aunque se apague.", lineas: ["calibrar guardar", "calibrar ver"] },
  { id: "f-cuadrado", nombre: "Un cuadrado", para: "¿Termina donde empezó?", lineas: ["adelante 1", "girar der 90", "adelante 1", "girar der 90", "adelante 1", "girar der 90", "adelante 1", "girar der 90", "di cuadrado"] },
];

/** Los pasos para preparar a Roli antes de un recorrido: los usa mando.html (con sus botones) y los muestra padres.html → Hoy. */
export const PREP = [
  { id: "programa", t: "Cargar el programa nuevo", quien: "adulto · laptop", usb: ["Sacale las baterías a Roli y conectá el cable USB a la laptop.", "Si el Arduino IDE está abierto, cerralo.", "Tocá «Cargar por USB» y elegí el puerto de Roli: suele decir «USB Serial» o «ttyUSB0». Tarda menos de un minuto. Lo que tenía calibrado no se borra.", "Cuando diga «Listo»: sacá el USB, poné las baterías cargadas y prendé a Roli."], li: ["Lo más fácil: en la app «Escuela y Puntos» de la laptop, Manejar a Roli → Preparar → «Cargar por USB». Si no la tenés, seguí estos pasos.", "Bajá el programa a la laptop: roli_programa.ino.", "Sacale las baterías a Roli y conectá el cable USB.", "Abrilo con el Arduino IDE. Si pregunta por una carpeta, decile que sí. Tocá Subir (la flecha →).", "Cuando diga que subió: sacá el USB, poné las baterías cargadas y prendé a Roli."], tilde: "Ya lo cargué" },
  { id: "conectar", t: "Conectar por Bluetooth", quien: "adulto la primera vez", li: ["La laptop tiene que estar desconectada de Roli: habla con uno solo.", "Con el teléfono desbloqueado, tocá Conectar y aceptá el permiso."], b: [["Conectar", "conectar"]], mal: "Si no lo encuentra: apagá y prendé a Roli, acercate y probá otra vez." },
  { id: "version", t: "¿Tiene el programa nuevo?", li: ["Roli no se mueve: sólo contesta qué órdenes sabe."], b: [["Preguntarle", "version"]] },
  { id: "bocina", t: "Que la bocina suene fuerte", quien: "una sola vez", li: ["Mirá si la bocina tiene una etiqueta tapando el agujerito de arriba: sacala.", "Escuchá las ocho notas. Una suena mucho más fuerte que las otras.", "Tocá el número de esa nota y guardala."], b: [["▶ Escuchar todas", "notas"]], mal: "Si ninguna suena fuerte, el zumbador no da para más: conviene cambiarlo por uno activo de 5 V." },
  { id: "flechas", t: "Probar las flechas y PARAR", li: ["Roli en el piso, con lugar libre.", "Mantené apretada ▲ un ratito y soltala: tiene que frenar solo.", "Probá las cuatro flechas y el botón PARAR."], b: [["Ir a las flechas", "jugar"]], tilde: "Anda y frena" },
  { id: "ruedas", t: "¿Cuentan las ruedas?", li: ["Un metro libre adelante. Anda 2 segundos y contesta.", "Hacelo 3 veces, volviéndolo a la salida: las tres tienen que decir BIEN."], lista: "f-ruedas", mal: "Si dice MAL o DUDOSO: mirá que el disco no roce y que el cable de ese lado esté firme. Guardá la prueba y avisá en el chat." },
  { id: "recto", t: "¿Va derecho?", li: ["Pegá en el piso una cinta recta de un metro y poné a Roli encima.", "Tiene que terminar sobre la cinta, o a menos de 3 dedos."], lista: "f-recto", tilde: "Va derecho", mal: "Si se tuerce: tocá «A medias», elegí para qué lado se fue, tocá la corrección 🔧 y repetí." },
  { id: "giro", t: "¿Gira justo?", li: ["Poné a Roli mirando a lo largo de la cinta. Hace 4 giros.", "Tiene que quedar mirando igual que al principio. Es la prueba más importante para el laberinto."], lista: "f-giro", tilde: "Gira justo", mal: "Si quedó corto, «Giró de menos»; si se pasó, «Giró de más». Tocá la corrección 🔧 y repetí." },
  { id: "freno", t: "¿Frena ante la pared?", li: ["Pará un cartón de 18 cm de alto a 60 cm de Roli, bien de frente.", "Tiene que frenar antes de tocarlo."], lista: "f-freno", tilde: "Frena antes", mal: "Si lo toca: probá con el cartón más derecho. Si sigue, guardá la prueba y avisá en el chat." },
  { id: "guardar", t: "Que lo recuerde", li: ["Así no se pierde lo que corregiste cuando se apaga."], lista: "f-guardar" },
];

const cortar = (s, n) => String(s == null ? "" : s).trim().slice(0, n);
export function docOrden(o, quien, cuando = Date.now()) {
  return { nombre: cortar(o.nombre, TOPES.nombre), para: cortar(o.para, TOPES.para), lineas: limpiar(o.lineas).slice(0, TOPES.lineas), nota: cortar(o.nota, TOPES.nota),
    version: Number(o.version) || 1, activa: o.activa !== false, uid: quien.uid, por: cortar(quien.nombre, 60), creado: Number(o.creado) || cuando, actualizado: cuando };
}
export function validarOrden(o) {
  const e = [], p = partir((o && o.lineas) || []);
  if (!o || !cortar(o.nombre, 60)) e.push("falta el nombre");
  if (!p.lineas.length) e.push("no tiene órdenes");
  if (p.lineas.length > TOPES.lineas) e.push("tiene más de " + TOPES.lineas + " líneas");
  for (const x of p.errores) e.push("línea " + (x.n + 1) + " «" + x.texto + "»: " + x.por);
  return e;
}
export function docPrueba(x, quien, cuando = Date.now()) {
  return { ordenId: cortar(x.ordenId, 60), nombre: cortar(x.nombre, TOPES.nombre), version: Number(x.version) || 0, lineas: limpiar(x.lineas).slice(0, TOPES.lineas),
    registro: String(x.registro || "").slice(-TOPES.registro), resultado: RESULTADOS.includes(x.resultado) ? x.resultado : "medias", paso: Number.isInteger(x.paso) ? x.paso : -1,
    motivos: (x.motivos || []).slice(0, TOPES.motivos).map((m) => cortar(m, 40)), nota: cortar(x.nota, TOPES.notaPrueba), uid: quien.uid, por: cortar(quien.nombre, 60), creado: cuando };
}
/** La batería, por franjas (2 × 18650 en serie, medidas en reposo; el % es el de `porcentajePilas` del firmware). El número es el máximo de cada una. */
export const FRANJAS = [
  { id: "vacia", hasta: 5, ic: "🛑", t: "Apagá a Roli ya", d: "La batería está casi vacía. Si se gasta más, las pilas se arruinan. Apagalo con el interruptor y ponelas a cargar." },
  { id: "baja", hasta: 19, ic: "🪫", t: "Batería baja: dejá de usarlo", d: "Terminá acá, apagá a Roli y poné las dos pilas a cargar." },
  { id: "cargar", hasta: 30, ic: "🔋", t: "Es hora de cargar", d: "Terminá lo que estás haciendo y después poné las dos pilas a cargar, con un adulto." },
];
/** «medidor: a2=410 tirando=1021 placa=4985» (firmware del 29-dic-2026) → { a2, tirando, placa } o null. */
export function leerMedidor(l) { const m = /^medidor: a2=(\d+) tirando=(\d+) placa=(\d+)/.exec(l || ""); return m && { a2: +m[1], tirando: +m[2], placa: +m[3] }; }
/** ¿Falla el medidor o son las pilas? (Mauro, 29-dic-2026: puso pilas nuevas y siguió en 0 %.) `volts`: varias lecturas de «bateria» con Roli quieto; `medidor`: lo de
    arriba, si el programa lo sabe; `tester`: los volts de las dos pilas juntas, si alguien los midió. El medidor son dos resistencias de 10k: a A2 llega la mitad.
    Con la resistencia interna tirando hacia 5 V, un cable suelto sube a 1023; sin el «+», queda en 10k a GND (170 a 340); bien puesto, apenas se mueve.
    Devuelve { id, t, d, pasos }: es lo más probable, no una certeza. */
export function medidorDice({ volts = [], medidor = null, tester = 0 } = {}) {
  const v = volts.filter(Number.isFinite), n = v.length, prom = n ? v.reduce((a, b) => a + b, 0) / n : 0, salto = n ? Math.max(...v) - Math.min(...v) : 0, V = (x) => x.toFixed(2).replace(".", ",") + " V", m = medidor;
  const cable = "Con Roli apagado y las pilas afuera, mirá el cable que va al pin A2: que esté firme en las dos puntas y que salga del MEDIO de las dos resistencias.", mas = "Mirá la punta que va al + de las pilas (borne «12V» del puente H): que esté bien apretada.", masa = "Mirá la punta que va a GND: que esté bien apretada.", otra = "Volvé a armar y tocá otra vez «Revisar el medidor».";
  if (!n && !m) return { id: "mudo", t: "Roli no contestó", d: "No llegó ninguna medida.", pasos: ["Acercate, apagá y prendé a Roli, conectá y probá otra vez."] };
  if (m ? m.a2 >= 1015 : prom > 9.2) return { id: "demas", t: "Al pin A2 le llega demasiado", d: "Falta el camino a GND, o el cable de A2 está en una punta y no en el medio. Así se puede quemar el pin.", pasos: ["Apagá a Roli ya y sacá las pilas.", masa, cable, "Seguí la guía «Armar a Roli», paso 7, antes de volver a ponerlas."] };
  if (m ? m.tirando >= 1000 : salto >= 0.5) return { id: "suelto", t: "El cable del medidor está suelto", d: (m ? "El pin A2 no está agarrado a nada: " : "La medida salta de " + V(Math.min(...v)) + " a " + V(Math.max(...v)) + " con Roli quieto: ") + "el porcentaje que muestra no vale. Las pilas pueden estar bien.", pasos: [cable, otra] };
  // Caso real del 29-dic-2026: 0,69 siete veces y después 0,19. Con la resistencia a GND puesta y sin el «+» daría 0 clavado: si no es cero, A2 está al aire.
  if (!m && prom < 3 && Math.max(...v) > 0.15) return { id: "suelto", t: "El cable del medidor está suelto", d: "Con las pilas puestas, Roli lee entre " + V(Math.min(...v)) + " y " + V(Math.max(...v)) + ". No es cero ni es una pila: así se ve el pin A2 cuando no está agarrado a nada. El porcentaje no vale; las pilas pueden estar bien. (Si está sólo con el cable USB, poné las pilas y repetí.)", pasos: [cable, masa, mas, otra] };
  if (m ? m.a2 < 60 : prom < 3) return m && m.tirando < 60 ? { id: "corto", t: "El pin A2 está tocando GND", d: "Mide cero y sigue en cero.", pasos: ["Con Roli apagado y sin pilas, buscá un cable o una pata de resistencia que toque lo que no debe.", otra] }
    : { id: "sinmas", t: "Al medidor no le llega el + de las pilas", d: "Mide casi cero. (Si está sólo con el cable USB, es normal.)", pasos: [mas, "Mirá la resistencia de ese lado: que no esté cortada ni salida.", otra] };
  const real = m && m.placa > 3000 ? 2 * m.a2 / 1023 * m.placa / 1000 : prom, placa = m && m.placa > 3000 && m.placa < 4600 ? " Ojo: la placa recibe " + V(m.placa / 1000) + " y tendrían que ser 5." : "";
  if (tester >= 3 && tester - real > 0.7) return { id: "demenos", t: "El medidor mide de menos", d: "Roli lee " + V(real) + " y el tester dice " + V(tester) + ": las pilas no son el problema." + placa, pasos: [mas, cable, "Medí las dos resistencias con el tester, sin pilas: tienen que dar unos 10 kΩ cada una.", otra] };
  if (tester >= 3) return tester < 7 ? { id: "pilas", t: "El medidor anda: las pilas están bajas", d: "Roli lee " + V(real) + " y el tester, " + V(tester) + "." + placa, pasos: ["Cargá las dos pilas hasta que se apaguen las luces del cargador. Si no llegan a 4 V cada una, la pila o el cargador no andan."] } : { id: "bien", t: "El medidor anda bien", d: "Roli lee " + V(real) + " y el tester, " + V(tester) + "." + placa, pasos: [] };
  if (real >= 7) return { id: "bien", t: "El medidor parece andar bien", d: "Lee " + V(real) + ", una medida normal." + placa, pasos: [] };
  return { id: "bajo", t: "Lee poco: falta saber si son las pilas o el medidor", d: "Lee " + V(real) + ", siempre parecido. Con pilas cargadas tendría que leer entre 7,4 y 8,4 V." + placa, pasos: ["Medí con el tester las dos pilas juntas, puestas en Roli y prendido: rojo en el borne «12V» del puente H, negro en GND.", "Escribí ese número acá abajo y tocá «Revisar» otra vez: así se sabe cuál de los dos es.", "Sin tester: si Roli anda con fuerza, lo más probable es que falle el medidor."] };
}
/** En qué franja está; `antes` es la de recién: para salir de una hay que subir 5 puntos, así el cartel no va y viene. */
export function franja(pct, antes = "") {
  const de = (p) => FRANJAS.findIndex((f) => p <= f.hasta), k = de(pct), a = FRANJAS.findIndex((f) => f.id === antes);
  if (a < 0 || (k >= 0 && k <= a)) return k < 0 ? "" : FRANJAS[k].id;
  const s = de(pct - 5); return s < 0 ? "" : FRANJAS[Math.max(s, a)].id;
}
/** La prueba escrita para pegar en el chat (cuando no hay sesión o no hay señal). */
export const textoPrueba = (p) => ["PRUEBA DE ROLI · " + (p.nombre || "sin nombre") + (p.version ? " v" + p.version : "") + " · " + { bien: "FUNCIONÓ", medias: "A MEDIAS", mal: "NO FUNCIONÓ" }[p.resultado],
  p.paso >= 0 ? "Falló en la línea " + (p.paso + 1) + ": " + p.lineas[p.paso] : "", p.motivos.length ? "Qué pasó: " + p.motivos.map((m) => (MOTIVOS.find((x) => x[0] === m) || [0, m])[1]).join(", ") : "", p.nota ? "Nota: " + p.nota : "",
  "Órdenes: " + p.lineas.join(" | "), "Registro:", p.registro].filter(Boolean).join("\n");
