# Gravedad Cero — documentación del DevChallenge 3

**Proyecto intermodular DAM · INS Baix Camp**
Juego multijugador en el navegador hecho con agentes de IA, del 24 de noviembre al 17 de diciembre de 2026.
Se puede jugar en <https://gravedad-cero.vercel.app>.

> Los apartados marcados con ✍️ son para que el alumno los complete o los diga con sus propias palabras en la
> exposición. Son opiniones y decisiones suyas, y el agente no debe inventarlas.

**Contenido:** 1. El juego en una frase · 2. Herramientas de IA · 3. La idea · 4. Los prompts más importantes ·
5. ¿Hubo que investigar? · 6. ¿Funcionó todo a la primera? · 7. Tecnología · 8. Cómo ejecutarlo y probarlo ·
9. Historial de cambios · 10. Conclusiones · 11. Límites conocidos

**Otros documentos:** [guía de prueba en clase](PRUEBA-EN-CLASE.md) · [equilibrio de armas](EQUILIBRIO.md) ·
[guion para las conclusiones y la exposición](GUION-CONCLUSIONES.md) · [conversación con el agente](conversacion-con-claude.md)

---

## 1. El juego en una frase

Un shooter multijugador en **gravedad cero**: cada jugador es un piloto con mochila propulsora que vuela en 3D entre
asteroides, estaciones y planetas, y gana el primero que llega a 15 derribos (o el equipo que cumple el objetivo
de su modo).

| Requisito del enunciado | Cómo lo cumple Gravedad Cero |
|---|---|
| Más de un jugador, sala de espera y alguien que inicia | Partidas **públicas** por modo, que empiezan solas con cuenta atrás, y salas **privadas** con código (por ejemplo `?sala=ABC12`). En las privadas, quien crea la sala elige el mapa, el modo, los bots, el tiempo y los derribos, y pulsa **Empezar** (es el rol de *master*). |
| Login (opcional) | **Cuenta automática** sin contraseña: al entrar se crea un código de piloto secreto (`GC-XXXX-XXXX-XXXX-XXXX`) que sirve para recuperar el progreso en otro ordenador. |
| Tablero con jugadores repartidos y un objetivo | 6 mapas generados por código (asteroides, chatarrería orbital, Luna, Marte, planeta alienígena y anillo de gas). Los jugadores aparecen en puntos al azar. Hay 5 modos: todos contra todos (15 derribos), por equipos, captura de bandera, carrera de armas y oleadas (cooperativo contra alienígenas con jefe final). |
| Cada jugador en su máquina, comunicación asíncrona | **WebRTC con PeerJS**: no hay servidor de partidas. El navegador de quien crea la sala (el **anfitrión**) ejecuta las reglas: decide impactos, vida, derribos y experiencia, y envía la situación de la partida 20 veces por segundo a los demás, que se conectan directamente a él. |
| Endpoint que gestiona la partida y devuelve el ganador | El anfitrión lleva la sala (`public/host.js`) y al acabar envía a todos el resultado: ganador, podio, estadísticas y experiencia ganada. El progreso se guarda con tres funciones de Supabase (`piloto_nuevo`, `piloto_abrir`, `piloto_guardar`). |
| Saber qué jugador eres | Cada jugador tiene nombre visible, color y personaje, y en partida sale «Tú» en la clasificación y en el radar. |
| Guardar partidas (opcional) | Se guarda el **progreso de cada piloto** (nivel, experiencia y estadísticas) en Postgres (Supabase) desde el propio navegador, con su código de piloto. Sin Supabase configurado, se guarda en el navegador. |
| Estética, usabilidad y accesibilidad | Modelos 3D generados con IA, iluminación con bloom, ajustes completos (sensibilidad, campo de visión, teclas reasignables, gráficos y audio), **modos para daltónicos**, opción de reducir animaciones, **controles táctiles**, **modo panel táctil** para Chromebook y textos ajustables. |

---

## 2. Herramientas de IA utilizadas

| Herramienta | Para qué |
|---|---|
| **Claude Code** (aplicación de escritorio, modelo Claude Opus) | El agente principal: escribió y corrigió todo el código, probó el juego en el navegador y en scripts, y preparó Git, la publicación y esta documentación. |
| **Modal** (GPU en la nube, L40S) | Ejecutar modelos de IA de generación que no caben en un portátil. |
| **SDXL** (imágenes) | Imagen de referencia de cada objeto antes de pasarlo a 3D (y las texturas del primer prototipo, con FLUX.1-schnell). |
| **TRELLIS** de Microsoft (imagen a 3D, licencia MIT) | Convertir esas imágenes en modelos 3D `.glb` con textura: rocas, armas, piezas de cada mapa, 11 cabezas de personaje, chistera y corona (37 modelos en el juego). |
| **ACE-Step** (música, Apache 2.0) | Las dos pistas de música (menú y partida). |
| **ThreeKit / blocksfield** (*skill* para agentes) | Base de three.js con iluminación, posprocesado y cámara ya resueltos, para que el agente compusiera el juego sin escribir el motor desde cero. |
| *Skills* de Claude: `frontend-design`, `ui-ux-pro-max`, `three-best-practices` | Pautas de diseño de interfaz, accesibilidad y buenas prácticas de three.js que el agente consultaba antes de tocar la interfaz o el 3D. |
| **Engram** (memoria persistente) | Guardar las decisiones y los errores resueltos entre sesiones, para que el agente no repitiera fallos tras reiniciar o resumir la conversación. |
| Navegador integrado y Chrome controlados por el agente | Jugar las partidas de prueba, hacer capturas y estudiar el juego de referencia. |

Los efectos de sonido no son de una IA generativa: el agente los programó como síntesis con Web Audio.

---

## 3. La idea y cómo se le pidió al agente

1. **Primer intento: un juego de carreras** (24 nov). El primer mensaje fue: *«quiero montar un juego, tenemos el
   repositorio de la skill blocksfield y el uso de gráfica con Modal»*. El agente hizo un juego de carreras
   multijugador con texturas y música generadas en Modal.
