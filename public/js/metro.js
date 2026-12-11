import * as THREE from 'three';
import { METRO_WAYPOINTS } from './kerala-map-data.js';

/**
 * Builds the Realistic Kochi Metro Elevated System:
 * - Instanced tapered concrete pillars + T-shaped pier caps (~every 26m)
 * - Rounded U-girder / box-girder viaduct with side parapets & PBR concrete
 * - Running rails, InstancedMesh concrete sleepers & side Third Rail
 * - 4 elevated stations with escalators/stairs, glass railings, ticket gates,
 *   platform LED strips & flush wall-mounted backlit "KOCHI METRO" signage
 * - 2 animated 3-coach aerodynamic rakes with station braking, door animations & audio events
 */
export function buildRealisticKochiMetro(scene, colliders, roadCurve, textures, { onTrainEvent } = {}) {
  const metroCurve = new THREE.CatmullRomCurve3(
    METRO_WAYPOINTS.map(([x, z]) => new THREE.Vector3(x, 5.85, z))
  );
  const metroLength = metroCurve.getLength();

  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#d4d8dd',
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.9,
    metalness: 0.05
  });

  const parapetMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    map: textures.concrete,
    roughness: 0.88
  });

  // 1. Build U-Girder / Box-Girder Viaduct Deck + Side Parapets + Rails + Third Rail
  buildViaductDeckAndRails(scene, metroCurve, metroLength, concreteMat, parapetMat);

  // 2. InstancedMesh Tapered Pillars + T-Shaped Pier Caps (~every 26m, skipping NH-66 crossings)
  buildInstancedPiers(scene, colliders, metroCurve, metroLength, roadCurve, concreteMat);

  // 3. InstancedMesh Concrete Sleepers along the entire Metro viaduct
  buildInstancedSleepers(scene, metroCurve, metroLength, concreteMat);

  // 4. 4 Realistic Elevated Metro Stations
  const stationDefs = [
    { u: 0.04, nameEn: 'ALUVA', nameMl: 'ആലുവ', sub: 'Terminal · Platform 1' },
    { u: 0.34, nameEn: 'EDAPPALLY', nameMl: 'ഇടപ്പള്ളി', sub: 'Lulu Junction' },
    { u: 0.55, nameEn: 'MG ROAD', nameMl: 'എം.ജി. റോഡ്', sub: 'Kochi City Center' },
    { u: 0.96, nameEn: 'TRIPUNITHURA', nameMl: 'തൃപ്പൂണിത്തുറ', sub: 'South Terminal' }
  ];

  const stationPoints = stationDefs.map((def) => {
    const pt = metroCurve.getPointAt(def.u);
    const tan = metroCurve.getTangentAt(def.u).normalize();
    const rotY = Math.atan2(tan.x, tan.z);
    buildElevatedMetroStation(scene, colliders, {
      ...def,
      x: pt.x,
      y: pt.y,
      z: pt.z,
      rotY,
      concreteMat,
      textures
    });
    return { ...def, pos: pt };
  });

  // 5. Two 3-Coach Aerodynamic Kochi Metro Rakes
  const rakes = [
    createMetroRakeState(scene, textures, { initialU: 0.12, dir: 1 }),
    createMetroRakeState(scene, textures, { initialU: 0.82, dir: -1 })
  ];

  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();

  function update(time, delta, nightFactor) {
    for (let r = 0; r < rakes.length; r++) {
      const rake = rakes[r];

      if (rake.state === 'dwell') {
        rake.dwellTimer -= delta;
        // Smooth door open/close during dwell (open first 3.2s, close last 0.8s)
        const doorTarget = rake.dwellTimer > 0.85 ? 1 : 0;
        rake.doorOpen += (doorTarget - rake.doorOpen) * Math.min(1, delta * 6);

        if (rake.dwellTimer <= 0) {
          rake.state = 'moving';
          rake.doorOpen = 0;
          // Reverse at terminals
          if (rake.u <= 0.05) rake.dir = 1;
          else if (rake.u >= 0.95) rake.dir = -1;

          const pNow = metroCurve.getPointAt(rake.u);
          if (onTrainEvent) onTrainEvent({ type: 'depart', x: pNow.x, z: pNow.z });
        }
      } else {
        // Determine distance to next station ahead in current travel direction
        let nextStation = null;
        let minU = Infinity;
        for (let s = 0; s < stationDefs.length; s++) {
          const st = stationDefs[s];
          const du = (st.u - rake.u) * rake.dir;
          if (du > 0.002 && du < minU) {
            minU = du;
            nextStation = st;
          }
        }

        const distMeters = minU * metroLength;
        const maxSpd = 12.5;
        let targetSpeed = maxSpd;

        if (nextStation && distMeters < 18) {
          // Smooth braking curve into station
          targetSpeed = Math.max(1.8, (distMeters / 18) * maxSpd);
          if (distMeters < 0.75) {
            rake.u = nextStation.u;
            rake.speed = 0;
            rake.state = 'dwell';
            rake.dwellTimer = 4.2;
            const stPos = metroCurve.getPointAt(rake.u);
            if (onTrainEvent) onTrainEvent({ type: 'arrive', x: stPos.x, z: stPos.z, station: nextStation.nameEn });
          }
        }

        if (rake.state === 'moving') {
          if (rake.speed < targetSpeed) {
            rake.speed = Math.min(targetSpeed, rake.speed + 5.2 * delta);
          } else {
            rake.speed = Math.max(targetSpeed, rake.speed - 7.5 * delta);
          }
          rake.u = THREE.MathUtils.clamp(rake.u + (rake.speed * rake.dir * delta) / metroLength, 0.03, 0.97);
        }
      }

      // Position all 3 coaches smoothly along curve
      const coachSpacingU = 7.4 / metroLength;
      for (let c = 0; c < rake.coaches.length; c++) {
        const coach = rake.coaches[c];
        const cu = THREE.MathUtils.clamp(rake.u + (1 - c) * coachSpacingU * rake.dir, 0.01, 0.99);
        metroCurve.getPointAt(cu, tmpPos);
        metroCurve.getTangentAt(cu, tmpTan);
        coach.group.position.copy(tmpPos);
        coach.group.lookAt(
          tmpPos.x + tmpTan.x * rake.dir,
          tmpPos.y,
          tmpPos.z + tmpTan.z * rake.dir
        );

        // Animate sliding doors
        for (let d = 0; d < coach.doors.length; d++) {
          const door = coach.doors[d];
          door.mesh.position.z = door.baseZ + door.slideSign * rake.doorOpen * 0.42;
        }

        // Nighttime cabin & headlight glow
        coach.cabinMat.emissiveIntensity = 0.25 + nightFactor * 1.1;
        if (coach.headLight) {
          coach.headLight.intensity = 0.8 + nightFactor * 2.8;
        }
      }
    }
  }

  function getNearestTrainInfo(px, pz) {
    let bestDist = Infinity;
    let bestSpeed = 0;
    let bestPos = null;
    for (let i = 0; i < rakes.length; i++) {
      const midCoach = rakes[i].coaches[1].group.position;
      const dist = Math.hypot(midCoach.x - px, midCoach.z - pz);
      if (dist < bestDist) {
        bestDist = dist;
        bestSpeed = rakes[i].speed;
        bestPos = midCoach;
      }
    }
    return { dist: bestDist, speed: bestSpeed, pos: bestPos };
  }

  return { update, getNearestTrainInfo, stationPoints };
}

