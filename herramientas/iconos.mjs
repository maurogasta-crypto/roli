// herramientas/iconos.mjs — arma los íconos de las cuatro apps instalables desde sus SVG (5-dic-2026).
//
// PROTOCOLO-DESARROLLO § 5.6: el SVG es la fuente de verdad (`iconos/<app>.svg`, el redondeado para «any» y
// `iconos/<app>-maskable.svg` a sangre, con el dibujo dentro del círculo seguro del 80 %, que es también el de Apple); los PNG se regeneran
// desde acá. Usa Playwright y Chromium (la máquina de las sesiones los trae): NO es una dependencia del sitio.
//   node herramientas/iconos.mjs
import fs from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

// app → [color de fondo del ícono, dibujo (emoji)]. El `theme_color` de cada manifest es el de su página (el banco los compara).
export const APPS = { padres: ["#2f6f4f", "🧑‍🏫"], fichas: ["#d9822b", "📘"], roli: ["#0f1216", "🤖"], jugar: ["#1f4e8c", "🎮"] };
const svg = (fondo, dibujo, sangre) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">`
  + (sangre ? `<rect width="512" height="512" fill="${fondo}"/>` : `<rect width="512" height="512" rx="104" fill="${fondo}"/>`)
  + `<text x="256" y="${sangre ? 300 : 306}" font-size="${sangre ? 220 : 256}" text-anchor="middle" font-family="Noto Color Emoji, Apple Color Emoji, Segoe UI Emoji, sans-serif">${dibujo}</text></svg>\n`;

const dir = new URL("../iconos/", import.meta.url);
fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch(), p = await b.newPage();
for (const [app, [fondo, dibujo]] of Object.entries(APPS)) {
  for (const sangre of [false, true]) {
    const nombre = app + (sangre ? "-maskable" : ""), texto = svg(fondo, dibujo, sangre);
    fs.writeFileSync(new URL(nombre + ".svg", dir), texto);
    for (const lado of sangre ? [512, 180] : [192, 512]) {
      await p.setViewportSize({ width: lado, height: lado });
      await p.setContent(`<html><body style="margin:0;background:transparent">${texto.replace("<svg ", `<svg width="${lado}" height="${lado}" `)}</body></html>`);
      const archivo = lado === 180 ? app + "-apple.png" : nombre + "-" + lado + ".png";
      await p.screenshot({ path: new URL(archivo, dir).pathname, omitBackground: !sangre, clip: { x: 0, y: 0, width: lado, height: lado } });
      console.log("  " + archivo);
    }
  }
}
await b.close();
