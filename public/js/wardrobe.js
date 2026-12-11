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

export const AVATAR_STORAGE_KEY = 'ulsavam_avatar_v2';
export const NAME_STORAGE_KEY = 'ulsavam_name_v2';

export function loadSavedAvatarConfig() {
  try {
    const raw = localStorage.getItem(AVATAR_STORAGE_KEY);
    if (raw) return cloneAvatarConfig(JSON.parse(raw));
  } catch (_e) {
    // ignore storage parse error
  }
  return cloneAvatarConfig(DEFAULT_AVATAR_CONFIG);
}

export function saveAvatarConfig(cfg) {
  try {
    localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(cfg));
  } catch (_e) {
    // ignore quota error
  }
}

/**
 * Roblox-style In-Game Wardrobe Side Drawer / Mobile Landscape Sheet.
 */
export class WardrobeUI {
  constructor({ initialConfig, onChange, onEmote, onToggleOpen } = {}) {
    this.config = cloneAvatarConfig(initialConfig);
    this.onChange = onChange || (() => {});
    this.onEmote = onEmote || (() => {});
    this.onToggleOpen = onToggleOpen || (() => {});

    this.isOpen = false;
    this.activeTab = 'outfit';

    this.drawerEl = document.getElementById('wardrobe-drawer');
    this.btnOpen = document.getElementById('btn-wardrobe');
    this.btnClose = document.getElementById('btn-close-wardrobe');
    this.tabsEl = document.getElementById('wardrobe-tabs');
    this.bodyEl = document.getElementById('wardrobe-body');
    this.btnSave = document.getElementById('btn-wardrobe-save');
    this.btnReset = document.getElementById('btn-wardrobe-reset');
    this.btnRandom = document.getElementById('btn-wardrobe-random');
    this.toastEl = document.getElementById('wardrobe-toast');

    this._bindEvents();
    this.renderBody();
  }