function buildViaductDeckAndRails(scene, metroCurve, metroLength, concreteMat, parapetMat) {
  const segs = 120;
  const pts = metroCurve.getPoints(segs);
  const up = new THREE.Vector3(0, 1, 0);
  const tan = new THREE.Vector3();
  const side = new THREE.Vector3();

  // Extruded cross-section ribbon for U-girder deck (bottom slab + angled webs)
  const buildStrip = (halfW, yOff, mat, isBox = false) => {
    const pos = [];
    const uvs = [];
    const idx = [];
    for (let i = 0; i <= segs; i++) {
      const p = pts[i];
      if (i < segs) tan.subVectors(pts[i + 1], p).normalize();
      else tan.subVectors(p, pts[i - 1]).normalize();
      side.crossVectors(tan, up).normalize();
      pos.push(
        p.x - side.x * halfW, p.y + yOff, p.z - side.z * halfW,
        p.x + side.x * halfW, p.y + yOff, p.z + side.z * halfW
      );
      uvs.push(0, i / 4, 1, i / 4);
      if (i < segs) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = isBox;
    mesh.receiveShadow = true;
    scene.add(mesh);
  };

  // Top deck slab + lower tapered box girder belly
  buildStrip(1.95, -0.18, concreteMat, true);
  buildStrip(1.25, -0.82, concreteMat, false);

  // Side vertical parapets + third rail + running steel rails using TubeGeometry
  const steelRailMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.25 });
  const thirdRailMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.75, roughness: 0.35 });

  const makeOffsetCurve = (latOffset, yOff) => {
    const cPts = pts.map((p, i) => {
      if (i < segs) tan.subVectors(pts[i + 1], p).normalize();
      else tan.subVectors(p, pts[i - 1]).normalize();
      side.crossVectors(tan, up).normalize();
      return new THREE.Vector3(p.x + side.x * latOffset, p.y + yOff, p.z + side.z * latOffset);
    });
    return new THREE.CatmullRomCurve3(cPts);
  };

  // Left & Right concrete U-girder parapets
  [-1.88, 1.88].forEach((off) => {
    const curve = makeOffsetCurve(off, 0.2);
    const parapet = new THREE.Mesh(new THREE.TubeGeometry(curve, 100, 0.22, 6, false), parapetMat);
    parapet.scale.y = 1.6;
    scene.add(parapet);
  });

  // Twin steel running rails
  [-0.68, 0.68].forEach((off) => {
    const curve = makeOffsetCurve(off, 0.0);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 110, 0.055, 6, false), steelRailMat);
    scene.add(rail);
  });

  // Side Third-Rail Power Conductor (pantograph-free Kochi Metro detail)
  const thirdCurve = makeOffsetCurve(1.18, 0.08);
  const thirdRail = new THREE.Mesh(new THREE.TubeGeometry(thirdCurve, 100, 0.06, 6, false), thirdRailMat);
  scene.add(thirdRail);
}

