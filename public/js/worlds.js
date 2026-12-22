// Rich 3D World Builders, Skybox Shader, Animated Water/Waterfalls, Castles & Particle Systems

import * as THREE from 'three';

export function createSkyDome(topHex, horizonHex, worldId) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(topHex) },
      horizonColor: { value: new THREE.Color(horizonHex) },
      bottomColor: { value: new THREE.Color(worldId === 3 ? '#031c30' : '#1b1a36') },
      offset: { value: 18 },
      exponent: { value: 0.65 }
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform float offset;
      uniform float exponent;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(max(h, 0.0), exponent))
          : mix(horizonColor, bottomColor, pow(max(-h, 0.0), 0.7));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  return new THREE.Mesh(new THREE.SphereGeometry(180, 28, 20), mat);
}

export function createParticleField(worldId, count = 240, maxX = 160) {
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = Math.random() * (maxX + 40) - 20;
    positions[i * 3 + 1] = Math.random() * 18 - 2;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 26;
    speeds[i] = 0.5 + Math.random() * 1.4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const colorMap = {
    1: 0xffe97a, // Golden fireflies
    2: 0xffffff, // Snowflakes
    3: 0x9ef4ff, // Rising bubbles
    4: 0xfff3c4, // Sky sparkles
    5: 0xff9bd8  // Magic embers
  };
  const mat = new THREE.PointsMaterial({
    color: colorMap[worldId] || 0xffffff,
    size: worldId === 2 ? 0.24 : 0.2,
    transparent: true,
    opacity: worldId === 3 ? 0.75 : 0.85,
    depthWrite: false
  });
  const points = new THREE.Points(geo, mat);
  points.userData = { speeds, worldId, count, maxX };
  return points;
}

export function updateParticleField(points, dt, elapsed) {
  if (!points) return;
  const pos = points.geometry.attributes.position;
  const { speeds, worldId, count } = points.userData;
  for (let i = 0; i < count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    const sp = speeds[i];
    if (worldId === 2) {
      // Falling snow
      y -= sp * dt * 2.2;
      x += Math.sin(elapsed + i) * dt * 0.45;
      if (y < -4) y = 16;
    } else if (worldId === 3) {
      // Rising bubbles
      y += sp * dt * 1.4;
      x += Math.sin(elapsed * 1.6 + i) * dt * 0.25;
      if (y > 14) y = -3;
    } else {
      // Fireflies / sparkles / embers floating gracefully
      y += Math.sin(elapsed * 1.4 + i) * dt * 0.55;
      x += Math.cos(elapsed * 0.7 + i * 0.5) * dt * 0.25;
      if (worldId === 5 && y > 16) y = -2;
    }
    pos.setXYZ(i, x, y, pos.getZ(i));
  }
  pos.needsUpdate = true;
}

