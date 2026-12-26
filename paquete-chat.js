/* paquete-chat.js — el PAQUETE PARA EL CHAT: un .zip con lo que otro chat necesita para ayudar a armar una ficha (y su guía y sus fundamentos) y devolverla en el
   formato que padres → Importar lee. Sello: paquete-4 (25-dic-2026: la secuencia del mando); paquete-3 (22-dic-2026: «ruedas probar»); paquete-1 (9-dic-2026).
   Mauro, 9-dic-2026: «un botón que me descargue un zip con toda la información necesaria para que un chat pueda recibir como prompt esa información y colaborar
   en la creación de una ficha, y tener la interfaz en la que se cargue la ficha directamente importando el resultado de este chat».
   PURO: sin DOM ni red ni base (el botón y la lectura de la base están en padres.js). Escribe un .zip sin compresión (CRC-32 propio: sin dependencias).
   Lo que lleva sale de la BASE (programa, objetivos, fichas) y NO sale del repositorio; antes de armarlo se tapan los nombres de los chicos. NO lleva trabajos,
   fotos, evaluaciones, claves de respuesta ni cuentas de nadie. El formato que pide es el que valida `leerImportacion` de educacion.js: si cambia allá, cambia acá. */
import * as E from "./educacion.js";

export const VERSION = "paquete-2";   // paquete-2 (9-dic-2026): las imágenes de la guía se nombran por id y se suben junto con el JSON

/* ── .zip sin compresión ───────────────────────────────────────────────────────────────────────── */
const TABLA = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = TABLA[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
/** archivos: [{ nombre, texto }] → Uint8Array del .zip (nombres UTF-8). */
export function zip(archivos, ahora = new Date()) {
  const enc = new TextEncoder(), partes = [], central = []; let pos = 0;
  const hora = (ahora.getHours() << 11) | (ahora.getMinutes() << 5) | (ahora.getSeconds() >> 1), dia = ((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate();
  const u16 = (v, n) => v.setUint16(n.o, n.v, true);
  for (const a of archivos) {
    const nom = enc.encode(a.nombre), dat = enc.encode(a.texto), crc = crc32(dat);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, hora, true); lh.setUint16(12, dia, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, dat.length, true); lh.setUint32(22, dat.length, true); lh.setUint16(26, nom.length, true); lh.setUint16(28, 0, true);
    partes.push(new Uint8Array(lh.buffer), nom, dat);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, hora, true); ch.setUint16(14, dia, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, dat.length, true); ch.setUint32(24, dat.length, true); ch.setUint16(28, nom.length, true); ch.setUint32(42, pos, true);
    central.push(new Uint8Array(ch.buffer), nom);
    pos += 30 + nom.length + dat.length;
  }
  const tam = central.reduce((n, x) => n + x.length, 0), fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true); fin.setUint32(12, tam, true); fin.setUint32(16, pos, true);
  const todo = [...partes, ...central, new Uint8Array(fin.buffer)], out = new Uint8Array(todo.reduce((n, x) => n + x.length, 0)); let o = 0;
  for (const x of todo) { out.set(x, o); o += x.length; }
  return out;
}

/** El id de una imagen a partir del nombre del archivo: sin extensión, minúsculas, sin tildes, con guiones (≤ 60). «Etapa 1 – Cables.JPG» → «etapa-1-cables». Es la regla que el JSON y los archivos comparten. */
export const idImagen = (nombre) => String(nombre || "").replace(/\.[A-Za-z0-9]{2,5}$/, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9_]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/* ── lo que sabe Roli (las órdenes del firmware, sin tildes; el banco las compara con el .ino) ───── */
export const COMANDOS_ROLI = Object.freeze([
  ["hola", "saluda"], ["info", "estado y agujeros contados"], ["bateria", "tensión y %"], ["bocina | bocina 300", "suena (ms)"], ["probar", "prueba cada rueda"],
  ["adelante 2 | atras 2", "mueve N SEGUNDOS"], ["izquierda | derecha | parar", "gira o frena"], ["avanzar 50 | retroceder 50", "mueve N CENTÍMETROS (necesita las ruedas medidas)"],
  ["girar der 90 | girar izq 90", "gira N grados (nivel 6)"], ["velocidad 150", "velocidad"], ["ruedas | ruedas cero | ruedas oir | ruedas probar", "agujeros contados por rueda; probar = si los sensores cuentan bien andando"],
  ["distancia", "distancia al obstáculo (nivel 5)"], ["escanear | mirar izq|der|frente", "sensor con el servo (nivel 5)"], ["proteccion 20", "frena si hay algo a menos de N cm"],
  ["programa … fin | listar | ejecutar 2 | esperar 1 | borrar", "programas de pasos (nivel 4)"], ["explorar | explorar 60", "explora solo (nivel 6)"], ["cuando obstaculo <orden>", "reacción"],
]);

