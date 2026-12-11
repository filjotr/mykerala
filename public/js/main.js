import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildKeralaUlsavamWorld } from './world.js';
import { createPlayerAvatar } from './avatar.js';
import { FestivalAudioEngine } from './audio.js';
import { ProximityVoiceManager } from './voice.js';
import { HTML_AD_CONFIG } from './ads-config.js';
import { KeralaMapUI } from './minimap.js';
import { WardrobeUI, loadSavedAvatarConfig, saveAvatarConfig, NAME_STORAGE_KEY } from './wardrobe.js';
import { UlsavamPhoneUI } from './phone.js';

// Global Application State
const socket = io();
const audioEngine = new FestivalAudioEngine();

let scene, camera, renderer, composer, bloomPass, world, keralaMap, wardrobeUI, phoneUI;
const recentGlobalMessages = [];
let selfId = null;
let selfPlayer = null; // { id, name, avatar, meshGroup, avatarCtrl, x, y, z, rotY, anim, vy }
const remotePlayers = new Map(); // id -> { ...state, meshGroup, avatarCtrl, targetPos, targetRotY, anim }
const playerLabelElements = new Map(); // id -> { anchor, nameplate, bubbleStack }

let worldBoundX = 156;
let worldBoundZ = 246;
let proximityRadius = 24;
let activeChatChannel = 'global';
let cameraMode = 'eye'; // 'eye' | '3d' | '2.5d'
let cameraYaw = 0; // 0 faces North (-Z, toward Gopuram & Elephants)
let cameraPitch = -0.04;
let orbitDistance = 9.5;
let isDraggingLook = false;
let lastPointerX = 0;
let lastPointerY = 0;
let lookTouchId = null;
let voiceManager = null;

// Input state
const keys = new Set();
const joystickVec = { x: 0, y: 0 };
let isJoined = false;
let wardrobePreviewOpen = false;
let wardrobePreviewYaw = 0;
let lastNetSend = 0;
let lastVoiceSync = 0;

let savedAvatar = loadSavedAvatarConfig();

// DOM Elements
const gameContainer = document.getElementById('game-container');
const worldLabels = document.getElementById('world-labels');
const lobbyOverlay = document.getElementById('lobby-overlay');
const lobbyForm = document.getElementById('lobby-form');
const nameInput = document.getElementById('player-name-input');
const lobbyAudioOpt = document.getElementById('lobby-audio-opt');

const hudTop = document.getElementById('hud-top');
const zoneIndicator = document.getElementById('zone-indicator');
const onlineCountEl = document.getElementById('online-count');
const nearbyCountEl = document.getElementById('nearby-count');

const btnAudioToggle = document.getElementById('btn-audio-toggle');
const audioBtnLabel = document.getElementById('audio-btn-label');
const audioVolumeInput = document.getElementById('audio-volume');

const btnVoiceEnable = document.getElementById('btn-voice-enable');
const voiceEnableLabel = document.getElementById('voice-enable-label');
const btnPtt = document.getElementById('btn-ptt');
const pttLabel = document.getElementById('ptt-label');
const btnCameraMode = document.getElementById('btn-camera-mode');
const camLabel = document.getElementById('cam-label');
const btnPointerLock = document.getElementById('btn-pointer-lock');
const lockLabel = document.getElementById('lock-label');
const btnSkyMode = document.getElementById('btn-sky-mode');
const skyIcon = document.getElementById('sky-icon');
const skyLabel = document.getElementById('sky-label');
const btnGfxQuality = document.getElementById('btn-gfx-quality');
const gfxLabel = document.getElementById('gfx-label');
const btnTouchToggle = document.getElementById('btn-touch-toggle');
const crosshair = document.getElementById('crosshair');

const chatPanel = document.getElementById('chat-panel');
const chatMessages = document.getElementById('chat-messages');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const btnToggleChat = document.getElementById('btn-toggle-chat');

const adBannerSlot = document.getElementById('ad-banner-slot');
const adSlotContent = document.getElementById('ad-slot-content');
const btnCloseAd = document.getElementById('btn-close-ad');

const minimapWidget = document.getElementById('minimap-widget');

const btnWardrobe = document.getElementById('btn-wardrobe');
const btnPhone = document.getElementById('btn-phone');
const landscapePrompt = document.getElementById('landscape-prompt');
const btnEnterLandscape = document.getElementById('btn-enter-landscape');
const btnDismissLandscape = document.getElementById('btn-dismiss-landscape');

const touchControls = document.getElementById('touch-controls');
const joystickBase = document.getElementById('joystick-base');
const joystickKnob = document.getElementById('joystick-knob');
const touchSprintBtn = document.getElementById('touch-sprint');
const touchJumpBtn = document.getElementById('touch-jump');
const touchPttBtn = document.getElementById('touch-ptt');
let touchSprintActive = false;

