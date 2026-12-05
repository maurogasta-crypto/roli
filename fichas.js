/* fichas.js — la ficha del día, vista del chico. Sello: fichas-2 (5-dic-2026: las fotos se suman de a una, hasta 6,
   y se reducen en el aparato al presupuesto de educacion.js antes de subir; fichas-1 el mismo día).
   El chico sólo ve su ficha del día (sin objetivo ni clave). Un adulto la ve en modo vista previa. */
import * as F from "./firebase-init.js";
import { ctx, esc, explicar, salir, rolDe } from "./acceso.js";
import * as E from "./educacion.js";

const $ = (s) => document.querySelector(s);
const S = { kidId: null, nino: null, asignadas: [], trabajos: [], fotos: [], inicio: Date.now(), msg: "", cfg: null };
const quien = () => ({ uid: ctx.user.uid, nombre: S.nino ? S.nino.alias : (ctx.persona && ctx.persona.nombre) || "" });

async function datos() {
  const q = (c) => F.getDocs(F.query(F.collection(F.db, c), F.where("kidId", "==", S.kidId)));
  const [a, t, n] = await Promise.all([q("asignadas"), q("trabajos"), F.getDoc(F.doc(F.db, "ninos", S.kidId))]);
  S.asignadas = a.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => x.fecha.localeCompare(y.fecha));
  S.trabajos = t.docs.map((d) => ({ id: d.id, ...d.data() }));
  S.nino = n.exists() ? { kidId: S.kidId, ...n.data() } : { kidId: S.kidId, alias: "", edad: 0 };
  try { const c = await F.getDoc(F.doc(F.db, "config", "general")); S.cfg = c.exists() ? c.data() : null; } catch (e) { S.cfg = null; }
}
const hecho = (a) => S.trabajos.some((t) => t.asignadaId === a.id);

/** Reduce una foto a JPEG ANTES de subirla: prueba lados y calidades de mayor a menor hasta entrar en `p.max` caracteres
 *  (p = E.FOTO o E.MINI). Nunca sube el original. */
export function reducir(file, p) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      URL.revokeObjectURL(url);
      for (const lado of p.lados) {
        const k = Math.min(1, lado / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        for (const q of p.calidades) { const d = c.toDataURL("image/jpeg", q); if (d.length <= p.max) return ok(d); }
      }
      mal(new Error("La foto no entra en el tamaño permitido: probá sacarla más de cerca."));
    };
    im.onerror = () => { URL.revokeObjectURL(url); mal(new Error("No se pudo leer la foto.")); }; im.src = url;
  });
}
const kb = (d) => Math.round((d.length * 3) / 4 / 1024) + " KB";
function pintarFotos() {
  $("#prev").innerHTML = S.fotos.map((f, i) => '<figure style="margin:0"><img alt="foto ' + (i + 1) + '" width="96" src="' + f.d + '"><figcaption class="mut">' + kb(f.d) + ' <button class="link mal" data-quitar="' + i + '">quitar</button></figcaption></figure>').join("")
    + '<p class="mut">' + S.fotos.length + " de " + E.FOTOS_POR_TRABAJO + " fotos</p>";
  $("#foto").disabled = S.fotos.length >= E.FOTOS_POR_TRABAJO;
}

