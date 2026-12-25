# Escuela en casa, con Roli

**Desde el 5-dic-2026 este repositorio es la plataforma «Escuela en casa»** (nombre provisional): el programa de educación en casa de los chicos, con **Roli** —el robot— como una parte de él, que conserva su lugar. Sitio estático (sin build ni `npm`), publicado en GitHub Pages; base Firebase `roli-467a4` para toda la plataforma.

| Página | Para qué |
|---|---|
| `index.html` | La entrada: la ficha del día, los padres y Roli (estática; `#calibraciones` redirige al registro de Roli) |
| `padres.html` + `padres.js` | Panel de los padres: Inicio, Cronograma, Fichas, Importar, Revisión, Registro, Evolución, Programa, Roli (misiones), Chicos y accesos (**los permisos de toda la plataforma**), **Informe** (automático, para el orientador o una inspección), Carpeta del orientador, Historial |
| `fichas.html` + `fichas.js` + `chicos.css` | La ficha del día del chico (sin objetivo ni clave), con fotos y entrega, con la cara de Casa de Puntos; se abre desde su tarjeta «📘 La ficha de hoy» (`?chico=<nombre>&desde=puntos`). Rol **casa**: el chico se elige arriba; los adultos la ven en vista previa |
| `roli.html` · `jugar.html` | El registro privado de Roli (calibraciones, partidas, jugadores, notas) y «A jugar con Roli» |
| `roli_misiones.html` | Las misiones, de lo más simple a lo más difícil (estática): se marca lo hecho y se abren armadas en el mando. Están escritas una vez, en `secuencia.js` |
| `mando.html` | **El mando de Roli** por Bluetooth (`mando.js`): 🕹️ Manejar con flechas · 🧩 **Programar** tocando los pasos (`programar.js`, `secuencia.js`) · 🔧 Preparar · ⌨️ Órdenes escritas. En Android, la app Casa de Puntos; en el iPad, la página abierta en **Bluefy** (Safari y Chrome no tienen Bluetooth); en la laptop, la app «Escuela en casa» |
| `escritorio.html` + `laptop/escuela-en-casa.deb` | **La app de la laptop** (Lubuntu): Casa de Puntos, la ficha, Roli y la escuela en una ventana. `sudo apt install ./escuela-en-casa.deb` |
| `armar.html` | **Armar y revisar a Roli** (estática, armar-2): sobre **fotos reales del robot** (`armar/`, sin los datos de la cámara), un paso por cable con la foto de dónde sale y adónde llega, para que lo siga un chico de 10 años; lo que ya está (los puentes de alimentación, el servo desde el L298N), la laptop, aislar la falla de carga, cada cable con su prueba, el medidor de batería dibujado bien y mal (con la medición que delata el error del 5-dic), la laptop y cargar el programa. Sección «🔧 Armar a Roli» de la app de los padres |
| `calibrar-distancia.html` | **Medir las ruedas** (estática, distancia-1): los 22 agujeros de cada disco, cómo medir los mm por agujero con una cinta, `calibrar ruedas`, `avanzar 50` y la bocina; con calculadoras |
| `cargar-baterias.html` | **Cambiar y cargar las baterías** (estática, baterias-1): el cargador casero con su foto, **negativo en el cable negro y positivo en el rojo**, las luces apagadas = cargada; el programa avisa «BATERIA BAJA» al arrancar |
| `roli_escuela.html` | «Roli va a la escuela»: con login, lee las misiones de `misiones/` (se editan en padres → Roli) |
| `educacion.js` · `registro.js` | La lógica de la escuela y la de Roli, sin DOM ni red |
| `acceso.js` · `firebase-init.js` | La puerta común (login y ficha `usuarios/`) · el único contacto con el SDK |
| `manifest-padres.json` · `iconos/` · `instalar.js` · `menu.js` · `sw.js` | La ÚNICA app instalable de este sitio: la de los padres (escuela + Roli, unidas por la barra `menu.js`); la de los chicos es la APK de Casa de Puntos. Los íconos salen de `iconos/*.svg` con `node herramientas/iconos.mjs` |
| `firestore.rules` | Reglas v5 de `roli-467a4` (plantilla con `TU-UID-ACA` y `UID-DEL-AGENTE`) |
| `herramientas/cargar-contenido.mjs` | Lleva los contenidos de la copia privada (repo `bodega`) a la base; sólo crea lo que falta |

