/* secuencia.js — la SECUENCIA de Roli: la misma lista de pasos en todos lados (el mando, la ficha del día, las misiones, los juegos). Sin DOM, sin red, sin guardar nada.
   Sello: secuencia-1 (25-dic-2026). Mauro: «que la dinámica sea más intuitiva y simple para los niños y les permita trabajar siempre en una secuencia de comandos fácil de
   comprender y editar». Un paso es una línea del programa de Roli («adelante 1»); acá se la lee como un dibujo con su nombre y su número, se la cambia y se la vuelve a
   escribir. Lo que un chico no necesita saber (programa, fin, ejecutar) no aparece: lo pone el mando.
   Lo usan programar.js (la pantalla), fichas.js, roli_misiones.html, roli_escuela.html, jugar.html y padres.js. */
export const VERSION = "secuencia-1";

/** Los cinco momentos de TODA actividad con Roli (los del programa de la escuela, 7.1, dichos para chicos). */
export const MOMENTOS = [["🤔", "Pensá", "¿Qué va a hacer Roli? Decilo, dibujalo o mostralo con las manos."], ["🧩", "Armá", "Poné los pasos en orden, de arriba para abajo."], ["▶", "Probá", "Mirá qué paso se enciende mientras Roli lo hace."],
  ["🔧", "Cambiá", "¿No salió como pensabas? Cambiá UNA sola cosa y probá otra vez."], ["💬", "Contá", "¿Qué cambiaste? ¿Qué pasó?"]];

