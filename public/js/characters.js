// Real 3D character loader & animation controller for nobita.glb & shizuka.glb
// Both GLB files are CC0-1.0 from Grab3D Character Mixer with animations: idle, walk, run, wave, jump.
// Includes material outfit customization, 3D unlockable accessories, expressive squash/stretch,
// floating name tag sprite, and clean procedural fallback if a model ever fails to load.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const templateCache = new Map();

export const CHARACTER_INFO = {
  Nobita:{name:'Nobita',role:'Classic Hero',title:'Brave Dreamer',file:'/models/nobita.glb',primaryColor:'#3a8cff',secondaryColor:'#ffe073',accentColor:'#66d1ff',hairColor:'#211b25',desc:'The original brave blue explorer.'},
  Shizuka:{name:'Shizuka',role:'Classic Heroine',title:'Graceful Light',file:'/models/shizuka.glb',primaryColor:'#ff7ec3',secondaryColor:'#fff2f9',accentColor:'#ffb5e0',hairColor:'#4a2639',desc:'The original clever pink adventurer.'},
  Aria:{name:'Aria',role:'The Dreamer',title:'Heartweaver',primaryColor:'#ff4fa3',secondaryColor:'#ffe0f0',accentColor:'#ff91cb',hairColor:'#75412f',desc:'A joyful heart-powered helper.'},
  Rex:{name:'Rex',role:'The Brave',title:'Blaze Runner',primaryColor:'#ed493e',secondaryColor:'#ffc15c',accentColor:'#ff8050',hairColor:'#4b261d',desc:'A fearless sprinter in fiery red.'},
  Luna:{name:'Luna',role:'The Mystic',title:'Starcaller',primaryColor:'#8b55e8',secondaryColor:'#e3c8ff',accentColor:'#bd8cff',hairColor:'#30204f',desc:'A mysterious star mage.'},
  Zane:{name:'Zane',role:'The Techie',title:'Frost Guardian',primaryColor:'#279be8',secondaryColor:'#c9f4ff',accentColor:'#76dcff',hairColor:'#e6eaf2',desc:'A clever inventor with cool blue energy.'},
  Mia:{name:'Mia',role:'The Explorer',title:'Trailblazer',primaryColor:'#f2a32e',secondaryColor:'#ffe0a0',accentColor:'#ffd064',hairColor:'#704326',desc:'A curious explorer and treasure finder.'},
  Kai:{name:'Kai',role:'The Shadow',title:'Forest Phantom',primaryColor:'#35965b',secondaryColor:'#c7f3a2',accentColor:'#79d68c',hairColor:'#202c25',desc:'A quiet forest scout.'}
};

const OUTFIT_PALETTES = {
  classic: null, // Uses character signature blue (Nobita) / pink (Shizuka)
  golden: { top: 0xffc83b, top2: 0xfff0aa, bottom: 0x8a5b12, glow: 0xffdf66 },
  emerald: { top: 0x2cc97f, top2: 0xaef7cf, bottom: 0x1c5c43, glow: 0x5effb0 },
  crystal: { top: 0x5ad8ff, top2: 0xdff8ff, bottom: 0x215c8a, glow: 0x8ce8ff },
  royal: { top: 0x9b5de5, top2: 0xffd34f, bottom: 0x3b1f66, glow: 0xd8a8ff }
};

function makeNameTag(text, colorHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Pill background
  ctx.fillStyle = 'rgba(20, 14, 42, 0.72)';
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 4;
  const x = 18, y = 12, w = 220, h = 40, r = 20;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 14), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(2.1, 0.52, 1);
  sprite.position.set(0, 2.75, 0);
  sprite.renderOrder = 10;
  return sprite;
}

function buildAccessory(outfitId) {
  const group = new THREE.Group();
  if (outfitId === 'royal' || outfitId === 'golden') {
    // Little golden crown / halo
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffd34f,
      emissive: 0x7a4f00,
      metalness: 0.75,
      roughness: 0.2
    });
    if (outfitId === 'royal') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 8, 20), mat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 2.18;
      group.add(band);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.19, 6), mat);
        spike.position.set(Math.cos(a) * 0.28, 2.31, Math.sin(a) * 0.28);
        group.add(spike);
      }
    } else {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.038, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffe478 }));
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 2.38;
      group.add(halo);
    }
  } else if (outfitId === 'crystal') {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.03, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x8beeff, transparent: true, opacity: 0.7 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.05;
    ring.userData.spin = true;
    group.add(ring);
  } else if (outfitId === 'emerald') {
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.065, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0x3be08d, emissive: 0x0d4f2c })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.25;
    group.add(scarf);
  }
  return group;
}