export function buildCastle(x, y, z, scale = 1, isFinal = true) {
  const castle = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    color: isFinal ? 0xe8dcf7 : 0x4b748f,
    roughness: 0.65
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: isFinal ? 0x6f3fa8 : 0x1e4e6e,
    roughness: 0.45,
    metalness: 0.15
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffd34f,
    emissive: 0x664000,
    metalness: 0.7,
    roughness: 0.25
  });
  const winMat = new THREE.MeshBasicMaterial({ color: isFinal ? 0xffe49c : 0x7ef3ff });

  // Main keep
  const keep = new THREE.Mesh(new THREE.BoxGeometry(7.2, 7.6, 5.2), wallMat);
  keep.position.y = 3.8;
  keep.castShadow = true;
  keep.receiveShadow = true;
  castle.add(keep);

  // Side towers
  for (const side of [-1, 1]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 9.8, 12), wallMat);
    tower.position.set(side * 4.4, 4.9, 0.3);
    tower.castShadow = true;
    castle.add(tower);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.05, 4.2, 12), roofMat);
    spire.position.set(side * 4.4, 11.7, 0.3);
    spire.castShadow = true;
    castle.add(spire);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), goldMat);
    finial.position.set(side * 4.4, 13.9, 0.3);
    castle.add(finial);

    // Banner
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.3, 0.8),
      new THREE.MeshBasicMaterial({ color: side === -1 ? 0x4ea8ff : 0xff7ec3, side: THREE.DoubleSide })
    );
    flag.position.set(side * 4.4 + 0.75, 13.3, 0.3);
    flag.userData.flutter = side;
    castle.add(flag);
  }

  // Central high spire
  const midTower = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.1, 12.2, 14), wallMat);
  midTower.position.set(0, 6.1, -0.5);
  midTower.castShadow = true;
  castle.add(midTower);
  const midSpire = new THREE.Mesh(new THREE.ConeGeometry(2.5, 5.2, 14), roofMat);
  midSpire.position.set(0, 14.8, -0.5);
  castle.add(midSpire);

  // Heart crest over gate
  if (isFinal) {
    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 1), new THREE.MeshStandardMaterial({
      color: 0xff72c6, emissive: 0x77124f, roughness: 0.25
    }));
    heart.position.set(0, 6.1, 2.75);
    heart.userData.spin = true;
    castle.add(heart);
  }

  // Gate arch glow
  const gate = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.6, 0.3), new THREE.MeshBasicMaterial({ color: isFinal ? 0xffe49c : 0x52d6ff }));
  gate.position.set(0, 1.8, 2.55);
  castle.add(gate);

  // Glowing windows
  for (const wx of [-2.2, 2.2]) {
    for (const wy of [4.2, 6.3]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.15, 0.2), winMat);
      w.position.set(wx, wy, 2.65);
      castle.add(w);
    }
  }

  castle.position.set(x, y, z);
  castle.scale.setScalar(scale);
  return castle;
}

function buildWaterfall(x, y, z, height = 10) {
  const grp = new THREE.Group();
  const streamMat = new THREE.MeshBasicMaterial({
    color: 0x7de8ff,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide
  });
  const stream = new THREE.Mesh(new THREE.PlaneGeometry(3.2, height), streamMat);
  stream.position.y = y + height / 2 - 4;
  grp.add(stream);

  // Foam rings at bottom
  for (let i = 0; i < 4; i++) {
    const foam = new THREE.Mesh(
      new THREE.SphereGeometry(0.55 + i * 0.14, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xeaffff, transparent: true, opacity: 0.55 })
    );
    foam.position.set((i - 1.5) * 0.75, y - 3.6, 0.4 + (i % 2) * 0.3);
    foam.userData.foam = i;
    grp.add(foam);
  }
  grp.position.set(x, 0, z);
  grp.userData.isWaterfall = true;
  return grp;
}

function buildForestTree(x, y, z, variant = 0) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.32, 2.2 + (variant % 3) * 0.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x6f472c, roughness: 0.85 })
  );
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  tree.add(trunk);

  const leafColors = [0x3fb36c, 0x57cf78, 0x2e8f57, 0xff9cd2];
  const color = leafColors[variant % leafColors.length];
  const foliageMat = new THREE.MeshStandardMaterial({ color, roughness: 0.78 });
  const r = 1.1 + (variant % 2) * 0.25;
  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), foliageMat);
  c1.position.y = 2.7;
  c1.castShadow = true;
  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.72, 1), foliageMat);
  c2.position.set(0.55, 3.25, 0.2);
  const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.65, 1), foliageMat);
  c3.position.set(-0.55, 3.1, -0.2);
  tree.add(c1, c2, c3);

  tree.position.set(x, y, z);
  tree.userData.swayOffset = x * 0.3 + z;
  return tree;
}

function buildPineTree(x, y, z, scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, 1.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x543828 })
  );
  trunk.position.y = 0.7;
  g.add(trunk);
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x2f6d6b, roughness: 0.8 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf0f8ff, roughness: 0.6 });
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.3 - i * 0.28, 1.6, 8), greenMat);
    cone.position.y = 1.9 + i * 1.05;
    cone.castShadow = true;
    g.add(cone);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95 - i * 0.22, 0.55, 8), snowMat);
    cap.position.y = 2.45 + i * 1.05;
    g.add(cap);
  }
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  return g;
}