2. **Cambio de rumbo.** El alumno vio que la calidad gráfica de blocksfield era la que quería y que el juego de
   carreras no le convencía, así que pidió **empezar de cero** con una idea concreta: un *battle royale* en gravedad
   cero (tomó como referencia de género un juego de CrazyGames). Puso una **regla de trabajo** que se mantuvo todo
   el proyecto: *«todas las ideas nuevas tienen que pasar»* por su aprobación; los errores se arreglan
   directamente.
3. **Jugabilidad aprendida jugando.** En lugar de describir lo que quería, le pidió al agente que **jugara al juego
   de referencia** en el navegador y aprendiera de él (controles, miras, ritmo de los combates, pantalla). El agente
   propuso una lista de mejoras y el alumno respondió *«Todas»*.
4. **Iteración con capturas.** La mayoría de mensajes llevan **capturas de pantalla** con el fallo señalado, por
   ejemplo *«hay doble arma y las armas están mal posicionadas en la mano»* o *«con el franco en primera persona al
   apuntar te tapa toda la cámara»*.
5. **Requisitos largos pegados.** Para la pantalla de ajustes, el alumno pegó una lista investigada de los ajustes
   que tienen los *shooters* profesionales y pidió *«haz los que se puedan implementar»*.
6. **Revisión y cierre.** Al final pidió una revisión completa (*«revisa todo el juego íntegro y ve apuntando
   errores»*), una auditoría de seguridad (*«revisa el código: seguridad, código Frankenstein…»*) y la preparación
   para publicarlo.

---

## 4. Los prompts más importantes y qué contestó el agente

La conversación completa (106 mensajes del alumno con la respuesta del agente) está exportada en
[`conversacion-con-claude.md`](conversacion-con-claude.md). Estos son los momentos que cambiaron el proyecto:

| Prompt del alumno (resumido) | Qué hizo el agente | Por qué importa |
|---|---|---|
| «Crearemos un juego desde cero… esta es la idea que más me gusta… las ideas nuevas tienen que pasar por mí» | Planteó el diseño (personajes, armas, modo y mapa), esperó aprobación y construyó la primera versión jugable con bots. | Fijó la forma de trabajar: el agente propone y el alumno decide. |
| «Ve a probar el juego con partidas y aprende… ahora es muy difícil y muy tosco, la IA siempre va a por ti» | Jugó la referencia, midió el daño, el ritmo y los controles, y propuso cambios (bots que eligen objetivo por cercanía, frenado automático, mira fina, radar). | El agente investigó por su cuenta en lugar de inventar. |
| «Para todos los objetos 3D… utiliza Modal TRELLIS para que estén de mucha mejor calidad» | Creó una tubería imagen → 3D en Modal (SDXL + TRELLIS) y generó 31 modelos nuevos. | Es el mayor salto de calidad visual del proyecto. |
| «¿Se podría hacer para los personajes también?» | Explicó que un cuerpo animado no se puede generar así (TRELLIS da mallas rígidas) y propuso hacer solo las cabezas y los accesorios con IA. | El agente dijo lo que no se podía hacer y dio una alternativa. |
| «Optimiza al máximo, se notan bajones» | Encontró causas reales: cambiar el número de luces recompilaba todos los materiales, y algunas texturas se creaban en plena partida. | Muestra depuración de rendimiento, no solo «bajar la calidad». |
| «Revisa el código: seguridad, código Frankenstein…» | Encontró que un paquete roto podía tumbar el servidor, que se aceptaban mensajes de 100 MB y que no había límites de mensajes. Lo arregló y lo comprobó con un script de ataques. | Seguridad comprobada con pruebas, no solo revisada a ojo. |
| «Que falta para completar el juego» | Señaló que la experiencia la calculaba el navegador (se podía trucar) y propuso calcularla en el servidor con cuentas. | El agente detectó un problema de diseño que el alumno no había visto. |

---

## 5. ¿Hubo que investigar o lo resolvió todo la IA?

**Investigación del alumno:**
- Eligió las herramientas de partida: el repositorio de la *skill* blocksfield, la cuenta de Modal con créditos de
  GPU y un artículo sobre las mejores *skills* de Claude para 3D y videojuegos.
- Buscó el juego de referencia y decidió el género.
- Investigó qué ajustes tiene un *shooter* profesional y se los pasó al agente como lista.
- ✍️ *Contar aquí qué buscaste por tu cuenta (por ejemplo: qué es TRELLIS, cómo funcionan los WebSockets, qué es
  Render o Supabase) y si lo comprobaste o lo aceptaste tal cual.*

**Lo que propuso la IA y se aceptó tras entenderlo:**
- WebSockets con servidor que manda, frente a cada navegador decidiendo sus impactos.
- TRELLIS para pasar de imagen a 3D, y la explicación de por qué el dibujado 3D no se puede hacer en la GPU de
  Modal (cada jugador dibuja en su ordenador 60 veces por segundo).
- Render y Supabase para publicarlo gratis. El agente avisó de que Render gratis borra los archivos al reiniciar y
  que por eso hacía falta una base de datos aparte.
- ✍️ *Decir qué parte de esto investigaste tú y qué parte copiaste de lo que sugirió la IA (el enunciado lo
  pregunta expresamente).*

---

## 6. ¿Funcionó todo a la primera?

No. Estos son ejemplos reales de lo que falló y cómo se corrigió, ya sea reformulando el prompt o el código:

| Qué falló | Cómo se detectó | Cómo se arregló |
|---|---|---|
| El disco D: se llenó a mitad del proyecto | Error al guardar | El agente copió el proyecto a C: sin borrar nada de D:. |
| El bláster generado con TRELLIS eran **dos pistolas cruzadas** | Captura del alumno: «hay doble arma» | Se hizo el bláster en código y se dejó TRELLIS para las otras armas. |
| SDXL dibujaba **varios objetos** en una imagen (dos rifles, contenedores apilados) | El agente revisó las imágenes antes de pasarlas a 3D | Otras semillas, *prompts* negativos más fuertes y recorte manual del objeto. |
| La cámara **giraba sola** | El alumno lo notó jugando | Chrome mandaba saltos falsos del ratón al capturarlo: se ignoran los saltos imposibles y se lee el movimiento sin procesar. |
| **Tirones** al cargar y al empezar la partida | El alumno: «se notan bajones» | Las luces se dejaron fijas para no recompilar shaders, se crean las cosas por adelantado y se precalienta la escena durante la carga. |
| Cristales **flotando** en el aire | Captura del alumno | Al cambiar las rocas por modelos TRELLIS, los cristales se recolocan lanzando un rayo contra la roca nueva. |
| No se podía **salir de la estación** espacial | El alumno lo probó | Se rehicieron las colisiones de los huecos de atraque. |
| Las fotos de los personajes salían con las **cabezas viejas** | Captura del alumno | Se hacían antes de que cargaran los modelos: ahora esperan a que estén listos. |
| Tres cabezas **miraban hacia atrás** | Comprobación del agente en el navegador | Giro propio por especie. |
| El francotirador **tapaba toda la vista** al apuntar | Captura del alumno | Mira telescópica: al apuntar no se dibuja el arma. |
| La experiencia **se podía trucar** | Revisión del agente | La calcula el servidor y se guarda en la cuenta. |
| Un script del propio agente metió un **carácter invisible** en el código | Las pruebas fallaron (la compresión no se activaba) | El agente lo encontró mirando los bytes del archivo y lo corrigió. |
| **Límite de uso** de Claude (5 horas) a mitad del trabajo | Mensaje de límite | El alumno escribió «Inténtalo de nuevo» al reiniciarse y el agente siguió donde estaba (con la memoria Engram). |
| El francotirador y la escopeta de TRELLIS se veían **borrosos** en primera persona | Captura del alumno | Se hicieron en código con el mismo estilo que el bláster; los modelos de IA se retiraron. |
| Las mesetas de Marte salieron **negras** tras cambiarles el material | Comprobación del agente en el navegador | El modelo de TRELLIS venía sin normales (sin información de luz): el agente lo vio inspeccionando la geometría y las calculó. |
| El agente giró mal una cabeza (droide) al «arreglarla» | Captura del alumno | En vez de adivinar, colocó 8 cabezas con giros distintos en el navegador y eligió la que miraba de frente. |

**Reformulaciones de prompts que funcionaron mejor:**
- Pasar de describir con palabras a **mandar capturas** con el fallo.
- Pedir que el agente **jugara y probara** él mismo, en vez de solo programar.
- Pedir **«propónmelas»** antes de **«hazlas»**: el agente presentaba opciones y el alumno elegía.
- ✍️ *Añadir algún prompt que tuviste que repetir o reescribir porque el agente no te entendió.*

---

## 7. Tecnología del proyecto

- **Cliente:** HTML, CSS y JavaScript con **three.js** (3D) y ThreeKit (iluminación, posprocesado y cámara).
- **Partidas en red:** **PeerJS** (WebRTC). El servidor público y gratuito de PeerJS solo sirve para que los navegadores se
  encuentren; la partida va directa entre ellos. El anfitrión ejecuta `host.js` (las reglas, los bots y los proyectiles,
  que antes eran el servidor Node). Las reglas compartidas siguen en `shared.js`.
- **Salas:** privadas con código (el identificador de PeerJS de la sala es `gravedadcero-v1-sala-CODIGO`) y una sala
  pública fija por modo: el primero que entra la abre y los siguientes se unen a él.
- **Datos:** **Postgres** en Supabase, usado desde el navegador. La tabla está cerrada y solo se puede usar con funciones
  que piden el código secreto del piloto (`supabase/esquema.sql`).
- **Publicación:** **Vercel**, como web estática (`vercel.json`, carpeta `public`). Ya no hace falta Render.
- **Control de versiones:** **Git** y GitHub (repositorio privado).
- **Tamaño:** casi 10.000 líneas de JavaScript propio (con las pruebas; unas 9.000 a 27 de noviembre) y 35 modelos 3D generados con IA en el juego (otros 4 se
  generaron y se retiraron porque no daban la calidad necesaria).

### Sobre Git

El enunciado recomienda usar Git desde el principio porque el agente «la pot liar parda». Aquí **Git llegó tarde**:
durante los primeros días el agente hacía **copias de seguridad** (`.bak`, más de 60) antes de cada cambio grande,
y el repositorio se creó al preparar la publicación. Desde entonces cada cambio aprobado es un commit con un
mensaje que explica el porqué (10 commits a 27 de noviembre, 37 a 14 de diciembre). ✍️ *Lección aprendida: pedirle al agente desde el
primer mensaje que trabaje con Git y haga un commit por cada cambio aprobado.*

---

## 8. Cómo ejecutarlo y probarlo

**Online:** https://gravedad-cero.vercel.app (publicado con Vercel; cada cambio que se sube a GitHub se publica solo).
Para jugar con alguien: uno crea una sala privada y pasa el enlace `https://gravedad-cero.vercel.app/?sala=CODIGO`.
El progreso de cada piloto se guarda en **Supabase** (proyecto en Frankfurt). Comprobado: tras una partida online, la
cuenta en la nube tenía 450 de experiencia y 1 partida; los intentos de trampa (subir 99.999 o bajar la experiencia) y
la lectura directa de la tabla con la clave pública se rechazan.

**En local:**

```powershell
cd gravedad-cero
npm install
npm start
```

Abrir `http://localhost:8090` (el servidor local solo sirve los archivos). Para jugar varios desde el mismo ordenador,
abrir varias pestañas. En internet, la versión de Vercel funciona igual: uno crea la sala y pasa el código.

**Pruebas:**

