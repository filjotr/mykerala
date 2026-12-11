const path = require('path');
const os = require('os');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;
const WORLD_BOUND_X = 160;
const WORLD_BOUND_Z = 250;
const PROXIMITY_RADIUS = 24;
const MAX_CHAT_HISTORY = 30;

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// Serve Three.js core & JSM addons locally from node_modules
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three', 'build')));
app.use('/vendor/three-jsm', express.static(path.join(__dirname, 'node_modules', 'three', 'examples', 'jsm')));

// Healthcheck endpoint for Render / Railway / uptime monitors
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    game: 'Kerala Ulsavam Virtual World',
    playersOnline: players.size,
    uptimeSeconds: Math.floor(process.uptime())
  });
});

// In-memory multiplayer state
const players = new Map();
const globalChatHistory = [];

const VALID_OUTFITS = new Set([
  'kasavu_mundu', 'veshti_angavastram', 'pattu_mundu', 'lungi_tee',
  'kathakali', 'theyyam', 'casual_men',
  'set_saree', 'pattu_pavada', 'silk_saree', 'churidar',
  'mohiniyattam', 'thiruvathira', 'casual_women'
]);
const VALID_SKIN_TONES = new Set([
  '#fde2c8', '#f3c6a5', '#e0a984', '#c6865c',
  '#a96c45', '#8d5524', '#6d3f1d', '#4b2b15'
]);
const VALID_HAIR = new Set(['short', 'long', 'braid', 'kudumi', 'bun', 'cap']);
const VALID_ACCESSORIES = new Set([
  'thilakam', 'mulla_poo', 'jimikki', 'mango_mala', 'vala',
  'oddiyanam', 'nettipattam_crown', 'thorthu', 'sunglasses', 'garland'
]);
const VALID_EMOTES = new Set([
  'namaste', 'wave', 'chenda', 'thiruvathira', 'kathakali', 'thumbsup'
]);
const DEFAULT_NAMES = ['Vasu', 'Unni', 'Meera', 'Arjun', 'Lakshmi', 'Kichu', 'Devika', 'Sree'];

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function sanitizeText(str, maxLen) {
  if (typeof str !== 'string') return '';
  return str.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeColor(hex, fallback = '#d97706') {
  if (typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex)) {
    return hex;
  }
  return fallback;
}

function sanitizeAvatar(raw = {}) {
  const outfit = VALID_OUTFITS.has(raw.outfit) ? raw.outfit : 'kasavu_mundu';
  const skin = VALID_SKIN_TONES.has(raw.skin) ? raw.skin : '#c6865c';
  const rawColors = raw.colors && typeof raw.colors === 'object' ? raw.colors : {};
  const colors = {
    top: sanitizeColor(rawColors.top, '#d97706'),
    base: sanitizeColor(rawColors.base, '#fdf6e9'),
    border: sanitizeColor(rawColors.border, '#eab308')
  };
  const hair = VALID_HAIR.has(raw.hair) ? raw.hair : 'short';
  const hairColor = sanitizeColor(raw.hairColor, '#1a120e');
  const accessories = Array.isArray(raw.accessories)
    ? [...new Set(raw.accessories.filter((a) => VALID_ACCESSORIES.has(a)))].slice(0, 10)
    : [];
  return { outfit, colors, skin, hair, hairColor, accessories };
}

function distanceBetween(a, b) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

