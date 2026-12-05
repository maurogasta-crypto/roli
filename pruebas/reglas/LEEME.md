# Las reglas contra el emulador

`emulador.mjs` prueba `firestore.rules` (v4) caso por caso contra el **emulador** de Firestore: quién lee y quién escribe
cada colección de la escuela y de Roli (49 casos, 5-dic-2026, reglas v4). No toca la base real.

```
cd pruebas/reglas
npm install          # una vez; necesita Java 11 o más
npm run probar
```

Es la única carpeta del repo con `npm`, y no se publica como parte del sitio que importe nada: el sitio sigue sin build
ni dependencias. Después de **publicar** las reglas, `node pruebas-reglas-vivas.mjs` (en la raíz) prueba lo mismo contra la base real.
