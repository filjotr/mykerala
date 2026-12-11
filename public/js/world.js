import * as THREE from 'three';
import { SPONSOR_BILLBOARDS } from './ads-config.js';
import { KERALA_DISTRICTS, KERALA_LAND_POLYGON, getDistrictForPos } from './kerala-map-data.js';
import { createKeralaTextures } from './textures.js';
import { buildTransportAndWildlife } from './transport-and-life.js';

/**
 * Builds the Full Kerala 3D Open World (Kasaragod to Thiruvananthapuram)
 * centered around the Thrissur Ulsavam Temple Festival Ground.
 */
export function buildKeralaUlsavamWorld(scene, { onMetroEvent } = {}) {
  const textures = createKeralaTextures();
  const colliders = []; // { minX, maxX, minZ, maxZ }
  const platforms = []; // { minX, maxX, minZ, maxZ, topY }
  const animatedFlames = [];
  const animatedElephants = [];
  const animatedDrummers = [];
  const twinklingBulbs = [];
  const swayingPalms = [];
  const windUniform = { value: 0 };
  const beatRings = [];
  const bobbingBoats = [];
  let lighthouseBeam = null;

  // Atmospheric Sky, Sun, Moon & Twinkling Stars (Day/Night Cycle)
  const skyColor = new THREE.Color('#090b1a');
  scene.background = skyColor;
  scene.fog = new THREE.FogExp2('#090b1a', 0.0032);

  const hemiLight = new THREE.HemisphereLight('#ffd599', '#1e2b1a', 0.85);
  scene.add(hemiLight);

  const celestialLight = new THREE.DirectionalLight('#ffdfb0', 1.25);
  celestialLight.position.set(45, 70, 35);
  celestialLight.castShadow = true;
  celestialLight.shadow.mapSize.set(2048, 2048);
  celestialLight.shadow.bias = -0.0005;
  celestialLight.shadow.camera.near = 5;
  celestialLight.shadow.camera.far = 220;
  const d = 64;
  celestialLight.shadow.camera.left = -d;
  celestialLight.shadow.camera.right = d;
  celestialLight.shadow.camera.top = d;
  celestialLight.shadow.camera.bottom = -d;
  scene.add(celestialLight);

  const skyRig = buildCelestialSky(scene, textures);
  const fireflyRig = buildNightFireflies(scene);
  let skyMode = 'auto'; // 'auto' | 'day' | 'sunset' | 'night'
  let dayProgress = 0.84; // Start at festive dusk -> starry night

  // 1. Full Kerala Landmass, Arabian Sea, Backwaters & Highway Network
  buildFullKeralaGeography(scene, textures);

  // 2. Central Thrissur Ulsavam Festival Grounds
  buildCentralUlsavamGround(scene, textures);
  buildTempleGopuram(scene, colliders, animatedFlames, { x: 0, z: -28, scale: 1, textures });
  buildElephantsRow(scene, colliders, animatedElephants);
  buildChendaMelamStage(scene, colliders, animatedDrummers, beatRings, animatedFlames, textures);
  buildPettiKadaStalls(scene, colliders, animatedFlames, textures);
  buildFestivalLights(scene, animatedFlames, twinklingBulbs, textures);
  buildSponsorHoardings(scene, colliders);

  // 3. Regional Kerala Landmarks (North -> East -> West -> South)
  buildBekalFortKasaragod(scene, colliders, animatedFlames);
  buildKannurTheyyamKavu(scene, colliders, animatedFlames);
  const waterfallRig = buildWesternGhatsHills(scene, colliders, textures); // Wayanad, Munnar/Idukki, Pathanamthitta
  buildPalakkadFortAndPaddy(scene, colliders);
  buildKozhikodeBeach(scene, colliders, animatedFlames);
  buildKochiChineseNets(scene, colliders, animatedFlames);
  buildAlappuzhaBackwaters(scene, colliders, bobbingBoats);
  buildTrivandrumAndKovalam(scene, colliders, animatedFlames, (beam) => {
    lighthouseBeam = beam;
  });

  // 4. District Milestone Signboards across all 14 districts
  buildDistrictMilestones(scene);

  // 5. Coconut Palms across the state
  buildCoconutPalms(scene, colliders, swayingPalms, textures, windUniform);

  // 6. Railway Stations, Trains, Kochi Metro, Bus/Car Traffic, Sky Birds & Fireworks
  const transportCtrl = buildTransportAndWildlife(scene, colliders, platforms, textures, { onMetroEvent });

  function update(time, delta, beatEnergy, focusPos, playersList = []) {
    windUniform.value = time;
    // Animate ocean & backwater ripples smoothly
    textures.waterBump.offset.x = (time * 0.025) % 1;
    textures.waterBump.offset.y = (time * 0.015) % 1;
    // Advance or lock Day/Night Cycle (480s = 8 min full cycle for relaxed Day, Sunset & Night)
    if (skyMode === 'auto') {
      dayProgress = (dayProgress + delta / 480) % 1;
    } else {
      const targets = { night: 0.02, day: 0.5, sunset: 0.76 };
      const target = targets[skyMode] ?? 0.5;
      let diff = target - dayProgress;
      if (diff > 0.5) diff -= 1;
      if (diff < -0.5) diff += 1;
      dayProgress = (dayProgress + diff * Math.min(1, delta * 3.5) + 1) % 1;
    }

    const nightFactor = updateCelestialCycle(
      dayProgress,
      time,
      focusPos,
      skyRig,
      skyColor,
      scene.fog,
      hemiLight,
      celestialLight
    );

    // Update golden night fireflies
    if (fireflyRig) {
      fireflyRig.mat.opacity = Math.max(0, (nightFactor - 0.35) / 0.65) * 0.85;
      fireflyRig.points.rotation.y = time * 0.015;
      fireflyRig.points.position.y = Math.sin(time * 0.9) * 0.4;
    }

    // Flicker Nilavilakku & Kavu flames (brighter at night)
    const lampBoost = 0.45 + nightFactor * 0.95;
    for (let i = 0; i < animatedFlames.length; i++) {
      const f = animatedFlames[i];
      const flicker = 0.88 + Math.sin(time * 11 + f.phase) * 0.12 + Math.cos(time * 17 + f.phase) * 0.08;
      f.mesh.scale.set(flicker, 0.92 + Math.sin(time * 14 + f.phase) * 0.16, flicker);
      if (f.halo) {
        f.halo.material.opacity = Math.min(0.9, (0.3 + nightFactor * 0.55) * flicker);
        const hs = 1.05 * flicker;
        f.halo.scale.set(hs, hs, 1);
      }
      if (f.light) {
        f.light.intensity = f.baseIntensity * flicker * lampBoost;
      }
    }

    // Twinkle serial bulbs (glow brightest in dusk/night)
    for (let i = 0; i < twinklingBulbs.length; i++) {
      const b = twinklingBulbs[i];
      const wave = 0.55 + 0.45 * Math.sin(time * 3.5 + b.phase);
      b.mat.emissiveIntensity = (0.2 + nightFactor * 0.95) * (0.55 + wave * 0.9);
    }

    // Sway elephants gently
    for (let i = 0; i < animatedElephants.length; i++) {
      const el = animatedElephants[i];
      el.headGroup.rotation.y = Math.sin(time * 0.9 + el.phase) * 0.08;
      el.trunk.rotation.x = 0.15 + Math.sin(time * 1.6 + el.phase) * 0.18;
      el.leftEar.rotation.y = 0.25 + Math.sin(time * 2.4 + el.phase) * 0.16;
      el.rightEar.rotation.y = -0.25 - Math.sin(time * 2.4 + el.phase) * 0.16;
      el.parasol.rotation.y = time * 0.25 + el.phase;
    }

    // Animate Chenda Melam drummers + beat rings
    for (let i = 0; i < animatedDrummers.length; i++) {
      const dr = animatedDrummers[i];
      const strike = Math.sin(time * 12 + dr.phase);
      dr.rightArm.rotation.x = -0.7 + strike * 0.55;
      dr.leftArm.rotation.x = -0.7 - strike * 0.45;
      dr.torso.rotation.x = 0.06 + Math.abs(strike) * 0.08;
    }

    for (let i = 0; i < beatRings.length; i++) {
      const ring = beatRings[i];
      const scale = 1 + beatEnergy * 0.55;
      ring.mesh.scale.set(scale, scale, 1);
      ring.mat.opacity = 0.18 + beatEnergy * 0.55;
    }

    // Gentle palm frond sway
    for (let i = 0; i < swayingPalms.length; i++) {
      const p = swayingPalms[i];
      p.crown.rotation.z = Math.sin(time * 0.8 + p.phase) * 0.045;
      p.crown.rotation.x = Math.cos(time * 0.65 + p.phase) * 0.035;
    }

    // Bobbing houseboats & snake boat in Alappuzha
    for (let i = 0; i < bobbingBoats.length; i++) {
      const b = bobbingBoats[i];
      b.mesh.position.y = b.baseY + Math.sin(time * 1.4 + b.phase) * 0.12;
      b.mesh.rotation.z = Math.sin(time * 1.1 + b.phase) * 0.03;
    }

    // Rotating Kovalam Lighthouse beam
    if (lighthouseBeam) {
      lighthouseBeam.rotation.y = time * 0.85;
    }

    // Update Express Train, Kochi Metro, Car/Bus Traffic, Birds, Clouds & Fireworks
    transportCtrl.update(time, delta, nightFactor, playersList);

    // Animate Realistic Athirappilly / Munnar Waterfall
    if (waterfallRig) {
      waterfallRig.update(time, delta);
    }
  }

  function getGroundHeight(x, z) {
    let h = 0;
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) {
        if (p.topY > h) h = p.topY;
      }
    }
    return h;
  }

  function isPointOnLand(x, z) {
    // Ray-casting point-in-polygon against KERALA_LAND_POLYGON (slightly padded for beaches)
    let inside = false;
    for (let i = 0, j = KERALA_LAND_POLYGON.length - 1; i < KERALA_LAND_POLYGON.length; j = i++) {
      const xi = KERALA_LAND_POLYGON[i][0] * 1.05;
      const zi = KERALA_LAND_POLYGON[i][1] * 1.01;
      const xj = KERALA_LAND_POLYGON[j][0] * 1.05;
      const zj = KERALA_LAND_POLYGON[j][1] * 1.01;
      const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function getZoneName(x, z) {
    const district = getDistrictForPos(x, z);
    if (Math.hypot(x - 35, z - 0) < 14) return 'Thrissur Railway Station · Thrissur';
    if (Math.hypot(x + 45, z + 18) < 14) return 'Aluva Metro Station · Ernakulam';
    if (Math.hypot(x + 25, z - 22) < 14) return 'Edappally Metro Station · Ernakulam';
    if (Math.hypot(x + 24, z - 46) < 15) return 'MG Road Kochi Metro · Ernakulam';
    if (Math.hypot(x + 2, z - 92) < 14) return 'Tripunithura Metro · Ernakulam';
    if (Math.hypot(x - 16, z - 196) < 14) return 'Trivandrum Central Station · Thiruvananthapuram';
    if (z < -16 && z > -36 && Math.abs(x) < 16) return `Temple Gopuram · ${district.name}`;
    if (z < -3 && z >= -18 && Math.abs(x) < 14) return `Aanappandal · ${district.name}`;
    if (x < -10 && x > -30 && z > -16 && z < 8) return `Chenda Melam · ${district.name}`;
    if (x > 10 && x < 28 && z > -14 && z < 16) return `Petti Kada · ${district.name}`;
    if (x > 16 && x < 36 && z > 16 && z < 35) return `Temple Kulam · ${district.name}`;
    if (z > 14 && z < 34 && Math.abs(x) < 16) return `Ulsavam Plaza · ${district.name}`;
    return `${district.landmark} · ${district.name}`;
  }

  function setSkyMode(mode) {
    if (['auto', 'day', 'sunset', 'night'].includes(mode)) {
      skyMode = mode;
    }
  }

  function getSkyInfo() {
    const isDay = dayProgress > 0.27 && dayProgress < 0.73;
    const isSunset = (dayProgress >= 0.7 && dayProgress <= 0.84) || (dayProgress >= 0.18 && dayProgress <= 0.3);
    const phaseLabel = isSunset ? 'Sunset' : isDay ? 'Day' : 'Night';
    return { skyMode, dayProgress, phaseLabel };
  }

  function setGfxQuality(isHigh) {
    celestialLight.castShadow = !!isHigh;
  }

  return {
    colliders,
    vehicleColliders: transportCtrl.vehicleColliders,
    textures,
    update,
    getGroundHeight,
    isPointOnLand,
    getZoneName,
    setSkyMode,
    getSkyInfo,
    setGfxQuality,
    getNearestMetroInfo: transportCtrl.getNearestMetroInfo
  };
}

function buildNightFireflies(scene) {
  const count = 260;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 140;
    positions[i * 3 + 1] = 0.9 + Math.random() * 4.5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 380;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: '#fde047',
    size: 0.42,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const points = new THREE.Points(geo, mat);
  scene.add(points);
  return { points, mat };
}

function buildCelestialSky(scene, textures) {
  const skyGroup = new THREE.Group();

  // Gradient Atmospheric Sky Dome Shader (Zenith -> Horizon)
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#060919') },
    uHorizonColor: { value: new THREE.Color('#1c152d') }
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(380, 24, 16),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = position;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y * 1.45, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.65));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    })
  );
  skyGroup.add(skyDome);

  // Twinkling Starfield Dome (1100 stars)
  const starCount = 1100;
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);
  const palette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#fde68a'),
    new THREE.Color('#bae6fd'),
    new THREE.Color('#fed7aa')
  ];

  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.06 + Math.random() * 0.94); // Upper hemisphere
    const r = 270 + Math.random() * 70;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const col = palette[i % palette.length];
    const bright = 0.7 + Math.random() * 0.3;
    colors[i * 3] = col.r * bright;
    colors[i * 3 + 1] = col.g * bright;
    colors[i * 3 + 2] = col.b * bright;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const starMat = new THREE.PointsMaterial({
    size: 2.3,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false
  });
  const stars = new THREE.Points(starGeo, starMat);
  skyGroup.add(stars);

  // Sun Mesh + Soft Atmospheric Corona Halo
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(11, 20, 20),
    new THREE.MeshBasicMaterial({ color: '#fef08a', fog: false })
  );
  const sunHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.glowSprite,
      color: '#fbbf24',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      fog: false
    })
  );
  sunHalo.scale.set(62, 62, 1);
  sun.add(sunHalo);
  skyGroup.add(sun);

  // Moon Mesh + Subtle Moonlight Halo
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(7.5, 18, 18),
    new THREE.MeshBasicMaterial({ color: '#f8fafc', fog: false })
  );
  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.glowSprite,
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      fog: false
    })
  );
  moonHalo.scale.set(36, 36, 1);
  moon.add(moonHalo);
  skyGroup.add(moon);

  scene.add(skyGroup);
  return { skyGroup, skyUniforms, stars, starMat, sun, moon };
}