// ------------------------------------------------------------
// 1. Initialize Three.js Scene Immediately (Background Preview)
// ------------------------------------------------------------
function initScene() {
  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(
    55,
    window.innerWidth / window.innerHeight,
    0.1,
    520
  );
  camera.position.set(0, 14, 34);
  camera.lookAt(0, 2, -6);

  const isTouchCapable = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
  renderer = new THREE.WebGLRenderer({ antialias: !isTouchCapable, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouchCapable ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  gameContainer.appendChild(renderer.domElement);

  // Subtle HDRI sky/ambient reflections via PMREM RoomEnvironment
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.58;
  pmremGenerator.dispose();

  // Selective Bloom post-processing for lamps, serial bulbs, metro & headlights
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.32,
    0.45,
    0.88
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  world = buildKeralaUlsavamWorld(scene, {
    onMetroEvent: (ev) => {
      if (!ev) return;
      if (ev.type === 'arrive') audioEngine.playMetroArrivalDing(ev.x, ev.z);
      else if (ev.type === 'depart') audioEngine.playMetroHorn(ev.x, ev.z);
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (composer) composer.setSize(window.innerWidth, window.innerHeight);
    if (bloomPass) bloomPass.setSize(window.innerWidth, window.innerHeight);
  });
}

// ------------------------------------------------------------
// 2. Roblox-Style Quick Entry Setup (Name Optional + LocalStorage)
// ------------------------------------------------------------
function setupLobbyUI() {
  try {
    const savedName = localStorage.getItem(NAME_STORAGE_KEY);
    if (savedName) nameInput.value = savedName;
  } catch (_e) {
    // ignore storage error
  }

  lobbyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const displayName = nameInput.value.trim();
    try {
      if (displayName) localStorage.setItem(NAME_STORAGE_KEY, displayName);
      else localStorage.removeItem(NAME_STORAGE_KEY);
    } catch (_e) {
      // ignore storage error
    }

    if (lobbyAudioOpt.checked) {
      audioEngine.setMuted(false);
      audioEngine.start().catch(() => {});
      updateAudioUI();
    } else {
      audioEngine.setMuted(true);
      updateAudioUI();
    }

    savedAvatar = loadSavedAvatarConfig();
    socket.emit('player-join', {
      name: displayName,
      avatar: savedAvatar
    });

    lobbyOverlay.classList.add('hidden');
    hudTop.classList.remove('hidden');
    chatPanel.classList.remove('hidden');
    minimapWidget.classList.remove('hidden');
    if (btnWardrobe) btnWardrobe.classList.remove('hidden');
    if (btnPhone) btnPhone.classList.remove('hidden');
    applyCameraModeUI();

    const isMobile =
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches ||
      window.innerWidth <= 900;

    if (isMobile) {
      touchControls.classList.remove('hidden');
      if (btnTouchToggle) btnTouchToggle.classList.add('active');
      chatPanel.classList.add('collapsed');
      btnToggleChat.textContent = '+';
      setupMobileLandscapePrompt();
    }

    isJoined = true;
  });
}

// ------------------------------------------------------------
// 3. Ad Monetization Slot Setup
// ------------------------------------------------------------
function setupAdBanner() {
  if (!HTML_AD_CONFIG.enabled) return;

  if (HTML_AD_CONFIG.customHtml) {
    adSlotContent.innerHTML = HTML_AD_CONFIG.customHtml;
  } else {
    adSlotContent.innerHTML = `
      <span class="ad-badge">${escapeHtml(HTML_AD_CONFIG.badge)}</span>
      <div class="ad-copy">
        <strong>${escapeHtml(HTML_AD_CONFIG.headline)}</strong>
        <span>${escapeHtml(HTML_AD_CONFIG.description)}</span>
      </div>
      <a href="${escapeHtml(HTML_AD_CONFIG.ctaHref)}" class="ad-cta" onclick="event.preventDefault(); alert('Plug your Google AdSense unit or sponsor redirect URL into public/js/ads-config.js');">${escapeHtml(HTML_AD_CONFIG.ctaText)}</a>
    `;
  }

  adBannerSlot.classList.remove('hidden');
  btnCloseAd.addEventListener('click', () => {
    adBannerSlot.classList.add('hidden');
  });
}

// ------------------------------------------------------------
// 4. Multiplayer Socket Events & Player Management
// ------------------------------------------------------------
function bindSocketEvents() {
  socket.on('init-state', (state) => {
    selfId = state.selfId;
    if (state.config) {
      worldBoundX = (state.config.worldBoundX || 160) - 4;
      worldBoundZ = (state.config.worldBoundZ || 250) - 4;
      proximityRadius = state.config.proximityRadius || 24;
    }

    // Clear existing players on reconnect
    if (selfPlayer) {
      scene.remove(selfPlayer.meshGroup);
      removeLabelElement(selfId);
      selfPlayer = null;
    }
    for (const id of remotePlayers.keys()) {
      removeRemotePlayer(id);
    }

    state.players.forEach((p) => {
      if (p.id === selfId) {
        createLocalPlayer(p);
      } else {
        addRemotePlayer(p);
      }
    });

    if (Array.isArray(state.chatHistory)) {
      chatMessages.innerHTML = '';
      state.chatHistory.forEach((msg) => appendChatMessage(msg));
    }

    initVoiceManager();
    updateOnlineCount();
  });

  socket.on('player-joined', (playerData) => {
    if (playerData.id === selfId) return;
    addRemotePlayer(playerData);
    updateOnlineCount();
  });

  socket.on('player-moved', (data) => {
    const remote = remotePlayers.get(data.id);
    if (!remote) return;
    remote.targetPos.set(data.x, data.y, data.z);
    remote.targetRotY = data.rotY;
    remote.anim = data.anim;
  });

  socket.on('player-emoted', ({ id, emote }) => {
    if (id === selfId && selfPlayer) {
      selfPlayer.avatarCtrl.triggerEmote(emote);
    } else {
      const remote = remotePlayers.get(id);
      if (remote) remote.avatarCtrl.triggerEmote(emote);
    }
  });

  socket.on('player-avatar-updated', ({ id, avatar }) => {
    const remote = remotePlayers.get(id);
    if (remote && avatar) {
      remote.avatar = avatar;
      remote.avatarCtrl.applyConfig(avatar);
    }
  });

  socket.on('player-voice-state', ({ id, speaking }) => {
    const remote = remotePlayers.get(id);
    if (remote) {
      remote.speaking = speaking;
      remote.avatarCtrl.setSpeaking(speaking);
      const label = playerLabelElements.get(id);
      if (label) {
        label.nameplate.classList.toggle('speaking', speaking);
      }
    }
  });

  socket.on('player-left', ({ id }) => {
    removeRemotePlayer(id);
    if (voiceManager) voiceManager.removePeer(id);
    updateOnlineCount();
  });

  socket.on('chat-message', (msg) => {
    appendChatMessage(msg);
    if (msg.senderId && msg.senderId !== 'system') {
      showFloatingChatBubble(msg.senderId, msg.text, msg.channel === 'proximity');
    }
  });
}

function createLocalPlayer(p) {
  const avatarCtrl = createPlayerAvatar(p.avatar, true, world ? world.textures : null);
  avatarCtrl.root.rotation.order = 'YXZ';
  avatarCtrl.root.position.set(p.x, p.y, p.z);
  avatarCtrl.root.rotation.set(0, p.rotY, 0, 'YXZ');
  scene.add(avatarCtrl.root);

  selfPlayer = {
    ...p,
    vx: 0,
    vy: 0,
    vz: 0,
    onGround: true,
    meshGroup: avatarCtrl.root,
    avatarCtrl
  };

  createLabelElement(p.id, p.name, true);
}

function addRemotePlayer(p) {
  if (remotePlayers.has(p.id)) return;
  const avatarCtrl = createPlayerAvatar(p.avatar, false, world ? world.textures : null);
  avatarCtrl.root.rotation.order = 'YXZ';
  avatarCtrl.root.position.set(p.x, p.y, p.z);
  avatarCtrl.root.rotation.set(0, p.rotY, 0, 'YXZ');
  scene.add(avatarCtrl.root);

  remotePlayers.set(p.id, {
    ...p,
    meshGroup: avatarCtrl.root,
    avatarCtrl,
    targetPos: new THREE.Vector3(p.x, p.y, p.z),
    targetRotY: p.rotY
  });

  createLabelElement(p.id, p.name, false);
}

function removeRemotePlayer(id) {
  const remote = remotePlayers.get(id);
  if (!remote) return;
  scene.remove(remote.meshGroup);
  remotePlayers.delete(id);
  removeLabelElement(id);
}

function updateOnlineCount() {
  const count = (selfPlayer ? 1 : 0) + remotePlayers.size;
  onlineCountEl.textContent = String(count);
}

// ------------------------------------------------------------
// 5. Floating Nameplates & Chat Bubbles
// ------------------------------------------------------------
function createLabelElement(id, name, isSelf) {
  const anchor = document.createElement('div');
  anchor.className = 'player-label-anchor';

  const bubbleStack = document.createElement('div');
  bubbleStack.className = 'chat-bubble-stack';

  const nameplate = document.createElement('div');
  nameplate.className = `nameplate${isSelf ? ' self-nameplate' : ''}`;
  nameplate.innerHTML = `<span class="speaking-dot"></span><span>${escapeHtml(name)}</span>`;

  anchor.appendChild(bubbleStack);
  anchor.appendChild(nameplate);
  worldLabels.appendChild(anchor);

  playerLabelElements.set(id, { anchor, nameplate, bubbleStack });
}

function removeLabelElement(id) {
  const el = playerLabelElements.get(id);
  if (el) {
    el.anchor.remove();
    playerLabelElements.delete(id);
  }
}

function showFloatingChatBubble(playerId, text, isProximity) {
  const label = playerLabelElements.get(playerId);
  if (!label) return;

  const bubble = document.createElement('div');
  bubble.className = `floating-chat-bubble${isProximity ? ' proximity-bubble' : ''}`;
  bubble.textContent = text;

  label.bubbleStack.appendChild(bubble);
  while (label.bubbleStack.children.length > 2) {
    label.bubbleStack.firstChild.remove();
  }

  setTimeout(() => {
    if (bubble.parentNode) {
      bubble.remove();
    }
  }, 6000);
}

const tempVec = new THREE.Vector3();
function updateProjectedLabels() {
  const width = window.innerWidth;
  const height = window.innerHeight;

  const projectFor = (id, pos) => {
    const label = playerLabelElements.get(id);
    if (!label) return;

    tempVec.set(pos.x, pos.y + 2.25, pos.z);
    tempVec.project(camera);

    if (tempVec.z > 1) {
      label.anchor.style.display = 'none';
      return;
    }

    const screenX = (tempVec.x * 0.5 + 0.5) * width;
    const screenY = (-tempVec.y * 0.5 + 0.5) * height;
    label.anchor.style.display = 'flex';
    label.anchor.style.left = `${screenX}px`;
    label.anchor.style.top = `${screenY}px`;
  };

  if (selfPlayer && cameraMode !== 'eye') {
    projectFor(selfId, selfPlayer.meshGroup.position);
  } else if (selfPlayer) {
    const selfLabel = playerLabelElements.get(selfId);
    if (selfLabel) selfLabel.anchor.style.display = 'none';
  }
  for (const [id, remote] of remotePlayers.entries()) {
    projectFor(id, remote.meshGroup.position);
  }
}

// ------------------------------------------------------------
// 6. HUD, Chat, Audio, Voice & Touch Controls
// ------------------------------------------------------------
function initVoiceManager() {
  if (voiceManager) return;
  voiceManager = new ProximityVoiceManager(socket, {
    proximityRadius,
    onStatusChange: ({ enabled, talking }) => {
      if (enabled) {
        btnVoiceEnable.classList.add('active');
        voiceEnableLabel.textContent = 'Voice On';
        btnPtt.classList.remove('hidden');
        touchPttBtn.classList.remove('hidden');
      } else {
        btnVoiceEnable.classList.remove('active');
        voiceEnableLabel.textContent = 'Join Voice';
        btnPtt.classList.add('hidden');
        touchPttBtn.classList.add('hidden');
      }
      btnPtt.classList.toggle('talking', talking);
      pttLabel.textContent = talking ? 'Speaking...' : 'Hold to Talk (V)';
      if (selfPlayer) {
        selfPlayer.avatarCtrl.setSpeaking(talking);
        const label = playerLabelElements.get(selfId);
        if (label) label.nameplate.classList.toggle('speaking', talking);
      }
    },
    onError: (message) => {
      appendChatMessage({
        channel: 'system',
        text: message
      });
    }
  });
}

function updateAudioUI() {
  const muted = audioEngine.isMuted;
  btnAudioToggle.classList.toggle('active', !muted);
  audioBtnLabel.textContent = muted ? 'Melam Off' : 'Melam On';
}

function setupControlsAndHUD() {
  // Keyboard controls
  window.addEventListener('keydown', (e) => {
    if (!isJoined) return;
    const typingInChat = document.activeElement === chatInput;
    const typingInAnyField = document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA');

    if (e.key === 'Enter' && !typingInAnyField) {
      e.preventDefault();
      chatPanel.classList.remove('collapsed');
      chatInput.focus();
      return;
    }

    if (e.key === 'Escape' && typingInAnyField) {
      document.activeElement.blur();
      return;
    }

    if (typingInChat || typingInAnyField) return;

    const code = e.code;
    keys.add(code);

    if (code === 'KeyV' && voiceManager && voiceManager.enabled) {
      voiceManager.setTalking(true);
    }
    if (code === 'Digit1') triggerSelfEmote('namaste');
    if (code === 'Digit2') triggerSelfEmote('wave');
    if (code === 'Digit3') triggerSelfEmote('chenda');
    if (code === 'Digit4') triggerSelfEmote('thiruvathira');
    if (code === 'Digit5') triggerSelfEmote('kathakali');
    if (code === 'Digit6') triggerSelfEmote('thumbsup');
    if (code === 'KeyL') togglePointerLock();
    if (code === 'KeyK') cycleCameraMode();
    if (code === 'KeyC' && phoneUI) {
      if (document.pointerLockElement) document.exitPointerLock();
      phoneUI.open('style');
    }
    if (code === 'KeyT') cycleSkyMode();
    if (code === 'KeyP' && phoneUI) {
      if (document.pointerLockElement) document.exitPointerLock();
      phoneUI.toggle();
    }
    if (code === 'KeyM' && keralaMap) {
      if (document.pointerLockElement) document.exitPointerLock();
      keralaMap.toggle();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'KeyV' && voiceManager && voiceManager.enabled) {
      voiceManager.setTalking(false);
    }
  });

  // Audio controls
  btnAudioToggle.addEventListener('click', () => {
    audioEngine.toggleMute();
    updateAudioUI();
  });

  audioVolumeInput.addEventListener('input', (e) => {
    audioEngine.setVolume(Number(e.target.value) / 100);
  });

  // Voice controls
  btnVoiceEnable.addEventListener('click', async () => {
    if (!voiceManager) initVoiceManager();
    if (voiceManager.enabled) {
      voiceManager.disable();
    } else {
      await voiceManager.enable();
    }
  });

  const startTalk = () => voiceManager && voiceManager.enabled && voiceManager.setTalking(true);
  const stopTalk = () => voiceManager && voiceManager.enabled && voiceManager.setTalking(false);

  btnPtt.addEventListener('mousedown', startTalk);
  btnPtt.addEventListener('mouseup', stopTalk);
  btnPtt.addEventListener('mouseleave', stopTalk);
  btnPtt.addEventListener('touchstart', (e) => { e.preventDefault(); startTalk(); });
  btnPtt.addEventListener('touchend', stopTalk);

  touchPttBtn.addEventListener('touchstart', (e) => { e.preventDefault(); startTalk(); });
  touchPttBtn.addEventListener('touchend', stopTalk);

  // Camera toggle (Eye View / 3D Follow / 2.5D Isometric) & 360 Mouse Look
  btnCameraMode.addEventListener('click', cycleCameraMode);
  btnPointerLock.addEventListener('click', togglePointerLock);
  btnSkyMode.addEventListener('click', cycleSkyMode);
  btnGfxQuality.addEventListener('click', toggleGraphicsQuality);
  if (btnTouchToggle) {
    btnTouchToggle.addEventListener('click', () => {
      const isHidden = touchControls.classList.toggle('hidden');
      btnTouchToggle.classList.toggle('active', !isHidden);
    });
  }
  setup360MouseLook();

  // Emotes
  document.querySelectorAll('.emote-btn').forEach((btn) => {
    btn.addEventListener('click', () => triggerSelfEmote(btn.dataset.emote));
  });

  // Chat tabs & submission
  document.querySelectorAll('.chat-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.chat-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      activeChatChannel = tab.dataset.channel;
      chatInput.placeholder =
        activeChatChannel === 'proximity'
          ? `Say something to nearby players (${proximityRadius}m)...`
          : 'Say something to everyone...';
    });
  });

  btnToggleChat.addEventListener('click', () => {
    const collapsed = chatPanel.classList.toggle('collapsed');
    btnToggleChat.textContent = collapsed ? '+' : '−';
  });

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (!text) {
      chatInput.blur();
      return;
    }
    socket.emit('chat-message', {
      channel: activeChatChannel,
      text
    });
    chatInput.value = '';
  });

  // Virtual Touch Joystick
  setupTouchJoystick();
}

