# Kerala Ulsavam — 3D Multiplayer Virtual World

A browser-based 3D/2.5D multiplayer festival world built with **Three.js**, **Node.js**, **Express**, **Socket.io**, and **WebRTC**, inspired by a traditional Kerala temple festival (*Ulsavam*).

## Features

- **Kerala Ulsavam 3D Ground:**
  - Multi-tiered **Temple Gopuram** with golden *Kalashams* and *Kodimaram* (flagstaff).
  - Three animated ceremonial **Elephants** adorned with golden *Nettipattam* caparisons and colorful *Muthukkuda* parasols.
  - **Chenda Melam Stage** with animated drummers, pulsing beat rings, and a procedural Web Audio API Chenda Melam synthesizer (mute/unmute + volume control).
  - **Petti Kada** festival stalls (Halwa, Bangles, Chaya & Pazham Pori, Toys & Balloons), **Nilavilakku** flickering oil lamps, serial string lights, swaying coconut palms, and a stepped temple pond (*Kulam*).
- **Multiplayer & Customizable Avatars:**
  - Choose display name, attire (**Kasavu Mundu**, **Kerala Set Saree**, **Pattu Festive**, or **Casual Wear**), accent color, and skin tone.
  - Smooth real-time movement (`WASD` / Arrow keys, `Shift` to run, `Space` to jump, plus mobile virtual touch joystick) and emotes (`1` Namaste, `2` Wave, `3` Cheer), plus toggleable `3D` / `2.5D` camera modes.
- **Social & Communication:**
  - Live **Global** and **Proximity (24m)** text chat with floating chat bubbles above avatars.
  - **WebRTC Push-to-Talk** (`V` key or on-screen button) proximity voice chat with distance-based spatial volume attenuation.
- **Monetization Ready:**
  - 3 in-world 3D sponsor hoardings configured in [ads-config.js](file:///public/js/ads-config.js).
  - Collapsible HTML overlay banner slot (`#ad-banner-slot`) ready for Google AdSense or custom sponsor scripts.

## Local Development

```bash
npm install
npm start
```

Open `http://localhost:3000` in two browser tabs to test real-time multiplayer movement, floating chat bubbles, and proximity features.

## Deployment (Render / Railway / VPS)

- **Start Command:** `npm start` (runs `node server.js`, listening on `process.env.PORT || 3000`).
- **Health Check:** `GET /health`
- **Note for WebRTC Voice:** Browsers require `https://` (automatically provided by Render/Railway) or `http://localhost` for `getUserMedia` microphone access.