const C_NIGHT = new THREE.Color('#070918');
const C_NIGHT_TOP = new THREE.Color('#03040d');
const C_DAWN = new THREE.Color('#d97757');
const C_DAY = new THREE.Color('#7dd3fc');
const C_DAY_TOP = new THREE.Color('#1d4ed8');
const C_SUNSET = new THREE.Color('#c2410c');
const C_SUNSET_TOP = new THREE.Color('#311042');
const C_HEMI_NIGHT = new THREE.Color('#64748b');
const C_HEMI_DAY = new THREE.Color('#e0f2fe');
const C_HEMI_WARM = new THREE.Color('#fdba74');

function updateCelestialCycle(dayProgress, time, focusPos, skyRig, skyColor, fog, hemiLight, celestialLight) {
  if (focusPos) {
    skyRig.skyGroup.position.set(focusPos.x, 0, focusPos.z);
  }

  // Sun angle: 0.25 = East horizon, 0.5 = Noon overhead, 0.75 = West horizon (Arabian Sea)
  const sunAngle = (dayProgress - 0.25) * Math.PI * 2;
  const orbitR = 235;
  const sunX = Math.cos(sunAngle) * orbitR;
  const sunY = Math.sin(sunAngle) * orbitR;
  const sunZ = -35;

  skyRig.sun.position.set(sunX, sunY, sunZ);
  skyRig.sun.visible = sunY > -15;

  const moonX = -sunX;
  const moonY = -sunY;
  skyRig.moon.position.set(moonX, moonY, 35);
  skyRig.moon.visible = moonY > -15;

  // dayFactor: 0 (midnight) -> 1 (high noon)
  const sunElev = Math.sin(sunAngle); // -1 .. +1
  const dayFactor = THREE.MathUtils.clamp((sunElev + 0.18) / 1.18, 0, 1);
  const nightFactor = 1 - dayFactor;

  // Twilight peak near horizon (sunElev around 0)
  const twilight = Math.exp(-Math.pow((sunElev - 0.02) / 0.22, 2));

  // Sky horizon + zenith gradient & fog blend
  skyColor.copy(C_NIGHT).lerp(C_DAY, dayFactor);
  skyRig.skyUniforms.uTopColor.value.copy(C_NIGHT_TOP).lerp(C_DAY_TOP, dayFactor);
  if (twilight > 0.05) {
    const twColor = dayProgress < 0.5 ? C_DAWN : C_SUNSET;
    skyColor.lerp(twColor, twilight * 0.76);
    skyRig.skyUniforms.uTopColor.value.lerp(C_SUNSET_TOP, twilight * 0.65);
  }
  skyRig.skyUniforms.uHorizonColor.value.copy(skyColor);
  fog.color.copy(skyColor);
  fog.density = 0.0021 + nightFactor * 0.0015;

  // Starfield opacity + subtle celestial rotation & twinkle
  const starAlpha = THREE.MathUtils.clamp((0.22 - sunElev) / 0.45, 0, 1);
  skyRig.starMat.opacity = starAlpha * (0.85 + 0.15 * Math.sin(time * 2.1));
  skyRig.stars.rotation.y = time * 0.006;

  // Hemisphere & Directional Celestial Light
  hemiLight.color.copy(C_HEMI_NIGHT).lerp(C_HEMI_DAY, dayFactor).lerp(C_HEMI_WARM, twilight * 0.5);
  hemiLight.intensity = 0.48 + dayFactor * 0.78;

  const fx = focusPos ? focusPos.x : 0;
  const fz = focusPos ? focusPos.z : 0;
  if (sunElev > -0.05) {
    celestialLight.position.set(fx + sunX * 0.3, Math.max(18, sunY * 0.4), fz + 28);
    celestialLight.color.set('#fffbeb').lerp(C_HEMI_WARM, twilight * 0.85);
    celestialLight.intensity = 0.65 + dayFactor * 0.95;
  } else {
    celestialLight.position.set(fx + moonX * 0.3, Math.max(22, moonY * 0.4), fz + 25);
    celestialLight.color.set('#cbd5e1');
    celestialLight.intensity = 0.52;
  }
  celestialLight.target.position.set(fx, 0, fz);
  celestialLight.target.updateMatrixWorld();

  return nightFactor;
}

