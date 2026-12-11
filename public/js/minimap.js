import {
  KERALA_DISTRICTS,
  KERALA_LAND_POLYGON,
  HIGHWAY_WAYPOINTS,
  RAILWAY_WAYPOINTS,
  METRO_WAYPOINTS,
  TRANSIT_STATIONS
} from './kerala-map-data.js';

/**
 * Renders the live corner Kerala minimap and the interactive Full Kerala 14-District
 * Map Modal with one-click Fast Travel across Kasaragod -> Thiruvananthapuram.
 */
export class KeralaMapUI {
  constructor({ onTeleport } = {}) {
    this.onTeleport = onTeleport || (() => {});
    this.miniCanvas = document.getElementById('kerala-minimap-canvas');
    this.miniCtx = this.miniCanvas.getContext('2d');

    this.fullModal = document.getElementById('kerala-map-modal');
    this.fullCanvas = document.getElementById('kerala-fullmap-canvas');
    this.fullCtx = this.fullCanvas.getContext('2d');
    this.districtListEl = document.getElementById('kerala-district-list');
    this.btnOpenMap = document.getElementById('btn-kerala-map');
    this.btnCloseMap = document.getElementById('btn-close-map');
    this.miniWrapper = document.getElementById('minimap-widget');

    this.isOpen = false;
    this._bindEvents();
    this._buildDistrictButtons();
  }

  _bindEvents() {
    this.miniWrapper.addEventListener('click', () => this.open());
    if (this.btnOpenMap) this.btnOpenMap.addEventListener('click', () => this.toggle());
    this.btnCloseMap.addEventListener('click', () => this.close());
    this.fullModal.addEventListener('click', (e) => {
      if (e.target === this.fullModal) this.close();
    });

    // Click directly on the Full Kerala Map canvas to fast-travel to nearest district or spot
    this.fullCanvas.addEventListener('click', (e) => {
      const rect = this.fullCanvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * this.fullCanvas.width;
      const py = ((e.clientY - rect.top) / rect.height) * this.fullCanvas.height;
      const worldPt = this._canvasToWorld(px, py, this.fullCanvas.width, this.fullCanvas.height);

      // Snap to district if clicked near its pin, else teleport directly to clicked point inside bounds
      let target = null;
      for (const d of KERALA_DISTRICTS) {
        const dist = Math.hypot(d.x - worldPt.x, d.z - worldPt.z);
        if (dist < 22) {
          target = { name: d.name, landmark: d.landmark, x: d.spawnX, z: d.spawnZ };
          break;
        }
      }
      if (!target) {
        target = {
          name: 'Kerala Custom Spot',
          landmark: `(${Math.round(worldPt.x)}, ${Math.round(worldPt.z)})`,
          x: Math.max(-135, Math.min(135, worldPt.x)),
          z: Math.max(-235, Math.min(235, worldPt.z))
        };
      }
      this.onTeleport(target);
      this.close();
    });
  }