function triggerSelfEmote(emote) {
  if (!selfPlayer) return;
  selfPlayer.avatarCtrl.triggerEmote(emote);
  socket.emit('player-emote', { emote });
}

function setupTouchJoystick() {
  let activeTouchId = null;
  const maxRadius = 42;

  const updateStick = (clientX, clientY) => {
    const rect = joystickBase.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    joystickVec.x = dx / maxRadius;
    joystickVec.y = dy / maxRadius;
  };

  const resetStick = () => {
    activeTouchId = null;
    joystickKnob.style.transform = 'translate(0px, 0px)';
    joystickVec.x = 0;
    joystickVec.y = 0;
  };

  joystickBase.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const t = e.changedTouches[0];
    activeTouchId = t.identifier;
    updateStick(t.clientX, t.clientY);
  }, { passive: false });

  window.addEventListener('touchmove', (e) => {
    if (activeTouchId === null) return;
    for (const t of e.changedTouches) {
      if (t.identifier === activeTouchId) {
        updateStick(t.clientX, t.clientY);
        break;
      }
    }
  }, { passive: true });

  const endJoystickTouch = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === activeTouchId) {
        resetStick();
        break;
      }
    }
  };
  window.addEventListener('touchend', endJoystickTouch);
  window.addEventListener('touchcancel', endJoystickTouch);

  touchSprintBtn.addEventListener('click', (e) => {
    e.preventDefault();
    touchSprintActive = !touchSprintActive;
    touchSprintBtn.classList.toggle('active', touchSprintActive);
  });

  touchJumpBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (selfPlayer && selfPlayer.onGround) {
      selfPlayer.vy = 7.8;
      selfPlayer.onGround = false;
    }
  }, { passive: false });
}

