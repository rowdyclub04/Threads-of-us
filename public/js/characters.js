// Original procedural 3D character builder and animation controller for Threads of Us.
// Character model assignments corrected for the eight-character roster.
// The two lead heroes are created entirely in Three.js geometry; no external model downloads.
// Includes outfit customization, unlockable accessories, expressive movement and name tags.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

const loader = new GLTFLoader();
const fbxLoader = new FBXLoader();
// FBXLoader resolves external FBX texture filenames relative to this folder.
fbxLoader.setResourcePath('/models/krish.fbm/');
let maxNameTagTextureSize = 6144;

// Set from the active renderer so labels never exceed the phone GPU's texture limit.
export function setNameTagMaxTextureSize(limit) {
  if (Number.isFinite(limit) && limit > 0) maxNameTagTextureSize = limit;
}
const templateCache = new Map();

function disposeCharacterTree(root, { geometry = true, textures = false } = {}) {
  if (!root) return;
  const geometries = new Set();
  const materials = new Set();
  const textureSet = new Set();
  root.traverse(object => {
    if (geometry && object.geometry && !geometries.has(object.geometry)) {
      geometries.add(object.geometry);
      object.geometry.dispose();
    }
    if (!object.material) return;
    const list = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of list) {
      if (!material || materials.has(material)) continue;
      materials.add(material);
      if (textures) {
        for (const value of Object.values(material)) {
          if (value?.isTexture && !textureSet.has(value)) {
            textureSet.add(value);
            value.dispose();
          }
        }
      }
      material.dispose();
    }
  });
}

export const CHARACTER_INFO = {
  Naman:{name:'Naman',role:'Classic Hero',title:'Brave Dreamer',file:'/models/nobita.glb',primaryColor:'#3a8cff',secondaryColor:'#ffe073',accentColor:'#66d1ff',hairColor:'#211b25',desc:'The original brave blue explorer.'},
  Shizuka:{name:'Shizuka',role:'Classic Heroine',title:'Graceful Light',file:'/models/shizuka.glb',primaryColor:'#ff7ec3',secondaryColor:'#fff2f9',accentColor:'#ffb5e0',hairColor:'#4a2639',desc:'The original clever pink adventurer.'},
  Punith:{name:'Punith',role:'New Hero',title:'Brave Companion',file:'/models/grab3d-cozy-character (5).glb',primaryColor:'#e85b4b',secondaryColor:'#ffe1a8',accentColor:'#ff9a70',hairColor:'#39251f',desc:'A brave new companion.'},
  Gnan:{name:'Gnan',role:'New Hero',title:'Clever Companion',file:'/models/grab3d-cozy-chef.glb',primaryColor:'#4caa78',secondaryColor:'#e1f7e8',accentColor:'#9ce5b7',hairColor:'#30243a',desc:'A clever new companion.'},
  Reyanshi:{name:'Reyanshi',role:'New Heroine',title:'Kind Adventurer',file:'/models/grab3d-cozy-character (3).glb',primaryColor:'#d96ab2',secondaryColor:'#ffe3f3',accentColor:'#ffadd8',hairColor:'#4a2639',desc:'A kind new friend joining the adventure.'},
  Krish:{name:'Krish',role:'New Hero',title:'Brave New Companion',file:'/models/krish.fbx',primaryColor:'#54b8ff',secondaryColor:'#e4f5ff',accentColor:'#8be0ff',hairColor:'#25202a',desc:'A new hero joining the Threads of Us adventure.'},
  Druid:{name:'Druid',role:'Forest Guardian',title:'Keeper of the Grove',file:'/models/Druid.glb',primaryColor:'#4caa78',secondaryColor:'#e1f7e8',accentColor:'#9ce5b7',hairColor:'#30243a',desc:'A guardian of the enchanted forest.'},
  Troll:{name:'Troll',role:'Mountain Guardian',title:'Stoneheart',file:'/models/troll-rigged.glb',primaryColor:'#718b76',secondaryColor:'#d5e2c8',accentColor:'#a8c59a',hairColor:'#34443a',desc:'A powerful companion from the mountains.'},
  Witch:{name:'Witch',role:'Arcane Adventurer',title:'Keeper of Spells',file:'/models/witch-rigged.glb',primaryColor:'#8664b8',secondaryColor:'#e8d8ff',accentColor:'#c29bff',hairColor:'#30243a',desc:'A mysterious spellcaster with a brave heart.'},
  Goblin:{name:'Goblin',role:'Clever Adventurer',title:'Quick-witted Scout',file:'/models/goblin-rigged.glb',primaryColor:'#75a84b',secondaryColor:'#e1f2c7',accentColor:'#b5df78',hairColor:'#33452a',desc:'A clever scout ready for the journey.'},
  Jyo:{name:'Jyo',role:'New Hero',title:'Bright Companion',file:'/models/jyo.glb',primaryColor:'#d96ab2',secondaryColor:'#ffe3f3',accentColor:'#ffadd8',hairColor:'#4a2639',desc:'Jyo joins the adventure with a fresh new look.'},
  Kairo:{name:'Kairo',role:'Sky Adventurer',title:'Pathfinder',file:'/models/kairo.glb',primaryColor:'#4b91c8',secondaryColor:'#d9efff',accentColor:'#8bd5ff',hairColor:'#26394a',desc:'A fearless pathfinder from beyond the clouds.'},
  Orc:{name:'Orc',role:'Battle Companion',title:'Ironheart',file:'/models/orc-rigged.glb',primaryColor:'#8b7552',secondaryColor:'#ead9b8',accentColor:'#c5a16a',hairColor:'#3d3023',desc:'A mighty companion with an unbreakable spirit.'},
};

