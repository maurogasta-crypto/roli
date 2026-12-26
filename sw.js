/* sw.js — service worker de las cuatro apps instalables de la plataforma (Padres, Mi ficha, Roli, A jugar).
   Sello: sw-16 (26-dic-2026: menu-9, «Avisar algo»); sw-15 (25-dic-2026: la palanca del mando); sw-14 (22-dic-2026: el mando de Roli, para manejarlo también sin señal); sw-13 (22-dic-2026: paquete-chat suma «ruedas probar»); sw-12 (13-dic-2026: padres-13, fotos en Revisión y en «Registrar una experiencia»); sw-11 (9-dic-2026: padres-12, paquete-2, imágenes de la guía por id); sw-10 (9-dic-2026: paquete-chat.js en SHELL, padres-11); sw-9 (8-dic-2026: fichas-8 y guia-4, el cierre de la ficha); sw-8 (8-dic-2026: menu-5 suma «Hoja de calibración»); sw-7 (8-dic-2026: menu-4 suma «Cargar baterías»); sw-6 (8-dic-2026: menu-3 suma «Medir las ruedas»); sw-5 (5-dic-2026: menu-2 suma «Armar a Roli»); sw-4 (5-dic-2026: UNA sola app instalable —la de los padres— y menu.js; la de los chicos es la APK de Casa de Puntos); sw-3: fichas-4, la cámara adentro de la página; sw-2: suma chicos.css, la cara de Casa de Puntos de la ficha del día; sw-1 el mismo día, Mauro: «los links a las páginas instalables de cada interfaz»).

   PROTOCOLO-DESARROLLO § 5: sólo se ocupa de los ARCHIVOS de las páginas con login (la lista SHELL); las páginas
   públicas (index, roli_misiones, roli_escuela) y todo lo demás pasan sin tocar, y los datos van por Firestore, nunca
   por acá. Lo propio va con la RED PRIMERO (una versión nueva llega entera, nunca mezclada con una copia vieja); la copia
   sólo sirve para abrir sin señal. El SDK de Firebase tampoco pasa por acá: el único contacto con él es firebase-init.js,
   y sin señal la puerta lo dice («No se pudo cargar Firebase…»).
   Si cambia algo de SHELL, sube VERSION: al activarse borra toda caché que no sea la suya (§ 5.3). */
const VERSION = "escuela-shell-v40";
const SHELL = [
  "escritorio.html", "cubo.html", "mando.html", "mando.js", "mando.css", "ordenes.js", "ritmo.js", "secuencia.js", "programar.js", "cargador.js", "firmware/roli_programa.json",
  "padres.html", "fichas.html", "guia.html", "roli.html", "jugar.html",
  "padres.js", "fichas.js", "guia.js", "guia.css", "educacion.js", "paquete-chat.js", "acceso.js", "firebase-init.js", "registro.js", "instalar.js", "menu.js", "estilos.css", "chicos.css",
  "manifest-padres.json", "iconos/padres-192.png", "iconos/qr-apk.svg",
];
const PROPIOS = new Set(SHELL.map((f) => new URL(f, self.registration.scope).pathname));

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const propio = url.origin === location.origin && PROPIOS.has(url.pathname);
  if (!propio) return;                     // lo público, el panel de datos, el SDK, Firestore y Authentication: sin tocar
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const guardada = await cache.match(req, { ignoreSearch: propio });
    const red = fetch(req).then((r) => { if (r && r.ok) cache.put(req, r.clone()); return r; }).catch(() => null);
    return (await red) || guardada || Response.error();
  })());
});