  _bindEvents() {
    if (this.btnOpen) this.btnOpen.addEventListener('click', () => this.toggle());
    this.btnClose.addEventListener('click', () => this.close());

    this.tabsEl.querySelectorAll('.wardrobe-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        this.activeTab = tab.dataset.tab;
        this.tabsEl.querySelectorAll('.wardrobe-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        this.renderBody();
      });
    });

    this.btnSave.addEventListener('click', () => {
      saveAvatarConfig(this.config);
      this._flashToast('Saved! സേവ് ചെയ്തു ✓');
    });

    this.btnReset.addEventListener('click', () => {
      this.config = cloneAvatarConfig(DEFAULT_AVATAR_CONFIG);
      this._applyAndSync();
      this.renderBody();
      this._flashToast('Reset to Default');
    });

    this.btnRandom.addEventListener('click', () => {
      this.config = randomAvatarConfig();
      this._applyAndSync();
      this.renderBody();
    });
  }

  open() {
    this.isOpen = true;
    this.drawerEl.classList.remove('hidden');
    if (this.btnOpen) this.btnOpen.classList.add('active');
    this.onToggleOpen(true);
  }

  close() {
    this.isOpen = false;
    this.drawerEl.classList.add('hidden');
    if (this.btnOpen) this.btnOpen.classList.remove('active');
    this.onToggleOpen(false);
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  _applyAndSync() {
    saveAvatarConfig(this.config);
    this.onChange(cloneAvatarConfig(this.config));
  }

  _flashToast(msg) {
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 1500);
  }

  renderBody() {
    this.bodyEl.innerHTML = '';

    if (this.activeTab === 'outfit') {
      this._renderOutfits();
    } else if (this.activeTab === 'colors') {
      this._renderColors();
    } else if (this.activeTab === 'skin') {
      this._renderSkin();
    } else if (this.activeTab === 'hair') {
      this._renderHair();
    } else if (this.activeTab === 'accessories') {
      this._renderAccessories();
    } else if (this.activeTab === 'emotes') {
      this._renderEmotes();
    }
  }

  _renderOutfits() {
    const sections = [
      { group: 'men', title: 'Men · പുരുഷ വേഷം' },
      { group: 'women', title: 'Women · സ്ത്രീ വേഷം' }
    ];

    sections.forEach((sec) => {
      const heading = document.createElement('div');
      heading.className = 'wardrobe-section-title';
      heading.textContent = sec.title;
      this.bodyEl.appendChild(heading);

      const grid = document.createElement('div');
      grid.className = 'wardrobe-grid';

      OUTFIT_CATALOG.filter((o) => o.group === sec.group).forEach((o) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `wardrobe-card${this.config.outfit === o.id ? ' selected' : ''}`;
        card.innerHTML = `
          <span class="w-icon">${o.icon}</span>
          <span class="w-en">${o.nameEn}</span>
          <span class="w-ml">${o.nameMl}</span>
        `;
        card.addEventListener('click', () => {
          this.config.outfit = o.id;
          this.config.colors = { ...o.defaults };
          this._applyAndSync();
          this.renderBody();
        });
        grid.appendChild(card);
      });

      this.bodyEl.appendChild(grid);
    });
  }

  _renderColors() {
    const groups = [
      { key: 'top', title: 'Shirt / Blouse · ഷർട്ട് / ബ്ലൗസ്', presets: TOP_COLORS },
      { key: 'border', title: 'Kasavu / Zari Border · കര / കസവ്', presets: BORDER_COLORS },
      { key: 'base', title: 'Saree / Mundu Cloth · മുണ്ട് / സാരി', presets: BASE_COLORS }
    ];

    groups.forEach((g) => {
      const block = document.createElement('div');
      block.className = 'color-block';

      const header = document.createElement('div');
      header.className = 'wardrobe-section-title';
      header.textContent = g.title;
      block.appendChild(header);

      const row = document.createElement('div');
      row.className = 'wardrobe-swatch-row';

      g.presets.forEach((p) => {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = `w-swatch${this.config.colors[g.key].toLowerCase() === p.hex.toLowerCase() ? ' selected' : ''}`;
        sw.style.background = p.hex;
        sw.title = p.label;
        sw.addEventListener('click', () => {
          this.config.colors[g.key] = p.hex;
          this._applyAndSync();
          this.renderBody();
        });
        row.appendChild(sw);
      });

      // Full custom color wheel picker
      const wheelWrap = document.createElement('label');
      wheelWrap.className = 'color-wheel-pill';
      wheelWrap.title = 'Custom Color Wheel';
      wheelWrap.innerHTML = `<span>🎨 Custom</span>`;
      const input = document.createElement('input');
      input.type = 'color';
      input.value = this.config.colors[g.key];
      input.addEventListener('input', (e) => {
        this.config.colors[g.key] = e.target.value;
        this._applyAndSync();
      });
      wheelWrap.appendChild(input);
      row.appendChild(wheelWrap);

      block.appendChild(row);
      this.bodyEl.appendChild(block);
    });
  }

  _renderSkin() {
    const title = document.createElement('div');
    title.className = 'wardrobe-section-title';
    title.textContent = 'Skin Tone (8) · ചർമ്മത്തിന്റെ നിറം';
    this.bodyEl.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'wardrobe-grid';

    SKIN_TONES.forEach((st) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `wardrobe-card${this.config.skin.toLowerCase() === st.hex.toLowerCase() ? ' selected' : ''}`;
      card.innerHTML = `
        <span class="skin-dot" style="background:${st.hex}"></span>
        <span class="w-en">${st.label}</span>
      `;
      card.addEventListener('click', () => {
        this.config.skin = st.hex;
        this._applyAndSync();
        this.renderBody();
      });
      grid.appendChild(card);
    });

    this.bodyEl.appendChild(grid);
  }

  _renderHair() {
    const colorTitle = document.createElement('div');
    colorTitle.className = 'wardrobe-section-title';
    colorTitle.textContent = 'Hair Color · മുടിയുടെ നിറം';
    this.bodyEl.appendChild(colorTitle);

    const colorRow = document.createElement('div');
    colorRow.className = 'wardrobe-swatch-row';
    HAIR_COLORS.forEach((hc) => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `w-swatch${(this.config.hairColor || '#1a120e').toLowerCase() === hc.hex.toLowerCase() ? ' selected' : ''}`;
      sw.style.background = hc.hex;
      sw.title = hc.label;
      sw.addEventListener('click', () => {
        this.config.hairColor = hc.hex;
        this._applyAndSync();
        this.renderBody();
      });
      colorRow.appendChild(sw);
    });
    this.bodyEl.appendChild(colorRow);

    const title = document.createElement('div');
    title.className = 'wardrobe-section-title';
    title.textContent = 'Hair Style · ഹെയർസ്റ്റൈൽ';
    this.bodyEl.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'wardrobe-grid';

    HAIR_STYLES.forEach((h) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `wardrobe-card${this.config.hair === h.id ? ' selected' : ''}`;
      card.innerHTML = `
        <span class="w-icon">${h.icon}</span>
        <span class="w-en">${h.nameEn}</span>
        <span class="w-ml">${h.nameMl}</span>
      `;
      card.addEventListener('click', () => {
        this.config.hair = h.id;
        this._applyAndSync();
        this.renderBody();
      });
      grid.appendChild(card);
    });

    this.bodyEl.appendChild(grid);
  }

  _renderAccessories() {
    const title = document.createElement('div');
    title.className = 'wardrobe-section-title';
    title.textContent = 'Accessories · ആഭരണങ്ങളും അലങ്കാരങ്ങളും';
    this.bodyEl.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'wardrobe-grid';

    const active = new Set(this.config.accessories || []);
    ACCESSORIES_CATALOG.forEach((acc) => {
      const isOn = active.has(acc.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `wardrobe-card${isOn ? ' selected' : ''}`;
      card.innerHTML = `
        <span class="w-icon">${acc.icon}</span>
        <span class="w-en">${acc.nameEn}</span>
        <span class="w-ml">${acc.nameMl}</span>
      `;
      card.addEventListener('click', () => {
        if (active.has(acc.id)) active.delete(acc.id);
        else active.add(acc.id);
        this.config.accessories = Array.from(active);
        this._applyAndSync();
        this.renderBody();
      });
      grid.appendChild(card);
    });

    this.bodyEl.appendChild(grid);
  }

  _renderEmotes() {
    const title = document.createElement('div');
    title.className = 'wardrobe-section-title';
    title.textContent = 'Kerala Emotes (Keys 1–6) · ഭാവങ്ങൾ';
    this.bodyEl.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'wardrobe-grid';

    EMOTES_CATALOG.forEach((em) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'wardrobe-card';
      card.innerHTML = `
        <span class="w-icon">${em.icon} <kbd>${em.key}</kbd></span>
        <span class="w-en">${em.nameEn}</span>
        <span class="w-ml">${em.nameMl}</span>
      `;
      card.addEventListener('click', () => {
        this.onEmote(em.id);
      });
      grid.appendChild(card);
    });

    this.bodyEl.appendChild(grid);
  }
}
