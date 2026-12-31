# NEXORA PARTY

**PLAY TOGETHER. ANYWHERE.**

Plataforma de videojuegos multijugador web donde una pantalla principal actúa como consola y los smartphones de los participantes se transforman automáticamente en controles individuales a través del navegador (sin instalar apps nativas).

---

## Características principales

- **30 juegos multijugador completos y funcionales** divididos en 7 categorías: Carreras, Deportes, Acción y Arcade, Trivia y Conocimiento, Dibujo y Creatividad, Música y Ritmo, y Estrategia/Cooperación.
- **Salas privadas en tiempo real**: Códigos aleatorios criptográficos de 6 caracteres + QR dinámico con detección automática de IP LAN para escanear desde teléfonos en el mismo Wi-Fi.
- **Controles móviles adaptativos**: Cambian automáticamente según el juego (joystick 360°, acelerador/freno/drift, pads deportivos, opciones de trivia, lienzo táctil de dibujo, cuadrícula pixel art, 4 carriles rítmicos, batería virtual, consola de escape y desactivación).
- **Sensores y hápticos**: Integración transparente con `DeviceOrientation`, `DeviceMotion`, `Vibration API` y `Screen Wake Lock` con detección de capacidades y respaldo táctil completo.
- **Motor de audio centralizado**: Sintetizador Web Audio API original y libre de derechos (música de menú, SFX por evento, notas rítmicas, batería virtual y melodías de Music Quiz).
- **Simulador de 4 jugadores integrado (`/simulator`)**: Permite probar cualquier juego con 1 a 4 smartphones virtuales desde un solo navegador.
- **Donaciones con Mercado Pago**: Botón y modal integrado con QR de pago, Alias/CVU copiables y enlace directo configurable en `.env`.
- **Idiomas y accesibilidad**: Español e Inglés (`es` / `en`), volumen/silencio, pantalla completa, reducción de animaciones, contraste reforzado y tamaño de controles ajustable.

---

## Instalación y ejecución local

### Requisitos
- **Node.js** 20+ (probado con Node `v26.15.1`)
- **npm**

### 1. Instalar dependencias
```bash
npm install
```

### 2. Configurar variables de entorno (incluye Mercado Pago)
Copia `.env.example` a `.env` y ajusta tus datos reales de Mercado Pago:
```env
PORT=3001
HOST=0.0.0.0
PUBLIC_BASE_URL=

VITE_MERCADOPAGO_ENABLED=true
VITE_MERCADOPAGO_RECIPIENT=Tu Nombre o Marca
VITE_MERCADOPAGO_ALIAS=tu.alias.mp
VITE_MERCADOPAGO_CVU=
VITE_MERCADOPAGO_LINK=https://link.mercadopago.com.ar/tuenlace
```

### 3. Modo desarrollo (Host + Backend WS)
En dos terminales:
```bash
# Terminal 1: Servidor backend WebSocket + API (puerto 3001)
npm run dev

# Terminal 2: Frontend Vite (puerto 5173)
npm run dev:client
```
Abre `http://localhost:5173` en la pantalla principal (o `http://<TU_IP_LAN>:5173` en los teléfonos).

### 4. Modo producción (un solo puerto)
```bash
npm run build
npm start
```
Luego abre `http://localhost:3001` en la pantalla principal. El QR apuntará automáticamente a `http://<TU_IP_LAN>:3001/join/<CODIGO>` para que los teléfonos en tu red Wi-Fi se unan al instante.

---

## Arquitectura del proyecto

```
src/
├── shared/
│   ├── types.ts                 # Modelos de sala, jugador, juegos, resultados
│   ├── protocol.ts              # Validación estricta y tipos WebSocket
│   ├── localization.ts          # Diccionarios i18n (es / en)
│   ├── donationConfig.ts        # Configuración de Mercado Pago
│   └── game-catalog/            # Catálogo completo de 30 títulos
├── server/
│   ├── party-core.ts            # Servidor HTTP + WS, rate limit, LAN IP, static SPA
│   ├── room-manager.ts          # Salas, códigos criptográficos, reconexión, expulsión
│   ├── player-manager.ts        # Jugadores, slots, tokens de sesión, colores
│   ├── score-manager.ts         # Puntuación autoritativa (anti-trampas)
│   ├── game-engine.ts           # Base de loop autoritativo y snapshots
│   ├── game-registry.ts         # Registro de los 30 motores de juego
│   └── games/                   # Motores independientes por categoría
└── client/
    ├── multiplayer-network/     # Cliente WS con reconexión y latencia
    ├── audio-manager/           # Sintetizador Web Audio centralizado
    ├── sensor-manager/          # Sensores, permisos iOS, hápticos y Wake Lock
    ├── controller-system/       # Mandos móviles dinámicos por juego
    ├── game-renderer/           # Renderers Canvas y UI de los 30 juegos
    ├── components/              # Logo, portadas SVG, diálogos nativos, Mercado Pago
    └── pages/                   # HostApp, MobileControllerApp, SimulatorApp
```

---

## Protocolo de comunicación (WebSockets)

- **Endpoint**: `ws://<host>/ws`
- **Autoridad del servidor**: El servidor valida toda entrada (`parseClientMessage`), aplica límite de frecuencia (`90 msg/s`), calcula física, rondas, tiempos y puntuaciones en `ScoreManager`. Ningún cliente móvil puede alterar puntajes directamente.
- **Reconexión**: Cada jugador recibe un `sessionToken` guardado en `sessionStorage`. Si la conexión cae, el teléfono envía `player_reconnect` y recupera su asiento y puntuación.

---

## Cómo agregar un nuevo juego

1. Añade la definición en `src/shared/game-catalog/gamesPart2.ts` con su `id`, `controllerLayout`, reglas y tema visual.
2. Implementa la clase de servidor extendiendo `BaseGameSession` en `src/server/games/`.
3. Registra el `gameId` en `src/server/game-registry.ts`.
4. Añade el renderizado visual en `src/client/game-renderer/`.

---

## Despliegue en GitHub Pages (sin servidor local)

NEXORA PARTY funciona como una **aplicación web estática 100% compatible con GitHub Pages**:
- La pantalla principal corre la sala y los 30 motores de juego directamente en el navegador anfitrión.
- Los smartphones se conectan mediante **WebRTC DataChannels (PeerJS + Google STUN)** escaneando el QR (`# /join/<CODIGO>`) sin necesidad de levantar un servidor Node local.
- El simulador de 4 jugadores (`#/simulator`) funciona instantáneamente vía `BroadcastChannel`.
- **Limitación documentada del tier gratuito de señalización P2P**: utiliza el servidor público gratuito de señalización de PeerJS (`0.peerjs.com`) y servidores STUN públicos; redes corporativas con NAT simétrico estricto sin TURN podrían requerir un relay TURN propio.

### Publicación automática
El flujo `.github/workflows/deploy.yml` ejecuta `typecheck`, `vitest` y `vite build` en cada push a `main` y publica `dist/client` en GitHub Pages.

---

## Solución de errores frecuentes

- **Los teléfonos no cargan el QR en Wi-Fi local**: Verifica que el firewall de Windows permita conexiones entrantes en el puerto `3001` (o `5173` en dev) y que PC y smartphones estén en la misma red Wi-Fi.
- **Sensores de inclinación no responden en iOS**: Toca el botón *Activar sensores* en el móvil para conceder el permiso de Safari; si se deniega, el mando táctil sigue funcionando sin bloqueos.
- **No se escucha audio al abrir**: Los navegadores bloquean el audio automático hasta el primer toque o clic; el motor de audio se desbloquea automáticamente con la primera interacción.
