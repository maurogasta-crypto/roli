/* ═══════════════════════════════════════════════════════════════════════
   acceso.js — LA PUERTA de toda la plataforma: login, «sin ficha» y arranque.
   Sello: acceso-4 (24-dic-2026: «Crear mi cuenta» pide el nombre y deja el PEDIDO en `solicitudes/`,
   que un administrador aprueba con un toque; ya no se copia un código. La lógica es alta.js de `datos`);
   acceso-3 (5-dic-2026: «Crear mi cuenta» en la puerta y más de un
   administrador; acceso-2 el mismo día: una sola puerta para la escuela y para Roli;
   acceso-1 el 14-nov-2026). La usan roli.html, jugar.html, padres.html y
   fichas.html: la puerta no se duplica (PROTOCOLO-DESARROLLO § 3). Toca
   Firebase SÓLO por firebase-init.js.

   Tener cuenta no es tener permiso: se entra con una ficha `usuarios/{uid}` con
   `activo: true`, que escribe sólo un administrador (firestore.rules). Crear la
   cuenta desde acá NO da permiso: sólo deja el pedido. El ROL de la ficha
   decide qué parte se abre:
     · admin (Mauro y quien él designe) y adulto → la escuela entera y Roli
     · colaborador            → sólo Roli (registro y juego)
     · nino (con kidId)       → sólo su ficha del día
   ═══════════════════════════════════════════════════════════════════════ */
import * as I from "./firebase-init.js";
import { esc, puedeEntrar } from "./registro.js";

export const VERSION = "acceso-4";
export { esc };
const DATOS = "https://maurogasta-crypto.github.io/datos/";
let _errores = null;
import(DATOS + "errores.js").then((m) => { _errores = m; }).catch(() => {});
import(DATOS + "ojos.js").catch(() => {});       // el ojo 👁 de las contraseñas; sin él la contraseña anda igual
const PROPIAS = {
  "permission-denied": "La base dijo que no: esta cuenta no tiene permiso para eso. Si es la primera vez, un administrador (papá o mamá) tiene que activar tu ficha.",
  "sdk-no-baja": "No se pudo cargar Firebase (los servidores de Google): suele ser falta de señal o una red que bloquea ese dominio.",
};
export const explicar = (e) => (_errores ? _errores.explicar(e, PROPIAS) : (PROPIAS[e && e.code] || (e && e.message) || String(e)));

/** Muestra un aviso arriba de `v` que se va solo. */
export function aviso(v, t, tipo = "mal") { const d = document.createElement("div"); d.className = "msj " + tipo; d.textContent = t; v.prepend(d); setTimeout(() => d.remove(), 7000); }
/** Escribe un aviso fijo en un elemento que ya existe (lo usan las pantallas de la escuela). */
export const avisoEn = (el, msg, tipo = "ok") => { if (!el) return; el.textContent = msg; el.className = "aviso " + tipo; el.hidden = !msg; };

/** Quién entró: { user, persona } (persona = la ficha de `usuarios/`). Lo leen padres.js y fichas.js. */
export const ctx = { user: null, persona: null };
export const rolDe = () => (ctx.persona && ctx.persona.rol) || "";
export const esAdulto = () => ["admin", "adulto"].includes(rolDe());
export const salir = () => I.signOut(I.auth);

/** Pone la puerta en `v` y llama a `listo({ user, ficha })` cuando hay una ficha activa.
 *  `alSalir()` se llama cuando se cierra la sesión (para soltar escuchas). */
