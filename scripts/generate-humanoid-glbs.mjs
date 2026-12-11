import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';

// Polyfill FileReader for Three.js GLTFExporter binary (.glb) export in Node.js
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        if (typeof this.onloadend === 'function') this.onloadend({ target: this });
        else if (typeof this.onload === 'function') this.onload({ target: this });
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString('base64');
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
        if (typeof this.onloadend === 'function') this.onloadend({ target: this });
        else if (typeof this.onload === 'function') this.onload({ target: this });
      });
    }
  };
}

// Resolve 'three' bare specifier for JSM GLTFExporter
const threeUrl = new URL('../node_modules/three/build/three.module.js', import.meta.url).href;
const loaderCode = `
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'three') return { shortCircuit: true, url: '${threeUrl}' };
  return nextResolve(specifier, context);
}
`;
register(`data:text/javascript;base64,${Buffer.from(loaderCode).toString('base64')}`);

const THREE = await import('three');
const { GLTFExporter } = await import('../node_modules/three/examples/jsm/exporters/GLTFExporter.js');

const OUT_DIR = path.resolve('public/assets/models');
fs.mkdirSync(OUT_DIR, { recursive: true });

// 21-bone Mixamo-compatible +Z forward skeleton (+X = Left, -X = Right)
const B = {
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

// Natural A-pose arm abduction (~15 deg outward so arms never clip torso/clothes)
const ARM_A_ANGLE = 0.26;
const SIN_A = Math.sin(ARM_A_ANGLE);
const COS_A = Math.cos(ARM_A_ANGLE);

function createHumanoidSkeleton(isFemale) {
  const shoulderHalfW = isFemale ? 0.164 : 0.190;
  const hipHalfW = isFemale ? 0.098 : 0.090;

  const bones = [];
  const makeBone = (name, x, y, z, parent) => {
    const b = new THREE.Bone();
    b.name = name;
    b.rotation.order = 'YXZ';
    b.position.set(x, y, z);
    if (parent) parent.add(b);
    bones.push(b);
    return b;
  };

  // Total height ~1.77m, head height ~0.236m (~7.5 heads tall)
  const hips = makeBone('Hips', 0, 0.94, 0, null);
  const spine = makeBone('Spine', 0, 0.14, 0, hips);
  const chest = makeBone('Chest', 0, 0.20, 0, spine);
  const neck = makeBone('Neck', 0, 0.17, 0, chest);
  makeBone('Head', 0, 0.10, 0, neck);

  // Left arm chain (+X side) in natural A-pose with forearm twist bone
  const lSh = makeBone('LeftShoulder', 0.055, 0.14, 0, chest);
  const lArm = makeBone('LeftArm', shoulderHalfW - 0.055, 0, 0, lSh);
  const lFore = makeBone('LeftForeArm', 0.27 * SIN_A, -0.27 * COS_A, -0.01, lArm);
  const lTwist = makeBone('LeftForeArmTwist', 0.12 * SIN_A, -0.12 * COS_A, 0.012, lFore);
  makeBone('LeftHand', 0.12 * SIN_A, -0.12 * COS_A, 0.013, lTwist);

  // Right arm chain (-X side) in natural A-pose with forearm twist bone
  const rSh = makeBone('RightShoulder', -0.055, 0.14, 0, chest);
  const rArm = makeBone('RightArm', -(shoulderHalfW - 0.055), 0, 0, rSh);
  const rFore = makeBone('RightForeArm', -0.27 * SIN_A, -0.27 * COS_A, -0.01, rArm);
  const rTwist = makeBone('RightForeArmTwist', -0.12 * SIN_A, -0.12 * COS_A, 0.012, rFore);
  makeBone('RightHand', -0.12 * SIN_A, -0.12 * COS_A, 0.013, rTwist);

  // Legs (Left = +X, Right = -X)
  const lUp = makeBone('LeftUpLeg', hipHalfW, -0.04, 0, hips);
  const lLeg = makeBone('LeftLeg', 0, -0.42, 0, lUp);
  makeBone('LeftFoot', 0, -0.41, 0, lLeg);

  const rUp = makeBone('RightUpLeg', -hipHalfW, -0.04, 0, hips);
  const rLeg = makeBone('RightLeg', 0, -0.42, 0, rUp);
  makeBone('RightFoot', 0, -0.41, 0, rLeg);

  hips.updateMatrixWorld(true);
  return { hips, bones, skeleton: new THREE.Skeleton(bones), shoulderHalfW, hipHalfW };
}

function normalizeWeights(pairs) {
  const idx = [0, 0, 0, 0];
  const w = [0, 0, 0, 0];
  let sum = 0;
  for (let i = 0; i < Math.min(4, pairs.length); i++) {
    idx[i] = pairs[i][0];
    w[i] = pairs[i][1];
    sum += pairs[i][1];
  }
  if (sum > 0) {
    for (let i = 0; i < 4; i++) w[i] /= sum;
  } else {
    w[0] = 1;
  }
  return { idx, w };
}

/**
 * Smooth indexed anatomical loft with welded UV seam normals (no half-dark lighting split).
 */
function buildLoftedPart(rings, radialSegs = 22, { capBottom = false, capTop = false } = {}) {
  const positions = [];
  const uvs = [];
  const skinIndices = [];
  const skinWeights = [];
  const indices = [];

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const v = r / Math.max(1, rings.length - 1);
    const wArr = normalizeWeights(ring.weights);
    const rotZ = ring.rotZ || 0;
    const rotX = ring.rotX || 0;
    const cz = Math.cos(rotZ);
    const sz = Math.sin(rotZ);
    const cx = Math.cos(rotX);
    const sx = Math.sin(rotX);

    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      let lx = Math.cos(theta) * ring.rx;
      let ly = 0;
      let lz = Math.sin(theta) * ring.rz;

      if (ring.deform) {
        const d = ring.deform(theta, lx, lz);
        lx = d[0];
        ly = d[1];
        lz = d[2];
      }

      if (rotX) {
        const ny = ly * cx - lz * sx;
        const nz = ly * sx + lz * cx;
        ly = ny;
        lz = nz;
      }
      if (rotZ) {
        const nx = lx * cz - ly * sz;
        const ny = lx * sz + ly * cz;
        lx = nx;
        ly = ny;
      }

      positions.push(ring.pos[0] + lx, ring.pos[1] + ly, ring.pos[2] + lz);
      uvs.push(u, v);
      skinIndices.push(wArr.idx[0], wArr.idx[1], wArr.idx[2], wArr.idx[3]);
      skinWeights.push(wArr.w[0], wArr.w[1], wArr.w[2], wArr.w[3]);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  if (capBottom) {
    const first = rings[0];
    const centerIdx = positions.length / 3;
    const wArr = normalizeWeights(first.weights);
    positions.push(first.pos[0], first.pos[1], first.pos[2]);
    uvs.push(0.5, 0);
    skinIndices.push(wArr.idx[0], wArr.idx[1], wArr.idx[2], wArr.idx[3]);
    skinWeights.push(wArr.w[0], wArr.w[1], wArr.w[2], wArr.w[3]);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(centerIdx, s, s + 1);
    }
  }

  if (capTop) {
    const last = rings[rings.length - 1];
    const base = (rings.length - 1) * stride;
    const centerIdx = positions.length / 3;
    const wArr = normalizeWeights(last.weights);
    positions.push(last.pos[0], last.pos[1], last.pos[2]);
    uvs.push(0.5, 1);
    skinIndices.push(wArr.idx[0], wArr.idx[1], wArr.idx[2], wArr.idx[3]);
    skinWeights.push(wArr.w[0], wArr.w[1], wArr.w[2], wArr.w[3]);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(centerIdx, base + s + 1, base + s);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Weld seam normals across s = 0 and s = radialSegs so cylinder/torso never has a dark lighting seam
  const norm = geo.attributes.normal;
  for (let r = 0; r < rings.length; r++) {
    const i0 = r * stride;
    const iEnd = i0 + radialSegs;
    const nx = norm.getX(i0) + norm.getX(iEnd);
    const ny = norm.getY(i0) + norm.getY(iEnd);
    const nz = norm.getZ(i0) + norm.getZ(iEnd);
    const len = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(i0, nx / len, ny / len, nz / len);
    norm.setXYZ(iEnd, nx / len, ny / len, nz / len);
  }
  norm.needsUpdate = true;
  return geo;
}

function addRigidPart(geo, boneIdx, transformMatrix = null) {
  const g = geo.clone();
  if (transformMatrix) g.applyMatrix4(transformMatrix);
  g.computeVertexNormals();
  const count = g.attributes.position.count;
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    si[i * 4] = boneIdx;
    sw[i * 4] = 1;
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  }
  return g;
}

