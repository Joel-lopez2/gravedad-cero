# Equilibrio de armas

Medido con `npm run equilibrio`, que juega partidas de «Todos contra todos» solo con bots (dificultad difícil, 8 jugadores,
5 minutos, cambiando de mapa en cada partida) con un reloj simulado, sin navegador. Cuenta los derribos y las muertes
de cada bot según el arma que más ha llevado en la mano.

**Ojo:** son bots contra bots. Miden si un arma es más fuerte en sí, pero no cómo la usa una persona.
Con 60 partidas, una diferencia de menos de un 10 % puede ser solo suerte (la Singularidad salió −7 %, −23 % y −11 % en tres tiradas).

## Antes del ajuste (60 partidas)

| Arma | Partidas | Derribos por partida | Derribos / muertes | Victorias | Respecto a la media |
|---|---|---|---|---|---|
| Medusa | 69 | 20.2 | 1.17 | 35 % | +17 % |
| Escopeta | 48 | 18.3 | 0.99 | 17 % | +6 % |
| Francotirador | 112 | 17.1 | 1.08 | 11 % | -1 % |
| Prisma | 61 | 17.0 | 0.94 | 10 % | -1 % |
| Bláster | 59 | 16.7 | 0.93 | 12 % | -3 % |
| Singularidad | 34 | 16.0 | 0.88 | 6 % | -7 % |
| Anguila | 37 | 15.1 | 0.79 | 3 % | -12 % |

## Cambios

- **Medusa** (se salía por arriba): daño de cada larva de 15 a 13 y persiguen un poco menos (giro de 0,9 a 0,8).
- **Anguila** (se quedaba corta): daño de 17 a 18 y alcance del rayo de 26 a 29 m (los bots la usan hasta 27 m).

## Después del ajuste (60 partidas)

| Arma | Partidas | Derribos por partida | Derribos / muertes | Victorias | Respecto a la media |
|---|---|---|---|---|---|
| Escopeta | 52 | 17.7 | 0.98 | 10 % | +7 % |
| Medusa | 62 | 17.5 | 1.03 | 16 % | +7 % |
| Francotirador | 106 | 17.1 | 1.12 | 18 % | +4 % |
| Bláster | 76 | 16.6 | 0.98 | 20 % | +1 % |
| Prisma | 50 | 15.9 | 0.94 | 10 % | -3 % |
| Anguila | 36 | 15.8 | 0.94 | 8 % | -4 % |
| Singularidad | 38 | 14.6 | 0.83 | 8 % | -11 % |

La distancia entre la mejor y la peor arma baja de 29 a 18 puntos, y ninguna gana más del 20 % de las partidas.
