# Escuela en casa (con Roli) — traspaso (5-dic-2026)

**Lo nuevo, arriba; lo de Roli de siempre, desde «Roli — traspaso (9-nov-2026)».** Idioma con Mauro: castellano rioplatense.

## 0 sexies · La ficha del día con la cara de Casa de Puntos y su enlace desde allá (5-dic-2026)

Mauro: «La interfaz para la presentación de las fichas de trabajo de cada día de los niños tienen que corresponder con la interfaz
de casaPuntos que ellos ya utilizan desde la propia apk; tienen que tener un link a la actividad propuesta para ese día».
- `fichas.html` + `chicos.css` + `fichas-4` (en la APK, la cámara adentro de la página: los chicos la usan con la pantalla bloqueada): misma paleta, letras (Fredoka, Nunito), modo oscuro, selector de chicos con avatar,
  la ficha como tablero, cada consigna una tarjeta que se tilda (sólo en pantalla), caritas para «¿cómo te fue?» y el botón
  amarillo «✅ Terminé · N puntos». Banco: las variables de color son las de Casa de Puntos.
- Casa de Puntos (casapuntos-14): tarjeta «📘 La ficha de hoy» del chico elegido →
  `roli/fichas.html?chico=<nombre>&desde=puntos`. La APK (MainActivity) la deja abrir ADENTRO (antes bloqueaba todo lo que no
  fuera /casapuntos) y ahora tiene cámara y galería para las fotos (`onShowFileChooser` + `Fotos.java`). **Hay que bajar la APK
  nueva** del release `ultimo`.
- **Rol `casa` (reglas v5)**: una cuenta por aparato, como Casa de Puntos: ve y entrega la ficha de cualquiera de los chicos; no ve
  claves, objetivos, evaluaciones ni Roli. Emulador 66/66. Para usarla: en la APK, tocar la tarjeta, «Crear mi cuenta» (una
  cuenta para la casa), y un admin le da el rol **casa** en padres → Accesos (pendiente `roli:E2`).

## 0 quinquies · Florencia admin, fichas completas, la del lunes y apps instalables (5-dic-2026)

Mauro: «Agrega a [la mamá] como madre de [los chicos], con todos los privilegios de administrador. Haz un ejemplo de las primeras
fichas de trabajo para el lunes… Revisa que las fichas de los niños están completas y agrega en el panel los links a las páginas
instalables de cada interfaz».
- **Más de un administrador (reglas v5, todavía sin publicar)**: `admin()` = Mauro o ficha activa con rol admin; da accesos y
  borra, pero la ficha de Mauro la toca sólo él. Padres → Accesos ofrece el rol admin; la puerta tiene «Crear mi cuenta». El agente
  NO escribe `usuarios/`: la ficha de la mamá la crea Mauro cuando ella le pase su código (pendiente `roli:E6` en el panel).
- **Las 8 fichas iniciales estaban incompletas** (sin objetivos ni clave; dos sin línea): no se podían aprobar. Completas en la
  bodega; entran a la base con `cargar-contenido.mjs --aplicar --completar` cuando esté la v5 (el agente completa SUS fichas en
  revisión que nadie tocó). Los comandos `di …` y `derecha 0,5` están bien: el firmware tiene `di` y cambia la coma por punto.
- **La ficha del lunes** (`lunes-semillas`, en `bodega/escuela/fichas-lunes.json`) ya está en la base, en revisión: una sola por día
  (`asignadas` es fecha_chico), con la rutina del lunes (asamblea, Matemática con Roli, Ciencias Naturales).
- **Dos apps** (5-dic, Mauro: «demasiadas aplicaciones separadas»): los chicos usan la APK de Casa de Puntos (con la ficha del día adentro) y los padres UNA app instalable (`manifest-padres.json`, alcance en toda la carpeta) con la barra `menu.js` entre Escuela, Roli, Jugar, Misiones, Roli en la escuela y la vista del chico. Antes eran cuatro manifests (Padres, Mi ficha, Roli, A jugar); se sacaron.
  errores. En el panel, `proyectos/roli` muestra sólo las dos apps: la de los padres (`sitio.guias`) y la APK de los chicos (`sitio.descarga`).
