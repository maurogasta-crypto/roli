/* ═══════════════════════════════════════════════════════════════════════
   acceso.js — LA PUERTA de toda la plataforma: login, «sin ficha» y arranque.
   Sello: acceso-3 (5-dic-2026: «Crear mi cuenta» en la puerta y más de un
   administrador; acceso-2 el mismo día: una sola puerta para la escuela y para Roli;
   acceso-1 el 14-nov-2026). La usan roli.html, jugar.html, padres.html y
   fichas.html: la puerta no se duplica (PROTOCOLO-DESARROLLO § 3). Toca
   Firebase SÓLO por firebase-init.js.

   Tener cuenta no es tener permiso: se entra con una ficha `usuarios/{uid}` con
   `activo: true`, que escribe sólo un administrador (firestore.rules). Crear la
   cuenta desde acá NO da permiso: sólo deja ver el código para pasárselo. El ROL de la ficha
   decide qué parte se abre:
     · admin (Mauro y quien él designe) y adulto → la escuela entera y Roli
     · colaborador            → sólo Roli (registro y juego)
     · nino (con kidId)       → sólo su ficha del día
   ═══════════════════════════════════════════════════════════════════════ */
import * as I from "./firebase-init.js";
import { esc, puedeEntrar } from "./registro.js";

export const VERSION = "acceso-3";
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
  let user = null;
  const login = (msj) => {
    alSalir(); ctx.user = null; ctx.persona = null; v.hidden = false;
    v.innerHTML = '<div class="tarj login"><h2>Entrar</h2><form id="f"><label for="m">Mail</label><input id="m" type="email" autocomplete="username" required>'
      + '<label for="c">Contraseña</label><input id="c" type="password" autocomplete="current-password" required>'
      + '<button class="p pri" type="submit">Entrar</button><button type="button" id="olvide">Olvidé la contraseña</button><button type="button" id="nueva">Crear mi cuenta</button></form>'
      + (msj ? '<div class="msj aviso mal">' + esc(msj) + "</div>" : "") + "</div>";
    $("f").onsubmit = async (ev) => { ev.preventDefault(); try { await I.signInWithEmailAndPassword(I.auth, $("m").value.trim(), $("c").value); } catch (e) { login(explicar(e)); } };
    $("nueva").onclick = async () => {   // crear la cuenta no da permiso: después un administrador activa la ficha
      const m = $("m").value.trim(), c = $("c").value; if (!m || c.length < 6) return aviso(v, "Escribí tu mail y una contraseña de al menos 6 letras, y volvé a tocar «Crear mi cuenta».");
      try { await I.createUserWithEmailAndPassword(I.auth, m, c); } catch (e) { login(explicar(e)); }
    };
    $("olvide").onclick = async () => {
      const m = $("m").value.trim(); if (!m) return aviso(v, "Escribí tu mail arriba y volvé a tocar.");
      try { await I.sendPasswordResetEmail(I.auth, m); aviso(v, "Te mandamos un mail para cambiar la contraseña.", "ok"); } catch (e) { aviso(v, explicar(e)); }
    };
  };
  const sinFicha = () => {
    alSalir(); v.hidden = false;
    v.innerHTML = '<div class="tarj login"><h2>Tu cuenta todavía no tiene permiso</h2><p>Entraste como <b>' + esc(user.email) + '</b>. Tener cuenta no alcanza: un administrador (papá o mamá) tiene que activar tu ficha en «Chicos y accesos». Pasale este código:</p>'
      + '<p><code>' + esc(user.uid) + '</code></p><p class="gris mut">(Si sos Mauro, podés crear tu ficha de administrador acá abajo.)</p>'
      + '<button id="mia">Crear mi ficha de administrador</button><button id="salir">Salir</button></div>';
    $("salir").onclick = () => I.signOut(I.auth);
    $("mia").onclick = async () => { try { await I.setDoc(I.doc(I.db, "usuarios", user.uid), { activo: true, rol: "admin", nombre: "Mauro" }); await cargar(); } catch (e) { aviso(v, explicar(e)); } };
  };
  const cargar = async () => {
    let ficha = null;
    try { const s = await I.getDoc(I.doc(I.db, "usuarios", user.uid)); ficha = s.exists() ? s.data() : null; } catch (e) { ficha = null; }
    if (puedeEntrar(ficha)) { ctx.user = user; ctx.persona = ficha; listo({ user, ficha }); } else sinFicha();
  };
  try { await I.cargarFirebase(); } catch (e) { v.innerHTML = '<div class="msj aviso mal">' + esc(explicar(e)) + "</div>"; return; }
  I.onAuthStateChanged(I.auth, (u) => { user = u; if (!u) login(); else cargar(); });
}
