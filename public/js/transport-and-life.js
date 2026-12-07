import * as THREE from 'three';
import { HIGHWAY_WAYPOINTS, RAILWAY_WAYPOINTS, METRO_WAYPOINTS } from './kerala-map-data.js';

/**
 * Builds:
 * 1. Single continuous 2-lane curved NH-66 Asphalt Highway (curbs, lane markings, zebra crossing)
 * 2. Kerala Railway Track, Walkable Railway Stations & Animated Express Train
 * 3. Kochi Metro Elevated Viaduct, Station & Metro Train
 * 4. Anti-Collision Highway Traffic (KSRTC Buses, Cars, Auto-Rickshaws) that brake & stop
 *    for vehicles ahead AND for players on the road
 * 5. Flocking Sky Birds, Drifting Clouds & Night Ulsavam Fireworks
 */
export function buildTransportAndWildlife(scene, colliders, platforms, textures) {
  const railCurve = new THREE.CatmullRomCurve3(
    RAILWAY_WAYPOINTS.map(([x, z]) => new THREE.Vector3(x, 0.08, z))
  );
  const roadCurve = new THREE.CatmullRomCurve3(
    HIGHWAY_WAYPOINTS.map(([x, z]) => new THREE.Vector3(x, 0.04, z))
  );
  const roadLength = roadCurve.getLength();

  // 1. Proper Continuous Curved 2-Lane Asphalt Highway + Ulsavam Zebra Crossing
  buildCurvedHighway(scene, roadCurve, textures);

  // 2. Railway Track + Walkable Stations + Express Train
  buildRailwayTrack(scene, railCurve);
  buildRailwayStation(scene, colliders, platforms, {
    x: 38, z: 0, title: 'THRISSUR JN', sub: 'Kerala Express · Platform 1', roofColor: '#1e3a8a', textures
  });
  buildRailwayStation(scene, colliders, platforms, {
    x: 18, z: 196, title: 'TRIVANDRUM CENTRAL', sub: 'Southern Terminus', roofColor: '#991b1b', textures
  });
  const expressTrain = buildExpressTrain(scene, textures);

  // 3. Full Elevated Kochi Metro Corridor (Aluva -> Edappally -> MG Road -> Tripunithura) + 2 Trains
  const metroCurve = buildKochiMetroSystem(scene, colliders, roadCurve, textures);
  const metroTrains = [buildKochiMetroTrain(scene), buildKochiMetroTrain(scene)];

  // 4. Smart Anti-Collision Highway Traffic + Streetlamps
  const roadVehicles = buildHighwayTraffic(scene, roadLength);
  const vehicleColliders = roadVehicles.map((v) => ({
    x: 0,
    z: 0,
    halfW: v.halfW,
    halfL: v.halfL,
    rotY: 0
  }));
  const streetLampHalos = buildHighwayStreetlamps(scene, textures);

  // 5. Flocking Sky Birds, Clouds & Night Fireworks
  const birdFlocks = buildSkyBirds(scene);
  const clouds = buildSkyClouds(scene);
  const fireworks = buildFestivalFireworks(scene);

  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const sideVec = new THREE.Vector3();

  function update(time, delta, nightFactor, playersList = []) {
    // --- Express Train movement along Kerala Railway ---
    const trainSpeed = 0.02;
    const baseT = (time * trainSpeed) % 1;
    expressTrain.coaches.forEach((coach, idx) => {
      const t = (baseT - idx * 0.0155 + 1) % 1;
      railCurve.getPointAt(t, tmpPos);
      railCurve.getTangentAt(t, tmpTan);
      coach.position.copy(tmpPos);
      coach.lookAt(tmpPos.x + tmpTan.x, tmpPos.y, tmpPos.z + tmpTan.z);
    });
    if (expressTrain.headlight) {
      expressTrain.headlight.intensity = 1.0 + nightFactor * 2.5;
    }

    // --- Full Kochi Metro Trains gliding smoothly along the elevated viaduct ---
    metroTrains.forEach((mTrain, trainIdx) => {
      const phaseOffset = trainIdx === 0 ? 0 : Math.PI;
      const metroT = 0.5 + 0.45 * Math.sin(time * 0.14 + phaseOffset);
      const metroDir = Math.cos(time * 0.14 + phaseOffset) >= 0 ? 1 : -1;
      mTrain.cars.forEach((car, idx) => {
        const offset = (idx - 1) * 0.036 * metroDir;
        const t = Math.max(0.015, Math.min(0.985, metroT - offset));
        metroCurve.getPointAt(t, tmpPos);
        metroCurve.getTangentAt(t, tmpTan);
        car.position.copy(tmpPos);
        car.lookAt(tmpPos.x + tmpTan.x * metroDir, tmpPos.y, tmpPos.z + tmpTan.z * metroDir);
      });
    });

    // --- Anti-Collision Vehicle AI & Lane Physics ---
    // Step 1: Compute target speed & braking for every vehicle
    for (let i = 0; i < roadVehicles.length; i++) {
      const v = roadVehicles[i];
      let shouldStop = false;
      let slowFactor = 1.0;

      // A) Check distance to any vehicle ahead in the SAME lane (dir)
      for (let j = 0; j < roadVehicles.length; j++) {
        if (i === j) continue;
        const other = roadVehicles[j];
        if (other.dir !== v.dir) continue;

        let aheadDist = (other.s - v.s) * v.dir;
        if (aheadDist < 0) aheadDist += roadLength;

        const minSafeGap = v.halfL + other.halfL + 4.8;
        const slowGap = minSafeGap + 8.5;

        if (aheadDist > 0 && aheadDist < minSafeGap) {
          shouldStop = true;
          break;
        } else if (aheadDist > 0 && aheadDist < slowGap) {
          const factor = (aheadDist - minSafeGap) / (slowGap - minSafeGap);
          slowFactor = Math.min(slowFactor, Math.max(0.15, factor));
        }
      }

      // B) Check if any player is on the road directly ahead of this vehicle
      if (!shouldStop && playersList.length > 0) {
        const fwdX = Math.sin(v.rotY);
        const fwdZ = Math.cos(v.rotY);
        for (let pIdx = 0; pIdx < playersList.length; pIdx++) {
          const pl = playersList[pIdx];
          const dx = pl.x - v.x;
          const dz = pl.z - v.z;
          const forwardProj = dx * fwdX + dz * fwdZ;
          const lateralDist = Math.abs(dx * fwdZ - dz * fwdX);
          const stopDist = v.halfL + 5.2;
          const warnDist = v.halfL + 10.5;

          if (forwardProj > 0.2 && lateralDist < v.halfW + 1.45) {
            if (forwardProj < stopDist) {
              shouldStop = true;
              break;
            } else if (forwardProj < warnDist) {
              const f = (forwardProj - stopDist) / (warnDist - stopDist);
              slowFactor = Math.min(slowFactor, Math.max(0.1, f));
            }
          }
        }
      }

      const desiredSpeed = shouldStop ? 0 : v.maxSpeed * slowFactor;
      if (v.speed > desiredSpeed) {
        // Firm braking
        v.speed = Math.max(desiredSpeed, v.speed - v.brakeRate * delta);
        v.braking = true;
      } else {
        // Smooth acceleration
        v.speed = Math.min(desiredSpeed, v.speed + v.accelRate * delta);
        v.braking = shouldStop || v.speed < 0.4;
      }

      // Advance along road curve
      v.s = (v.s + v.speed * v.dir * delta) % roadLength;
      if (v.s < 0) v.s += roadLength;

      const u = v.s / roadLength;
      roadCurve.getPointAt(u, tmpPos);
      roadCurve.getTangentAt(u, tmpTan);

      sideVec.crossVectors(tmpTan, upVec).normalize();
      // Indian Left-Hand Driving Lane: Southbound (+1) on East (+X), Northbound (-1) on West (-X)
      const laneOffset = -1.48 * v.dir;
      v.x = tmpPos.x + sideVec.x * laneOffset;
      v.z = tmpPos.z + sideVec.z * laneOffset;

      const lookX = tmpTan.x * v.dir;
      const lookZ = tmpTan.z * v.dir;
      v.rotY = Math.atan2(lookX, lookZ);

      v.group.position.set(v.x, 0.05, v.z);
      v.group.rotation.y = v.rotY;

      // Spin wheels realistically based on current speed
      const wheelRot = (v.speed * delta) / 0.24;
      for (let w = 0; w < v.wheels.length; w++) {
        v.wheels[w].rotation.x += wheelRot;
      }

      // Headlights & bright red brake lights
      v.headGlow.material.opacity = 0.25 + nightFactor * 0.65;
      v.tailMat.color.set(v.braking ? '#ff2222' : '#991b1b');

      // Update dynamic solid collider for player physics
      const vc = vehicleColliders[i];
      vc.x = v.x;
      vc.z = v.z;
      vc.rotY = v.rotY;
    }

    // Streetlamp glow at night
    for (let i = 0; i < streetLampHalos.length; i++) {
      streetLampHalos[i].material.opacity = 0.15 + nightFactor * 0.72;
    }

    // --- Flocking Birds with flapping wings ---
    birdFlocks.forEach((b) => {
      const angle = time * b.orbitSpeed + b.phase;
      const bx = b.cx + Math.cos(angle) * b.radius;
      const bz = b.cz + Math.sin(angle) * b.radius;
      const by = b.altitude + Math.sin(time * 1.4 + b.phase) * 0.8;
      b.group.position.set(bx, by, bz);
      b.group.rotation.y = -angle;

      const flap = Math.sin(time * 10 + b.phase * 3) * 0.55;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    });

    // --- Drifting Clouds ---
    clouds.forEach((c) => {
      c.group.position.x += delta * c.speed;
      if (c.group.position.x > 165) c.group.position.x = -165;
      c.mat.color.set('#e2e8f0').lerp(new THREE.Color('#334155'), nightFactor * 0.72);
    });

    // --- Night Festival Fireworks above Thrissur Ulsavam ---
    fireworks.update(time, delta, nightFactor);
  }

  return { update, vehicleColliders };
}

