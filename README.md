# Gravedad Cero

Shooter multijugador en 3D en el que no hay suelo ni gravedad. Cada jugador lleva una mochila propulsora y vuela entre
asteroides, estaciones y planetas. Gana el primero que llega al número de derribos o el equipo que cumple el objetivo
de su modo.

**Jugar ahora: <https://gravedad-cero.vercel.app>**

Se juega en el navegador, sin instalar nada y sin crear una cuenta.

![Menú principal de Gravedad Cero](docs/capturas/readme/01-menu.jpg)

> **Si lo abres desde el móvil**, escribe la dirección en la barra de direcciones del navegador, no en el buscador de
> Google. El juego es nuevo y Google todavía no lo tiene en sus resultados, así que una búsqueda no lo encuentra.

## Vídeos de demostración

Pulsa una imagen para ver el vídeo.

| En el ordenador (1:09) | En el móvil (0:39) |
|---|---|
| [![Vídeo del juego en el ordenador](docs/capturas/readme/04-partida.jpg)](docs/videos/demo-ordenador.mp4) | [![Vídeo del juego en el móvil](docs/capturas/readme/07-movil-partida.jpg)](docs/videos/demo-movil.mp4) |
| Taquilla, sala privada con código, partida entre dos navegadores y podio | Taquilla y partida con los dos joysticks, en horizontal |

Proyecto intermodular de DAM en el INS Baix Camp (DevChallenge 3), hecho con agentes de IA del 24 de noviembre al
17 de diciembre de 2026.

---

## Ficha del juego

| | |
|---|---|
| **Categoría** | Acción · shooter multijugador en arena, en tercera o primera persona |
| **Para quién** | Público general a partir de 12 años. Pensado para jugar en clase o con amigos en partidas cortas de 4 a 8 minutos |
| **Violencia** | De dibujos animados: los pilotos explotan en chispas y vuelven a aparecer. No hay sangre |
| **Jugadores** | De 2 a 12 por sala. Los bots rellenan los huecos, así que también se puede jugar solo |
| **Idioma** | Español |
| **Precio** | Gratis, sin anuncios ni compras |
| **Dónde** | Navegador de ordenador, y también de móvil y tableta con controles táctiles |

---

## Qué tiene

### Modos de juego

| Modo | Objetivo |
|---|---|
| **Todos contra todos** | Gana el primero que llega a 15 derribos (en salas privadas se elige entre 5 y 50) |
| **Por equipos** | Equipo Rojo contra equipo Azul |
| **Captura de bandera** | Robar la bandera del otro equipo y llevarla a tu base |
| **Carrera de armas** | Cada derribo te cambia el arma por la siguiente. Gana quien acaba la lista |
| **Oleadas** | Todos juntos contra oleadas de alienígenas, con un jefe al final |

Las partidas **públicas** empiezan solas con una cuenta atrás. En las **salas privadas**, quien crea la sala pasa un
código a sus amigos y elige el mapa, el modo, los bots y su dificultad, los minutos y los derribos.

![Sala privada con el código DEMO7 y dos jugadores](docs/capturas/readme/03-sala-privada.jpg)

### Seis mapas

Cada mapa tiene algo propio: meteoritos, rayos, tormentas de arena, géiseres o portales.

| | | |
|---|---|---|
| ![Asteroides helados](docs/capturas/06-mapa-hielo.jpg) | ![Chatarrería orbital](docs/capturas/04-mapa-chatarreria.jpg) | ![Base lunar](docs/capturas/01-mapa-luna.jpg) |
| Asteroides helados | Chatarrería orbital | Base lunar |
| ![Cañones de Marte](docs/capturas/02-mapa-marte.jpg) | ![Planeta alienígena](docs/capturas/03-mapa-alien.jpg) | ![Anillo de gas](docs/capturas/05-mapa-anillo.jpg) |
| Cañones de Marte | Planeta alienígena | Anillo de gas |

