# Guion para las conclusiones y la exposición

Este documento **no son las conclusiones**: es una ayuda para que las escribas tú, con tus palabras, en la sección 10 de
[DOCUMENTACION.md](DOCUMENTACION.md). Tiene datos reales del proyecto y preguntas para responder.
Lo que va en cursiva y con ✍️ solo lo puedes contestar tú.

## Datos del proyecto

| Dato | Valor |
|---|---|
| Fechas | Del 24 de noviembre al 17 de diciembre de 2026 |
| Versión publicada | <https://gravedad-cero.vercel.app> (Vercel, se publica sola con cada cambio) |
| Commits en GitHub | 40 a 17 de diciembre (desde el 26 de noviembre, cuando se creó el repositorio) |
| Código del juego | Unas 8.000 líneas solo en los tres archivos principales (`main.js`, `host.js`, `shared.js`) |
| Cambios documentados | 32 filas en la tabla de la sección 9, cada una con el prompt que la pidió |
| Fallos documentados | 16 en la tabla de la sección 6, cada uno con cómo se detectó y cómo se arregló |
| Pruebas automáticas | 12 (`npm test`), más la simulación de equilibrio de armas (`npm run equilibrio`) |
| Modos y mapas | 5 modos (todos contra todos, equipos, bandera, carrera de armas, oleadas) y varios mapas con rasgos propios |

## 1. Qué hizo bien el agente

Ejemplos para elegir (no hace falta decirlos todos):

- **Cambios grandes de arquitectura sin romper el juego.** El juego empezó con un servidor Node y se pasó a PeerJS:
  ahora el anfitrión es el navegador de quien crea la sala, y no hace falta pagar un servidor.
- **Probar lo que hacía.** Abría el juego en el navegador, jugaba con dos pestañas y miraba capturas antes de decir que algo funcionaba.
- **Medir en vez de adivinar.** Pruebas automáticas que simulan partidas enteras en segundos, y 60 partidas de bots para
  ver qué arma estaba desequilibrada (la Medusa ganaba el 35 % de las partidas).
- **Proponer antes de hacer.** Cuando se le pidió, presentaba los bloques de mejoras y esperaba el visto bueno.
- **Documentar cada cambio** con el prompt que lo pidió.

✍️ *¿Qué es lo que más te sorprendió que hiciera bien?*

## 2. En qué se equivocó y qué tuviste que corregir tú

Fallos reales en los que **tú** te diste cuenta (sección 6):

- El bláster hecho con TRELLIS eran **dos pistolas cruzadas**. Lo viste en una captura.
- La **cámara giraba sola**. Lo notaste jugando.
- **Cristales flotando** en el aire después de cambiar las rocas.
- El agente **giró mal una cabeza** al intentar arreglarla.
- En otro ordenador salía **«La sala no responde»**: la red no dejaba conectar directo y hubo que añadir un servidor de reenvío (TURN).
- La **repetición del último derribo** salía mal encuadrada.

Fallos que encontró el propio agente: el carácter invisible que metió un script suyo, las mesetas de Marte negras
(un modelo sin normales), las cabezas que miraban hacia atrás.

✍️ *¿Qué fallo te costó más que el agente entendiera? ¿Cómo se lo explicaste al final (captura, describirlo, otra forma)?*

## 3. Cómo cambió tu forma de pedirle cosas

- Al principio describías con palabras; luego mandabas **capturas** con el fallo.
- Pasaste de «hazlo» a **«propónmelo y dime antes qué cambias»**.
- Pediste que **jugara y probara** él mismo.
- Agrupaste las mejoras en **bloques** (red, jugabilidad, motivos para volver, pulido, documentación).

✍️ *¿Qué prompt tuviste que repetir o reescribir? (también falta en la sección 6)*

## 4. Preguntas que solo puedes contestar tú

- ✍️ *¿Cuánto habrías tardado sin IA? ¿Lo habrías podido hacer?*
- ✍️ *¿Qué partes entiendes bien del código y cuáles no? (es una pregunta que el profesor puede hacer)*
- ✍️ *¿Qué harías diferente la próxima vez? Ideas: Git desde el primer día, un juego más pequeño antes de añadir mapas,
  probar antes con varios ordenadores reales.*
- ✍️ *¿Qué has aprendido sobre trabajar con agentes de IA? ¿En qué no te fiarías de ellos?*
- ✍️ *¿Qué resultado dio la prueba en clase ([PRUEBA-EN-CLASE.md](PRUEBA-EN-CLASE.md))?*

## Guion de exposición (unos 5 minutos)

| Tiempo | Qué contar | Qué enseñar |
|---|---|---|
| 0:00 – 0:30 | Qué es Gravedad Cero en una frase (sección 1) | La pantalla de inicio |
| 0:30 – 2:00 | Demostración: crear sala, que un compañero se una con el código, una partida corta | El juego en el proyector, con alguien jugando desde otro ordenador |
| 2:00 – 3:00 | Cómo se hizo con IA: herramientas (sección 2), cómo se le pedían las cosas y el método de bloques | La tabla de cambios de la sección 9 |
| 3:00 – 4:00 | Dos o tres fallos reales y cómo se arreglaron | Las capturas de `docs/capturas` |
| 4:00 – 5:00 | Tus conclusiones (sección 10) | — |

Plan B por si falla la red del instituto: el **Entrenamiento** funciona en un solo ordenador sin conectarse con nadie (pero no tiene bots).
Una sala privada con bots sí necesita llegar al servidor de salas (PeerJS), aunque juegues solo.
Antes de la exposición, pasar **Ajustes > Red > Probar mi conexión** en el ordenador del proyector.
