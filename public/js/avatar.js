import * as THREE from 'three';
import { DEFAULT_AVATAR_CONFIG, OUTFIT_CATALOG, cloneAvatarConfig } from './avatar-catalog.js';
import { loadAvatarGLB, cloneRiggedGLB, getSharedGarmentGeometries } from './avatar-loader.js';

const FEMALE_OUTFITS = new Set(
  OUTFIT_CATALOG.filter((o) => o.group === 'women').map((o) => o.id)
);
const SILK_OUTFITS = new Set([
  'pattu_mundu', 'kathakali', 'theyyam', 'set_saree', 'pattu_pavada',
  'silk_saree', 'mohiniyattam', 'thiruvathira'
]);

const ARM_A_ANGLE = 0.26;
const MAX_HEAD_YAW = Math.PI / 3;    // +/-60 deg
const MAX_HEAD_PITCH = Math.PI / 9;  // +/-20 deg
const MIN_ELBOW_X = -2.443;          // -140 deg forward hinge limit
const MAX_KNEE_X = 2.356;            // +135 deg backward hinge limit
const CHEST_CAPSULE_R = 0.215;       // Chest + draped cloth clearance radius
const RAY_DOWN = new THREE.Vector3(0, -1, 0);

/**
 * Rigged Humanoid GLB Avatar Controller
 * - Sculpted ~7.5-head humanoid GLBs (21 bones w/ shoulder blend + forearm twist)
 * - Strict 'YXZ' rotation order, clamped upright Head (Z roll forced 0)
 * - Joint-limit enforcement + Chest collision capsule pushing arms clear of torso/cloth
 * - Real 3-node Verlet physics tail on draped Uthariyam / Saree Pallu
 */