```powershell
npm test            # 12 pruebas: reglas y una partida simulada con bots en cada modo (unos 7 segundos)
npm run equilibrio  # 60 partidas solo con bots para medir las armas (unos 8 minutos)
```

No necesitan navegador: ejecutan `host.js` en Node con un reloj simulado. Lo que no pueden probar (redes reales,
varios ordenadores, lo que se ve en pantalla) está en la [guía de prueba en clase](PRUEBA-EN-CLASE.md).

---

## 9. Historial de cambios (del 27 de noviembre al 17 de diciembre)

Tras preparar la documentación se siguió jugando y puliendo. Estos fueron los prompts y lo que cambió:

| Prompt del alumno (resumido) | Qué cambió | Commit |
|---|---|---|
| «Dime si cumplimos estos requisitos» (enlace al enunciado en Moodle) | El agente abrió el enunciado en el navegador, lo comparó punto por punto con el juego y señaló lo que faltaba: la documentación y que el mapa no cambia de forma en cada partida. | — |
| «Sí, prepárala» | Esta documentación, la conversación exportada y la presentación en diapositivas. | `2032e6b` |
| «En el mapa de Marte hay estos bugs visuales, las armas se ven mal… el robot tiene la cabeza mal» (con 4 capturas) | Francotirador y escopeta rehechos en código; mesetas de Marte con el material de roca del planeta y capas de sedimento; cabeza del droide mirando al frente. | `3e842f1` |
| «En el mapa de anillo de gas el podio se ve muy mal» (con captura) | El podio se ponía sobre la roca central, que gira y está en la zona más brillante. Ahora flota en una plataforma propia fuera del anillo, con el planeta de fondo. | `fa4f35a` |
| «Mejora el HUD de las armas y habilidades» (con captura) | Panel nuevo: las dos armas con icono, tecla y munición; barra con un segmento por bala; aviso de poca munición y progreso de recarga; habilidad con anillo y segundos restantes. | `1115935` |
| «Las montañas de Marte están flotando» y «más errores en Marte» (con capturas) | El suelo de los planetas es una esfera gigante que baja lejos del centro, pero las piezas se colocaban como si fuera plano: el agente midió con un script que flotaban hasta 3,7 m en los tres planetas y las asentó todas en el suelo real (colisión incluida). Las mesetas de IA además eran huecas por arriba: se volvió a la meseta hecha en código, maciza y con estratos. | `a74e480` |
| «Las cajas de basura se quedan enganchadas en todos los mapas» (con captura) | La chatarra flotante, al tocar algo, solo perdía la velocidad hacia dentro y, sin gravedad, se quedaba pegada. Ahora rebota con una velocidad mínima, siempre deriva un poco y ya no aparece dentro de las piezas. Comprobado con un script en los 6 mapas: 0 de 30 trozos pegados. | `59581cf` |
| «Súbelo a Vercel» y «usa la librería llamada PeerJS para jugar las partidas y evitar usar Render» | El agente explicó que Vercel no puede mantener un servidor de partidas encendido, y preguntó dónde guardar el progreso y cómo hacer las públicas. Con PeerJS, la lógica del servidor (`host.js`) pasó a ejecutarse en el navegador del anfitrión; las cuentas pasaron a Supabase desde el navegador. Probado con dos pestañas: sala privada por código y sala pública por modo. | `59581cf` |
| (Aviso automático de una *skill* de diseño) | Las barras de experiencia se animaban cambiando su anchura (más costoso para el navegador); ahora se animan escalándolas. | `3b6d5e2` |
| «Quiero añadir más armas», «quiero armas alienígenas que tengan aspectos únicos» y «los aspectos tienen que estar visibles durante el juego» (11 de diciembre) | El agente propuso cuatro armas y el alumno las aprobó: **Singularidad** (agujero negro que atrae y explota), **Medusa** (larvas que persiguen), **Prisma** (esquirlas que rebotan) y **Anguila** (rayo que salta entre rivales). Gratis desde el principio, con modelos animados hechos en código (`public/alien-weapons.js`), que se ven en la mano en primera y tercera persona, en los rivales, en la Taquilla y en el podio. Al probarlas contra bots, la Medusa se llevó 6 de los 10 primeros derribos y se le bajó el daño. Capturas: `docs/capturas/armas-alienigenas.jpg` y `arma-*.jpg`. | `59581cf` |
| «Mira cómo se ven en primera persona todas las armas, que no tapen la pantalla», «se tiene que poder cambiar las armas durante la partida» y «los bots parece que utilicen todos la misma arma» (11 de diciembre) | Cada arma tiene su posición en primera persona, apuntando y sin apuntar, y ya no crece con el zoom; comprobado con una lámina de 14 vistas. Todas las armas están disponibles en partida con las teclas 1 a 7, la rueda o el botón táctil, con una fila nueva en el HUD. Los bots reparten las armas, las cambian según la distancia y se colocan donde les conviene. Captura: `docs/capturas/primera-persona-armas.jpg`. | `ba0df71` |
| «Qué le falta al juego para que esté más completo: modalidades, personajes, jugabilidad, rendimiento…» y «Sí, el bloque 1» (11 de diciembre) | El agente propuso cuatro bloques y el alumno eligió el primero. **Carga**: los modelos 3D pasan de 48 MB a 4,7 MB (texturas WebP y compresión meshopt; los originales están en `docs/modelos-origen`), los de cada mapa se cargan aparte y las fotos de pilotos y mapas ya vienen hechas. **Entrenamiento**: sala propia de ocho pasos que se superan haciéndolos (volar por aros, turbo, agarrarse, disparar a una diana, cambiar de arma, habilidad y cápsula). **Dificultad de los bots**: fácil, normal o difícil (puntería, reacción, cadencia y daño). **Cápsulas** de vida, escudo y daño doble que flotan por el mapa; los bots heridos también van a por ellas. Al probarlo se corrigió además que en el móvil el panel de armas quedaba debajo de los botones. |
| «En la partida solo puedes llevar un arma y para utilizar otra tienes que ir a Ajustes, donde salga Armería» (11 de diciembre) | Se quitan las teclas 1 a 7, la rueda y la fila de armas. Nueva sección **Armería** en Ajustes con las siete armas, su foto, daño, cadencia y alcance; en el móvil se abre con el botón «Armería». El anfitrión comprueba que cada jugador dispara solo el arma que lleva. Los bots también llevan una sola y cambian al reaparecer. |
| «Ahora haz el bloque 2, el modo oleadas» (11-12 de diciembre) | Nuevo modo **Oleadas**, cooperativo y jugable a solas: los pilotos (con hasta dos bots aliados) aguantan cinco oleadas de alienígenas (Larva rápida, Gris y Bruto grande y resistente) y al final la **Reina abisal**, un jefe tres veces más grande, con barra de vida propia, ráfagas en todas direcciones avisadas antes y larvas de refuerzo al perder vida. El equipo comparte las vidas; al superar una oleada todos vuelven, se curan y ganan una vida. Con más personas salen más enemigos. Está en partida pública y en sala privada. En las pruebas se vio un alienígena atascado dentro de la estación que paraba la oleada: ahora salta cerca del equipo si lleva 10 s sin ver a nadie, y los tres últimos se marcan a través de las rocas. |
| «Yo quitaría el de rey de la colina» (12 de diciembre) | Se quita el modo Rey de la colina del todo: la tarjeta de partida pública, la opción de la sala privada, las reglas del anfitrión, la zona del mapa, el marcador y los avisos. Quedan cuatro modos. Quien lo tuviera elegido como último modo entra en Todos contra todos. |
| «Ahora haz el bloque 3» y «solo quitaría la clasificación, por el resto adelante» (12 de diciembre) | Tres novedades. **Gestos**: con la tecla G (o el botón Gestos en el móvil) sale una barra con Saludar, Celebrar, Bailar y Reírse (teclas 1 a 4); el anfitrión reenvía el gesto a toda la sala, el piloto lo hace con su animación y sale un icono encima; sirve en partida y en el podio, y los bots a veces celebran sus derribos. **Carrera de armas** (quinto modo, en partida pública y en sala privada): cada derribo te pasa a la siguiente arma (bláster, escopeta, medusa, prisma, anguila, singularidad y francotirador) y gana quien derriba con la última; si te derriban de un tiro a la cabeza bajas una. La Armería queda cerrada y el marcador enseña «Arma n de 7». **Retos diarios**: tres retos al día, iguales para todos (se eligen con la fecha): dos generales y uno de un modo. Cada uno da 150 de experiencia; se ven en el Perfil con barras de progreso y en un botón del menú, y al cumplir uno sale un aviso en la partida. Se guardan en la cuenta (o en el navegador). De paso se arregla que la racha de la partida anterior siguiera saliendo en pantalla al empezar otra. | Se probó en el navegador: una carrera de armas entera contra bots hasta ganar con el francotirador, los gestos con teclado y botón, la Armería bloqueada y los retos sumando derribos y la victoria. No se probó con dos personas reales. |
| «Ahora haz el bloque 4… dime antes lo que se añade o arregla» y «Sí, adelante» (12 de diciembre) | **Relevo de anfitrión.** Antes, si el anfitrión cerraba la pestaña o perdía la red, la sala se acababa para todos. Ahora el anfitrión manda cada segundo una copia pequeña de la sala (ajustes, reloj, marcador, oleada y vidas, arma de cada uno en Carrera de armas, bots y sus posiciones) y una lista de quién le sigue. Si se va, el siguiente jugador abre la sala con el mismo código en su navegador y la rehace con esa copia; los demás se vuelven a conectar solos y sale «Partida recuperada · Ahora el anfitrión es…». Cada jugador tiene una clave para que el anfitrión lo reconozca: quien vuelve en menos de 30 s recupera su jugador y sus puntos (también sirve si a un invitado se le corta el wifi). Como PeerJS no avisa cuando una pestaña se cierra de golpe, se añade un latido: si el anfitrión lleva 5 s sin mandar nada se da por ido, y el anfitrión da por ido a quien lleva 8 s callado. Las banderas vuelven a su base y los disparos en el aire se pierden. | Se probó en el navegador con dos pestañas: cerrar la del anfitrión en todos contra todos y en Oleadas (el relevo tarda unos 6 s y siguen el reloj, el marcador, la oleada y los alienígenas) y cortar la conexión de un invitado (vuelve en 1 s con su mismo jugador). No se probó con dos ordenadores ni en la partida pública. |
| «Empezamos con el 2 y 3» y «Sí, adelante» (12 de diciembre) | **Bloque de jugabilidad y motivos para volver.** *Habilidades nuevas* (tecla V, se eligen en la Taquilla y los bots también las usan): **Gancho** (nivel 3: se lanza un cable a una roca a 40 m, te arrastra y te deja agarrado), **Salto corto** (nivel 5: teletransporte de 12 m que no atraviesa rocas) y **Mina** (nivel 7: hasta 2 a la vez, duran 30 s y explotan si se acerca un rival). El anfitrión comprueba el nivel y deja pasar el salto en su control de velocidad. *Chat rápido*: tecla B (o botón Chat en el móvil) y 1 a 6, con seis frases fijas («¡Vamos!», «Cubridme», «¡Bien jugado!», «Gracias», «¡Cuidado!», «Uy, perdón»); salen en un bocadillo sobre el piloto y en la lista de avisos, sin texto libre. *Repetición del derribo final*: el anfitrión graba los últimos 4 s (posiciones a 10 por segundo y disparos) y, si la partida acaba con un derribo, todos ven una cámara lenta detrás de quien gana antes del podio (se salta con clic o espacio). *Modo espectador*: si una sala está llena aparece «Mirar la partida»; quien mira no ocupa sitio ni suma puntos, con clic cambia de piloto y con espacio pasa a una vista general (sirve para proyectar en clase). *Pase hasta el nivel 20*: aspectos de arma Dorado, Neón, Hielo, Lava y Galaxia (legendario, nivel 20), que tiñen el arma y sus disparos y los ven los demás; estelas del turbo Cometa, Fuego y Arcoíris; y unas gafas de piloto como accesorio. *Logros*: 12 insignias en el Perfil (primer derribo, ganar sin caer, vencer a la Reina abisal, superar las oleadas, 3 banderas en una partida, ganar una Carrera de armas, racha de 8, usar los 4 gestos, 25 tiros a la cabeza, 5 asistencias, jugar en todos los mapas, 25 partidas); cada una da 300 de experiencia, se guardan en la cuenta y las que faltan salen en gris. Probado en el navegador: habilidades, chat, repetición, espectador con dos pestañas, aspectos y logros, sin errores. |
| «Añade la opción de mapa aleatorio en privadas» (14 de diciembre) | En el selector de mapas de las salas privadas hay una casilla nueva, **Aleatorio**, a lo ancho y con una tira de todos los mapas. Si se elige, el anfitrión sortea un mapa al empezar cada partida (nunca repite el de la partida anterior) y a todos les sale el aviso «Mapa aleatorio · Esta vez toca…». Al elegir un mapa concreto se desactiva. La opción también se conserva si hay relevo de anfitrión. Probado en el navegador: la sala guarda la opción, sale un mapa sorteado y aparece el aviso, sin errores. |
| «Mejora el diseño del scroll» (14 de diciembre) | Las barras de desplazamiento eran las blancas del navegador y desentonaban con los paneles oscuros. Ahora son finas, con un tirador redondeado azul cristal (los colores del juego) sobre un carril oscuro, que se ilumina al pasar el ratón; la del pase, que va en horizontal, es algo más gruesa para poder arrastrarla. En Firefox se usa una barra fina con los mismos colores. Además, los paneles reservan el hueco de la barra (el contenido ya no se mueve cuando aparece) y al llegar al final no arrastran el desplazamiento al resto de la página. Comprobado en el navegador en Jugar y en el Pase. |
| «Que se vea más» (casilla Aleatorio, 14 de diciembre) | La casilla **Aleatorio** del selector de mapas pasaba desapercibida: las fotos salían muy oscuras y el texto era pequeño. Ahora es más alta, las fotos de los mapas se ven con su color, el dado va en un cuadro naranja que brilla, el título es más grande con «Cambia en cada partida» debajo y la casilla tiene un borde naranja. Comprobado en el navegador. |
| «Ahora haz el bloque 1» y «Sí, adelante» (14 de diciembre) | **Red de colegio, pruebas reales y rendimiento.** *Conexión*: en Ajustes hay una sección nueva, **Red**, con «Probar mi conexión», que en unos segundos dice si la red deja jugar (Conexión directa, Solo reenviada o Bloqueada) y qué falla (servidor de salas, UDP directo, servidor de reenvío). Si al unirse la conexión directa no pasa en 9 s, el juego lo reintenta solo forzando el servidor de reenvío (TURN), en lugar de dar el error de antes. En partida, bajo el reloj, sale el ping en milisegundos con un punto de color y si va Directa o Reenviada (el anfitrión ve «Anfitrión»); se puede ocultar. *Pruebas automáticas*: `npm test` ejecuta 12 pruebas con el ejecutor de Node, sin navegador. Comprueban las reglas (niveles, desbloqueos, habilidades por nivel, objetivos de cada modo, mapas, choques de los disparos) y simulan una partida entera con bots en cada modo con un reloj falso, así dos minutos de juego pasan en un segundo: que llegan posiciones, que hay disparos y derribos, que termina y vuelve a la sala, y que el espectador no ocupa sitio. *Guía de prueba en clase* (`docs/PRUEBA-EN-CLASE.md`): tablas para anotar la prueba con varios ordenadores reales (conexión, 12 pruebas de partida, FPS de cada equipo y problemas). *Rendimiento*: calidad nueva **Mínima** (resolución al 55 %, sin sombras, brillos, cristales ni meteoritos, menús a 30 FPS); si en partida se va por debajo de 25 FPS unos segundos, sale una vez el aviso «El juego va lento en este ordenador» con un botón para activarla; y un **contador de FPS** opcional junto al ping. Probado en el navegador: la prueba de conexión, una invitada unida solo por reenvío (25 ms · Reenviada) y el paso a calidad mínima, sin errores; falta la prueba con ordenadores reales. |
| «Ahora haz el bloque 4» y «Sí, adelante» (14 de diciembre) | **Arreglos y pulido.** *Anfitrión en segundo plano*: los navegadores frenan los relojes de una pestaña que no se ve (como mucho una vez por segundo), y como la partida corre en el navegador del anfitrión, si cambiaba de pestaña iba a tirones para todos. Ahora el reloj de la partida y el latido van en un *worker* (`public/ticker.js`), un hilo aparte que el navegador no frena así; en Node (las pruebas) se usa el reloj normal. En la sala, el anfitrión ve «Eres el anfitrión: la partida corre en tu navegador…». *Accesibilidad*: el modo daltónico cambia también los colores de los dos equipos (naranja/azul, amarillo/azul o rojo/turquesa según el tipo) en la sala, la clasificación, el marcador, las bases y las banderas; el marcador lleva la letra de cada equipo (R y A) para no depender solo del color. Nuevas opciones de «Mantener / Alternar» para la clasificación, agarrarse y las ruedas de gestos y chat rápido. *Equilibrio de armas*: `npm run equilibrio` juega 60 partidas solo con bots con reloj simulado y saca una tabla por arma; la Medusa se salía (+17 %, 35 % de victorias) y la Anguila se quedaba corta (−12 %), así que se bajó el daño de la Medusa (15 → 13, persigue algo menos) y se subió la Anguila (daño 17 → 18, alcance 26 → 29 m). La distancia entre la mejor y la peor arma bajó de 29 a 18 puntos; tablas en `docs/EQUILIBRIO.md`. Probado en el navegador (aviso del anfitrión, colores daltónicos y letras en el marcador, clasificación alternada, rueda mantenida, reloj del worker a 30 pasos por segundo) y con `npm test`. No se pudo simular una pestaña de verdad en segundo plano en el navegador de prueba: queda para la prueba en clase. |
| «Ahora haz el bloque 5» y «Sí, adelante» (15 de diciembre) | **Documentación al día.** Las conclusiones de la sección 10 son del alumno, así que el agente no las escribe: prepara `docs/GUION-CONCLUSIONES.md`, con los datos reales del proyecto (37 commits, 30 cambios y 16 fallos documentados, 12 pruebas), ejemplos de lo que hizo bien y mal la IA, las preguntas que solo puede contestar el alumno y un guion de exposición de 5 minutos con plan B si falla la red. Se corrige lo que había quedado desfasado: la sección 11 decía que si el anfitrión sale la sala se cierra y que debe tener la pestaña delante, y las dos cosas ya están resueltas (relevo y reloj en un *worker*); ahora separa los límites que siguen siendo ciertos de los ya resueltos. La sección 8 explica `npm test` y `npm run equilibrio`, la 9 pasa a llamarse «Historial de cambios», las fechas del encabezado llegan al 14 de diciembre y hay un índice con enlaces a los otros documentos. Se comprobó que todos los enlaces entre documentos apuntan a archivos que existen. |
| «Quiero que las nuevas habilidades tengan una imagen como las otras» (17 de diciembre, con captura) | Las fotos de Carga explosiva y Escudo son capturas de su modelo 3D hechas por el propio juego; Gancho, Salto corto y Mina no tenían modelo y salía un icono plano. Se crearon los tres modelos en código (garfio de tres garras con su cable, portal con un rayo que lo atraviesa y mina de metal con púas y luces), con el mismo fondo y un halo de color como la Carga. El primer intento del gancho no se entendía y la mina parecía una mancha lisa: el agente lo vio al ampliar las fotos y rehízo las dos. |
| «Quita la habilidad de salto corto, no le encuentro sentido» (17 de diciembre) | Se quita del todo: de la Taquilla, del pase (era la recompensa del nivel 5, que sigue dando el traje de Reptil), de los bots y del permiso especial que tenía el anfitrión para dejar pasar el teletransporte. Quedan cuatro habilidades: Carga explosiva, Escudo, Gancho y Mina. Quien la tuviera puesta pasa a llevar la Carga explosiva; hay una prueba que lo comprueba. |
| «Haz el README con capturas, enlace al juego, categoría, público y requisitos mínimos» (18 de diciembre) | README nuevo en la portada del repositorio: enlace al juego, ficha (categoría, público, jugadores, precio), modos, mapas, armas, habilidades, progreso, accesibilidad, controles, requisitos mínimos y recomendados, cómo funciona y cómo ejecutarlo. Seis capturas nuevas en 1280×720 en `docs/capturas/readme`, sacadas de una partida grabada. Incluye un aviso para el móvil: hay que escribir la dirección en la barra del navegador, porque Google todavía no tiene el juego en sus búsquedas. |
| «Sí, prepárala» (18 de diciembre), para que Google encuentre la web | La página tenía solo el título «Gravedad Cero» y ningún icono, por eso Google enseñaba un círculo en blanco. Ahora tiene título y descripción, icono con el astronauta (también para añadirla a la pantalla de inicio del móvil), imagen y texto para cuando se comparte el enlace, la ficha de videojuego que entiende Google (gratis, multijugador, en el navegador), `robots.txt` y `sitemap.xml`. Google tarda días en añadir una web nueva; para acelerarlo hay que darla de alta en Google Search Console con la cuenta del alumno. |
| «Sí, arréglalo» (18 de diciembre): en el móvil, los botones de girar tapaban el de Gestos | **Arreglo de los controles táctiles.** Girar, Gestos, Chat y Recargar van ahora en una fila arriba del grupo de botones, y Chat ya no se sale por encima. En móvil de pie, los botones y la palanca suben para no tapar el combustible, y en pantallas bajas (iPhone SE) se hacen un poco más pequeños. El diseño de móvil de pie ya no se aplica a un móvil tumbado estrecho. Comprobado con un script que mide si algún botón se cruza con otro o con el panel de armas, el radar, la ayuda o la vida, en ocho tamaños de 568×320 a 932×430, de pie y tumbado. |
| «Ve al juego en formato móvil y arregla todas las vistas… el buscador del navegador molesta mucho» y «los paneles más pequeños» (18 de diciembre, con captura del iPhone) | **Versión para móvil.** El móvil tumbado entraba en el diseño de pantalla estrecha y todo salía apilado y tapado. Ahora tiene su propio diseño: en Jugar, Taquilla, Pase, Perfil, Ajustes, sala privada y resultados, los paneles van estrechos a los lados y el personaje queda en el centro. El móvil de pie también se ha repasado: pestañas sin iconos para que quepan, Taquilla con 4 casillas por fila, y resultados y ajustes justo bajo las pestañas. En partida no se montan el reloj, el radar, el arma, «Te dispara» ni los avisos; «Volver a la partida» queda siempre a la vista; en táctil no salen pistas de teclado. **Barra del navegador:** en iPhone una web no puede quitarla, así que el juego se puede instalar como app (manifiesto, iconos y etiquetas de Apple, respetando la muesca) y en Safari sale un aviso con cómo hacerlo; en Android pide pantalla completa al empezar. Además se arregla un hueco que ya existía: en ventanas de 761 a 860 px la sala tapaba el panel del piloto. Comprobado con capturas y con un script que mide choques en 393×660, 393×852, 750×340, 852×393, 768×1024 y 1280×800. |
| «La vista en móvil de taquilla, perfil y pase se ve muy mal… las cajas tienen que ser iguales… joystick de movimiento y de cámara, eliminar chat, gestos y armería… HUD más pequeño… solo en horizontal» (18 de diciembre, con 5 capturas del iPhone) | **Móvil, segunda versión.** Las capturas mostraron que con las barras de Safari al juego le quedan unos 610×260 px, menos de lo probado antes. *Lobby*: todo más pequeño y el personaje libre en el centro; en la Taquilla, casillas y tarjetas iguales (78×95 px todas), con el nombre en dos líneas. Había un fallo mío: el texto de las tarjetas no podía saltar de línea y «Carga explosiva» ensanchaba su tarjeta. Pase, Perfil y Ajustes compactos; en táctil se ocultan las teclas del teclado. *Partida*: joystick de movimiento a la izquierda y joystick de cámara nuevo a la derecha (cuanto más se inclina, más rápido gira); fuera Chat, Gestos y Armería (la Armería sigue en Ajustes); el botón de habilidad dice cuál llevas (Carga, Escudo, Gancho o Mina); botones con forma de píldora donde el texto no cabía. HUD pequeño arriba: radar, vida y combustible a la izquierda, reloj en el centro y arma a la derecha. *Solo horizontal*: en el móvil de pie sale «Gira el móvil». Comprobado con un script que mide choques en 612×260, 700×320 y 852×393, y que el joystick gira la cámara. |
| «Mejora la jugabilidad en móvil; es más difícil el movimiento» (18 de diciembre) | La palanca solo entendía «todo o nada» en cuatro direcciones y el piloto seguía deslizándose al soltar. Ahora es **progresiva en cualquier dirección** (medido: 5,4 m/s a medias, 14,9 a tope), la velocidad sigue a la palanca en vez de acumular inercia y medio segundo después de soltar casi se ha parado (1,4 m/s). El **turbo** sale empujando más allá del borde. Se puede **disparar y apuntar con el mismo dedo**, la cámara se endereza antes y hay una ayuda de puntería suave que se quita en Ajustes. Fuera los botones Turbo (tapaba la mira) y los dos de girar. Arreglado un fallo del cambio anterior: el Entrenamiento pedía tocar «Armería», un botón que ya no existía, y no se podía avanzar. El manejo en ordenador no cambia. |
| «Sube todo a sus respectivos GitHub con vídeo de demostración y los cambios del juego en móvil» (18 de diciembre) | Vídeos en `docs/videos`: el juego en el ordenador (1:09) y en el móvil (0:39), enlazados desde el README con dos capturas nuevas. El del móvil está grabado en el navegador a 852×337, con un programa que toca los joysticks y los botones de la pantalla; no es un teléfono real. La lista de la compra tiene su vídeo con dos cuentas en su propio repositorio. |