### En partida

![Partida en Asteroides helados con el panel de armas](docs/capturas/readme/04-partida.jpg)

- **Movimiento en 3D de verdad:** subir, bajar, girar sobre ti mismo, agarrarte a una roca e impulsarte desde ella.
  La mochila gasta combustible, que se recarga solo.
- **7 armas:** Bláster, Escopeta, Francotirador y cuatro alienígenas (Medusa, Prisma, Anguila y Singularidad).
  El arma se elige en la Taquilla, y en partida se puede cambiar desde el menú de Esc.
- **4 habilidades** con la tecla V: Carga explosiva, Escudo, Gancho y Mina.
- **Rachas:** cada derribo seguido sube un poco el daño y da escudo.
- **Cápsulas** de vida, escudo y daño doble (se pueden activar en las salas privadas).
- **Radar 3D**, marcador, avisos de derribo, repetición del derribo final y chat rápido con gestos.
- **Bots** con tres niveles de dificultad.

![Partida junto al planeta gigante](docs/capturas/readme/05-partida-planeta.jpg)

### Al acabar

Podio con los tres primeros, informe de la partida y experiencia ganada.

![Podio y pantalla de victoria](docs/capturas/readme/06-victoria.jpg)

### Progreso y personalización

- **Nivel y pase de 20 niveles:** cada nivel desbloquea algo para la Taquilla.
- **Taquilla:** 11 especies (astronautas, alienígenas y robots), accesorios como capa, chistera o corona, trajes,
  aspectos del arma, estelas del turbo y la habilidad.
- **Retos de hoy** y **Entrenamiento** para aprender a moverse sin gravedad en un minuto.
- **Tu progreso se guarda solo.** Al entrar se crea un código de piloto secreto que sirve para recuperarlo en otro
  ordenador. No hace falta ni correo ni contraseña.

![Taquilla con las habilidades](docs/capturas/readme/02-taquilla.jpg)

### Ajustes y accesibilidad

Sensibilidad, campo de visión, teclas reasignables, primera o tercera persona, calidad gráfica (de «Mínima» a «Alta»),
contador de FPS, volúmenes por separado, **colores para daltónicos** con letras R y A en los equipos, opciones de
mantener o pulsar para apuntar y correr, modo **panel táctil** para portátiles y **Ajustes > Red > Probar mi conexión**
para saber si la red deja jugar.

---

## Controles

| Acción | Teclado y ratón |
|---|---|
| Moverse | W A S D (o flechas) |
| Subir / bajar | Espacio / C |
| Acelerón | Mayúsculas |
| Girar sobre ti mismo | Q / E |
| Disparar / apuntar | Clic izquierdo / clic derecho |
| Cambiar de arma | Esc (menú) |
| Habilidad | V |
| Agarrarse a una roca | F |
| Recargar | R |
| Primera o tercera persona | T |
| Clasificación | Tab |
| Gestos / chat rápido | G / B |
| Ver las teclas en pantalla | H |

En móvil y tableta aparecen controles táctiles, y en el móvil se juega siempre en **horizontal**:

| Acción | En el móvil |
|---|---|
| Moverse | Joystick izquierdo: cuanto más lo inclinas, más rápido vas |
| Turbo | Empujar el joystick izquierdo más allá del borde |
| Mirar | Joystick derecho, o arrastrar el dedo por la derecha |
| Disparar | Botón Disparar. Si arrastras el dedo sin soltarlo, también apuntas |
| Lo demás | Botones Apuntar, Subir, Bajar, Agarrar, Recargar y tu habilidad |

![Taquilla en el móvil](docs/capturas/readme/08-movil-taquilla.jpg)

Para jugar a pantalla completa en un iPhone: Safari > Compartir > **Añadir a pantalla de inicio**.

---

## Requisitos mínimos

