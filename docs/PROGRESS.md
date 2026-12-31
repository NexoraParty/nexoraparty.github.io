# Registro de Avance y QA — NEXORA PARTY

## Estado del Catálogo (30 / 30 juegos implementados)

### A. Carreras
1. **Party Racing** (`party-racing`) — Completo (física 2D, 3 vueltas, checkpoints, boost pads, volante/inclinación).
2. **Kart Chaos** (`kart-chaos`) — Completo (cajas de ítems: boost, escudo, PEM).
3. **Obstacle Rush** (`obstacle-rush`) — Completo (3 carriles, saltos, rampas, estrellas, vidas).
4. **Neon Drift** (`neon-drift`) — Completo (multiplicador por ángulo/duración de derrape).

### B. Deportes
5. **Pixel Soccer** (`pixel-soccer`) — Completo (física de balón, equipos, IA portero en 1P, goles).
6. **Basket Clash** (`basket-clash`) — Completo (tiro cargado con sweet-spot, robo/bloqueo, aro móvil).
7. **Mini Tennis** (`mini-tennis`) — Completo (raquetas, efecto angular, aceleración por peloteo, IA en 1P).
8. **Volley Party** (`volley-party`) — Completo (gravedad, red central, remate, IA en 1P).

### C. Acción y Arcade
9. **Mini Arena** (`mini-arena`) — Completo (pilares, orbes de vida, disparo, dash, escudo, bot en 1P).
10. **Last Platform** (`last-platform`) — Completo (baldosas hexagonales colapsables, salto, empujón).
11. **Space Clash** (`space-clash`) — Completo (naves zero-G, láseres, asteroides dorados).
12. **Dodge Masters** (`dodge-masters`) — Completo (oleadas de proyectiles, estrellas, dash, 3 vidas).

### D. Trivia y Conocimiento
13. **Quiz Battle** (`quiz-battle`) — Completo (8 rondas, bono de velocidad, penalización por error).
14. **True or False** (`true-or-false`) — Completo (10 afirmaciones, racha multiplicadora).
15. **Guess the Word** (`guess-the-word`) — Completo (pistas progresivas, letras reveladas, texto normalizado).
16. **Flag Masters** (`flag-masters`) — Completo (banderas vectoriales SVG offline, 4 opciones).
17. **Movie Challenge** (`movie-challenge`) — Completo (8 rondas temáticas de cine).
18. **Music Quiz** (`music-quiz`) — Completo (melodías Web Audio originales con BPM/género).

### E. Dibujo y Creatividad
19. **Draw & Guess** (`draw-and-guess`) — Completo (streaming de trazos en tiempo real + adivinanza).
20. **Pixel Party** (`pixel-party`) — Completo (matriz 8x8 en vivo evaluada por coincidencia exacta).
21. **Doodle Race** (`doodle-race`) — Completo (trazos guiados por checkpoints geométricos).
22. **Color Clash** (`color-clash`) — Completo (desafíos Stroop tinta vs palabra).

### F. Música y Ritmo
23. **Beat Battle** (`beat-battle`) — Completo (4 carriles sincronizados a ~115 BPM, combos).
24. **Rhythm Rush** (`rhythm-rush`) — Completo (secuencias audio-visuales para repetir).
25. **Drum Party** (`drum-party`) — Completo (batería virtual kick/snare/hihat/crash con groove co-op).

### G. Estrategia, Lógica y Cooperación
26. **Tower Builders** (`tower-builders`) — Completo (bloques oscilantes con recorte de salientes).
27. **Mystery Room** (`mystery-room`) — Completo (3 candados con pistas repartidas entre smartphones).
28. **Memory Battle** (`memory-battle`) — Completo (6 rondas de memoria lumínica 3-8 pasos).
29. **Bomb Squad** (`bomb-squad`) — Completo (4 módulos: cables, PIN, switch, frecuencia + 3 strikes).
30. **Team Puzzle** (`team-puzzle`) — Completo (circuito de conductos 4x4 cooperativo).

---

## Pruebas realizadas y limitaciones conocidas

- Suite automatizada Vitest (`tests/nexora-party.test.ts`): verifica catálogo de 30 juegos, validación/seguridad del protocolo, flujo de sala de 1 a 4 jugadores, rechazo de 5.º jugador, reconexión por `sessionToken`, expulsión, cambio de juego y arranque + envío de entradas en los 30 títulos.
- Limitación conocida de red local: En Windows puede requerirse permitir el puerto `3001` en el Firewall para que smartphones externos en Wi-Fi accedan a la IP LAN.