export async function abrir(v, listo, alSalir = () => {}) {
  const $ = (id) => v.querySelector("#" + id);
  let user = null, alta = false, pedido = "", dejarFicha = null;
  const soltar = () => { if (dejarFicha) { dejarFicha(); dejarFicha = null; } };
  const login = (msj, tipo = "mal") => {
    const antes = { m: ($("m") || {}).value || "", n: ($("n") || {}).value || "" };
    alSalir(); ctx.user = null; ctx.persona = null; v.hidden = false;
    v.innerHTML = '<div class="tarj login"><h2>' + (alta ? "Crear mi cuenta" : "Entrar") + '</h2><form id="f">'
      + (alta ? '<label for="n">Tu nombre</label><input id="n" autocomplete="name" maxlength="60" required>' : "")
      + '<label for="m">Mail</label><input id="m" type="email" autocomplete="username" required>'
      + '<label for="c">Contraseña' + (alta ? " (6 letras o más)" : "") + '</label><input id="c" type="password" autocomplete="' + (alta ? "new-password" : "current-password") + '" required>'
      + '<button class="p pri" type="submit">' + (alta ? "Crear mi cuenta" : "Entrar") + '</button><button type="button" id="olvide">Olvidé la contraseña</button><button type="button" id="nueva">' + (alta ? "Ya tengo cuenta" : "Crear mi cuenta") + '</button></form>'
      + (alta ? '<p class="gris mut">Después un administrador (papá o mamá) te da permiso.</p>' : "")
      + (msj ? '<div class="msj aviso ' + tipo + '">' + esc(msj) + "</div>" : "") + "</div>";
    $("m").value = antes.m; if ($("n")) $("n").value = antes.n;
    $("f").onsubmit = async (ev) => {
      ev.preventDefault(); const mail = $("m").value.trim(), clave = $("c").value, b = ev.submitter || $("f").querySelector(".pri");
      if (!alta) { try { await I.signInWithEmailAndPassword(I.auth, mail, clave); } catch (e) { login(explicar(e)); } return; }
      b.disabled = true;
      try {   // crear la cuenta no da permiso: queda el pedido y un administrador activa la ficha
        const A = await import(DATOS + "alta.js"), d = { mail, clave, nombre: $("n").value }, f = A.falta(d);
        if (f) { b.disabled = false; return aviso(v, f); }
        const r = await A.registrar(I, d);
        if (r.estado === "otra-clave") return login(A.TEXTOS["otra-clave"]);
        alta = false; pedido = r.estado; await cargar();
      } catch (e) { login(explicar(e)); }
    };
    $("nueva").onclick = () => { alta = !alta; login(); };
    $("olvide").onclick = async () => {
      const m = $("m").value.trim(); if (!m) return aviso(v, "Escribí tu mail arriba y volvé a tocar.");
      try { await I.sendPasswordResetEmail(I.auth, m); aviso(v, "Si ese mail tiene cuenta, te llega un correo para elegir la contraseña. Mirá también en no deseado.", "ok"); } catch (e) { aviso(v, explicar(e)); }
    };
  };
  const sinFicha = async (apagada) => {
    alSalir(); v.hidden = false;
    if (!apagada && !pedido) { try { if ((await I.getDoc(I.doc(I.db, "solicitudes", user.uid))).exists()) pedido = "pedido"; } catch (e) { /* sin las reglas v15 no hay pedidos */ } }
    if (!user) return;
    v.innerHTML = '<div class="tarj login"><h2>' + (apagada ? "Tu cuenta está desactivada" : pedido === "pedido" ? "Tu cuenta ya está" : "Tu cuenta todavía no tiene permiso") + '</h2><p>Entraste como <b>' + esc(user.email) + "</b>. "
      + (apagada ? "Hablá con un administrador (papá o mamá).</p>"
        : pedido === "pedido" ? "Falta que un administrador (papá o mamá) te dé permiso. Cuando lo haga, esta pantalla se abre sola.</p>"
        : pedido === "sin-pedido" ? "El pedido no se pudo guardar: pasale este código a un administrador (padres → Chicos y accesos).</p><p><code>" + esc(user.uid) + "</code></p>"
        : 'Falta pedirle permiso a un administrador (papá o mamá).</p><button class="pri" id="pedir">Pedir permiso</button>')
      + '<p class="gris mut">(Si sos Mauro, podés crear tu ficha de administrador acá abajo.)</p><button id="mia">Crear mi ficha de administrador</button><button id="salir">Salir</button></div>';
    $("salir").onclick = () => I.signOut(I.auth);
    if ($("pedir")) $("pedir").onclick = async () => { try { const A = await import(DATOS + "alta.js"); pedido = await A.pedir(I, user, ""); sinFicha(); } catch (e) { aviso(v, explicar(e)); } };
    $("mia").onclick = async () => { try { await I.setDoc(I.doc(I.db, "usuarios", user.uid), { activo: true, rol: "admin", nombre: "Mauro" }); await cargar(); } catch (e) { aviso(v, explicar(e)); } };
    // apenas le dan permiso, entra sola (una escucha de SU ficha, que se suelta al entrar o al salir)
    if (!dejarFicha) dejarFicha = I.onSnapshot(I.doc(I.db, "usuarios", user.uid), (s) => { if (s.exists() && puedeEntrar(s.data())) cargar(); }, () => {});
  };
  const cargar = async () => {
    let ficha = null;
    try { const s = await I.getDoc(I.doc(I.db, "usuarios", user.uid)); ficha = s.exists() ? s.data() : null; } catch (e) { ficha = null; }
    if (!user) return;
    if (puedeEntrar(ficha)) { soltar(); ctx.user = user; ctx.persona = ficha; listo({ user, ficha }); } else sinFicha(!!ficha);
  };
  try { await I.cargarFirebase(); } catch (e) { v.innerHTML = '<div class="msj aviso mal">' + esc(explicar(e)) + "</div>"; return; }
  I.onAuthStateChanged(I.auth, (u) => { user = u; soltar(); if (!u) { pedido = ""; login(); } else cargar(); });
}
