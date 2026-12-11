import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// 21-bone Mixamo-compatible +Z forward skeleton (+X = Left, -X = Right)
export const BONE_IDX = {
  Hips: 0,
  Spine: 1,
  Chest: 2,
  Neck: 3,
  Head: 4,
  LeftShoulder: 5,
  LeftArm: 6,
  LeftForeArm: 7,
  LeftForeArmTwist: 8,
  LeftHand: 9,
  RightShoulder: 10,
  RightArm: 11,
  RightForeArm: 12,
  RightForeArmTwist: 13,
  RightHand: 14,
  LeftUpLeg: 15,
  LeftLeg: 16,
  LeftFoot: 17,
  RightUpLeg: 18,
  RightLeg: 19,
  RightFoot: 20
};

const ARM_A_ANGLE = 0.26;
const SIN_A = Math.sin(ARM_A_ANGLE);
const COS_A = Math.cos(ARM_A_ANGLE);

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('/vendor/three-jsm/libs/draco/');

const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

const modelCache = new Map();
const garmentCacheByTier = { full: null, lod: null };

export function loadAvatarGLB(variant = 'male') {
  const url =
    variant === 'lod'
      ? '/assets/models/avatar-lod.glb'
      : variant === 'female'
      ? '/assets/models/avatar-female.glb'
      : '/assets/models/avatar-male.glb';

  if (!modelCache.has(url)) {
    const p = new Promise((resolve, reject) => {
      gltfLoader.load(
        url,
        (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations || [] }),
        undefined,
        (err) => reject(err)
      );
    });
    modelCache.set(url, p);
  }
  return modelCache.get(url);
}

export function cloneRiggedGLB(cachedGltf) {
  const clonedRoot = SkeletonUtils.clone(cachedGltf.scene);
  let skeleton = null;
  const bonesByName = {};
  const meshesByName = {};

  clonedRoot.traverse((obj) => {
    if (obj.isBone) {
      obj.rotation.order = 'YXZ';
      bonesByName[obj.name] = obj;
    }
    if (obj.isSkinnedMesh) {
      meshesByName[obj.name] = obj;
      if (!skeleton && obj.skeleton) skeleton = obj.skeleton;
    }
  });

  if (!skeleton) {
    const ordered = Object.keys(BONE_IDX).map((n) => bonesByName[n]).filter(Boolean);
    skeleton = new THREE.Skeleton(ordered);
  }

  return {
    root: clonedRoot,
    skeleton,
    bonesByName,
    meshesByName,
    animations: cachedGltf.animations
  };
}

/**
 * Welds cylinder UV seam normals across s = 0 and s = radialSegs so clothing has even shading.
 */
function weldSeamNormals(geo, ringsCount, stride) {
  const norm = geo.attributes.normal;
  for (let r = 0; r < ringsCount; r++) {
    const i0 = r * stride;
    const iEnd = i0 + (stride - 1);
    const nx = norm.getX(i0) + norm.getX(iEnd);
    const ny = norm.getY(i0) + norm.getY(iEnd);
    const nz = norm.getZ(i0) + norm.getZ(iEnd);
    const len = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(i0, nx / len, ny / len, nz / len);
    norm.setXYZ(iEnd, nx / len, ny / len, nz / len);
  }
  norm.needsUpdate = true;
}

/**
 * Shared sculpted, pleated & contoured Kerala garments skinned to the 21-bone skeleton.
 */