function appendChatMessage(msg) {
  recentGlobalMessages.push(msg);
  if (recentGlobalMessages.length > 40) recentGlobalMessages.shift();
  if (phoneUI && phoneUI.isOpen && phoneUI.activeApp === 'chat' && !phoneUI.activeDmTargetId) {
    phoneUI.render();
  }

  const row = document.createElement('div');
  if (msg.channel === 'system') {
    row.className = 'chat-msg system';
    row.textContent = msg.text;
  } else {
    row.className = 'chat-msg';
    const tagClass = msg.channel === 'proximity' ? 'proximity' : 'global';
    const tagLabel = msg.channel === 'proximity' ? 'Nearby' : 'Global';
    row.innerHTML = `<span class="msg-tag ${tagClass}">${tagLabel}</span><span class="msg-author">${escapeHtml(msg.senderName)}:</span><span>${escapeHtml(msg.text)}</span>`;
  }
  chatMessages.appendChild(row);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// ------------------------------------------------------------
// 7. Movement, Collisions & Main Animation Loop
// ------------------------------------------------------------
function resolveCollisions(x, z, prevX = x, prevZ = z, radius = 0.48) {
  let nx = Math.max(-worldBoundX, Math.min(worldBoundX, x));
  let nz = Math.max(-worldBoundZ, Math.min(worldBoundZ, z));

  // 1. Keep player on Kerala landmass / beaches (prevent walking deep into Arabian Sea)
  if (world.isPointOnLand && !world.isPointOnLand(nx, nz)) {
    if (world.isPointOnLand(prevX, nz)) {
      nx = prevX;
    } else if (world.isPointOnLand(nx, prevZ)) {
      nz = prevZ;
    } else if (world.isPointOnLand(prevX, prevZ)) {
      nx = prevX;
      nz = prevZ;
    }
  }

  // 2. Static AABB colliders (buildings, palms, elephants, pillars)
  for (let i = 0; i < world.colliders.length; i++) {
    const c = world.colliders[i];
    const minX = c.minX - radius;
    const maxX = c.maxX + radius;
    const minZ = c.minZ - radius;
    const maxZ = c.maxZ + radius;

    if (nx > minX && nx < maxX && nz > minZ && nz < maxZ) {
      const dLeft = Math.abs(nx - minX);
      const dRight = Math.abs(maxX - nx);
      const dTop = Math.abs(nz - minZ);
      const dBottom = Math.abs(maxZ - nz);
      const minD = Math.min(dLeft, dRight, dTop, dBottom);

      if (minD === dLeft) nx = minX;
      else if (minD === dRight) nx = maxX;
      else if (minD === dTop) nz = minZ;
      else nz = maxZ;
    }
  }

  // 3. Dynamic Oriented Box colliders for KSRTC Buses, Cars & Auto-Rickshaws
  if (world.vehicleColliders) {
    for (let i = 0; i < world.vehicleColliders.length; i++) {
      const vc = world.vehicleColliders[i];
      const dx = nx - vc.x;
      const dz = nz - vc.z;
      const cosR = Math.cos(-vc.rotY);
      const sinR = Math.sin(-vc.rotY);
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;

      const hw = vc.halfW + radius;
      const hl = vc.halfL + radius;

      if (Math.abs(lx) < hw && Math.abs(lz) < hl) {
        const penX = hw - Math.abs(lx);
        const penZ = hl - Math.abs(lz);
        let pushLx = lx;
        let pushLz = lz;
        if (penX < penZ) {
          pushLx = lx >= 0 ? hw : -hw;
        } else {
          pushLz = lz >= 0 ? hl : -hl;
        }
        const invCos = Math.cos(vc.rotY);
        const invSin = Math.sin(vc.rotY);
        nx = vc.x + (pushLx * invCos - pushLz * invSin);
        nz = vc.z + (pushLx * invSin + pushLz * invCos);
      }
    }
  }

  return { x: nx, z: nz };
}

function updateLocalPlayer(delta, nowMs) {
  if (!selfPlayer) return;

  let inputX = joystickVec.x;
  let inputZ = joystickVec.y;

  if (keys.has('KeyA') || keys.has('ArrowLeft')) inputX -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) inputX += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) inputZ -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) inputZ += 1;

  const mag = Math.hypot(inputX, inputZ);
  const joystickMag = Math.hypot(joystickVec.x, joystickVec.y);
  const hasInput = mag > 0.08;
  const isRunning =
    keys.has('ShiftLeft') ||
    keys.has('ShiftRight') ||
    touchSprintActive ||
    joystickMag >= 0.72;

  let targetVx = 0;
  let targetVz = 0;
  let worldMoveX = 0;
  let worldMoveZ = 0;

  if (hasInput) {
    inputX /= Math.max(1, mag);
    inputZ /= Math.max(1, mag);

    // Move relative to current 360 cameraYaw
    const forwardInput = -inputZ;
    const strafeInput = inputX;
    const forwardX = -Math.sin(cameraYaw);
    const forwardZ = -Math.cos(cameraYaw);
    const rightX = Math.cos(cameraYaw);
    const rightZ = -Math.sin(cameraYaw);

    worldMoveX = forwardX * forwardInput + rightX * strafeInput;
    worldMoveZ = forwardZ * forwardInput + rightZ * strafeInput;
    const maxSpeed = isRunning ? 15.5 : 6.4;
    targetVx = worldMoveX * maxSpeed;
    targetVz = worldMoveZ * maxSpeed;
  }

  // Smooth momentum & ground friction physics
  const accelRate = selfPlayer.onGround ? (hasInput ? 38 : 28) : 14;
  const blend = Math.min(1, accelRate * delta);
  selfPlayer.vx += (targetVx - selfPlayer.vx) * blend;
  selfPlayer.vz += (targetVz - selfPlayer.vz) * blend;

  const horizSpeed = Math.hypot(selfPlayer.vx, selfPlayer.vz);
  const isMoving = horizSpeed > 0.35;

  const prevX = selfPlayer.meshGroup.position.x;
  const prevZ = selfPlayer.meshGroup.position.z;
  const nextX = prevX + selfPlayer.vx * delta;
  const nextZ = prevZ + selfPlayer.vz * delta;
  const resolved = resolveCollisions(nextX, nextZ, prevX, prevZ);

  // Damp velocity if blocked by wall/vehicle
  if (Math.abs(resolved.x - nextX) > 0.001) selfPlayer.vx *= 0.2;
  if (Math.abs(resolved.z - nextZ) > 0.001) selfPlayer.vz *= 0.2;

  selfPlayer.meshGroup.position.x = resolved.x;
  selfPlayer.meshGroup.position.z = resolved.z;

  if (isMoving && cameraMode !== 'eye') {
    const targetRot = Math.atan2(selfPlayer.vx, selfPlayer.vz);
    selfPlayer.meshGroup.rotation.y = lerpAngle(selfPlayer.meshGroup.rotation.y, targetRot, Math.min(1, delta * 14));
  }

  // In Eye View, sync avatar yaw with player's look direction (unless rotating in Wardrobe preview)
  if (wardrobePreviewOpen) {
    wardrobePreviewYaw += delta * 0.75;
    selfPlayer.meshGroup.rotation.y = wardrobePreviewYaw;
  } else if (cameraMode === 'eye') {
    selfPlayer.meshGroup.rotation.y = cameraYaw + Math.PI;
  }
  selfPlayer.meshGroup.rotation.order = 'YXZ';
  selfPlayer.meshGroup.rotation.x = 0;
  selfPlayer.meshGroup.rotation.z = 0;

  // Vertical Physics: Jump, Gravity & Walkable Platform Support
  const groundY = world.getGroundHeight ? world.getGroundHeight(resolved.x, resolved.z) : 0;

  if (keys.has('Space') && selfPlayer.onGround) {
    selfPlayer.vy = 7.8;
    selfPlayer.onGround = false;
  }

  if (!selfPlayer.onGround || selfPlayer.meshGroup.position.y > groundY) {
    selfPlayer.vy -= 22 * delta;
    selfPlayer.meshGroup.position.y += selfPlayer.vy * delta;
    if (selfPlayer.meshGroup.position.y <= groundY) {
      selfPlayer.meshGroup.position.y = groundY;
      selfPlayer.vy = 0;
      selfPlayer.onGround = true;
    }
  } else {
    // Smooth step-up onto railway platforms / steps
    selfPlayer.meshGroup.position.y += (groundY - selfPlayer.meshGroup.position.y) * Math.min(1, delta * 18);
  }

  const anim = !selfPlayer.onGround ? 'jump' : isMoving ? (isRunning ? 'run' : 'walk') : 'idle';
  selfPlayer.anim = anim;
  if (selfPlayer.avatarCtrl.setLookAt) {
    // Keep face looking straight ahead along body direction when moving, in Wardrobe,
    // or when camera orbits to the side/front of the character.
    const rawDiff = cameraYaw + Math.PI - selfPlayer.meshGroup.rotation.y;
    const wrappedDiff = Math.atan2(Math.sin(rawDiff), Math.cos(rawDiff));
    const lookStraight = isMoving || wardrobePreviewOpen || Math.abs(wrappedDiff) > Math.PI * 0.35;
    const lookYaw = lookStraight ? 0 : wrappedDiff * 0.45;
    const lookPitch = lookStraight ? 0 : -cameraPitch * 0.25;
    selfPlayer.avatarCtrl.setLookAt(lookYaw, lookPitch);
  }
  selfPlayer.avatarCtrl.updateAnimation(anim, nowMs * 0.001, delta);

  // Update zone indicator, spatial 3D audio listener, metro spatial rumble & nearby count
  const pos = selfPlayer.meshGroup.position;
  zoneIndicator.textContent = world.getZoneName(pos.x, pos.z);
  audioEngine.updateListener(pos.x, pos.z, cameraYaw);
  if (world.getNearestMetroInfo) {
    const mInfo = world.getNearestMetroInfo(pos.x, pos.z);
    if (mInfo && mInfo.pos) {
      audioEngine.updateMetroAudio(mInfo.pos, mInfo.speed);
    }
  }

  let nearby = 0;
  for (const remote of remotePlayers.values()) {
    const dist = Math.hypot(remote.meshGroup.position.x - pos.x, remote.meshGroup.position.z - pos.z);
    if (dist <= proximityRadius) nearby++;
  }
  nearbyCountEl.textContent = `(${nearby})`;

  // Broadcast movement at ~20Hz
  if (nowMs - lastNetSend > 50) {
    lastNetSend = nowMs;
    socket.emit('player-move', {
      x: Number(pos.x.toFixed(2)),
      y: Number(pos.y.toFixed(2)),
      z: Number(pos.z.toFixed(2)),
      rotY: Number(selfPlayer.meshGroup.rotation.y.toFixed(3)),
      anim
    });
  }

  // Sync WebRTC proximity peers every ~600ms
  if (voiceManager && nowMs - lastVoiceSync > 600) {
    lastVoiceSync = nowMs;
    voiceManager.syncProximity(selfId, pos, remotePlayers);
  }
}