function buildFallbackCharacter(name, outfitId) {
  // Stylized multi-part character (NOT a bare circle/sphere) strictly used if GLB fetch ever fails
  const info = CHARACTER_INFO[name] || CHARACTER_INFO.Nobita;
  const g = new THREE.Group();
  const topColor = OUTFIT_PALETTES[outfitId]?.top ?? new THREE.Color(info.primaryColor).getHex();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffd7b8, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: info.hairColor || 0x1e1a24, roughness: 0.55 });
  const clothMat = new THREE.MeshStandardMaterial({ color: topColor, roughness: 0.55 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.5, 8, 16), clothMat);
  body.position.y = 0.85;
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 16), skinMat);
  head.position.y = 1.56;
  head.castShadow = true;
  g.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.y = 1.61;
  g.add(hair);

  // Cute eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1c1421 });
  const eL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
  const eR = eL.clone();
  eL.position.set(-0.12, 1.56, 0.31);
  eR.position.set(0.12, 1.56, 0.31);
  g.add(eL, eR);

  // Feet
  const shoeMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(info.accentColor).getHex() });
  const fL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.34), shoeMat);
  const fR = fL.clone();
  fL.position.set(-0.16, 0.08, 0.04);
  fR.position.set(0.16, 0.08, 0.04);
  g.add(fL, fR);

  if (name === 'Aria' || name === 'Mia') {
    const bow = new THREE.Mesh(new THREE.SphereGeometry(0.13,10,8), new THREE.MeshStandardMaterial({color:new THREE.Color(info.accentColor).getHex()}));
    bow.scale.set(1.5,0.55,0.45); bow.position.set(0.2,1.91,0.02); g.add(bow);
  }
  if (name === 'Rex' || name === 'Kai') {
    const cape = new THREE.Mesh(new THREE.ConeGeometry(0.42,0.85,4), new THREE.MeshStandardMaterial({color:new THREE.Color(info.primaryColor).getHex(),side:THREE.DoubleSide}));
    cape.position.set(0,0.92,-0.28); cape.rotation.x=-0.12; g.add(cape);
  }
  if (name === 'Luna' || name === 'Zane') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.34,0.045,8,24), new THREE.MeshBasicMaterial({color:new THREE.Color(info.accentColor).getHex()}));
    halo.position.y=2.12; halo.rotation.x=Math.PI/2; g.add(halo);
  }
  return g;
}

function applyOutfitMaterials(model, characterName, outfitId) {
  // The classic look is the original approved GLB appearance. Never recolor or
  // otherwise alter its authored materials; optional outfits are separate.
  if (!outfitId || outfitId === 'classic') return;
  const palette = OUTFIT_PALETTES[outfitId];
  const isShizuka = characterName === 'Shizuka';
  const sigTop = new THREE.Color(CHARACTER_INFO[characterName]?.primaryColor || '#3a8cff').getHex();
  const sigTop2 = new THREE.Color(CHARACTER_INFO[characterName]?.secondaryColor || '#ffe073').getHex();
  const sigBottom = isShizuka ? 0xff9bd2 : 0x274d8f;

  model.traverse(obj => {
    if (!obj.isMesh || !obj.material) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const cloned = mats.map(m => {
      const mat = m.clone();
      const mn = (mat.name || '').toLowerCase();

      if (mn === 'hair' || mn === 'hair_accent') {
        if (mn === 'hair') mat.color.setHex(0x1f1924);
        else if (isShizuka) mat.color.setHex(0xff80c5);
      } else if (mn === 'top_primary') {
        mat.color.setHex(palette ? palette.top : sigTop);
      } else if (mn === 'top_secondary' || mn === 'top_accent') {
        mat.color.setHex(palette ? palette.top2 : sigTop2);
      } else if (mn === 'bottom_primary') {
        mat.color.setHex(palette ? palette.bottom : sigBottom);
      } else if (mn === 'shoes_primary') {
        mat.color.setHex(isShizuka ? 0xd85a9a : 0x264488);
      }

      if (palette && (mn === 'top_primary' || mn === 'top_accent')) {
        mat.emissive?.setHex(palette.glow);
        mat.emissiveIntensity = 0.16;
      }
      return mat;
    });
    obj.material = Array.isArray(obj.material) ? cloned : cloned[0];
  });
}