function buildInstancedPiers(scene, colliders, metroCurve, metroLength, roadCurve, concreteMat) {
  const roadSamples = roadCurve.getPoints(120);
  const isNearHighway = (px, pz) => {
    for (let r = 0; r < roadSamples.length; r++) {
      const rp = roadSamples[r];
      if ((rp.x - px) * (rp.x - px) + (rp.z - pz) * (rp.z - pz) < 28) return true;
    }
    return false;
  };

  // Place piers ~every 26m along the viaduct
  const pierCount = Math.max(4, Math.floor(metroLength / 26));
  const validTransforms = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i <= pierCount; i++) {
    const u = i / pierCount;
    const pt = metroCurve.getPointAt(u);
    if (isNearHighway(pt.x, pt.z)) continue;
    const tan = metroCurve.getTangentAt(u).normalize();
    const rotY = Math.atan2(tan.x, tan.z);
    validTransforms.push({ x: pt.x, y: pt.y, z: pt.z, rotY });
    addCollider(colliders, pt.x, pt.z, 0.72, 0.72);
  }

  // Tapered Concrete Column InstancedMesh
  const colGeo = new THREE.CylinderGeometry(0.44, 0.62, 5.15, 12);
  const colInst = new THREE.InstancedMesh(colGeo, concreteMat, validTransforms.length);
  colInst.castShadow = true;
  colInst.receiveShadow = true;

  // T-Shaped Pier Cap InstancedMesh
  const capGeo = new THREE.BoxGeometry(3.6, 0.72, 1.25);
  const capInst = new THREE.InstancedMesh(capGeo, concreteMat, validTransforms.length);
  capInst.castShadow = true;

  validTransforms.forEach((tr, idx) => {
    dummy.position.set(tr.x, 2.58, tr.z);
    dummy.rotation.set(0, tr.rotY, 0);
    dummy.updateMatrix();
    colInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tr.x, tr.y - 0.62, tr.z);
    dummy.rotation.set(0, tr.rotY, 0);
    dummy.updateMatrix();
    capInst.setMatrixAt(idx, dummy.matrix);
  });

  colInst.instanceMatrix.needsUpdate = true;
  capInst.instanceMatrix.needsUpdate = true;
  scene.add(colInst);
  scene.add(capInst);
}

function buildInstancedSleepers(scene, metroCurve, metroLength, concreteMat) {
  const count = Math.floor(metroLength / 1.15);
  const sleeperGeo = new THREE.BoxGeometry(2.05, 0.1, 0.28);
  const inst = new THREE.InstancedMesh(sleeperGeo, concreteMat, count);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const u = i / count;
    const pt = metroCurve.getPointAt(u);
    const tan = metroCurve.getTangentAt(u).normalize();
    dummy.position.set(pt.x, pt.y - 0.08, pt.z);
    dummy.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  scene.add(inst);
}

