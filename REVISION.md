# Revisión de Gravedad Cero — errores encontrados

Revisión completa jugando en el navegador (escritorio 1600×900 y móvil 375×812) y con el servidor.
Sin errores de JavaScript en ninguna pantalla ni en el servidor durante la revisión.

## Gráficos y texturas

1. **Cuadrícula de «gofre» en personajes y estación.** El relieve fino (textura de detalle) está demasiado marcado desde el rediseño: en el casco y la mochila de los personajes, en los tubos de la estación (Chatarrería) y en las mesetas de Marte se ve una rejilla de cuadraditos repetida. Prioridad alta.
2. **Rocas flotantes casi negras** en Base lunar y Planeta alienígena: se ven como siluetas sin detalle. Les falta luz o color.
3. **Cuadrados flotando cerca de la cámara** (sobre todo en Anillo de gas): el polvo de fondo usa puntos cuadrados sin textura y de cerca se ven como cuadrados beige.
4. **Trozos grandes del Anillo de gas con caras planas muy visibles**: el trozo central parece de pocos polígonos.
5. **Paneles solares de la Chatarrería**: negro liso, sin celdas ni reflejo.
6. **Planeta gigante del alienígena demasiado cerca**: ocupa medio cielo y corta el horizonte.
7. **Miniatura del «Piloto» en la Taquilla casi negra**: el visor oscuro no se distingue.

## Fallos (bugs)

8. **El fondo del menú cambia según el último mapa jugado**: al volver al lobby desde la Luna se ve la Tierra en vez del planeta de siempre.
9. **Los nombres de los rivales no cambian de color** si cambias el modo daltónico en mitad de la partida (se quedan con el color anterior hasta reaparecer el rival).
10. **En el Anillo de gas, la zona del Rey de la colina y las bases de bandera no giran con el anillo**: una roca puede pasar por encima de la zona o de una base.
11. **No pude ver la pantalla de resultados en esta pasada** (dura 10 s y se me escapó); el podio sí se probó antes.

## Interfaz

12. **Taquilla y Ajustes siguen con el estilo antiguo** (esquinas redondeadas): no encajan con el nuevo estilo de placas biseladas del menú.
13. **Dentro de una sala, el selector de mapas queda abajo** y hay que desplazar el panel para verlo.

## Móvil

14. **Pantalla de carga**: el título y los textos se salen por la derecha.
15. **Menú**: las pestañas se cortan («Ajuste…»), los paneles se montan unos encima de otros y el botón «Crear sala» tapa el panel del piloto.
16. **No hay controles táctiles**: en el móvil no se puede jugar (solo teclado y ratón).

## Jugabilidad (observaciones)

17. En la Base lunar los bots tardaron casi 2 minutos en llegar a 5 derribos: con el suelo, se encuentran menos.
18. El servidor se fía de la posición que manda cada jugador (sin comprobación): no es un problema entre amigos, pero permitiría trampas en partidas públicas.

---

## Estado tras los arreglos

| # | Estado |
|---|---|
| 1 Rejilla en personajes/estación | Arreglado: relieve más grande y suave (personajes, chapa, casco de la estación, rocas) |
| 2 Rocas casi negras | Arreglado: colores más claros y luz del cielo |
| 3 Cuadrados flotando | Arreglado: el polvo usa motas redondas y suaves |
| 4 Caras planas del Anillo | Arreglado: sombreado suave (también en las rocas de los planetas) |
| 5 Paneles solares negros | Arreglado: azules con rejilla de células |
| 6 Planeta alienígena muy cerca | Arreglado: más lejos y más pequeño |
| 7 Miniatura del Piloto negra | Mejorado: luz de relleno al fotografiar (sigue siendo un traje oscuro) |
| 8 Fondo del menú cambia | Arreglado: el menú siempre muestra el cielo de siempre |
| 9 Color de los rivales al cambiar daltonismo | Arreglado: los nombres se rehacen con el color nuevo |
| 10 Zona y bases del Anillo | Arreglado: van dentro de las divisiones vacías del anillo; ninguna roca las toca en una vuelta completa |
| 11 Resultados | Revisado: se muestran bien (con animación de entrada) |
| 12 Taquilla y Ajustes | Arreglado: mismo estilo de placas biseladas |
| 13 Mapas al fondo de la sala | Arreglado: van justo debajo de los jugadores |
| 14 Carga en móvil | Arreglado: el título y los textos caben |
| 15 Menú en móvil | Arreglado: una sola columna que se desplaza, pestañas que caben y botón fijo abajo |
| 16 Controles táctiles | Hecho: palanca para moverse, arrastrar para mirar y botones (disparar, apuntar, subir, bajar, turbo, agarrar, carga, recargar, girar) |
| 17 Bots lentos en la Luna | Sin cambios: es el ritmo del mapa (se encuentran menos con el suelo) |
| 18 Trampas de movimiento | Arreglado: el servidor ignora movimientos imposibles (más de 75 u/s) y devuelve al jugador a su sitio; los portales se permiten |

Fallo nuevo encontrado y arreglado al revisar: las miniaturas de la Taquilla salían ampliadas si se generaban con la ventana en vertical (móvil).