- Los chicos (`ninos/`) están completos (cómo se los llama, edad, activos); los intereses están vacíos (opcional). **Todavía no
  tienen cuenta**: sin una ficha `nino` no entran a la ficha del día (pendiente `roli:E2`).

## 0 quater · «Roli va a la escuela» pasa a la base: reglas v5 (5-dic-2026)

Mauro: «pasá roli_escuela.html también a la base». Las 10 misiones salieron del HTML público a `misiones.json` de la bodega
(`escuela/`) y se siembran en `misiones/` con `cargar-contenido.mjs` (sólo lo que falta). `roli_escuela.html` (roli-escuela-2) entra por
la puerta común y lee `misiones/`; padres → Roli las edita enteras (padres-4). `docMision` (educacion-4) suma `referencia` y `orden` y
rechaza comandos con tildes. **Reglas v5**: `misiones` suma esos dos campos y el agente las crea sólo si faltan. Emulador 54/54,
banco 163/163. **Falta: que Mauro publique la v5**; después, `node pruebas-reglas-vivas.mjs` y
`node herramientas/cargar-contenido.mjs --desde ../bodega/escuela --aplicar` (tendría que crear sólo las 10 misiones).
Lo que estuvo en el HTML hasta hoy sigue en el historial de git.

## 0 ter · Reglas v4 publicadas y contenidos cargados (5-dic-2026)

Mauro publicó la v4. `pruebas-reglas-vivas.mjs`: 17/17 contra la base real. `cargar-contenido.mjs --aplicar`: 31 documentos creados
(`programa/general`, 22 objetivos, 8 fichas **en revisión**); una segunda corrida no toca nada (31 «ya estaban»). Falta: que los
padres revisen y aprueben las fichas, crear las cuentas, y el recorrido entero con cuentas reales.

## 0 bis · Contenidos en la base, fotos y nombre (5-dic-2026, segunda tanda)

Mauro: las fotos van a Firestore, «mínimo unas cuatro fotos» por chico por día, reducidas antes de cargar; «todos los contenidos
como el programa general … tiene que estar publicado en la base y no en el html público»; en el panel, Roli pasa a llamarse Escuela.
- **Contenidos**: salieron del repo público `semilla-fichas.json`, `docs/PROGRAMA.md` y el texto de los 22 objetivos de `educacion.js`.
  La copia de partida está en el repo privado `bodega` → `escuela/`. El programa se guarda entero en `programa/general.documento` y se
  lee y se edita en padres → Programa (cada versión queda en `programaVersiones`). **Siguen en el historial de git** del repo público:
  borrar un archivo no borra lo que ya se publicó.
- **Fotos**: se reducen en el aparato (1.000 px, ~80–90 KB, probado en Chromium con fotos de 10 MB), hasta 6 por trabajo, de a una.
- **Reglas v4** (supera a la v3, que nunca se publicó): `programa.documento`, `programaVersiones`, el agente siembra sin pisar,
  foto ≤ 120.000 caracteres. Emulador 49/49, banco 157/157.
- **Después de publicar v4**: `node pruebas-reglas-vivas.mjs` y `node herramientas/cargar-contenido.mjs --desde ../bodega/escuela --aplicar`.
- ~~Para decidir: `roli_escuela.html`~~ → hecho: pasó a la base (ver § 0 quater).

## 0 · La plataforma (5-dic-2026)

Mauro mandó el proyecto «escuela» (un zip con el sitio de los padres, la ficha del día de los chicos y el programa) y pidió
incluir a Roli como una parte de él, **dejándole su lugar**, y adecuar el sitio a la nueva plataforma. Se decidió:

- **Repositorio**: este (`roli`). La escuela no tiene repo propio: entró acá. Nombre provisional «Escuela en casa»; si Mauro elige otro,
  cambian los títulos (y, si quiere, el nombre del repo: Pages cambiaría de dirección y la consola también).
- **Base**: `roli-467a4`, la de Roli, en lugar de un proyecto Firebase nuevo (el zip traía `PEGAR-` en la configuración). Una base, una
  puerta (`acceso.js`, acceso-2), una ficha por persona (`usuarios/`, que ya existía; la escuela traía `personas/` y se fusionó).
- **Roli conserva su lugar**: el registro pasó de `index.html` a `roli.html` (la dirección vieja `#calibraciones` redirige y la consola
  abre `roli.html`), `jugar.html`, las misiones, el firmware y la consola siguen igual. Lo de Roli en la base (calibraciones, jugadores,
  partidas, notas) se lee y se escribe igual que en v2; la única diferencia es que un chico (rol nino) no lo ve.
- **Reglas v3** (`firestore.rules`): la v2 de Roli + las colecciones de la escuela + `usuarios/` con roles `admin`, `adulto`,
  `colaborador` y `nino`. **Probadas contra el emulador** (`pruebas/reglas/`, 39/39). **Sin publicar**: `pruebas-reglas-vivas.mjs` da
  13/15 hasta que Mauro las publique (las dos lecturas de la escuela dan 403).
- Banco del sitio: 143/143 (`node pruebas-sitio.mjs`); firmware: `bash pruebas/correr.sh`, todo bien. Las cinco páginas abren sin
  errores en Chromium (sin entrar: la prueba con cuenta queda para cuando las reglas estén publicadas).

### Falta (Mauro)
1. **Publicar `firestore.rules` (v4)** en la consola de `roli-467a4` (panel → Sitios → Roli → «Copiar para publicar»). Hasta entonces la
   escuela entra pero la base le dice que no a todo lo suyo; lo de Roli sigue andando.
2. Confirmar el nombre de la plataforma.
3. Crear las cuentas (el otro adulto, una por chico) y darles acceso desde padres → «Chicos y accesos».
4. Crear en Casa de Puntos la tarea «📘 Ficha del día» (2 puntos) y, si quiere el enlace, `config/general.casaPuntosUrl`.

### Falta (código / verificación)
- Probar la escuela con cuentas reales en un navegador (entrar como adulto y como chico, programar, entregar con foto, evaluar).
- La foto desde la APK de Timón o un WebView: confirmar que abre la cámara.
- Copiar la consola de Roli a registrar trabajos tipo «roli» directo en la base; abrir Casa de Puntos al entregar.
- Fotos como `bytes` en vez de base64; varias fichas por chico por día; gráficos de evolución.
- Equivalencias UY/BR/AR y citas legales de `docs/PROGRAMA.md`: sin verificar.

---

# Roli — traspaso (9-nov-2026)

Para quien retome Roli desde otra sesión, en particular **la que ya está en el panel** (`maurogasta-crypto/datos`), que tiene las credenciales del agente. Idioma con Mauro: castellano rioplatense.

## 1 · Qué quedó hecho

- El repo `maurogasta-crypto/roli` (privado) tiene el firmware, la consola de la laptop, los PDFs, las fuentes de los PDFs y un banco de pruebas con Arduino simulado. Todo en `main`.
- **Lo que NO se hizo: el proyecto Roli dentro del panel.** La sesión que armó esto no tenía las credenciales del agente (`FB_AGENTE_MAIL` y `FB_AGENTE_CLAVE`) ni salida a Firestore. No se tomó línea de trabajo, no se reservó repo y no existe `proyectos/roli`. Eso es lo que sigue (sección 5).

## 2 · Qué es Roli

Robot Arduino UNO que Mauro armó con sus hijos Yacko (10) y Kala (7) para aprender a programar con palabras. Se maneja desde una laptop Lubuntu por Bluetooth BLE. Un solo programa con seis niveles: se desbloquean cambiando `#define NIVEL` (1 a 6) y subiendo por USB.

