import * as THREE from 'three';

/**
 * Builds a stylized 3D Kerala Ulsavam player avatar with attire customization
 * (Kasavu Mundu, Kerala Set Saree, Pattu Festive, or Casual Wear) and animation rig.
 */
export function createPlayerAvatar(avatarConfig = {}, isSelf = false, textures = null) {
  const {
    outfit = 'mundu',
    accentColor = '#d97706',
    skinTone = '#c6865c'
  } = avatarConfig;

  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: skinTone, roughness: 0.65 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.6 });
  const kasavuCreamMat = new THREE.MeshStandardMaterial({
    color: '#fdf6e9',
    map: textures ? textures.kasavuFabric : null,
    roughness: 0.72
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    metalness: 0.65,
    roughness: 0.3
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#1c1411', roughness: 0.85 });
  const casualPantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });

  // Ground indicator ring (gold for self, subtle for others, green when speaking)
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

  // Body pivot for walk bob / jump / emotes
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Lower attire / legs
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.14, 0.72, 0);
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.14, 0.72, 0);

  if (outfit === 'mundu' || outfit === 'saree' || outfit === 'pattu') {
    // Traditional wrapped skirt/mundu silhouette + feet
    const skirtMat = outfit === 'pattu' ? accentMat : kasavuCreamMat;
    const lowerWrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.3, 0.72, 12),
      skirtMat
    );
    lowerWrap.position.y = 0.4;
    lowerWrap.castShadow = true;
    bodyPivot.add(lowerWrap);

    // Kasavu golden zari border along bottom hem
    const zariBorder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.295, 0.305, 0.11, 12),
      goldTrimMat
    );
    zariBorder.position.y = 0.12;
    bodyPivot.add(zariBorder);

    // Subtle feet that step under the mundu/saree
    const footGeo = new THREE.BoxGeometry(0.14, 0.12, 0.24);
    const leftFoot = new THREE.Mesh(footGeo, skinMat);
    leftFoot.position.set(0, -0.66, 0.04);
    leftLegPivot.add(leftFoot);

    const rightFoot = new THREE.Mesh(footGeo, skinMat);
    rightFoot.position.set(0, -0.66, 0.04);
    rightLegPivot.add(rightFoot);
  } else {
    // Casual trousers
    const legGeo = new THREE.CylinderGeometry(0.1, 0.09, 0.68, 8);
    const leftLeg = new THREE.Mesh(legGeo, casualPantsMat);
    leftLeg.position.y = -0.34;
    leftLeg.castShadow = true;
    leftLegPivot.add(leftLeg);

    const rightLeg = new THREE.Mesh(legGeo, casualPantsMat);
    rightLeg.position.y = -0.34;
    rightLeg.castShadow = true;
    rightLegPivot.add(rightLeg);
  }

  bodyPivot.add(leftLegPivot);
  bodyPivot.add(rightLegPivot);

  // Torso
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.21, 0.66, 12),
    accentMat
  );
  torso.position.y = 1.07;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Set Saree diagonal kasavu pallu drape across shoulder
  if (outfit === 'saree') {
    const pallu = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.72, 0.47),
      kasavuCreamMat
    );
    pallu.position.set(0.02, 1.08, 0.01);
    pallu.rotation.z = 0.42;
    bodyPivot.add(pallu);

    const palluGold = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.72, 0.48),
      goldTrimMat
    );
    palluGold.position.set(0.08, 1.08, 0.01);
    palluGold.rotation.z = 0.42;
    bodyPivot.add(palluGold);
  } else if (outfit === 'mundu') {
    // Subtle traditional kasavu shoulder shawl (neriyathu/melmundu)
    const shawl = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.62, 0.46),
      kasavuCreamMat
    );
    shawl.position.set(-0.17, 1.12, 0);
    bodyPivot.add(shawl);
  }

  // Arms
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.31, 1.32, 0);
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.31, 1.32, 0);

  const sleeveGeo = new THREE.CylinderGeometry(0.085, 0.075, 0.25, 8);
  const forearmGeo = new THREE.CylinderGeometry(0.068, 0.06, 0.32, 8);

  [leftArmPivot, rightArmPivot].forEach((armPivot) => {
    const sleeve = new THREE.Mesh(sleeveGeo, accentMat);
    sleeve.position.y = -0.12;
    armPivot.add(sleeve);

    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.position.y = -0.37;
    armPivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), skinMat);
    hand.position.y = -0.54;
    armPivot.add(hand);
  });

  bodyPivot.add(leftArmPivot);
  bodyPivot.add(rightArmPivot);

  // Neck & Head & Hair
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.14, 10), skinMat);
  neck.position.set(0, 1.42, 0);
  bodyPivot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.62, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 14), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.242, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.rotation.x = -0.18;
  headGroup.add(hair);

  // Saree / Pattu hair bun + white jasmine (Mulla poo) garland
  if (outfit === 'saree' || outfit === 'pattu') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), hairMat);
    bun.position.set(0, 0.02, -0.23);
    headGroup.add(bun);

    const jasmine = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.032, 6, 12),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 })
    );
    jasmine.position.set(0, 0.02, -0.21);
    headGroup.add(jasmine);
  }

  // Detailed Face: Eyes (Kannu), Eyebrows, Nose (Mukku), Mouth (Vaya), Ears (Chevi)
  const scleraMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  const irisMat = new THREE.MeshBasicMaterial({ color: '#18100c' });
  const browMat = new THREE.MeshStandardMaterial({ color: '#1a120e', roughness: 0.9 });
  const lipMat = new THREE.MeshStandardMaterial({ color: '#8a3a32', roughness: 0.6 });

  // Left & Right Eyes (white sclera + dark pupil + eyebrow)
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

  // Nose (Mukku)
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.072, 6), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.012, 0.236);
  headGroup.add(nose);

  // Mouth / Smile (Vaya)
  const mouth = new THREE.Mesh(
    new THREE.TorusGeometry(0.045, 0.011, 6, 12, Math.PI * 0.78),
    lipMat
  );
  mouth.position.set(0, -0.075, 0.206);
  mouth.rotation.z = Math.PI * 1.11;
  mouth.rotation.x = 0.22;
  headGroup.add(mouth);

  // Left & Right Ears (Chevi)
  [-0.225, 0.225].forEach((earX) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
    ear.scale.set(0.45, 1.15, 0.75);
    ear.position.set(earX, 0.01, -0.01);
    headGroup.add(ear);
  });

  bodyPivot.add(headGroup);

  let activeEmote = null;
  let emoteTimer = 0;

  function triggerEmote(emoteName) {
    activeEmote = emoteName;
    emoteTimer = 1.6;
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

    // Reset default poses smoothly
    leftArmPivot.rotation.set(0, 0, 0.08);
    rightArmPivot.rotation.set(0, 0, -0.08);
    leftLegPivot.rotation.set(0, 0, 0);
    rightLegPivot.rotation.set(0, 0, 0);
    bodyPivot.position.y = 0;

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
      // Gentle idle breathing
      bodyPivot.position.y = Math.sin(time * 2.2) * 0.015;
    }

    // Emote overrides
    if (activeEmote === 'wave') {
      rightArmPivot.rotation.z = -2.4 + Math.sin(time * 14) * 0.35;
    } else if (activeEmote === 'cheer') {
      leftArmPivot.rotation.z = 2.5 + Math.sin(time * 12) * 0.25;
      rightArmPivot.rotation.z = -2.5 - Math.sin(time * 12) * 0.25;
      bodyPivot.position.y = Math.abs(Math.sin(time * 9)) * 0.18;
    } else if (activeEmote === 'namaste') {
      leftArmPivot.rotation.x = -1.1;
      leftArmPivot.rotation.z = -0.35;
      rightArmPivot.rotation.x = -1.1;
      rightArmPivot.rotation.z = 0.35;
      headGroup.rotation.x = 0.22;
    } else {
      headGroup.rotation.x = 0;
    }
  }

  return {
    root,
    updateAnimation,
    triggerEmote,
    setSpeaking
  };
}