function pintar() {
  const hoy = E.hoyISO(), a = S.asignadas.find((x) => x.fecha === hoy) || S.asignadas.filter((x) => x.fecha > hoy)[0], app = $("#app");
  app.hidden = false;
  const cab = S.msg ? '<p class="aviso">' + esc(S.msg) + "</p>" : "";
  if (!a) return (app.innerHTML = cab + '<div class="card"><h1>Hola' + (S.nino.alias ? ", " + esc(S.nino.alias) : "") + '</h1><p>Hoy no tenés ficha. ¡Buen día!</p></div>');
  const esHoy = a.fecha === hoy, ya = hecho(a);
  const svg = E.sanearSvg(a.img);
  app.innerHTML = cab + '<div class="card"><h1>' + esc(a.titulo) + "</h1>" + (esHoy ? "" : '<p class="aviso">Tu próxima ficha es el ' + esc(a.fecha) + ".</p>") + (svg ? '<div class="dib">' + svg + "</div>" : "")
    + "<div>" + a.items.map((x, i) => '<div class="item"><b>' + (i + 1) + ".</b> " + esc(x) + "</div>").join("") + "</div>"
    + (a.roli && a.roli.mision ? '<div class="card"><h3>🤖 Con Roli</h3><p>' + esc(a.roli.mision) + "</p>" + (a.roli.comandos.length ? "<p class='mut'>Comandos: <code>" + esc(a.roli.comandos.join(" · ")) + "</code></p>" : "") + (a.roli.nota ? "<p class='mut'>" + esc(a.roli.nota) + "</p>" : "") + "</div>" : "")
    + (ya ? '<div class="card"><h2>¡Listo! ✅</h2><p>Ya entregaste esta ficha.' + (S.cfg && S.cfg.casaPuntosUrl ? ' Ahora marcala en <a href="' + esc(S.cfg.casaPuntosUrl) + '">Casa de Puntos</a>: ' + a.puntos + " puntos." : " Marcala en Casa de Puntos: " + a.puntos + " puntos.") + "</p></div>"
      : esHoy ? '<div class="card"><label>Lo que hiciste (podés escribirlo)<textarea id="resp"></textarea></label><label>📷 Fotos de tu trabajo (de a una; hasta ' + E.FOTOS_POR_TRABAJO + ')<input type="file" id="foto" accept="image/*" capture="environment" multiple></label><div id="prev" class="row"></div><label>¿Cómo te sentiste?<select id="auto"><option value="">—</option><option value="1">★ Me costó</option><option value="2">★★ Más o menos</option><option value="3">★★★ Fácil</option></select></label><button class="pri grande" id="entregar">Terminé</button></div>' : "");
  if (!ya && esHoy) {
    // Cada foto que se saca se SUMA (con la cámara del teléfono llega de a una); se reduce acá, antes de subir.
    $("#foto").onchange = async (ev) => {
      for (const f of [...ev.target.files]) { if (S.fotos.length >= E.FOTOS_POR_TRABAJO) break; try { S.fotos.push({ d: await reducir(f, E.FOTO), m: await reducir(f, E.MINI) }); } catch (e) { $("#prev").insertAdjacentHTML("afterend", '<p class="aviso mal">' + esc(e.message) + "</p>"); } }
      ev.target.value = ""; pintarFotos();
    };
    $("#prev").onclick = (ev) => { const b = ev.target.closest("[data-quitar]"); if (b) { S.fotos.splice(Number(b.dataset.quitar), 1); pintarFotos(); } };
    pintarFotos();
    $("#entregar").onclick = () => entregar(a);
  }
}
async function entregar(a) {
  const b = $("#entregar"); b.disabled = true;
  try {
    const ref = F.doc(F.collection(F.db, "trabajos")), ids = [], ahora = Date.now();
    for (const f of S.fotos) { const r = await F.addDoc(F.collection(F.db, "fotos"), E.docFoto({ kidId: S.kidId, trabajoId: ref.id, datos: f.d }, quien(), ahora)); ids.push(r.id); }
    await F.setDoc(ref, E.docTrabajo({ asignada: a, respuesta: { texto: $("#resp").value }, fotos: ids, miniatura: S.fotos[0] && S.fotos[0].m, autoeval: $("#auto").value, minutos: Math.round((Date.now() - S.inicio) / 60000) }, quien(), ahora));
    S.fotos = []; await datos(); S.msg = "¡Muy bien! Entregado."; pintar();
  } catch (e) { S.msg = "No se pudo entregar: " + explicar(e); b.disabled = false; pintar(); }
}

export async function iniciar() {
  $("#salir").hidden = false; $("#salir").onclick = () => salir().then(() => location.reload());
  $("#quien").textContent = (ctx.persona && ctx.persona.nombre) || "";
  try {
    if (rolDe() === "nino") { S.kidId = ctx.persona.kidId; }
    else if (["admin", "adulto"].includes(rolDe())) {
      $("#aPadres").hidden = false;
      const s = await F.getDocs(F.collection(F.db, "ninos")), l = s.docs.map((d) => ({ id: d.id, ...d.data() }));
      $("#app").hidden = false; $("#app").innerHTML = '<div class="card"><p class="aviso">Vista previa para adultos. Elegí el chico:</p><div class="row">' + l.map((n) => '<button data-k="' + esc(n.id) + '">' + esc(n.alias) + " (" + n.edad + ")</button>").join("") + "</div></div>";
      await new Promise((ok) => { $("#app").onclick = (ev) => { const k = ev.target.closest("[data-k]"); if (k) { S.kidId = k.dataset.k; ok(); } }; });
    } else { $("#app").hidden = false; $("#app").innerHTML = '<div class="card">Tu cuenta no tiene un rol para esta pantalla.</div>'; return; }
    await datos(); pintar();
  } catch (e) { $("#app").hidden = false; $("#app").innerHTML = '<p class="aviso mal">' + esc(explicar(e)) + "</p>"; }
}