function updateRemotePlayers(delta, timeSec) {
  const factor = Math.min(1, delta * 12);
  for (const remote of remotePlayers.values()) {
    remote.meshGroup.position.lerp(remote.targetPos, factor);
    remote.meshGroup.rotation.order = 'YXZ';
    remote.meshGroup.rotation.x = 0;
    remote.meshGroup.rotation.z = 0;
    remote.meshGroup.rotation.y = lerpAngle(remote.meshGroup.rotation.y, remote.targetRotY, factor);
    if (remote.avatarCtrl.setDistanceFromCamera) {
      remote.avatarCtrl.setDistanceFromCamera(camera.position.distanceTo(remote.meshGroup.position));
    }
    remote.avatarCtrl.updateAnimation(remote.anim || 'idle', timeSec, delta);
  }
}

const camTargetPos = new THREE.Vector3();
const camLookTarget = new THREE.Vector3();
function updateCamera(delta, timeSec) {
  if (!selfPlayer) {
    // Gentle scenic pan before joining
    camera.position.set(Math.sin(timeSec * 0.14) * 14, 13, 30);
    camera.lookAt(0, 3, -10);
    return;
  }

  const p = selfPlayer.meshGroup.position;
  if (wardrobePreviewOpen) {
    selfPlayer.meshGroup.visible = true;
    // Frame player slightly to the left of center so the right-hand Wardrobe drawer doesn't block them
    camTargetPos.set(p.x + 1.1, p.y + 1.55, p.z + 3.4);
    camLookTarget.set(p.x + 0.65, p.y + 1.05, p.z);
    camera.position.lerp(camTargetPos, Math.min(1, delta * 8));
    camera.lookAt(camLookTarget);
    return;
  }

  const dirX = -Math.sin(cameraYaw) * Math.cos(cameraPitch);
  const dirY = Math.sin(cameraPitch);
  const dirZ = -Math.cos(cameraYaw) * Math.cos(cameraPitch);

  if (cameraMode === 'eye') {
    selfPlayer.meshGroup.visible = false;
    const eyeY = p.y + 1.68;
    camera.position.set(p.x, eyeY, p.z);
    camLookTarget.set(p.x + dirX * 10, eyeY + dirY * 10, p.z + dirZ * 10);
    camera.lookAt(camLookTarget);
    return;
  }

  selfPlayer.meshGroup.visible = true;
  const dist = cameraMode === '2.5d' ? orbitDistance * 2.1 : orbitDistance;
  const pitchOffset = cameraMode === '2.5d' ? Math.min(cameraPitch, -0.52) : cameraPitch;
  const oDirX = -Math.sin(cameraYaw) * Math.cos(pitchOffset);
  const oDirY = Math.sin(pitchOffset);
  const oDirZ = -Math.cos(cameraYaw) * Math.cos(pitchOffset);

  camTargetPos.set(
    p.x - oDirX * dist,
    Math.max(0.9, p.y + 1.8 - oDirY * dist),
    p.z - oDirZ * dist
  );
  camLookTarget.set(p.x, p.y + 1.45, p.z);

  camera.position.lerp(camTargetPos, Math.min(1, delta * 10));
  camera.lookAt(camLookTarget);
}