function buildCurvedHighway(scene, roadCurve, textures) {
  const segments = 260;
  const pts = roadCurve.getPoints(segments);
  const up = new THREE.Vector3(0, 1, 0);
  const tan = new THREE.Vector3();
  const side = new THREE.Vector3();

  // Build continuous ribbon BufferGeometry for Asphalt (6.2m) & Concrete Shoulders/Curbs (7.2m)
  const buildRibbonGeo = (halfWidth, yOffset) => {
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= segments; i++) {
      const p = pts[i];
      if (i < segments) tan.subVectors(pts[i + 1], p).normalize();
      else tan.subVectors(p, pts[i - 1]).normalize();
      side.crossVectors(tan, up).normalize();

      positions.push(
        p.x - side.x * halfWidth, yOffset, p.z - side.z * halfWidth,
        p.x + side.x * halfWidth, yOffset, p.z + side.z * halfWidth
      );
      const vCoord = (i / segments) * 64;
      uvs.push(0, vCoord, 1, vCoord);

      if (i < segments) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  // Raised concrete shoulder/curb base
  const curbMesh = new THREE.Mesh(
    buildRibbonGeo(3.6, 0.025),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.9 })
  );
  curbMesh.receiveShadow = true;
  scene.add(curbMesh);

  // Main 2-lane dark asphalt road
  const roadMesh = new THREE.Mesh(
    buildRibbonGeo(3.05, 0.045),
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      map: textures ? textures.road : null,
      roughness: 0.84
    })
  );
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  // Crisp White Edge Lines & Yellow Center Dashes
  const whiteLineMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  const yellowDashMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });

  [-2.78, 2.78].forEach((edgeOffset) => {
    const edgePts = pts.map((p, i) => {
      if (i < segments) tan.subVectors(pts[i + 1], p).normalize();
      else tan.subVectors(p, pts[i - 1]).normalize();
      side.crossVectors(tan, up).normalize();
      return new THREE.Vector3(p.x + side.x * edgeOffset, 0.055, p.z + side.z * edgeOffset);
    });
    const lineGeo = new THREE.BufferGeometry().setFromPoints(edgePts);
    scene.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#e2e8f0' })));
  });

  // Yellow dashed centerline
  for (let i = 0; i < segments; i += 2) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const dx = p2.x - p1.x;
    const dz = p2.z - p1.z;
    const len = Math.hypot(dx, dz);
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.16, len * 0.72), yellowDashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.rotation.z = -Math.atan2(dx, dz);
    dash.position.set((p1.x + p2.x) / 2, 0.058, (p1.z + p2.z) / 2);
    scene.add(dash);
  }

  // Zebra Crossing + Stone Connector into Thrissur Ulsavam West Gate (at x=-36, z=18)
  for (let s = -2.2; s <= 2.2; s += 0.85) {
    const zebra = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 0.42), whiteLineMat);
    zebra.rotation.x = -Math.PI / 2;
    zebra.position.set(-36, 0.062, 18 + s);
    scene.add(zebra);
  }
  const gatePath = new THREE.Mesh(
    new THREE.PlaneGeometry(6.5, 5.2),
    new THREE.MeshStandardMaterial({
      color: '#e2ccb4',
      map: textures ? textures.stonePaving : null,
      roughness: 0.85
    })
  );
  gatePath.rotation.x = -Math.PI / 2;
  gatePath.position.set(-31.5, 0.04, 18);
  gatePath.receiveShadow = true;
  scene.add(gatePath);
}