function addCollider(colliders, cx, cz, halfW, halfD) {
  colliders.push({
    minX: cx - halfW,
    maxX: cx + halfW,
    minZ: cz - halfD,
    maxZ: cz + halfD
  });
}

function buildFullKeralaGeography(scene, textures) {
  // Vast Arabian Sea with animated rippling bump map & specular reflections
  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 680),
    new THREE.MeshStandardMaterial({
      color: '#0a4257',
      bumpMap: textures.waterBump,
      bumpScale: 0.35,
      roughness: 0.16,
      metalness: 0.55,
      emissive: '#041d29',
      emissiveIntensity: 0.25
    })
  );
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.35;
  scene.add(ocean);

  // Build Kerala Shaped Landmass from KERALA_LAND_POLYGON
  const landShape = new THREE.Shape();
  KERALA_LAND_POLYGON.forEach(([wx, wz], idx) => {
    const sy = -wz;
    if (idx === 0) landShape.moveTo(wx, sy);
    else landShape.lineTo(wx, sy);
  });

  // Coastal golden sand & Kerala laterite soil under-layer (slightly wider)
  const sandMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(landShape),
    new THREE.MeshStandardMaterial({
      color: '#d9b587',
      map: textures.lateriteSoil,
      normalMap: textures.terrainNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.92
    })
  );
  sandMesh.rotation.x = -Math.PI / 2;
  sandMesh.position.y = -0.14;
  sandMesh.scale.set(1.06, 1.02, 1);
  scene.add(sandMesh);

  // Lush Kerala Emerald Landmass with PBR grass texture + terrain normal map
  const keralaMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(landShape),
    new THREE.MeshStandardMaterial({
      color: '#d8f6d0',
      map: textures.grass,
      normalMap: textures.terrainNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.88
    })
  );
  keralaMesh.rotation.x = -Math.PI / 2;
  keralaMesh.position.y = -0.02;
  keralaMesh.receiveShadow = true;
  scene.add(keralaMesh);

  // Regional Feeder Roads connecting cleanly from the NH-66 Highway to East Districts
  const roadMat = new THREE.MeshStandardMaterial({
    color: '#d4d4d8',
    map: textures.road,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.2, 0.2),
    roughness: 0.82
  });
  buildRoadRibbon(scene, [[-28, -126], [18, -150]], 3.2, roadMat); // Kozhikode -> Wayanad
  buildRoadRibbon(scene, [[-34, -46], [32, -62]], 3.2, roadMat);  // Thrissur North -> Palakkad
  buildRoadRibbon(scene, [[-34, 68], [46, 48]], 3.2, roadMat);    // Kochi -> Munnar/Idukki
  buildRoadRibbon(scene, [[-20, 108], [26, 130]], 3.0, roadMat);  // Alappuzha -> Pathanamthitta
}

function buildRoadRibbon(scene, pts, width, mat) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    const seg = new THREE.Mesh(new THREE.PlaneGeometry(width, len + 1.5), mat);
    seg.rotation.x = -Math.PI / 2;
    seg.rotation.z = -angle;
    seg.position.set((x1 + x2) / 2, 0.015, (z1 + z2) / 2);
    seg.receiveShadow = true;
    scene.add(seg);

    // Subtle yellow center dashes
    const stripe = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, len),
      new THREE.MeshBasicMaterial({ color: '#d97706' })
    );
    stripe.rotation.x = -Math.PI / 2;
    stripe.rotation.z = -angle;
    stripe.position.set((x1 + x2) / 2, 0.02, (z1 + z2) / 2);
    scene.add(stripe);
  }
}

function buildCentralUlsavamGround(scene, textures) {
  // Main Temple Festival Courtyard (stone paving PBR texture + normal map)
  const yard = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 76),
    new THREE.MeshStandardMaterial({
      color: '#e2cbb8',
      map: textures.stonePaving,
      normalMap: textures.stoneNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.84
    })
  );
  yard.rotation.x = -Math.PI / 2;
  yard.position.set(0, 0.025, -2);
  yard.receiveShadow = true;
  scene.add(yard);

  // Central stone-paved promenade leading to Gopuram
  const path = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 62),
    new THREE.MeshStandardMaterial({
      color: '#f5e6d6',
      map: textures.stonePaving,
      normalMap: textures.stoneNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.8
    })
  );
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.04, 2);
  path.receiveShadow = true;
  scene.add(path);

  // Athapookkalam flower medallion in center plaza
  const pookkalamGroup = new THREE.Group();
  pookkalamGroup.position.set(0, 0.05, 8);
  [
    { r: 3.6, color: '#15803d' },
    { r: 2.9, color: '#f59e0b' },
    { r: 2.1, color: '#dc2626' },
    { r: 1.3, color: '#fde047' },
    { r: 0.6, color: '#fdf6e9' }
  ].forEach((ring, idx) => {
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(ring.r, 28),
      new THREE.MeshStandardMaterial({ color: ring.color, roughness: 0.8 })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = idx * 0.004;
    pookkalamGroup.add(mesh);
  });
  scene.add(pookkalamGroup);

  // Traditional Stepped Temple Pond (Kulam) in Thrissur courtyard
  const kulamGroup = new THREE.Group();
  kulamGroup.position.set(27, 0.03, 25);
  const stepOuter = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.35, 14),
    new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 })
  );
  stepOuter.position.y = 0.15;
  kulamGroup.add(stepOuter);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(13.2, 11.2),
    new THREE.MeshStandardMaterial({
      color: '#0e5b6b',
      bumpMap: textures.waterBump,
      bumpScale: 0.25,
      roughness: 0.14,
      metalness: 0.55,
      emissive: '#062c34',
      emissiveIntensity: 0.32
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.34;
  kulamGroup.add(water);
  scene.add(kulamGroup);
}

function buildTempleGopuram(scene, colliders, animatedFlames, { x = 0, z = -28, scale = 1, textures = null } = {}) {
  const gopuram = new THREE.Group();
  gopuram.position.set(x, 0, z);
  gopuram.scale.setScalar(scale);

  const wallMat = new THREE.MeshStandardMaterial({ color: '#f5ead6', roughness: 0.82 });
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#c28f68',
    map: textures ? textures.wood : null,
    bumpMap: textures ? textures.wood : null,
    bumpScale: 0.08,
    roughness: 0.78
  });
  const tileRoofMat = new THREE.MeshStandardMaterial({
    color: '#e0916d',
    map: textures ? textures.terracottaTile : null,
    bumpMap: textures ? textures.terracottaTile : null,
    bumpScale: 0.15,
    roughness: 0.68
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    metalness: 0.82,
    roughness: 0.25,
    emissive: '#92400e',
    emissiveIntensity: 0.25
  });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(22, 1.2, 8), new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.9 }));
  plinth.position.y = 0.6;
  plinth.castShadow = true;
  gopuram.add(plinth);

  [-6.2, 6.2].forEach((xOffset) => {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(7.2, 7.5, 6), wallMat);
    tower.position.set(xOffset, 4.9, 0);
    tower.castShadow = true;
    gopuram.add(tower);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.55, 6.2), new THREE.MeshStandardMaterial({ color: '#b91c1c' }));
    trim.position.set(xOffset, 3.6, 0);
    gopuram.add(trim);
  });

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.8, 5.5), woodMat);
  lintel.position.set(0, 7.2, 0);
  gopuram.add(lintel);

  const sanctumGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 5.4),
    new THREE.MeshBasicMaterial({ color: '#ff9e2c' })
  );
  sanctumGlow.position.set(0, 3.8, -1.8);
  gopuram.add(sanctumGlow);

  [
    { y: 9.4, w: 22, d: 8.6, h: 2.2 },
    { y: 12.1, w: 16, d: 6.4, h: 2.0 },
    { y: 14.4, w: 10, d: 4.4, h: 1.8 }
  ].forEach((tier) => {
    const roof = new THREE.Mesh(new THREE.ConeGeometry(tier.w * 0.64, tier.h, 4), tileRoofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, tier.d / tier.w);
    roof.position.set(0, tier.y, 0);
    gopuram.add(roof);

    const core = new THREE.Mesh(new THREE.BoxGeometry(tier.w * 0.62, 1.5, tier.d * 0.62), wallMat);
    core.position.set(0, tier.y + 0.8, 0);
    gopuram.add(core);
  });

  [-2.2, 0, 2.2].forEach((kx) => {
    const kalash = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.25, 10), goldMat);
    kalash.position.set(kx, 16.0, 0);
    gopuram.add(kalash);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), goldMat);
    orb.position.set(kx, 15.5, 0);
    gopuram.add(orb);
  });

  const gopuramLight = new THREE.PointLight('#ff9d2e', 3.4, 34, 1.4);
  gopuramLight.position.set(0, 5.2, 4.5);
  gopuram.add(gopuramLight);

  // Golden Kodimaram (Flagstaff)
  const kodiGroup = new THREE.Group();
  kodiGroup.position.set(0, 0, 10.5);
  const kodiBase = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.15, 1.2, 8), new THREE.MeshStandardMaterial({ color: '#57534e' }));
  kodiBase.position.y = 0.6;
  kodiGroup.add(kodiBase);
  const kodiPole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 13, 12), goldMat);
  kodiPole.position.y = 7.1;
  kodiGroup.add(kodiPole);
  const kodiTop = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12), goldMat);
  kodiTop.position.y = 13.8;
  kodiGroup.add(kodiTop);
  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.9, 0.08),
    new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#7f1d1d', emissiveIntensity: 0.4 })
  );
  flag.position.set(1.0, 12.6, 0);
  kodiGroup.add(flag);
  gopuram.add(kodiGroup);

  [-3.8, 3.8].forEach((lx, idx) => {
    const flame = createFlameNode(1.6, idx * 1.3, false, textures);
    flame.group.position.set(lx, 4.2, 3.2);
    gopuram.add(flame.group);
    animatedFlames.push(flame);
  });

  scene.add(gopuram);

  addCollider(colliders, x - 6.2 * scale, z, 3.8 * scale, 3.5 * scale);
  addCollider(colliders, x + 6.2 * scale, z, 3.8 * scale, 3.5 * scale);
  addCollider(colliders, x, z - 1.5 * scale, 4.0 * scale, 2.0 * scale);
  addCollider(colliders, x, z + 10.5 * scale, 1.3 * scale, 1.3 * scale);
}

