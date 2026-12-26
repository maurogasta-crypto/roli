/* menu.js — la barra COMÚN de la app de los padres. Sello: menu-9 (26-dic-2026: al final, «Avisar algo»: una observación con fotos para el chat que trabaja esto, desde Timón) · menu-8 (25-dic-2026: «Mando de Roli»; «Jugar» pasa a llamarse «Juegos en equipo») · menu-7 (23-dic-2026: suma «🧩 Cubo mágico», cubo.html) · menu-6 (22-dic-2026: suma «🎮 Manejar a Roli», mando.html) · menu-5 (8-dic-2026: suma «🧭 Hoja de calibración», hoja-roli.html) · menu-4 (8-dic-2026: suma «🔋 Cargar baterías», cargar-baterias.html) · menu-3 (8-dic-2026: suma «📏 Medir las ruedas», calibrar-distancia.html) · menu-2 (5-dic-2026: suma «🔧 Armar a Roli», armar.html; menu-1 el mismo día, Mauro: «demasiadas aplicaciones separadas […]
   integrar […] en una sola»). Son DOS apps: la de los chicos (Casa de Puntos, la APK) y ésta, la de los padres, que reúne la escuela y
   todo Roli. Cada página de ésta la carga (diferida) y queda con la misma barra arriba; se instala UNA sola vez (manifest-padres.json,
   con alcance en toda la carpeta), así que moverse entre secciones no sale de la app. No usa la base ni la red, y no guarda nada. */
(() => {
  const SECCIONES = [
    ["🧑‍🏫", "Escuela", "padres.html"], ["🤖", "Roli", "roli.html"], ["🎮", "Mando de Roli", "mando.html"], ["▶", "Juegos en equipo", "jugar.html"],
    ["🗺️", "Misiones", "roli_misiones.html"], ["🔧", "Armar a Roli", "armar.html"], ["📏", "Medir las ruedas", "calibrar-distancia.html"], ["🧭", "Hoja de calibración", "hoja-roli.html"], ["🔋", "Cargar baterías", "cargar-baterias.html"], ["🏫", "Roli en la escuela", "roli_escuela.html"], ["🧩", "Cubo mágico", "cubo.html"], ["👀", "Ficha del chico", "fichas.html"],
  ];
  const aca = location.pathname.split("/").pop() || "index.html";
  const css = document.createElement("style");
  css.textContent = "#menu-padres{position:sticky;top:0;z-index:40;display:flex;gap:6px;overflow-x:auto;padding:6px 10px;background:#2f6f4f;-webkit-overflow-scrolling:touch;scrollbar-width:none}"
    + "#menu-padres::-webkit-scrollbar{display:none}"
    + "#menu-padres a{flex:none;display:flex;align-items:center;gap:5px;padding:7px 12px;border-radius:999px;color:#fff;text-decoration:none;font:600 .9rem/1.1 system-ui,sans-serif;white-space:nowrap;border:2px solid transparent}"
    + "#menu-padres a[aria-current=page]{background:#fff;color:#1e4a35}"
    + "#menu-padres a:focus-visible{outline:3px solid #ffd166;outline-offset:1px}";
  const nav = document.createElement("nav");
  nav.id = "menu-padres"; nav.setAttribute("aria-label", "Secciones de la app de los padres");
  nav.innerHTML = SECCIONES.map(([e, t, h]) => '<a href="' + h + '"' + (h === aca ? ' aria-current="page"' : "") + "><span aria-hidden=\"true\">" + e + "</span>" + t + "</a>").join("")
    + '<a href="https://maurogasta-crypto.github.io/tiempos/?observar=roli&desde=' + encodeURIComponent(aca) + '" target="_blank" rel="noopener">Avisar algo</a>';
  const poner = () => { document.head.appendChild(css); document.body.insertBefore(nav, document.body.firstChild); };
  if (document.body) poner(); else addEventListener("DOMContentLoaded", poner);
})();