function buildElevatedMetroStation(scene, colliders, { x, y, z, rotY, nameEn, nameMl, sub, concreteMat, textures }) {
  const st = new THREE.Group();
  st.position.set(x, y, z);
  st.rotation.y = rotY;

  const steelMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.65, roughness: 0.35 });
  const tealCanopyMat = new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.38, metalness: 0.2 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#99f6e4',
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.42
  });
  const ledStripMat = new THREE.MeshStandardMaterial({
    color: '#2dd4bf',
    emissive: '#14b8a6',
    emissiveIntensity: 1.6
  });

  // Side passenger platform alongside the viaduct track (offset +X local = 3.9m)
  const platX = 4.1;
  const platLen = 19.5;
  const platW = 4.2;

  const platform = new THREE.Mesh(
    new THREE.BoxGeometry(platW, 0.55, platLen),
    new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      map: textures.stonePaving,
      normalMap: textures.stoneNormal,
      roughness: 0.8
    })
  );
  platform.position.set(platX, 0.22, 0);
  platform.receiveShadow = true;
  st.add(platform);

  // Glowing platform-edge LED safety strip
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, platLen - 0.5), ledStripMat);
  ledStrip.position.set(platX - platW / 2 + 0.16, 0.51, 0);
  st.add(ledStrip);

  // Tempered glass platform safety railing
  const railGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, platLen - 1.2), glassMat);
  railGlass.position.set(platX + platW / 2 - 0.15, 1.05, 0);
  st.add(railGlass);

  // Curved steel canopy columns + arched canopy roof spanning track & platform
  [-7.5, 0, 7.5].forEach((cz) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 3.8, 10), steelMat);
    col.position.set(platX + platW / 2 - 0.4, 2.35, cz);
    st.add(col);
  });

  const canopy = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 5.6, platLen + 1.2, 14, 1, false, -Math.PI * 0.35, Math.PI * 0.7),
    tealCanopyMat
  );
  canopy.rotation.x = Math.PI / 2;
  canopy.scale.set(0.95, 1, 0.36);
  canopy.position.set(2.1, 3.35, 0);
  canopy.castShadow = true;
  st.add(canopy);

  // Fascia wall on outer side of canopy where backlit "KOCHI METRO" sign is FLUSH-mounted
  const fasciaWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.15, platLen), steelMat);
  fasciaWall.position.set(platX + platW / 2 + 0.08, 3.75, 0);
  st.add(fasciaWall);

  // Wall-mounted Backlit "KOCHI METRO" signage (flush on fasciaWall, NOT floating)
  const mainSignTex = createStationSignTexture('KOCHI METRO', `${nameEn} · ${nameMl}`, true);
  const mainSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.92, 6.2),
    new THREE.MeshStandardMaterial({
      map: mainSignTex,
      emissive: '#14b8a6',
      emissiveMap: mainSignTex,
      emissiveIntensity: 0.75
    })
  );
  mainSign.position.set(platX + platW / 2 + 0.24, 3.75, 0);
  st.add(mainSign);

  // Platform-side individual station board mounted on fascia beam
  const platSignTex = createStationSignTexture(nameEn, `${nameMl} · ${sub}`, false);
  const platSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.72, 4.4),
    new THREE.MeshStandardMaterial({
      map: platSignTex,
      emissive: '#ffffff',
      emissiveMap: platSignTex,
      emissiveIntensity: 0.45
    })
  );
  platSign.position.set(platX + platW / 2 - 0.14, 3.25, 0);
  st.add(platSign);

  // Ticket Gate Turnstiles on platform entrance
  for (let g = -1.2; g <= 1.2; g += 0.8) {
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.95, 0.65), steelMat);
    gate.position.set(platX + 0.4, 0.95, g);
    st.add(gate);
  }

  // Escalator & Stair Access Block descending from platform to street level
  const accessGroup = new THREE.Group();
  accessGroup.position.set(platX + platW / 2 + 1.15, -y / 2, 0);

  const stairCore = new THREE.Mesh(new THREE.BoxGeometry(2.3, y + 0.4, 4.6), concreteMat);
  stairCore.castShadow = true;
  accessGroup.add(stairCore);

  // Sloped escalator truss visual
  const escRamp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 8.2), steelMat);
  escRamp.rotation.x = 0.52;
  escRamp.position.set(0.45, -0.1, 1.8);
  accessGroup.add(escRamp);

  st.add(accessGroup);

  // Ground collider for stair/escalator block
  const localAccessX = platX + platW / 2 + 1.15;
  const wx = x + Math.cos(rotY) * localAccessX;
  const wz = z - Math.sin(rotY) * localAccessX;
  addCollider(colliders, wx, wz, 1.6, 2.4);

  scene.add(st);
}