function applyCameraModeUI() {
  const labels = { eye: 'Eye', '3d': '3D', '2.5d': '2.5D' };
  camLabel.textContent = labels[cameraMode] || 'Eye';
  btnCameraMode.classList.toggle('active', cameraMode === 'eye');
  crosshair.classList.toggle('hidden', !isJoined || cameraMode !== 'eye');
}

function cycleCameraMode() {
  const order = ['eye', '3d', '2.5d'];
  const nextIdx = (order.indexOf(cameraMode) + 1) % order.length;
  cameraMode = order[nextIdx];
  if (cameraMode === '3d' && cameraPitch > -0.15) {
    cameraPitch = -0.32;
  } else if (cameraMode === 'eye' && cameraPitch < -0.5) {
    cameraPitch = -0.04;
  }
  applyCameraModeUI();
}

let skyModeCurrent = 'auto';
function cycleSkyMode() {
  const order = ['auto', 'day', 'sunset', 'night'];
  skyModeCurrent = order[(order.indexOf(skyModeCurrent) + 1) % order.length];
  if (world && world.setSkyMode) {
    world.setSkyMode(skyModeCurrent);
  }
  const icons = { auto: '🌓', day: '☀️', sunset: '🌇', night: '🌌' };
  const labels = { auto: 'Auto Sky', day: 'Day', sunset: 'Sunset', night: 'Night' };
  skyIcon.textContent = icons[skyModeCurrent];
  skyLabel.textContent = labels[skyModeCurrent];
}

