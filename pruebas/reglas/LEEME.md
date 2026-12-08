# Las reglas contra el emulador

`emulador.mjs` prueba `firestore.rules` (v5) caso por caso contra el **emulador** de Firestore: quién lee y quién escribe
cada colección de la escuela y de Roli (93 casos al 8-dic-2026, reglas v13 —la clase de música de BandoMaps—, con la sonda de `datos`; el agente edita como un adulto a pedido en el chat, sin dar permisos, borrar ni tocar evidencias). No toca la base real.

```
cd pruebas/reglas
npm install          # una vez; necesita Java 11 o más
npm run probar
```

Es la única carpeta del repo con `npm`, y no se publica como parte del sitio que importe nada: el sitio sigue sin build
ni dependencias. Después de **publicar** las reglas, `node pruebas-reglas-vivas.mjs` (en la raíz) prueba lo mismo contra la base real.