function mergeIndexedSkinned(geos) {
  let totalVerts = 0;
  let totalIdx = 0;
  const normalized = geos.map((g) => {
    if (g.index) return g;
    const count = g.attributes.position.count;
    const clone = g.clone();
    const arr = new Uint32Array(count);
    for (let i = 0; i < count; i++) arr[i] = i;
    clone.setIndex(new THREE.BufferAttribute(arr, 1));
    return clone;
  });

  for (const g of normalized) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const si = new Uint16Array(totalVerts * 4);
  const sw = new Float32Array(totalVerts * 4);
  const idx = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;
  for (const g of normalized) {
    const vc = g.attributes.position.count;
    pos.set(g.attributes.position.array, vOffset * 3);
    norm.set(g.attributes.normal.array, vOffset * 3);
    uv.set(g.attributes.uv.array, vOffset * 2);
    si.set(g.attributes.skinIndex.array, vOffset * 4);
    sw.set(g.attributes.skinWeight.array, vOffset * 4);

    const gIdx = g.index.array;
    for (let k = 0; k < gIdx.length; k++) {
      idx[iOffset + k] = gIdx[k] + vOffset;
    }
    vOffset += vc;
    iOffset += gIdx.length;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  merged.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return merged;
}

function buildHumanoidBodyGeometry(isFemale, isLod) {
  const segs = isLod ? 12 : 24;
  const parts = [];

  // 1. Sculpted Torso (Pelvis -> Waist -> Ribcage -> Chest/Pectorals -> Shoulders -> Visible Neck)
  const hipRx = isFemale ? 0.162 : 0.150;
  const waistRx = isFemale ? 0.114 : 0.132;
  const chestRx = isFemale ? 0.150 : 0.178;
  const chestRz = isFemale ? 0.114 : 0.120;

  // Front anatomical chest shaping + subtle back spine groove
  const chestShape = isFemale
    ? (t, lx, lz) => [lx, 0, lz > 0 ? lz * (1 + 0.16 * Math.sin(t)) : lz * 0.96]
    : (t, lx, lz) => [lx, 0, lz > 0 ? lz * (1 + 0.08 * Math.pow(Math.sin(t), 1.5)) : lz * 0.96];

  parts.push(
    buildLoftedPart(
      [
        { pos: [0, 0.84, 0], rx: 0.048, rz: 0.048, weights: [[B.Hips, 1]] },
        { pos: [0, 0.90, 0], rx: hipRx, rz: 0.106, weights: [[B.Hips, 1]] },
        { pos: [0, 0.99, 0.002], rx: hipRx * 0.94, rz: 0.102, weights: [[B.Hips, 0.7], [B.Spine, 0.3]] },
        { pos: [0, 1.10, 0.004], rx: waistRx, rz: 0.092, weights: [[B.Spine, 0.8], [B.Hips, 0.2]] },
        { pos: [0, 1.23, 0.008], rx: chestRx * 0.92, rz: chestRz * 0.95, deform: chestShape, weights: [[B.Chest, 0.75], [B.Spine, 0.25]] },
        { pos: [0, 1.34, 0.008], rx: chestRx, rz: chestRz, deform: chestShape, weights: [[B.Chest, 1]] },
        { pos: [0, 1.40, 0.004], rx: isFemale ? 0.162 : 0.188, rz: 0.098, weights: [[B.Chest, 0.88], [B.Neck, 0.12]] },
        { pos: [0, 1.435, 0], rx: 0.075, rz: 0.068, weights: [[B.Chest, 0.45], [B.Neck, 0.55]] },
        { pos: [0, 1.475, 0], rx: 0.052, rz: 0.053, weights: [[B.Neck, 1]] },
        { pos: [0, 1.530, 0.004], rx: 0.050, rz: 0.051, weights: [[B.Neck, 0.65], [B.Head, 0.35]] },
        { pos: [0, 1.575, 0.006], rx: 0.048, rz: 0.050, weights: [[B.Neck, 0.3], [B.Head, 0.7]] }
      ],
      segs,
      { capBottom: true }
    )
  );

  // 2. Seamless Shoulder Deltoid Blend + Forearm Twist + 5-Finger Hands
  const shHalf = isFemale ? 0.164 : 0.190;
  const armS = isFemale ? 0.85 : 1.0;

  [
    { sign: 1, shB: B.LeftShoulder, armB: B.LeftArm, foreB: B.LeftForeArm, twistB: B.LeftForeArmTwist, handB: B.LeftHand },
    { sign: -1, shB: B.RightShoulder, armB: B.RightArm, foreB: B.RightForeArm, twistB: B.RightForeArmTwist, handB: B.RightHand }
  ].forEach(({ sign, shB, armB, foreB, twistB, handB }) => {
    const sx = sign * shHalf;
    const armPt = (distAlong, dz = 0) => [
      sx + sign * distAlong * SIN_A,
      1.42 - distAlong * COS_A,
      dz
    ];

    // Note: on +X (sign=+1), downward arm rotated outward is -ARM_A_ANGLE!
    const rotZ = -sign * ARM_A_ANGLE;
    parts.push(
      buildLoftedPart(
        [
          // Deep clavicle/chest anchor ring so shoulder NEVER separates from chest
          { pos: [sx - sign * 0.060, 1.395, 0], rx: 0.060 * armS, rz: 0.064 * armS, rotZ, weights: [[B.Chest, 0.65], [shB, 0.35]] },
          // Axilla / deltoid transition ring blended across Chest + Shoulder + Arm
          { pos: [sx - sign * 0.025, 1.408, 0], rx: 0.060 * armS, rz: 0.064 * armS, rotZ, weights: [[B.Chest, 0.25], [shB, 0.45], [armB, 0.30]] },
          // Rounded deltoid shoulder ball centered on Arm joint
          { pos: armPt(0.005, 0), rx: 0.058 * armS, rz: 0.060 * armS, rotZ, weights: [[shB, 0.30], [armB, 0.70]] },
          // Upper deltoid insertion
          { pos: armPt(0.065, 0), rx: 0.052 * armS, rz: 0.052 * armS, rotZ, weights: [[armB, 0.90], [shB, 0.10]] },
          // Mid bicep
          { pos: armPt(0.155, 0), rx: 0.045 * armS, rz: 0.046 * armS, rotZ, weights: [[armB, 1]] },
          // Elbow joint
          { pos: armPt(0.270, -0.01), rx: 0.038 * armS, rz: 0.038 * armS, rotZ, weights: [[armB, 0.50], [foreB, 0.50]] },
          // Upper forearm (ForeArm + ForeArmTwist)
          { pos: armPt(0.350, 0.002), rx: 0.036 * armS, rz: 0.036 * armS, rotZ, weights: [[foreB, 0.80], [twistB, 0.20]] },
          // Mid forearm
          { pos: armPt(0.425, 0.008), rx: 0.032 * armS, rz: 0.031 * armS, rotZ, weights: [[foreB, 0.45], [twistB, 0.55]] },
          // Wrist
          { pos: armPt(0.510, 0.015), rx: 0.025 * armS, rz: 0.022 * armS, rotZ, weights: [[twistB, 0.70], [handB, 0.30]] }
        ],
        isLod ? 8 : 14,
        { capBottom: false, capTop: true }
      )
    );

    // Rounded Palm + Knuckles
    const wrist = armPt(0.510, 0.015);
    const palmDir = (d) => [
      wrist[0] + sign * d * SIN_A,
      wrist[1] - d * COS_A,
      wrist[2] + d * 0.08
    ];
    parts.push(
      buildLoftedPart(
        [
          { pos: palmDir(0.0), rx: 0.022 * armS, rz: 0.020 * armS, rotZ, weights: [[handB, 1]] },
          { pos: palmDir(0.032), rx: 0.018 * armS, rz: 0.034 * armS, rotZ, weights: [[handB, 1]] },
          { pos: palmDir(0.072), rx: 0.014 * armS, rz: 0.033 * armS, rotZ, weights: [[handB, 1]] },
          { pos: palmDir(0.088), rx: 0.008 * armS, rz: 0.022 * armS, rotZ, weights: [[handB, 1]] }
        ],
        isLod ? 8 : 12,
        { capBottom: true, capTop: true }
      )
    );

    // 5 Sculpted Tapered Fingers on full detail model
    if (!isLod) {
      const knuckle = palmDir(0.078);
      const handRot = new THREE.Matrix4().makeRotationZ(-sign * ARM_A_ANGLE);
      const handTrans = new THREE.Matrix4().makeTranslation(knuckle[0], knuckle[1], knuckle[2]);
      const handBaseM = handTrans.multiply(handRot);

      const fingerDefs = [
        { zOff: 0.022, len: 0.052, r: 0.0068 },
        { zOff: 0.007, len: 0.058, r: 0.0072 },
        { zOff: -0.008, len: 0.053, r: 0.0068 },
        { zOff: -0.022, len: 0.043, r: 0.0058 }
      ];
      fingerDefs.forEach((f) => {
        const fGeo = new THREE.CylinderGeometry(f.r * 0.72, f.r, f.len, 7);
        const fM = new THREE.Matrix4()
          .copy(handBaseM)
          .multiply(new THREE.Matrix4().makeTranslation(0, -f.len * 0.5, f.zOff))
          .multiply(new THREE.Matrix4().makeRotationZ(sign * 0.08));
        parts.push(addRigidPart(fGeo, handB, fM));

        const tipGeo = new THREE.SphereGeometry(f.r * 0.72, 6, 6);
        const tipM = new THREE.Matrix4()
          .copy(handBaseM)
          .multiply(new THREE.Matrix4().makeTranslation(sign * 0.004, -f.len, f.zOff));
        parts.push(addRigidPart(tipGeo, handB, tipM));
      });

      const thumbGeo = new THREE.CylinderGeometry(0.0065, 0.0082, 0.044, 7);
      const thM = new THREE.Matrix4()
        .copy(handBaseM)
        .multiply(new THREE.Matrix4().makeTranslation(-sign * 0.006, 0.036, 0.038))
        .multiply(new THREE.Matrix4().makeRotationX(0.55));
      parts.push(addRigidPart(thumbGeo, handB, thM));
    }
  });

  // 3. Legs + Ankles + Shaped Human Feet (Left = +X, Right = -X)
  const hipX = isFemale ? 0.098 : 0.090;
  const legS = isFemale ? 0.93 : 1.0;

  [
    { sign: 1, upB: B.LeftUpLeg, lowB: B.LeftLeg, footB: B.LeftFoot },
    { sign: -1, upB: B.RightUpLeg, lowB: B.RightLeg, footB: B.RightFoot }
  ].forEach(({ sign, upB, lowB, footB }) => {
    const lx = sign * hipX;

    parts.push(
      buildLoftedPart(
        [
          { pos: [lx, 0.90, 0], rx: 0.082 * legS, rz: 0.084 * legS, weights: [[B.Hips, 0.25], [upB, 0.75]] },
          { pos: [lx, 0.72, 0.006], rx: 0.072 * legS, rz: 0.074 * legS, weights: [[upB, 1]] },
          { pos: [lx, 0.52, 0.004], rx: 0.055 * legS, rz: 0.056 * legS, weights: [[upB, 0.5], [lowB, 0.5]] },
          { pos: [lx, 0.36, -0.008], rx: 0.054 * legS, rz: 0.060 * legS, weights: [[lowB, 1]] },
          { pos: [lx, 0.20, -0.004], rx: 0.042 * legS, rz: 0.044 * legS, weights: [[lowB, 0.85], [footB, 0.15]] },
          { pos: [lx, 0.085, 0], rx: 0.034 * legS, rz: 0.036 * legS, weights: [[lowB, 0.40], [footB, 0.60]] }
        ],
        isLod ? 10 : 16,
        { capTop: true }
      )
    );

    const footDeform = (t, fx, fz) => {
      const flatY = Math.sin(t) < -0.15 ? -0.016 : fz * 0.55;
      const toeBias = -sign * 0.004;
      return [fx + toeBias, flatY, 0];
    };
    parts.push(
      buildLoftedPart(
        [
          { pos: [lx, 0.032, -0.042], rx: 0.031, rz: 0.014, deform: footDeform, weights: [[footB, 1]] },
          { pos: [lx, 0.040, -0.005], rx: 0.034, rz: 0.024, deform: footDeform, weights: [[footB, 1]] },
          { pos: [lx, 0.034, 0.045], rx: 0.033, rz: 0.022, deform: footDeform, weights: [[footB, 1]] },
          { pos: [lx, 0.026, 0.105], rx: 0.041, rz: 0.018, deform: footDeform, weights: [[footB, 1]] },
          { pos: [lx - sign * 0.003, 0.020, 0.148], rx: 0.036, rz: 0.014, deform: footDeform, weights: [[footB, 1]] },
          { pos: [lx - sign * 0.005, 0.016, 0.168], rx: 0.018, rz: 0.008, deform: footDeform, weights: [[footB, 1]] }
        ],
        isLod ? 8 : 14,
        { capBottom: true, capTop: true }
      )
    );
  });

  // 4. Sculpted Head (~1/7.5 of 1.77m = ~0.236m) + Distinct Jawline, Cheekbones, Nose & Ears
  const jawScale = isFemale ? 0.91 : 1.0;
  parts.push(
    buildLoftedPart(
      [
        { pos: [0, 1.534, 0.026], rx: 0.042 * jawScale, rz: 0.050, weights: [[B.Head, 1]] },
        { pos: [0, 1.566, 0.020], rx: 0.072 * jawScale, rz: 0.082, weights: [[B.Head, 1]] },
        { pos: [0, 1.610, 0.014], rx: 0.086 * jawScale, rz: 0.098, weights: [[B.Head, 1]] },
        { pos: [0, 1.658, 0.008], rx: 0.092, rz: 0.103, weights: [[B.Head, 1]] },
        { pos: [0, 1.714, 0.003], rx: 0.085, rz: 0.097, weights: [[B.Head, 1]] },
        { pos: [0, 1.755, -0.002], rx: 0.058, rz: 0.068, weights: [[B.Head, 1]] },
        { pos: [0, 1.770, -0.004], rx: 0.015, rz: 0.018, weights: [[B.Head, 1]] }
      ],
      segs,
      { capBottom: true, capTop: true }
    )
  );

  // Nose bridge + tip
  parts.push(
    buildLoftedPart(
      [
        { pos: [0, 1.658, 0.102], rx: 0.009, rz: 0.008, weights: [[B.Head, 1]] },
        { pos: [0, 1.632, 0.114], rx: 0.011, rz: 0.013, weights: [[B.Head, 1]] },
        { pos: [0, 1.614, 0.120], rx: 0.014, rz: 0.014, weights: [[B.Head, 1]] },
        { pos: [0, 1.606, 0.106], rx: 0.010, rz: 0.008, weights: [[B.Head, 1]] }
      ],
      10,
      { capBottom: true, capTop: true }
    )
  );

  // Outer Ears (Left = +0.091, Right = -0.091)
  [-0.091, 0.091].forEach((ex) => {
    const earGeo = new THREE.SphereGeometry(0.023, 8, 8);
    earGeo.scale(0.38, 1.25, 0.72);
    parts.push(addRigidPart(earGeo, B.Head, new THREE.Matrix4().makeTranslation(ex, 1.640, -0.004)));
  });

  return mergeIndexedSkinned(parts);
}

function buildFaceFeatureGeometry() {
  const scleraParts = [];
  const pupilParts = [];
  const browParts = [];
  const lipParts = [];
  const eyelidParts = [];

  [-0.033, 0.033].forEach((ex, idx) => {
    const sGeo = new THREE.SphereGeometry(0.0145, 12, 10);
    sGeo.scale(1.15, 0.78, 0.55);
    scleraParts.push(addRigidPart(sGeo, B.Head, new THREE.Matrix4().makeTranslation(ex, 1.652, 0.102)));

    const pGeo = new THREE.SphereGeometry(0.0084, 10, 8);
    pGeo.scale(1.0, 1.0, 0.6);
    pupilParts.push(addRigidPart(pGeo, B.Head, new THREE.Matrix4().makeTranslation(ex, 1.652, 0.1085)));

    const sign = idx === 0 ? -1 : 1;
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ex - sign * 0.015, 1.672, 0.106),
      new THREE.Vector3(ex, 1.678, 0.110),
      new THREE.Vector3(ex + sign * 0.016, 1.674, 0.104)
    ]);
    browParts.push(addRigidPart(new THREE.TubeGeometry(browCurve, 8, 0.0029, 6, false), B.Head));

    const lidGeo = new THREE.SphereGeometry(0.016, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
    lidGeo.scale(1.18, 0.85, 0.65);
    eyelidParts.push(addRigidPart(lidGeo, B.Head, new THREE.Matrix4().makeTranslation(ex, 1.655, 0.103)));
  });

  const upperLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.022, 1.588, 0.102),
    new THREE.Vector3(-0.007, 1.593, 0.109),
    new THREE.Vector3(0, 1.591, 0.110),
    new THREE.Vector3(0.007, 1.593, 0.109),
    new THREE.Vector3(0.022, 1.588, 0.102)
  ]);
  const lowerLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.020, 1.587, 0.102),
    new THREE.Vector3(0, 1.581, 0.109),
    new THREE.Vector3(0.020, 1.587, 0.102)
  ]);
  lipParts.push(addRigidPart(new THREE.TubeGeometry(upperLipCurve, 10, 0.0035, 6, false), B.Head));
  lipParts.push(addRigidPart(new THREE.TubeGeometry(lowerLipCurve, 10, 0.0043, 6, false), B.Head));

  const eyelids = mergeIndexedSkinned(eyelidParts);
  const basePos = eyelids.attributes.position.array;
  const closedPos = new Float32Array(basePos.length);
  for (let i = 0; i < basePos.length; i += 3) {
    closedPos[i] = basePos[i];
    closedPos[i + 1] = basePos[i + 1] - 0.013;
    closedPos[i + 2] = basePos[i + 2] + 0.002;
  }
  eyelids.morphAttributes.position = [new THREE.BufferAttribute(closedPos, 3)];

  return {
    sclera: mergeIndexedSkinned(scleraParts),
    pupil: mergeIndexedSkinned(pupilParts),
    brows: mergeIndexedSkinned(browParts),
    lips: mergeIndexedSkinned(lipParts),
    eyelids
  };
}