**Quién ve qué** (una ficha `usuarios/{uid}` por persona, la escribe un administrador): **admin** (Mauro y la mamá; también dan accesos y borran) y **adulto** → la escuela y Roli · **colaborador** → sólo Roli · **nino** → sólo su ficha del día y sus trabajos; no ve objetivos, claves, evaluaciones ni los nombres de `jugadores`/`partidas` · **agente** (Claude) → lee todo y, en la escuela, sólo *propone* fichas.

**Ni datos ni contenidos viven en este repositorio** (es público): el programa general, los objetivos, las fichas y sus claves, los trabajos, las fotos, las evaluaciones, los jugadores y las partidas están en Firestore; el programa se lee y se edita en padres → Programa. Acá hay sólo código y reglas con marcadores.

**Fotos**: se sacan desde la ficha del día (hasta 6 por trabajo, de a una) y se reducen en el aparato antes de subir: ~1.000 px y unos 80–90 KB cada una. Con 4 fotos por chico por día hábil se usa como mucho ~24 % del GiB gratuito de la base por año; padres → Inicio muestra cuánto va.

### Puesta en marcha de la escuela (una sola vez)
1. **Publicar las reglas v5** (`firestore.rules`): panel → Sitios → Roli → «Copiar para publicar» (pone los UID) → consola de Firebase de `roli-467a4` → Firestore → Reglas. Después, `node pruebas-reglas-vivas.mjs` y cargar los contenidos: `node herramientas/cargar-contenido.mjs --desde ../bodega/escuela --aplicar` (el programa, 22 objetivos, 10 misiones y las fichas en revisión; sólo crea lo que falta). Con `--completar` también completa las fichas del agente que nadie tocó todavía.
2. Entrar a `padres.html` con la cuenta de Mauro (la ficha admin ya existe). «Chicos y accesos»: cargar a los chicos (cómo se los llama y la edad, 7 o 10) y dar acceso a cada cuenta (admin, adulto, colaborador, nino con su chico, o **casa** para el aparato de los chicos). La persona crea su cuenta en la puerta («Crear mi cuenta») y pasa el código que ve.
3. Revisar cada ficha (objetivo, clave, fuente), **aprobarla** y programarla en el Cronograma. Fichas nuevas: Importar (pegando el JSON que arma Claude) o «+ Nueva ficha».

Pendiente de verificar: las equivalencias con UY/BR/AR y las citas legales o curriculares del programa (ninguna contrastada con las fuentes oficiales).

---

# Roli

Robot Arduino UNO que Mauro armó con sus hijos Yacko y Kala (10 y 7 años) para aprender a programar con palabras. Se maneja y se programa por Bluetooth (BLE) desde `mando.html`: el teléfono (app Casa de Puntos), el iPad (Bluefy) o la laptop.

## Qué hay acá

| Carpeta | Qué es |
|---|---|
| `firmware/roli_programa.ino` | El programa del Arduino. Seis niveles: se desbloquean cambiando `#define NIVEL` (1 a 6) |
| `firmware/roli_test_componentes/` | La prueba de componentes (5-dic-2026): una letra por componente en el Monitor Serie, para conectar de a un módulo y encontrar la falla. Mismos pines que el programa (el banco lo compara) |
| `laptop/` | La consola en Python (`consola_robot.py`, alternativa al mando), `roli.sh` para abrirla y los scripts que arreglan el Bluetooth de la laptop |
| `docs/` | El manual para Yacko y Kala y las guías de actividades de los niveles 3 y 6 (PDF, al día con el mando, 25-dic-2026) |

## Los seis niveles

1. Hablar: `hola`, `di`, `led`, `parpadear`, `ayuda`
2. Moverse: `adelante`, `atras`, `izquierda`, `derecha`, `parar`
3. Tiempo y velocidad: `adelante 2`, `velocidad 150`, `zigzag`
4. Programas: `programa … fin`, `listar`, `ejecutar`, `esperar`
5. Ojos: `distancia`, `escanear`, `mirar`, `proteccion`
6. Decidir: `cuando obstaculo …`, `explorar`, `girar`

## Cableado (MAPA_PINES 1)