export function createPlayerAvatar(initialConfig = DEFAULT_AVATAR_CONFIG, isSelf = false, textures = null) {
  let config = cloneAvatarConfig(initialConfig);

  const root = new THREE.Group();
  root.rotation.order = 'YXZ';

  // Evenly-lit physical skin material (soft roughness 0.55 + subsurface wrap sheen + subtle normal)
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: config.skin,
    roughness: 0.55,
    sheen: 0.42,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color('#ffd3b6'),
    normalMap: textures ? textures.skinNormal : null,
    normalScale: new THREE.Vector2(0.18, 0.18)
  });

  const topMat = new THREE.MeshPhysicalMaterial({
    color: config.colors.top,
    roughness: 0.68,
    sheen: 0.45,
    sheenColor: new THREE.Color('#ffffff')
  });

  const baseMat = new THREE.MeshPhysicalMaterial({
    color: config.colors.base,
    map: textures ? textures.kasavuFabric : null,
    roughness: 0.78,
    sheen: 0.35,
    sheenRoughness: 0.4,
    anisotropy: 0.3,
    side: THREE.DoubleSide
  });

  const borderMat = new THREE.MeshStandardMaterial({
    color: config.colors.border,
    map: textures ? textures.kasavuZariAlpha : null,
    metalness: 0.75,
    roughness: 0.25,
    emissive: new THREE.Color(config.colors.border),
    emissiveIntensity: 0.14,
    side: THREE.DoubleSide
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    metalness: 0.82,
    roughness: 0.22
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: config.hairColor || '#1a120e',
    roughness: 0.78
  });

  const hairCardMat = new THREE.MeshStandardMaterial({
    color: config.hairColor || '#1a120e',
    alphaMap: textures ? textures.hairAlpha : null,
    transparent: Boolean(textures && textures.hairAlpha),
    alphaTest: 0.18,
    roughness: 0.72,
    side: THREE.DoubleSide
  });

  const whiteFlowerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });

  // Ground indicator ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: isSelf ? '#fbbf24' : '#ffffff',
    transparent: true,
    opacity: isSelf ? 0.55 : 0.18,
    side: THREE.DoubleSide
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.5, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  root.add(ring);

  // Active GLB rig container
  const modelHolder = new THREE.Group();
  root.add(modelHolder);

  // Verlet Cloth Tail for Uthariyam / Saree Pallu free hanging end
  const verletTail = createVerletClothTail(baseMat, borderMat);
  verletTail.group.visible = false;
  root.add(verletTail.group);

  const raycaster = new THREE.Raycaster();
  const rayOrigin = new THREE.Vector3();
  const fPosL = new THREE.Vector3();
  const fPosR = new THREE.Vector3();
  const capA = new THREE.Vector3();
  const capB = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  const closestV = new THREE.Vector3();
  const deltaV = new THREE.Vector3();
  const prevRootPos = new THREE.Vector3();
  let hasPrevPos = false;

  let currentVariant = null;
  let isFarLod = false;
  let activeRig = null;
  let loadSerial = 0;

  let activeEmote = null;
  let emoteTimer = 0;
  let targetAnimState = 'idle';
  let blinkTimer = 2 + Math.random() * 3;
  let targetLookYaw = 0;
  let targetLookPitch = 0;
  let curHeadYaw = 0;
  let curHeadPitch = 0;
  let groundObjects = null;

  function desiredVariant() {
    if (!isSelf && isFarLod) return 'lod';
    return FEMALE_OUTFITS.has(config.outfit) ? 'female' : 'male';
  }

  async function ensureRigLoaded() {
    const variant = desiredVariant();
    if (variant === currentVariant && activeRig) return;
    currentVariant = variant;
    const mySerial = ++loadSerial;

    try {
      const cached = await loadAvatarGLB(variant);
      if (mySerial !== loadSerial) return;

      while (modelHolder.children.length > 0) {
        modelHolder.remove(modelHolder.children[0]);
      }

      const cloned = cloneRiggedGLB(cached);
      const { root: rigRoot, skeleton, bonesByName, meshesByName, animations } = cloned;

      if (meshesByName.BodyMesh) {
        meshesByName.BodyMesh.material = skinMat;
        meshesByName.BodyMesh.castShadow = true;
        meshesByName.BodyMesh.receiveShadow = true;
      }
      if (meshesByName.Eyelids) {
        meshesByName.Eyelids.material = skinMat;
        meshesByName.Eyelids.castShadow = false;
      }
      rigRoot.traverse((o) => {
        if (o.isSkinnedMesh) o.frustumCulled = false;
      });

      const mixer = new THREE.AnimationMixer(rigRoot);
      const actions = {};
      animations.forEach((clip) => {
        const action = mixer.clipAction(clip);
        if (['jump', 'namaste', 'wave', 'thumbsup'].includes(clip.name)) {
          action.setLoop(THREE.LoopRepeat, Infinity);
        }
        actions[clip.name] = action;
      });

      const outfitGroup = new THREE.Group();
      outfitGroup.name = 'SkinnedOutfits';
      rigRoot.add(outfitGroup);

      const headBone = bonesByName.Head || rigRoot;
      const chestBone = bonesByName.Chest || rigRoot;
      const hipsBone = bonesByName.Hips || rigRoot;
      const lHandBone = bonesByName.LeftHand || rigRoot;
      const rHandBone = bonesByName.RightHand || rigRoot;

      const hairGroup = new THREE.Group();
      headBone.add(hairGroup);

      const headAccGroup = new THREE.Group();
      headBone.add(headAccGroup);
      const chestAccGroup = new THREE.Group();
      chestBone.add(chestAccGroup);
      const hipsAccGroup = new THREE.Group();
      hipsBone.add(hipsAccGroup);

      const accMap =
        variant === 'lod'
          ? {}
          : buildBoneAccessories(
              { headAccGroup, chestAccGroup, hipsAccGroup, lHandBone, rHandBone },
              { goldMat, whiteFlowerMat }
            );

      modelHolder.add(rigRoot);
      root.updateMatrixWorld(true);

      activeRig = {
        variant,
        rigRoot,
        skeleton,
        bonesByName,
        meshesByName,
        mixer,
        actions,
        currentAction: null,
        outfitGroup,
        hairGroup,
        accMap,
        builtOutfitId: null,
        builtHairId: null
      };

      playClip('idle', 0);
      syncVisualParts();
    } catch (err) {
      console.warn('Failed loading avatar GLB:', err);
    }
  }

  function buildSkinnedOutfitsForRig(rig, outfitId) {
    while (rig.outfitGroup.children.length > 0) {
      rig.outfitGroup.remove(rig.outfitGroup.children[0]);
    }
    rig.builtOutfitId = outfitId;

    rig.rigRoot.updateMatrixWorld(true);
    const geos = getSharedGarmentGeometries(rig.variant === 'lod');
    const bindPart = (geo, mat) => {
      const m = new THREE.SkinnedMesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      rig.outfitGroup.add(m);
      m.updateMatrixWorld(true);
      m.bind(rig.skeleton, rig.rigRoot.matrixWorld);
    };

    const isTrousers = outfitId === 'casual_men' || outfitId === 'casual_women';
    const isFlared =
      outfitId === 'kathakali' ||
      outfitId === 'theyyam' ||
      outfitId === 'pattu_pavada' ||
      outfitId === 'mohiniyattam' ||
      outfitId === 'thiruvathira';
    const isSaree =
      outfitId === 'set_saree' ||
      outfitId === 'silk_saree' ||
      outfitId === 'mohiniyattam' ||
      outfitId === 'thiruvathira';
    const isShawl =
      outfitId === 'veshti_angavastram' ||
      outfitId === 'kasavu_mundu' ||
      outfitId === 'pattu_mundu';

    bindPart(geos.shirtTorso, topMat);
    bindPart(geos.sleeveLeft, topMat);
    bindPart(geos.sleeveRight, topMat);

    if (isTrousers) {
      bindPart(geos.trouserLeft, baseMat);
      bindPart(geos.trouserRight, baseMat);
      verletTail.group.visible = false;
      return;
    }

    if (outfitId === 'churidar') {
      bindPart(geos.kurtiHem, topMat);
      bindPart(geos.trouserLeft, baseMat);
      bindPart(geos.trouserRight, baseMat);
      bindPart(geos.sareePallu, borderMat);
      verletTail.group.visible = rig.variant !== 'lod';
      verletTail.setBorderOnly(true);
      return;
    }

    if (isFlared) {
      bindPart(geos.flaredSkirt, baseMat);
      bindPart(geos.flaredBorder, borderMat);
    } else {
      bindPart(geos.munduWaist, baseMat);
      bindPart(geos.munduBody, baseMat);
      bindPart(geos.munduBorder, borderMat);
    }

    if (isSaree || outfitId === 'pattu_pavada') {
      bindPart(geos.sareePallu, baseMat);
      bindPart(geos.sareePalluBorder, borderMat);
      verletTail.group.visible = rig.variant !== 'lod';
      verletTail.setBorderOnly(false);
    } else if (isShawl) {
      bindPart(geos.angavastram, baseMat);
      if (outfitId === 'veshti_angavastram') {
        bindPart(geos.angaBorder, borderMat);
      }
      verletTail.group.visible = rig.variant !== 'lod';
      verletTail.setBorderOnly(false);
    } else {
      verletTail.group.visible = false;
    }
  }

  function buildHairForRig(rig, hairId) {
    while (rig.hairGroup.children.length > 0) {
      rig.hairGroup.remove(rig.hairGroup.children[0]);
    }
    rig.builtHairId = hairId;

    if (hairId === 'cap') {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.104, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
        topMat
      );
      dome.scale.set(0.92, 0.96, 1.03);
      dome.position.set(0, 0.135, 0.005);
      rig.hairGroup.add(dome);

      const visorCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.075, 0.138, 0.088),
        new THREE.Vector3(0, 0.132, 0.158),
        new THREE.Vector3(0.075, 0.138, 0.088)
      ]);
      rig.hairGroup.add(new THREE.Mesh(new THREE.TubeGeometry(visorCurve, 12, 0.014, 6, false), topMat));
      return;
    }

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.101, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    cap.scale.set(0.94, 1.04, 1.04);
    cap.position.set(0, 0.122, 0.003);
    cap.rotation.x = -0.22;
    rig.hairGroup.add(cap);

    if (hairId === 'long') {
      for (let i = -2; i <= 2; i++) {
        const card = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.35), hairCardMat);
        card.position.set(i * 0.034, 0.0, -0.092 - Math.abs(i) * 0.004);
        card.rotation.y = i * 0.22;
        card.rotation.x = 0.08;
        rig.hairGroup.add(card);
      }
    } else if (hairId === 'braid') {
      const braidCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.11, -0.098),
        new THREE.Vector3(0, -0.01, -0.112),
        new THREE.Vector3(0, -0.16, -0.100)
      ]);
      rig.hairGroup.add(new THREE.Mesh(new THREE.TubeGeometry(braidCurve, 10, 0.022, 8, false), hairMat));

      const mulla = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.012, 6, 12), whiteFlowerMat);
      mulla.position.set(0, 0.078, -0.108);
      rig.hairGroup.add(mulla);
    } else if (hairId === 'kudumi') {
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), hairMat);
      knot.position.set(0, 0.225, -0.032);
      rig.hairGroup.add(knot);
    } else if (hairId === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), hairMat);
      bun.position.set(0, 0.105, -0.110);
      rig.hairGroup.add(bun);
    }
  }

  function syncVisualParts() {
    skinMat.color.set(config.skin);
    topMat.color.set(config.colors.top);
    baseMat.color.set(config.colors.base);
    borderMat.color.set(config.colors.border);
    borderMat.emissive.set(config.colors.border);
    hairMat.color.set(config.hairColor || '#1a120e');
    hairCardMat.color.set(config.hairColor || '#1a120e');

    const isSilk = SILK_OUTFITS.has(config.outfit);
    baseMat.roughness = isSilk ? 0.42 : 0.8;
    baseMat.sheen = isSilk ? 0.85 : 0.15;
    baseMat.anisotropy = isSilk ? 0.45 : 0.0;

    if (!activeRig) return;

    if (activeRig.builtOutfitId !== config.outfit) {
      buildSkinnedOutfitsForRig(activeRig, config.outfit);
    }
    if (activeRig.builtHairId !== config.hair) {
      buildHairForRig(activeRig, config.hair);
    }

    const activeSet = new Set(config.accessories || []);
    for (const [accId, node] of Object.entries(activeRig.accMap)) {
      if (Array.isArray(node)) node.forEach((n) => { n.visible = activeSet.has(accId); });
      else node.visible = activeSet.has(accId);
    }
  }

  function applyConfig(nextCfg = DEFAULT_AVATAR_CONFIG) {
    config = cloneAvatarConfig(nextCfg);
    const needed = desiredVariant();
    if (needed !== currentVariant) {
      ensureRigLoaded();
    } else {
      syncVisualParts();
    }
  }

  function playClip(clipName, fadeSec = 0.25) {
    if (!activeRig || !activeRig.actions[clipName]) return;
    const nextAction = activeRig.actions[clipName];
    if (activeRig.currentAction === nextAction) return;

    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (activeRig.currentAction && fadeSec > 0) {
      activeRig.currentAction.crossFadeTo(nextAction, fadeSec, true);
    }
    activeRig.currentAction = nextAction;
  }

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

  function setDistanceFromCamera(dist) {
    const nextFar = dist > 30;
    if (nextFar !== isFarLod) {
      isFarLod = nextFar;
      ensureRigLoaded();
    }
  }

  function setLookAt(yaw = 0, pitch = 0) {
    targetLookYaw = THREE.MathUtils.clamp(yaw, -MAX_HEAD_YAW, MAX_HEAD_YAW);
    targetLookPitch = THREE.MathUtils.clamp(pitch, -MAX_HEAD_PITCH, MAX_HEAD_PITCH);
  }

  function setGroundObjects(objs) {
    groundObjects = objs;
  }

  function enforceJointLimitsAndCapsule(bones) {
    // 1. Clamp elbows strictly forward (-140..0 deg), knees strictly backward (0..+135 deg), and shoulders
    [
      { arm: bones.LeftArm, fore: bones.LeftForeArm, twist: bones.LeftForeArmTwist, sign: 1 },
      { arm: bones.RightArm, fore: bones.RightForeArm, twist: bones.RightForeArmTwist, sign: -1 }
    ].forEach(({ arm, fore, twist, sign }) => {
      if (arm) {
        arm.rotation.order = 'YXZ';
        arm.rotation.x = THREE.MathUtils.clamp(arm.rotation.x, -2.25, 1.05);
        arm.rotation.y = THREE.MathUtils.clamp(arm.rotation.y, -1.15, 1.15);
        if (sign > 0) arm.rotation.z = THREE.MathUtils.clamp(arm.rotation.z, -0.45, 2.45);
        else arm.rotation.z = THREE.MathUtils.clamp(arm.rotation.z, -2.45, 0.45);
      }
      if (fore) {
        fore.rotation.order = 'YXZ';
        fore.rotation.x = THREE.MathUtils.clamp(fore.rotation.x, MIN_ELBOW_X, 0.0);
        fore.rotation.y = THREE.MathUtils.clamp(fore.rotation.y, -0.65, 0.65);
        fore.rotation.z = THREE.MathUtils.clamp(fore.rotation.z, -0.18, 0.18);
        if (twist) {
          twist.rotation.order = 'YXZ';
          twist.rotation.set(0, THREE.MathUtils.clamp(twist.rotation.y, -0.85, 0.85), 0, 'YXZ');
        }
      }
    });

    [bones.LeftLeg, bones.RightLeg].forEach((leg) => {
      if (!leg) return;
      leg.rotation.order = 'YXZ';
      leg.rotation.x = THREE.MathUtils.clamp(leg.rotation.x, 0.0, MAX_KNEE_X);
      leg.rotation.y = THREE.MathUtils.clamp(leg.rotation.y, -0.25, 0.25);
      leg.rotation.z = THREE.MathUtils.clamp(leg.rotation.z, -0.08, 0.08);
    });

    // 2. Chest Collision Capsule: push forearm & hand out if inside torso/cloth clearance capsule
    if (!bones.Spine || !bones.Chest) return;
    activeRig.rigRoot.updateMatrixWorld(true);
    bones.Spine.getWorldPosition(capA);
    bones.Chest.getWorldPosition(capB);
    capB.y += 0.14;

    const ab = tmpV.subVectors(capB, capA);
    const abLenSq = ab.lengthSq() || 1e-6;

    const checkList = [
      { bone: bones.LeftHand, arm: bones.LeftArm, sign: 1 },
      { bone: bones.LeftForeArm, arm: bones.LeftArm, sign: 1 },
      { bone: bones.RightHand, arm: bones.RightArm, sign: -1 },
      { bone: bones.RightForeArm, arm: bones.RightArm, sign: -1 }
    ];

    for (let pass = 0; pass < 3; pass++) {
      let adjusted = false;
      for (let i = 0; i < checkList.length; i++) {
        const { bone, arm, sign } = checkList[i];
        if (!bone || !arm) continue;
        bone.getWorldPosition(deltaV);
        const t = THREE.MathUtils.clamp(
          ((deltaV.x - capA.x) * ab.x + (deltaV.y - capA.y) * ab.y + (deltaV.z - capA.z) * ab.z) / abLenSq,
          0,
          1
        );
        closestV.copy(capA).addScaledVector(ab, t);
        const dist = deltaV.distanceTo(closestV);
        if (dist < CHEST_CAPSULE_R) {
          const pen = CHEST_CAPSULE_R - dist;
          arm.rotation.z += sign * pen * 3.2;
          arm.rotation.x -= pen * 1.1;
          if (sign > 0) arm.rotation.z = THREE.MathUtils.clamp(arm.rotation.z, -0.45, 2.45);
          else arm.rotation.z = THREE.MathUtils.clamp(arm.rotation.z, -2.45, 0.45);
          arm.rotation.x = THREE.MathUtils.clamp(arm.rotation.x, -2.25, 1.05);
          activeRig.rigRoot.updateMatrixWorld(true);
          adjusted = true;
        }
      }
      if (!adjusted) break;
    }
  }

  function getHeadDebugRotation() {
    const hb = activeRig?.bonesByName?.Head;
    if (!hb) return { x: 0, y: 0, z: 0, order: 'YXZ' };
    return { x: hb.rotation.x, y: hb.rotation.y, z: hb.rotation.z, order: hb.rotation.order };
  }

  function getArmDebugData() {
    if (!activeRig) return null;
    activeRig.rigRoot.updateMatrixWorld(true);
    const b = activeRig.bonesByName;
    const sp = new THREE.Vector3();
    const ch = new THREE.Vector3();
    b.Spine.getWorldPosition(sp);
    b.Chest.getWorldPosition(ch);
    ch.y += 0.14;
    const distToCap = (pt) => {
      const ab = ch.clone().sub(sp);
      const t = THREE.MathUtils.clamp(pt.clone().sub(sp).dot(ab) / (ab.lengthSq() || 1e-6), 0, 1);
      return pt.distanceTo(sp.clone().addScaledVector(ab, t));
    };
    const rh = new THREE.Vector3(), lh = new THREE.Vector3(), rf = new THREE.Vector3(), lf = new THREE.Vector3();
    b.RightHand.getWorldPosition(rh);
    b.LeftHand.getWorldPosition(lh);
    b.RightForeArm.getWorldPosition(rf);
    b.LeftForeArm.getWorldPosition(lf);
    return {
      lElbowX: b.LeftForeArm.rotation.x,
      rElbowX: b.RightForeArm.rotation.x,
      lKneeX: b.LeftLeg.rotation.x,
      rKneeX: b.RightLeg.rotation.x,
      minArmChestDist: Math.min(distToCap(rh), distToCap(lh), distToCap(rf), distToCap(lf))
    };
  }

  function updateAnimation(animState, time, delta) {
    targetAnimState = animState || 'idle';

    if (emoteTimer > 0) {
      emoteTimer = Math.max(0, emoteTimer - delta);
      if (emoteTimer === 0) activeEmote = null;
    }

    root.rotation.order = 'YXZ';
    root.rotation.x = 0;
    root.rotation.z = 0;

    if (!activeRig) return;

    const desiredClip = activeEmote || targetAnimState;
    playClip(desiredClip, 0.25);

    activeRig.mixer.update(delta);

    // Enforce elbow forward (0..140deg), knee backward, shoulder clamps, twist split & chest capsule push-out
    enforceJointLimitsAndCapsule(activeRig.bonesByName);

    // Force Head upright (YXZ, clamped yaw +/-60deg, pitch +/-20deg, Z roll strictly 0)
    const headBone = activeRig.bonesByName.Head;
    const neckBone = activeRig.bonesByName.Neck;
    if (neckBone) {
      neckBone.rotation.order = 'YXZ';
      neckBone.rotation.z = 0;
    }
    if (headBone) {
      headBone.rotation.order = 'YXZ';
      if (!activeEmote) {
        const blend = Math.min(1, delta * 12);
        curHeadYaw += (targetLookYaw - curHeadYaw) * blend;
        curHeadPitch += (targetLookPitch - curHeadPitch) * blend;
        headBone.rotation.set(
          THREE.MathUtils.clamp(curHeadPitch, -MAX_HEAD_PITCH, MAX_HEAD_PITCH),
          THREE.MathUtils.clamp(curHeadYaw, -MAX_HEAD_YAW, MAX_HEAD_YAW),
          0,
          'YXZ'
        );
      } else {
        headBone.rotation.z = 0;
      }
    }

    // Morph-target eyelid blinking
    blinkTimer -= delta;
    if (blinkTimer <= 0) blinkTimer = 3.0 + Math.random() * 2.5;
    const isBlinking = blinkTimer < 0.13;
    const lidMesh = activeRig.meshesByName.Eyelids;
    if (lidMesh && lidMesh.morphTargetInfluences && lidMesh.morphTargetInfluences.length > 0) {
      lidMesh.morphTargetInfluences[0] = isBlinking ? 1.0 : 0.0;
    }

    // Ground Foot Snapping
    const lFoot = activeRig.bonesByName.LeftFoot;
    const rFoot = activeRig.bonesByName.RightFoot;
    if (lFoot && rFoot && targetAnimState !== 'jump') {
      let floorY = root.position.y;
      if (groundObjects && groundObjects.length > 0) {
        rayOrigin.set(root.position.x, root.position.y + 1.2, root.position.z);
        raycaster.set(rayOrigin, RAY_DOWN);
        raycaster.far = 2.6;
        const hits = raycaster.intersectObjects(groundObjects, false);
        if (hits.length > 0) floorY = hits[0].point.y;
      }
      lFoot.getWorldPosition(fPosL);
      rFoot.getWorldPosition(fPosR);
      const minFootY = Math.min(fPosL.y, fPosR.y);
      const targetFootBoneY = floorY + 0.070;
      const corr = THREE.MathUtils.clamp(targetFootBoneY - minFootY, -0.06, 0.10);
      activeRig.rigRoot.position.y += (corr - activeRig.rigRoot.position.y) * Math.min(1, delta * 16);
    } else {
      activeRig.rigRoot.position.y *= Math.max(0, 1 - delta * 10);
    }

    // Update 3-node Verlet physics tail on Uthariyam / Saree Pallu free hanging end
    if (verletTail.group.visible && activeRig.bonesByName.Chest) {
      let vx = 0, vz = 0;
      if (hasPrevPos && delta > 0.0001) {
        vx = (root.position.x - prevRootPos.x) / delta;
        vz = (root.position.z - prevRootPos.z) / delta;
      }
      prevRootPos.copy(root.position);
      hasPrevPos = true;

      // Convert world move velocity into avatar-local drag so moving forward streams cloth behind back (-Z)
      const cosR = Math.cos(-root.rotation.y);
      const sinR = Math.sin(-root.rotation.y);
      const localVx = vx * cosR - vz * sinR;
      const localVz = vx * sinR + vz * cosR;
      verletTail.step(delta, time, -localVx * 0.35, -localVz * 0.45);
    } else {
      prevRootPos.copy(root.position);
      hasPrevPos = true;
    }
  }

  ensureRigLoaded();

  return {
    root,
    applyConfig,
    getConfig: () => cloneAvatarConfig(config),
    updateAnimation,
    triggerEmote,
    setSpeaking,
    setDistanceFromCamera,
    setLookAt,
    setGroundObjects,
    getHeadDebugRotation,
    getArmDebugData
  };
}