function buildElephantsRow(scene, colliders, animatedElephants) {
  const positions = [
    { x: -7.5, z: -10.5, rotY: 0.14, parasolColor: '#dc2626', phase: 0 },
    { x: 0, z: -11.5, rotY: 0, parasolColor: '#f59e0b', phase: 1.7 },
    { x: 7.5, z: -10.5, rotY: -0.14, parasolColor: '#0f766e', phase: 3.1 }
  ];

  const nettiTex = createNettipattamTexture();
  const nettiMat = new THREE.MeshStandardMaterial({
    map: nettiTex,
    metalness: 0.7,
    roughness: 0.28,
    emissive: '#78350f',
    emissiveIntensity: 0.25
  });

  const hideMat = new THREE.MeshStandardMaterial({ color: '#27272c', roughness: 0.64, metalness: 0.08 });
  const tuskMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.35 });

  positions.forEach((cfg) => {
    const group = new THREE.Group();
    group.position.set(cfg.x, 0, cfg.z);
    group.rotation.y = cfg.rotY;

    const body = new THREE.Mesh(new THREE.SphereGeometry(1.75, 18, 14), hideMat);
    body.scale.set(0.92, 0.95, 1.35);
    body.position.set(0, 2.35, 0);
    body.castShadow = true;
    group.add(body);

    [
      [-0.8, 1.15],
      [0.8, 1.15],
      [-0.8, -1.15],
      [0.8, -1.15]
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 2.1, 10), hideMat);
      leg.position.set(lx, 1.05, lz);
      group.add(leg);
    });

    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.25, 2.6),
      new THREE.MeshStandardMaterial({ color: cfg.parasolColor, roughness: 0.6 })
    );
    blanket.position.set(0, 3.7, -0.1);
    group.add(blanket);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 2.95, 1.85);

    const head = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 14), hideMat);
    head.scale.set(0.95, 1.08, 0.95);
    headGroup.add(head);

    const nettipattam = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.95, 0.14), nettiMat);
    nettipattam.position.set(0, 0.2, 0.98);
    nettipattam.rotation.x = -0.12;
    headGroup.add(nettipattam);

    const earGeo = new THREE.BoxGeometry(0.14, 1.35, 1.05);
    const leftEar = new THREE.Mesh(earGeo, hideMat);
    leftEar.position.set(-1.1, 0.1, -0.1);
    leftEar.rotation.y = 0.25;
    headGroup.add(leftEar);

    const rightEar = new THREE.Mesh(earGeo, hideMat);
    rightEar.position.set(1.1, 0.1, -0.1);
    rightEar.rotation.y = -0.25;
    headGroup.add(rightEar);

    const trunkPivot = new THREE.Group();
    trunkPivot.position.set(0, -0.35, 0.92);
    const trunkUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.21, 1.05, 12), hideMat);
    trunkUpper.position.set(0, -0.45, 0.12);
    trunkUpper.rotation.x = -0.2;
    trunkPivot.add(trunkUpper);

    const trunkTip = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.12, 0.95, 10), hideMat);
    trunkTip.position.set(0, -1.25, 0.34);
    trunkTip.rotation.x = 0.28;
    trunkPivot.add(trunkTip);
    headGroup.add(trunkPivot);

    // Sculpted Elephant Forehead Domes (Kumbham) & Golden Leg Bells
    [-0.36, 0.36].forEach((kx) => {
      const kumbham = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), hideMat);
      kumbham.position.set(kx, 0.72, 0.15);
      headGroup.add(kumbham);
    });

    [-0.45, 0.45].forEach((tx) => {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.05, 8), tuskMat);
      tusk.position.set(tx, -0.45, 1.12);
      tusk.rotation.x = Math.PI * 0.62;
      headGroup.add(tusk);
    });

    group.add(headGroup);

    const parasol = new THREE.Group();
    parasol.position.set(0, 3.8, -0.1);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 3.2, 8),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.7 })
    );
    pole.position.y = 1.6;
    parasol.add(pole);

    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(1.55, 0.7, 14),
      new THREE.MeshStandardMaterial({ color: cfg.parasolColor, roughness: 0.5 })
    );
    canopy.position.y = 3.1;
    parasol.add(canopy);

    const fringe = new THREE.Mesh(
      new THREE.CylinderGeometry(1.56, 1.56, 0.22, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: '#fde047', side: THREE.DoubleSide, emissive: '#b45309', emissiveIntensity: 0.3 })
    );
    fringe.position.y = 2.66;
    parasol.add(fringe);

    group.add(parasol);

    const elLight = new THREE.PointLight('#ffcf70', 1.4, 10, 1.5);
    elLight.position.set(0, 2.5, 3.4);
    group.add(elLight);

    scene.add(group);
    addCollider(colliders, cfg.x, cfg.z, 1.8, 2.2);

    animatedElephants.push({
      headGroup,
      trunk: trunkPivot,
      leftEar,
      rightEar,
      parasol,
      phase: cfg.phase
    });
  });
}

function createNettipattamTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(0, 0, 256, 384);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 236, 364);

  for (let row = 0; row < 6; row++) {
    const y = 52 + row * 54;
    const count = row < 2 ? 4 : 3;
    for (let col = 0; col < count; col++) {
      const x = (256 / (count + 1)) * (col + 1);
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      const grad = ctx.createRadialGradient(x - 4, y - 4, 2, x, y, 16);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.65, '#f59e0b');
      grad.addColorStop(1, '#92400e');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildChendaMelamStage(scene, colliders, animatedDrummers, beatRings, animatedFlames, textures) {
  const stage = new THREE.Group();
  stage.position.set(-20, 0, -4);
  stage.rotation.y = Math.PI * 0.42;

  const platform = new THREE.Mesh(
    new THREE.BoxGeometry(11.5, 1.0, 7.5),
    new THREE.MeshStandardMaterial({
      color: '#b88563',
      map: textures ? textures.wood : null,
      bumpMap: textures ? textures.wood : null,
      bumpScale: 0.08,
      roughness: 0.8
    })
  );
  platform.position.y = 0.5;
  stage.add(platform);

  const skirt = new THREE.Mesh(
    new THREE.BoxGeometry(11.7, 0.6, 7.7),
    new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.7 })
  );
  skirt.position.y = 0.35;
  stage.add(skirt);

  const pillarMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.6 });
  [
    [-5.2, -3.2],
    [5.2, -3.2],
    [-5.2, 3.2],
    [5.2, 3.2]
  ].forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 5.2, 10), pillarMat);
    pillar.position.set(px, 3.6, pz);
    stage.add(pillar);
  });

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(12.2, 0.35, 8.2),
    new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.65 })
  );
  canopy.position.set(0, 6.2, 0);
  stage.add(canopy);

  const stageLight = new THREE.PointLight('#ffb74d', 3.2, 24, 1.4);
  stageLight.position.set(0, 5.2, 2.2);
  stage.add(stageLight);

  [-3.6, -1.2, 1.2, 3.6].forEach((dx, idx) => {
    const performer = new THREE.Group();
    performer.position.set(dx, 1.0, 0.5);
    const torso = new THREE.Group();
    torso.position.y = 0.95;

    const mundu = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 0.95, 10),
      new THREE.MeshStandardMaterial({ color: '#fdf6e9', roughness: 0.8 })
    );
    mundu.position.y = 0.48;
    performer.add(mundu);

    const chest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.22, 0.72, 10),
      new THREE.MeshStandardMaterial({ color: '#a86b43', roughness: 0.8 })
    );
    chest.position.y = 0.36;
    torso.add(chest);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#a86b43', roughness: 0.8 })
    );
    head.position.y = 0.92;
    torso.add(head);

    const chenda = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.65, 12),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.6 })
    );
    chenda.rotation.z = Math.PI * 0.35;
    chenda.position.set(0, 0.28, 0.35);
    torso.add(chenda);

    const armGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.52, 8);
    const armMat = new THREE.MeshStandardMaterial({ color: '#a86b43' });
    const leftArm = new THREE.Mesh(armGeo, armMat);
    leftArm.position.set(-0.28, 0.45, 0.22);
    torso.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, armMat);
    rightArm.position.set(0.28, 0.45, 0.22);
    torso.add(rightArm);

    performer.add(torso);
    stage.add(performer);
    animatedDrummers.push({ torso, leftArm, rightArm, phase: idx * 0.8 });
  });

  const ringGeo = new THREE.RingGeometry(1.5, 1.85, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#fbbf24',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.35
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.set(0, 0.08, 5.2);
  stage.add(ringMesh);
  beatRings.push({ mesh: ringMesh, mat: ringMat });

  const flame = createFlameNode(1.8, 0.5, false, textures);
  flame.group.position.set(0, 1.0, 3.3);
  stage.add(flame.group);
  animatedFlames.push(flame);

  scene.add(stage);
  addCollider(colliders, -20, -4, 5.2, 5.6);
}

function buildPettiKadaStalls(scene, colliders, animatedFlames, textures) {
  const stalls = [
    { x: 18, z: -2, rotY: -Math.PI * 0.5, roof: '#dc2626', title: 'KOZHIKODAN HALWA', accent: '#fde047' },
    { x: 18, z: 6, rotY: -Math.PI * 0.5, roof: '#0d9488', title: 'VALA & BANGLES', accent: '#f472b6' },
    { x: -16, z: 14, rotY: Math.PI * 0.35, roof: '#7c3aed', title: 'CHAYA & PAZHAM PORI', accent: '#fbbf24' },
    { x: 16, z: -12, rotY: -Math.PI * 0.45, roof: '#ea580c', title: 'TOYS & BALLOONS', accent: '#38bdf8', balloons: true }
  ];

  stalls.forEach((st, idx) => {
    const group = new THREE.Group();
    group.position.set(st.x, 0, st.z);
    group.rotation.y = st.rotY;

    const woodMat = new THREE.MeshStandardMaterial({
      color: '#a8744d',
      map: textures ? textures.wood : null,
      roughness: 0.82
    });
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.1, 2.2), woodMat);
    counter.position.set(0, 0.55, 0);
    group.add(counter);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.8, 0.25), woodMat);
    backWall.position.set(0, 1.4, -1.0);
    group.add(backWall);

    [-2.0, 2.0].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.0, 8), woodMat);
      post.position.set(px, 1.5, 0.9);
      group.add(post);
    });

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.22, 2.9),
      new THREE.MeshStandardMaterial({ color: st.roof, roughness: 0.6 })
    );
    awning.position.set(0, 3.0, 0.15);
    awning.rotation.x = 0.12;
    group.add(awning);

    const signTex = createSignTexture(st.title, st.accent);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.72), new THREE.MeshBasicMaterial({ map: signTex }));
    sign.position.set(0, 2.65, 1.38);
    group.add(sign);

    for (let j = -1.4; j <= 1.4; j += 0.7) {
      const item = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.18, 0.35, 10),
        new THREE.MeshStandardMaterial({ color: st.accent, roughness: 0.35 })
      );
      item.position.set(j, 1.28, 0.4);
      group.add(item);
    }

    if (st.balloons) {
      ['#ef4444', '#facc15', '#38bdf8', '#a855f7', '#22c55e'].forEach((col, bi) => {
        const balloon = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 12, 12),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.25 })
        );
        balloon.position.set(-1.2 + bi * 0.6, 3.8 + (bi % 2) * 0.4, 0.9);
        group.add(balloon);
      });
    }

    const stallLight = new THREE.PointLight('#ffd180', 1.7, 13, 1.5);
    stallLight.position.set(0, 2.5, 1.1);
    group.add(stallLight);

    const flame = createFlameNode(0.9, idx * 2.1);
    flame.group.position.set(1.6, 1.1, 0.8);
    group.add(flame.group);
    animatedFlames.push(flame);

    scene.add(group);
    addCollider(colliders, st.x, st.z, 2.4, 2.4);
  });
}

function createSignTexture(text, fg, sub = '') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = sub ? 144 : 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1f1008';
  ctx.fillRect(0, 0, 512, canvas.height);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, canvas.height - 8);
  ctx.fillStyle = fg;
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, sub ? 52 : 49);
  if (sub) {
    ctx.fillStyle = '#fdf6e9';
    ctx.font = '22px sans-serif';
    ctx.fillText(sub, 256, 104);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildFestivalLights(scene, animatedFlames, twinklingBulbs, textures) {
  const brassMat = new THREE.MeshStandardMaterial({ color: '#e5a93c', metalness: 0.86, roughness: 0.22 });
  [
    [-5.5, 16],
    [5.5, 16],
    [-5.5, 4],
    [5.5, 4],
    [-5.5, -6],
    [5.5, -6]
  ].forEach(([lx, lz], idx) => {
    const vilakku = new THREE.Group();
    vilakku.position.set(lx, 0, lz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.45, 0.25, 12), brassMat);
    base.position.y = 0.125;
    vilakku.add(base);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.35, 10), brassMat);
    stem.position.y = 0.9;
    vilakku.add(stem);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.14, 0.22, 12), brassMat);
    bowl.position.y = 1.62;
    vilakku.add(bowl);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.4, 8), brassMat);
    spire.position.y = 1.92;
    vilakku.add(spire);

    const flame = createFlameNode(1.3, idx * 0.9, true, textures);
    flame.group.position.set(0, 1.78, 0.28);
    vilakku.add(flame.group);
    animatedFlames.push(flame);
    scene.add(vilakku);
  });

  const poleMat = new THREE.MeshStandardMaterial({ color: '#442815', roughness: 0.9 });
  [
    [-12, 24],
    [12, 24],
    [-12, 10],
    [12, 10],
    [-12, -4],
    [12, -4],
    [-12, -18],
    [12, -18]
  ].forEach(([px, pz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 6.2, 8), poleMat);
    pole.position.set(px, 3.1, pz);
    scene.add(pole);
  });

  const bulbColors = ['#fde047', '#fb7185', '#34d399', '#60a5fa', '#fb923c'];
  const bulbGeo = new THREE.SphereGeometry(0.16, 8, 8);
  [
    [[-12, 6, 24], [12, 6, 24]],
    [[-12, 6, 10], [12, 6, 10]],
    [[-12, 6, -4], [12, 6, -4]],
    [[-12, 6, -18], [12, 6, -18]],
    [[-12, 6, 24], [-12, 6, 10]],
    [[-12, 6, 10], [-12, 6, -4]],
    [[12, 6, 24], [12, 6, 10]],
    [[12, 6, 10], [12, 6, -4]]
  ].forEach(([start, end], sIdx) => {
    const numBulbs = 13;
    const points = [];
    for (let i = 0; i <= numBulbs; i++) {
      const t = i / numBulbs;
      const x = THREE.MathUtils.lerp(start[0], end[0], t);
      const z = THREE.MathUtils.lerp(start[2], end[2], t);
      const sag = Math.sin(t * Math.PI) * 1.15;
      const y = THREE.MathUtils.lerp(start[1], end[1], t) - sag;
      points.push(new THREE.Vector3(x, y, z));

      if (i > 0 && i < numBulbs) {
        const col = bulbColors[(i + sIdx) % bulbColors.length];
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 1.2,
          roughness: 0.2
        });
        const bulb = new THREE.Mesh(bulbGeo, mat);
        bulb.position.set(x, y, z);
        scene.add(bulb);
        twinklingBulbs.push({ mat, phase: i * 0.65 + sIdx });
      }
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: '#292524' })));
  });
}