export function getSharedGarmentGeometries(isLod = false) {
  const tierKey = isLod ? 'lod' : 'full';
  if (garmentCacheByTier[tierKey]) return garmentCacheByTier[tierKey];

  const normalizeW = (pairs) => {
    const idx = [0, 0, 0, 0];
    const w = [0, 0, 0, 0];
    let sum = 0;
    for (let i = 0; i < Math.min(4, pairs.length); i++) {
      idx[i] = pairs[i][0];
      w[i] = pairs[i][1];
      sum += pairs[i][1];
    }
    if (sum > 0) for (let i = 0; i < 4; i++) w[i] /= sum;
    else w[0] = 1;
    return { idx, w };
  };

  const buildSkinnedCloth = (rings, segs = 28, pleats = 0, frontFoldEmphasis = false) => {
    const pos = [];
    const uvs = [];
    const si = [];
    const sw = [];
    const idx = [];

    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const v = r / Math.max(1, rings.length - 1);
      const rotZ = ring.rotZ || 0;
      const cz = Math.cos(rotZ);
      const sz = Math.sin(rotZ);

      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const theta = u * Math.PI * 2;

        let pleatRipple = 0;
        if (pleats > 0) {
          const baseWave = Math.sin(theta * pleats) * 0.011;
          const frontWeight = frontFoldEmphasis
            ? 0.40 + 0.90 * Math.pow(Math.max(0, Math.sin(theta)), 2)
            : 1.0;
          pleatRipple = baseWave * frontWeight * (1.0 - v * 0.50);
        }

        let lx = Math.cos(theta) * (ring.rx + pleatRipple);
        let ly = 0;
        const lz = Math.sin(theta) * (ring.rz + pleatRipple);

        if (rotZ) {
          const nx = lx * cz - ly * sz;
          const ny = lx * sz + ly * cz;
          lx = nx;
          ly = ny;
        }

        pos.push((ring.ox || 0) + lx, ring.y + ly, (ring.oz || 0) + lz);
        uvs.push(u, v);

        let pairs = ring.weights;
        if (ring.splitLegs) {
          // +X = Left leg, -X = Right leg
          const sideX = Math.cos(theta);
          const leftFactor = THREE.MathUtils.smoothstep(sideX, -0.82, 0.82);
          const rightFactor = 1 - leftFactor;
          const upW = ring.legUpW ?? 0.6;
          const lowW = 1 - upW;
          pairs = [
            [BONE_IDX.LeftUpLeg, leftFactor * upW],
            [BONE_IDX.LeftLeg, leftFactor * lowW],
            [BONE_IDX.RightUpLeg, rightFactor * upW],
            [BONE_IDX.RightLeg, rightFactor * lowW]
          ];
        }
        const nw = normalizeW(pairs);
        si.push(nw.idx[0], nw.idx[1], nw.idx[2], nw.idx[3]);
        sw.push(nw.w[0], nw.w[1], nw.w[2], nw.w[3]);
      }
    }

    const stride = segs + 1;
    for (let r = 0; r < rings.length - 1; r++) {
      for (let s = 0; s < segs; s++) {
        const a = r * stride + s;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    weldSeamNormals(geo, rings.length, stride);
    return geo;
  };

  // Fitted Shirt / Blouse Torso with open neckline so Neck stays visible (collar ends at y=1.425)
  const shirtTorso = buildSkinnedCloth(
    [
      { y: 0.94, rx: 0.168, rz: 0.114, weights: [[BONE_IDX.Hips, 0.8], [BONE_IDX.Spine, 0.2]] },
      { y: 1.09, rx: 0.142, rz: 0.104, weights: [[BONE_IDX.Spine, 0.85], [BONE_IDX.Chest, 0.15]] },
      { y: 1.24, rx: 0.174, rz: 0.126, weights: [[BONE_IDX.Chest, 0.8], [BONE_IDX.Spine, 0.2]] },
      { y: 1.35, rx: 0.186, rz: 0.128, weights: [[BONE_IDX.Chest, 1]] },
      { y: 1.41, rx: 0.160, rz: 0.104, weights: [[BONE_IDX.Chest, 0.9], [BONE_IDX.Neck, 0.1]] },
      { y: 1.425, rx: 0.088, rz: 0.074, weights: [[BONE_IDX.Chest, 0.7], [BONE_IDX.Neck, 0.3]] }
    ],
    isLod ? 10 : 24
  );

  // Seamless Deltoid-Blended A-Pose Sleeves (+X = Left, -X = Right)
  const makeSleeve = (sign) => {
    const shX = sign * 0.176;
    const rotZ = -sign * ARM_A_ANGLE;
    const pt = (d) => [shX + sign * d * SIN_A, 1.42 - d * COS_A];
    const [x0, y0] = pt(0.0);
    const [x1, y1] = pt(0.11);
    const [x2, y2] = pt(0.22);
    const shB = sign > 0 ? BONE_IDX.LeftShoulder : BONE_IDX.RightShoulder;
    const armB = sign > 0 ? BONE_IDX.LeftArm : BONE_IDX.RightArm;
    const foreB = sign > 0 ? BONE_IDX.LeftForeArm : BONE_IDX.RightForeArm;
    return buildSkinnedCloth(
      [
        { ox: shX - sign * 0.032, y: 1.41, rx: 0.062, rz: 0.064, rotZ, weights: [[BONE_IDX.Chest, 0.55], [shB, 0.35], [armB, 0.10]] },
        { ox: x0, y: y0, rx: 0.060, rz: 0.062, rotZ, weights: [[shB, 0.30], [armB, 0.70]] },
        { ox: x1, y: y1, rx: 0.056, rz: 0.058, rotZ, weights: [[armB, 1]] },
        { ox: x2, y: y2, rx: 0.052, rz: 0.054, rotZ, weights: [[armB, 0.85], [foreB, 0.15]] }
      ],
      isLod ? 6 : 14
    );
  };
  const sleeveLeft = makeSleeve(1);
  const sleeveRight = makeSleeve(-1);

  // Split Mundu / Set Saree: Upper Waist Pleat Band + Ankle-Height Lower Skirt (exposing ankles & bare feet!)
  const munduWaist = buildSkinnedCloth(
    [
      { y: 0.84, rx: 0.184, rz: 0.128, weights: [[BONE_IDX.Hips, 0.90], [BONE_IDX.Spine, 0.10]] },
      { y: 0.92, rx: 0.178, rz: 0.124, weights: [[BONE_IDX.Hips, 0.80], [BONE_IDX.Spine, 0.20]] },
      { y: 0.98, rx: 0.174, rz: 0.120, weights: [[BONE_IDX.Hips, 0.70], [BONE_IDX.Spine, 0.30]] }
    ],
    isLod ? 10 : 30,
    isLod ? 0 : 14,
    true
  );

  // Ankle-length lower Mundu/Saree skirt (hem sits at y=0.145m cleanly above ankle y=0.085 & feet!)
  const munduBody = buildSkinnedCloth(
    [
      { y: 0.145, rx: 0.205, rz: 0.155, splitLegs: true, legUpW: 0.20 },
      { y: 0.32, rx: 0.202, rz: 0.150, splitLegs: true, legUpW: 0.42 },
      { y: 0.52, rx: 0.194, rz: 0.140, splitLegs: true, legUpW: 0.72 },
      { y: 0.72, rx: 0.186, rz: 0.130, splitLegs: true, legUpW: 0.90 },
      { y: 0.89, rx: 0.178, rz: 0.124, weights: [[BONE_IDX.Hips, 1]] }
    ],
    isLod ? 10 : 32,
    isLod ? 0 : 12,
    true
  );

  const munduBorder = buildSkinnedCloth(
    [
      { y: 0.140, rx: 0.209, rz: 0.159, splitLegs: true, legUpW: 0.20 },
      { y: 0.225, rx: 0.206, rz: 0.156, splitLegs: true, legUpW: 0.32 }
    ],
    isLod ? 10 : 32,
    isLod ? 0 : 12,
    true
  );

  // Flared Pleated Skirt (Pattu Pavada, Mohiniyattam, Thiruvathira, Kathakali, Theyyam) — ankle hem y=0.14
  const flaredSkirt = buildSkinnedCloth(
    [
      { y: 0.14, rx: 0.315, rz: 0.255, splitLegs: true, legUpW: 0.18 },
      { y: 0.36, rx: 0.275, rz: 0.215, splitLegs: true, legUpW: 0.48 },
      { y: 0.62, rx: 0.225, rz: 0.168, splitLegs: true, legUpW: 0.80 },
      { y: 0.85, rx: 0.185, rz: 0.132, weights: [[BONE_IDX.Hips, 1]] },
      { y: 0.96, rx: 0.172, rz: 0.118, weights: [[BONE_IDX.Hips, 1]] }
    ],
    isLod ? 10 : 34,
    isLod ? 0 : 16,
    false
  );

  const flaredBorder = buildSkinnedCloth(
    [
      { y: 0.135, rx: 0.320, rz: 0.260, splitLegs: true, legUpW: 0.18 },
      { y: 0.23, rx: 0.302, rz: 0.244, splitLegs: true, legUpW: 0.30 }
    ],
    isLod ? 10 : 34,
    isLod ? 0 : 16,
    false
  );

  // Casual / Churidar Trousers (+X = Left, -X = Right)
  const makeTrouser = (sign) => {
    const ox = sign * 0.094;
    const upB = sign > 0 ? BONE_IDX.LeftUpLeg : BONE_IDX.RightUpLeg;
    const lowB = sign > 0 ? BONE_IDX.LeftLeg : BONE_IDX.RightLeg;
    const footB = sign > 0 ? BONE_IDX.LeftFoot : BONE_IDX.RightFoot;
    return buildSkinnedCloth(
      [
        { ox, y: 0.12, rx: 0.048, rz: 0.050, weights: [[lowB, 0.78], [footB, 0.22]] },
        { ox, y: 0.32, rx: 0.064, rz: 0.068, weights: [[lowB, 1]] },
        { ox, y: 0.52, rx: 0.066, rz: 0.068, weights: [[upB, 0.5], [lowB, 0.5]] },
        { ox, y: 0.74, rx: 0.082, rz: 0.084, weights: [[upB, 1]] },
        { ox, y: 0.92, rx: 0.092, rz: 0.094, weights: [[BONE_IDX.Hips, 0.3], [upB, 0.7]] }
      ],
      isLod ? 6 : 16
    );
  };
  const trouserLeft = makeTrouser(1);
  const trouserRight = makeTrouser(-1);

  const kurtiHem = buildSkinnedCloth(
    [
      { y: 0.52, rx: 0.215, rz: 0.152, splitLegs: true, legUpW: 0.85 },
      { y: 0.75, rx: 0.185, rz: 0.130, weights: [[BONE_IDX.Hips, 0.85], [BONE_IDX.Spine, 0.15]] },
      { y: 0.95, rx: 0.170, rz: 0.116, weights: [[BONE_IDX.Hips, 1]] }
    ],
    isLod ? 10 : 24,
    isLod ? 0 : 8
  );

  /**
   * Thick, Pleated 3D Draped Cloth (Closed double-face ribbon with 6mm thickness & edge kasavu border).
   * Drapes cleanly from Left Shoulder (+X) diagonally across Chest to Right Waist (-X).
   */
  const buildThickDrapedCloth = (spinePoints, width, thickness = 0.006, edgeOnly = false) => {
    const spline = new THREE.CatmullRomCurve3(spinePoints);
    const lenSegs = isLod ? 8 : 26;
    const segsU = isLod ? 3 : 7;
    const pos = [];
    const uvs = [];
    const si = [];
    const sw = [];
    const idx = [];

    const tan = new THREE.Vector3();
    const binorm = new THREE.Vector3();

    // Two layers: outer face (layer=0) and inner face (layer=1) for real fabric thickness
    for (let layer = 0; layer < 2; layer++) {
      const layerOff = layer === 0 ? thickness : 0.0;
      for (let i = 0; i <= lenSegs; i++) {
        const v = i / lenSegs;
        const p = spline.getPoint(v);
        spline.getTangent(v, tan).normalize();

        const out = new THREE.Vector3(p.x * 0.65, 0.20, p.z).normalize();
        binorm.crossVectors(tan, out).normalize();

        const halfW = width * 0.5 * (0.90 + 0.18 * v);

        let pairs;
        if (v < 0.28) pairs = [[BONE_IDX.Hips, 0.5], [BONE_IDX.Spine, 0.5]];
        else if (v < 0.55) pairs = [[BONE_IDX.Spine, 0.35], [BONE_IDX.Chest, 0.65]];
        else if (v < 0.80) pairs = [[BONE_IDX.Chest, 0.72], [BONE_IDX.LeftShoulder, 0.28]];
        else pairs = [[BONE_IDX.Chest, 0.85], [BONE_IDX.LeftShoulder, 0.15]];
        const nw = normalizeW(pairs);

        for (let j = 0; j <= segsU; j++) {
          const u = j / segsU;
          const across = edgeOnly ? 0.76 + u * 0.24 : (u - 0.5) * 2;
          const pleat = edgeOnly ? 0.002 : Math.sin(u * Math.PI * 4) * 0.0065;
          const pushOut = layerOff + 0.007 + pleat;
          pos.push(
            p.x + binorm.x * across * halfW + out.x * pushOut,
            p.y + binorm.y * across * halfW + out.y * pushOut,
            p.z + binorm.z * across * halfW + out.z * pushOut
          );
          uvs.push(u, v);
          si.push(nw.idx[0], nw.idx[1], nw.idx[2], nw.idx[3]);
          sw.push(nw.w[0], nw.w[1], nw.w[2], nw.w[3]);
        }
      }
    }

    const layerVerts = (lenSegs + 1) * (segsU + 1);
    const stride = segsU + 1;
    // Outer & inner faces
    for (let i = 0; i < lenSegs; i++) {
      for (let j = 0; j < segsU; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);

        const ia = layerVerts + a;
        const ib = layerVerts + b;
        const ic = layerVerts + c;
        const id = layerVerts + d;
        idx.push(ia, ib, ic, ib, id, ic);
      }
    }
    // Stitch side edges (j=0 and j=segsU) to give solid visible edge thickness
    for (let i = 0; i < lenSegs; i++) {
      const l0 = i * stride;
      const l1 = (i + 1) * stride;
      const il0 = layerVerts + l0;
      const il1 = layerVerts + l1;
      idx.push(l0, il0, l1, l1, il0, il1);

      const r0 = i * stride + segsU;
      const r1 = (i + 1) * stride + segsU;
      const ir0 = layerVerts + r0;
      const ir1 = layerVerts + r1;
      idx.push(r0, r1, ir0, r1, ir1, ir0);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  // True Uthariyam / Saree Pallu: drapes from Right Waist (-X) diagonally across Chest up over Left Shoulder (+X)!
  const uthariyamSpine = [
    new THREE.Vector3(-0.145, 0.95, 0.112),  // Right waist tuck (-X)
    new THREE.Vector3(-0.055, 1.12, 0.125),  // Lower chest diagonal
    new THREE.Vector3(0.055, 1.29, 0.132),   // Upper chest diagonal
    new THREE.Vector3(0.125, 1.43, 0.052),   // Left shoulder crest (+X)
    new THREE.Vector3(0.128, 1.41, -0.055)   // Upper back transition (free tail continues dynamically via Verlet!)
  ];
  const sareePallu = buildThickDrapedCloth(uthariyamSpine, 0.155, 0.006, false);
  const sareePalluBorder = buildThickDrapedCloth(uthariyamSpine, 0.160, 0.007, true);

  // Men's Traditional Uthariyam / Angavastram (same diagonal drape over Left Shoulder to Right Waist)
  const angavastram = buildThickDrapedCloth(uthariyamSpine, 0.135, 0.006, false);
  const angaBorder = buildThickDrapedCloth(uthariyamSpine, 0.140, 0.007, true);

  garmentCacheByTier[tierKey] = {
    shirtTorso,
    sleeveLeft,
    sleeveRight,
    munduWaist,
    munduBody,
    munduBorder,
    flaredSkirt,
    flaredBorder,
    trouserLeft,
    trouserRight,
    kurtiHem,
    sareePallu,
    sareePalluBorder,
    angavastram,
    angaBorder
  };

  return garmentCacheByTier[tierKey];
}
