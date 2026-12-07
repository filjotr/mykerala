import * as THREE from 'three';
import { DEFAULT_AVATAR_CONFIG, cloneAvatarConfig } from './avatar-catalog.js';

/**
 * Modular 3D Kerala Ulsavam Avatar Builder
 * Reuses persistent materials & modular child groups (outfit, hair, accessories)
 * so live Wardrobe updates apply instantly without reloading the model.
 */
export function createPlayerAvatar(initialConfig = DEFAULT_AVATAR_CONFIG, isSelf = false, textures = null) {
  let config = cloneAvatarConfig(initialConfig);

  const root = new THREE.Group();

  // Persistent reusable materials (updated live via .color.set)
  const skinMat = new THREE.MeshStandardMaterial({ color: config.skin, roughness: 0.65 });
  const topMat = new THREE.MeshStandardMaterial({ color: config.colors.top, roughness: 0.6 });
  const baseMat = new THREE.MeshStandardMaterial({
    color: config.colors.base,
    map: textures ? textures.kasavuFabric : null,
    roughness: 0.74
  });
  const borderMat = new THREE.MeshStandardMaterial({
    color: config.colors.border,
    metalness: 0.62,
    roughness: 0.3
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    metalness: 0.78,
    roughness: 0.25
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#1c1411', roughness: 0.85 });
  const whiteFlowerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });

  // Ground indicator ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: isSelf ? '#fbbf24' : '#ffffff',
    transparent: true,
    opacity: isSelf ? 0.55 : 0.18,
    side: THREE.DoubleSide
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  root.add(ring);

  // Body Pivot
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Legs
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.14, 0.72, 0);
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.14, 0.72, 0);

  const legGeo = new THREE.CylinderGeometry(0.1, 0.085, 0.68, 8);
  const footGeo = new THREE.BoxGeometry(0.14, 0.1, 0.24);
  [leftLegPivot, rightLegPivot].forEach((lp) => {
    const leg = new THREE.Mesh(legGeo, skinMat);
    leg.position.y = -0.34;
    leg.castShadow = true;
    lp.add(leg);

    const foot = new THREE.Mesh(footGeo, skinMat);
    foot.position.set(0, -0.66, 0.04);
    lp.add(foot);
  });
  bodyPivot.add(leftLegPivot);
  bodyPivot.add(rightLegPivot);

  // Torso core
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.66, 12), topMat);
  torso.position.y = 1.07;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Arms + modular wrist bangles (vala)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.31, 1.32, 0);
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.31, 1.32, 0);

  const sleeveGeo = new THREE.CylinderGeometry(0.085, 0.075, 0.25, 8);
  const forearmGeo = new THREE.CylinderGeometry(0.068, 0.06, 0.32, 8);
  const valaMeshes = [];

  [leftArmPivot, rightArmPivot].forEach((armPivot) => {
    const sleeve = new THREE.Mesh(sleeveGeo, topMat);
    sleeve.position.y = -0.12;
    armPivot.add(sleeve);

    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.position.y = -0.37;
    armPivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), skinMat);
    hand.position.y = -0.54;
    armPivot.add(hand);

    // Wrist bangles (Vala)
    const bangle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 6, 12), goldMat);
    bangle.rotation.x = Math.PI / 2;
    bangle.position.y = -0.46;
    bangle.visible = false;
    armPivot.add(bangle);
    valaMeshes.push(bangle);
  });

  bodyPivot.add(leftArmPivot);
  bodyPivot.add(rightArmPivot);

  // Neck & Detailed Face (Kannu, Mukku, Vaya, Chevi)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.14, 10), skinMat);
  neck.position.set(0, 1.42, 0);
  bodyPivot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.62, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 14), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  const scleraMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  const irisMat = new THREE.MeshBasicMaterial({ color: '#18100c' });
  const browMat = new THREE.MeshStandardMaterial({ color: '#1a120e', roughness: 0.9 });
  const lipMat = new THREE.MeshStandardMaterial({ color: '#8a3a32', roughness: 0.6 });

  [-0.082, 0.082].forEach((ex, idx) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), scleraMat);
    sclera.scale.set(1.1, 0.85, 0.65);
    sclera.position.set(ex, 0.035, 0.205);
    headGroup.add(sclera);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), irisMat);
    pupil.position.set(ex, 0.035, 0.224);
    headGroup.add(pupil);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.014, 0.02), browMat);
    brow.position.set(ex, 0.082, 0.212);
    brow.rotation.z = idx === 0 ? 0.06 : -0.06;
    headGroup.add(brow);
  });

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.072, 6), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.012, 0.236);
  headGroup.add(nose);

  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 6, 12, Math.PI * 0.78), lipMat);
  mouth.position.set(0, -0.075, 0.206);
  mouth.rotation.z = Math.PI * 1.11;
  mouth.rotation.x = 0.22;
  headGroup.add(mouth);

  [-0.225, 0.225].forEach((earX) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
    ear.scale.set(0.45, 1.15, 0.75);
    ear.position.set(earX, 0.01, -0.01);
    headGroup.add(ear);
  });

  bodyPivot.add(headGroup);

  // Modular Sub-Groups
  const outfitGroup = new THREE.Group();
  bodyPivot.add(outfitGroup);

  const hairGroup = new THREE.Group();
  headGroup.add(hairGroup);

  const headAccGroup = new THREE.Group();
  headGroup.add(headAccGroup);

  const bodyAccGroup = new THREE.Group();
  bodyPivot.add(bodyAccGroup);

  // Pre-build modular accessory meshes (toggled via .visible!)
  const accMap = buildModularAccessories(headAccGroup, bodyAccGroup, valaMeshes, {
    goldMat,
    borderMat,
    whiteFlowerMat
  });

  let currentOutfit = null;
  let currentHair = null;

  function rebuildOutfitMesh(outfitId) {
    while (outfitGroup.children.length > 0) {
      outfitGroup.remove(outfitGroup.children[0]);
    }
    currentOutfit = outfitId;

    const isTrousers = outfitId === 'casual_men' || outfitId === 'casual_women';
    const isFlared = outfitId === 'kathakali' || outfitId === 'theyyam' || outfitId === 'pattu_pavada' || outfitId === 'mohiniyattam' || outfitId === 'thiruvathira';
    const isSaree = outfitId === 'set_saree' || outfitId === 'silk_saree' || outfitId === 'mohiniyattam' || outfitId === 'thiruvathira';
    const isShawl = outfitId === 'veshti_angavastram' || outfitId === 'kasavu_mundu' || outfitId === 'pattu_mundu';

    if (isTrousers) {
      [-0.14, 0.14].forEach((lx) => {
        const pant = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.68, 8), baseMat);
        pant.position.set(lx, 0.38, 0);
        pant.castShadow = true;
        outfitGroup.add(pant);
      });
      return;
    }

    if (outfitId === 'churidar') {
      // Long festive kurti + churidar legs
      const kurti = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.31, 0.52, 12), topMat);
      kurti.position.y = 0.65;
      outfitGroup.add(kurti);
      const border = new THREE.Mesh(new THREE.CylinderGeometry(0.312, 0.318, 0.07, 12), borderMat);
      border.position.y = 0.42;
      outfitGroup.add(border);
      [-0.14, 0.14].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.45, 8), baseMat);
        leg.position.set(lx, 0.25, 0);
        outfitGroup.add(leg);
      });
      // Dupatta scarf across chest
      const dupatta = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.72, 0.48), borderMat);
      dupatta.position.set(0.02, 1.08, 0.01);
      dupatta.rotation.z = 0.42;
      outfitGroup.add(dupatta);
      return;
    }

    // Wrapped Mundu / Saree / Flared Skirt
    const bottomRadius = isFlared ? 0.44 : 0.31;
    const topRadius = outfitId === 'kathakali' ? 0.32 : 0.24;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(topRadius, bottomRadius, 0.72, 14), baseMat);
    skirt.position.y = 0.4;
    skirt.castShadow = true;
    outfitGroup.add(skirt);

    const zari = new THREE.Mesh(
      new THREE.CylinderGeometry(bottomRadius - 0.005, bottomRadius + 0.005, 0.11, 14),
      borderMat
    );
    zari.position.y = 0.11;
    outfitGroup.add(zari);

    if (isSaree || outfitId === 'pattu_pavada') {
      const pallu = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.47), baseMat);
      pallu.position.set(0.02, 1.08, 0.01);
      pallu.rotation.z = 0.42;
      outfitGroup.add(pallu);

      const palluZari = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.72, 0.48), borderMat);
      palluZari.position.set(0.08, 1.08, 0.01);
      palluZari.rotation.z = 0.42;
      outfitGroup.add(palluZari);
    } else if (isShawl) {
      const shawl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.46), baseMat);
      shawl.position.set(-0.18, 1.12, 0);
      outfitGroup.add(shawl);

      if (outfitId === 'veshti_angavastram') {
        const angaBorder = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.47), borderMat);
        angaBorder.position.set(-0.22, 1.12, 0);
        outfitGroup.add(angaBorder);
      }
    }

    // Kathakali / Theyyam ornate chest plate & shoulder wings
    if (outfitId === 'kathakali' || outfitId === 'theyyam') {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 8, 16), goldMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.32;
      outfitGroup.add(collar);
    }
  }

  function rebuildHairMesh(hairId) {
    while (hairGroup.children.length > 0) {
      hairGroup.remove(hairGroup.children[0]);
    }
    currentHair = hairId;

    if (hairId === 'cap') {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.245, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        topMat
      );
      hairGroup.add(dome);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.2), topMat);
      visor.position.set(0, 0.07, 0.22);
      visor.rotation.x = 0.14;
      hairGroup.add(visor);
      return;
    }

    const baseCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.242, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    baseCap.rotation.x = -0.18;
    hairGroup.add(baseCap);

    if (hairId === 'long') {
      const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.18), hairMat);
      backHair.position.set(0, -0.14, -0.16);
      hairGroup.add(backHair);
    } else if (hairId === 'braid') {
      const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.035, 0.46, 8), hairMat);
      braid.position.set(0, -0.18, -0.2);
      braid.rotation.x = 0.15;
      hairGroup.add(braid);

      // Optional Mulla flower ties on braid
      const mulla = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.024, 6, 10), whiteFlowerMat);
      mulla.position.set(0, -0.02, -0.22);
      hairGroup.add(mulla);
    } else if (hairId === 'kudumi') {
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), hairMat);
      knot.position.set(0, 0.25, -0.06);
      hairGroup.add(knot);
    } else if (hairId === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), hairMat);
      bun.position.set(0, 0.02, -0.23);
      hairGroup.add(bun);
    }
  }

  function applyConfig(nextCfg = DEFAULT_AVATAR_CONFIG) {
    config = cloneAvatarConfig(nextCfg);

    // Instant tint updates (no mesh reload!)
    skinMat.color.set(config.skin);
    topMat.color.set(config.colors.top);
    baseMat.color.set(config.colors.base);
    borderMat.color.set(config.colors.border);

    if (currentOutfit !== config.outfit) {
      rebuildOutfitMesh(config.outfit);
    }
    if (currentHair !== config.hair) {
      rebuildHairMesh(config.hair);
    }

    const activeSet = new Set(config.accessories || []);
    for (const [accId, node] of Object.entries(accMap)) {
      if (Array.isArray(node)) {
        node.forEach((n) => { n.visible = activeSet.has(accId); });
      } else {
        node.visible = activeSet.has(accId);
      }
    }
  }

  // Initial build
  applyConfig(config);

  let activeEmote = null;
  let emoteTimer = 0;

  function triggerEmote(emoteName) {
    activeEmote = emoteName;
    emoteTimer = 2.4;
  }

  function setSpeaking(speaking) {
    if (speaking) {
      ringMat.color.set('#22c55e');
      ringMat.opacity = 0.85;
    } else {
      ringMat.color.set(isSelf ? '#fbbf24' : '#ffffff');
      ringMat.opacity = isSelf ? 0.55 : 0.18;
    }
  }

  function updateAnimation(animState, time, delta) {
    if (emoteTimer > 0) {
      emoteTimer = Math.max(0, emoteTimer - delta);
      if (emoteTimer === 0) activeEmote = null;
    }

    leftArmPivot.rotation.set(0, 0, 0.08);
    rightArmPivot.rotation.set(0, 0, -0.08);
    leftLegPivot.rotation.set(0, 0, 0);
    rightLegPivot.rotation.set(0, 0, 0);
    bodyPivot.position.y = 0;
    bodyPivot.rotation.y = 0;
    headGroup.rotation.set(0, 0, 0);

    if (animState === 'walk' || animState === 'run') {
      const speed = animState === 'run' ? 13 : 8.5;
      const amp = animState === 'run' ? 0.65 : 0.42;
      const swing = Math.sin(time * speed) * amp;
      leftLegPivot.rotation.x = swing;
      rightLegPivot.rotation.x = -swing;
      leftArmPivot.rotation.x = -swing * 0.8;
      rightArmPivot.rotation.x = swing * 0.8;
      bodyPivot.position.y = Math.abs(Math.sin(time * speed)) * 0.06;
    } else if (animState === 'jump') {
      leftArmPivot.rotation.z = 0.8;
      rightArmPivot.rotation.z = -0.8;
    } else {
      bodyPivot.position.y = Math.sin(time * 2.2) * 0.015;
    }

    // 6 Kerala Festival Emotes
    if (activeEmote === 'namaste') {
      leftArmPivot.rotation.x = -1.1;
      leftArmPivot.rotation.z = -0.35;
      rightArmPivot.rotation.x = -1.1;
      rightArmPivot.rotation.z = 0.35;
      headGroup.rotation.x = 0.22;
    } else if (activeEmote === 'wave') {
      rightArmPivot.rotation.z = -2.4 + Math.sin(time * 14) * 0.35;
    } else if (activeEmote === 'chenda') {
      const hit = Math.sin(time * 15);
      leftArmPivot.rotation.x = -0.95 - hit * 0.5;
      rightArmPivot.rotation.x = -0.95 + hit * 0.5;
      bodyPivot.position.y = Math.abs(hit) * 0.06;
    } else if (activeEmote === 'thiruvathira') {
      const sway = Math.sin(time * 5.5);
      leftArmPivot.rotation.z = 1.1 + sway * 0.45;
      rightArmPivot.rotation.z = -1.1 + sway * 0.45;
      leftArmPivot.rotation.x = -0.4;
      rightArmPivot.rotation.x = -0.4;
      bodyPivot.rotation.y = sway * 0.35;
      bodyPivot.position.y = Math.abs(Math.sin(time * 5.5)) * 0.09;
    } else if (activeEmote === 'kathakali') {
      leftArmPivot.rotation.z = 1.45;
      rightArmPivot.rotation.z = -1.45;
      leftArmPivot.rotation.x = -0.55 + Math.sin(time * 4) * 0.2;
      rightArmPivot.rotation.x = -0.55 - Math.sin(time * 4) * 0.2;
      headGroup.rotation.z = Math.sin(time * 3) * 0.14;
      bodyPivot.position.y = -0.08;
    } else if (activeEmote === 'thumbsup') {
      rightArmPivot.rotation.x = -1.35;
      rightArmPivot.rotation.z = -0.2;
      headGroup.rotation.z = -0.08;
    }
  }

  return {
    root,
    applyConfig,
    getConfig: () => cloneAvatarConfig(config),
    updateAnimation,
    triggerEmote,
    setSpeaking
  };
}

