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

function addRealisticTransitDistrict(scene, world, maxX, { mobile = false } = {}) {
  const movingTrains = [];
  // A grounded railway-side city backdrop: rails, sleepers, platforms,
  // overhead power lines, station furniture, metro cars and buildings.
  const snow = world.id === 2;
  const underwater = world.id === 3;
  const dusk = world.id === 5;
  const skyCity = world.id === 4;
  const groundMat = new THREE.MeshStandardMaterial({ color: snow ? 0x66717d : underwater ? 0x234b5b : 0x343a42, roughness: 0.94 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: snow ? 0xdce5ec : underwater ? 0x426575 : 0x777d84, roughness: 0.88 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x89939b, metalness: 0.82, roughness: 0.28 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x202830, metalness: 0.45, roughness: 0.6 });
  const windowMat = new THREE.MeshStandardMaterial({ color: dusk ? 0xffd58a : 0x9bd8ec, emissive: dusk ? 0x7a3c12 : 0x163746, emissiveIntensity: 0.45, roughness: 0.25 });
  const trainMat = new THREE.MeshStandardMaterial({ color: [0x287d9b,0x52758f,0x167f88,0x9a6a43,0x6e4c8d][world.id-1], metalness: 0.38, roughness: 0.42 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe5e9ed, metalness: 0.55, roughness: 0.32 });
  const addBox = (w,h,d,mat,x,y,z, parent=scene) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    mesh.position.set(x,y,z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };

  // Phones retain the railway landmark and layered city silhouette, but use a
  // compact mesh budget. The full desktop district creates hundreds of tiny
  // meshes per level, which can exhaust mobile GPU memory on long worlds.
  if (mobile) {
    addBox(maxX + 50, 0.24, 12, groundMat, maxX / 2, -2.35, -13);
    for (const z of [-15.1, -10.9]) addBox(maxX + 45, 0.16, 0.18, railMat, maxX / 2, -1.86, z);
    for (let x = -18; x < maxX + 20; x += 5.5) {
      addBox(0.3, 0.13, 5.8, darkMat, x, -1.98, -13);
    }

    const compactFacade = new THREE.MeshStandardMaterial({
      color: snow ? 0x8795a2 : underwater ? 0x315c69 : 0x78858c,
      roughness: 0.88
    });
    for (let x = -10, index = 0; x < maxX + 24; x += 42, index++) {
      const height = 12 + (index % 3) * 3;
      addBox(12, height, 5.5, compactFacade, x, height / 2 - 1.8, -29);
      for (const wx of [-3, 3]) {
        for (const wy of [height / 2, height / 2 + 3]) {
          addBox(1.5, 1.4, 0.08, windowMat, x + wx, wy, -26.15);
        }
      }
      addBox(13, 0.3, 5.8, darkMat, x, height - 1.55, -29);
    }

    // One readable metro landmark per stretch replaces the many detailed cars.
    const car = new THREE.Group();
    addBox(17, 3.3, 3.4, trainMat, 0, 1.45, 0, car);
    addBox(17.2, 0.16, 3.5, trimMat, 0, 0, 0, car);
    for (const wx of [-5.5, -1.8, 1.8, 5.5]) {
      addBox(2.0, 1.25, 0.08, windowMat, wx, 1.9, 1.74, car);
    }
    car.position.set(Math.min(maxX * 0.45, maxX - 12), -1.05, -17.5);
    car.userData.baseX = car.position.x;
    car.userData.phase = 0;
    scene.add(car);
    movingTrains.push(car);

    for (let x = 0; x < maxX + 12; x += 48) {
      addBox(0.16, 5.2, 0.16, darkMat, x, 2.6, -11.2);
      addBox(2.2, 0.14, 0.14, railMat, x, 5.15, -11.2);
    }
    return movingTrains;
  }

  // Parallel rails and regularly spaced wooden/concrete sleepers.
  addBox(maxX + 50, 0.28, 15, groundMat, maxX/2, -2.35, -13);
  for (const z of [-15.2,-10.8]) {
    addBox(maxX + 45, 0.18, 0.2, railMat, maxX/2, -1.86, z);
    addBox(maxX + 45, 0.12, 0.12, darkMat, maxX/2, -1.98, z);
  }
  for (let x=-18; x<maxX+24; x+=2.1) {
    addBox(0.34,0.16,6.2,darkMat,x,-1.99,-13);
  }

  // Raised station platform and safety edge.
  addBox(maxX+42,0.85,3.6,concreteMat,maxX/2,-1.42,-7.5);
  addBox(maxX+42,0.12,0.34,new THREE.MeshStandardMaterial({color:0xe7bd42,roughness:0.7}),maxX/2,-0.96,-9.15);
  for(let x=-12;x<maxX+24;x+=12) {
    const pole=new THREE.Group();
    addBox(0.18,5.8,0.18,darkMat,0,2.9,0,pole);
    addBox(2.5,0.16,0.16,railMat,0,5.65,0,pole);
    pole.position.set(x,0,-11.2); scene.add(pole);
    addBox(0.08,0.08,13,railMat,x,5.55,-15.3);
    const lamp=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.16,0.35),new THREE.MeshBasicMaterial({color:0xffe6ad}));
    lamp.position.set(x,5.35,-8.1); scene.add(lamp);
  }

  // Metro train parked beyond the playable path, visible as a moving-world landmark.
  for(let x=-4;x<maxX+16;x+=19) {
    const car=new THREE.Group();
    addBox(17.5,3.55,3.7,trainMat,0,1.55,0,car);
    addBox(17.2,0.18,3.76,trimMat,0,0.12,0,car);
    addBox(17.0,0.2,3.78,darkMat,0,3.28,0,car);
    for(let wx=-7.1;wx<=7.1;wx+=2.35) {
      addBox(1.65,1.35,0.08,windowMat,wx,2.05,1.89,car);
      addBox(1.65,1.35,0.08,windowMat,wx,2.05,-1.89,car);
      addBox(0.09,1.45,0.1,darkMat,wx-0.88,2.05,1.94,car);
    }
    addBox(0.7,2.45,0.12,darkMat,-8.78,1.65,1.91,car);
    addBox(0.7,2.45,0.12,darkMat,8.78,1.65,1.91,car);
    for(const wx of [-5.8,5.8]) {
      const wheel=new THREE.Mesh(new THREE.CylinderGeometry(0.48,0.48,0.22,12),darkMat);
      wheel.rotation.z=Math.PI/2; wheel.position.set(wx,-0.35,0); car.add(wheel);
    }
    car.position.set(x, -1.05, -17.5); scene.add(car);
    car.userData.baseX = x;
    car.userData.phase = x * 0.07;
    movingTrains.push(car);
  }

  // Layered city blocks with repeated windows, roof equipment and street-level detail.
  const facadeColors = [0x78858c,0x9b8c7b,0x657783,0x9b9da0,0x756b78];
  let index=0;
  for(let x=-20;x<maxX+30;x+=15) {
    const height=10+(index%4)*4+(world.id===4?5:0);
    const width=10+(index%3)*2;
    const facade=new THREE.MeshStandardMaterial({color:snow?0x8795a2:underwater?0x315c69:facadeColors[index%facadeColors.length],roughness:0.86});
    addBox(width,height,5.5,facade,x,height/2-1.8,-29-(index%2)*4);
    for(let row=0;row<Math.floor(height/2.7);row++) for(let col=0;col<3;col++) {
      addBox(1.15,1.45,0.08,windowMat,x+(col-1)*2.8,height/2-2.2-row*2.5,-26.15-(index%2)*4);
    }
    addBox(width+0.8,0.35,6,darkMat,x,height-1.55,-29-(index%2)*4);
    // Rooftop ventilation units and antennae.
    addBox(1.8,0.9,1.6,concreteMat,x-2,height-1.0,-29-(index%2)*4);
    if(index%2===0) addBox(0.12,2.0,0.12,railMat,x+3,height+0.8,-29-(index%2)*4);
    index++;
  }

  // Station signs, benches and bins add human scale to the environment.
  for(let x=4;x<maxX+12;x+=28) {
    addBox(3.6,0.85,0.18,darkMat,x,2.55,-8.7);
    addBox(3.35,0.56,0.06,new THREE.MeshBasicMaterial({color:0x1d647b}),x,2.57,-8.58);
    addBox(2.5,0.16,0.65,darkMat,x+5,-0.47,-7.1);
    addBox(0.55,0.9,0.55,concreteMat,x+9,-0.35,-7.2);
  }

  // World-specific atmosphere keeps all five districts visually distinct.
  if(snow) {
    const snowCap=new THREE.MeshStandardMaterial({color:0xf1f7fc,roughness:0.95});
    for(let x=-20;x<maxX+20;x+=15) addBox(10,0.18,5.8,snowCap,x,8.3,-29);
  }
  if(underwater) {
    const haze=new THREE.Mesh(new THREE.PlaneGeometry(maxX+80,22),new THREE.MeshBasicMaterial({color:0x2cc5d2,transparent:true,opacity:0.09,side:THREE.DoubleSide,depthWrite:false}));
    haze.position.set(maxX/2,4,-22); scene.add(haze);
  }
  // Covered tunnel mouths and illuminated tunnel interiors.
  const tunnelMat = new THREE.MeshStandardMaterial({color:0x343b43,roughness:0.92});
  const tunnelInner = new THREE.MeshStandardMaterial({color:0x171e25,roughness:1});
  const tunnelLight = new THREE.MeshBasicMaterial({color:0xffe6a8});
  for(let x=38;x<maxX;x+=Math.max(72,Math.floor(maxX/3/12)*12)) {
    const arch=new THREE.Group();
    const left=new THREE.Mesh(new THREE.BoxGeometry(2.2,7,8),tunnelMat);left.position.set(-5.4,2.1,0);arch.add(left);
    const right=left.clone();right.position.x=5.4;arch.add(right);
    const top=new THREE.Mesh(new THREE.BoxGeometry(12.8,2.1,8),tunnelMat);top.position.set(0,6.65,0);arch.add(top);
    const dark=new THREE.Mesh(new THREE.BoxGeometry(8.7,5.8,0.25),tunnelInner);dark.position.set(0,1.7,-4.05);arch.add(dark);
    for(const lx of [-2.8,2.8]) {const lamp=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.18,0.2),tunnelLight);lamp.position.set(lx,4.1,-3.7);arch.add(lamp);}
    arch.position.set(x, -1.5, -13.2);scene.add(arch);
  }

  // Pedestrian footbridges span the tracks with stairs, railings and a lit canopy.
  for(let x=26;x<maxX;x+=Math.max(88,Math.floor(maxX/2/12)*12)) {
    const bridge=new THREE.Group();
    addBox(13.5,0.42,3.2,concreteMat,0,7.4,0,bridge);
    addBox(13.5,0.18,0.16,railMat,0,8.05,-1.48,bridge);
    addBox(13.5,0.18,0.16,railMat,0,8.05,1.48,bridge);
    for(let k=-6;k<=6;k+=2) addBox(0.12,0.7,0.12,darkMat,k,7.9,0,bridge);
    for(const side of [-1,1]) {
      const stair=addBox(3.8,0.28,1.2,concreteMat,side*6.4,3.45,side*1.4,bridge);
      stair.rotation.z=side*0.55;
      addBox(0.14,4.4,0.14,railMat,side*7.6,2.8,side*1.5,bridge);
    }
    for(const lx of [-4,4]) {const lamp=new THREE.Mesh(new THREE.BoxGeometry(0.65,0.16,0.35),tunnelLight);lamp.position.set(lx,7.15,0);bridge.add(lamp);}
    bridge.position.set(x,-0.7,-13.5);scene.add(bridge);
  }

  // Trackside signals with red/green lenses and realistic safety fencing.
  for(let x=12;x<maxX+8;x+=22) {
    addBox(0.12,3.2,0.12,darkMat,x,0,-5.3);
    const signalColor=(Math.floor(x/22)%3===0)?0xff3b42:0x39e58b;
    const housing=new THREE.Mesh(new THREE.BoxGeometry(0.68,1.25,0.38),darkMat);housing.position.set(x,1.85,-5.3);scene.add(housing);
    const lens=new THREE.Mesh(new THREE.SphereGeometry(0.2,10,8),new THREE.MeshBasicMaterial({color:signalColor}));lens.position.set(x,2.1,-5.08);scene.add(lens);
    addBox(0.2,1.35,0.2,railMat,x+2,-0.2,-5.5);
    addBox(4.2,0.12,0.12,railMat,x+4,-0.8,-5.5);
  }

  if(skyCity) {
    for(let x=-15;x<maxX+20;x+=30) {
      const tower=new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.12,9,8),railMat);
      tower.position.set(x,4,-23); scene.add(tower);
    }
  }
  return movingTrains;
}