const OUTFIT_PALETTES = {
  classic: null, // Uses character signature blue (Nobita) / pink (Shizuka)
  golden: { top: 0xffc83b, top2: 0xfff0aa, bottom: 0x8a5b12, glow: 0xffdf66 },
  emerald: { top: 0x2cc97f, top2: 0xaef7cf, bottom: 0x1c5c43, glow: 0x5effb0 },
  crystal: { top: 0x5ad8ff, top2: 0xdff8ff, bottom: 0x215c8a, glow: 0x8ce8ff },
  royal: { top: 0x9b5de5, top2: 0xffd34f, bottom: 0x3b1f66, shoes: 0xf2c94c, glow: 0xd8a8ff },
  sunset: { top: 0xff875e, top2: 0xffd16d, bottom: 0x8e3852, shoes: 0xffb347, glow: 0xff9a63 },
  ocean: { top: 0x27b8d4, top2: 0xa4f4ff, bottom: 0x145b82, shoes: 0x55e6ef, glow: 0x54e7ff },
  berry: { top: 0xe75b9b, top2: 0xffc4e2, bottom: 0x7e315f, shoes: 0xff8bc4, glow: 0xff79b8 },
  lava: { top: 0xf05b37, top2: 0xffca62, bottom: 0x6d2925, shoes: 0xff7a38, glow: 0xff5c2e },
  midnight: { top: 0x5964b8, top2: 0xb6c7ff, bottom: 0x252d59, shoes: 0x343b70, glow: 0x8d9aff },
  aurora: { top: 0x55c9a8, top2: 0xc8fff0, bottom: 0x246b65, shoes: 0x73e4c6, glow: 0x6affd1 },
  royalblue: { top: 0x397ee8, top2: 0xd5e7ff, bottom: 0x1d3d79, shoes: 0x75aaff, glow: 0x71aaff },
  starlight: { top: 0x9b72e8, top2: 0xffe0a8, bottom: 0x49336f, shoes: 0xffd16d, glow: 0xc59cff },
  mint: { top: 0x65c99b, top2: 0xe0ffe9, bottom: 0x2e765d, shoes: 0xf5fff8, glow: 0x7dffc0 },
  rosegold: { top: 0xd88a9e, top2: 0xffe0c9, bottom: 0x754354, shoes: 0xdcae8e, glow: 0xffb7c8 },
  cosmic: { top: 0x5740a8, top2: 0x8beeff, bottom: 0x29204f, shoes: 0x57bfe8, glow: 0x9a82ff }
};

function makeNameTag(text, colorHex) {
  const canvas = document.createElement('canvas');
  // Compact, crisp nameplate: a modest texture is enough for a short player name.
  const targetWidth = 2048;
  const scale = Math.min(1, maxNameTagTextureSize / targetWidth);
  canvas.width = Math.round(targetWidth * scale);
  canvas.height = Math.round(512 * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(20, 14, 42, 0.82)';
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 18;
  const x = 72, y = 96, w = 1904, h = 320, r = 160;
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
  ctx.font = 'bold 176px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(12, 8, 28, 0.95)';
  ctx.lineWidth = 12;
  ctx.strokeText(text.slice(0, 14), 1024, 256);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 18;
  ctx.fillText(text.slice(0, 14), 1024, 256);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true, depthWrite: false }));
  sprite.scale.set(2.25, 0.56, 1);
  sprite.position.set(0, 2.62, 0);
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
  } else if (outfitId === 'emerald' || outfitId === 'mint') {
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.065, 8, 18),
      new THREE.MeshStandardMaterial({ color: outfitId === 'mint' ? 0xe0fff0 : 0x3be08d, emissive: 0x0d4f2c })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.25;
    group.add(scarf);
  } else if (['ocean','berry','lava','midnight','aurora','royalblue','starlight','sunset','rosegold','cosmic'].includes(outfitId)) {
    const colors = {
      ocean: 0x9cf7ff, berry: 0xff9acb, lava: 0xff7b36, midnight: 0x9aaaff,
      aurora: 0x7dffd1, royalblue: 0x8fc4ff, starlight: 0xffd16d,
      sunset: 0xffc16b, rosegold: 0xffd0bd, cosmic: 0x8beeff
    };
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(outfitId === 'lava' ? 0.34 : 0.42, 0.035, 8, 26),
      new THREE.MeshBasicMaterial({ color: colors[outfitId] || 0xffffff, transparent: true, opacity: 0.88 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = outfitId === 'ocean' ? 1.35 : 2.35;
    ring.userData.spin = true;
    group.add(ring);
    if (outfitId === 'lava' || outfitId === 'berry' || outfitId === 'starlight') {
      const charm = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.12, 0),
        new THREE.MeshStandardMaterial({ color: colors[outfitId], emissive: colors[outfitId], emissiveIntensity: 0.35, metalness: 0.35 })
      );
      charm.position.set(0.34, 1.45, 0);
      group.add(charm);
    }
  }
  return group;
}