/**
 * 3-Node Verlet Cloth Tail hanging from Left Shoulder back crest (+X = +0.128, y=1.41, z=-0.055)
 */
function createVerletClothTail(baseMat, borderMat) {
  const group = new THREE.Group();
  const rows = 5;
  const cols = 4;
  const width = 0.145;
  const segLen = 0.23;

  const anchor = new THREE.Vector3(0.128, 1.41, -0.055);
  const pMid = new THREE.Vector3(0.120, 1.18, -0.138);
  const pMidPrev = pMid.clone();
  const pTip = new THREE.Vector3(0.112, 0.95, -0.165);
  const pTipPrev = pTip.clone();

  const buildRibbonGeo = () => {
    const pos = new Float32Array((rows + 1) * (cols + 1) * 3);
    const uvs = [];
    const idx = [];
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        uvs.push(c / cols, r / rows);
      }
    }
    const stride = cols + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * stride + c;
        const b = a + 1;
        const c0 = a + stride;
        const d = c0 + 1;
        idx.push(a, c0, b, b, c0, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    return g;
  };

  const geo = buildRibbonGeo();
  const mesh = new THREE.Mesh(geo, baseMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  const edgeGeo = buildRibbonGeo();
  const edgeMesh = new THREE.Mesh(edgeGeo, borderMat);
  edgeMesh.castShadow = true;
  group.add(edgeMesh);

  const enforceDist = (a, b, targetLen, pinA) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dy, dz) || 1e-5;
    const diff = (dist - targetLen) / dist;
    if (pinA) {
      b.x -= dx * diff;
      b.y -= dy * diff;
      b.z -= dz * diff;
    } else {
      a.x += dx * diff * 0.5;
      a.y += dy * diff * 0.5;
      a.z += dz * diff * 0.5;
      b.x -= dx * diff * 0.5;
      b.y -= dy * diff * 0.5;
      b.z -= dz * diff * 0.5;
    }
  };

  const writePositions = (curve) => {
    const posAttr = geo.attributes.position;
    const edgeAttr = edgeGeo.attributes.position;
    const stride = cols + 1;
    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      const p = curve.getPoint(t);
      const halfW = width * 0.5 * (0.95 + 0.16 * t);
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const across = (u - 0.5) * 2;
        const pleatZ = Math.sin(u * Math.PI * 3) * 0.005;
        const vx = p.x + across * halfW;
        const vy = p.y;
        const vz = p.z + pleatZ;
        posAttr.setXYZ(r * stride + c, vx, vy, vz);

        const eAcross = 0.72 + u * 0.28;
        edgeAttr.setXYZ(r * stride + c, p.x + eAcross * halfW, p.y, p.z - 0.002);
      }
    }
    posAttr.needsUpdate = true;
    edgeAttr.needsUpdate = true;
    geo.computeVertexNormals();
    edgeGeo.computeVertexNormals();
  };

  // Seed initial geometry
  writePositions(new THREE.CatmullRomCurve3([anchor, pMid, pTip]));

  function setBorderOnly(onlyBorder) {
    mesh.material = onlyBorder ? borderMat : baseMat;
  }

  function step(delta, time, dragX, dragZ) {
    const dt = Math.min(0.033, delta);
    const dt2 = dt * dt;
    const damp = 0.88;
    const breezeX = Math.sin(time * 1.8) * 0.65 + dragX * 2.2;
    const breezeZ = Math.cos(time * 1.4) * 0.35 + dragZ * 2.4 - 0.85; // slight backward drape bias

    // Verlet integration on mid & tip
    const mx = (pMid.x - pMidPrev.x) * damp + breezeX * dt2;
    const my = (pMid.y - pMidPrev.y) * damp - 9.8 * dt2;
    const mz = (pMid.z - pMidPrev.z) * damp + breezeZ * dt2;
    pMidPrev.copy(pMid);
    pMid.x += mx; pMid.y += my; pMid.z += mz;

    const tx = (pTip.x - pTipPrev.x) * damp + breezeX * 1.4 * dt2;
    const ty = (pTip.y - pTipPrev.y) * damp - 9.8 * dt2;
    const tz = (pTip.z - pTipPrev.z) * damp + breezeZ * 1.4 * dt2;
    pTipPrev.copy(pTip);
    pTip.x += tx; pTip.y += ty; pTip.z += tz;

    for (let it = 0; it < 3; it++) {
      enforceDist(anchor, pMid, segLen, true);
      enforceDist(pMid, pTip, segLen, false);
      // Keep free tail cleanly behind back torso/waist (-Z)
      if (pMid.z > -0.13) pMid.z = -0.13;
      if (pTip.z > -0.145) pTip.z = -0.145;
    }

    writePositions(new THREE.CatmullRomCurve3([anchor, pMid, pTip]));
  }

  return { group, step, setBorderOnly };
}

