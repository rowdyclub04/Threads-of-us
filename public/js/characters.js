// Original procedural 3D character builder and animation controller for Threads of Us.
// The two lead heroes are created entirely in Three.js geometry; no external model downloads.
// Includes outfit customization, unlockable accessories, expressive movement and name tags.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const templateCache = new Map();

export const CHARACTER_INFO = {
  Nobita:{name:'Nobita',role:'Classic Hero',title:'Brave Dreamer',file:null,primaryColor:'#3a8cff',secondaryColor:'#ffe073',accentColor:'#66d1ff',hairColor:'#211b25',desc:'The original brave blue explorer.'},
  Shizuka:{name:'Shizuka',role:'Classic Heroine',title:'Graceful Light',file:null,primaryColor:'#ff7ec3',secondaryColor:'#fff2f9',accentColor:'#ffb5e0',hairColor:'#4a2639',desc:'The original clever pink adventurer.'},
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
  // Build a complete, original low-poly 3D adventurer directly from Three.js geometry.
  const info = CHARACTER_INFO[name] || CHARACTER_INFO.Aria;
  const g = new THREE.Group();
  const mat = (color, roughness=0.68, metalness=0) => new THREE.MeshStandardMaterial({color,roughness,metalness});
  const skin = mat(0xffd2b4), skinShadow = mat(0xe7a98d);
  const hair = mat(info.hairColor || '#30243a',0.48);
  const cloth = mat(OUTFIT_PALETTES[outfitId]?.top ?? info.primaryColor);
  const trim = mat(OUTFIT_PALETTES[outfitId]?.top2 ?? info.secondaryColor);
  const dark = mat(0x30283b), shoe = mat(info.accentColor,0.42);
  const white = mat(0xfffaf7), iris = mat(name==='Luna'?0x8b55e8:name==='Zane'?0x48c9ef:0x493b58);
  const mesh=(geo,material,parent=g,pos=[0,0,0],scale=null)=>{
    const o=new THREE.Mesh(geo,material); o.position.set(...pos); if(scale)o.scale.set(...scale);
    o.castShadow=true; o.receiveShadow=true; parent.add(o); return o;
  };
  const sphere=(material,parent,pos,scale)=>mesh(new THREE.SphereGeometry(1,20,16),material,parent,pos,scale);
  const capsule=(material,parent,pos,r=0.12,len=0.3)=>mesh(new THREE.CapsuleGeometry(r,len,6,12),material,parent,pos);
  // Silhouette and layered outfit
  const body=sphere(cloth,g,[0,0.88,0],[0.34,0.43,0.23]);
  const chest=sphere(trim,g,[0,1.02,0.195],[0.23,0.19,0.045]);
  const belt=mesh(new THREE.TorusGeometry(0.27,0.035,8,24),dark,g,[0,0.66,0]); belt.rotation.x=Math.PI/2;
  const head=sphere(skin,g,[0,1.58,0.015],[0.34,0.39,0.29]);
  // Ears, cheeks, nose and expressive eyes
  sphere(skin,g,[-0.335,1.57,0],[0.07,0.095,0.07]); sphere(skin,g,[0.335,1.57,0],[0.07,0.095,0.07]);
  sphere(mat(0xf3a5a0),g,[-0.19,1.47,0.252],[0.075,0.045,0.025]); sphere(mat(0xf3a5a0),g,[0.19,1.47,0.252],[0.075,0.045,0.025]);
  sphere(skinShadow,g,[0,1.55,0.296],[0.045,0.055,0.045]);
  for(const x of [-0.12,0.12]){
    sphere(white,g,[x,1.64,0.257],[0.075,0.105,0.045]);
    sphere(iris,g,[x+0.012,1.635,0.296],[0.039,0.065,0.022]);
    sphere(dark,g,[x+0.016,1.635,0.315],[0.019,0.042,0.012]);
    sphere(white,g,[x+0.027,1.67,0.326],[0.012,0.018,0.008]);
    const brow=mesh(new THREE.BoxGeometry(0.105,0.025,0.025),hair,g,[x,1.77,0.255]); brow.rotation.z=x<0?0.12:-0.12;
  }
  // Smile curve
  const smile=mesh(new THREE.TorusGeometry(0.075,0.012,6,16,Math.PI),skinShadow,g,[0,1.43,0.275]); smile.rotation.z=Math.PI;
  // Hair silhouette and character-specific styling
  sphere(hair,g,[0,1.87,-0.015],[0.355,0.19,0.30]);
  const tuft=(x,y,z,sx,sy,sz,rot=0)=>{const t=mesh(new THREE.ConeGeometry(0.12,0.27,7),hair,g,[x,y,z],[sx,sy,sz]);t.rotation.z=rot;return t;};
  if(name==='Nobita'){
    // Original blue-scout hero: swept dark hair, bright collar, yellow neckerchief and utility pocket.
    for(let i=0;i<6;i++)tuft(-0.27+i*0.105,1.99+(i%3)*0.045,0.035,0.72,1.18,0.82,(i-2.5)*0.16);
    const collar=mesh(new THREE.ConeGeometry(0.13,0.22,5),mat(0xffdf69),g,[0,1.28,0.17]); collar.rotation.x=Math.PI;
    const scarf=mesh(new THREE.TorusGeometry(0.205,0.045,8,22),mat(0xffd34f),g,[0,1.28,0]); scarf.rotation.x=Math.PI/2;
    const pocket=mesh(new THREE.BoxGeometry(0.13,0.14,0.035),mat(0xffe58a),g,[0.2,0.91,0.218]);
    const shorts=mesh(new THREE.CylinderGeometry(0.29,0.3,0.23,16),mat(0x244b8e),g,[0,0.52,0]);
    shorts.scale.z=0.78;
  } else if(name==='Shizuka'){
    // Original pink adventurer: twin side ponytails, pearl hairband and layered skirt.
    for(const side of [-1,1]){
      sphere(hair,g,[side*0.31,1.58,-0.02],[0.12,0.3,0.14]);
      const tie=sphere(mat(0xff8fc7),g,[side*0.34,1.82,0.02],[0.095,0.075,0.08]);
      tie.rotation.z=side*0.25;
      sphere(mat(0xffd5e7),g,[side*0.34,1.82,0.085],[0.035,0.035,0.025]);
    }
    const fringe=mesh(new THREE.SphereGeometry(1,16,12),hair,g,[0,1.84,0.22],[0.29,0.13,0.12]);
    const headband=mesh(new THREE.TorusGeometry(0.29,0.025,8,24,Math.PI),mat(0xffd8eb),g,[0,1.78,0.02]);
    headband.rotation.x=Math.PI/2;
    const skirt=mesh(new THREE.ConeGeometry(0.42,0.46,18),cloth,g,[0,0.67,0]);
    skirt.scale.z=0.78;
    const hem=mesh(new THREE.TorusGeometry(0.34,0.025,8,24),trim,g,[0,0.45,0]); hem.rotation.x=Math.PI/2;
    const bow=sphere(mat(0xff8fc7),g,[0,1.27,-0.2],[0.14,0.09,0.07]);
  } else if(name==='Aria'){
    for(let i=0;i<5;i++){const a=(i/5)*Math.PI*2; sphere(hair,g,[Math.cos(a)*0.29,1.75+Math.sin(a)*0.09,Math.sin(a)*0.2],[0.11,0.19,0.12]);}
    const bow=sphere(mat(0xff78b8),g,[0.27,2.02,0.05],[0.16,0.09,0.07]); bow.rotation.z=-0.25;
    sphere(mat(0xffd5e7),g,[0.27,2.02,0.11],[0.045,0.045,0.025]);
  } else if(name==='Rex'){
    for(let i=0;i<5;i++)tuft(-0.22+i*0.11,2.02+(i%2)*0.05,0.03,0.8,1.25,0.85,(i-2)*0.18);
    const scarf=mesh(new THREE.TorusGeometry(0.22,0.055,8,20),mat(0xffb044),g,[0,1.31,0]);scarf.rotation.x=Math.PI/2;
    const cape=mesh(new THREE.ConeGeometry(0.34,0.78,4),mat(0xb93235),g,[0,0.88,-0.25]);cape.rotation.x=-0.18;
  } else if(name==='Luna'){
    for(let i=0;i<2;i++)sphere(hair,g,[i?0.29:-0.29,1.55,-0.02],[0.13,0.38,0.15]);
    const hat=mesh(new THREE.ConeGeometry(0.32,0.48,7),mat(0x5834a0),g,[0,2.08,0]);hat.rotation.z=-0.08;
    const brim=mesh(new THREE.TorusGeometry(0.31,0.045,8,24),mat(0xe7c8ff),g,[0,1.91,0]);brim.rotation.x=Math.PI/2;
    sphere(mat(0xffdf75,0.3,0.3),g,[0.19,2.18,0.12],[0.065,0.065,0.04]);
  } else if(name==='Zane'){
    for(let i=0;i<4;i++)tuft(-0.2+i*0.13,2.0+(i%2)*0.04,0.04,0.72,1.1,0.8,(i-1)*0.15);
    const visor=mesh(new THREE.BoxGeometry(0.52,0.09,0.08),mat(0x83eaff,0.25,0.45),g,[0,1.68,0.29]);
    sphere(mat(0xd9faff),g,[0,1.27,0.26],[0.12,0.12,0.05]);
  } else if(name==='Mia'){
    sphere(hair,g,[-0.3,1.58,-0.02],[0.13,0.39,0.16]);sphere(hair,g,[0.3,1.58,-0.02],[0.13,0.39,0.16]);
    const hat=mesh(new THREE.CylinderGeometry(0.28,0.32,0.12,16),mat(0x9a642f),g,[0,1.99,0]);
    const crown=mesh(new THREE.ConeGeometry(0.19,0.23,12),mat(0xc88a42),g,[0,2.13,0]);
    const satchel=mesh(new THREE.BoxGeometry(0.22,0.25,0.12),mat(0x80502b),g,[0.29,0.82,0.03]);satchel.rotation.z=-0.2;
  } else if(name==='Kai'){
    for(let i=0;i<5;i++)tuft(-0.24+i*0.12,2.0+(i%2)*0.05,0.03,0.75,1.1,0.8,(i-2)*0.16);
    const hood=sphere(mat(0x27583b),g,[0,1.85,-0.14],[0.4,0.32,0.25]);
    const leaf=mesh(new THREE.ConeGeometry(0.13,0.35,5),mat(0x6bc879),g,[0.25,2.02,0.02]);leaf.rotation.z=-0.6;
    const cape=mesh(new THREE.ConeGeometry(0.37,0.8,5),mat(0x276b49),g,[0,0.9,-0.26]);cape.rotation.x=-0.15;
  }
  // Jointed arms and legs: these are animated by CharacterRig.update().
  const limbs={};
  for(const side of [-1,1]){
    const arm=new THREE.Group();arm.position.set(side*0.31,1.13,0);g.add(arm);
    capsule(skin,arm,[0,-0.13,0],0.09,0.2);
    capsule(cloth,arm,[0,-0.32,0],0.105,0.19);
    sphere(skin,arm,[0,-0.47,0.015],[0.09,0.09,0.09]);
    const leg=new THREE.Group();leg.position.set(side*0.15,0.56,0);g.add(leg);
    capsule(dark,leg,[0,-0.12,0],0.105,0.22);
    mesh(new THREE.BoxGeometry(0.18,0.12,0.29),shoe,leg,[0,-0.29,0.07]);
    limbs[side<0?'leftArm':'rightArm']=arm;limbs[side<0?'leftLeg':'rightLeg']=leg;
  }
  g.userData.animationRig=limbs;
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
      const moving = action === 'walk' || action === 'run';
      const stride = moving ? Math.sin(this.bobPhase) * (action === 'run' ? 0.72 : 0.48) : Math.sin(this.bobPhase) * 0.035;
      const rig = this.model?.userData?.animationRig;
      if (rig) {
        rig.leftArm.rotation.x = stride;
        rig.rightArm.rotation.x = -stride;
        rig.leftLeg.rotation.x = -stride * 0.8;
        rig.rightLeg.rotation.x = stride * 0.8;
        if (action === 'jump' || action === 'fall') {
          rig.leftArm.rotation.z = 0.55; rig.rightArm.rotation.z = -0.55;
          rig.leftLeg.rotation.x = -0.25; rig.rightLeg.rotation.x = -0.25;
        } else {
          rig.leftArm.rotation.z = 0; rig.rightArm.rotation.z = 0;
        }
      }
      const bob = moving ? Math.abs(Math.sin(this.bobPhase)) * (action === 'run' ? 0.12 : 0.07) : Math.sin(this.bobPhase) * 0.025;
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