function buildFunnyWorldSign(worldId, message) {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x68452b, roughness: 0.88 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 2.5, 8), wood);
  post.position.y = -0.55;
  group.add(post);
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f8e7b5';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = worldId === 2 ? '#31516e' : worldId === 3 ? '#155a69' : worldId === 4 ? '#62448a' : worldId === 5 ? '#3c2854' : '#285c3e';
  ctx.fillRect(12, 12, canvas.width - 24, canvas.height - 24);
  ctx.strokeStyle = '#f4c85b';
  ctx.lineWidth = 12;
  ctx.strokeRect(22, 22, canvas.width - 44, canvas.height - 44);
  ctx.fillStyle = '#fff7df';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = message.split('|');
  ctx.font = 'bold 54px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, canvas.width / 2, canvas.height / 2 + (i - (lines.length - 1) / 2) * 68, 680));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(4.5, 1.9, 0.16),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.72 })
  );
  board.position.y = 1.0;
  group.add(board);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(4.75, 0.14, 0.22), wood);
  cap.position.y = 2.0;
  group.add(cap);
  return group;
}

export function populateWorldScenery(scene, world, maxX, { mobile = false } = {}) {
  const animated = { trees: [], clouds: [], waterfalls: [], castles: [], trains: [] };

  // Sky dome
  scene.add(createSkyDome(world.skyTop, world.skyHorizon, world.id));

  animated.trains = addRealisticTransitDistrict(scene, world, maxX, { mobile });

  // Funny themed signposts make the long adventure route feel alive.
  const funnyLines = {
    1: ['WARNING: SQUIRRELS|HAVE NO BRAKES', 'FREE HUGS|BRING YOUR OWN TREE', 'FOREST WIFI|PASSWORD: ACORN123'],
    2: ['ICE AHEAD|SO IS YOUR BAD BALANCE', 'YETI PARKING|NO TINY CARS', 'SLIPPERY ROAD|BLAME THE PENGUIN'],
    3: ['FISH CROSSING|LOOK BOTH GILLS', 'PEARL PARKING|NO SHELLFIES', 'SEA MONSTER|PROBABLY FRIENDLY'],
    4: ['CLOUD NINE|STAIRS NOT INCLUDED', 'WINDY AREA|HOLD YOUR HAT', 'SKY HIGHWAY|NO BIRDS ON BICYCLES'],
    5: ['ROYAL RULE #1|DONT WAKE THE DRAGON', 'THRONE THIS WAY|SITTING IS A TRAP', 'CASTLE EXIT|ASK THE GHOST NICELY']
  };
  const signMessages = funnyLines[world.id] || funnyLines[1];
  const signStep = mobile ? 58 : 48;
  for (let signX = 24, signIndex = 0; signX < maxX - 10; signX += signStep, signIndex++) {
    const sign = buildFunnyWorldSign(world.id, signMessages[signIndex % signMessages.length]);
    sign.position.set(signX, 1.2 + (signIndex % 2) * 0.35, -10.5);
    sign.rotation.y = signIndex % 2 ? -0.06 : 0.06;
    scene.add(sign);
  }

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
    const starCount = mobile ? (world.id === 5 ? 110 : 45) : (world.id === 5 ? 280 : 90);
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
  const mountainSpacing = mobile ? 19 : 14;
  const mtCount = Math.ceil((maxX + 80) / mountainSpacing);
  for (let i = 0; i < mtCount; i++) {
    const mx = i * mountainSpacing - 30;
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
  for (let x = -18; x < maxX + 18; x += mobile ? 9.5 : 6.5) {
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
    const cloudCount = mobile ? (world.id === 4 ? 12 : 7) : (world.id === 4 ? 26 : 14);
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