function buildRailwayTrack(scene, railCurve) {
  const pts = railCurve.getPoints(260);
  const ballastMat = new THREE.MeshStandardMaterial({ color: '#44403c', roughness: 0.95 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.25 });
  const sleeperMat = new THREE.MeshStandardMaterial({ color: '#3f2718', roughness: 0.9 });

  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const dir = new THREE.Vector3();

  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    dir.subVectors(p2, p1);
    const len = dir.length();
    dir.normalize();
    side.crossVectors(dir, up).normalize();
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const angle = Math.atan2(dir.x, dir.z);

    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, len + 0.15), ballastMat);
    bed.position.set(mid.x, 0.05, mid.z);
    bed.rotation.y = angle;
    scene.add(bed);

    [-0.65, 0.65].forEach((offset) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, len + 0.12), railMat);
      rail.position.set(mid.x + side.x * offset, 0.14, mid.z + side.z * offset);
      rail.rotation.y = angle;
      scene.add(rail);
    });

    if (i % 2 === 0) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.07, 0.24), sleeperMat);
      tie.position.set(mid.x, 0.1, mid.z);
      tie.rotation.y = angle;
      scene.add(tie);
    }
  }
}

function buildRailwayStation(scene, colliders, platforms, { x, z, title, sub, roofColor, textures }) {
  const st = new THREE.Group();
  st.position.set(x, 0, z);

  // Walkable passenger platform (height = 0.65m)
  const platX = -3.8;
  const platform = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 0.65, 20),
    new THREE.MeshStandardMaterial({
      color: '#d6d3d1',
      map: textures ? textures.stonePaving : null,
      roughness: 0.85
    })
  );
  platform.position.set(platX, 0.325, 0);
  platform.receiveShadow = true;
  st.add(platform);

  // Register walkable platform height so players walk onto the platform!
  platforms.push({
    minX: x + platX - 2.6,
    maxX: x + platX + 2.6,
    minZ: z - 10,
    maxZ: z + 10,
    topY: 0.65
  });

  const edgeLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.04, 19.6),
    new THREE.MeshBasicMaterial({ color: '#facc15' })
  );
  edgeLine.position.set(platX + 2.35, 0.66, 0);
  st.add(edgeLine);

  const pillarMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.5, roughness: 0.4 });
  [-7.5, -2.5, 2.5, 7.5].forEach((pz) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.6, 8), pillarMat);
    p.position.set(platX, 2.4, pz);
    st.add(p);
    addCollider(colliders, x + platX, z + pz, 0.25, 0.25);
  });

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.22, 18.5),
    new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.55 })
  );
  canopy.position.set(platX, 4.2, 0);
  canopy.castShadow = true;
  st.add(canopy);

  const signTex = createRailSignTexture(title, sub);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 1.35, 5.2),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  sign.position.set(platX - 2.2, 3.3, 0);
  st.add(sign);

  [-4, 4].forEach((bz) => {
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.45, 2.2),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 })
    );
    bench.position.set(platX - 1.1, 0.88, bz);
    st.add(bench);
  });

  const stLight = new THREE.PointLight('#fde68a', 2.2, 20, 1.5);
  stLight.position.set(platX, 3.8, 0);
  st.add(stLight);

  scene.add(st);
}