function buildFallbackCharacter(name, outfitId) {
  // Preserve the original Nobita and Shizuka fallback appearance from the
  // two-character version of Threads of Us. The original GLB models remain
  // the primary visuals; this is only shown if a GLB cannot be loaded.
  if (name === 'Naman' || name === 'Shizuka') {
    const info = CHARACTER_INFO[name];
    const g = new THREE.Group();
    const topColor = OUTFIT_PALETTES[outfitId]?.top ?? new THREE.Color(info.primaryColor).getHex();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffd7b8, roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1a24, roughness: 0.55 });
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

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1c1421 });
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    const eR = eL.clone();
    eL.position.set(-0.12, 1.56, 0.31);
    eR.position.set(0.12, 1.56, 0.31);
    g.add(eL, eR);

    const shoeMat = new THREE.MeshStandardMaterial({ color: name === 'Shizuka' ? 0xff7ec3 : 0x264488 });
    const fL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.34), shoeMat);
    const fR = fL.clone();
    fL.position.set(-0.16, 0.08, 0.04);
    fR.position.set(0.16, 0.08, 0.04);
    g.add(fL, fR);
    return g;
  }
  // Original, proportion-focused stylized human adventurers. The smaller head,
  // shaped torso, separated waist/legs, hands and layered clothing avoid the toy silhouette.
  const info = CHARACTER_INFO[name] || CHARACTER_INFO.Aria;
  const g = new THREE.Group();
  const mat = (color, roughness=0.72, metalness=0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const skin = mat(0xf0c6a9), skinLight = mat(0xffd9c2), skinShade = mat(0xc98f78);
  const hair = mat(info.hairColor || '#30243a', 0.58);
  const cloth = mat(OUTFIT_PALETTES[outfitId]?.top ?? info.primaryColor);
  const trim = mat(OUTFIT_PALETTES[outfitId]?.top2 ?? info.secondaryColor);
  const pants = mat(name === 'Mia' || name === 'Aria' || name === 'Luna' ? 0x343044 : 0x293448);
  const shoe = mat(info.accentColor, 0.5);
  const sole = mat(0x292631, 0.82);
  const white = mat(0xfff7f1), iris = mat(
    name === 'Luna' ? 0x8061b8 : name === 'Zane' ? 0x4aa6c5 : name === 'Mia' ? 0x79533d : 0x51404a
  );
  const dark = mat(0x302a35);
  const mesh = (geo, material, parent=g, pos=[0,0,0], scale=null) => {
    const o = new THREE.Mesh(geo, material);
    o.position.set(...pos);
    if (scale) o.scale.set(...scale);
    o.castShadow = true; o.receiveShadow = true; parent.add(o);
    return o;
  };
  const sphere = (material,parent,pos,scale) =>
    mesh(new THREE.SphereGeometry(1,28,20),material,parent,pos,scale);
  const capsule = (material,parent,pos,r=0.09,len=0.3) =>
    mesh(new THREE.CapsuleGeometry(r,len,8,16),material,parent,pos);

  // Human-like silhouette: narrow head, neck, shoulders, waist, hips and longer legs.
  sphere(skin,g,[0,1.64,0],[0.105,0.13,0.105]);
  const torso = capsule(cloth,g,[0,1.22,0],0.205,0.34);
  torso.scale.set(1.04,1.0,0.78);
  sphere(cloth,g,[0,1.40,0],[0.235,0.16,0.17]);
  sphere(cloth,g,[0,0.96,0],[0.19,0.16,0.135]);
  // Jacket seams, collar and a subtle waist belt.
  sphere(trim,g,[0,1.43,0.145],[0.105,0.105,0.025]);
  const placket = mesh(new THREE.BoxGeometry(0.018,0.39,0.012),trim,g,[0,1.2,0.163]);
  for (const y of [1.12,1.23,1.34]) sphere(trim,g,[0.035,y,0.174],[0.012,0.012,0.008]);
  const belt = mesh(new THREE.TorusGeometry(0.17,0.018,8,32),dark,g,[0,0.91,0]);
  belt.rotation.x=Math.PI/2;

  // Natural-sized head and facial features, all placed on the front (+Z).
  sphere(skin,g,[0,1.82,0],[0.225,0.285,0.205]);
  for (const side of [-1,1]) {
    sphere(skin,g,[side*0.222,1.81,0],[0.047,0.075,0.045]);
    sphere(skinShade,g,[side*0.236,1.81,0.016],[0.012,0.035,0.018]);
    sphere(skinLight,g,[side*0.095,1.72,0.177],[0.055,0.025,0.018]);
    // Soft eyelids, compact eyes, irises and catchlights.
    sphere(skinShade,g,[side*0.082,1.875,0.176],[0.064,0.074,0.026]);
    sphere(white,g,[side*0.082,1.879,0.194],[0.052,0.061,0.025]);
    sphere(iris,g,[side*0.077,1.876,0.216],[0.027,0.039,0.014]);
    sphere(dark,g,[side*0.077,1.876,0.227],[0.014,0.026,0.009]);
    sphere(white,g,[side*0.067,1.895,0.235],[0.008,0.011,0.006]);
    const brow=mesh(new THREE.CapsuleGeometry(0.012,0.065,4,8),hair,g,[side*0.082,1.966,0.181]);
    brow.rotation.z=side*0.12;
  }
  // Nose bridge and tip give the face a real profile instead of a flat cartoon mask.
  sphere(skinLight,g,[0,1.79,0.202],[0.026,0.055,0.035]);
  sphere(skin,g,[0,1.755,0.224],[0.035,0.027,0.034]);
  // Small curved smile.
  const smile=mesh(new THREE.TorusGeometry(0.043,0.006,6,20,Math.PI),skinShade,g,[0,1.685,0.194]);
  smile.rotation.z=Math.PI;

  // Hair cap plus individually shaped locks; character-specific silhouettes.
  sphere(hair,g,[0,2.015,-0.018],[0.232,0.145,0.21]);
  const lock=(x,y,z,sx,sy,sz,rot=0)=>{
    const o=sphere(hair,g,[x,y,z],[sx,sy,sz]); o.rotation.z=rot; return o;
  };
  if (name==='Aria') {
    lock(-0.12,2.01,0.14,0.12,0.10,0.09); lock(0,2.035,0.16,0.13,0.10,0.09);
    lock(0.12,2.01,0.14,0.12,0.10,0.09);
    lock(0.20,1.94,-0.015,0.075,0.18,0.08);
    const pony= new THREE.Group(); pony.position.set(0.13,2.10,-0.12); g.add(pony);
    sphere(hair,pony,[0,0.09,-0.05],[0.12,0.16,0.12]);
    sphere(mat(0xff78b8),g,[0.14,2.13,-0.12],[0.11,0.07,0.075]);
    sphere(mat(0xffd5e7),g,[0.14,2.13,-0.045],[0.028,0.028,0.018]);
  } else if (name==='Rex') {
    for(let i=0;i<5;i++) { const t=mesh(new THREE.ConeGeometry(0.065,0.22,8),hair,g,[-0.16+i*0.08,2.12,0.04]); t.rotation.z=(i-2)*0.18; }
    const scarf=mesh(new THREE.TorusGeometry(0.19,0.035,8,24),mat(0xffb044),g,[0,1.52,0]); scarf.rotation.x=Math.PI/2;
    const tail=mesh(new THREE.ConeGeometry(0.18,0.56,8),mat(0xb93235),g,[0,1.12,-0.19]); tail.rotation.x=-0.18;
  } else if (name==='Luna') {
    lock(-0.19,1.83,-0.03,0.075,0.24,0.09); lock(0.19,1.83,-0.03,0.075,0.24,0.09);
    const brim=mesh(new THREE.CylinderGeometry(0.30,0.30,0.035,32),mat(0x5834a0),g,[0,2.105,0]);
    const hat=mesh(new THREE.ConeGeometry(0.19,0.36,24),mat(0x5834a0),g,[0,2.29,0]);
    sphere(mat(0xffdf75,0.3,0.3),g,[0.16,2.24,0.12],[0.045,0.045,0.035]);
  } else if (name==='Zane') {
    for(let i=0;i<4;i++) { const t=mesh(new THREE.ConeGeometry(0.055,0.16,7),hair,g,[-0.13+i*0.085,2.12,0.035]); t.rotation.z=(i-1.5)*0.12; }
    const visor=mesh(new THREE.BoxGeometry(0.34,0.045,0.045),mat(0x83eaff,0.25,0.35),g,[0,1.89,0.205]);
    sphere(mat(0xd9faff),g,[0,1.52,0.16],[0.075,0.075,0.035]);
  } else if (name==='Mia') {
    lock(-0.21,1.80,-0.015,0.075,0.25,0.09); lock(0.21,1.80,-0.015,0.075,0.25,0.09);
    mesh(new THREE.CylinderGeometry(0.23,0.25,0.075,24),mat(0x9a642f),g,[0,2.105,0]);
    mesh(new THREE.CylinderGeometry(0.16,0.19,0.16,24),mat(0xc88a42),g,[0,2.20,0]);
    const strap=mesh(new THREE.BoxGeometry(0.035,0.56,0.025),mat(0x80502b),g,[0.17,1.16,0.17]); strap.rotation.z=-0.32;
    mesh(new THREE.BoxGeometry(0.16,0.19,0.09),mat(0x80502b),g,[0.23,0.98,0.10]);
  } else if (name==='Kai') {
    for(let i=0;i<5;i++) { const t=mesh(new THREE.ConeGeometry(0.06,0.18,7),hair,g,[-0.16+i*0.08,2.11,0.04]); t.rotation.z=(i-2)*0.14; }
    sphere(mat(0x27583b),g,[0,1.99,-0.11],[0.27,0.22,0.16]);
    const leaf=mesh(new THREE.ConeGeometry(0.075,0.22,7),mat(0x6bc879),g,[0.18,2.12,0.05]); leaf.rotation.z=-0.55;
    const cape=mesh(new THREE.ConeGeometry(0.25,0.68,8),mat(0x276b49),g,[0,1.10,-0.19]); cape.rotation.x=-0.14;
  }

  // Longer legs, shaped sleeves, palms and individual fingers. Arms/legs stay rigged.
  const limbs={};
  for (const side of [-1,1]) {
    const arm=new THREE.Group(); arm.position.set(side*0.235,1.43,0); g.add(arm);
    const upper=capsule(cloth,arm,[0,-0.16,0],0.075,0.22); upper.rotation.z=side*0.05;
    capsule(skin,arm,[0,-0.34,0],0.061,0.16);
    sphere(skin,arm,[0,-0.455,0.018],[0.065,0.075,0.055]);
    for(let f=0;f<4;f++) {
      const finger=capsule(skin,arm,[side*(f-1.5)*0.024,-0.51,0.035],0.012,0.045);
      finger.rotation.z=side*(f-1.5)*0.08;
    }
    const leg=new THREE.Group(); leg.position.set(side*0.105,0.84,0); g.add(leg);
    capsule(pants,leg,[0,-0.20,0],0.078,0.28);
    sphere(pants,leg,[0,-0.37,0],[0.08,0.09,0.08]);
    mesh(new THREE.BoxGeometry(0.15,0.085,0.27),shoe,leg,[0,-0.43,0.075]);
    mesh(new THREE.BoxGeometry(0.155,0.025,0.275),sole,leg,[0,-0.474,0.075]);
    limbs[side<0?'leftArm':'rightArm']=arm;
    limbs[side<0?'leftLeg':'rightLeg']=leg;
  }
  // Signature outfit details that remain visible from the turntable.
  if(name==='Aria') {
    sphere(trim,g,[0,1.23,0.178],[0.07,0.07,0.025]);
  }
  if(name==='Rex') {
    sphere(mat(0xffd15c),g,[0,1.23,0.18],[0.075,0.075,0.025]);
  }
  g.userData.animationRig=limbs;
  return g;
}