| Nivel | Palabras |
|---|---|
| 1 | `hola`, `di`, `led`, `parpadear`, `ayuda` (y `info`, `bateria` en cualquier nivel) |
| 2 | `adelante`, `atras`, `izquierda`, `derecha`, `parar`, `probar` (atajos `d a i e r`) |
| 3 | tiempo (`adelante 2`), `velocidad 150`, `velocidad izq/der`, `zigzag 1/0` |
| 4 | `programa … fin`, `listar`, `ejecutar n`, `esperar`, `borrar` |
| 5 | `distancia`, `distancia atras`, `escanear`, `mirar izq/der/frente/<grados>`, `proteccion n` |
| 6 | `cuando obstaculo <orden>`, `explorar [segundos]`, `girar der/izq <grados>` |

`explorar` avanza sin parar mientras el servo barre ±30°. Si algo queda cerca, frena, mira siete direcciones (y atrás con el sensor trasero) y se va por donde ve más lejos. Después de frenar exige `proteccion + 10 cm` para reanudar. Si todo está cerrado, se detiene. Sin límite de tiempo salvo `explorar N`.

## 3 · Cableado real (MAPA_PINES 1)

- **Motores:** L298N HW-095 con los jumpers de ENA/ENB puestos; cables en IN1–IN4. Izquierdo IN1=5, IN2=6; derecho IN3=9, IN4=10. La velocidad (PWM) va por los mismos pines IN.
- **Sensor delantero HC-SR04:** Trig A0, Echo A1. **Servo SG90:** señal en el pin **7** desde el 18-nov-2026 (antes el 3: el 2 y el 3 son ahora de los encoders), alimentado del **borne 5V del L298N**, con pulsos propios (544–2400 µs) porque `Servo.h` desactiva el PWM de los pines 9 y 10.
- **Sensor trasero HC-SR04** (fijo, sin servo): Trig A3, Echo A4.
- **Bluetooth BLE:** módulo en 11 (RX) y 12 (TX), 9600. Aparece como "HC-06" pero es BLE (servicio FFE0/FFE1). Una conexión a la vez: el celular tiene que estar desconectado. Sin divisor 1k/2k en el RX del módulo (anda).
- **Energía:** 2×18650 en serie (7,4–8,4 V) a los bornes 12V y GND del L298N, y en paralelo al VIN y GND del Arduino. El regulador del Arduino alimenta el arnés de 5 V (sensores, encoders, zumbador, BLE); desde el 18-nov el **servo come del borne 5V del L298N** (su regulador, que estaba libre), así sus picos no reinician el Arduino; los GND, unidos. Sin protoboard: arneses soldados (`docs/CABLEADO.md`). Encoders en 2 y 3, zumbador en 8, medidor de batería en A2 (10k/10k). USB y baterías juntos es seguro.
- **Pines ocupados desde el 18-nov:** 2 y 3 (encoders), 7 (servo), 8 (zumbador), A2 (medidor de batería). **Libres:** 4, 13 (el LED de la placa) y A5; 0 y 1 nunca (son del USB).
- **Medidor de batería (5-dic-2026):** en el robot estaba **mal armado**: el cable de A2 salía de una PUNTA de la tira de resistencias y el + de la batería estaba en el MEDIO, así que A2 recibía la batería entera (7–8 V; el pin aguanta 5 V). Mauro lo desarmó y vuelve a cablear todo. Cómo se arma bien, cómo se mide antes de enchufar (A2↔GND tiene que dar 10 kΩ; 20 kΩ es el error) y todas las etapas hasta cargar el programa: **`armar.html`** (sección «🔧 Armar a Roli» de la app de los padres). Para aislar la falla de carga: `firmware/roli_test_componentes/` (una letra por componente en el Monitor Serie).

## 4 · Parámetros calibrados en el robot