function createRailSignTexture(title, sub) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 132);
  ctx.fillStyle = '#18181b';
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 54);
  ctx.font = '22px sans-serif';
  ctx.fillText(sub, 256, 104);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildExpressTrain(scene, textures) {
  const coaches = [];
  let headlight = null;

  const locoMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35, metalness: 0.25 });
  const saffronMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.4 });
  const blueCoachMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.45 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6 });
  const winMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });

  for (let i = 0; i < 5; i++) {
    const coach = new THREE.Group();
    const isLoco = i === 0;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 2.1, 6.2),
      isLoco ? locoMat : blueCoachMat
    );
    body.position.y = 1.35;
    body.castShadow = true;
    coach.add(body);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.04, 0.42, 6.22),
      isLoco ? saffronMat : new THREE.MeshStandardMaterial({ color: '#facc15' })
    );
    stripe.position.y = 1.15;
    coach.add(stripe);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.25, 6.0), roofMat);
    roof.position.y = 2.5;
    coach.add(roof);

    for (let w = -2.1; w <= 2.1; w += 1.05) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.55, 0.62), winMat);
      win.position.set(0, 1.65, w);
      coach.add(win);
    }

    if (isLoco) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshBasicMaterial({ color: '#fffbeb' }));
      lamp.position.set(0, 1.4, 3.14);
      coach.add(lamp);

      if (textures && textures.glowSprite) {
        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: textures.glowSprite, color: '#fef08a', transparent: true, opacity: 0.85 })
        );
        halo.position.set(0, 1.4, 3.3);
        halo.scale.set(2.5, 2.5, 1);
        coach.add(halo);
      }

      headlight = new THREE.PointLight('#fef08a', 2.2, 24, 1.5);
      headlight.position.set(0, 1.6, 4.2);
      coach.add(headlight);
    }

    scene.add(coach);
    coaches.push(coach);
  }

  return { coaches, headlight };
}