io.on('connection', (socket) => {
  socket.on('player-join', (payload = {}) => {
    const autoBase = DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)];
    const autoNum = Math.floor(100 + Math.random() * 900);
    const cleanName = sanitizeText(payload.name, 20) || `${autoBase}_${autoNum}`;
    const avatar = sanitizeAvatar(payload.avatar);

    // Spawn right at the Temple Gopuram entrance gate (clear of Kodimaram & pillars)
    const side = Math.random() > 0.5 ? 1 : -1;
    const spawnX = side * (1.6 + Math.random() * 2.2);
    const spawnZ = -22.0 + (Math.random() - 0.5) * 2.0;

    const playerState = {
      id: socket.id,
      name: cleanName,
      avatar,
      x: Number(spawnX.toFixed(2)),
      y: 0,
      z: Number(spawnZ.toFixed(2)),
      rotY: Math.PI,
      anim: 'idle',
      speaking: false,
      joinedAt: Date.now()
    };

    players.set(socket.id, playerState);

    socket.emit('init-state', {
      selfId: socket.id,
      players: Array.from(players.values()),
      chatHistory: globalChatHistory,
      config: {
        worldBoundX: WORLD_BOUND_X,
        worldBoundZ: WORLD_BOUND_Z,
        proximityRadius: PROXIMITY_RADIUS
      }
    });

    socket.broadcast.emit('player-joined', playerState);

    const joinNotice = {
      id: `sys-${Date.now()}-${socket.id.slice(0, 4)}`,
      senderId: 'system',
      senderName: 'Ulsavam',
      channel: 'system',
      text: `${cleanName} entered the Ulsavam grounds!`,
      timestamp: Date.now()
    };
    io.emit('chat-message', joinNotice);
  });

  socket.on('player-move', (data = {}) => {
    const player = players.get(socket.id);
    if (!player) return;

    const x = Number.isFinite(data.x) ? clamp(data.x, -WORLD_BOUND_X, WORLD_BOUND_X) : player.x;
    const y = Number.isFinite(data.y) ? clamp(data.y, 0, 10) : player.y;
    const z = Number.isFinite(data.z) ? clamp(data.z, -WORLD_BOUND_Z, WORLD_BOUND_Z) : player.z;
    const rotY = Number.isFinite(data.rotY) ? data.rotY : player.rotY;
    const anim = ['idle', 'walk', 'run', 'wave', 'jump'].includes(data.anim) ? data.anim : 'idle';

    player.x = x;
    player.y = y;
    player.z = z;
    player.rotY = rotY;
    player.anim = anim;

    socket.broadcast.emit('player-moved', {
      id: socket.id,
      x,
      y,
      z,
      rotY,
      anim
    });
  });

  socket.on('player-avatar-update', (data = {}) => {
    const player = players.get(socket.id);
    if (!player) return;
    player.avatar = sanitizeAvatar(data.avatar || data);
    socket.broadcast.emit('player-avatar-updated', {
      id: socket.id,
      avatar: player.avatar
    });
  });

  socket.on('player-emote', (data = {}) => {
    const player = players.get(socket.id);
    if (!player) return;
    const emote = VALID_EMOTES.has(data.emote) ? data.emote : 'namaste';
    io.emit('player-emoted', { id: socket.id, emote });
  });

  socket.on('chat-message', (data = {}) => {
    const player = players.get(socket.id);
    if (!player) return;

    const text = sanitizeText(data.text, 220);
    if (!text) return;

    const channel = data.channel === 'proximity' ? 'proximity' : 'global';
    const messagePayload = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderId: socket.id,
      senderName: player.name,
      channel,
      text,
      timestamp: Date.now()
    };

    if (channel === 'global') {
      globalChatHistory.push(messagePayload);
      if (globalChatHistory.length > MAX_CHAT_HISTORY) {
        globalChatHistory.shift();
      }
      io.emit('chat-message', messagePayload);
    } else {
      // Deliver only to players within PROXIMITY_RADIUS
      for (const [targetId, targetPlayer] of players.entries()) {
        if (targetId === socket.id || distanceBetween(player, targetPlayer) <= PROXIMITY_RADIUS) {
          io.to(targetId).emit('chat-message', messagePayload);
        }
      }
    }
  });

  // WebRTC Proximity Voice Chat Signaling
  socket.on('voice-state', (data = {}) => {
    const player = players.get(socket.id);
    if (!player) return;
    player.speaking = Boolean(data.speaking);
    socket.broadcast.emit('player-voice-state', {
      id: socket.id,
      speaking: player.speaking
    });
  });

  socket.on('webrtc-offer', ({ targetId, offer } = {}) => {
    if (!targetId || !offer || !players.has(targetId)) return;
    io.to(targetId).emit('webrtc-offer', { fromId: socket.id, offer });
  });

  socket.on('webrtc-answer', ({ targetId, answer } = {}) => {
    if (!targetId || !answer || !players.has(targetId)) return;
    io.to(targetId).emit('webrtc-answer', { fromId: socket.id, answer });
  });

  socket.on('webrtc-ice-candidate', ({ targetId, candidate } = {}) => {
    if (!targetId || !candidate || !players.has(targetId)) return;
    io.to(targetId).emit('webrtc-ice-candidate', { fromId: socket.id, candidate });
  });

  // GTA Phone: Friends, Direct Private Messages & Voice Call Signaling
  socket.on('friend-request', ({ targetId } = {}) => {
    const sender = players.get(socket.id);
    if (!sender || !targetId || targetId === socket.id || !players.has(targetId)) return;
    io.to(targetId).emit('friend-request', { fromId: socket.id, fromName: sender.name });
  });

  socket.on('friend-accept', ({ targetId } = {}) => {
    const sender = players.get(socket.id);
    const target = players.get(targetId);
    if (!sender || !target) return;
    io.to(targetId).emit('friend-accepted', { id: socket.id, name: sender.name });
    socket.emit('friend-accepted', { id: targetId, name: target.name });
  });

  socket.on('direct-message', ({ targetId, text } = {}) => {
    const sender = players.get(socket.id);
    const clean = sanitizeText(text, 220);
    if (!sender || !clean || !targetId || !players.has(targetId)) return;
    const payload = {
      id: `dm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fromId: socket.id,
      fromName: sender.name,
      toId: targetId,
      text: clean,
      timestamp: Date.now()
    };
    io.to(targetId).emit('direct-message', payload);
    socket.emit('direct-message', payload);
  });

  socket.on('call-invite', ({ targetId } = {}) => {
    const caller = players.get(socket.id);
    if (!caller || !targetId || targetId === socket.id || !players.has(targetId)) return;
    io.to(targetId).emit('call-incoming', { fromId: socket.id, fromName: caller.name });
  });

  socket.on('call-accept', ({ targetId } = {}) => {
    const receiver = players.get(socket.id);
    if (!receiver || !targetId || !players.has(targetId)) return;
    io.to(targetId).emit('call-accepted', { fromId: socket.id, fromName: receiver.name });
  });

  socket.on('call-reject', ({ targetId } = {}) => {
    if (!targetId || !players.has(targetId)) return;
    io.to(targetId).emit('call-rejected', { fromId: socket.id });
  });

  socket.on('call-hangup', ({ targetId } = {}) => {
    if (!targetId || !players.has(targetId)) return;
    io.to(targetId).emit('call-ended', { fromId: socket.id });
  });

  socket.on('disconnect', () => {
    const player = players.get(socket.id);
    if (player) {
      players.delete(socket.id);
      io.emit('player-left', { id: socket.id });
      io.emit('chat-message', {
        id: `sys-${Date.now()}-${socket.id.slice(0, 4)}`,
        senderId: 'system',
        senderName: 'Ulsavam',
        channel: 'system',
        text: `${player.name} left the festival.`,
        timestamp: Date.now()
      });
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Kerala Ulsavam server running on http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`Mobile / LAN access: http://${net.address}:${PORT}`);
      }
    }
  }
});