const seg = (n) => String(n).replace(".", ",") + (n === 1 ? " segundo" : " segundos"), gra = (n) => ({ 90: "un cuarto de vuelta", 180: "media vuelta", 360: "una vuelta entera" }[n] || n + "°");
/** Cada clase de paso. `lee` dice si una línea es de esta clase y su valor; `linea` la escribe; `sube` da el valor siguiente (d = 1) o el anterior (d = -1). */
const de = (lista) => (v, d) => { const i = lista.findIndex((x) => x >= v); return lista[Math.max(0, Math.min(lista.length - 1, d > 0 ? (lista[i] > v ? i : i < 0 ? lista.length - 1 : i + 1) : (i < 0 ? lista.length - 1 : i - 1)))]; };
const TIEMPOS = [0.3, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10], GRADOS = [15, 30, 45, 60, 90, 120, 180, 270, 360], CM = [5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200];
const num = (re) => (l) => { const m = re.exec(l); return m ? Number((m[1] || "").replace(",", ".")) || 0 : null; };
const tiempo = (palabra, icono, nombre) => ({ icono, nombre, valor: 1, lee: (l) => { const v = num(new RegExp("^" + palabra + "(?: ([\\d.,]+))?$"))(l); return v === null ? null : v || 1; }, linea: (v) => palabra + " " + v, dice: seg, sube: de(TIEMPOS) });
const giro = (lado, icono, nombre) => ({ icono, nombre, valor: 90, lee: num(new RegExp("^girar " + lado + " (\\d+)$")), linea: (v) => "girar " + lado + " " + v, dice: gra, sube: de(GRADOS) });
const cm = (palabra, icono, nombre) => ({ icono, nombre, valor: 30, lee: num(new RegExp("^" + palabra + " (\\d+)$")), linea: (v) => palabra + " " + v, dice: (v) => v + " cm", sube: de(CM) });
const LADOS = ["izq", "frente", "der"];
export const CLASES = {
  adelante: tiempo("adelante", "⬆️", "Adelante"), atras: tiempo("atras", "⬇️", "Atrás"),
  izquierda: giro("izq", "↩️", "Girar a la izquierda"), derecha: giro("der", "↪️", "Girar a la derecha"),
  esperar: tiempo("esperar", "⏸️", "Esperar"),
  bocina: { icono: "📣", nombre: "Bocina", valor: 300, lee: (l) => { const v = num(/^bocina(?: (\d+))?$/)(l); return v === null ? null : v || 300; }, linea: (v) => "bocina " + v, dice: (v) => (v < 200 ? "cortita" : v < 600 ? "normal" : "larga"), sube: de([100, 300, 800]) },
  decir: { icono: "💬", nombre: "Decir", valor: "hola", texto: true, lee: (l) => { const m = /^di (.+)$/.exec(l); return m ? m[1] : null; }, linea: (v) => "di " + v, dice: (v) => "«" + v + "»" },
  mirar: { icono: "👀", nombre: "Mirar", valor: "izq", lee: (l) => { const m = /^mirar(?: (izq|der|frente))?$/.exec(l); return m ? m[1] || "frente" : null; }, linea: (v) => "mirar " + v, dice: (v) => ({ izq: "a la izquierda", der: "a la derecha", frente: "al frente" }[v]), sube: (v, d) => LADOS[Math.max(0, Math.min(2, LADOS.indexOf(v) + d))] },
  medir: { icono: "📏", nombre: "Medir adelante", valor: "", lee: (l) => (l === "distancia" ? "" : null), linea: () => "distancia", dice: () => "¿a cuántos cm?" },
  escanear: { icono: "📡", nombre: "Medir a los lados", valor: "", lee: (l) => (l === "escanear" ? "" : null), linea: () => "escanear", dice: () => "izquierda, frente y derecha" },
  parpadear: { icono: "💡", nombre: "Parpadear", valor: 3, lee: num(/^parpadear (\d+)$/), linea: (v) => "parpadear " + v, dice: (v) => v + (v === 1 ? " vez" : " veces"), sube: de([1, 2, 3, 4, 5, 6, 8, 10]) },
  avanzar: cm("avanzar", "⬆️", "Avanzar"), retroceder: cm("retroceder", "⬇️", "Retroceder"),
  giroIzq: tiempo("izquierda", "↩️", "Girar a la izquierda"), giroDer: tiempo("derecha", "↪️", "Girar a la derecha"),
  freno: { icono: "✋", nombre: "Frenar si hay algo", valor: 20, lee: num(/^proteccion (\d+)$/), linea: (v) => "proteccion " + v, dice: (v) => (v ? "a " + v + " cm" : "apagado"), sube: de([10, 15, 20, 25, 30, 40, 50]) },
  velocidad: { icono: "🏎️", nombre: "Velocidad", valor: 150, lee: num(/^velocidad (\d+)$/), linea: (v) => "velocidad " + v, dice: String, sube: de([90, 120, 150, 180, 210, 240]) },
  explorar: { icono: "🧭", nombre: "Explorar solo", valor: 20, lee: num(/^explorar (\d+)$/), linea: (v) => "explorar " + v, dice: seg, sube: de([10, 20, 30, 60]) },
  regla: { icono: "📜", nombre: "Si ve algo", valor: "girar izq 90", lee: (l) => { const m = /^cuando obstaculo (.+)$/.exec(l); return m ? m[1] : null; }, linea: (v) => "cuando obstaculo " + v, dice: (v) => (v === "nada" ? "decide solo" : (({ nombre, dice }) => nombre.toLowerCase() + (dice ? " " + dice : ""))(leerPaso(v))),
    sube: (v, d) => { const L = ["girar izq 90", "girar der 90", "atras 1", "nada"]; return L[Math.max(0, Math.min(3, Math.max(0, L.indexOf(v)) + d))]; } },
  parar: { icono: "🛑", nombre: "Parar", valor: "", lee: (l) => (l === "parar" ? "" : null), linea: () => "parar", dice: () => "" },
};
/** Los botones para agregar un paso, en este orden. Los demás (centímetros, velocidad…) se pueden traer de una misión y editar igual. */
export const PALETA = ["adelante", "atras", "izquierda", "derecha", "esperar", "bocina", "decir", "mirar", "medir", "parpadear"];
export const LARGO_DECIR = 18, MAX_PASOS = 24, MAX_VUELTAS = 9;

