import {
  DEFAULT_AVATAR_CONFIG,
  OUTFIT_CATALOG,
  TOP_COLORS,
  BORDER_COLORS,
  BASE_COLORS,
  SKIN_TONES,
  HAIR_STYLES,
  HAIR_COLORS,
  ACCESSORIES_CATALOG,
  EMOTES_CATALOG,
  cloneAvatarConfig,
  randomAvatarConfig
} from './avatar-catalog.js';
import { KERALA_DISTRICTS } from './kerala-map-data.js';

const FRIENDS_STORAGE_KEY = 'kerala_ulsavam_friends_v1';

function escapeHtml(text) {
  return String(text || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function loadSavedFriends() {
  try {
    const raw = localStorage.getItem(FRIENDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

function saveFriends(list) {
  try {
    localStorage.setItem(FRIENDS_STORAGE_KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    // ignore storage errors
  }
}

/**
 * GTA-Style Kerala Ulsavam Smartphone OS
 * Apps: Map | Friends | Chat (DM + Global/Nearby) | Call (WebRTC) | Customize
 */
export class UlsavamPhoneUI {
  constructor({
    socket,
    getSelfPlayer,
    getRemotePlayers,
    getWorldInfo,
    getAvatarConfig,
    onAvatarChange,
    onEmote,
    onTeleport,
    onOpenFullMap,
    onStylePreview,
    onSendGlobalChat,
    getGlobalMessages,
    getVoiceManager
  }) {
    this.socket = socket;
    this.getSelfPlayer = getSelfPlayer;
    this.getRemotePlayers = getRemotePlayers;
    this.getWorldInfo = getWorldInfo;
    this.getAvatarConfig = getAvatarConfig;
    this.onAvatarChange = onAvatarChange;
    this.onEmote = onEmote;
    this.onTeleport = onTeleport;
    this.onOpenFullMap = onOpenFullMap;
    this.onStylePreview = onStylePreview || (() => {});
    this.onSendGlobalChat = onSendGlobalChat;
    this.getGlobalMessages = getGlobalMessages;
    this.getVoiceManager = getVoiceManager;

    this.phoneEl = document.getElementById('gta-phone');
    this.btnOpen = document.getElementById('btn-phone');
    this.badgeEl = document.getElementById('phone-badge');
    this.timeEl = document.getElementById('phone-time');
    this.backBtn = document.getElementById('phone-back');
    this.titleEl = document.getElementById('phone-app-title');
    this.closeBtn = document.getElementById('phone-close');
    this.homeBtn = document.getElementById('phone-home-btn');
    this.bodyEl = document.getElementById('phone-body');
    this.callBarEl = document.getElementById('phone-call-bar');
    this.callNameEl = document.getElementById('phone-call-name');
    this.callStatusEl = document.getElementById('phone-call-status');
    this.callActionsEl = document.getElementById('phone-call-actions');

    this.isOpen = false;
    this.activeApp = 'home'; // 'home' | 'map' | 'friends' | 'chat' | 'call' | 'style'
    this.styleTab = 'outfit'; // 'outfit' | 'colors' | 'skin' | 'hair' | 'acc' | 'emotes'
    this.activeDmTargetId = null; // null = Global/Nearby feed, else socketId
    this.unreadCount = 0;

    this.friends = loadSavedFriends(); // [{ name }]
    this.pendingRequests = new Map(); // fromId -> { fromId, fromName }
    this.dmThreads = new Map(); // peerId -> [{ fromMe, fromName, text, timestamp }]

    // Call state: { state: 'idle'|'outgoing'|'incoming'|'connected'|'helpline', peerId, peerName, startedAt, muted }
    this.callState = { state: 'idle', peerId: null, peerName: '', startedAt: 0, muted: false };

    this._bindEvents();
    this._bindSocketEvents();
  }

  _bindEvents() {
    this.btnOpen.addEventListener('click', () => this.toggle());
    this.closeBtn.addEventListener('click', () => this.close());
    this.backBtn.addEventListener('click', () => this.openApp('home'));
    this.homeBtn.addEventListener('click', () => this.openApp('home'));
  }

  _bindSocketEvents() {
    this.socket.on('friend-request', ({ fromId, fromName }) => {
      if (!fromId || !fromName) return;
      this.pendingRequests.set(fromId, { fromId, fromName });
      this.unreadCount++;
      this._updateBadge();
      if (this.isOpen && this.activeApp === 'friends') this.render();
    });

    this.socket.on('friend-accepted', ({ name }) => {
      if (name && !this.friends.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
        this.friends.push({ name });
        saveFriends(this.friends);
      }
      if (this.isOpen && this.activeApp === 'friends') this.render();
    });

    this.socket.on('direct-message', (msg) => {
      const self = this.getSelfPlayer();
      const selfId = self ? self.id : null;
      const peerId = msg.fromId === selfId ? msg.toId : msg.fromId;
      if (!this.dmThreads.has(peerId)) this.dmThreads.set(peerId, []);
      this.dmThreads.get(peerId).push({
        fromMe: msg.fromId === selfId,
        fromName: msg.fromName,
        text: msg.text,
        timestamp: msg.timestamp
      });
      if (msg.fromId !== selfId && (!this.isOpen || this.activeApp !== 'chat' || this.activeDmTargetId !== peerId)) {
        this.unreadCount++;
        this._updateBadge();
      }
      if (this.isOpen && this.activeApp === 'chat') this.render();
    });

    this.socket.on('call-incoming', ({ fromId, fromName }) => {
      if (this.callState.state !== 'idle') {
        this.socket.emit('call-reject', { targetId: fromId });
        return;
      }
      this.callState = { state: 'incoming', peerId: fromId, peerName: fromName || 'Player', startedAt: Date.now(), muted: false };
      this._playRingTone();
      this.open('call');
    });

    this.socket.on('call-accepted', async ({ fromId, fromName }) => {
      if (this.callState.peerId !== fromId) return;
      this.callState = { state: 'connected', peerId: fromId, peerName: fromName || this.callState.peerName, startedAt: Date.now(), muted: false };
      const vm = this.getVoiceManager();
      if (vm) await vm.setDirectCallPeer(fromId, true);
      this._renderCallBar();
      if (this.isOpen && this.activeApp === 'call') this.render();
    });

    this.socket.on('call-rejected', ({ fromId }) => {
      if (this.callState.peerId === fromId) {
        this._endLocalCallState();
      }
    });

    this.socket.on('call-ended', ({ fromId }) => {
      if (this.callState.peerId === fromId) {
        this._endLocalCallState();
      }
    });

    this.socket.on('player-left', ({ id }) => {
      this.pendingRequests.delete(id);
      if (this.callState.peerId === id) {
        this._endLocalCallState();
      }
      if (this.isOpen && (this.activeApp === 'friends' || this.activeApp === 'call' || this.activeApp === 'chat')) {
        this.render();
      }
    });
  }

  _playRingTone() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      [0, 0.28].forEach((delay) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 660;
        const t = ctx.currentTime + delay;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.08, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    } catch {
      // ignore WebAudio auto-play restrictions
    }
  }

  _updateBadge() {
    if (this.unreadCount > 0) {
      this.badgeEl.textContent = String(Math.min(99, this.unreadCount));
      this.badgeEl.classList.remove('hidden');
    } else {
      this.badgeEl.classList.add('hidden');
    }
  }

  open(appName = null) {
    this.isOpen = true;
    this.phoneEl.classList.remove('hidden');
    this.btnOpen.classList.add('active');
    this.unreadCount = 0;
    this._updateBadge();
    if (appName) this.activeApp = appName;
    this.onStylePreview(this.activeApp === 'style');
    this.render();
  }

  close() {
    this.isOpen = false;
    this.phoneEl.classList.add('hidden');
    this.btnOpen.classList.remove('active');
    this.onStylePreview(false);
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  openApp(appName) {
    this.activeApp = appName;
    this.onStylePreview(this.isOpen && this.activeApp === 'style');
    this.render();
  }

  updateClock(skyInfo) {
    if (!skyInfo) return;
    // Map dayProgress [0..1] (0=midnight, 0.5=noon, 0.75=6pm) to 12h clock
    const totalMins = Math.floor(skyInfo.dayProgress * 24 * 60) % (24 * 60);
    const hrs24 = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const ampm = hrs24 >= 12 ? 'PM' : 'AM';
    const hrs12 = hrs24 % 12 || 12;
    this.timeEl.textContent = `${String(hrs12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${ampm}`;

    if (this.callState.state === 'connected') {
      const elapsed = Math.floor((Date.now() - this.callState.startedAt) / 1000);
      const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
      const ss = String(elapsed % 60).padStart(2, '0');
      this.callStatusEl.textContent = `Connected · ${mm}:${ss}`;
    }
  }

  _endLocalCallState() {
    const vm = this.getVoiceManager();
    if (vm && this.callState.peerId) {
      vm.clearDirectCall(this.callState.peerId);
    }
    this.callState = { state: 'idle', peerId: null, peerName: '', startedAt: 0, muted: false };
    this._renderCallBar();
    if (this.isOpen && this.activeApp === 'call') this.render();
  }

  _startCall(peerId, peerName) {
    if (peerId === '__helpline__') {
      this.callState = { state: 'helpline', peerId, peerName: 'Ulsavam Info Desk', startedAt: Date.now(), muted: false };
      this._renderCallBar();
      this.openApp('call');
      return;
    }
    this.callState = { state: 'outgoing', peerId, peerName, startedAt: Date.now(), muted: false };
    this.socket.emit('call-invite', { targetId: peerId });
    this._renderCallBar();
    this.openApp('call');
  }

  _renderCallBar() {
    const cs = this.callState;
    if (cs.state === 'idle') {
      this.callBarEl.classList.add('hidden');
      return;
    }
    this.callBarEl.classList.remove('hidden');
    this.callNameEl.textContent = cs.peerName;
    this.callActionsEl.innerHTML = '';

    if (cs.state === 'incoming') {
      this.callStatusEl.textContent = 'Incoming Call...';
      const acc = document.createElement('button');
      acc.type = 'button';
      acc.className = 'p-btn accept';
      acc.textContent = 'Accept';
      acc.onclick = async () => {
        const vm = this.getVoiceManager();
        if (vm) await vm.setDirectCallPeer(cs.peerId, false);
        this.callState.state = 'connected';
        this.callState.startedAt = Date.now();
        this.socket.emit('call-accept', { targetId: cs.peerId });
        this._renderCallBar();
        if (this.isOpen) this.render();
      };
      const dec = document.createElement('button');
      dec.type = 'button';
      dec.className = 'p-btn danger';
      dec.textContent = 'Decline';
      dec.onclick = () => {
        this.socket.emit('call-reject', { targetId: cs.peerId });
        this._endLocalCallState();
      };
      this.callActionsEl.append(acc, dec);
      return;
    }

    if (cs.state === 'outgoing') {
      this.callStatusEl.textContent = 'Ringing...';
    } else if (cs.state === 'helpline') {
      this.callStatusEl.textContent = 'Live Temple Guide';
    }

    if (cs.state === 'connected') {
      const muteBtn = document.createElement('button');
      muteBtn.type = 'button';
      muteBtn.className = 'p-btn';
      muteBtn.textContent = cs.muted ? '🔇' : '🎙️';
      muteBtn.onclick = () => {
        cs.muted = !cs.muted;
        const vm = this.getVoiceManager();
        if (vm) vm.setTalking(!cs.muted);
        this._renderCallBar();
      };
      this.callActionsEl.appendChild(muteBtn);
    }

    const endBtn = document.createElement('button');
    endBtn.type = 'button';
    endBtn.className = 'p-btn danger';
    endBtn.textContent = 'End';
    endBtn.onclick = () => {
      if (cs.peerId && cs.peerId !== '__helpline__') {
        this.socket.emit('call-hangup', { targetId: cs.peerId });
      }
      this._endLocalCallState();
    };
    this.callActionsEl.appendChild(endBtn);
  }

  render() {
    if (!this.isOpen) return;
    this._renderCallBar();

    const titles = {
      home: 'Ulsavam OS · ഫോൺ',
      map: '🗺️ Map · മാപ്പ്',
      friends: '👥 Friends · കൂട്ടുകാർ',
      chat: '💬 Chat · സന്ദേശം',
      call: '📞 Call · കോൾ',
      style: '🧥 Style · വേഷം'
    };
    this.titleEl.textContent = titles[this.activeApp] || 'Ulsavam OS';
    this.backBtn.classList.toggle('hidden', this.activeApp === 'home');
    this.bodyEl.innerHTML = '';

    if (this.activeApp === 'home') this._renderHome();
    else if (this.activeApp === 'map') this._renderMap();
    else if (this.activeApp === 'friends') this._renderFriends();
    else if (this.activeApp === 'chat') this._renderChat();
    else if (this.activeApp === 'call') this._renderCall();
    else if (this.activeApp === 'style') this._renderStyle();
  }

  _renderHome() {
    const self = this.getSelfPlayer();
    const remotes = this.getRemotePlayers();
    const wInfo = this.getWorldInfo();

    const banner = document.createElement('div');
    banner.className = 'phone-list-card';
    banner.innerHTML = `
      <div class="phone-list-meta">
        <strong>🪔 ${escapeHtml(self ? self.name : 'Visitor')}</strong>
        <span>${escapeHtml(wInfo.zone || 'Kerala Ulsavam')} · ${remotes.size + 1} online</span>
      </div>
      <span style="font-size:11px;color:#facc15;font-weight:800">${escapeHtml(wInfo.phaseLabel || 'Day')}</span>
    `;
    this.bodyEl.appendChild(banner);

    const grid = document.createElement('div');
    grid.className = 'phone-home-grid';
    const apps = [
      { id: 'map', icon: '🗺️', label: 'Map', sub: 'Fast Travel' },
      { id: 'friends', icon: '👥', label: 'Friends', sub: `${remotes.size} players` },
      { id: 'chat', icon: '💬', label: 'Chat', sub: 'DM & Global' },
      { id: 'call', icon: '📞', label: 'Call', sub: 'Voice Call' },
      { id: 'style', icon: '🧥', label: 'Customize', sub: 'Avatar & Dress' }
    ];
    apps.forEach((a) => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'phone-app-tile';
      tile.innerHTML = `
        <span class="phone-tile-icon">${a.icon}</span>
        <span class="phone-tile-label">${a.label}</span>
        <span class="phone-tile-sub">${a.sub}</span>
      `;
      tile.onclick = () => this.openApp(a.id);
      grid.appendChild(tile);
    });
    this.bodyEl.appendChild(grid);
  }

  _renderMap() {
    const wInfo = this.getWorldInfo();
    const cur = document.createElement('div');
    cur.className = 'phone-list-card';
    cur.innerHTML = `<div class="phone-list-meta"><strong>📍 Now At</strong><span>${escapeHtml(wInfo.zone || 'Kerala')}</span></div>`;
    this.bodyEl.appendChild(cur);

    const openFull = document.createElement('button');
    openFull.type = 'button';
    openFull.className = 'p-btn gold';
    openFull.style.padding = '10px 12px';
    openFull.textContent = '🗺️ Open Full Map (M)';
    openFull.onclick = () => {
      this.close();
      this.onOpenFullMap();
    };
    this.bodyEl.appendChild(openFull);

    // Simple 6-spot quick jump list
    const quickIds = ['thrissur', 'ernakulam', 'idukki', 'alappuzha', 'kozhikode', 'thiruvananthapuram'];
    const spots = [
      { name: 'Temple Gopuram', landmark: 'Thrissur Festival', x: 0, z: -22 },
      ...quickIds
        .map((id) => KERALA_DISTRICTS.find((d) => d.id === id))
        .filter(Boolean)
        .map((d) => ({ name: d.name, landmark: d.landmark, x: d.spawnX, z: d.spawnZ }))
    ];

    spots.forEach((sp) => {
      const card = document.createElement('div');
      card.className = 'phone-list-card';
      card.innerHTML = `
        <div class="phone-list-meta">
          <strong>${escapeHtml(sp.name)}</strong>
          <span>${escapeHtml(sp.landmark)}</span>
        </div>
      `;
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'p-btn gold';
      go.textContent = 'Go';
      go.onclick = () => {
        this.onTeleport(sp);
        this.close();
      };
      card.appendChild(go);
      this.bodyEl.appendChild(card);
    });
  }

  _renderFriends() {
    const remotes = this.getRemotePlayers();
    const self = this.getSelfPlayer();
    const byName = new Map();
    for (const [id, r] of remotes.entries()) {
      byName.set(r.name.toLowerCase(), { id, ...r });
    }

    if (this.pendingRequests.size > 0) {
      for (const req of this.pendingRequests.values()) {
        const card = document.createElement('div');
        card.className = 'phone-list-card';
        card.innerHTML = `<div class="phone-list-meta"><strong>👋 ${escapeHtml(req.fromName)}</strong><span>Friend Request</span></div>`;
        const btns = document.createElement('div');
        btns.className = 'phone-mini-btns';
        const acc = document.createElement('button');
        acc.type = 'button';
        acc.className = 'p-btn accept';
        acc.textContent = 'Accept';
        acc.onclick = () => {
          this.pendingRequests.delete(req.fromId);
          this.socket.emit('friend-accept', { targetId: req.fromId });
          this.render();
        };
        const no = document.createElement('button');
        no.type = 'button';
        no.className = 'p-btn danger';
        no.textContent = '×';
        no.onclick = () => {
          this.pendingRequests.delete(req.fromId);
          this.render();
        };
        btns.append(acc, no);
        card.appendChild(btns);
        this.bodyEl.appendChild(card);
      }
    }

    if (this.friends.length > 0) {
      const hdr = document.createElement('div');
      hdr.style.cssText = 'font-size:11px;font-weight:800;color:#facc15;';
      hdr.textContent = `SAVED FRIENDS (${this.friends.length})`;
      this.bodyEl.appendChild(hdr);

      this.friends.forEach((f) => {
        const online = byName.get(f.name.toLowerCase());
        const card = document.createElement('div');
        card.className = 'phone-list-card';
        card.innerHTML = `
          <div class="phone-list-meta">
            <strong>${online ? '🟢' : '⚫'} ${escapeHtml(f.name)}</strong>
            <span>${online ? 'Online at Ulsavam' : 'Offline'}</span>
          </div>
        `;
        if (online) {
          const btns = document.createElement('div');
          btns.className = 'phone-mini-btns';
          const tp = document.createElement('button');
          tp.type = 'button';
          tp.className = 'p-btn';
          tp.textContent = '📍';
          tp.title = 'Teleport to Friend';
          tp.onclick = () => {
            this.onTeleport({ name: online.name, landmark: 'Friend Location', x: online.meshGroup.position.x + 1.5, z: online.meshGroup.position.z + 1.5 });
            this.close();
          };
          const dm = document.createElement('button');
          dm.type = 'button';
          dm.className = 'p-btn';
          dm.textContent = '💬';
          dm.onclick = () => { this.activeDmTargetId = online.id; this.openApp('chat'); };
          const cl = document.createElement('button');
          cl.type = 'button';
          cl.className = 'p-btn accept';
          cl.textContent = '📞';
          cl.onclick = () => this._startCall(online.id, online.name);
          btns.append(tp, dm, cl);
          card.appendChild(btns);
        }
        this.bodyEl.appendChild(card);
      });
    }

    const onlineHdr = document.createElement('div');
    onlineHdr.style.cssText = 'font-size:11px;font-weight:800;color:#facc15;';
    onlineHdr.textContent = `ONLINE PLAYERS (${remotes.size})`;
    this.bodyEl.appendChild(onlineHdr);

    if (remotes.size === 0) {
      const empty = document.createElement('div');
      empty.className = 'phone-list-card';
      empty.innerHTML = '<div class="phone-list-meta"><strong>Solo at the festival</strong><span>Invite a friend using your URL to add & call them!</span></div>';
      this.bodyEl.appendChild(empty);
      return;
    }

    for (const [id, r] of remotes.entries()) {
      const dist = self ? Math.round(Math.hypot(r.meshGroup.position.x - self.meshGroup.position.x, r.meshGroup.position.z - self.meshGroup.position.z)) : 0;
      const isFriend = this.friends.some((f) => f.name.toLowerCase() === r.name.toLowerCase());
      const card = document.createElement('div');
      card.className = 'phone-list-card';
      card.innerHTML = `
        <div class="phone-list-meta">
          <strong>${escapeHtml(r.name)}</strong>
          <span>${dist}m away</span>
        </div>
      `;
      const btns = document.createElement('div');
      btns.className = 'phone-mini-btns';
      if (!isFriend) {
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'p-btn gold';
        addBtn.textContent = '+Add';
        addBtn.onclick = () => {
          this.socket.emit('friend-request', { targetId: id });
          addBtn.textContent = 'Sent';
          addBtn.disabled = true;
        };
        btns.appendChild(addBtn);
      }
      const dm = document.createElement('button');
      dm.type = 'button';
      dm.className = 'p-btn';
      dm.textContent = '💬';
      dm.onclick = () => { this.activeDmTargetId = id; this.openApp('chat'); };
      const cl = document.createElement('button');
      cl.type = 'button';
      cl.className = 'p-btn accept';
      cl.textContent = '📞';
      cl.onclick = () => this._startCall(id, r.name);
      btns.append(dm, cl);
      card.appendChild(btns);
      this.bodyEl.appendChild(card);
    }
  }

  _renderChat() {
    const remotes = this.getRemotePlayers();
    const selectorRow = document.createElement('div');
    selectorRow.style.cssText = 'display:flex;gap:4px;overflow-x:auto;';

    const globalBtn = document.createElement('button');
    globalBtn.type = 'button';
    globalBtn.className = `p-btn${!this.activeDmTargetId ? ' gold' : ''}`;
    globalBtn.textContent = '🌐 All';
    globalBtn.onclick = () => { this.activeDmTargetId = null; this.render(); };
    selectorRow.appendChild(globalBtn);

    for (const [id, r] of remotes.entries()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `p-btn${this.activeDmTargetId === id ? ' gold' : ''}`;
      b.textContent = r.name.slice(0, 10);
      b.onclick = () => { this.activeDmTargetId = id; this.render(); };
      selectorRow.appendChild(b);
    }
    this.bodyEl.appendChild(selectorRow);

    const log = document.createElement('div');
    log.className = 'phone-dm-log';

    if (this.activeDmTargetId) {
      const msgs = this.dmThreads.get(this.activeDmTargetId) || [];
      if (msgs.length === 0) {
        log.innerHTML = '<span style="color:#d6c5a9">Start a private chat...</span>';
      } else {
        msgs.forEach((m) => {
          const b = document.createElement('div');
          b.className = `dm-bubble ${m.fromMe ? 'me' : 'them'}`;
          b.textContent = m.text;
          log.appendChild(b);
        });
      }
    } else {
      const msgs = this.getGlobalMessages().slice(-15);
      msgs.forEach((m) => {
        const b = document.createElement('div');
        b.className = `dm-bubble ${m.channel === 'system' ? 'them' : 'them'}`;
        b.innerHTML = `<strong>${escapeHtml(m.senderName || 'Ulsavam')}:</strong> ${escapeHtml(m.text)}`;
        log.appendChild(b);
      });
    }
    this.bodyEl.appendChild(log);
    log.scrollTop = log.scrollHeight;

    const form = document.createElement('form');
    form.className = 'phone-dm-form';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.maxLength = 200;
    inp.placeholder = this.activeDmTargetId ? 'Send private message...' : 'Send to festival chat...';
    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'p-btn gold';
    sendBtn.textContent = 'Send';
    form.append(inp, sendBtn);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const txt = inp.value.trim();
      if (!txt) return;
      if (this.activeDmTargetId) {
        this.socket.emit('direct-message', { targetId: this.activeDmTargetId, text: txt });
      } else {
        this.onSendGlobalChat(txt);
      }
      inp.value = '';
    });
    this.bodyEl.appendChild(form);
  }

  _renderCall() {
    const remotes = this.getRemotePlayers();

    if (this.callState.state === 'helpline') {
      const info = document.createElement('div');
      info.className = 'phone-list-card';
      info.innerHTML = `
        <div class="phone-list-meta">
          <strong>🪔 Temple Festival Desk</strong>
          <span>Namaskaram! Explore Kochi Metro, Chenda Melam stage, or press C for Wardrobe!</span>
        </div>
      `;
      this.bodyEl.appendChild(info);
    }

    const helpCard = document.createElement('div');
    helpCard.className = 'phone-list-card';
    helpCard.innerHTML = `
      <div class="phone-list-meta">
        <strong>🪔 Ulsavam Info Helpline</strong>
        <span>Festival Guide (Always Online)</span>
      </div>
    `;
    const hBtn = document.createElement('button');
    hBtn.type = 'button';
    hBtn.className = 'p-btn accept';
    hBtn.textContent = '📞 Call';
    hBtn.onclick = () => this._startCall('__helpline__', 'Ulsavam Info Desk');
    helpCard.appendChild(hBtn);
    this.bodyEl.appendChild(helpCard);

    for (const [id, r] of remotes.entries()) {
      const card = document.createElement('div');
      card.className = 'phone-list-card';
      card.innerHTML = `
        <div class="phone-list-meta">
          <strong>${escapeHtml(r.name)}</strong>
          <span>Voice Call (Full Map Range)</span>
        </div>
      `;
      const callBtn = document.createElement('button');
      callBtn.type = 'button';
      callBtn.className = 'p-btn accept';
      callBtn.textContent = '📞 Call';
      callBtn.onclick = () => this._startCall(id, r.name);
      card.appendChild(callBtn);
      this.bodyEl.appendChild(card);
    }
  }

  _renderStyle() {
    const cfg = cloneAvatarConfig(this.getAvatarConfig());

    // Compact 6-tab bar inside Phone Customize (replaces separate Wardrobe window)
    const tabRow = document.createElement('div');
    tabRow.style.cssText = 'display:flex;gap:4px;overflow-x:auto;padding-bottom:2px;';
    [
      { id: 'outfit', label: 'Outfit' },
      { id: 'colors', label: 'Color' },
      { id: 'skin', label: 'Skin' },
      { id: 'hair', label: 'Hair' },
      { id: 'acc', label: 'Acc' },
      { id: 'emotes', label: 'Emote' }
    ].forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `p-btn${this.styleTab === t.id ? ' gold' : ''}`;
      b.textContent = t.label;
      b.onclick = () => {
        this.styleTab = t.id;
        this.render();
      };
      tabRow.appendChild(b);
    });
    this.bodyEl.appendChild(tabRow);

    if (this.styleTab === 'outfit') {
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(2,1fr);gap:6px;';
      OUTFIT_CATALOG.forEach((o) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `p-btn${cfg.outfit === o.id ? ' gold' : ''}`;
        btn.style.cssText = 'text-align:left;padding:7px 8px;';
        btn.innerHTML = `${o.icon} ${escapeHtml(o.nameEn)}<div style="font-size:9.5px;opacity:0.8">${escapeHtml(o.nameMl)}</div>`;
        btn.onclick = () => {
          this.onAvatarChange({ ...cfg, outfit: o.id, colors: { ...o.defaults } });
          this.render();
        };
        grid.appendChild(btn);
      });
      this.bodyEl.appendChild(grid);
    } else if (this.styleTab === 'colors') {
      [
        { key: 'top', label: 'Shirt / Blouse', presets: TOP_COLORS },
        { key: 'base', label: 'Mundu / Saree', presets: BASE_COLORS },
        { key: 'border', label: 'Kasavu / Zari', presets: BORDER_COLORS }
      ].forEach(({ key, label, presets }) => {
        const card = document.createElement('div');
        card.className = 'phone-list-card';
        card.style.cssText = 'flex-direction:column;align-items:stretch;gap:6px;';
        const head = document.createElement('div');
        head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:800;color:#facc15;';
        head.textContent = label;
        const wheel = document.createElement('input');
        wheel.type = 'color';
        wheel.value = cfg.colors[key];
        wheel.style.cssText = 'width:26px;height:20px;border:none;background:none;cursor:pointer;';
        wheel.oninput = () => {
          this.onAvatarChange({ ...cfg, colors: { ...cfg.colors, [key]: wheel.value } });
        };
        head.appendChild(wheel);
        card.appendChild(head);

        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:5px;flex-wrap:wrap;';
        presets.forEach((p) => {
          const sw = document.createElement('button');
          sw.type = 'button';
          sw.title = p.label;
          sw.style.cssText = `width:22px;height:22px;border-radius:50%;border:2px solid ${cfg.colors[key] === p.hex ? '#facc15' : 'rgba(255,255,255,0.25)'};background:${p.hex};cursor:pointer;`;
          sw.onclick = () => {
            this.onAvatarChange({ ...cfg, colors: { ...cfg.colors, [key]: p.hex } });
            this.render();
          };
          row.appendChild(sw);
        });
        card.appendChild(row);
        this.bodyEl.appendChild(card);
      });
    } else if (this.styleTab === 'skin') {
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(2,1fr);gap:6px;';
      SKIN_TONES.forEach((sk) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `p-btn${cfg.skin === sk.hex ? ' gold' : ''}`;
        btn.style.cssText = 'display:flex;align-items:center;gap:6px;padding:7px;';
        btn.innerHTML = `<span style="width:16px;height:16px;border-radius:50%;background:${sk.hex};border:1px solid #fff"></span>${escapeHtml(sk.label)}`;
        btn.onclick = () => {
          this.onAvatarChange({ ...cfg, skin: sk.hex });
          this.render();
        };
        grid.appendChild(btn);
      });
      this.bodyEl.appendChild(grid);
    } else if (this.styleTab === 'hair') {
      const hGrid = document.createElement('div');
      hGrid.style.cssText = 'display:grid;grid-template-columns:repeat(2,1fr);gap:6px;';
      HAIR_STYLES.forEach((h) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `p-btn${cfg.hair === h.id ? ' gold' : ''}`;
        b.textContent = `${h.icon} ${h.nameEn}`;
        b.onclick = () => {
          this.onAvatarChange({ ...cfg, hair: h.id });
          this.render();
        };
        hGrid.appendChild(b);
      });
      this.bodyEl.appendChild(hGrid);

      const cCard = document.createElement('div');
      cCard.className = 'phone-list-card';
      cCard.innerHTML = `<span style="font-size:11px;font-weight:800;color:#facc15">Hair Color</span>`;
      const cRow = document.createElement('div');
      cRow.style.cssText = 'display:flex;gap:6px;';
      HAIR_COLORS.forEach((hc) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `p-btn${(cfg.hairColor || HAIR_COLORS[0].hex) === hc.hex ? ' gold' : ''}`;
        b.textContent = hc.label.split(' ')[0];
        b.onclick = () => {
          this.onAvatarChange({ ...cfg, hairColor: hc.hex });
          this.render();
        };
        cRow.appendChild(b);
      });
      cCard.appendChild(cRow);
      this.bodyEl.appendChild(cCard);
    } else if (this.styleTab === 'acc') {
      const active = new Set(cfg.accessories || []);
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(2,1fr);gap:6px;';
      ACCESSORIES_CATALOG.forEach((acc) => {
        const on = active.has(acc.id);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `p-btn${on ? ' gold' : ''}`;
        b.style.cssText = 'text-align:left;padding:6px 7px;';
        b.textContent = `${acc.icon} ${acc.nameEn}`;
        b.onclick = () => {
          if (active.has(acc.id)) active.delete(acc.id);
          else active.add(acc.id);
          this.onAvatarChange({ ...cfg, accessories: Array.from(active) });
          this.render();
        };
        grid.appendChild(b);
      });
      this.bodyEl.appendChild(grid);
    } else if (this.styleTab === 'emotes') {
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(2,1fr);gap:6px;';
      EMOTES_CATALOG.forEach((em) => {
        const eb = document.createElement('button');
        eb.type = 'button';
        eb.className = 'p-btn';
        eb.style.padding = '8px';
        eb.textContent = `${em.icon} ${em.nameEn} (${em.key})`;
        eb.onclick = () => this.onEmote(em.id);
        grid.appendChild(eb);
      });
      this.bodyEl.appendChild(grid);
    }

    // Bottom Quick Actions
    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:6px;margin-top:4px;';
    const randBtn = document.createElement('button');
    randBtn.type = 'button';
    randBtn.className = 'p-btn gold';
    randBtn.style.flex = '1';
    randBtn.textContent = '🎲 Random';
    randBtn.onclick = () => {
      this.onAvatarChange(randomAvatarConfig());
      this.render();
    };
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'p-btn';
    resetBtn.textContent = '↺ Reset';
    resetBtn.onclick = () => {
      this.onAvatarChange(cloneAvatarConfig(DEFAULT_AVATAR_CONFIG));
      this.render();
    };
    actions.append(randBtn, resetBtn);
    this.bodyEl.appendChild(actions);
  }
}