function buildModularAccessories(headAccGroup, bodyAccGroup, valaMeshes, { goldMat, borderMat, whiteFlowerMat }) {
  // 1. Thilakam / Chandanam Kuri
  const thilakam = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.055, 0.015),
    new THREE.MeshBasicMaterial({ color: '#dc2626' })
  );
  thilakam.position.set(0, 0.09, 0.228);
  headAccGroup.add(thilakam);

  // 2. Mulla Poo (Jasmine Garland)
  const mulla = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.032, 6, 14), whiteFlowerMat);
  mulla.position.set(0, 0.02, -0.21);
  headAccGroup.add(mulla);

  // 3. Jimikki Kammal (Dangling gold bell earrings)
  const jimikkiGroup = new THREE.Group();
  [-0.23, 0.23].forEach((ex) => {
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.055, 8), goldMat);
    bell.position.set(ex, -0.055, 0.0);
    jimikkiGroup.add(bell);
  });
  headAccGroup.add(jimikkiGroup);

  // 4. Mango Mala (Gold necklace)
  const mangoMala = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.024, 8, 18), goldMat);
  mangoMala.rotation.x = Math.PI * 0.42;
  mangoMala.position.set(0, 1.33, 0.07);
  bodyAccGroup.add(mangoMala);

  // 5. Oddiyanam (Gold waist belt)
  const oddiyanam = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.022, 8, 20), goldMat);
  oddiyanam.rotation.x = Math.PI / 2;
  oddiyanam.position.set(0, 0.76, 0);
  bodyAccGroup.add(oddiyanam);

  // 6. Nettipattam Crown
  const crown = new THREE.Group();
  const crownRim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.13, 12), goldMat);
  crownRim.position.set(0, 0.22, 0);
  crown.add(crownRim);
  const crownPeak = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.22, 10), goldMat);
  crownPeak.position.set(0, 0.36, 0);
  crown.add(crownPeak);
  headAccGroup.add(crown);

  // 7. Thorthu on shoulder
  const thorthu = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.64, 0.48),
    new THREE.MeshStandardMaterial({ color: '#fdf6e9', roughness: 0.75 })
  );
  thorthu.position.set(0.19, 1.12, 0);
  bodyAccGroup.add(thorthu);

  // 8. Sunglasses
  const shades = new THREE.Group();
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.7 });
  [-0.08, 0.08].forEach((sx) => {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.02), glassMat);
    lens.position.set(sx, 0.035, 0.235);
    shades.add(lens);
  });
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, 0.02), glassMat);
  bridge.position.set(0, 0.04, 0.235);
  shades.add(bridge);
  headAccGroup.add(shades);

  // 9. Festival Garland (Marigold & Rose garland around neck)
  const garland = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.042, 8, 18),
    new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.6 })
  );
  garland.rotation.x = Math.PI * 0.32;
  garland.position.set(0, 1.24, 0.12);
  bodyAccGroup.add(garland);

  const map = {
    thilakam,
    mulla_poo: mulla,
    jimikki: jimikkiGroup,
    mango_mala: mangoMala,
    vala: valaMeshes,
    oddiyanam,
    nettipattam_crown: crown,
    thorthu,
    sunglasses: shades,
    garland
  };

  // Start hidden until enabled by config
  for (const node of Object.values(map)) {
    if (Array.isArray(node)) node.forEach((n) => { n.visible = false; });
    else node.visible = false;
  }

  return map;
}