function createStationSignTexture(title, sub, isMainBrand) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = isMainBrand ? '#042f2e' : '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = isMainBrand ? '#2dd4bf' : '#f8fafc';
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 46);
  ctx.fillStyle = '#fde68a';
  ctx.font = '22px sans-serif';
  ctx.fillText(sub, 256, 92);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMetroRakeState(scene, textures, { initialU, dir }) {
  const coaches = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: textures.kochiMetroLivery,
    roughness: 0.28,
    metalness: 0.15
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45, metalness: 0.3 });
  const bogieMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88
  });

  for (let i = 0; i < 3; i++) {
    const group = new THREE.Group();
    const isFront = i === 0;
    const isRear = i === 2;

    const cabinMat = new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: '#fef08a',
      emissiveIntensity: 0.5
    });

    // Main coach shell (6.8m long)
    const shell = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.05, 6.6), bodyMat);
    shell.position.y = 1.25;
    shell.castShadow = true;
    group.add(shell);

    // Rounded roof fairing (pantograph-free!)
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.06, 6.6, 12, 1, false, -Math.PI / 2, Math.PI), roofMat);
    roof.rotation.x = Math.PI / 2;
    roof.scale.set(1, 1, 0.35);
    roof.position.y = 2.26;
    group.add(roof);

    // Bogies / Wheel trucks beneath coach
    [-2.0, 2.0].forEach((bz) => {
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.38, 1.4), bogieMat);
      bogie.position.set(0, 0.22, bz);
      group.add(bogie);
    });

    // Glowing cabin interior core visible through dark reflective windows
    const cabinGlow = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.72, 5.8), cabinMat);
    cabinGlow.position.y = 1.45;
    group.add(cabinGlow);

    // Large tinted reflective passenger windows
    [-2.1, 0, 2.1].forEach((wz) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.76, 1.45), glassMat);
      win.position.set(0, 1.48, wz);
      group.add(win);
    });

    // Sliding animated passenger doors (2 pairs per side)
    const doors = [];
    [-1.05, 1.05].forEach((dz) => {
      [-1, 1].forEach((slideSign) => {
        const doorMesh = new THREE.Mesh(
          new THREE.BoxGeometry(2.15, 1.55, 0.44),
          new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.32, metalness: 0.2 })
        );
        const baseZ = dz + slideSign * 0.22;
        doorMesh.position.set(0, 1.15, baseZ);
        group.add(doorMesh);
        doors.push({ mesh: doorMesh, baseZ, slideSign });
      });
    });

    // Aerodynamic rounded nose cone on front & rear coaches
    let headLight = null;
    if (isFront || isRear) {
      const noseSign = isFront ? 1 : -1;
      const nose = new THREE.Mesh(new THREE.SphereGeometry(1.04, 14, 12), bodyMat);
      nose.scale.set(1.0, 0.98, 1.35);
      nose.position.set(0, 1.18, noseSign * 3.15);
      group.add(nose);

      // Sloped dark aerodynamic windshield
      const windshield = new THREE.Mesh(new THREE.SphereGeometry(0.92, 12, 10), glassMat);
      windshield.scale.set(0.95, 0.65, 1.1);
      windshield.position.set(0, 1.52, noseSign * 3.55);
      group.add(windshield);

      // Front LED headlight pods
      if (isFront) {
        [-0.55, 0.55].forEach((lx) => {
          const hl = new THREE.Mesh(
            new THREE.SphereGeometry(0.14, 8, 8),
            new THREE.MeshBasicMaterial({ color: '#fffbeb' })
          );
          hl.position.set(lx, 0.85, 4.35);
          group.add(hl);
        });
        headLight = new THREE.PointLight('#fef9c3', 1.8, 22, 1.5);
        headLight.position.set(0, 1.0, 4.9);
        group.add(headLight);
      }
    }

    scene.add(group);
    coaches.push({ group, doors, cabinMat, headLight });
  }

  return {
    u: initialU,
    dir,
    speed: 6,
    state: 'moving',
    dwellTimer: 0,
    doorOpen: 0,
    coaches
  };
}

function addCollider(colliders, cx, cz, halfW, halfD) {
  colliders.push({
    minX: cx - halfW,
    maxX: cx + halfW,
    minZ: cz - halfD,
    maxZ: cz + halfD
  });
}