Están al principio del `.ino`. Los puso Mauro probando; **no se pisan**, salvo lo que Mauro pide cambiar. **El 14-nov-2026 pidió «el cero»** (la fila de velocidades, el empujón, el enderezado y el zigzag de abajo) **y que se pueda calibrar desde el robot, sin volver a cargar el programa**: ver `firmware/CALIBRACION.md`.

| Parámetro | Valor | Nota |
|---|---|---|
| `SERVO_FRENTE` / `SERVO_IZQ` / `SERVO_DER` | 80 / 140 / 20 | el centro estaba corrido a la izquierda |
| `VEL_IZQ_INICIAL` / `VEL_DER_INICIAL` | **90 / 84** (antes 95 / 88) | el cero del 14-nov: la diferencia compensa la desviación medida |
| `KICK_VEL` / `KICK_MS` | **160** / 150 (antes 200) | el robot arranca desde cero con un empujón; **ahora también hacia adelante** (antes sólo al retroceder y girar) |
| `ENDEREZAR_GOLPES` / `_FUERZA` / `_MS` / `_PAUSA_MS` | **4 / 160 / 60 / 60** (nuevo) | al empezar a ir derecho (adelante o atrás), cuatro golpes cortos y bruscos alternando izquierda y derecha para forzar a la rueda loca a enderezarse. **Valores de partida sin probar en el robot**: se ajustan con `calibrar ender` |
| `ZIG_DELTA` / `ZIG_MEDIO_MS` | 12 / 350 | zigzag suave al ir derecho o en reversa |
| `ZIG_PULSO` / `ZIG_PULSO_MS` / `ZIG_PULSO_CADA_MS` | 45 / 70 / 1500 | golpe corto de potencia cada tanto |
| `GIRO_MS_POR_GRADO` | 8 | **sin calibrar**: `calibrar giro mas` / `menos` (nivel 6) después de `girar der 90` |
| `MARGEN_TRAS_FRENO` | 10 | cm extra que exige `explorar` para reanudar |
| `TRIG` / `ECHO` | A0 / A1 | si `distancia` siempre dice "no veo nada", se invierten |
| `HAY_SENSOR_TRASERO` | `true` | |
| `HAY_MEDIDOR_BATERIA` | `true` (18-nov) | el divisor se armó mal (ver § 3, 5-dic): rearmarlo con `armar.html` antes de confiar en `bateria` |

## 5 · Qué se probó y qué no

- **Probado en el robot:** consola BLE desde la laptop (con reconexión), ruedas y velocidad, programa de nivel 1 a 3, centrado del servo. Mauro dejó el `.ino` con sus valores y dijo que las pruebas básicas andaban.
- **Probado sólo en simulación (lógica, no hardware):** `explorar` completo, sensor trasero, empujón de arranque, zigzag, margen tras frenar. Corren con `pruebas/` (ver `pruebas/LEEME.md`).
- **Sin confirmar en el robot:** que `distancia` y `distancia atras` midan bien (hubo un "no mide" con A0/A1 y no quedó cerrado), el barrido del servo con las ruedas andando, el efecto real del zigzag y los golpes, y que `explorar` no se resetee por el consumo del servo. Si se resetea: baterías cargadas o un capacitor de 470 µF cerca del servo.

## 6 · Pendientes de hardware y de documentación