let highGraphics = true;
function toggleGraphicsQuality() {
  highGraphics = !highGraphics;
  renderer.setPixelRatio(highGraphics ? Math.min(window.devicePixelRatio, 2) : 1);
  renderer.shadowMap.enabled = highGraphics;
  if (scene) {
    scene.environmentIntensity = highGraphics ? 0.58 : 0.28;
  }
  if (world && world.setGfxQuality) {
    world.setGfxQuality(highGraphics);
  }
  btnGfxQuality.classList.toggle('active', highGraphics);
  gfxLabel.textContent = highGraphics ? 'High GFX' : 'Low GFX';
}

function togglePointerLock() {
  const canvas = renderer.domElement;
  if (document.pointerLockElement === canvas) {
    document.exitPointerLock();
  } else if (canvas.requestPointerLock) {
    canvas.requestPointerLock();
  }
}

function setup360MouseLook() {
  const canvas = renderer.domElement;
  const sensitivity = 0.0042;
  const minPitch = -1.15;
  const maxPitch = 1.15;

  const applyLookDelta = (dx, dy) => {
    cameraYaw -= dx * sensitivity;
    cameraPitch = Math.max(minPitch, Math.min(maxPitch, cameraPitch - dy * sensitivity));
  };

  // Drag-to-rotate 360° on canvas
  canvas.addEventListener('mousedown', (e) => {
    if (!isJoined || e.button !== 0) return;
    isDraggingLook = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    canvas.classList.add('dragging');
  });

  window.addEventListener('mousemove', (e) => {
    if (!isJoined) return;
    if (document.pointerLockElement === canvas) {
      applyLookDelta(e.movementX, e.movementY);
      return;
    }
    if (!isDraggingLook) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    applyLookDelta(dx, dy);
  });

  window.addEventListener('mouseup', () => {
    isDraggingLook = false;
    canvas.classList.remove('dragging');
  });

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    btnPointerLock.classList.toggle('active', locked);
    lockLabel.textContent = locked ? 'Locked (Esc)' : 'Free Look';
  });

  // Scroll wheel zoom (in 3D / 2.5D orbit modes)
  canvas.addEventListener('wheel', (e) => {
    if (!isJoined || cameraMode === 'eye') return;
    orbitDistance = Math.max(3.5, Math.min(24, orbitDistance + e.deltaY * 0.01));
  }, { passive: true });

  // Touch swipe 360° look on canvas (for mobile/tablet simultaneous with joystick)
  canvas.addEventListener('touchstart', (e) => {
    if (!isJoined || lookTouchId !== null) return;
    e.preventDefault();
    const t = e.changedTouches[0];
    lookTouchId = t.identifier;
    lastPointerX = t.clientX;
    lastPointerY = t.clientY;
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    if (!isJoined || lookTouchId === null) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) {
        const dx = t.clientX - lastPointerX;
        const dy = t.clientY - lastPointerY;
        lastPointerX = t.clientX;
        lastPointerY = t.clientY;
        applyLookDelta(dx * 1.45, dy * 1.45);
        break;
      }
    }
  }, { passive: false });

  const endLookTouch = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) {
        lookTouchId = null;
        break;
      }
    }
  };
  canvas.addEventListener('touchend', endLookTouch);
  canvas.addEventListener('touchcancel', endLookTouch);
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const clock = new THREE.Clock();
function animate(nowMs) {
  requestAnimationFrame(animate);
  const delta = Math.min(0.05, clock.getDelta());
  const timeSec = nowMs * 0.001;

  const beatEnergy = audioEngine.getBeatEnergy();
  const focusPos = selfPlayer ? selfPlayer.meshGroup.position : null;
  const activePlayersList = [];
  if (selfPlayer) {
    activePlayersList.push({ x: selfPlayer.meshGroup.position.x, z: selfPlayer.meshGroup.position.z });
  }
  for (const r of remotePlayers.values()) {
    activePlayersList.push({ x: r.meshGroup.position.x, z: r.meshGroup.position.z });
  }
  world.update(timeSec, delta, beatEnergy, focusPos, activePlayersList);

  if (world.getSkyInfo) {
    const info = world.getSkyInfo();
    if (skyModeCurrent === 'auto') {
      const phaseIcons = { Day: '☀️', Sunset: '🌇', Night: '🌌' };
      skyIcon.textContent = phaseIcons[info.phaseLabel] || '🌓';
      skyLabel.textContent = `Auto (${info.phaseLabel})`;
    }
    if (phoneUI) phoneUI.updateClock(info);
  }

  updateLocalPlayer(delta, nowMs);
  updateRemotePlayers(delta, timeSec);
  updateCamera(delta, timeSec);
  updateProjectedLabels();

  if (keralaMap && selfPlayer) {
    keralaMap.render(selfPlayer.meshGroup.position, cameraYaw, remotePlayers);
  }

  if (highGraphics && composer) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
}