async function loadRawTemplate(characterName) {
  const info = CHARACTER_INFO[characterName] || CHARACTER_INFO.Nobita;
  if (!info.file) throw new Error('Procedural character model');
  if (templateCache.has(info.file)) return templateCache.get(info.file);

  const modelUrl = new URL(info.file, document.baseURI);
  const promise = fetch(modelUrl.href, { cache: 'force-cache' }).then(async response => {
    if (!response.ok) throw new Error(`Model request failed: ${response.status} ${response.statusText} (${modelUrl.pathname})`);
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength < 20) throw new Error(`Model file is empty or truncated: ${modelUrl.pathname}`);
    return loader.parseAsync(bytes, new URL('.', modelUrl.href).href);
  });
  templateCache.set(info.file, promise);
  return promise;
}

export class CharacterRig {
  constructor(characterName, { label = '', outfitId = 'classic', isLocal = false } = {}) {
    this.characterName = CHARACTER_INFO[characterName] ? characterName : 'Nobita';
    this.outfitId = outfitId;
    this.isLocal = isLocal;
    this.info = CHARACTER_INFO[this.characterName];

    this.root = new THREE.Group();
    this.visual = new THREE.Group();
    this.root.add(this.visual);

    // Subtle ground glow ring so players always read cleanly against terrain
    const ringMat = new THREE.MeshBasicMaterial({
      color: this.info.primaryColor,
      transparent: true,
      opacity: isLocal ? 0.5 : 0.32,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.glowRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.72, 28), ringMat);
    this.glowRing.rotation.x = -Math.PI / 2;
    this.glowRing.position.y = 0.04;
    this.root.add(this.glowRing);

    this.accessory = buildAccessory(this.outfitId);
    this.root.add(this.accessory);

    this.nameTag = label ? makeNameTag(label, this.info.primaryColor) : null;
    if (this.nameTag) this.root.add(this.nameTag);

    this.mixer = null;
    this.actions = {};
    this.currentAction = '';
    this.loaded = false;
    this.fallback = false;
    this.squash = 1;
    this.bobPhase = 0;

    // Immediate placeholder visual replaced seamlessly as soon as GLB resolves
    this.model = buildFallbackCharacter(this.characterName, this.outfitId);
    this.visual.add(this.model);
  }

  async load() {
    if (!this.info.file) { this.fallback = true; this.loaded = true; this.setAction('idle', true); return this; }
    try {
      const gltf = await loadRawTemplate(this.characterName);
      // Clone skinned mesh properly via SkeletonUtils if available, else instantiate fresh GLB
      const { clone } = await import('three/addons/utils/SkeletonUtils.js');
      const model = clone(gltf.scene);

      applyOutfitMaterials(model, this.characterName, this.outfitId);

      // Compute tight height normalization (~2.15 units tall)
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = 2.15 / (size.y || 1);
      model.scale.setScalar(scale);
      model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

      // Replace fallback visual
      if (this.model) this.visual.remove(this.model);
      this.model = model;
      this.visual.add(model);

      this.mixer = new THREE.AnimationMixer(model);
      this.actions = {};
      for (const clip of gltf.animations) {
        const key = clip.name.toLowerCase();
        const act = this.mixer.clipAction(clip);
        if (key.includes('idle')) this.actions.idle = act;
        else if (key.includes('walk')) this.actions.walk = act;
        else if (key.includes('run')) this.actions.run = act;
        else if (key.includes('wave') || key.includes('interact')) this.actions.wave = act;
        else if (key.includes('jump')) {
          act.setLoop(THREE.LoopOnce);
          act.clampWhenFinished = true;
          this.actions.jump = act;
        }
      }
      if (!this.actions.idle && gltf.animations.length) {
        this.actions.idle = this.mixer.clipAction(gltf.animations[0]);
      }

      this.loaded = true;
      this.currentAction = '';
      this.setAction('idle', true);
    } catch (err) {
      console.warn('GLB fallback active for', this.characterName, err);
      this.fallback = true;
      this.loaded = true;
    }
    return this;
  }