function createFlameNode(intensity = 1.2, phase = 0, withLight = false, textures = null) {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 8), new THREE.MeshBasicMaterial({ color: '#ffcf54' }));
  mesh.position.y = 0.14;
  group.add(mesh);

  let halo = null;
  if (textures && textures.glowSprite) {
    halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: '#ff9d2e',
        transparent: true,
        opacity: 0.75,
        depthWrite: false
      })
    );
    halo.position.y = 0.2;
    halo.scale.set(1.15, 1.15, 1);
    group.add(halo);
  }

  let light = null;
  if (withLight) {
    light = new THREE.PointLight('#ff9e2c', intensity, 13, 1.5);
    light.position.y = 0.25;
    group.add(light);
  }
  return { group, mesh, halo, light, baseIntensity: intensity, phase };
}

// ------------------------------------------------------------
// Regional Landmarks Across Full Kerala
// ------------------------------------------------------------
function buildBekalFortKasaragod(scene, colliders, animatedFlames) {
  const fort = new THREE.Group();
  fort.position.set(-56, 0, -212);
  const lateriteMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.9 });

  const bastion = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.5, 6.2, 16), lateriteMat);
  bastion.position.y = 3.1;
  fort.add(bastion);

  const parapet = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 8.8, 1.2, 16, 1, true), lateriteMat);
  parapet.position.y = 6.6;
  fort.add(parapet);

  const watchTower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 9.5, 12), lateriteMat);
  watchTower.position.set(-3, 4.75, -2);
  fort.add(watchTower);

  const flame = createFlameNode(2.0, 0.4, true);
  flame.group.position.set(-3, 9.6, -2);
  fort.add(flame.group);
  animatedFlames.push(flame);

  scene.add(fort);
  addCollider(colliders, -56, -212, 8.8, 8.8);
}

function buildKannurTheyyamKavu(scene, colliders, animatedFlames) {
  const kavu = new THREE.Group();
  kavu.position.set(-44, 0, -172);

  const shrine = new THREE.Mesh(
    new THREE.BoxGeometry(7, 3.8, 5.5),
    new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.78 })
  );
  shrine.position.y = 1.9;
  kavu.add(shrine);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(5.8, 2.6, 4),
    new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.8 })
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 5.1;
  kavu.add(roof);

  // Towering Crimson & Gold Theyyam Mudi (Ceremonial Crown) sculpture
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 2.2, 5.8, 12),
    new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#7f1d1d', emissiveIntensity: 0.35 })
  );
  crown.position.set(0, 3.2, 4.2);
  kavu.add(crown);

  const flame = createFlameNode(2.2, 1.2, true);
  flame.group.position.set(0, 1.4, 5.5);
  kavu.add(flame.group);
  animatedFlames.push(flame);

  scene.add(kavu);
  addCollider(colliders, -44, -172, 4.0, 4.0);
}

function buildWesternGhatsHills(scene, colliders, textures) {
  const hillMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.92 });
  const mistTeaMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.85 });

  // Wayanad Peaks (x=24..54, z=-165..-135)
  [
    [32, -162, 14, 16],
    [46, -150, 16, 20],
    [28, -140, 11, 12]
  ].forEach(([hx, hz, r, h]) => {
    const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), hillMat);
    peak.position.set(hx, h / 2 - 0.5, hz);
    scene.add(peak);
    addCollider(colliders, hx, hz, r * 0.55, r * 0.55);
  });

  // Idukki / Munnar Tea Hills & Realistic Waterfall (x=54..85, z=25..78)
  [
    [66, 36, 15, 19],
    [76, 56, 17, 24],
    [62, 72, 13, 16]
  ].forEach(([hx, hz, r, h], idx) => {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), idx === 1 ? mistTeaMat : hillMat);
    hill.position.set(hx, h / 2 - 0.5, hz);
    scene.add(hill);
    addCollider(colliders, hx, hz, r * 0.55, r * 0.55);
  });

  const waterfallRig = buildRealisticWaterfall(scene, colliders, textures, { x: 58, z: 46 });

  // Pathanamthitta / Sabarimala Forest Hills (x=36..62, z=120..155)
  [
    [46, 132, 14, 17],
    [54, 148, 12, 14]
  ].forEach(([hx, hz, r, h]) => {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), hillMat);
    hill.position.set(hx, h / 2 - 0.5, hz);
    scene.add(hill);
    addCollider(colliders, hx, hz, r * 0.55, r * 0.55);
  });

  return waterfallRig;
}

function buildRealisticWaterfall(scene, colliders, textures, { x = 58, z = 46 } = {}) {
  const wf = new THREE.Group();
  wf.position.set(x, 0, z);
  // Rotate so waterfall faces West (-X) toward the Munnar trail & player
  wf.rotation.y = -Math.PI * 0.5;

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#3f3f46',
    roughness: 0.72,
    metalness: 0.12
  });
  const mossRockMat = new THREE.MeshStandardMaterial({
    color: '#2d4a2b',
    roughness: 0.88
  });

  // 1. Rugged Multi-Tier Granite Cliff Backing & Framing Boulders
  const mainCliff = new THREE.Mesh(new THREE.BoxGeometry(11, 16.5, 4.5), rockMat);
  mainCliff.position.set(0, 8.2, -2.5);
  mainCliff.castShadow = true;
  mainCliff.receiveShadow = true;
  wf.add(mainCliff);

  // Side rock buttresses
  [
    [-4.8, 6.2, -0.5, 3.2, 12.5, 3.6],
    [4.8, 5.8, -0.5, 3.2, 11.8, 3.6],
    [-3.2, 1.8, 1.4, 2.6, 3.8, 2.8],
    [3.3, 1.5, 1.6, 2.5, 3.2, 2.6],
    [0.2, 7.6, 0.2, 3.8, 1.8, 2.4] // Middle splitting rock ledge
  ].forEach(([rx, ry, rz, w, h, d], idx) => {
    const boulder = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.65, 1),
      idx % 2 === 0 ? rockMat : mossRockMat
    );
    boulder.scale.set(w, h, d);
    boulder.position.set(rx, ry, rz);
    boulder.castShadow = true;
    wf.add(boulder);
  });

  // 2. Curved Parabolic Cascade Geometry (Upper lip arches out over cliff)
  const buildParabolicCascadeGeo = (width, topY, botY, forwardOut) => {
    const rows = 14;
    const cols = 6;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let r = 0; r <= rows; r++) {
      const v = r / rows; // 0 = top lip, 1 = splash base
      const y = THREE.MathUtils.lerp(topY, botY, v);
      // Water shoots forward parabolically from cliff then plunges down
      const zCurve = Math.sin(v * Math.PI * 0.58) * forwardOut + Math.sin(v * Math.PI) * 0.45;
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const px = (u - 0.5) * width;
        const waveZ = Math.sin(u * Math.PI * 3) * 0.14;
        positions.push(px, y, zCurve + waveZ);
        uvs.push(u, 1 - v);
      }
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c;
        const b = a + 1;
        const cIdx = a + (cols + 1);
        const dIdx = cIdx + 1;
        indices.push(a, cIdx, b, b, cIdx, dIdx);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  // Clone textures so waterfall has independent UV scroll speed
  const waterTex1 = textures.waterfall.clone();
  waterTex1.needsUpdate = true;
  waterTex1.wrapS = THREE.RepeatWrapping;
  waterTex1.wrapT = THREE.RepeatWrapping;

  const waterTex2 = textures.waterfallFoam.clone();
  waterTex2.needsUpdate = true;
  waterTex2.wrapS = THREE.RepeatWrapping;
  waterTex2.wrapT = THREE.RepeatWrapping;

  // Primary translucent turquoise-white cascade
  const cascadeGeo1 = buildParabolicCascadeGeo(5.8, 15.6, 0.15, 2.6);
  const cascadeMat1 = new THREE.MeshStandardMaterial({
    map: waterTex1,
    transparent: true,
    opacity: 0.9,
    roughness: 0.18,
    metalness: 0.15,
    emissive: '#38bdf8',
    emissiveIntensity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const cascadeMesh1 = new THREE.Mesh(cascadeGeo1, cascadeMat1);
  cascadeMesh1.position.z = -0.35;
  wf.add(cascadeMesh1);

  // Secondary frothy white foam veil slightly in front
  const cascadeGeo2 = buildParabolicCascadeGeo(5.2, 15.6, 0.15, 2.95);
  const cascadeMat2 = new THREE.MeshBasicMaterial({
    map: waterTex2,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const cascadeMesh2 = new THREE.Mesh(cascadeGeo2, cascadeMat2);
  cascadeMesh2.position.z = -0.2;
  wf.add(cascadeMesh2);

  // 3. Turquoise Plunge Lagoon & Flowing River Stream
  const poolMat = new THREE.MeshStandardMaterial({
    color: '#0e7490',
    bumpMap: textures.waterBump,
    bumpScale: 0.3,
    roughness: 0.12,
    metalness: 0.55,
    emissive: '#083344',
    emissiveIntensity: 0.32
  });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(9.2, 28), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.08, 4.6);
  wf.add(pool);

  // River rocks ringing the plunge lagoon
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if (Math.sin(a) < -0.5) continue; // Keep cliff side open
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65 + (i % 3) * 0.28, 0), i % 2 === 0 ? rockMat : mossRockMat);
    rock.scale.set(1.4, 0.65, 1.1);
    rock.position.set(Math.cos(a) * 8.8, 0.25, 4.6 + Math.sin(a) * 8.4);
    wf.add(rock);
  }

  // 3 Expanding White Foam Splash Rings in the Plunge Pool
  const splashRings = [];
  for (let r = 0; r < 3; r++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const rMesh = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.55, 24), rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(0, 0.14, 2.6);
    wf.add(rMesh);
    splashRings.push({ mesh: rMesh, mat: rMat, phase: r / 3 });
  }

  // 4. Rising & Falling Mist Spray Particles (220 droplets) + Soft Mist Sprites
  const sprayCount = 220;
  const sprayPos = new Float32Array(sprayCount * 3);
  const spraySeeds = [];
  for (let i = 0; i < sprayCount; i++) {
    spraySeeds.push({
      x: (Math.random() - 0.5) * 6.2,
      phase: Math.random(),
      speed: 0.55 + Math.random() * 0.65,
      spreadZ: 1.8 + Math.random() * 3.8,
      maxH: 2.2 + Math.random() * 4.5
    });
  }
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  const sprayMat = new THREE.PointsMaterial({
    color: '#e0f2fe',
    size: 0.42,
    transparent: true,
    opacity: 0.78,
    depthWrite: false
  });
  const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
  wf.add(sprayPoints);

  // Soft billowing mist cloud sprites at waterfall base
  const mistSprites = [];
  if (textures && textures.glowSprite) {
    [-2.0, 0, 2.0].forEach((mx, idx) => {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: '#e0f2fe',
          transparent: true,
          opacity: 0.42,
          depthWrite: false
        })
      );
      sp.position.set(mx, 1.4, 2.8);
      sp.scale.set(5.5, 4.0, 1);
      wf.add(sp);
      mistSprites.push({ sp, phase: idx * 1.4 });
    });
  }

  scene.add(wf);
  addCollider(colliders, x + 1.5, z, 3.5, 5.5);

  function update(time, delta) {
    // Scroll water & foam downward continuously
    waterTex1.offset.y = (waterTex1.offset.y + delta * 1.55) % 1;
    waterTex2.offset.y = (waterTex2.offset.y + delta * 2.25) % 1;
    waterTex2.offset.x = Math.sin(time * 0.9) * 0.04;

    // Expand & fade splash rings on pool surface
    splashRings.forEach((ring) => {
      const t = (time * 0.65 + ring.phase) % 1;
      const sc = 0.8 + t * 2.6;
      ring.mesh.scale.set(sc, sc, 1);
      ring.mat.opacity = (1 - t) * 0.68;
    });

    // Animate billowing mist/water spray particles
    const posAttr = sprayGeo.attributes.position;
    for (let i = 0; i < sprayCount; i++) {
      const s = spraySeeds[i];
      const t = (time * s.speed + s.phase) % 1;
      const py = 0.25 + Math.sin(t * Math.PI) * s.maxH;
      const pz = s.spreadZ + t * 2.2;
      const px = s.x + Math.sin(time * 2 + i) * 0.25;
      posAttr.setXYZ(i, px, py, pz);
    }
    posAttr.needsUpdate = true;

    mistSprites.forEach((m) => {
      const pulse = 1 + Math.sin(time * 1.5 + m.phase) * 0.14;
      m.sp.scale.set(5.5 * pulse, 4.0 * pulse, 1);
    });
  }

  return { update };
}