function buildKochiMetroSystem(scene, colliders, roadCurve, textures) {
  const metroCurve = new THREE.CatmullRomCurve3(
    METRO_WAYPOINTS.map(([x, z]) => new THREE.Vector3(x, 5.75, z))
  );

  const concreteMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.8 });
  const tealMat = new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.45 });
  const railEdgeMat = new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.5 });

  // Build continuous curved elevated concrete viaduct deck
  const deckSegs = 90;
  const deckPts = metroCurve.getPoints(deckSegs);
  const up = new THREE.Vector3(0, 1, 0);
  const tan = new THREE.Vector3();
  const side = new THREE.Vector3();

  const positions = [];
  const indices = [];
  const halfW = 1.85;
  for (let i = 0; i <= deckSegs; i++) {
    const p = deckPts[i];
    if (i < deckSegs) tan.subVectors(deckPts[i + 1], p).normalize();
    else tan.subVectors(p, deckPts[i - 1]).normalize();
    side.crossVectors(tan, up).normalize();
    positions.push(
      p.x - side.x * halfW, p.y - 0.3, p.z - side.z * halfW,
      p.x + side.x * halfW, p.y - 0.3, p.z + side.z * halfW
    );
    if (i < deckSegs) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  deckGeo.setIndex(indices);
  deckGeo.computeVertexNormals();
  const deckMesh = new THREE.Mesh(deckGeo, concreteMat);
  deckMesh.castShadow = true;
  scene.add(deckMesh);

  // Sample road points to avoid placing any Metro pillar inside the NH-66 highway
  const roadSamples = roadCurve.getPoints(120);
  const isNearHighway = (px, pz) => {
    for (let r = 0; r < roadSamples.length; r++) {
      const rp = roadSamples[r];
      if ((rp.x - px) * (rp.x - px) + (rp.z - pz) * (rp.z - pz) < 26) return true;
    }
    return false;
  };

  // Place concrete piers along the elevated viaduct
  const pierCount = 15;
  for (let i = 0; i <= pierCount; i++) {
    const pt = metroCurve.getPointAt(i / pierCount);
    if (isNearHighway(pt.x, pt.z)) continue; // Bridge spans cleanly over highway
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 5.45, 10), concreteMat);
    pillar.position.set(pt.x, 2.72, pt.z);
    pillar.castShadow = true;
    scene.add(pillar);
    addCollider(colliders, pt.x, pt.z, 0.85, 0.85);
  }

  // 4 Full Elevated Metro Stations along the corridor
  const stationConfigs = [
    { x: -45, z: -18, rotY: 0.08, title: 'ALUVA METRO', sub: 'Northern Terminus' },
    { x: -25, z: 22, rotY: 0.16, title: 'EDAPPALLY METRO', sub: 'Lulu Junction' },
    { x: -24, z: 46, rotY: -0.18, title: 'KOCHI METRO', sub: 'MG Road · Aqua Line' },
    { x: -2, z: 92, rotY: -0.42, title: 'TRIPUNITHURA', sub: 'Southern Terminus' }
  ];

  stationConfigs.forEach((sc) => {
    const station = new THREE.Group();
    station.position.set(sc.x, 5.8, sc.z);
    station.rotation.y = sc.rotY;

    const shell = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 3.0, 12.5),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.72, roughness: 0.3 })
    );
    shell.position.y = 1.5;
    station.add(shell);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.35, 13.2), tealMat);
    roof.position.y = 3.15;
    station.add(roof);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.18, 13.3), railEdgeMat);
    trim.position.y = 2.95;
    station.add(trim);

    const signTex = createRailSignTexture(sc.title, sc.sub);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 1.05, 4.4),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    sign.position.set(3.35, 2.35, 0);
    station.add(sign);

    const stairTower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.8, 3.8), concreteMat);
    stairTower.position.set(4.2, -2.9, 0);
    station.add(stairTower);

    // Compute world position of stair tower for ground collider
    const wx = sc.x + Math.cos(-sc.rotY) * 4.2;
    const wz = sc.z + Math.sin(-sc.rotY) * 4.2;
    addCollider(colliders, wx, wz, 1.5, 2.0);

    if (textures && textures.glowSprite) {
      const metroHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: textures.glowSprite, color: '#2dd4bf', transparent: true, opacity: 0.55 })
      );
      metroHalo.position.set(0, 2.1, 0);
      metroHalo.scale.set(8, 5, 1);
      station.add(metroHalo);
    }

    scene.add(station);
  });

  return metroCurve;
}

