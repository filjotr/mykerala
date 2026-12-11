/**
 * WebRTC Push-to-Talk Proximity Voice Chat Manager
 * Connects nearby players via Socket.io signaling and attenuates incoming audio
 * smoothly based on 3D distance.
 */
export class ProximityVoiceManager {
  constructor(socket, { proximityRadius = 24, onStatusChange, onError } = {}) {
    this.socket = socket;
    this.proximityRadius = proximityRadius;
    this.onStatusChange = onStatusChange || (() => {});
    this.onError = onError || (() => {});

    this.enabled = false;
    this.talking = false;
    this.localStream = null;
    this.directCallPeerId = null;
    this.peers = new Map(); // remoteId -> { pc, audioEl }

    this.rtcConfig = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    };

    this._bindSignaling();
  }

  _bindSignaling() {
    this.socket.on('webrtc-offer', async ({ fromId, offer }) => {
      if (!this.enabled || !this.localStream) return;
      try {
        const pc = this._getOrCreatePeer(fromId);
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.socket.emit('webrtc-answer', { targetId: fromId, answer });
      } catch (err) {
        console.warn('WebRTC offer error:', err);
      }
    });

    this.socket.on('webrtc-answer', async ({ fromId, answer }) => {
      const peer = this.peers.get(fromId);
      if (!peer) return;
      try {
        await peer.pc.setRemoteDescription(new RTCSessionDescription(answer));
      } catch (err) {
        console.warn('WebRTC answer error:', err);
      }
    });

    this.socket.on('webrtc-ice-candidate', async ({ fromId, candidate }) => {
      const peer = this.peers.get(fromId);
      if (!peer || !candidate) return;
      try {
        await peer.pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('ICE candidate error:', err);
      }
    });
  }

  async enable() {
    if (this.enabled) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.onError('Voice chat requires HTTPS or localhost with microphone support.');
      return false;
    }

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      // Start muted until Push-to-Talk is held
      this._setMicTracksEnabled(false);
      this.enabled = true;
      this.onStatusChange({ enabled: true, talking: false });
      return true;
    } catch (err) {
      this.onError('Microphone permission denied or unavailable.');
      return false;
    }
  }

  async setDirectCallPeer(peerId, initiateOffer = false) {
    this.directCallPeerId = peerId || null;
    if (this.directCallPeerId && !this.enabled) {
      await this.enable();
    }
    if (this.directCallPeerId && this.enabled) {
      this._setMicTracksEnabled(true);
      this.talking = true;
      this.socket.emit('voice-state', { speaking: true });
      this.onStatusChange({ enabled: true, talking: true });
      if (initiateOffer && !this.peers.has(this.directCallPeerId)) {
        this._initiateOffer(this.directCallPeerId);
      }
    }
  }

  clearDirectCall(peerId = null) {
    const idToClear = peerId || this.directCallPeerId;
    this.directCallPeerId = null;
    if (this.enabled && this.talking) {
      this._setMicTracksEnabled(false);
      this.talking = false;
      this.socket.emit('voice-state', { speaking: false });
      this.onStatusChange({ enabled: true, talking: false });
    }
    if (idToClear) {
      this.removePeer(idToClear);
    }
  }

  disable() {
    this.directCallPeerId = null;
    this.setTalking(false);
    this.enabled = false;
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    for (const remoteId of this.peers.keys()) {
      this.removePeer(remoteId);
    }
    this.onStatusChange({ enabled: false, talking: false });
  }

  setTalking(isTalking) {
    if (!this.enabled || !this.localStream) return;
    const next = Boolean(isTalking);
    if (next === this.talking) return;
    this.talking = next;
    this._setMicTracksEnabled(next);
    this.socket.emit('voice-state', { speaking: next });
    this.onStatusChange({ enabled: true, talking: next });
  }

  _setMicTracksEnabled(active) {
    if (!this.localStream) return;
    this.localStream.getAudioTracks().forEach((track) => {
      track.enabled = active;
    });
  }

  _getOrCreatePeer(remoteId) {
    if (this.peers.has(remoteId)) {
      return this.peers.get(remoteId).pc;
    }

    const pc = new RTCPeerConnection(this.rtcConfig);
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.playsInline = true;
    audioEl.volume = 0;

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.socket.emit('webrtc-ice-candidate', {
          targetId: remoteId,
          candidate: event.candidate
        });
      }
    };

    pc.ontrack = (event) => {
      audioEl.srcObject = event.streams[0];
      audioEl.play().catch(() => {});
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.removePeer(remoteId);
      }
    };

    this.peers.set(remoteId, { pc, audioEl });
    return pc;
  }

  removePeer(remoteId) {
    const peer = this.peers.get(remoteId);
    if (!peer) return;
    try {
      peer.pc.close();
      peer.audioEl.srcObject = null;
      peer.audioEl.remove();
    } catch (_e) {
      // ignore cleanup error
    }
    this.peers.delete(remoteId);
  }

  /**
   * Called periodically from game loop: connects to nearby peers (deterministic
   * initiator rule: lower socket ID creates offer) and updates spatial volume.
   */
  syncProximity(selfId, selfPos, remotePlayersMap) {
    if (!this.enabled || !selfId) return;

    for (const [remoteId, remote] of remotePlayersMap.entries()) {
      const dx = remote.meshGroup.position.x - selfPos.x;
      const dz = remote.meshGroup.position.z - selfPos.z;
      const dist = Math.sqrt(dx * dx + dz * dz);

      if (remoteId === this.directCallPeerId) {
        if (!this.peers.has(remoteId) && selfId < remoteId) {
          this._initiateOffer(remoteId);
        }
        const peer = this.peers.get(remoteId);
        if (peer) peer.audioEl.volume = 1;
        continue;
      }

      if (dist <= this.proximityRadius) {
        // Connect if not already connected, using deterministic offerer
        if (!this.peers.has(remoteId) && selfId < remoteId) {
          this._initiateOffer(remoteId);
        }
        const peer = this.peers.get(remoteId);
        if (peer) {
          const atten = Math.max(0, Math.min(1, 1 - dist / this.proximityRadius));
          peer.audioEl.volume = atten * atten;
        }
      } else if (this.peers.has(remoteId)) {
        // Out of proximity range -> disconnect peer to save bandwidth
        this.removePeer(remoteId);
      }
    }

    // Clean up peers that left
    for (const remoteId of this.peers.keys()) {
      if (!remotePlayersMap.has(remoteId)) {
        this.removePeer(remoteId);
      }
    }
  }

  async _initiateOffer(remoteId) {
    try {
      const pc = this._getOrCreatePeer(remoteId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.socket.emit('webrtc-offer', { targetId: remoteId, offer });
    } catch (err) {
      console.warn('Failed to create WebRTC offer:', err);
    }
  }
}