function buildPalakkadFortAndPaddy(scene, colliders) {
  const fort = new THREE.Group();
  fort.position.set(38, 0, -62);
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.88 });

  const wall = new THREE.Mesh(new THREE.BoxGeometry(12, 4.2, 10), stoneMat);
  wall.position.y = 2.1;
  fort.add(wall);

  // Emerald Paddy Fields next to Palakkad
  const paddy = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 18),
    new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.9 })
  );
  paddy.rotation.x = -Math.PI / 2;
  paddy.position.set(-14, 0.04, 12);
  fort.add(paddy);

  scene.add(fort);
  addCollider(colliders, 38, -62, 6.2, 5.2);
}

function buildKozhikodeBeach(scene, colliders, animatedFlames) {
  const group = new THREE.Group();
  group.position.set(-44, 0, -126);

  // Old Sea Pier pillars stretching into the Arabian Sea
  const pierMat = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 1.4), pierMat);
    pillar.position.set(-8 - i * 4.5, 0.8, 0);
    group.add(pillar);
  }

  // Kozhikode Halwa Pavilion
  const stall = new THREE.Mesh(
    new THREE.BoxGeometry(5, 2.6, 3.2),
    new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.8 })
  );
  stall.position.set(4, 1.3, 0);
  group.add(stall);

  const flame = createFlameNode(1.6, 2.2, true);
  flame.group.position.set(4, 2.8, 1.7);
  group.add(flame.group);
  animatedFlames.push(flame);

  scene.add(group);
  addCollider(colliders, -40, -126, 2.8, 2.0);
}

function buildKochiChineseNets(scene, colliders, animatedFlames) {
  const kochi = new THREE.Group();
  kochi.position.set(-54, 0, 36);

  const woodMat = new THREE.MeshStandardMaterial({ color: '#5c3317', roughness: 0.85 });
  const netMat = new THREE.MeshBasicMaterial({ color: '#cbd5e1', wireframe: true, transparent: true, opacity: 0.65 });

  // 2 iconic Cheena Vala cantilevered nets overhanging Arabian Sea
  [-7, 7].forEach((nz) => {
    const netRig = new THREE.Group();
    netRig.position.set(-2, 0, nz);

    const poleA = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 9.5, 8), woodMat);
    poleA.position.set(-2.5, 4.2, 0);
    poleA.rotation.z = 0.58;
    netRig.add(poleA);

    const poleB = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 7.5, 8), woodMat);
    poleB.position.set(2.0, 3.0, 0);
    poleB.rotation.z = -0.45;
    netRig.add(poleB);

    const netMesh = new THREE.Mesh(new THREE.ConeGeometry(4.5, 3.2, 4), netMat);
    netMesh.position.set(-6.5, 2.4, 0);
    netMesh.rotation.x = Math.PI;
    netRig.add(netMesh);

    kochi.add(netRig);
  });

  const flame = createFlameNode(1.8, 0.7, true);
  flame.group.position.set(4, 1.6, 0);
  kochi.add(flame.group);
  animatedFlames.push(flame);

  scene.add(kochi);
  addCollider(colliders, -56, 36, 3.5, 10);
}

function buildAlappuzhaBackwaters(scene, colliders, bobbingBoats) {
  const alappuzha = new THREE.Group();
  alappuzha.position.set(-46, 0, 108);

  // Inland Kayal Lagoon
  const kayal = new THREE.Mesh(
    new THREE.CircleGeometry(20, 28),
    new THREE.MeshStandardMaterial({ color: '#0e7490', roughness: 0.2, metalness: 0.4 })
  );
  kayal.rotation.x = -Math.PI / 2;
  kayal.position.y = 0.04;
  alappuzha.add(kayal);

  // Kettuvallam (Kerala Houseboat)
  const houseboat = new THREE.Group();
  houseboat.position.set(-4, 0.2, -3);

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.9, 8.5),
    new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.85 })
  );
  houseboat.add(hull);

  const bambooRoof = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.5, 5.8, 12, 1, false, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#d6b27c', roughness: 0.8, side: THREE.DoubleSide })
  );
  bambooRoof.rotation.z = Math.PI / 2;
  bambooRoof.rotation.y = Math.PI / 2;
  bambooRoof.position.y = 0.55;
  houseboat.add(bambooRoof);

  alappuzha.add(houseboat);
  bobbingBoats.push({ mesh: houseboat, baseY: 0.25, phase: 0.3 });

  // Chundan Vallam (Snake Boat)
  const snakeBoat = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.45, 12),
    new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.7 })
  );
  snakeBoat.position.set(6, 0.2, 4);
  snakeBoat.rotation.y = 0.35;
  alappuzha.add(snakeBoat);
  bobbingBoats.push({ mesh: snakeBoat, baseY: 0.2, phase: 1.9 });

  scene.add(alappuzha);
  addCollider(colliders, -50, 105, 2.5, 4.5);
}