1. Probar y cerrar los dos sensores (`distancia`, `distancia atras`) y el barrido.
2. Calibrar `GIRO_MS_POR_GRADO` con `girar der 90` y `calibrar giro mas|menos`. **Probar en el robot el cero nuevo** (90/84, kick 160, enderezado) y ajustarlo con `calibrar` y `desvio`; al final, `calibrar guardar` y `calibrar exportar` para llevar la lista al chat.
3. Medidor de batería: **rearmarlo** (5-dic: estaba con A2 en una punta) — + batería –10 kΩ– **MEDIO → A2** –10 kΩ– GND; medir antes de enchufar (`armar.html`, etapa 7; armar-2 va sobre fotos del robot, un paso por cable). El firmware ya tiene `HAY_MEDIDOR_BATERIA = true`.
4. Cargar las 2 celdas: el módulo TP4056 es de una sola celda (4,2 V); la batería en serie necesita cargar cada celda por separado o un cargador 2S con protección.
5. Ir derecho de verdad: sin sensor de giro no hay forma de detectar un motor forzando. Lo que funcionaría es un **giroscopio MPU-6050** (I2C en A4/A5; habría que mover el Echo trasero a otro pin libre) o encoders. Un sensor de corriente sólo detecta trabas.
6. ~~Actualizar el manual y la guía del nivel 3~~ **Hecho el 14-nov-2026**: manual (14 páginas, con la página «Roli se ajusta: calibrar»), guía del nivel 3 y guía NUEVA del nivel 6 (`docs/`, fuentes en `docs/fuente/`). Falta que Mauro las lea en papel y diga qué cambia; `explorar`, el sensor trasero y los golpes de arranque siguen sin confirmarse en el robot.
7. Opcional: divisor 1k/2k en el RX del BLE.

## 7 · La laptop (Bluetooth)

Lubuntu con adaptador Intel 7265. Se tuvo que fijar `btusb enable_autosuspend=n` y una regla udev (script `laptop/bt_arreglar.sh`, con sudo y reinicio) porque el adaptador se reseteaba. `laptop/roli.sh` destraba rfkill, enciende el Bluetooth y abre `consola_robot.py` en `~/ble-env` (Python 3.14, `bleak`). La consola reconecta sola hasta 5 veces. MAC del módulo: ver `consola_robot.py`. Si algo falla, `bt_diagnostico.sh` junta el diagnóstico en `~/Roli/`.

## 8 · Lo que sigue: Roli como proyecto del panel

Mauro pidió: «un proyecto dentro de mi panel para Roli». Eligió **repo propio `roli`** (hecho) y que **la sesión del panel lo cree** con las credenciales del agente.

Pasos, según el reglamento de `datos` (`PROTOCOLO-GENERAL.md` § 4.3 y § 2.1 quinquies/sexies):

1. Leer `TRASPASO.md` de `datos` y abrir con `node herramientas/ronda.mjs abrir`.
2. **Tomar una línea** de trabajo para Roli (con `fusionar`, nunca `escribir`) y **reservar** los repos `datos` y `roli` con `--chat`.
3. Mirar cómo está armado un proyecto parecido (por ejemplo `hilux` o el de inmuebles) para copiar los campos, no inventarlos.
4. Crear `proyectos/roli` con: nombre, `sitio.repo = maurogasta-crypto/roli`, `estructura` (intro, `nodos` y `partes` con `explica` y `detalle`, y el `mapa` con cada cosa marcada `anda`, `desarrollo` o `idea`) y `sitio.guias` hacia la página de pruebas. Escribirlo **para alguien que no programa**, con la sección 2 y 3 de este archivo como fuente. Marcar como `desarrollo` el sensor trasero, `explorar`, el zigzag y el medidor de batería, y como `idea` el giroscopio.
5. Una página de pruebas guiadas estilo `placa.html` en `datos` (raíz, plana, con `hoja.css`): niveles, cableado y pruebas en orden. Si se agrega, subir el sello y la `VERSION` de `sw.js`, y correr los bancos de `datos` antes de empujar.
6. Dar de alta los pendientes de la sección 6 como pendientes del proyecto en el panel.
7. Regenerar `herramientas/bodega.json` (`telefono.mjs manifiesto`) si el reglamento lo pide al dar de alta un proyecto.
8. **Sin credenciales ni bases propias:** Roli no usa variables de entorno, ni Firebase propio, ni funciones de servidor. No hace falta ficha de titularidad con claves ni entrada en `PROYECTOS` de `firestore.mjs`.
9. Soltar la línea y las reservas al cerrar, y escribir la tanda.

Nada de lo de acá abre algo: todo es dato de configuración y puede ir al panel.
