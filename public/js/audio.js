/**
 * Spatial 3D Kerala Ulsavam Audio Engine (Web Audio API)
 * - Realistic multi-layered Chenda Melam (Valanthala, Edanthala, Ilathalam, Kombu),
 *   Temple Bells, Elephant Mani bells, Theyyam Kavu drums, Arabian Sea surf, and Munnar Waterfall.
 * - Real-time 3D distance attenuation, stereo panning (tracks 360 cameraYaw),
 *   and air-absorption lowpass filtering: loud & crisp up close, fades naturally with distance.
 */
export class FestivalAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.longNoiseBuffer = null;

    this.isPlaying = false;
    this.isMuted = false;
    this.volume = 0.68;
    this.stepIndex = 0;
    this.timerId = null;
    this.beatEnergy = 0;

    // Spatial buses keyed by id
    this.buses = new Map();
    this.ambientNodesStarted = false;

    // Listener state (updated every frame from main.js)
    this.listenerX = 0;
    this.listenerZ = 24;
    this.listenerYaw = 0;
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();

    // Master dynamics compressor for punchy close-range drums without clipping
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.18;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.isMuted ? 0 : this.volume;

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Short noise buffer for drum stick transients & cymbals
    const sr = this.ctx.sampleRate;
    const shortLen = Math.floor(sr * 0.45);
    this.noiseBuffer = this.ctx.createBuffer(1, shortLen, sr);
    const shortData = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < shortLen; i++) {
      shortData[i] = Math.random() * 2 - 1;
    }

    // Looping pink-ish noise buffer (4s) for ocean waves & waterfall
    const longLen = Math.floor(sr * 4);
    this.longNoiseBuffer = this.ctx.createBuffer(1, longLen, sr);
    const longData = this.longNoiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < longLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      longData[i] = (b0 + b1 + b2 + white * 0.12) * 0.65;
    }

    // Create spatial audio buses for landmarks across Kerala
    this._createSpatialBus('chenda-stage', {
      x: -20, z: -4, nearDist: 7, maxDist: 88, rolloff: 1.55, baseGain: 1.35
    });
    this._createSpatialBus('thrissur-temple', {
      x: 0, z: -28, nearDist: 7, maxDist: 66, rolloff: 1.5, baseGain: 1.05
    });
    this._createSpatialBus('trivandrum-temple', {
      x: 10, z: 218, nearDist: 7, maxDist: 62, rolloff: 1.5, baseGain: 1.0
    });
    this._createSpatialBus('elephants', {
      x: 0, z: -11, nearDist: 5, maxDist: 34, rolloff: 1.6, baseGain: 0.75
    });
    this._createSpatialBus('kannur-kavu', {
      x: -44, z: -172, nearDist: 6, maxDist: 64, rolloff: 1.5, baseGain: 1.1
    });
    this._createSpatialBus('munnar-waterfall', {
      x: 57, z: 46, nearDist: 8, maxDist: 58, rolloff: 1.45, baseGain: 0.9
    });
    this._createSpatialBus('arabian-sea', {
      // Dynamic coast X tracked by listener Z; updated in updateListener
      x: -60, z: 0, nearDist: 10, maxDist: 65, rolloff: 1.35, baseGain: 0.65, isCoast: true
    });
    this._createSpatialBus('kochi-metro', {
      x: -24, z: 46, nearDist: 9, maxDist: 64, rolloff: 1.5, baseGain: 0.9
    });
    this.metroRumbleGain = null;
  }

  _createSpatialBus(id, cfg) {
    const gainNode = this.ctx.createGain();
    gainNode.gain.value = 0;

    const filterNode = this.ctx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.value = 16000;
    filterNode.Q.value = 0.7;

    const pannerNode = this.ctx.createStereoPanner();
    pannerNode.pan.value = 0;

    gainNode.connect(filterNode);
    filterNode.connect(pannerNode);
    pannerNode.connect(this.compressor);

    this.buses.set(id, {
      ...cfg,
      gainNode,
      filterNode,
      pannerNode,
      currentLevel: 0
    });
  }

  async start() {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      try {
        await Promise.race([
          this.ctx.resume(),
          new Promise((resolve) => setTimeout(resolve, 250))
        ]);
      } catch (_e) {
        // Browsers may defer audio unlock until next gesture
      }
    }

    if (!this.ambientNodesStarted) {
      this._startContinuousAmbience();
      this.ambientNodesStarted = true;
    }

    if (this.isPlaying) return;
    this.isPlaying = true;
    const stepMs = 148; // ~101 BPM crisp Chempada / Panchari tempo
    this.timerId = setInterval(() => this._tick(), stepMs);
    this.updateListener(this.listenerX, this.listenerZ, this.listenerYaw);
  }

  stop() {
    this.isPlaying = false;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  setMuted(muted) {
    this.isMuted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.isMuted ? 0 : this.volume,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  toggleMute() {
    this.setMuted(!this.isMuted);
    if (!this.isMuted && !this.isPlaying) {
      this.start();
    }
    return this.isMuted;
  }

  setVolume(val01) {
    this.volume = Math.max(0, Math.min(1, val01));
    if (this.masterGain && this.ctx && !this.isMuted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
  }

  /**
   * Called every animation frame with player position & 360 look yaw
   * to adjust distance volume, stereo pan, and air-absorption cutoff.
   */
  updateListener(x, z, yaw) {
    this.listenerX = x;
    this.listenerZ = z;
    this.listenerYaw = yaw;

    if (!this.ctx || this.buses.size === 0) return;
    const now = this.ctx.currentTime;

    // Listener right vector from cameraYaw (0 = facing North -Z)
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    for (const bus of this.buses.values()) {
      let sx = bus.x;
      let sz = bus.z;

      // Approximate western Arabian Sea coastline X based on player Z
      if (bus.isCoast) {
        sx = -55 + (z > 0 ? Math.min(25, z * 0.14) : 0);
        sz = z;
      }

      const dx = sx - x;
      const dz = sz - z;
      const dist = Math.hypot(dx, dz);

      // Smooth inverse-distance style falloff
      let norm = 0;
      if (dist <= bus.nearDist) {
        norm = 1;
      } else if (dist < bus.maxDist) {
        const t = 1 - (dist - bus.nearDist) / (bus.maxDist - bus.nearDist);
        norm = Math.pow(Math.max(0, t), bus.rolloff);
      }

      const targetGain = norm * bus.baseGain;
      bus.currentLevel = norm;
      bus.gainNode.gain.setTargetAtTime(targetGain, now, 0.06);

      // Air absorption: crisp bright treble up close, warm muffled thump from afar
      const targetCutoff = 450 + norm * norm * 16500;
      bus.filterNode.frequency.setTargetAtTime(targetCutoff, now, 0.08);

      // Stereo pan (-1 left ear to +1 right ear)
      let pan = 0;
      if (dist > 0.5) {
        const dirX = dx / dist;
        const dirZ = dz / dist;
        pan = Math.max(-0.92, Math.min(0.92, dirX * rightX + dirZ * rightZ));
      }
      bus.pannerNode.pan.setTargetAtTime(pan, now, 0.06);
    }
  }

  getBeatEnergy() {
    this.beatEnergy *= 0.9;
    return this.beatEnergy;
  }

  _startContinuousAmbience() {
    if (!this.ctx || !this.longNoiseBuffer) return;

    // 1. Arabian Sea surf (LFO-swept lowpass pink noise)
    const seaBus = this.buses.get('arabian-sea');
    if (seaBus) {
      const seaSrc = this.ctx.createBufferSource();
      seaSrc.buffer = this.longNoiseBuffer;
      seaSrc.loop = true;

      const seaFilter = this.ctx.createBiquadFilter();
      seaFilter.type = 'lowpass';
      seaFilter.frequency.value = 520;

      const waveLfo = this.ctx.createOscillator();
      waveLfo.frequency.value = 0.16; // ~6s wave swell
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 260;
      waveLfo.connect(lfoGain);
      lfoGain.connect(seaFilter.frequency);

      seaSrc.connect(seaFilter);
      seaFilter.connect(seaBus.gainNode);
      seaSrc.start();
      waveLfo.start();
    }

    // 2. Munnar Waterfall steady cascade
    const fallBus = this.buses.get('munnar-waterfall');
    if (fallBus) {
      const fallSrc = this.ctx.createBufferSource();
      fallSrc.buffer = this.longNoiseBuffer;
      fallSrc.loop = true;

      const fallFilter = this.ctx.createBiquadFilter();
      fallFilter.type = 'bandpass';
      fallFilter.frequency.value = 1150;
      fallFilter.Q.value = 0.55;

      fallSrc.connect(fallFilter);
      fallFilter.connect(fallBus.gainNode);
      fallSrc.start();
    }

    // 3. Kochi Metro electric traction hum + steel rail rumble (modulated by nearest train speed)
    const metroBus = this.buses.get('kochi-metro');
    if (metroBus) {
      const rumbleSrc = this.ctx.createBufferSource();
      rumbleSrc.buffer = this.longNoiseBuffer;
      rumbleSrc.loop = true;

      const rumbleFilter = this.ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 180;

      this.metroRumbleGain = this.ctx.createGain();
      this.metroRumbleGain.gain.value = 0;

      rumbleSrc.connect(rumbleFilter);
      rumbleFilter.connect(this.metroRumbleGain);
      this.metroRumbleGain.connect(metroBus.gainNode);
      rumbleSrc.start();
    }
  }

  updateMetroAudio(trainPos, trainSpeed) {
    const bus = this.buses.get('kochi-metro');
    if (!bus || !this.ctx) return;
    if (trainPos) {
      bus.x = trainPos.x;
      bus.z = trainPos.z;
    }
    if (this.metroRumbleGain) {
      const speedNorm = Math.min(1, Math.max(0, trainSpeed / 12.5));
      this.metroRumbleGain.gain.setTargetAtTime(speedNorm * 0.55, this.ctx.currentTime, 0.08);
    }
  }

  playMetroArrivalDing(x, z) {
    const bus = this.buses.get('kochi-metro');
    if (!bus || !this.ctx || this.isMuted || !this.isPlaying) return;
    const dist = Math.hypot(x - this.listenerX, z - this.listenerZ);
    if (dist > 68) return;
    const now = this.ctx.currentTime;
    // Two-tone metro station arrival chime (B5 -> G#5)
    [987.77, 830.61].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = now + idx * 0.24;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.65);
      osc.connect(g);
      g.connect(bus.gainNode);
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }

  playMetroHorn(x, z) {
    const bus = this.buses.get('kochi-metro');
    if (!bus || !this.ctx || this.isMuted || !this.isPlaying) return;
    const dist = Math.hypot(x - this.listenerX, z - this.listenerZ);
    if (dist > 72) return;
    const now = this.ctx.currentTime;
    [349.23, 440].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.value = 950;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.12, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.55);
      osc.connect(filter);
      filter.connect(g);
      g.connect(bus.gainNode);
      osc.start(now);
      osc.stop(now + 0.6);
    });
  }

  _tick() {
    if (!this.ctx || !this.isPlaying || this.isMuted) return;

    const now = this.ctx.currentTime;
    const step = this.stepIndex % 16;
    const bar = Math.floor(this.stepIndex / 16);

    const stageBus = this.buses.get('chenda-stage');
    if (stageBus && stageBus.currentLevel > 0.01) {
      // Edanthala (deep bass Chenda)
      if (step === 0 || step === 6 || step === 10 || (bar % 2 === 1 && step === 14)) {
        const lvl = step === 0 ? 1.0 : 0.78;
        this._playEdanthala(stageBus.gainNode, now, lvl);
        this.beatEnergy = Math.max(this.beatEnergy, lvl * stageBus.currentLevel);
      }

      // Valanthala (crisp high treble Chenda stick hits)
      const valaPattern = [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1];
      if (valaPattern[step]) {
        const accent = step % 4 === 0 ? 1.0 : 0.65;
        this._playValanthala(stageBus.gainNode, now, accent);
        this.beatEnergy = Math.max(this.beatEnergy, accent * 0.7 * stageBus.currentLevel);
      }

      // Ilathalam (metallic brass cymbals)
      if (step % 4 === 0 || (bar % 2 === 1 && step === 14)) {
        this._playIlathalam(stageBus.gainNode, now, step === 0 ? 0.62 : 0.42);
      }

      // Kombu (curved brass horn call) every 4 bars
      if (bar % 4 === 0 && step === 0) {
        this._playKombu(stageBus.gainNode, now);
      }
    }

    // Kannur Theyyam Kavu ritual drumming when near Kannur
    const kavuBus = this.buses.get('kannur-kavu');
    if (kavuBus && kavuBus.currentLevel > 0.02) {
      if (step === 0 || step === 3 || step === 8 || step === 11) {
        this._playEdanthala(kavuBus.gainNode, now, 0.85);
      }
      if (step === 0 || step === 4 || step === 8 || step === 12) {
        this._playIlathalam(kavuBus.gainNode, now, 0.45);
      }
    }

    // Thrissur & Trivandrum Temple Bells (periodic deep bronze chime)
    if (bar % 4 === 1 && step === 0) {
      const tBus = this.buses.get('thrissur-temple');
      if (tBus && tBus.currentLevel > 0.02) this._playTempleBell(tBus.gainNode, now);
      const tvBus = this.buses.get('trivandrum-temple');
      if (tvBus && tvBus.currentLevel > 0.02) this._playTempleBell(tvBus.gainNode, now);
    }

    // Elephant ceremonial neck/chain bells (Mani)
    if (bar % 2 === 0 && (step === 4 || step === 12)) {
      const elBus = this.buses.get('elephants');
      if (elBus && elBus.currentLevel > 0.04) {
        this._playElephantMani(elBus.gainNode, now);
      }
    }

    this.stepIndex++;
  }

  _playEdanthala(dest, time, gainLevel) {
    // Deep warm drum body + membrane fundamental + stick thud
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(142, time);
    subOsc.frequency.exponentialRampToValueAtTime(54, time + 0.14);

    subGain.gain.setValueAtTime(0.001, time);
    subGain.gain.linearRampToValueAtTime(0.65 * gainLevel, time + 0.01);
    subGain.gain.exponentialRampToValueAtTime(0.001, time + 0.34);

    subOsc.connect(subGain);
    subGain.connect(dest);
    subOsc.start(time);
    subOsc.stop(time + 0.36);

    // Warm overtone resonance
    const bodyOsc = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(195, time);
    bodyOsc.frequency.exponentialRampToValueAtTime(92, time + 0.11);

    bodyGain.gain.setValueAtTime(0.28 * gainLevel, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(dest);
    bodyOsc.start(time);
    bodyOsc.stop(time + 0.22);
  }

  _playValanthala(dest, time, gainLevel) {
    // High-tension hide crack (fundamental + overtone)
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, time);
    osc.frequency.exponentialRampToValueAtTime(215, time + 0.075);

    oscGain.gain.setValueAtTime(0.36 * gainLevel, time);
    oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);

    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.13);

    // Crisp wooden stick-on-hide snap transient
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 2350;
      filter.Q.value = 2.0;

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.38 * gainLevel, time);
      nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.065);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(dest);
      noise.start(time);
      noise.stop(time + 0.075);
    }
  }

  _playIlathalam(dest, time, gainLevel) {
    // Real metallic cymbal shimmer using inharmonic bronze partials + high-passed noise
    const partials = [2960, 4210, 5690];
    partials.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      g.gain.setValueAtTime((0.055 / (idx + 1)) * gainLevel, time);
      g.gain.exponentialRampToValueAtTime(0.0005, time + 0.22);
      osc.connect(g);
      g.connect(dest);
      osc.start(time);
      osc.stop(time + 0.24);
    });

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22 * gainLevel, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.26);
      noise.connect(hp);
      hp.connect(g);
      g.connect(dest);
      noise.start(time);
      noise.stop(time + 0.28);
    }
  }

  _playKombu(dest, time) {
    // Dual detuned curved brass horn swell
    [0, 1.006].forEach((detuneMult, idx) => {
      const m = detuneMult || 1;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(196 * m, time);
      osc.frequency.linearRampToValueAtTime(246.94 * m, time + 0.24);
      osc.frequency.setValueAtTime(246.94 * m, time + 0.72);
      osc.frequency.linearRampToValueAtTime(293.66 * m, time + 1.02);

      filter.type = 'bandpass';
      filter.frequency.value = 780;
      filter.Q.value = 1.4;

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.09, time + 0.16);
      gain.gain.setValueAtTime(idx === 0 ? 0.12 : 0.08, time + 0.88);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 1.4);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + 1.45);
    });
  }

  _playTempleBell(dest, time) {
    // Deep bronze temple bell partials
    [523.25, 1046.5, 1568, 2217].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.14 / (idx + 1), time);
      gain.gain.exponentialRampToValueAtTime(0.0005, time + (1.9 - idx * 0.25));
      osc.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + 2.0);
    });
  }

  _playElephantMani(dest, time) {
    [1380, 2110].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.08 / (idx + 1), time);
      gain.gain.exponentialRampToValueAtTime(0.0005, time + 0.45);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + 0.48);
    });
  }
}