function buildTrivandrumAndKovalam(scene, colliders, animatedFlames, onBeamReady) {
  // Southern Temple Gopuram at Thiruvananthapuram
  buildTempleGopuram(scene, colliders, animatedFlames, { x: 10, z: 218, scale: 0.78 });

  // Kovalam Striped Lighthouse on coastal cliff
  const lh = new THREE.Group();
  lh.position.set(-16, 0, 218);

  const cliff = new THREE.Mesh(
    new THREE.CylinderGeometry(5.5, 7, 3.2, 10),
    new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.92 })
  );
  cliff.position.y = 1.6;
  lh.add(cliff);

  for (let s = 0; s < 5; s++) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7 - s * 0.14, 1.85 - s * 0.14, 2.4, 12),
      new THREE.MeshStandardMaterial({ color: s % 2 === 0 ? '#dc2626' : '#f8fafc', roughness: 0.5 })
    );
    band.position.y = 4.2 + s * 2.4;
    lh.add(band);
  }

  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.1, 1.6, 12),
    new THREE.MeshBasicMaterial({ color: '#fef08a' })
  );
  lantern.position.y = 16.0;
  lh.add(lantern);

  // Rotating Lighthouse Beam
  const beamPivot = new THREE.Group();
  beamPivot.position.y = 16.0;
  const beamCone = new THREE.Mesh(
    new THREE.ConeGeometry(4.5, 26, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.16, side: THREE.DoubleSide })
  );
  beamCone.rotation.z = Math.PI / 2;
  beamCone.position.x = 13;
  beamPivot.add(beamCone);
  lh.add(beamPivot);
  onBeamReady(beamPivot);

  scene.add(lh);
  addCollider(colliders, -16, 218, 5.5, 5.5);
}

function buildDistrictMilestones(scene) {
  const postMat = new THREE.MeshStandardMaterial({ color: '#442815', roughness: 0.85 });
  KERALA_DISTRICTS.forEach((d) => {
    if (d.id === 'thrissur') return; // Center plaza already has signs
    const board = new THREE.Group();
    board.position.set(d.spawnX + 4.5, 0, d.spawnZ - 3.5);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.8, 8), postMat);
    post.position.y = 1.4;
    board.add(post);

    const tex = createSignTexture(d.name.toUpperCase(), d.color, d.landmark);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.35, 0.14), new THREE.MeshBasicMaterial({ map: tex }));
    panel.position.y = 2.85;
    board.add(panel);

    scene.add(board);
  });
}

function createCoconutFrondGeometry() {
  // Build a single feathered, arched coconut palm frond extending along +X (length ~4.7m)
  const positions = [];
  const normals = [];
  const uvs = [];
  const segs = 12;
  const len = 4.7;

  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz, ua, va, ub, vb, uc, vc) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uvs.push(ua, va, ub, vb, uc, vc);
  };

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const x0 = t0 * len;
    const x1 = t1 * len;
    // Graceful upward arch then tropical droop at tip
    const y0 = Math.sin(t0 * Math.PI * 0.78) * 0.95 - t0 * t0 * 1.45;
    const y1 = Math.sin(t1 * Math.PI * 0.78) * 0.95 - t1 * t1 * 1.45;
    const w0 = Math.sin(t0 * Math.PI) * 0.92 + 0.08;
    const w1 = Math.sin(t1 * Math.PI) * 0.92 + 0.06;
    const droop0 = w0 * 0.42;
    const droop1 = w1 * 0.42;

    // Central spine ribs (left & right pitched leaflets)
    pushTri(x0, y0, 0, x1, y1, 0, x1, y1 - droop1, w1, t0, 0.5, t1, 0.5, t1, 1);
    pushTri(x0, y0, 0, x1, y1 - droop1, w1, x0, y0 - droop0, w0, t0, 0.5, t1, 1, t0, 1);

    pushTri(x0, y0, 0, x1, y1 - droop1, -w1, x1, y1, 0, t0, 0.5, t1, 0, t1, 0.5);
    pushTri(x0, y0, 0, x0, y0 - droop0, -w0, x1, y1 - droop1, -w1, t0, 0.5, t0, 0, t1, 0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

function createCurvedPalmTrunkGeo(leanX) {
  const geo = new THREE.CylinderGeometry(0.18, 0.42, 9.6, 8, 12);
  geo.translate(0, 4.8, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = y / 9.6;
    const bend = Math.sin(t * Math.PI * 0.65) * leanX * 0.95;
    pos.setX(i, pos.getX(i) + bend);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildCoconutPalms(scene, colliders, swayingPalms, textures, windUniform) {
  const palmSpots = [
    [-26, -24], [-28, 12], [-26, 28], [26, -24], [28, 10], [-14, 34], [14, 34],
    [-46, -190], [-44, -145], [-20, -100], [-44, -64], [-44, 12], [-44, 78],
    [-28, 146], [-22, 185], [14, -172], [22, -105], [26, -35], [32, 12],
    [28, 82], [18, 154], [16, 198]
  ];

  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#9c7355',
    map: textures ? textures.wood : null,
    roughness: 0.9
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#1e713c',
    roughness: 0.64,
    side: THREE.DoubleSide
  });
  // GPU vertex wind-sway shader on coconut fronds
  leafMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float frondReach = max(0.0, position.x) * 0.22;
        float swayWave = sin(uWindTime * 1.9 + position.x * 1.15 + position.z * 0.9);
        transformed.y += swayWave * frondReach * frondReach * 0.55;
        transformed.z += cos(uWindTime * 1.45 + position.x * 0.8) * frondReach * 0.16;`
      );
  };

  const nutMat = new THREE.MeshStandardMaterial({ color: '#3f6212', roughness: 0.58 });
  const nutGeo = new THREE.SphereGeometry(0.22, 8, 8);
  const trunkGeoA = createCurvedPalmTrunkGeo(0.75);
  const trunkGeoB = createCurvedPalmTrunkGeo(-0.75);
  const frondGeo = createCoconutFrondGeometry();

  palmSpots.forEach(([px, pz], idx) => {
    const palm = new THREE.Group();
    palm.position.set(px, 0, pz);
    palm.rotation.y = (idx * 1.37) % (Math.PI * 2);
    const leanSign = idx % 2 === 0 ? 1 : -1;

    const trunk = new THREE.Mesh(leanSign > 0 ? trunkGeoA : trunkGeoB, trunkMat);
    trunk.castShadow = true;
    palm.add(trunk);

    const crown = new THREE.Group();
    crown.position.set(Math.sin(Math.PI * 0.65) * leanSign * 0.75 * 0.95, 9.5, 0);

    // Cluster of green coconuts beneath fronds
    for (let c = 0; c < 4; c++) {
      const ca = (c / 4) * Math.PI * 2;
      const nut = new THREE.Mesh(nutGeo, nutMat);
      nut.position.set(Math.cos(ca) * 0.32, -0.32, Math.sin(ca) * 0.32);
      crown.add(nut);
    }

    // 9 drooping feathered coconut fronds arranged in two staggered tiers
    for (let f = 0; f < 9; f++) {
      const angle = (f / 9) * Math.PI * 2 + (f % 2) * 0.12;
      const frond = new THREE.Mesh(frondGeo, leafMat);
      frond.rotation.y = angle;
      frond.rotation.z = f % 2 === 0 ? 0.14 : -0.05;
      frond.castShadow = true;
      crown.add(frond);
    }
    palm.add(crown);
    scene.add(palm);
    addCollider(colliders, px, pz, 0.7, 0.7);
    swayingPalms.push({ crown, phase: idx * 1.1 });
  });
}

function buildSponsorHoardings(scene, colliders) {
  const frameMat = new THREE.MeshStandardMaterial({ color: '#3f2210', roughness: 0.85 });

  SPONSOR_BILLBOARDS.forEach((ad) => {
    const group = new THREE.Group();
    group.position.set(ad.position.x, ad.position.y, ad.position.z);
    group.rotation.y = ad.rotationY;

    [-2.4, 2.4].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.4, 8), frameMat);
      post.position.set(px, 2.2, 0);
      group.add(post);
    });

    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.8, 0.22), frameMat);
    boardFrame.position.set(0, 3.0, 0);
    group.add(boardFrame);

    const tex = createBillboardTexture(ad);
    const faceMat = new THREE.MeshBasicMaterial({ map: tex });
    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.4), faceMat);
    frontFace.position.set(0, 3.0, 0.13);
    group.add(frontFace);

    const backFace = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.4), faceMat);
    backFace.position.set(0, 3.0, -0.13);
    backFace.rotation.y = Math.PI;
    group.add(backFace);

    scene.add(group);
    addCollider(colliders, ad.position.x, ad.position.z, 2.0, 1.4);
  });
}

function createBillboardTexture(ad) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 768, 360);
  grad.addColorStop(0, ad.bgGradient[0]);
  grad.addColorStop(1, ad.bgGradient[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 360);
  ctx.strokeStyle = ad.accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 740, 332);
  ctx.fillStyle = ad.accent;
  ctx.fillRect(284, 38, 200, 36);
  ctx.fillStyle = '#1c0e05';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ad.badge, 384, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(ad.title, 384, 165);
  ctx.fillStyle = '#fde68a';
  ctx.font = '26px sans-serif';
  ctx.fillText(ad.subtitle, 384, 245);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