**Lo que muestran estos cambios sobre trabajar con IA:**
- Los modelos generados por IA no siempre aguantan de cerca: a la distancia de la primera persona, una pieza hecha
  en código se veía mejor que el modelo de TRELLIS.
- El agente también se equivoca al corregir (la cabeza del droide). Lo que funcionó fue pedirle que **comprobara
  visualmente** varias opciones en vez de suponer.
- Con Git, cada arreglo queda en un commit con su explicación, y se puede volver atrás si algo sale mal.

---

## 10. Conclusiones ✍️

*Para la exposición, con tus palabras.* Hay un guion con datos reales y preguntas en [GUION-CONCLUSIONES.md](GUION-CONCLUSIONES.md).
- Qué ha hecho bien el agente y en qué se ha equivocado.
- Cuánto tiempo crees que habrías tardado sin IA.
- Qué harías diferente la próxima vez (por ejemplo, Git desde el primer día y un MVP más pequeño antes de añadir mapas).


---

## 11. Límites conocidos

Lo que sigue siendo cierto hoy (14 de diciembre). Varios límites de la primera versión ya están resueltos: se explican al final.

- **Sin servidor propio, el anfitrión es un jugador.** La partida (reglas, bots y proyectiles) corre en el navegador de
  quien crea la sala. Si su ordenador es lento, la partida va peor para todos.