const limpia = (l) => String(l == null ? "" : l).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\x20-\x7e]/g, "").replace(/(\d),(\d)/g, "$1.$2").replace(/\s+/g, " ").trim();
/** Una línea vuelta paso: { clase, valor, linea, icono, nombre, dice }. Lo que no se conoce queda tal cual, para no perder nada. */
export function leerPaso(linea) {
  const l = limpia(linea);
  for (const [clase, c] of Object.entries(CLASES)) { const v = c.lee(l); if (v !== null) return { clase, valor: v, linea: c.linea(v), icono: c.icono, nombre: c.nombre, dice: c.dice(v) }; }
  return { clase: "", valor: l, linea: l, icono: "⌨️", nombre: l, dice: "" };
}
export const nuevoPaso = (clase) => CLASES[clase].linea(CLASES[clase].valor);
/** El mismo paso con el valor siguiente (d = 1) o el anterior (d = -1). */
export function moverValor(linea, d) { const p = leerPaso(linea), c = CLASES[p.clase]; return c && c.sube ? c.linea(c.sube(p.valor, d)) : p.linea; }
export const conTexto = (texto) => "di " + (limpia(texto).slice(0, LARGO_DECIR).trim() || "hola");

/** De una lista del programa a una secuencia para chicos: { pasos, vueltas }. «programa», «fin», «listar» y «borrar» no son pasos; «ejecutar 3» es «repetir 3 veces». */
export function leerSecuencia(lineas) {
  const pasos = []; let vueltas = 1;
  for (const x of lineas || []) { const l = limpia(x); if (!l || /^(programa|nuevo|fin|listar|borrar)$/.test(l)) continue; const m = /^ejecutar(?: (\d+))?$/.exec(l); if (m) { vueltas = Math.max(1, Math.min(MAX_VUELTAS, Number(m[1]) || 1)); continue; } pasos.push(leerPaso(l).linea); }
  return { pasos: pasos.slice(0, MAX_PASOS), vueltas };
}
export const escribirSecuencia = ({ pasos, vueltas }) => [...pasos, ...(vueltas > 1 ? ["ejecutar " + vueltas] : [])];
/** Todas las líneas que hace Roli, vuelta por vuelta: la posición n es el paso n % pasos.length. */
export const desplegar = ({ pasos, vueltas }) => Array.from({ length: vueltas }, () => pasos).flat();

/** La dirección del mando con una secuencia ya armada (no se mueve sola: hay que tocar ▶). */
export const enlace = (titulo, lineas) => "mando.html#programar&t=" + encodeURIComponent(String(titulo || "").slice(0, 60)) + "&o=" + encodeURIComponent((lineas || []).join("|"));

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/** La secuencia para mirar (no para editar), con el mismo dibujo que en el mando. Los estilos van adentro: anda igual en cualquier página. */
export function html(lineas) {
  const s = leerSecuencia(lineas); if (!s.pasos.length) return "";
  return '<ol style="list-style:none;margin:10px 0;padding:0;display:flex;flex-direction:column;gap:6px">' + s.pasos.map((l, i) => { const p = leerPaso(l); return '<li style="display:flex;gap:10px;align-items:center;border:2px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:14px;padding:7px 12px"><b style="opacity:.6;min-width:1.2em">' + (i + 1) + '</b><span aria-hidden="true" style="font-size:1.3em">' + p.icono + "</span><span>" + esc(p.nombre) + (p.dice ? " · <b>" + esc(p.dice) + "</b>" : "") + "</span></li>"; }).join("") + "</ol>" + (s.vueltas > 1 ? '<p style="margin:0 0 10px;font-weight:700">🔁 Todo ' + s.vueltas + " veces</p>" : "");
}