- Motores en L298N: izquierdo IN1=5, IN2=6; derecho IN3=9, IN4=10 (jumpers de ENA/ENB puestos)
- Sensor delantero HC-SR04: Trig A0, Echo A1; **servo en el pin 7** (desde el 18-nov; antes el 3), con su + al **borne 5V del L298N**
- Sensor trasero HC-SR04 (fijo): Trig A3, Echo A4
- Bluetooth BLE en 11 (RX) y 12 (TX)
- **Encoders** (sensores de horquilla con disco ranurado): izquierdo DO → **2**, derecho DO → **3** (las dos interrupciones del UNO); `info` muestra cuántos agujeros contó cada rueda
- **Zumbador** (se activa con LOW): I/O → **8**; dos pitidos al despertar
- **Medidor de batería**: VIN –10 kΩ– **A2** –10 kΩ– GND (`HAY_MEDIDOR_BATERIA = true`); `bateria` e `info` lo dicen
- Baterías 2×18650 en serie a 12V/GND del L298N y a VIN/GND del Arduino
- Sin protoboard: los 5 V y los GND compartidos van en **arneses con empalmes soldados**. La guía paso a paso para hacerlo con los chicos, con el código de colores: [`docs/CABLEADO.md`](docs/CABLEADO.md); **la versión para usar en la mesa, con dibujos y tildes: [armar.html](https://maurogasta-crypto.github.io/roli/armar.html)**

## Cómo se carga

1. En el Arduino IDE abrí `firmware/roli_programa.ino`, elegí el nivel y subilo por USB, **con la batería sacada**. La laptop, una sola vez (IDE, permiso `dialout`, `brltty`, la consola): `armar.html`, etapa 3.
2. Abrir `mando.html` (Android: Casa de Puntos → «Jugar con Roli»; iPad: Bluefy), «Conectar» y «🔧 Preparar». La consola de la laptop (`bash laptop/roli.sh`) sigue andando como alternativa.

## Ajustes calibrados en el robot real

Centro del servo (`SERVO_FRENTE`, `SERVO_IZQ`, `SERVO_DER`), velocidades iniciales, empujón de arranque (`KICK_VEL`), enderezado, zigzag y `GIRO_MS_POR_GRADO` están al principio del `.ino`. Si se cambia algo en el robot, se actualiza acá.

**El cero (14-nov-2026):** velocidades 90 / 84, arranque desde cero con un empujón de 160 y cuatro golpes cortos para enderezar la rueda loca (`firmware/calibracion_cero.txt`). Desde el nivel 3 se calibra **sin volver a cargar el programa**: `calibrar ver | recto | velocidad 90 84 | kick 160 | ender 4 | zigzag 12 | giro mas | guardar | exportar | cero` y `desvio izq | der`. Al final de la sesión la consola ofrece guardar en `laptop/calibraciones/` la lista de texto para llevarla al chat. **`sesion` en la consola guía toda la calibración, guarda en el robot, copia la lista y abre el sitio** (`sitio` y `copiar` la repiten). **`rumbo`** (9-dic-2026): al ir recto el robot compara lo que cuenta cada rueda y compensa solo la diferencia (`rumbo 0` lo apaga). Todo en `firmware/CALIBRACION.md`. Banco: `bash pruebas/correr.sh`.

## Pendiente

- Medidor de batería: **rearmarlo** (5-dic-2026 estaba con A2 en una punta de la tira, no en el medio; `armar.html`, etapa 7)
- Cargador de la batería de 2 celdas
- Giroscopio (MPU-6050) para ir derecho


## Traspaso

Estado, cableado, parámetros calibrados, pendientes y el plan para dar de alta Roli en el panel: ver [`TRASPASO.md`](TRASPASO.md).

- `pruebas/`: Arduino simulado (g++) para verificar los niveles 1 a 6 y los mapas de pines. Ver `pruebas/LEEME.md`.
- `docs/fuente/`: fuentes de los PDFs, para regenerarlos. Ver `docs/fuente/LEEME.md`.

## El registro privado (`roli.html`) y el juego (`jugar.html`), desde el 14-nov-2026

Un sitio con login (mail y contraseña) para guardar lo que no puede ser público: las calibraciones (`calibrar exportar`), las partidas con los nombres del equipo y las notas del desarrollo. Base `roli-467a4`; reglas en `firestore.rules` (plantilla, UID como marcadores). Tener cuenta no es tener permiso: desde el 5-dic-2026 Mauro activa cada ficha en la escuela → «Chicos y accesos» (rol **colaborador** para quien sólo usa Roli). Hasta el 5-dic el registro era `index.html`; la consola abre `roli.html#calibraciones`, y la dirección vieja redirige. Banco: `node pruebas-sitio.mjs`.

`jugar.html` es «A jugar con Roli»: preparar (el adulto), elegir el juego y quiénes juegan, y el tablero ronda por ronda. Los nombres, las edades y las partidas se guardan en la base (`jugadores`, `partidas`), no en el aparato. Reglas v2. En «¿Quiénes juegan?», el ✏️ de cada persona sirve para corregir nombre, edad y nota, o sacarla de la lista (queda con `activo: false`, no se borra; se la vuelve a sumar desde el Registro → Jugadores). Sólo puede quien la cargó o Mauro.