/**
 * Flush Bone-Attached Kerala Accessories (+X = Left, -X = Right, +Z = Front)
 */
function buildBoneAccessories({ headAccGroup, chestAccGroup, hipsAccGroup, lHandBone, rHandBone }, { goldMat, whiteFlowerMat }) {
  // 1. Thilakam flush on forehead
  const thilakamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.122, 0.100),
    new THREE.Vector3(0, 0.140, 0.098)
  ]);
  const thilakam = new THREE.Mesh(
    new THREE.TubeGeometry(thilakamCurve, 4, 0.0055, 6, false),
    new THREE.MeshBasicMaterial({ color: '#dc2626' })
  );
  headAccGroup.add(thilakam);

  // 2. Mulla Poo hugging back of Head/Hair
  const mullaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.062, 0.092, -0.075),
    new THREE.Vector3(-0.036, 0.084, -0.102),
    new THREE.Vector3(0, 0.080, -0.110),
    new THREE.Vector3(0.036, 0.084, -0.102),
    new THREE.Vector3(0.062, 0.092, -0.075)
  ]);
  const mulla = new THREE.Mesh(new THREE.TubeGeometry(mullaCurve, 16, 0.015, 7, false), whiteFlowerMat);
  headAccGroup.add(mulla);

  // 3. Jimikki Kammal flush on sculpted earlobes (+/-0.092)
  const jimikkiGroup = new THREE.Group();
  [-0.092, 0.092].forEach((ex) => {
    const stud = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), goldMat);
    stud.position.set(ex, 0.068, -0.004);
    jimikkiGroup.add(stud);

    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.028, 10), goldMat);
    bell.position.set(ex, 0.048, -0.004);
    jimikkiGroup.add(bell);
  });
  headAccGroup.add(jimikkiGroup);

  // 4. Mango Mala resting flush on neck collar & upper chest
  const malaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.185, -0.052),
    new THREE.Vector3(0.055, 0.172, 0.015),
    new THREE.Vector3(0.052, 0.115, 0.108),
    new THREE.Vector3(0, 0.074, 0.128),
    new THREE.Vector3(-0.052, 0.115, 0.108),
    new THREE.Vector3(-0.055, 0.172, 0.015)
  ], true);
  const mangoMala = new THREE.Mesh(new THREE.TubeGeometry(malaCurve, 28, 0.011, 8, true), goldMat);
  chestAccGroup.add(mangoMala);

  // 5. Festival Garland wrapping behind Neck & resting flush against chest sternum
  const garlandCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.192, -0.056),
    new THREE.Vector3(0.064, 0.172, 0.012),
    new THREE.Vector3(0.068, 0.065, 0.124),
    new THREE.Vector3(0.036, -0.045, 0.130),
    new THREE.Vector3(0, -0.075, 0.126),
    new THREE.Vector3(-0.036, -0.045, 0.130),
    new THREE.Vector3(-0.068, 0.065, 0.124),
    new THREE.Vector3(-0.064, 0.172, 0.012)
  ], true);
  const garland = new THREE.Mesh(
    new THREE.TubeGeometry(garlandCurve, 34, 0.020, 8, true),
    new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.65 })
  );
  chestAccGroup.add(garland);

  // 6. Oddiyanam contoured waist belt
  const beltPts = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    beltPts.push(new THREE.Vector3(Math.cos(a) * 0.172, 0.04, Math.sin(a) * 0.118));
  }
  const oddiyanam = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beltPts, true), 28, 0.012, 7, true),
    goldMat
  );
  hipsAccGroup.add(oddiyanam);

  // 7. Nettipattam Crown on head crown
  const crown = new THREE.Group();
  const crownRim = new THREE.Mesh(new THREE.CylinderGeometry(0.090, 0.100, 0.07, 14), goldMat);
  crownRim.position.set(0, 0.205, 0.005);
  crown.add(crownRim);
  const crownPeak = new THREE.Mesh(new THREE.ConeGeometry(0.074, 0.12, 12), goldMat);
  crownPeak.position.set(0, 0.285, 0.005);
  crown.add(crownPeak);
  headAccGroup.add(crown);

  // 8. Contoured Thorthu over Right shoulder (-X = -0.125, opposite Uthariyam on Left +X)
  const thorthuCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.115, -0.02, 0.122),
    new THREE.Vector3(-0.125, 0.11, 0.105),
    new THREE.Vector3(-0.125, 0.165, 0.0),
    new THREE.Vector3(-0.115, 0.11, -0.102),
    new THREE.Vector3(-0.105, -0.04, -0.122)
  ]);
  const thorthu = new THREE.Mesh(
    new THREE.TubeGeometry(thorthuCurve, 18, 0.026, 8, false),
    new THREE.MeshStandardMaterial({ color: '#fdf6e9', roughness: 0.78 })
  );
  thorthu.scale.set(1.35, 1.0, 0.55);
  chestAccGroup.add(thorthu);

  // 9. Contoured Sunglasses flush on nose bridge & eyes
  const shades = new THREE.Group();
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.75 });
  [-0.033, 0.033].forEach((sx) => {
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.017, 0.008, 12), glassMat);
    lens.rotation.x = Math.PI / 2;
    lens.scale.set(1.2, 1, 0.78);
    lens.position.set(sx, 0.098, 0.112);
    shades.add(lens);
  });
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.022, 0.101, 0.112),
    new THREE.Vector3(0, 0.104, 0.115),
    new THREE.Vector3(0.022, 0.101, 0.112)
  ]);
  shades.add(new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 6, 0.003, 5, false), glassMat));
  headAccGroup.add(shades);

  // 10. Gold Wrist Bangles (Vala) snugged onto LeftHand (+X) & RightHand (-X)
  const valaMeshes = [];
  [
    { hb: lHandBone, sign: 1 },
    { hb: rHandBone, sign: -1 }
  ].forEach(({ hb, sign }) => {
    const bangle = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.007, 8, 16), goldMat);
    bangle.rotation.x = Math.PI / 2;
    bangle.rotation.y = -sign * ARM_A_ANGLE;
    bangle.position.set(-sign * 0.004, 0.014, 0);
    hb.add(bangle);
    valaMeshes.push(bangle);
  });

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

  for (const node of Object.values(map)) {
    if (Array.isArray(node)) node.forEach((n) => { n.visible = false; });
    else node.visible = false;
  }
  return map;
}
