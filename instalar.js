/* instalar.js — registra el service worker y, en la página con manifest (padres.html), ofrece instalar (la app de los padres) y, cuando el navegador lo
   permite, muestra un botón «📲 Instalar». Sello: instalar-1 (5-dic-2026). Script común, diferido: si falla, la
   página anda igual. Sin animaciones (prefers-reduced-motion no tiene nada que apagar). El manifest de cada página
   va en su <head>; el service worker es uno (sw.js) para la de los padres. En iPhone: Compartir → «Agregar a inicio». */
(() => {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  let pedido = null;
  const color = (document.querySelector('meta[name="theme-color"]') || {}).content || "#2f6f4f";
  const sacar = () => { const b = document.getElementById("instalar-app"); if (b) b.remove(); };
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); pedido = e;
    if (document.getElementById("instalar-app")) return;
    const b = document.createElement("button");
    b.id = "instalar-app"; b.type = "button"; b.textContent = "📲 Instalar"; b.title = "Instalar esta app en el aparato";
    b.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:50;padding:.6em 1.1em;border-radius:999px;border:0;color:#fff;font:inherit;font-weight:600;box-shadow:0 2px 8px #0005;cursor:pointer;background:" + color;
    b.onclick = async () => { if (!pedido) return; pedido.prompt(); try { await pedido.userChoice; } catch (_) {} pedido = null; sacar(); };
    document.body.appendChild(b);
  });
  addEventListener("appinstalled", sacar);
})();