  _buildDistrictButtons() {
    this.districtListEl.innerHTML = '';
    [...TRANSIT_STATIONS, ...KERALA_DISTRICTS].forEach((d) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'district-btn';
      btn.innerHTML = `
        <span class="dist-icon">${d.icon}</span>
        <span class="dist-meta">
          <strong>${d.name}</strong>
          <small>${d.landmark}</small>
        </span>
      `;
      btn.addEventListener('click', () => {
        this.onTeleport({ name: d.name, landmark: d.landmark, x: d.spawnX, z: d.spawnZ });
        this.close();
      });
      this.districtListEl.appendChild(btn);
    });
  }

  open() {
    this.isOpen = true;
    this.fullModal.classList.remove('hidden');
  }

  close() {
    this.isOpen = false;
    this.fullModal.classList.add('hidden');
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  _worldToCanvas(wx, wz, w, h) {
    // Map world X [-125..125] and Z [-250..250] cleanly onto canvas
    const x = ((wx + 125) / 250) * w;
    const y = ((wz + 250) / 500) * h;
    return { x, y };
  }

  _canvasToWorld(cx, cy, w, h) {
    const x = (cx / w) * 250 - 125;
    const z = (cy / h) * 500 - 250;
    return { x, z };
  }

  render(selfPos, cameraYaw, remotePlayersMap) {
    this._drawMap(this.miniCtx, this.miniCanvas.width, this.miniCanvas.height, selfPos, cameraYaw, remotePlayersMap, false);
    if (this.isOpen) {
      this._drawMap(this.fullCtx, this.fullCanvas.width, this.fullCanvas.height, selfPos, cameraYaw, remotePlayersMap, true);
    }
  }

  _drawMap(ctx, w, h, selfPos, cameraYaw, remotePlayersMap, detailed) {
    // Arabian Sea background
    ctx.fillStyle = '#082f49';
    ctx.fillRect(0, 0, w, h);

    // Kerala landmass polygon
    ctx.beginPath();
    KERALA_LAND_POLYGON.forEach(([wx, wz], idx) => {
      const p = this._worldToCanvas(wx, wz, w, h);
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = '#1f4d28';
    ctx.fill();
    ctx.lineWidth = detailed ? 3 : 1.8;
    ctx.strokeStyle = '#d6b27c';
    ctx.stroke();

    // NH-66 Spine hint
    ctx.beginPath();
    HIGHWAY_WAYPOINTS.forEach(([wx, wz], idx) => {
      const p = this._worldToCanvas(wx, wz, w, h);
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
    ctx.lineWidth = detailed ? 2 : 1;
    ctx.stroke();

    // Kerala Railway Line (dashed cyan-white rail corridor)
    ctx.save();
    ctx.setLineDash(detailed ? [6, 4] : [3, 2]);
    ctx.beginPath();
    RAILWAY_WAYPOINTS.forEach(([wx, wz], idx) => {
      const p = this._worldToCanvas(wx, wz, w, h);
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
    ctx.lineWidth = detailed ? 2 : 1;
    ctx.stroke();
    ctx.restore();

    // Kochi Metro Aqua Line
    ctx.beginPath();
    METRO_WAYPOINTS.forEach(([wx, wz], idx) => {
      const p = this._worldToCanvas(wx, wz, w, h);
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = detailed ? 3.2 : 1.6;
    ctx.stroke();

    // Railway & Metro Stations
    TRANSIT_STATIONS.forEach((st) => {
      const p = this._worldToCanvas(st.x, st.z, w, h);
      ctx.fillStyle = st.color;
      const sz = detailed ? 8 : 3.5;
      ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
    });

    // District pins
    KERALA_DISTRICTS.forEach((d) => {
      const p = this._worldToCanvas(d.x, d.z, w, h);
      ctx.beginPath();
      ctx.arc(p.x, p.y, detailed ? 5.5 : 2.3, 0, Math.PI * 2);
      ctx.fillStyle = d.id === 'thrissur' ? '#fbbf24' : d.color;
      ctx.fill();
      if (detailed) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(d.name, p.x + 8, p.y + 4);
      }
    });

    // Remote online players
    if (remotePlayersMap) {
      for (const remote of remotePlayersMap.values()) {
        const p = this._worldToCanvas(remote.meshGroup.position.x, remote.meshGroup.position.z, w, h);
        ctx.beginPath();
        ctx.arc(p.x, p.y, detailed ? 4.5 : 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
      }
    }

    // Local Player position + 360 look cone
    if (selfPos) {
      const sp = this._worldToCanvas(selfPos.x, selfPos.z, w, h);

      // Look direction cone (cameraYaw = 0 points North / -Z = -Y on canvas)
      const lookAngle = -Math.PI / 2 - cameraYaw;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.arc(sp.x, sp.y, detailed ? 22 : 12, lookAngle - 0.42, lookAngle + 0.42);
      ctx.closePath();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(sp.x, sp.y, detailed ? 6 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fde047';
      ctx.fill();
      ctx.strokeStyle = '#1c0f08';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}