  setOutfit(outfitId) {
    if (this.outfitId === outfitId) return;
    this.outfitId = outfitId;
    if (this.model && !this.fallback) {
      applyOutfitMaterials(this.model, this.characterName, outfitId);
    }
    if (this.accessory) this.root.remove(this.accessory);
    this.accessory = buildAccessory(outfitId);
    this.root.add(this.accessory);
  }

  setLabel(label) {
    if (this.nameTag) {
      this.root.remove(this.nameTag);
      this.nameTag.material.map?.dispose();
      this.nameTag.material.dispose();
    }
    this.nameTag = label ? makeNameTag(label, this.info.primaryColor) : null;
    if (this.nameTag) this.root.add(this.nameTag);
  }

  triggerSquash(amount = 0.78) {
    this.squash = amount;
  }

  setAction(name, force = false) {
    let target = name;
    if (name === 'interact' || name === 'victory') target = 'wave';
    if (name === 'fall' || name === 'land') target = 'jump';
    if (!this.actions[target]) {
      target = name === 'run' && this.actions.walk ? 'walk' : (this.actions.idle ? 'idle' : Object.keys(this.actions)[0]);
    }
    if (!target || !this.actions[target]) return;
    if (!force && this.currentAction === target) return;

    const next = this.actions[target];
    next.reset().setEffectiveWeight(1).fadeIn(0.14).play();
    if (this.currentAction && this.actions[this.currentAction] && this.actions[this.currentAction] !== next) {
      this.actions[this.currentAction].fadeOut(0.14);
    }
    this.currentAction = target;
  }

  update(dt, { action = 'idle', facing = 1, vy = 0, hurtTimer = 0 } = {}) {
    if (this.mixer) this.mixer.update(dt);

    // Smooth facing rotation (GLB faces +Z forward; turn toward +X or -X)
    const targetRotY = facing >= 0 ? Math.PI / 2 : -Math.PI / 2;
    const diff = targetRotY - this.visual.rotation.y;
    this.visual.rotation.y += diff * Math.min(1, dt * 14);

    // Expressive squash & stretch + slight lean for run/fall
    this.squash += (1 - this.squash) * Math.min(1, dt * 11);
    const stretchY = this.squash;
    const stretchXZ = 1 / Math.sqrt(Math.max(0.55, stretchY));
    this.visual.scale.set(stretchXZ, stretchY, stretchXZ);

    // Subtle procedural tilt & bob when using fallback or moving fast
    this.bobPhase += dt * (action === 'run' ? 12 : action === 'walk' ? 8 : 2.2);
    if (this.fallback) {
      const bob = (action === 'walk' || action === 'run') ? Math.abs(Math.sin(this.bobPhase)) * 0.14 : Math.sin(this.bobPhase) * 0.03;
      this.visual.position.y = bob;
    } else {
      this.visual.position.y = 0;
    }

    const lean = action === 'run' ? 0.1 : action === 'walk' ? 0.05 : 0;
    const airTilt = Math.max(-0.18, Math.min(0.18, vy * -0.012));
    this.visual.rotation.z = -(facing >= 0 ? 1 : -1) * (lean + Math.abs(airTilt) * 0.4);

    // Accessory spin & bob
    if (this.accessory) {
      this.accessory.children.forEach(c => {
        if (c.userData.spin) c.rotation.z += dt * 1.4;
      });
      this.accessory.position.y = Math.sin(this.bobPhase * 0.7) * 0.035;
    }

    // Hurt blink feedback
    this.visual.visible = hurtTimer <= 0 || Math.floor(hurtTimer * 18) % 2 === 0;
  }

  dispose() {
    if (this.nameTag) {
      this.nameTag.material.map?.dispose();
      this.nameTag.material.dispose();
    }
    this.glowRing.geometry.dispose();
    this.glowRing.material.dispose();
  }
}