| | Mínimo | Recomendado |
|---|---|---|
| **Navegador** | Uno actual con **WebGL 2**: Chrome, Edge, Firefox o Safari | Chrome o Edge actualizado |
| **Ordenador** | Gráfica integrada y 4 GB de RAM, con la calidad en «Mínima» | Gráfica integrada reciente o dedicada y 8 GB de RAM |
| **Conexión** | Internet para jugar con otros (el Entrenamiento funciona sin conectarse con nadie) | Wi-Fi o cable estable |
| **Controles** | Teclado y ratón, panel táctil o pantalla táctil | Teclado y ratón |

Referencia medida: en un portátil con AMD Ryzen 5 5500U y gráfica integrada, la partida va a unos **50 FPS a 720p** con
la calidad automática.

Quien crea la sala hace de **anfitrión**: su navegador lleva la partida de todos. Conviene que sea el ordenador más
potente y que no cambie de pestaña durante la partida.

---

## Cómo funciona por dentro

- **Sin servidor de partidas.** Los navegadores se conectan entre sí con **WebRTC (PeerJS)**. El navegador del
  anfitrión aplica las reglas (impactos, vida, derribos y experiencia) y envía la situación de la partida 20 veces
  por segundo. Si el anfitrión se va, otro jugador sigue con el mismo marcador.
- **Redes que bloquean la conexión directa** (colegio, empresa, datos móviles): la partida pasa por un servidor de
  reenvío (TURN de Metered).
- **Progreso en la nube** con **Supabase** (Postgres), mediante tres funciones que no dejan bajar la experiencia ni
  subirla de golpe.
- **Gráficos:** three.js con la base de **ThreeKit** (iluminación, posprocesado y cámara). Los modelos 3D se
  generaron con IA (SDXL y TRELLIS) y la música con ACE-Step. Los efectos de sonido están programados con Web Audio.
- **Publicación:** web estática en **Vercel**. Cada cambio que se sube a `main` se publica solo.

### Estructura

| Carpeta | Qué hay |
|---|---|
| `public/` | El juego: `main.js` (cliente), `host.js` (reglas del anfitrión), `shared.js` (datos comunes), `net.js` (red) |
| `public/assets/` | Modelos 3D, texturas y música |
| `server/` | Servidor local para probar en tu ordenador |
| `supabase/` | Esquema de la base de datos y funciones del progreso |
| `tests/` | Pruebas automáticas |
| `tools/` | Medición del equilibrio de armas con bots |
| `docs/` | Documentación del proyecto y capturas |

---

## Ejecutarlo en local

Hace falta Node.js 20 o posterior.

```powershell
git clone https://github.com/Joel-lopez2/gravedad-cero.git
cd gravedad-cero
npm install
npm start
```

Abre `http://localhost:8090`. Para jugar contra ti mismo, abre varias pestañas.

```powershell
npm test            # 12 pruebas: reglas y una partida con bots en cada modo
npm run equilibrio  # 60 partidas solo con bots para medir las armas (unos 8 minutos)
```

---

## Límites conocidos

- El anfitrión es un jugador: si su ordenador va lento, la partida va peor para todos.
- Para encontrarse, los navegadores usan el servidor público y gratuito de PeerJS. Si un día falla, no se pueden crear
  salas.
- El servidor de reenvío tiene 500 MB al mes en el plan gratuito.
- Como no hay servidor propio, alguien con conocimientos podría hacer trampas con la experiencia.
- El equilibrio de las armas está medido con bots, no con personas.

---

## Documentación

- [Documentación completa del proyecto](docs/DOCUMENTACION.md): herramientas de IA, prompts, problemas y cambios
- [Guía para probarlo en clase](docs/PRUEBA-EN-CLASE.md)
- [Equilibrio de armas](docs/EQUILIBRIO.md)
- [Conversación con el agente](docs/conversacion-con-claude.md)

Autor: Joel López, 2.º DAM, INS Baix Camp.