- **Hace falta el servidor público de PeerJS** para que los navegadores se encuentren. Es gratuito y no lo controlamos:
  si un día no funciona, no se pueden crear ni unir salas (el Entrenamiento sí funciona, porque no se conecta con nadie).
- **Servidor de reenvío (TURN) con límite.** En redes que bloquean la conexión directa (colegio, empresa, datos móviles)
  la partida pasa por el TURN de Metered, en plan gratuito de 500 MB al mes y sin tarjeta. Si se acaban, deja de
  funcionar hasta el mes siguiente (no cobra nada). En Ajustes > Red se puede comprobar qué tipo de conexión deja la red.
- **Trampas.** La experiencia la calcula el anfitrión y la guarda cada jugador. Supabase solo acepta que suba hasta 6000
  por guardado y nunca baje, pero alguien con conocimientos podría trucar algo. Con un servidor propio sería más seguro;
  es el precio de no tenerlo.
- **El equilibrio de armas está medido con bots**, no con personas (ver [EQUILIBRIO.md](EQUILIBRIO.md)).
- **Falta la prueba con varios ordenadores reales** en la red del instituto ([PRUEBA-EN-CLASE.md](PRUEBA-EN-CLASE.md)).

**Límites de la primera versión que ya están resueltos:**

- *«Si el anfitrión sale, la sala se cierra»*: ahora hay **relevo**. Cada segundo el anfitrión manda una copia de la sala
  y, si se va, otro jugador sigue la partida con el mismo marcador.
- *«El anfitrión debe tener la pestaña delante»*: ahora el reloj de la partida va en un *worker* que el navegador no frena
  en segundo plano (bloque 4). Falta comprobarlo con ordenadores reales.
- *«La sala no responde» en redes de colegio*: TURN añadido y, desde el bloque 1, si la conexión directa falla al unirse
  se reintenta sola por el servidor de reenvío.