function buildKochiMetroTrain(scene) {
  const cars = [];
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 });
  const aquaMat = new THREE.MeshStandardMaterial({ color: '#14b8a6', roughness: 0.35 });
  const winMat = new THREE.MeshBasicMaterial({ color: '#bae6fd' });

  for (let i = 0; i < 3; i++) {
    const car = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.75, 4.6), bodyMat);
    hull.position.y = 0.95;
    car.add(hull);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.45, 4.62), aquaMat);
    stripe.position.y = 0.65;
    car.add(stripe);

    const winBand = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 4.0), winMat);
    winBand.position.y = 1.25;
    car.add(winBand);

    scene.add(car);
    cars.push(car);
  }
  return { cars };
}

function buildHighwayTraffic(scene, roadLength) {
  const vehicles = [];
  const specs = [
    { type: 'ksrtc', frac: 0.05, maxSpeed: 8.5, dir: 1 },
    { type: 'ksrtc', frac: 0.52, maxSpeed: 8.2, dir: -1 },
    { type: 'ksrtc', frac: 0.78, maxSpeed: 8.5, dir: 1 },
    { type: 'car', color: '#f8fafc', frac: 0.14, maxSpeed: 12.5, dir: 1 },
    { type: 'car', color: '#dc2626', frac: 0.31, maxSpeed: 13.0, dir: -1 },
    { type: 'car', color: '#2563eb', frac: 0.44, maxSpeed: 11.8, dir: 1 },
    { type: 'car', color: '#eab308', frac: 0.66, maxSpeed: 12.6, dir: -1 },
    { type: 'car', color: '#94a3b8', frac: 0.89, maxSpeed: 11.5, dir: 1 },
    { type: 'auto', frac: 0.22, maxSpeed: 9.2, dir: 1 },
    { type: 'auto', frac: 0.59, maxSpeed: 9.4, dir: -1 },
    { type: 'auto', frac: 0.93, maxSpeed: 9.0, dir: -1 }
  ];

  const wheelMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 });

  specs.forEach((sp) => {
    const group = new THREE.Group();
    const wheels = [];

    if (sp.type === 'ksrtc') {
      const lower = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 1.05, 4.4),
        new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 })
      );
      lower.position.y = 0.72;
      lower.castShadow = true;
      group.add(lower);

      const upper = new THREE.Mesh(
        new THREE.BoxGeometry(1.62, 0.85, 4.35),
        new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.5 })
      );
      upper.position.y = 1.65;
      group.add(upper);

      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(1.66, 0.52, 3.9),
        new THREE.MeshBasicMaterial({ color: '#1e293b' })
      );
      glass.position.y = 1.6;
      group.add(glass);
    } else if (sp.type === 'auto') {
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.7, 1.7),
        new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.6 })
      );
      base.position.y = 0.48;
      group.add(base);

      const hood = new THREE.Mesh(
        new THREE.BoxGeometry(1.02, 0.68, 1.35),
        new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 })
      );
      hood.position.set(0, 1.12, -0.1);
      group.add(hood);
    } else {
      const chassis = new THREE.Mesh(
        new THREE.BoxGeometry(1.38, 0.58, 2.7),
        new THREE.MeshStandardMaterial({ color: sp.color, roughness: 0.35, metalness: 0.3 })
      );
      chassis.position.y = 0.46;
      chassis.castShadow = true;
      group.add(chassis);

      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 0.48, 1.45),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.2, metalness: 0.4 })
      );
      cabin.position.set(0, 0.96, -0.1);
      group.add(cabin);
    }

    const wheelX = sp.type === 'ksrtc' ? 0.78 : sp.type === 'auto' ? 0.52 : 0.68;
    const wheelZ = sp.type === 'ksrtc' ? 1.4 : sp.type === 'auto' ? 0.58 : 0.85;
    [
      [-wheelX, wheelZ],
      [wheelX, wheelZ],
      [-wheelX, -wheelZ],
      [wheelX, -wheelZ]
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 10), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.24, wz);
      group.add(w);
      wheels.push(w);
    });

    const halfW = sp.type === 'ksrtc' ? 0.9 : sp.type === 'auto' ? 0.6 : 0.78;
    const halfL = sp.type === 'ksrtc' ? 2.25 : sp.type === 'auto' ? 0.9 : 1.4;

    const headGlow = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 1.4, 0.14, 0.06),
      new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.7 })
    );
    headGlow.position.set(0, 0.55, halfL);
    group.add(headGlow);

    const tailMat = new THREE.MeshBasicMaterial({ color: '#991b1b' });
    const tailGlow = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 1.4, 0.14, 0.06),
      tailMat
    );
    tailGlow.position.set(0, 0.55, -halfL);
    group.add(tailGlow);

    scene.add(group);
    vehicles.push({
      ...sp,
      s: sp.frac * roadLength,
      speed: sp.maxSpeed,
      accelRate: 5.5,
      brakeRate: 14.0,
      braking: false,
      x: 0,
      z: 0,
      rotY: 0,
      halfW,
      halfL,
      group,
      wheels,
      headGlow,
      tailMat
    });
  });

  return vehicles;
}