function teleportToTarget(target) {
  if (!selfPlayer || !target) return;
  const resolved = resolveCollisions(target.x, target.z, target.x, target.z);
  const gy = world.getGroundHeight ? world.getGroundHeight(resolved.x, resolved.z) : 0;
  selfPlayer.meshGroup.position.set(resolved.x, gy, resolved.z);
  selfPlayer.vx = 0;
  selfPlayer.vy = 0;
  selfPlayer.vz = 0;
  selfPlayer.onGround = true;
  socket.emit('player-move', {
    x: Number(resolved.x.toFixed(2)),
    y: Number(gy.toFixed(2)),
    z: Number(resolved.z.toFixed(2)),
    rotY: Number(selfPlayer.meshGroup.rotation.y.toFixed(3)),
    anim: 'idle'
  });
  appendChatMessage({
    channel: 'system',
    text: `Traveled to ${target.name} (${target.landmark})`
  });
}

function setupKeralaMap() {
  keralaMap = new KeralaMapUI({
    onTeleport: teleportToTarget
  });
}

function setupPhone() {
  phoneUI = new UlsavamPhoneUI({
    socket,
    getSelfPlayer: () => selfPlayer,
    getRemotePlayers: () => remotePlayers,
    getWorldInfo: () => {
      const pos = selfPlayer ? selfPlayer.meshGroup.position : null;
      const sky = world && world.getSkyInfo ? world.getSkyInfo() : { phaseLabel: 'Day', dayProgress: 0.5 };
      return {
        zone: pos && world.getZoneName ? world.getZoneName(pos.x, pos.z) : 'Welcome Plaza',
        phaseLabel: sky.phaseLabel
      };
    },
    getAvatarConfig: () => savedAvatar,
    onAvatarChange: (nextCfg) => {
      savedAvatar = nextCfg;
      saveAvatarConfig(nextCfg);
      if (selfPlayer) {
        selfPlayer.avatar = nextCfg;
        selfPlayer.avatarCtrl.applyConfig(nextCfg);
      }
      if (wardrobeUI) {
        wardrobeUI.config = nextCfg;
        wardrobeUI.renderBody();
      }
      socket.emit('player-avatar-update', { avatar: nextCfg });
    },
    onEmote: (emoteId) => triggerSelfEmote(emoteId),
    onTeleport: teleportToTarget,
    onOpenFullMap: () => keralaMap && keralaMap.open(),
    onStylePreview: (isPreview) => {
      wardrobePreviewOpen = Boolean(isPreview);
      if (isPreview && selfPlayer) {
        wardrobePreviewYaw = 0.18;
        crosshair.classList.add('hidden');
      } else {
        applyCameraModeUI();
      }
    },
    onSendGlobalChat: (text) => socket.emit('chat-message', { channel: activeChatChannel, text }),
    getGlobalMessages: () => recentGlobalMessages,
    getVoiceManager: () => voiceManager
  });
}

function setupWardrobe() {
  wardrobeUI = new WardrobeUI({
    initialConfig: savedAvatar,
    onChange: (nextCfg) => {
      savedAvatar = nextCfg;
      if (selfPlayer) {
        selfPlayer.avatar = nextCfg;
        selfPlayer.avatarCtrl.applyConfig(nextCfg);
      }
      socket.emit('player-avatar-update', { avatar: nextCfg });
    },
    onEmote: (emoteId) => triggerSelfEmote(emoteId),
    onToggleOpen: (isOpen) => {
      wardrobePreviewOpen = isOpen;
      if (isOpen && selfPlayer) {
        wardrobePreviewYaw = 0.18;
        crosshair.classList.add('hidden');
      } else {
        applyCameraModeUI();
      }
    }
  });
}

function setupMobileLandscapePrompt() {
  let dismissed = false;
  const checkOrientation = () => {
    if (dismissed) return;
    const isPortrait = window.innerHeight > window.innerWidth;
    landscapePrompt.classList.toggle('hidden', !isPortrait);
  };
  checkOrientation();
  window.addEventListener('resize', checkOrientation);
  window.addEventListener('orientationchange', checkOrientation);

  btnDismissLandscape.addEventListener('click', () => {
    dismissed = true;
    landscapePrompt.classList.add('hidden');
  });

  btnEnterLandscape.addEventListener('click', async () => {
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape');
      }
    } catch (_e) {
      // Some mobile browsers disallow orientation.lock outside standalone PWA
    }
    dismissed = true;
    landscapePrompt.classList.add('hidden');
  });
}

// Boot
initScene();
setupLobbyUI();
bindSocketEvents();
setupControlsAndHUD();
setupKeralaMap();
setupWardrobe();
setupPhone();
requestAnimationFrame(animate);