const sin = (s, nombres) => { let t = String(s == null ? "" : s); for (const n of nombres) { const a = String(n).trim(); if (a.length >= 3) t = t.replace(new RegExp("(^|[^A-Za-zÁÉÍÓÚáéíóúñÑ])" + a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![A-Za-zÁÉÍÓÚáéíóúñÑ])", "gi"), "$1[el chico]"); } return t; };

/** El ejemplo del formato: lo que el chat tiene que devolver. Con `codigos` reales del programa si se los pasa. */
export function ejemploFormato(codigos = ["MAT7-1"]) {
  const c = codigos[0] || "MAT7-1";
  return {
    formato: "edu-ficha-1",
    fichas: [{
      id: "ejemplo-medimos-con-roli", titulo: "Medimos con Roli", area: "mat", linea: "MAT", objetivos: [c],
      q7: ["Pegá una cinta en el piso a 50 cm de Roli. ¿Cuántos pasos tuyos hay hasta la cinta?", "Escribí cuánto creés que va a avanzar Roli."],
      q10: ["Pedile a Roli avanzar 50 y medí cuánto avanzó de verdad. ¿Cuánto se desvió? Escribilo en centímetros."],
      roli: { mision: "Avanzar una distancia exacta", comandos: ["avanzar 50"], nota: "Antes hay que medir las ruedas (guía «Medir las ruedas»)." },
      clave: "q7: respuestas abiertas, se valora que estimen y comparen. q10: el error esperado es de unos pocos centímetros.",
      fuentes: [], aviso: "Elaboración propia con ayuda de Claude.", estado: "revision",
      guia: { intro: "Una actividad para estimar, medir y comparar con el robot.", materiales: ["Roli con las baterías cargadas", "Cinta métrica", "Cinta de papel"], seguridad: ["El robot se apoya en el piso, nunca en el borde de la mesa."],
        etapas: [{ titulo: "Preparar", texto: "Marcar con cinta la salida y la meta.", pasos: ["Poner la cinta de salida", "Medir 50 cm y poner la cinta de meta"], aviso: "", imagenes: [{ id: "preparar-cintas", pie: "La cinta de salida y la de meta" }] }, { titulo: "Probar", texto: "Pedir el avance y comparar.", pasos: ["Armar la secuencia en el mando y tocar ▶", "Medir la distancia real", "Anotar la diferencia"], aviso: "", imagenes: [{ id: "probar-mando", pie: "La secuencia en el mando" }, { id: "probar-medida", pie: "Medir hasta dónde llegó" }] }] },
      fundamentos: { enfoque: "Estimar y comprobar con un instrumento propio desarrolla el sentido de la medida.", programa: "Se vincula con la línea de Matemática del programa.",
        objetivos: [{ codigo: c, como: "Mide y compara longitudes en una situación real." }], orientaciones: ["Dejar que estimen antes de usar la cinta.", "Preguntar por qué creen que hubo diferencia."], observar: ["¿Estima antes de medir?", "¿Anota las unidades?"] },
    }],
  };
}

const LIM = "Límites (si te pasás, la importación avisa): título ≤ 100 letras · hasta 3 objetivos (códigos del programa, ej. MAT7-2) · q7 y q10: hasta 8 ejercicios cada uno, ≤ 400 letras · clave ≤ 2000 · fuentes hasta 6 · aviso ≤ 200 · roli.mision ≤ 100, roli.comandos hasta 30 (≤ 80 letras, SIN tildes ni signos raros), roli.nota ≤ 300.\n"
  + "Guía: intro ≤ " + E.GUIA.intro + " · hasta " + E.GUIA.materiales + " materiales · hasta " + E.GUIA.seguridad + " avisos de seguridad · hasta " + E.GUIA.etapas + " etapas (título ≤ " + E.GUIA.titulo + ", texto ≤ " + E.GUIA.texto + ", hasta " + E.GUIA.pasos + " pasos de ≤ " + E.GUIA.paso + ", aviso ≤ " + E.GUIA.aviso + "). Las imágenes se nombran por id (ver «Imágenes» abajo).\n"
  + "Fundamentos: enfoque (≤ " + E.FUND.enfoque + ", obligatorio) · programa (≤ " + E.FUND.programa + ") · hasta " + E.FUND.objetivos + " objetivos [{codigo, como ≤ " + E.FUND.como + "}] · 1 a " + E.FUND.orientaciones + " orientaciones (≤ " + E.FUND.orientacion + ") · hasta " + E.FUND.observar + " cosas para observar (≤ " + E.FUND.observa + ").";

export function promptChat({ fecha = "" } = {}) {
  return `# Ayudame a armar una ficha para la escuela en casa

Sos mi colaborador pedagógico. Armamos juntos UNA ficha de trabajo (con su guía para el adulto y sus fundamentos) para dos chicos de 7 y 10 años que estudian en casa. Hablame en castellano rioplatense, con voseo. (Paquete generado el ${fecha || "—"}.)

## Qué hay en este paquete
- \`programa.md\`: el programa de la escuela (orientación, líneas y criterios). Es lo que manda: la ficha tiene que estar ligada a él.
- \`objetivos.md\`: los objetivos con su código. Una ficha elige hasta 3 y SÓLO de esta lista.
- \`fichas-existentes.md\`: lo que ya existe (título, área, objetivos y ejercicios; sin las claves), para no repetir y mantener el estilo.
- \`comandos-roli.md\`: las órdenes reales del robot Roli, por si la ficha trae una parte con él.
- \`formato-edu-ficha-1.json\`: un ejemplo COMPLETO de lo que tenés que devolver al final.

## Cómo trabajamos
1. Preguntame lo que haga falta: qué tema, qué quiero que practiquen, qué materiales hay en casa, cuánto tiempo, si hay una parte con Roli. Una o dos preguntas por vez.
2. Proponeme un borrador de la ficha en lenguaje normal (no en JSON todavía) y ajustalo conmigo.
3. Cuando yo diga «listo», devolvé UN SOLO bloque de código \`json\` con el formato de \`formato-edu-ficha-1.json\`. Sin texto adentro del bloque. Yo lo pego en la pantalla Importar de la app de los padres, que lo revisa; entra «en revisión» y yo la apruebo.

## Reglas de la ficha
- **Dos edades**: \`q7\` (7 años) y \`q10\` (10 años) son lo mismo adaptado: ejercicios cortos, concretos, de a uno por renglón.
- **Objetivos**: códigos EXACTOS de \`objetivos.md\` (formato MAT7-2). No inventes códigos.
- **Área**: \`mat\`, \`cie\`, \`len\`, \`vid\` o \`art\`. **Línea** (opcional): LEN, MAT, NAT, etc., la que corresponda.
- **Clave** (\`clave\`): las respuestas esperadas, para el adulto. Los chicos no la ven.
- **Fuentes**: si usás una fuente, ponela en \`fuentes\` (título · enlace · fecha). Si es elaboración propia, escribí en \`aviso\`: «Elaboración propia con ayuda de Claude.». No inventes fuentes ni datos.
- **Sin nombres**: nunca escribas nombres de personas ni de los chicos. Usá «vos» o «el chico».
- **Roli** (opcional): \`roli.comandos\` sólo con órdenes de \`comandos-roli.md\`, SIN tildes. \`adelante 2\` son SEGUNDOS; \`avanzar 50\` son CENTÍMETROS.
- **Seguridad**: nada que implique fuego, filo, corriente de la red o salir de casa sin un adulto. Si la actividad tiene riesgos, van en \`guia.seguridad\`.
- **Guía** (\`guia\`): para el adulto que acompaña: intro, materiales, seguridad y etapas con pasos y, si ayuda, imágenes (ver «Imágenes»).
- **Fundamentos** (\`fundamentos\`): por qué se propone, cómo se liga al programa y a cada objetivo, orientaciones para el adulto y qué observar.
- **Estado**: ponelo en \`"revision"\`. Nunca \`aprobada\`: eso lo decido yo.
- **id** (opcional): una palabra-con-guiones sin tildes, ej. \`medimos-con-roli\`.

## Imágenes de la guía
Una etapa puede llevar imágenes: \`"imagenes": [{ "id": "etapa-1-cables", "pie": "Los cables ya conectados" }]\`. El **orden de la lista es el orden en que se muestran**.
- Vos NO generás las imágenes: son fotos o dibujos que yo tengo. Mientras conversamos, decime qué imágenes harían falta y dónde, y **ponele a cada una un id** (minúsculas, sin tildes, con guiones, máx. 60, ej. \`etapa-2-medir\`).
- Al final, además del JSON, dame **la lista de imágenes**: id → qué muestra. Yo guardo cada foto **con ese nombre de archivo** (\`etapa-2-medir.jpg\`) y las subo en la pantalla Importar junto con el JSON; la app las reduce, las une por el id y las deja en la etapa, en tu orden.
- Todo id que pongas en el JSON tiene que tener su archivo; si no, la importación avisa qué falta. Una misma imagen puede usarse en más de una etapa.
- Hasta ${E.GUIA.imagenesPorEtapa} imágenes por etapa. El \`pie\` (≤ ${E.GUIA.pie} letras) dice qué hay que mirar.

## Límites
${LIM}

## Si algo no está en el paquete
Decímelo en vez de inventarlo. Si no hay objetivo que encaje, proponeme cuál agregar al programa pero NO lo pongas en la ficha.
`;
}

/** Arma los archivos del paquete. datos: { programa:{orientacion,documento,version}, objetivos:[{codigo,texto}], fichas:[…], nombres:[alias], fecha } */
export function armarPaquete({ programa = {}, objetivos = [], fichas = [], nombres = [], fecha = "" } = {}) {
  const t = (x) => sin(x, nombres);
  const porLinea = {};
  for (const o of [...objetivos].filter((o) => o.activo !== false).sort((a, b) => String(a.codigo).localeCompare(String(b.codigo), "es", { numeric: true }))) (porLinea[E.lineaDe(o.codigo)] = porLinea[E.lineaDe(o.codigo)] || []).push(o);
  const obj = "# Objetivos del programa\n\nUna ficha elige hasta 3, con el código EXACTO.\n\n" + Object.entries(porLinea).map(([l, os]) => "## " + l + " — " + (E.LINEAS[l] || l) + "\n" + os.map((o) => "- **" + o.codigo + "**: " + t(o.texto)).join("\n")).join("\n\n") + "\n";
  const prog = "# Programa de la escuela en casa\n\n" + (programa.orientacion ? "## Orientación\n" + t(programa.orientacion) + "\n\n" : "") + (programa.documento ? t(programa.documento) : "(Todavía no hay documento de programa cargado.)") + "\n";
  const vivas = fichas.filter((f) => f.estado !== "archivada");
  const fic = "# Fichas que ya existen\n\nSin las claves de respuesta. Para no repetir y seguir el estilo.\n\n" + (vivas.length ? vivas.map((f) => "## " + t(f.titulo) + " (" + (E.AREAS[f.area] || f.area) + (f.objetivos && f.objetivos.length ? " · " + f.objetivos.join(", ") : "") + ")\n**7 años**\n" + (f.q7 || []).map((x) => "- " + t(x)).join("\n") + "\n**10 años**\n" + (f.q10 || []).map((x) => "- " + t(x)).join("\n") + (f.roli && f.roli.mision ? "\n**Roli:** " + t(f.roli.mision) + (f.roli.comandos && f.roli.comandos.length ? " — " + f.roli.comandos.join(", ") : "") : "")).join("\n\n") : "(Todavía no hay fichas.)") + "\n";
  const com = "# Órdenes de Roli\n\nLos chicos arman la secuencia tocando dibujos en el mando (teléfono o iPad), pensando antes qué va a pasar, probando y cambiando UNA sola cosa. En la ficha, `comandos` es esa secuencia ya armada: un paso por renglón, corta (3 a 6 pasos), sin tildes, sin `programa` ni `fin` (los pone el mando). Para repetir todo, `ejecutar N` como último renglón (hasta 9). Los giros, en grados: `girar der 90`. `di` admite hasta 18 letras. Un cuadrado: `adelante 1`, `girar der 90`, `ejecutar 4`.\n\n" + COMANDOS_ROLI.map(([c, q]) => "- `" + c + "` — " + q).join("\n") + "\n";
  const codigos = objetivos.filter((o) => o.activo !== false).map((o) => o.codigo);
  return [
    { nombre: "LEEME.txt", texto: "PAQUETE PARA EL CHAT — " + (fecha || "") + "\n\n1) Abrí un chat nuevo con la IA que quieras.\n2) Subí estos archivos (o pegale el contenido de PROMPT.md y subí el resto).\n3) Conversá la ficha. Cuando digas «listo», te devuelve un bloque json y la lista de imágenes (id → qué muestra).\n   Guardá cada foto con el nombre de su id (ej. etapa-1-cables.jpg).\n4) Copialo, abrí la app de los padres → Importar, pegalo, elegí las fotos, tocá «Revisar» y «Guardar». Entra en revisión: la aprobás vos.\n\nQué lleva: el programa, los objetivos, las fichas existentes (sin claves) y las órdenes de Roli.\nQué NO lleva: nombres de los chicos (se tapan), trabajos, fotos, evaluaciones ni claves de respuesta.\nOjo: es el contenido de tu programa. Pasaselo sólo al chat que elijas y no lo publiques.\n" },
    { nombre: "PROMPT.md", texto: promptChat({ fecha }) },
    { nombre: "programa.md", texto: prog }, { nombre: "objetivos.md", texto: obj }, { nombre: "fichas-existentes.md", texto: fic }, { nombre: "comandos-roli.md", texto: com },
    { nombre: "formato-edu-ficha-1.json", texto: JSON.stringify(ejemploFormato(codigos), null, 2) + "\n" },
  ];
}