function buildHighwayStreetlamps(scene, textures) {
  const halos = [];
  const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.5, roughness: 0.6 });
  const spots = [
    [-40.2, -20], [-40.2, 18], [-40.2, 42], [-31.8, 42], [-24, 96], [-6, 194], [-32, -124], [-36, -172]
  ];
  spots.forEach(([lx, lz]) => {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0, lz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.6, 8), poleMat);
    pole.position.y = 2.3;
    lamp.add(pole);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: '#fde68a' }));
    bulb.position.y = 4.65;
    lamp.add(bulb);

    if (textures && textures.glowSprite) {
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: textures.glowSprite, color: '#fbbf24', transparent: true, opacity: 0.5 })
      );
      halo.position.y = 4.65;
      halo.scale.set(3.2, 3.2, 1);
      lamp.add(halo);
      halos.push(halo);
    }
    scene.add(lamp);
  });
  return halos;
}

function buildSkyBirds(scene) {
  const birds = [];
  const flockCenters = [
    { cx: -38, cz: 32, alt: 16, count: 7 },
    { cx: 0, cz: -14, alt: 22, count: 7 },
    { cx: -42, cz: 108, alt: 15, count: 6 },
    { cx: 48, cz: 46, alt: 24, count: 6 }
  ];

  const bodyMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });
  const wingMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7, side: THREE.DoubleSide });

  flockCenters.forEach((fc, fIdx) => {
    for (let i = 0; i < fc.count; i++) {
      const group = new THREE.Group();

      const body = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.48, 6), bodyMat);
      body.rotation.x = Math.PI / 2;
      group.add(body);

      const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.22), wingMat);
      leftWing.position.set(-0.28, 0, 0);
      group.add(leftWing);

      const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.22), wingMat);
      rightWing.position.set(0.28, 0, 0);
      group.add(rightWing);

      scene.add(group);
      birds.push({
        group,
        leftWing,
        rightWing,
        cx: fc.cx + (Math.random() - 0.5) * 8,
        cz: fc.cz + (Math.random() - 0.5) * 8,
        altitude: fc.alt + Math.random() * 5,
        radius: 9 + Math.random() * 14,
        orbitSpeed: 0.22 + Math.random() * 0.16,
        phase: fIdx * 1.4 + i * 0.9
      });
    }
  });

  return birds;
}