/** El camino que se espera, como lo haría una tortuga: puntos en segundos (1 cm = 0,055 de segundo, para mezclar), con el paso que hizo cada tramo. Es para PENSAR antes: Roli de verdad patina y se tuerce. */
export function camino(sec) {
  let x = 0, y = 0, a = 0; const tramos = [], n = sec.pasos.length;
  desplegar(sec).forEach((l, i) => {
    const p = leerPaso(l), v = Number(p.valor), d = { adelante: v, atras: -v, avanzar: v * 0.055, retroceder: -v * 0.055 }[p.clase];
    if (d) { const r = a * Math.PI / 180, x2 = x + d * Math.sin(r), y2 = y - d * Math.cos(r); tramos.push({ x, y, x2, y2, paso: i % n }); x = x2; y = y2; }
    else if (p.clase === "derecha") a += v; else if (p.clase === "izquierda") a -= v; else if (p.clase === "giroDer") a += v * 125; else if (p.clase === "giroIzq") a -= v * 125;
  });
  return { tramos, fin: { x, y, a: ((a % 360) + 360) % 360 }, vuelve: tramos.length > 1 && Math.hypot(x, y) < 0.15 };
}
export function svgCamino(sec, elegido = -1) {
  const c = camino(sec), P = [{ x: 0, y: 0 }, ...c.tramos.map((t) => ({ x: t.x2, y: t.y2 }))], xs = P.map((p) => p.x), ys = P.map((p) => p.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, k = Math.min(60, 200 / Math.max(w, 0.01), 130 / Math.max(h, 0.01)), X = (x) => (150 + (x - x0 - w / 2) * k).toFixed(1), Y = (y) => (95 + (y - y0 - h / 2) * k).toFixed(1);
  return '<svg viewBox="0 0 300 190" role="img" aria-label="El camino que haría Roli">' + c.tramos.map((t) => '<path class="' + (t.paso === elegido ? "sel" : "") + '" d="M' + X(t.x) + " " + Y(t.y) + "L" + X(t.x2) + " " + Y(t.y2) + '"/>').join("")
    + '<circle class="sale" cx="' + X(0) + '" cy="' + Y(0) + '" r="9"/><g class="bot" transform="translate(' + X(c.fin.x) + " " + Y(c.fin.y) + ") rotate(" + c.fin.a + ')"><rect x="-11" y="-13" width="22" height="26" rx="6"/><path d="M0 -24L7 -14H-7Z"/></g></svg>';
}

/** Las misiones, de lo más simple a lo más difícil: cada una trae su secuencia YA armada, para cambiarla. `piensa` va antes de probar; `cambia`, después. Sin nombres ni datos de nadie. */
export const ETAPAS = [["👣", "De a un paso"], ["🔢", "El orden importa"], ["🔁", "Repetir"], ["📏", "Medir"], ["👀", "Los ojos"], ["🧭", "Roli decide"]];
export const MISIONES = [
  { id: "a1", etapa: 0, titulo: "Hola, Roli", piensa: "Son tres pasos. ¿Cuál vas a escuchar y cuáles vas a ver?", pasos: ["di hola", "bocina 300", "parpadear 3"], cambia: "Hacé que Roli diga tu nombre." },
  { id: "a2", etapa: 0, titulo: "Un pasito", piensa: "Poné una cinta donde creés que va a frenar.", pasos: ["adelante 1"], cambia: "Tocá el paso y ponele más segundos. ¿Llega el doble de lejos con el doble de tiempo?" },
  { id: "a3", etapa: 0, titulo: "Ida y vuelta", piensa: "¿Va a terminar justo donde empezó?", pasos: ["adelante 1", "esperar 1", "atras 1"], cambia: "Que en la punta toque la bocina antes de volver." },
  { id: "b1", etapa: 1, titulo: "Primero esto, después aquello", piensa: "¿Hacia dónde va a quedar mirando?", pasos: ["adelante 1", "girar der 90", "adelante 1"], cambia: "Subí el giro al primer lugar. ¿Llega al mismo sitio?" },
  { id: "b2", etapa: 1, titulo: "La letra L", piensa: "Dibujá la L en un papel. ¿Qué parte es más larga?", pasos: ["adelante 2", "girar izq 90", "adelante 1"], cambia: "Hacé una U. Te faltan dos pasos." },
  { id: "b3", etapa: 1, titulo: "El paso equivocado", piensa: "Roli tendría que dar un cuadrado, pero hay UN paso mal. ¿Lo encontrás antes de probar?", pasos: ["adelante 1", "girar der 90", "adelante 1", "girar der 90", "adelante 1", "girar izq 90", "adelante 1", "girar der 90"], cambia: "Tocá el paso equivocado y arreglalo. Después escondé un error para otro." },
  { id: "c1", etapa: 2, titulo: "El cuadrado cortito", piensa: "Son sólo tres pasos. ¿Cuántas veces hay que repetirlos?", pasos: ["adelante 1", "girar der 90", "esperar 0.5"], vueltas: 4, cambia: "Poné 3 veces y después 5. ¿Qué dibuja?" },
  { id: "c2", etapa: 2, titulo: "El triángulo", piensa: "Tiene tres puntas. ¿Va a girar más o menos que en el cuadrado?", pasos: ["adelante 1", "girar der 120", "esperar 0.5"], vueltas: 3, cambia: "Para 6 lados, girá 60° y repetí 6 veces. Regla secreta: 360 dividido los lados." },
  { id: "c3", etapa: 2, titulo: "La escalera", piensa: "¿Cuántos escalones va a subir?", pasos: ["adelante 0.5", "girar der 90", "adelante 0.5", "girar izq 90"], vueltas: 3, cambia: "Hacé escalones más anchos que altos." },
  { id: "c4", etapa: 2, titulo: "El baile", piensa: "Bailalo vos primero, siguiendo los pasos.", pasos: ["girar izq 45", "girar der 90", "girar izq 45", "bocina 100", "atras 0.5", "adelante 0.5"], vueltas: 2, cambia: "Inventá un paso nuevo y ponelo en el medio." },
  { id: "d1", etapa: 3, titulo: "¿Cuánto anda en un segundo?", piensa: "Adivinalo en centímetros y anotalo.", pasos: ["adelante 1"], cambia: "Medí con la cinta, tres veces. ¿Cuánto andará en 3 segundos? Calculalo antes de probar." },
  { id: "d2", etapa: 3, titulo: "Justo en la meta", piensa: "Poné una cinta a 1 metro. ¿Cuántos segundos hacen falta?", pasos: ["adelante 2"], cambia: "Tenés tres intentos para quedar lo más cerca sin pasarte." },
  { id: "d3", etapa: 3, titulo: "La espiral", piensa: "Cada lado es más largo que el anterior. ¿Vuelve al principio?", pasos: ["adelante 0.5", "girar der 90", "adelante 1", "girar der 90", "adelante 1.5", "girar der 90", "adelante 2"], cambia: "Hacela al revés: de afuera para adentro." },
  { id: "e1", etapa: 4, titulo: "¿A cuánto está?", piensa: "Poné un libro adelante. Decí cuántos centímetros hay y después dejá que mida Roli.", pasos: ["distancia"], cambia: "Probá con un peluche. ¿Mide igual de bien?" },
  { id: "e2", etapa: 4, titulo: "¿Para dónde hay más lugar?", piensa: "Poné tres cosas alrededor de Roli. ¿Qué número va a ser el más grande?", pasos: ["escanear"], cambia: "Agregá un giro para que quede mirando al lado más libre." },
  { id: "e3", etapa: 4, titulo: "Frená antes de chocar", piensa: "Pared de cartón a 1 metro. Marcá con cinta dónde va a frenar.", pasos: ["proteccion 20", "adelante 4"], cambia: "Que frene más lejos: cambiá los centímetros." },
  { id: "f1", etapa: 5, titulo: "Que elija él", piensa: "Poné cajas en la pieza. ¿Para dónde se va a ir?", pasos: ["explorar 20"], cambia: "Mové una caja y probá otra vez. ¿Elige igual?" },
  { id: "f2", etapa: 5, titulo: "Una regla nueva", piensa: "Explora, y cada vez que ve algo hace lo que dice la regla. ¿Va a dar vueltas siempre para el mismo lado?", pasos: ["cuando obstaculo girar izq 90", "explorar 20", "cuando obstaculo nada"], cambia: "Tocá la regla y hacé que gire para el otro lado." },
  { id: "f3", etapa: 5, titulo: "El laberinto", piensa: "Mirá el camino y contá: ¿cuántos tramos y cuántos giros?", pasos: ["adelante 1", "girar der 90", "adelante 1"], cambia: "Agregá de a un tramo y probá cada vez, hasta salir." },
];