// ------------------------------------------------------------
// Retargeted Mixamo-Style Animation Clips (+X = Left, -X = Right)
// Rules verified by right-hand rule around +X/+Y/+Z:
// - ForeArm rx < 0 bends elbow FORWARD (+Z). NEVER rx > 0!
// - Leg rx > 0 bends knee BACKWARD (-Z). NEVER rx < 0!
// - LeftArm (+X) outward raise = rz > 0; RightArm (-X) outward raise = rz < 0!
// ------------------------------------------------------------
function quatTrack(boneName, times, eulerFrames) {
  const values = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [rx, ry, rz] of eulerFrames) {
    e.set(rx, ry, rz, 'YXZ');
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

function buildAnimationClips() {
  const clips = [];

  // 1. idle (gentle chest breathing + natural A-pose arms, forearms slightly relaxed forward)
  clips.push(new THREE.AnimationClip('idle', 2.6, [
    quatTrack('Spine', [0, 1.3, 2.6], [[0.01, 0, 0], [0.025, 0, 0], [0.01, 0, 0]]),
    quatTrack('Chest', [0, 1.3, 2.6], [[0, 0, 0], [0.03, 0, 0], [0, 0, 0]]),
    quatTrack('LeftArm', [0, 1.3, 2.6], [[0.02, 0, 0.02], [-0.01, 0, 0.04], [0.02, 0, 0.02]]),
    quatTrack('RightArm', [0, 1.3, 2.6], [[0.02, 0, -0.02], [-0.01, 0, -0.04], [0.02, 0, -0.02]]),
    quatTrack('LeftForeArm', [0, 2.6], [[-0.12, 0, 0], [-0.12, 0, 0]]),
    quatTrack('RightForeArm', [0, 2.6], [[-0.12, 0, 0], [-0.12, 0, 0]]),
    quatTrack('Head', [0, 2.6], [[0, 0, 0], [0, 0, 0]])
  ]));

  // 2. walk (opposite arm/leg swing, knee backward bend rx >= 0, elbow forward bend rx <= 0)
  clips.push(new THREE.AnimationClip('walk', 1.0, [
    quatTrack('LeftUpLeg', [0, 0.25, 0.5, 0.75, 1.0], [[-0.42, 0, 0], [-0.02, 0, 0], [0.38, 0, 0], [-0.04, 0, 0], [-0.42, 0, 0]]),
    quatTrack('RightUpLeg', [0, 0.25, 0.5, 0.75, 1.0], [[0.38, 0, 0], [-0.04, 0, 0], [-0.42, 0, 0], [-0.02, 0, 0], [0.38, 0, 0]]),
    quatTrack('LeftLeg', [0, 0.25, 0.5, 0.75, 1.0], [[0.14, 0, 0], [0.08, 0, 0], [0.42, 0, 0], [0.56, 0, 0], [0.14, 0, 0]]),
    quatTrack('RightLeg', [0, 0.25, 0.5, 0.75, 1.0], [[0.42, 0, 0], [0.56, 0, 0], [0.14, 0, 0], [0.08, 0, 0], [0.42, 0, 0]]),
    quatTrack('LeftFoot', [0, 0.25, 0.5, 0.75, 1.0], [[0.10, 0, 0], [-0.04, 0, 0], [-0.16, 0, 0], [0.04, 0, 0], [0.10, 0, 0]]),
    quatTrack('RightFoot', [0, 0.25, 0.5, 0.75, 1.0], [[-0.16, 0, 0], [0.04, 0, 0], [0.10, 0, 0], [-0.04, 0, 0], [-0.16, 0, 0]]),
    // Opposite arm swing: when LeftUpLeg kicks forward (-0.42), LeftArm swings back (+0.32) & RightArm swings forward (-0.34)
    quatTrack('LeftArm', [0, 0.5, 1.0], [[0.32, 0, 0.04], [-0.34, 0, 0.04], [0.32, 0, 0.04]]),
    quatTrack('RightArm', [0, 0.5, 1.0], [[-0.34, 0, -0.04], [0.32, 0, -0.04], [-0.34, 0, -0.04]]),
    quatTrack('LeftForeArm', [0, 0.5, 1.0], [[-0.18, 0, 0], [-0.38, 0, 0], [-0.18, 0, 0]]),
    quatTrack('RightForeArm', [0, 0.5, 1.0], [[-0.38, 0, 0], [-0.18, 0, 0], [-0.38, 0, 0]]),
    quatTrack('Spine', [0, 0.5, 1.0], [[0.03, 0.06, 0], [0.03, -0.06, 0], [0.03, 0.06, 0]]),
    quatTrack('Chest', [0, 0.5, 1.0], [[0.02, 0.05, 0], [0.02, -0.05, 0], [0.02, 0.05, 0]]),
    quatTrack('Head', [0, 1.0], [[0, 0, 0], [0, 0, 0]])
  ]));

  // 3. run
  clips.push(new THREE.AnimationClip('run', 0.64, [
    quatTrack('Spine', [0, 0.32, 0.64], [[0.10, 0.09, 0], [0.10, -0.09, 0], [0.10, 0.09, 0]]),
    quatTrack('Chest', [0, 0.32, 0.64], [[0.05, 0.07, 0], [0.05, -0.07, 0], [0.05, 0.07, 0]]),
    quatTrack('LeftUpLeg', [0, 0.16, 0.32, 0.48, 0.64], [[-0.75, 0, 0], [-0.08, 0, 0], [0.64, 0, 0], [-0.12, 0, 0], [-0.75, 0, 0]]),
    quatTrack('RightUpLeg', [0, 0.16, 0.32, 0.48, 0.64], [[0.64, 0, 0], [-0.12, 0, 0], [-0.75, 0, 0], [-0.08, 0, 0], [0.64, 0, 0]]),
    quatTrack('LeftLeg', [0, 0.16, 0.32, 0.48, 0.64], [[0.24, 0, 0], [0.18, 0, 0], [0.95, 0, 0], [1.05, 0, 0], [0.24, 0, 0]]),
    quatTrack('RightLeg', [0, 0.16, 0.32, 0.48, 0.64], [[0.95, 0, 0], [1.05, 0, 0], [0.24, 0, 0], [0.18, 0, 0], [0.95, 0, 0]]),
    quatTrack('LeftArm', [0, 0.32, 0.64], [[0.60, 0, 0.08], [-0.68, 0, 0.08], [0.60, 0, 0.08]]),
    quatTrack('RightArm', [0, 0.32, 0.64], [[-0.68, 0, -0.08], [0.60, 0, -0.08], [-0.68, 0, -0.08]]),
    quatTrack('LeftForeArm', [0, 0.64], [[-1.18, 0, 0], [-1.18, 0, 0]]),
    quatTrack('RightForeArm', [0, 0.64], [[-1.18, 0, 0], [-1.18, 0, 0]]),
    quatTrack('Head', [0, 0.64], [[0, 0, 0], [0, 0, 0]])
  ]));

  // 4. jump (arms raised outward-upward: LeftArm rz > 0, RightArm rz < 0)
  clips.push(new THREE.AnimationClip('jump', 0.8, [
    quatTrack('LeftArm', [0, 0.4, 0.8], [[-0.25, 0, 0.72], [-0.30, 0, 0.92], [-0.25, 0, 0.72]]),
    quatTrack('RightArm', [0, 0.4, 0.8], [[-0.25, 0, -0.72], [-0.30, 0, -0.92], [-0.25, 0, -0.72]]),
    quatTrack('LeftForeArm', [0, 0.8], [[-0.45, 0, 0], [-0.45, 0, 0]]),
    quatTrack('RightForeArm', [0, 0.8], [[-0.45, 0, 0], [-0.45, 0, 0]]),
    quatTrack('LeftUpLeg', [0, 0.4, 0.8], [[-0.35, 0, 0], [-0.55, 0, 0], [-0.35, 0, 0]]),
    quatTrack('RightUpLeg', [0, 0.4, 0.8], [[-0.20, 0, 0], [-0.40, 0, 0], [-0.20, 0, 0]]),
    quatTrack('LeftLeg', [0, 0.4, 0.8], [[0.65, 0, 0], [0.95, 0, 0], [0.65, 0, 0]]),
    quatTrack('RightLeg', [0, 0.4, 0.8], [[0.45, 0, 0], [0.75, 0, 0], [0.45, 0, 0]]),
    quatTrack('Head', [0, 0.8], [[0, 0, 0], [0, 0, 0]])
  ]));

  // 5. namaste (elbows clear of chest/uthariyam, forearms bent forward, palms meet at chest center)
  clips.push(new THREE.AnimationClip('namaste', 1.8, [
    quatTrack('LeftShoulder', [0, 1.8], [[0, 0.26, 0], [0, 0.26, 0]]),
    quatTrack('RightShoulder', [0, 1.8], [[0, -0.26, 0], [0, -0.26, 0]]),
    quatTrack('LeftArm', [0, 0.9, 1.8], [[-0.58, -0.62, -0.22], [-0.64, -0.64, -0.22], [-0.58, -0.62, -0.22]]),
    quatTrack('RightArm', [0, 0.9, 1.8], [[-0.58, 0.62, 0.22], [-0.64, 0.64, 0.22], [-0.58, 0.62, 0.22]]),
    quatTrack('LeftForeArm', [0, 1.8], [[-1.62, -0.46, 0], [-1.62, -0.46, 0]]),
    quatTrack('RightForeArm', [0, 1.8], [[-1.62, 0.46, 0], [-1.62, 0.46, 0]]),
    quatTrack('LeftForeArmTwist', [0, 1.8], [[0, -0.5, 0], [0, -0.5, 0]]),
    quatTrack('RightForeArmTwist', [0, 1.8], [[0, 0.5, 0], [0, 0.5, 0]]),
    quatTrack('Head', [0, 0.9, 1.8], [[0.14, 0, 0], [0.22, 0, 0], [0.14, 0, 0]])
  ]));

  // 6. wave (RightArm raised OUTWARD & FORWARD beside head, forearm waves forward, NEVER behind head)
  clips.push(new THREE.AnimationClip('wave', 1.2, [
    quatTrack('RightShoulder', [0, 1.2], [[0, -0.1, -0.10], [0, -0.1, -0.10]]),
    quatTrack('RightArm', [0, 0.6, 1.2], [[-0.58, 0.14, -1.72], [-0.58, 0.14, -1.82], [-0.58, 0.14, -1.72]]),
    quatTrack('RightForeArm', [0, 0.3, 0.6, 0.9, 1.2], [[-0.65, 0, 0], [-1.20, 0, 0], [-0.65, 0, 0], [-1.20, 0, 0], [-0.65, 0, 0]]),
    quatTrack('RightForeArmTwist', [0, 1.2], [[0, -0.35, 0], [0, -0.35, 0]]),
    quatTrack('LeftArm', [0, 1.2], [[0.02, 0, 0.04], [0.02, 0, 0.04]]),
    quatTrack('Head', [0, 0.6, 1.2], [[0, -0.05, 0], [0, 0.04, 0], [0, -0.05, 0]])
  ]));

  // 7. chenda (alternating drum strikes forward in front of torso, zero clipping)
  clips.push(new THREE.AnimationClip('chenda', 0.8, [
    quatTrack('LeftArm', [0, 0.2, 0.4, 0.6, 0.8], [[-0.60, -0.25, -0.06], [-0.88, -0.25, -0.04], [-0.50, -0.25, -0.06], [-0.82, -0.25, -0.04], [-0.60, -0.25, -0.06]]),
    quatTrack('RightArm', [0, 0.2, 0.4, 0.6, 0.8], [[-0.82, 0.25, 0.04], [-0.50, 0.25, 0.06], [-0.88, 0.25, 0.04], [-0.60, 0.25, 0.06], [-0.82, 0.25, 0.04]]),
    quatTrack('LeftForeArm', [0, 0.2, 0.4, 0.8], [[-0.95, 0, 0], [-0.55, 0, 0], [-1.05, 0, 0], [-0.95, 0, 0]]),
    quatTrack('RightForeArm', [0, 0.2, 0.4, 0.8], [[-0.55, 0, 0], [-1.05, 0, 0], [-0.65, 0, 0], [-0.55, 0, 0]]),
    quatTrack('Chest', [0, 0.4, 0.8], [[0.06, -0.08, 0], [0.10, 0.08, 0], [0.06, -0.08, 0]]),
    quatTrack('Head', [0, 0.8], [[0, 0, 0], [0, 0, 0]])
  ]));

  // 8. thiruvathira (graceful Kerala circular dance: outward curved arms, clear of body)
  clips.push(new THREE.AnimationClip('thiruvathira', 2.0, [
    quatTrack('LeftArm', [0, 0.5, 1.0, 1.5, 2.0], [[-0.45, 0, 0.65], [-0.55, 0, 1.15], [-0.45, 0, 0.65], [-0.35, 0, 0.38], [-0.45, 0, 0.65]]),
    quatTrack('RightArm', [0, 0.5, 1.0, 1.5, 2.0], [[-0.45, 0, -0.65], [-0.35, 0, -0.38], [-0.45, 0, -0.65], [-0.55, 0, -1.15], [-0.45, 0, -0.65]]),
    quatTrack('LeftForeArm', [0, 1.0, 2.0], [[-0.65, 0, 0], [-1.05, 0, 0], [-0.65, 0, 0]]),
    quatTrack('RightForeArm', [0, 1.0, 2.0], [[-1.05, 0, 0], [-0.65, 0, 0], [-1.05, 0, 0]]),
    quatTrack('Spine', [0, 0.5, 1.0, 1.5, 2.0], [[0, 0, 0], [0.05, 0.24, 0], [0, 0, 0], [0.05, -0.24, 0], [0, 0, 0]]),
    quatTrack('Head', [0, 2.0], [[0, 0, 0], [0, 0, 0]])
  ]));

  // 9. kathakali (wide knee plie + arched outward mudra arms)
  clips.push(new THREE.AnimationClip('kathakali', 2.0, [
    quatTrack('LeftUpLeg', [0, 1.0, 2.0], [[-0.38, 0, 0.34], [-0.46, 0, 0.38], [-0.38, 0, 0.34]]),
    quatTrack('RightUpLeg', [0, 1.0, 2.0], [[-0.38, 0, -0.34], [-0.46, 0, -0.38], [-0.38, 0, -0.34]]),
    quatTrack('LeftLeg', [0, 1.0, 2.0], [[0.76, 0, 0], [0.88, 0, 0], [0.76, 0, 0]]),
    quatTrack('RightLeg', [0, 1.0, 2.0], [[0.76, 0, 0], [0.88, 0, 0], [0.76, 0, 0]]),
    quatTrack('LeftArm', [0, 1.0, 2.0], [[-0.42, 0, 1.15], [-0.50, 0, 1.28], [-0.42, 0, 1.15]]),
    quatTrack('RightArm', [0, 1.0, 2.0], [[-0.42, 0, -1.15], [-0.50, 0, -1.28], [-0.42, 0, -1.15]]),
    quatTrack('LeftForeArm', [0, 1.0, 2.0], [[-0.88, 0, 0], [-1.08, 0, 0], [-0.88, 0, 0]]),
    quatTrack('RightForeArm', [0, 1.0, 2.0], [[-0.88, 0, 0], [-1.08, 0, 0], [-0.88, 0, 0]]),
    quatTrack('Head', [0, 0.66, 1.33, 2.0], [[0, -0.15, 0], [0, 0.15, 0], [0, -0.15, 0], [0, -0.15, 0]])
  ]));

  // 10. thumbsup (Right arm forward + slightly outward, forearm cleanly bent forward)
  clips.push(new THREE.AnimationClip('thumbsup', 1.6, [
    quatTrack('RightArm', [0, 0.8, 1.6], [[-1.08, 0, -0.16], [-1.15, 0, -0.18], [-1.08, 0, -0.16]]),
    quatTrack('RightForeArm', [0, 1.6], [[-0.52, 0, 0], [-0.52, 0, 0]]),
    quatTrack('RightForeArmTwist', [0, 1.6], [[0, -0.45, 0], [0, -0.45, 0]]),
    quatTrack('Head', [0, 0.8, 1.6], [[0.04, 0, 0], [0.09, 0, 0], [0.04, 0, 0]])
  ]));

  return clips;
}

async function exportHumanoidGLB(fileName, { isFemale = false, isLod = false } = {}) {
  const scene = new THREE.Scene();
  const { hips, skeleton } = createHumanoidSkeleton(isFemale);
  const rootGroup = new THREE.Group();
  rootGroup.name = 'AvatarRoot';
  rootGroup.add(hips);

  const skinMat = new THREE.MeshStandardMaterial({ name: 'SkinMat', color: '#c6865c', roughness: 0.55 });
  const bodyGeo = buildHumanoidBodyGeometry(isFemale, isLod);
  const bodyMesh = new THREE.SkinnedMesh(bodyGeo, skinMat);
  bodyMesh.name = 'BodyMesh';
  bodyMesh.bind(skeleton);
  rootGroup.add(bodyMesh);

  if (!isLod) {
    const face = buildFaceFeatureGeometry();
    const scleraMat = new THREE.MeshStandardMaterial({ name: 'ScleraMat', color: '#f8fafc', roughness: 0.2 });
    const pupilMat = new THREE.MeshStandardMaterial({ name: 'PupilMat', color: '#18100c', roughness: 0.15 });
    const browMat = new THREE.MeshStandardMaterial({ name: 'BrowMat', color: '#1a120e', roughness: 0.9 });
    const lipMat = new THREE.MeshStandardMaterial({ name: 'LipMat', color: '#8a3a32', roughness: 0.55 });

    const scleraMesh = new THREE.SkinnedMesh(face.sclera, scleraMat);
    scleraMesh.name = 'EyeSclera';
    scleraMesh.bind(skeleton);
    rootGroup.add(scleraMesh);

    const pupilMesh = new THREE.SkinnedMesh(face.pupil, pupilMat);
    pupilMesh.name = 'EyePupil';
    pupilMesh.bind(skeleton);
    rootGroup.add(pupilMesh);

    const browMesh = new THREE.SkinnedMesh(face.brows, browMat);
    browMesh.name = 'Eyebrows';
    browMesh.bind(skeleton);
    rootGroup.add(browMesh);

    const lipMesh = new THREE.SkinnedMesh(face.lips, lipMat);
    lipMesh.name = 'Lips';
    lipMesh.bind(skeleton);
    rootGroup.add(lipMesh);

    const lidMesh = new THREE.SkinnedMesh(face.eyelids, skinMat);
    lidMesh.name = 'Eyelids';
    lidMesh.bind(skeleton);
    lidMesh.updateMorphTargets();
    rootGroup.add(lidMesh);
  }

  scene.add(rootGroup);

  const animations = buildAnimationClips();
  const exporter = new GLTFExporter();
  const glbBuffer = await exporter.parseAsync(scene, {
    binary: true,
    animations
  });

  const outPath = path.join(OUT_DIR, fileName);
  fs.writeFileSync(outPath, Buffer.from(glbBuffer));
  const triCount = bodyGeo.index ? Math.round(bodyGeo.index.count / 3) : Math.round(bodyGeo.attributes.position.count / 3);
  console.log(`Exported ${fileName} (${Buffer.byteLength(glbBuffer)} bytes, ~${triCount} body tris, ${animations.length} anim clips)`);
}

await exportHumanoidGLB('avatar-male.glb', { isFemale: false, isLod: false });
await exportHumanoidGLB('avatar-female.glb', { isFemale: true, isLod: false });
await exportHumanoidGLB('avatar-lod.glb', { isFemale: false, isLod: true });