function applyOutfitMaterials(model, characterName, outfitId) {
  const palette = OUTFIT_PALETTES[outfitId];
  const isShizuka = characterName === 'Shizuka';
  const sigTop = isShizuka ? 0xff70b8 : 0x2f88ff;
  const sigTop2 = isShizuka ? 0xffe4f3 : 0xffe066;
  const sigBottom = isShizuka ? 0xff9bd2 : 0x274d8f;

  model.traverse(obj => {
    if (!obj.isMesh || !obj.material) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    // Re-equipping an outfit replaces per-character material clones. Dispose
    // only clones we created previously; never dispose the cached GLB materials.
    for (const previous of mats) {
      if (previous?.userData?.characterInstanceMaterial) previous.dispose();
    }
    const cloned = mats.map(m => {
      const mat = m.clone();
      mat.userData.characterInstanceMaterial = true;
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
        mat.color.setHex(palette?.shoes ?? (isShizuka ? 0xd85a9a : 0x264488));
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

// Measure the rendered character, including the current skinned-mesh pose.
// Box3.setFromObject() can use the unskinned source geometry bounds for GLBs,
// which makes some rigged marketplace models normalize to wildly different sizes.
function getRenderedCharacterBounds(model) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  let hasBounds = false;

  model.traverse(object => {
    if (!object.isMesh || !object.visible || !object.geometry) return;

    let localBounds = null;
    if (object.isSkinnedMesh) {
      object.skeleton?.update();
      object.computeBoundingBox();
      localBounds = object.boundingBox;
    } else {
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
      localBounds = object.geometry.boundingBox;
    }
    if (!localBounds || localBounds.isEmpty()) return;

    const worldBounds = localBounds.clone().applyMatrix4(object.matrixWorld);
    if (!Number.isFinite(worldBounds.min.x) || !Number.isFinite(worldBounds.min.y) ||
        !Number.isFinite(worldBounds.min.z) || !Number.isFinite(worldBounds.max.x) ||
        !Number.isFinite(worldBounds.max.y) || !Number.isFinite(worldBounds.max.z)) return;

    if (!hasBounds) {
      bounds.copy(worldBounds);
      hasBounds = true;
    } else {
      bounds.union(worldBounds);
    }
  });

  return hasBounds ? bounds : new THREE.Box3().setFromObject(model);
}

async function loadRawTemplate(characterName) {
  const info = CHARACTER_INFO[characterName] || CHARACTER_INFO.Naman;
  if (!info.file) throw new Error('Procedural character model');
  if (templateCache.has(info.file)) return templateCache.get(info.file);

  // Keep the existing GLB loading path unchanged; Krish is loaded independently
  // through Three.js FBXLoader because the supplied source asset is FBX.
  const promise = new Promise((resolve, reject) => {
    if (info.file.toLowerCase().endsWith('.fbx')) {
      fbxLoader.load(info.file, scene => resolve({ scene, animations: scene.animations || [] }), undefined, reject);
    } else {
      loader.load(info.file, resolve, undefined, reject);
    }
  });
  templateCache.set(info.file, promise);
  return promise;
}

export class CharacterRig {
  constructor(characterName, { label = '', outfitId = 'classic', isLocal = false } = {}) {
    this.characterName = CHARACTER_INFO[characterName] ? characterName : 'Naman';
    this.outfitId = outfitId;
    this.isLocal = isLocal;
    this.info = CHARACTER_INFO[this.characterName];
    // Use the public character name for the floating in-game nameplate.
    if (label === this.characterName) label = this.info.name || label;

    this.root = new THREE.Group();
    this.visual = new THREE.Group();
    this.root.add(this.visual);

    // No character uses a ground glow/ring; keep the floor visually natural.
    this.glowRing = null;

    this.accessory = buildAccessory(this.outfitId);
    this.root.add(this.accessory);

    this.nameTag = label ? makeNameTag(label, this.info.primaryColor) : null;
    if (this.nameTag) this.root.add(this.nameTag);

    this.mixer = null;
    this.actions = {};
    this.currentAction = '';
    this.loaded = false;
    this.fallback = false;
    this.disposed = false;
    this.modelIsGltf = false;
    this.squash = 1;
    this.bobPhase = 0;
    this.gaitPhase = 0;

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

      if (this.characterName === 'Krish') {
        // Preserve and sharpen the supplied samurai PBR textures on mobile and desktop.
        const textureAnisotropy = 8;
        model.traverse(object => {
          if (!object.isMesh || !object.material) return;
          object.castShadow = true;
          object.receiveShadow = true;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
              const texture = material[key];
              if (!texture?.isTexture) continue;
              texture.generateMipmaps = true;
              texture.minFilter = THREE.LinearMipmapLinearFilter;
              texture.magFilter = THREE.LinearFilter;
              texture.anisotropy = textureAnisotropy;
              if (key === 'map' || key === 'emissiveMap') texture.colorSpace = THREE.SRGBColorSpace;
              texture.needsUpdate = true;
            }
            material.needsUpdate = true;
          }
        });
      }
      applyOutfitMaterials(model, this.characterName, this.outfitId);
      // SkeletonUtils clones share GLB geometry and source image textures with
      // the cached template. Mark those shared GPU assets so scene cleanup never
      // disposes them while another player/level may still be using the template.
      model.traverse(object => {
        if (object.geometry) {
          object.geometry.userData.sharedCharacterTemplate = true;
        }
        if (!object.material) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          for (const value of Object.values(material)) {
            if (value?.isTexture) value.userData.sharedCharacterTemplate = true;
          }
          if (material.uniforms) {
            for (const uniform of Object.values(material.uniforms)) {
              if (uniform?.value?.isTexture) {
                uniform.value.userData.sharedCharacterTemplate = true;
              }
            }
          }
        }
      });
      // A level/menu may have been exited while the model was downloading.
      // Never attach late GPU resources to a rig that has already been disposed.
      if (this.disposed) {
        disposeCharacterTree(model, { geometry: false, textures: false });
        return this;
      }

      // Normalize from visible, posed mesh bounds so each supplied GLB keeps
      // its own silhouette while fitting the same playable height.
      const box = getRenderedCharacterBounds(model);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const measuredHeight = size.y;
      if (!Number.isFinite(measuredHeight) || measuredHeight < 0.01) {
        throw new Error(`Could not measure visible model bounds for ${this.characterName}`);
      }
      const targetCharacterHeight = (['Druid','Troll','Witch','Goblin','Jyo','Kairo','Orc','Krish'].includes(this.characterName)) ? 2.42 : 2.15;
      const scale = targetCharacterHeight / measuredHeight;
      model.scale.setScalar(scale);
      model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
      model.updateMatrixWorld(true);

      // Replace and release the procedural placeholder before attaching the GLB.
      if (this.model) {
        this.visual.remove(this.model);
        disposeCharacterTree(this.model, { geometry: true, textures: true });
      }
      this.model = model;
      this.modelIsGltf = true;
      this.visual.add(model);

      // Cache humanoid rest poses for every rigged character. If a model has no
      // authored jump clip, these bones create a responsive take-off and landing pose.
      this.jumpBones = [];
      model.traverse(object => {
        if (!object.isBone) return;
        // All seven newly added GLBs use the same 24-joint humanoid rig:
        // LeftArm/RightArm, LeftForeArm/RightForeArm, LeftUpLeg/RightUpLeg,
        // LeftLeg/RightLeg, Spine/Spine01/Spine02 and Hips.
        // Match forearms before arms: "ForeArm" also ends in "Arm".
        const name = object.name.toLowerCase().replace(/[^a-z0-9]/g, '');
        const side = name.includes('left') ? 'left' : name.includes('right') ? 'right' : '';
        let pose = null;
        if (side && (name.includes('forearm') || name.includes('lowerarm'))) pose = side + 'Forearm';
        else if (side && (name.includes('upleg') || name.includes('thigh'))) pose = side + 'Leg';
        else if (side && (name.endsWith('leg') || name.includes('calf') || name.includes('knee'))) pose = side + 'Knee';
        else if (side && (name.endsWith('arm') || name.includes('upperarm'))) pose = side + 'Arm';
        else if (name.includes('spine') || name.includes('chest')) pose = 'spine';
        else if (name === 'hips' || name === 'pelvis') pose = 'hips';
        if (pose) this.jumpBones.push({ pose, bone: object, rest: object.rotation.clone() });
      });
      this.jumpPoseBlend = 0;

      // These imported GLBs store their animated joints beneath an Armature
      // node. Bind the mixer to that exact animated hierarchy instead of the
      // outer scene wrapper so every authored bone track resolves directly.
      const animationRoot = model.getObjectByName('Armature') || model;
      this.mixer = new THREE.AnimationMixer(animationRoot);
      this.actions = {};
      for (const clip of gltf.animations) {
        const key = String(clip.name || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
        const act = this.mixer.clipAction(clip);
        if (key.includes('idle') || key.includes('stand')) {
          this.actions.idle = act;
        } else if (key === 'walk' || key.includes('walking') || key.includes('walkcycle')) {
          this.actions.walk = act;
          act.setLoop(THREE.LoopRepeat, Infinity);
          act.clampWhenFinished = false;
        } else if (key === 'run' || key.includes('running') || key.includes('runcycle') || key.includes('sprint')) {
          this.actions.run = act;
          act.setLoop(THREE.LoopRepeat, Infinity);
          act.clampWhenFinished = false;
        } else if (key.includes('wave') || key.includes('interact')) {
          this.actions.wave = act;
        } else if (key.includes('jump')) {
          act.setLoop(THREE.LoopOnce);
          act.clampWhenFinished = true;
          this.actions.jump = act;
        }
      }
      // Do not mislabel the first locomotion clip (often "run") as idle.
      // Models without an idle clip should stand still when no input is held.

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
    } else if (this.fallback) {
      const previousModel = this.model;
      this.model = buildFallbackCharacter(this.characterName, outfitId);
      this.visual.remove(previousModel);
      this.visual.add(this.model);
      disposeCharacterTree(previousModel, { geometry: true, textures: true });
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
    // Krish's supplied FBX contains walk and run clips but no idle clip.
    // Leave the model still while idle instead of accidentally playing its walk cycle.
    if (this.characterName === 'Krish' && name === 'idle' && !this.actions.idle) {
      if (this.currentAction && this.actions[this.currentAction]) this.actions[this.currentAction].fadeOut(0.14);
      this.currentAction = '';
      return;
    }
    if ((name === 'jump' || name === 'fall') && !this.actions.jump && this.jumpBones?.length) {
      // Do not let the walk clip keep running in mid-air; the pose is handled below.
      if (this.currentAction && this.actions[this.currentAction]) this.actions[this.currentAction].fadeOut(0.08);
      this.currentAction = '';
      return;
    }
    // These seven supplied GLBs have walk/run clips but no idle clip.
    // Never fall back to the first available locomotion clip for idle:
    // doing so makes a character play a walk/run cycle while standing still
    // and can mask the intended action transitions.
    if (name === 'idle' && !this.actions.idle) {
      if (this.currentAction && this.actions[this.currentAction]) {
        this.actions[this.currentAction].fadeOut(0.12);
      }
      this.currentAction = '';
      return;
    }
    if (!this.actions[target]) {
      if (name === 'run' && this.actions.walk) target = 'walk';
      else if (name === 'walk' && this.actions.run) target = 'run';
      else target = this.actions.idle ? 'idle' : '';
    }
    if (!target || !this.actions[target]) return;
    const next = this.actions[target];
    // A previous transition or mixer stop can leave the selected action inactive.
    // Only skip work when the expected action is genuinely still running.
    if (!force && this.currentAction === target && next.isRunning() && !next.paused) return;

    next.enabled = true;
    next.paused = false;
    next.reset().setEffectiveWeight(1);
    // The supplied FBX walk/run clips were authored at a slower cadence than
    // the game's movement. Keep Krish's feet in sync with his travel speed.
    const suppliedClipSpeed = this.characterName === 'Krish'
      ? (target === 'walk' ? 1.32 : target === 'run' ? 1.16 : 1)
      : (['Druid','Troll','Witch','Goblin','Jyo','Kairo','Orc'].includes(this.characterName)
          ? (target === 'walk' ? 1.10 : target === 'run' ? 1.63 : 1)
          : 1);
    next.setEffectiveTimeScale(suppliedClipSpeed).fadeIn(0.14).play();
    if (this.currentAction && this.actions[this.currentAction] && this.actions[this.currentAction] !== next) {
      this.actions[this.currentAction].fadeOut(0.14);
    }
    this.currentAction = target;
  }

  update(dt, { action = 'idle', facing = 1, vy = 0, hurtTimer = 0 } = {}) {
    if (this.mixer) this.mixer.update(dt);

    // Seven supplied GLBs have authored walk/run clips but no jump clip.
    // Their shared humanoid skeleton is driven with a distinct, blended jump pose.
    const proceduralHumanoidNames = ['Druid','Troll','Witch','Goblin','Jyo','Kairo','Orc'];
    const useProceduralHumanoid = proceduralHumanoidNames.includes(this.characterName) && this.jumpBones?.length;

    if (this.jumpBones?.length && !this.actions.jump && !useProceduralHumanoid) {
      const airborne = action === 'jump' || action === 'fall';
      const targetBlend = airborne ? 1 : 0;
      this.jumpPoseBlend = THREE.MathUtils.damp(this.jumpPoseBlend || 0, targetBlend, 15, dt);
      const blend = this.jumpPoseBlend;
      if (blend > 0.001) {
        const phase = action === 'fall' ? 'descend' : (vy > 5 ? 'takeoff' : vy > 0.8 ? 'rise' : 'apex');
        const pose = phase === 'takeoff'
          ? { arm: 0.16, forearm: -0.10, leg: 0.30, knee: -0.16, spine: -0.12, hips: -0.08 }
          : phase === 'rise'
            ? { arm: -0.62, forearm: -0.30, leg: 0.42, knee: -0.68, spine: -0.08, hips: 0.04 }
            : phase === 'apex'
              ? { arm: -0.78, forearm: -0.38, leg: 0.48, knee: -0.82, spine: -0.10, hips: 0.06 }
              : { arm: -0.42, forearm: -0.18, leg: 0.22, knee: -0.46, spine: 0.04, hips: 0.02 };
        for (const item of this.jumpBones) {
          item.bone.rotation.copy(item.rest);
          if (item.pose === 'leftArm') {
            item.bone.rotation.x += pose.arm * blend;
            item.bone.rotation.z += 0.18 * blend;
          } else if (item.pose === 'rightArm') {
            item.bone.rotation.x += pose.arm * blend;
            item.bone.rotation.z -= 0.18 * blend;
          } else if (item.pose === 'leftForearm') {
            item.bone.rotation.x += pose.forearm * blend;
            item.bone.rotation.z += 0.08 * blend;
          } else if (item.pose === 'rightForearm') {
            item.bone.rotation.x += pose.forearm * blend;
            item.bone.rotation.z -= 0.08 * blend;
          } else if (item.pose === 'leftLeg') {
            item.bone.rotation.x += pose.leg * blend;
          } else if (item.pose === 'rightLeg') {
            item.bone.rotation.x += (pose.leg * 0.82) * blend;
          } else if (item.pose === 'leftKnee') {
            item.bone.rotation.x += pose.knee * blend;
          } else if (item.pose === 'rightKnee') {
            item.bone.rotation.x += (pose.knee * 0.88) * blend;
          } else if (item.pose === 'spine') {
            item.bone.rotation.x += pose.spine * blend;
          } else if (item.pose === 'hips') {
            item.bone.rotation.x += pose.hips * blend;
          }
        }
      } else if (this.jumpPoseBlend < 0.001) {
        for (const item of this.jumpBones) item.bone.rotation.copy(item.rest);
      }
    }

    // These seven imported humanoid GLBs have authored walk/run clips, but their
    // clip bindings can leave the visible skeleton in its rest pose. Apply a
    // deterministic in-place gait to the known humanoid joints after mixer.update
    // so walking, sprinting and jumping always produce visible limb motion.
    if (useProceduralHumanoid) {
      const moving = action === 'walk' || action === 'run';
      const airborne = action === 'jump' || action === 'fall';
      const running = action === 'run';
      this.gaitPhase += dt * (running ? 13.5 : 8.5);
      const stride = moving ? Math.sin(this.gaitPhase) * (running ? 0.78 : 0.48) : 0;
      const oppositeStride = -stride;
      const kneeLeft = moving ? Math.max(0, Math.sin(this.gaitPhase + Math.PI / 2)) * (running ? 0.62 : 0.34) : 0;
      const kneeRight = moving ? Math.max(0, Math.sin(this.gaitPhase - Math.PI / 2)) * (running ? 0.62 : 0.34) : 0;
      const airPhase = action === 'fall' ? 'descend' : (vy > 5 ? 'takeoff' : vy > 0.8 ? 'rise' : 'apex');
      const airPose = airPhase === 'takeoff'
        ? { arm: 0.18, forearm: -0.12, leg: 0.24, knee: -0.12, spine: -0.10, hips: -0.04 }
        : airPhase === 'rise'
          ? { arm: -0.68, forearm: -0.34, leg: 0.38, knee: -0.58, spine: -0.08, hips: 0.03 }
          : airPhase === 'apex'
            ? { arm: -0.82, forearm: -0.42, leg: 0.46, knee: -0.72, spine: -0.10, hips: 0.05 }
            : { arm: -0.46, forearm: -0.20, leg: 0.20, knee: -0.38, spine: 0.03, hips: 0.02 };

      for (const item of this.jumpBones) {
        item.bone.rotation.copy(item.rest);
        if (airborne) {
          if (item.pose === 'leftArm' || item.pose === 'rightArm') {
            item.bone.rotation.x += airPose.arm;
            item.bone.rotation.z += item.pose === 'leftArm' ? 0.18 : -0.18;
          } else if (item.pose === 'leftForearm' || item.pose === 'rightForearm') {
            item.bone.rotation.x += airPose.forearm;
          } else if (item.pose === 'leftLeg' || item.pose === 'rightLeg') {
            item.bone.rotation.x += airPose.leg * (item.pose === 'leftLeg' ? 1 : 0.84);
          } else if (item.pose === 'leftKnee' || item.pose === 'rightKnee') {
            item.bone.rotation.x += airPose.knee * (item.pose === 'leftKnee' ? 1 : 0.88);
          } else if (item.pose === 'spine') {
            item.bone.rotation.x += airPose.spine;
          } else if (item.pose === 'hips') {
            item.bone.rotation.x += airPose.hips;
          }
        } else if (moving) {
          if (item.pose === 'leftArm') item.bone.rotation.x += stride;
          else if (item.pose === 'rightArm') item.bone.rotation.x += oppositeStride;
          else if (item.pose === 'leftForearm') item.bone.rotation.x += -0.10 + Math.max(0, stride) * 0.16;
          else if (item.pose === 'rightForearm') item.bone.rotation.x += -0.10 + Math.max(0, oppositeStride) * 0.16;
          else if (item.pose === 'leftLeg') item.bone.rotation.x += oppositeStride * 0.92;
          else if (item.pose === 'rightLeg') item.bone.rotation.x += stride * 0.92;
          else if (item.pose === 'leftKnee') item.bone.rotation.x += -kneeLeft;
          else if (item.pose === 'rightKnee') item.bone.rotation.x += -kneeRight;
          else if (item.pose === 'spine') item.bone.rotation.x += running ? -0.10 : -0.035;
          else if (item.pose === 'hips') item.bone.rotation.y += Math.sin(this.gaitPhase) * 0.045;
        }
      }
    }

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
    if (this.disposed) return;
    this.disposed = true;
    this.mixer?.stopAllAction();

    // GLB clones share source geometry and image textures with the cached
    // template, so release only their per-character cloned materials.
    // Procedural fallback meshes own their geometry and can be fully released.
    disposeCharacterTree(this.model, {
      geometry: !this.modelIsGltf,
      textures: !this.modelIsGltf
    });
    disposeCharacterTree(this.accessory, { geometry: true, textures: true });

    if (this.nameTag) {
      this.nameTag.material.map?.dispose();
      this.nameTag.material.dispose();
    }
    if (this.glowRing) {
      this.glowRing.geometry.dispose();
      this.glowRing.material.dispose();
    }
  }
}