function buildCoral(x, y, z, color) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.14, roughness: 0.5 });
  for (let i = 0; i < 4; i++) {
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 1.1 + (i % 2) * 0.55, 6), mat);
    branch.position.set((i - 1.5) * 0.28, 0.55, (i % 2) * 0.15);
    branch.rotation.z = (i - 1.5) * 0.28;
    g.add(branch);
  }
  g.position.set(x, y, z);
  return g;
}

function buildCloud(x, y, z, scale = 1, tint = 0xffffff) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.9, transparent: true, opacity: 0.9 });
  const parts = [[0, 0, 0, 1.2], [1.1, -0.1, 0.1, 0.95], [-1.1, -0.15, -0.1, 0.9], [0.4, 0.45, 0, 0.85]];
  parts.forEach(([px, py, pz, r]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
    m.position.set(px, py, pz);
    m.scale.y = 0.65;
    g.add(m);
  });
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  g.userData.driftSpeed = 0.35 + Math.random() * 0.45;
  return g;
}

export function populateWorldScenery(scene, world, maxX) {
  const animated = { trees: [], clouds: [], waterfalls: [], castles: [] };

  // Sky dome
  scene.add(createSkyDome(world.skyTop, world.skyHorizon, world.id));

  // Sun / Moon disc in sky
  if (world.id !== 3) {
    const discColor = world.id === 5 ? 0xffe4ff : world.id === 2 ? 0xeef7ff : 0xfff3b0;
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 24, 24),
      new THREE.MeshBasicMaterial({ color: discColor })
    );
    sunDisc.position.set(maxX * 0.55, 28, -75);
    scene.add(sunDisc);
  }

  // Stars in Sky / Final Kingdom night-dusk
  if (world.id === 5 || world.id === 4) {
    const starCount = world.id === 5 ? 280 : 90;
    const sPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      sPos[i * 3] = Math.random() * (maxX + 120) - 50;
      sPos[i * 3 + 1] = 10 + Math.random() * 55;
      sPos[i * 3 + 2] = -30 - Math.random() * 65;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    scene.add(new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.42 })));
  }

  // Distant layered mountains
  const mtCount = Math.ceil((maxX + 80) / 14);
  for (let i = 0; i < mtCount; i++) {
    const mx = i * 14 - 30;
    const h = 10 + (i % 4) * 5;
    const mtColor = world.id === 1 ? 0x5c9b86 :
      world.id === 2 ? 0x6f89ab :
      world.id === 3 ? 0x155169 :
      world.id === 4 ? 0xa992db : 0x3b265c;
    const mt = new THREE.Mesh(
      new THREE.ConeGeometry(8 + (i % 3) * 3, h, 7),
      new THREE.MeshStandardMaterial({ color: mtColor, roughness: 0.92 })
    );
    mt.position.set(mx, h * 0.35 - 5, -26 - (i % 3) * 9);
    scene.add(mt);

    if (world.id === 2) {
      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(3.2 + (i % 3) * 0.9, h * 0.35, 7),
        new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.7 })
      );
      cap.position.set(mx, h * 0.72 - 5, -26 - (i % 3) * 9);
      scene.add(cap);
    }
  }

  // Biome foreground/midground props
  for (let x = -18; x < maxX + 18; x += 6.5) {
    const zBack = -7.5 - Math.abs(Math.sin(x)) * 5.5;
    if (world.id === 1) {
      const t = buildForestTree(x, -1.2, zBack, Math.floor(Math.abs(x)));
      scene.add(t);
      animated.trees.push(t);
      if (Math.sin(x * 1.3) > 0.35) {
        const bush = new THREE.Mesh(
          new THREE.SphereGeometry(0.55, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xff8dc7 })
        );
        bush.position.set(x + 1.5, -0.5, -4.9);
        bush.scale.y = 0.6;
        scene.add(bush);
      }
      if (Math.abs(Math.sin(x * 0.14)) > 0.92) {
        const wf = buildWaterfall(x, -0.5, -14, 15);
        scene.add(wf);
        animated.waterfalls.push(wf);
      }
    } else if (world.id === 2) {
      const pine = buildPineTree(x, -1.2, zBack, 0.9 + Math.abs(Math.cos(x)) * 0.5);
      scene.add(pine);
    } else if (world.id === 3) {
      const palette = [0xff6b9d, 0xffb347, 0x70f8ff, 0xc37bff];
      scene.add(buildCoral(x, -1.5, zBack + 2.5, palette[Math.floor(Math.abs(x)) % palette.length]));
      if (Math.abs(Math.sin(x * 0.25)) > 0.9) {
        const sunk = buildCastle(x, -2.5, -19, 0.62, false);
        scene.add(sunk);
        animated.castles.push(sunk);
      }
      // Sunbeam caustic shaft
      if (Math.abs(Math.cos(x * 0.3)) > 0.78) {
        const beam = new THREE.Mesh(
          new THREE.ConeGeometry(2.8, 22, 12, 1, true),
          new THREE.MeshBasicMaterial({ color: 0x72eeff, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false })
        );
        beam.position.set(x, 8, -3);
        scene.add(beam);
      }
    } else if (world.id === 4) {
      const isle = new THREE.Mesh(
        new THREE.ConeGeometry(3.2, 4.5, 8),
        new THREE.MeshStandardMaterial({ color: 0x8f74ba, roughness: 0.9 })
      );
      isle.rotation.x = Math.PI;
      isle.position.set(x, -4.5 + Math.sin(x) * 2.5, zBack - 3);
      scene.add(isle);
      const top = new THREE.Mesh(
        new THREE.CylinderGeometry(3.3, 3.2, 0.6, 8),
        new THREE.MeshStandardMaterial({ color: 0xffe0a6 })
      );
      top.position.set(x, -2.1 + Math.sin(x) * 2.5, zBack - 3);
      scene.add(top);
    } else if (world.id === 5) {
      // Glowing lanterns lining the castle road
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 3.2, 6), new THREE.MeshStandardMaterial({ color: 0x2f2042 }));
      post.position.set(x, 1.2, -5.0);
      scene.add(post);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffd34f }));
      orb.position.set(x, 2.9, -5.0);
      scene.add(orb);
    }
  }

  // Drifting clouds (Forest, Mountains, Sky)
  if (world.id !== 3) {
    const cloudCount = world.id === 4 ? 26 : 14;
    for (let i = 0; i < cloudCount; i++) {
      const c = buildCloud(
        Math.random() * (maxX + 40) - 20,
        world.id === 4 ? -3 + Math.random() * 14 : 9 + Math.random() * 7,
        -12 - Math.random() * 20,
        0.9 + Math.random() * 0.9,
        world.id === 5 ? 0x674285 : world.id === 4 ? 0xfff5fa : 0xffffff
      );
      scene.add(c);
      animated.clouds.push(c);
    }
  }

  // Grand sparkling river plane far below Enchanted Forest
  if (world.id === 1) {
    const river = new THREE.Mesh(
      new THREE.PlaneGeometry(maxX + 120, 46),
      new THREE.MeshStandardMaterial({ color: 0x35b3eb, transparent: true, opacity: 0.78, roughness: 0.2, metalness: 0.3 })
    );
    river.rotation.x = -Math.PI / 2;
    river.position.set(maxX * 0.5, -2.5, -6);
    scene.add(river);
  }

  return animated;
}

export function createThreadLine() {
  // Glowing golden-pink "Thread of Us" ribbon connecting Nobita & Shizuka!
  const pts = new Array(16).fill(0).map(() => new THREE.Vector3());
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: 0xff8ed1,
    transparent: true,
    opacity: 0.9
  });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  return line;
}

export function updateThreadLine(line, a, b, elapsed) {
  if (!line || !a || !b) {
    if (line) line.visible = false;
    return;
  }
  line.visible = true;
  const pos = line.geometry.attributes.position;
  const segments = pos.count - 1;
  const dist = a.distanceTo(b);
  const sag = Math.min(1.6, dist * 0.14);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = THREE.MathUtils.lerp(a.x, b.x, t);
    const y = THREE.MathUtils.lerp(a.y + 1.0, b.y + 1.0, t)
      - Math.sin(t * Math.PI) * sag
      + Math.sin(elapsed * 4 + t * 8) * 0.06;
    const z = THREE.MathUtils.lerp(a.z, b.z, t);
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
}