function buildSkyClouds(scene) {
  const clouds = [];
  const mat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.95,
    transparent: true,
    opacity: 0.85
  });

  for (let i = 0; i < 16; i++) {
    const group = new THREE.Group();
    group.position.set(
      (Math.random() - 0.5) * 280,
      46 + Math.random() * 18,
      (Math.random() - 0.5) * 420
    );
    const puffs = 3 + (i % 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(5 + Math.random() * 4, 10, 8), mat);
      puff.scale.set(1.6, 0.65, 1.2);
      puff.position.set((p - 1) * 6, Math.random() * 1.5, (Math.random() - 0.5) * 3);
      group.add(puff);
    }
    scene.add(group);
    clouds.push({ group, mat, speed: 0.8 + Math.random() * 0.9 });
  }
  return clouds;
}

function buildFestivalFireworks(scene) {
  const bursts = [];
  const colors = ['#fde047', '#fb7185', '#34d399', '#38bdf8', '#fb923c'];

  for (let b = 0; b < 3; b++) {
    const count = 42;
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 5 + Math.random() * 8;
      velocities.push({
        vx: Math.sin(phi) * Math.cos(theta) * speed,
        vy: Math.cos(phi) * speed,
        vz: Math.sin(phi) * Math.sin(theta) * speed
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: colors[b % colors.length],
      size: 0.65,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);

    bursts.push({
      points,
      geo,
      mat,
      velocities,
      timer: b * 2.2,
      cycle: 6.5,
      origin: new THREE.Vector3((b - 1) * 18, 28 + b * 4, -36)
    });
  }

  function update(_time, delta, nightFactor) {
    bursts.forEach((b) => {
      b.timer = (b.timer + delta) % b.cycle;
      if (nightFactor < 0.35 || b.timer > 2.2) {
        b.mat.opacity = 0;
        return;
      }
      const t = b.timer;
      const posAttr = b.geo.attributes.position;
      for (let i = 0; i < b.velocities.length; i++) {
        const v = b.velocities[i];
        posAttr.setXYZ(
          i,
          b.origin.x + v.vx * t,
          b.origin.y + v.vy * t - 2.6 * t * t,
          b.origin.z + v.vz * t
        );
      }
      posAttr.needsUpdate = true;
      b.mat.opacity = Math.max(0, (1 - t / 2.2) * nightFactor);
    });
  }

  return { update };
}

function addCollider(colliders, cx, cz, halfW, halfD) {
  colliders.push({
    minX: cx - halfW,
    maxX: cx + halfW,
    minZ: cz - halfD,
    maxZ: cz + halfD
  });
}
