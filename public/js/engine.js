// Core 3D Gameplay Engine + Live Showcase + Character Turntable Preview
// Powered by Three.js + real GLB models + solid physics & cooperative puzzle mechanics.

import * as THREE from 'three';
import { getLevelData, getWorld } from './levels.js';
import { CharacterRig, setNameTagMaxTextureSize } from './characters.js';
import {
  populateWorldScenery,
  createParticleField,
  updateParticleField,
  buildCastle,
  createThreadLine,
  updateThreadLine
} from './worlds.js';

const PLAYER_HALF_W = 0.42;
const PLAYER_HEIGHT = 2.0;
const COYOTE_TIME = 0.13;
const JUMP_BUFFER = 0.13;

export class GameEngine {
  constructor({ container, audio, callbacks }) {
    this.container = container;
    this.audio = audio;
    this.cb = callbacks || {};

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.clock = new THREE.Clock();
    this.rafId = null;

    this.mode = 'showcase'; // 'showcase' | 'playing' | 'paused' | 'cinematic' | 'victory' | 'gameover'
    // Adaptive 6K-capable rendering: use native display density, up to 6144
    // physical pixels across. Lower-resolution displays are not wastefully upscaled.
    this.isMobileDevice = window.matchMedia?.('(max-width: 760px), (pointer: coarse)').matches || false;
    this.quality = 'high';
    this.cameraShakeEnabled = true;
    this.cameraModes = ['side', 'behind', 'front', 'cinematic'];
    this.cameraMode = 'side';
    this.cameraOrbit = 0;

    this.level = null;
    this.world = null;
    this.levelStartTime = 0;
    this.elapsedLevelTime = 0;

    // Input state
    this.input = { left: false, right: false, up: false, run: false, interactPressed: false, jumpPressed: false };
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;

    // Local player state
    this.local = {
      x: 0, y: 1, z: 0,
      vx: 0, vy: 0,
      facing: 1,
      grounded: false,
      onLadder: false,
      hp: this.heroPerk === 'heart' ? 4 : 3, maxHp: this.heroPerk === 'heart' ? 4 : 3,
      hurtTimer: 0,
      coins: 0,
      stamina: 100,
      airJumpsRemaining: this.heroPerk === 'air' ? 2 : 1,
      stars: 0,
      chestsOpened: 0,
      keysHeld: new Set(),
      action: 'idle',
      checkpoint: { x: 0, y: 1 },
      stepTimer: 0,
      interactTimer: 0,
      standingOn: null
    };

    // Remote partner state
    this.remoteState = {
      active: false,
      name: 'Partner',
      character: 'Shizuka',
      outfit: 'classic',
      x: 0, y: 1, z: 0,
      facing: 1,
      action: 'idle',
      vy: 0,
      helpRequested: false
    };
    this.reviveAttempt = null;

    this.localRig = null;
    this.remoteRig = null;
    this.threadLine = null;
    this.particleField = null;
    this.sceneryAnim = null;
    this.bursts = [];
    this.shakeTimer = 0;
    this.shakeStrength = 0;

    // Runtime world objects
    this.movingObjs = [];
    this.collapsingObjs = [];
    this.rockObjs = [];
    this.spikeObjs = [];
    this.switchObjs = [];
    this.doorObjs = [];
    this.keyObjs = [];
    this.chestObjs = [];
    this.coinObjs = [];
    this.starObjs = [];
    this.heartObjs = [];
    this.checkpointObjs = [];
    this.bossObj = null; this.ziplineObj = null; this.ziplineTimer = 0; this.goalPortal = null;
    this.waterMeshes = [];

    // Shared co-op state tracking
    this.collectedIds = new Set();
    this.activatedSwitches = new Set();
    this.lockedSwitches = new Set(); // Solo "Thread Echo" locked switches so solo players can beat co-op gates
    this.openedDoors = new Set();
    this.openedChests = new Set();
    this.triggeredCheckpoints = new Set();
    this.hasPartner = false;
    this.isMultiplayer = false;
    this.downed = false;
    this.downedTimer = 0;
    this.teamBoostTimer = 0;
    this.myCharacter = 'Nobita';
    this.myOutfit = 'classic';
    this.myName = 'Nobita';

    this.cinematicTimer = 0;
    this.gamepadPrevious = { jump: false, interact: false };
    this.onResizeBound = () => this.resize();
    this.onContextLostBound = event => {
      event.preventDefault();
      this.wasPlayingBeforeContextLoss = this.mode === 'playing';
      if (this.wasPlayingBeforeContextLoss) this.mode = 'paused';
      this.cb.onNotice?.('Graphics paused while the device restores its 3D display. Please wait…');
    };
    this.onContextRestoredBound = () => {
      this.resize();
      if (this.wasPlayingBeforeContextLoss) {
        this.mode = 'playing';
        this.wasPlayingBeforeContextLoss = false;
      }
      this.cb.onNotice?.('3D graphics restored. Welcome back!');
    };
    window.addEventListener('resize', this.onResizeBound);
    this._handleGamepadConnected = event => {
      if (event.gamepad) this.cb.onNotice?.('Controller connected. Use the stick or D-pad to move.');
    };
    this._handleVisibilityChange = () => {
      if (document.hidden) {
        this.clearInputs();
        if (this.rafId !== null) cancelAnimationFrame(this.rafId);
        this.rafId = null;
      } else if (!this.renderingSuspended && this.rafId === null) {
        this.clock.start();
        this.resize();
        this._loop();
      }
    };
    document.addEventListener('visibilitychange', this._handleVisibilityChange);
    window.addEventListener('pageshow', this._handleVisibilityChange);
    this._handleGamepadDisconnected = () => {
      this.input.left = false; this.input.right = false; this.input.run = false;
      this.cb.onNotice?.('Controller disconnected.');
    };
    window.addEventListener('gamepadconnected', this._handleGamepadConnected);
    window.addEventListener('gamepaddisconnected', this._handleGamepadDisconnected);

    this._initRenderer();
    this.enterShowcase();
    this._loop();
  }

  _initRenderer() {
    this.scene = new THREE.Scene();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(this.isMobileDevice ? 52 : 52, w / h, 0.1, 320);
    this.camera.position.set(0, 4.5, 16);

    this.renderer = new THREE.WebGLRenderer({
      // Phones use a lighter WebGL context to avoid exhausting mobile GPU memory.
      // Desktop keeps hardware antialiasing and the full visual profile.
      antialias: !this.isMobileDevice,
      alpha: false,
      powerPreference: this.isMobileDevice ? 'low-power' : 'high-performance',
      stencil: false,
      depth: true
    });
    this.renderer.setSize(w, h);
    setNameTagMaxTextureSize(this.renderer.capabilities.maxTextureSize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound, false);
    this.renderer.shadowMap.enabled = !this.isMobileDevice;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // Slightly brighter mobile exposure helps character faces and outfits read clearly
    // without enabling expensive mobile shadows or oversized render buffers.
    this.renderer.toneMappingExposure = this.isMobileDevice ? 1.15 : 1.08;
    this.applyQuality(this.quality);

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // The mobile portrait fallback rotates #canvas-root to landscape dimensions.
    // Observe the actual container box so Three.js updates its drawing buffer and
    // camera aspect after that CSS rotation (window resize alone is not sufficient).
    if (typeof ResizeObserver !== 'undefined') {
      this.containerResizeObserver = new ResizeObserver(() => this.resize());
      this.containerResizeObserver.observe(this.container);
    }
  }

  applyQuality(quality = this.requestedQuality || 'high') {
    const allowed = ['low', 'medium', 'high'];
    if (allowed.includes(quality)) this.requestedQuality = quality;
    else if (!allowed.includes(this.requestedQuality)) this.requestedQuality = 'high';
    this.quality = this.isMobileDevice ? 'mobile-safe' : this.requestedQuality;
    if (!this.renderer) return;

    const nativeDpr = Math.max(1, window.devicePixelRatio || 1);
    const cssWidth = this.container.clientWidth || window.innerWidth;
    const sixKWidthLimit = 6144;
    // Respect the selected quality on phones while keeping a hard GPU-memory cap.
    const mobileDprCap = this.requestedQuality === 'low' ? 1 :
      this.requestedQuality === 'medium' ? 1.25 : 1.5;
    // Desktop remains adaptive up to the 6K output-width target.
    const effectiveDpr = this.isMobileDevice
      ? Math.min(nativeDpr, mobileDprCap)
      : Math.min(nativeDpr, sixKWidthLimit / Math.max(1, cssWidth));
    this.renderer.setPixelRatio(Math.max(1, effectiveDpr));

    const shadowsEnabled = !this.isMobileDevice && this.requestedQuality !== 'low';
    this.renderer.shadowMap.enabled = shadowsEnabled;
    if (this.sunLight) {
      this.sunLight.castShadow = shadowsEnabled;
      const shadowSize = this.requestedQuality === 'high' ? 1024 :
        this.requestedQuality === 'medium' ? 768 : 512;
      this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      this.sunLight.shadow.needsUpdate = true;
    }
  }

  setCameraShake(enabled) {
    this.cameraShakeEnabled = enabled;
  }

  resize() {
    if (!this.renderer || !this.camera) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    // GameEngine uses _stepCamera for the active player; updateCamera belongs
    // only to CharacterPreview. Calling it here previously threw on phone resize.
    if (this.mode === 'playing') this._stepCamera(0);
    this.applyQuality(this.quality);
    this.renderer.setSize(w, h);
  }

  _clearScene() {
    // CharacterRig owns its cloned materials, nameplates and accessory resources.
    // Remove its roots before the general scene sweep; GLB geometry and image
    // textures are shared with the cached source template and must stay alive.
    if (this.localRig) {
      this.localRig.dispose();
      this.scene.remove(this.localRig.root);
      this.localRig = null;
    }
    if (this.remoteRig) {
      this.remoteRig.dispose();
      this.scene.remove(this.remoteRig.root);
      this.remoteRig = null;
    }

    // Dispose every level-owned GPU resource before rebuilding the next scene.
    // Removing meshes alone leaves WebGL buffers/materials alive and causes
    // memory growth after retries, level changes and returning to the menu.
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    this.scene.traverse(object => {
      if (object.geometry &&
          !object.geometry.userData?.sharedCharacterTemplate &&
          !geometries.has(object.geometry)) {
        geometries.add(object.geometry);
        object.geometry.dispose();
      }
      if (!object.material) return;
      const list = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of list) {
        if (!material || materials.has(material)) continue;
        materials.add(material);
        for (const value of Object.values(material)) {
          if (value?.isTexture &&
              !value.userData?.sharedCharacterTemplate &&
              !textures.has(value)) {
            textures.add(value);
            value.dispose();
          }
        }
        if (material.uniforms) {
          for (const uniform of Object.values(material.uniforms)) {
            const value = uniform?.value;
            if (value?.isTexture &&
                !value.userData?.sharedCharacterTemplate &&
                !textures.has(value)) {
              textures.add(value);
              value.dispose();
            }
          }
        }
        material.dispose();
      }
    });
    while (this.scene.children.length > 0) {
      const child = this.scene.children[0];
      this.scene.remove(child);
    }
    this.movingObjs = [];
    this.collapsingObjs = [];
    this.rockObjs = [];
    this.spikeObjs = [];
    this.switchObjs = [];
    this.doorObjs = [];
    this.keyObjs = [];
    this.chestObjs = [];
    this.coinObjs = [];
    this.starObjs = [];
    this.heartObjs = [];
    this.checkpointObjs = [];
    this.bossObj = null; this.ziplineObj = null; this.ziplineTimer = 0;
    this.waterMeshes = [];
    this.bursts = [];
    this.goalPortal = null;
    this.threadLine = null;
    this.particleField = null;
  }

  _setupLighting(world) {
    this.scene.fog = new THREE.Fog(world.fogColor, world.fogNear, world.fogFar);

    const hemiIntensity = world.id === 5 ? 1.1 : world.id === 3 ? 1.4 : 1.75;
    const hemi = new THREE.HemisphereLight(
      world.id === 3 ? 0x8beeff : 0xffffff,
      world.id === 5 ? 0x2d1a45 : world.id === 2 ? 0x627c9e : 0x3b6e44,
      hemiIntensity
    );
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(world.id === 5 ? 0xffd2f0 : world.id === 3 ? 0x76e8ff : 0xfff8e6, world.id === 5 ? 1.8 : 2.1);
    sun.position.set(16, 28, 22);
    // Mobile shadow maps add substantial GPU memory pressure; desktop keeps shadows.
    sun.castShadow = !this.isMobileDevice && this.requestedQuality !== 'low';
    const shadowSize = this.requestedQuality === 'high' ? 1024 :
      this.requestedQuality === 'medium' ? 768 : 512;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.camera.left = -28;
    sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -16;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 90;
    this.scene.add(sun);
    this.sunLight = sun;
  }

  async enterShowcase() {
    this._clearScene();
    this.mode = 'showcase';
    const world = getWorld(1);
    this.world = world;
    this._setupLighting(world);
    // The home screen already has its own illustrated artwork. Avoid loading
    // two full 3D hero rigs and a particle-heavy scene behind it on phones.
    if (this.isMobileDevice) {
      // Restore the original 3D world backdrop on phones using the lighter
      // mobile scenery profile instead of leaving a flat solid-color sky.
      this.sceneryAnim = populateWorldScenery(this.scene, world, 42, { mobile: true });
      this.particleField = createParticleField(1, 90, 42);
      this.scene.add(this.particleField);
      this.camera.position.set(0, 3.2, 10.5);
      this.camera.lookAt(0, 1.5, 0);
      return;
    }
    this.sceneryAnim = populateWorldScenery(this.scene, world, 42);
    this.particleField = createParticleField(1, 180, 42);
    this.scene.add(this.particleField);

    // Floating green meadow island + castle silhouette in distance
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(11, 9, 2.2, 24),
      new THREE.MeshStandardMaterial({ color: 0x52ad68, roughness: 0.85 })
    );
    ground.position.set(0, -1.1, 0);
    ground.receiveShadow = true;
    this.scene.add(ground);

    const castle = buildCastle(14, -1.5, -24, 0.9, true);
    this.scene.add(castle);

    // Display BOTH real 3D characters together waving on the meadow!
    this.localRig = new CharacterRig('Nobita', { label: 'Nobita', outfitId: 'classic', isLocal: true });
    this.localRig.root.position.set(-1.6, 0, 0.2);
    this.localRig.visual.rotation.y = 0.25;
    this.scene.add(this.localRig.root);
    this.localRig.load().then(() => this.localRig?.setAction('wave', true));

    this.remoteRig = new CharacterRig('Shizuka', { label: 'Shizuka', outfitId: 'classic', isLocal: false });
    this.remoteRig.root.position.set(1.6, 0, 0.2);
    this.remoteRig.visual.rotation.y = -0.25;
    this.scene.add(this.remoteRig.root);
    this.remoteRig.load().then(() => this.remoteRig?.setAction('wave', true));

    this.threadLine = createThreadLine();
    this.scene.add(this.threadLine);
    this.camera.position.set(0, 3.2, 10.5);
    this.camera.lookAt(0, 1.5, 0);
  }

  async loadLevel(levelId, { character, outfit, playerName, multiplayer = false, partner = null } = {}) {
    this.mode = 'loading';
    this.cb.onLoadingStatus?.('Building your world…');
    // A restart/level transition must not inherit held keys, buffered jumps or
    // a previous controller edge state from the level that just ended.
    this.clearInputs();
    this.gamepadPrevious.jump = false;
    this.gamepadPrevious.interact = false;
    this._clearScene();
    this.level = getLevelData(levelId);
    this.world = getWorld(this.level.worldId);
    this.isMultiplayer = multiplayer;
    this.myCharacter = character || this.myCharacter;
    this.myOutfit = outfit || this.myOutfit;
    this.myName = playerName || this.myCharacter;
    this.heroPerk = ({
      
    })[this.myCharacter] || 'none';

    this.collectedIds.clear();
    this.activatedSwitches.clear();
    this.lockedSwitches.clear();
    this.openedDoors.clear();
    this.openedChests.clear();
    this.triggeredCheckpoints.clear();

    this.local = {
      x: this.level.spawn.x,
      y: this.level.spawn.y,
      z: 0,
      vx: 0, vy: 0,
      facing: 1,
      grounded: false,
      onLadder: false,
      hp: this.heroPerk === 'heart' ? 4 : 3, maxHp: this.heroPerk === 'heart' ? 4 : 3,
      hurtTimer: 0,
      coins: 0,
      stamina: 100,
      airJumpsRemaining: this.heroPerk === 'air' ? 2 : 1,
      stars: 0,
      chestsOpened: 0,
      keysHeld: new Set(),
      action: 'idle',
      checkpoint: { x: this.level.spawn.x, y: this.level.spawn.y },
      stepTimer: 0,
      interactTimer: 0,
      standingOn: null
    };
    this.elapsedLevelTime = 0;
    this.downed = false; this.downedTimer = 0; this.teamBoostTimer = 0;
    this.helpRequested = false; this.reviveAttempt = null;

    this._setupLighting(this.world);
    // Restore the biome sky, mountains and background scenery on mobile too.
    // The mobile option spaces/reduces decorative props to control GPU memory.
    this.sceneryAnim = populateWorldScenery(
      this.scene, this.world, this.level.maxX, { mobile: this.isMobileDevice }
    );
    // Keep mobile particle allocations small; desktop retains the full field.
    this.particleField = createParticleField(this.world.id, this.isMobileDevice ? 28 : 220, this.level.maxX);
    this.scene.add(this.particleField);

    this._buildLevelGeometry();

    // Load local character GLB. Keep the loading screen until the real model (or its safe fallback) is ready.
    this.cb.onLoadingStatus?.('Preparing your character…');
    this.localRig = new CharacterRig(this.myCharacter, {
      label: this.myCharacter,
      outfitId: this.myOutfit,
      isLocal: true
    });
    // Keep the hero on the camera-facing side of the playable platform. The
    // mobile railway/city backdrop sits behind the play plane and must never
    // visually cover the player on wide phone screens.
    this.localRig.root.position.set(this.local.x, this.local.y, this.isMobileDevice ? 0.65 : 0);
    this.localRig.root.visible = true;
    this.localRig.visual.visible = true;
    this.scene.add(this.localRig.root);
    await this.localRig.load();

    // Remote partner rig (in multiplayer) or companion preview
    this.hasPartner = Boolean(partner);
    if (partner) {
      this.setRemotePlayer(partner);
    }

    this.threadLine = createThreadLine();
    this.scene.add(this.threadLine);

    const mobileCamera = this.isMobileDevice;
    this.camera.position.set(this.local.x + (mobileCamera ? 0.35 : 2), this.local.y + (mobileCamera ? 3.8 : 4.4), mobileCamera ? 14.5 : 15);
    this.camera.lookAt(this.local.x, this.local.y + (mobileCamera ? 1.05 : 1.35), mobileCamera ? 0.65 : 0);

    this.audio.setWorldTheme(this.world.id);
    this.mode = 'playing';
    this.cb.onLoadingStatus?.('Adventure ready!');
    this.cb.onHudUpdate?.(this.getHudSnapshot());
  }

  _buildLevelGeometry() {
    const lvl = this.level;
    const w = this.world;

    const topMat = new THREE.MeshStandardMaterial({ color: w.groundColor, roughness: 0.78 });
    const sideMat = new THREE.MeshStandardMaterial({ color: w.groundSide, roughness: 0.88 });
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x9b6639, roughness: 0.75 });
    const platMat = new THREE.MeshStandardMaterial({
      color: w.id === 4 ? 0xf5c879 : w.id === 5 ? 0x9965d9 : w.id === 3 ? 0x35a6b8 : w.id === 2 ? 0xa3cce8 : 0x76b865,
      roughness: 0.65
    });

    // Static solids (ground, slopes, bridges, platforms)
    for (const s of lvl.solids) {
      if (s.kind === 'slope') {
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(s.w, 0);
        shape.lineTo(s.w, s.toY - s.y);
        shape.lineTo(0, s.fromY - s.y);
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: s.d, bevelEnabled: false });
        geo.translate(s.x, s.y, -s.d / 2);
        const mesh = new THREE.Mesh(geo, topMat);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        this.scene.add(mesh);
      } else if (s.kind === 'ground') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), sideMat);
        body.position.set(s.x + s.w / 2, s.y + s.h / 2 - 0.14, 0);
        body.receiveShadow = true;
        this.scene.add(body);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.12, 0.36, s.d + 0.12), topMat);
        cap.position.set(s.x + s.w / 2, s.y + s.h - 0.18, 0);
        cap.receiveShadow = true;
        this.scene.add(cap);
      } else if (s.kind === 'bridge') {
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), bridgeMat);
        bridge.position.set(s.x + s.w / 2, s.y + s.h / 2, 0);
        bridge.receiveShadow = true;
        bridge.castShadow = true;
        this.scene.add(bridge);
        // Side rope rails
        const railMat = new THREE.MeshStandardMaterial({ color: 0x5c3c22 });
        const rail = new THREE.Mesh(new THREE.BoxGeometry(s.w, 0.12, 0.12), railMat);
        rail.position.set(s.x + s.w / 2, s.y + s.h + 0.55, -s.d / 2 + 0.2);
        this.scene.add(rail);
      } else {
        const plat = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), platMat);
        plat.position.set(s.x + s.w / 2, s.y + s.h / 2, 0);
        plat.castShadow = true;
        plat.receiveShadow = true;
        this.scene.add(plat);
      }
    }

    // Water surfaces
    for (const wz of lvl.waterZones) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(wz.w, wz.h, 8.5),
        new THREE.MeshStandardMaterial({ color: 0x2ec7ff, transparent: true, opacity: 0.58, roughness: 0.18 })
      );
      m.position.set(wz.x + wz.w / 2, wz.y, 0);
      this.scene.add(m);
      this.waterMeshes.push(m);
    }

    // Moving platforms
    for (const mp of lvl.moving) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(mp.w, mp.h, mp.d),
        new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0x552900, roughness: 0.45 })
      );
      mesh.position.set(mp.x + mp.w / 2, mp.y + mp.h / 2, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.movingObjs.push({ data: mp, mesh, baseX: mp.x, baseY: mp.y, curX: mp.x, curY: mp.y, dx: 0, dy: 0 });
    }

    // Collapsing bridges
    for (const c of lvl.collapsing) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(c.w, c.h, c.d),
        new THREE.MeshStandardMaterial({ color: 0xc97b4b, roughness: 0.8 })
      );
      mesh.position.set(c.x + c.w / 2, c.y + c.h / 2, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.collapsingObjs.push({
        data: c, mesh, state: 'solid', timer: 0, baseY: c.y + c.h / 2, respawnTimer: 0
      });
    }

    // Ladders
    const ladMat = new THREE.MeshStandardMaterial({ color: 0xbd8146, roughness: 0.8 });
    for (const l of lvl.ladders) {
      const grp = new THREE.Group();
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.14, l.h, 0.14), ladMat);
      const postR = postL.clone();
      postL.position.set(-0.38, l.h / 2, 0);
      postR.position.set(0.38, l.h / 2, 0);
      grp.add(postL, postR);
      const rungs = Math.max(3, Math.floor(l.h / 0.55));
      for (let i = 0; i < rungs; i++) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 0.1), ladMat);
        rung.position.set(0, 0.35 + i * (l.h - 0.5) / rungs, 0);
        grp.add(rung);
      }
      grp.position.set(l.x, l.y, -0.45);
      this.scene.add(grp);
    }

    // Spikes
    const spikeMat = new THREE.MeshStandardMaterial({ color: 0xd93b60, metalness: 0.5, roughness: 0.3, emissive: 0x450516 });
    for (const sp of lvl.spikes) {
      const grp = new THREE.Group();
      const count = Math.max(3, Math.round(sp.w / 0.45));
      for (let i = 0; i < count; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, sp.h, 6), spikeMat);
        cone.position.set((i + 0.5) * (sp.w / count), sp.h / 2, 0);
        cone.castShadow = true;
        grp.add(cone);
      }
      grp.position.set(sp.x, sp.y, 0);
      this.scene.add(grp);
      this.spikeObjs.push({ data: sp, mesh: grp });
    }

    // Rolling rocks
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x706c7a, roughness: 0.85 });
    for (const rk of lvl.rocks) {
      const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(rk.r, 1), rockMat);
      mesh.position.set(rk.x, rk.y, 0);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.rockObjs.push({ data: rk, mesh, dir: -1 });
    }

    // Cooperative switches
    for (const sw of lvl.switches) {
      const mat = new THREE.MeshStandardMaterial({ color: 0xff6b9d, emissive: 0x55122b, roughness: 0.4 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.18, 16), new THREE.MeshStandardMaterial({ color: 0x3b2f4a }));
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.22, 16), mat);
      const grp = new THREE.Group();
      grp.add(base);
      pad.position.y = 0.14;
      grp.add(pad);
      // Halo ring to show interactability
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.05, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xffd34f, transparent: true, opacity: 0.7 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.16;
      grp.add(halo);
      grp.position.set(sw.x, sw.y, 0);
      this.scene.add(grp);
      this.switchObjs.push({ data: sw, grp, pad, halo, mat, active: false });
    }

    // Doors
    for (const d of lvl.doors) {
      const doorColor = d.requiresKey ? 0xffc83b : 0x8f5ce8;
      const mat = new THREE.MeshStandardMaterial({ color: doorColor, emissive: d.requiresKey ? 0x553900 : 0x2a1455, roughness: 0.4, metalness: 0.3 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(d.w, d.h, 5.2), mat);
      mesh.position.set(d.x + d.w / 2, d.y + d.h / 2, 0);
      mesh.castShadow = true;
      this.scene.add(mesh);
      // Emblem badge
      const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      badge.position.set(0, 0, 2.75);
      mesh.add(badge);
      this.doorObjs.push({ data: d, mesh, baseY: d.y + d.h / 2, openProgress: 0 });
    }

    // Keys
    for (const k of lvl.keys) {
      const grp = new THREE.Group();
      const kMat = new THREE.MeshStandardMaterial({ color: 0xffd34f, emissive: 0x774a00, metalness: 0.7, roughness: 0.25 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 8, 18), kMat);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.12), kMat);
      shaft.position.x = 0.55;
      grp.add(ring, shaft);
      grp.position.set(k.x, k.y, 0);
      this.scene.add(grp);
      this.keyObjs.push({ data: k, mesh: grp, collected: false });
    }

    // Treasure Chests
    for (const ch of lvl.chests) {
      const grp = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.72, 0.8),
        new THREE.MeshStandardMaterial({ color: ch.hidden ? 0xb57cff : 0x8b4e27, roughness: 0.6 })
      );
      box.position.y = 0.36;
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(1.22, 0.14, 0.86),
        new THREE.MeshStandardMaterial({ color: 0xffd34f, metalness: 0.75, roughness: 0.25 })
      );
      trim.position.y = 0.62;
      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 0.26, 0.82),
        new THREE.MeshStandardMaterial({ color: ch.hidden ? 0x9b5de5 : 0xa35f32, roughness: 0.55 })
      );
      lid.position.set(0, 0.78, 0);
      grp.add(box, trim, lid);
      grp.position.set(ch.x, ch.y, 0);
      this.scene.add(grp);
      this.chestObjs.push({ data: ch, grp, lid, opened: false });
    }

    // Face-on minted coins: the old Y rotation turned the broad face edge-on
    // to the side camera, so coins appeared as tiny slivers during play.
    const coinBodyGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.12, 48, 1, false);
    coinBodyGeo.rotateX(Math.PI / 2);
    const coinBodyMat = new THREE.MeshStandardMaterial({ color: 0xd99416, metalness: 0.94, roughness: 0.2 });
    const coinFaceMat = new THREE.MeshStandardMaterial({ color: 0xffd85a, metalness: 0.88, roughness: 0.19 });
    const coinDarkMat = new THREE.MeshStandardMaterial({ color: 0x9b5d0b, metalness: 0.9, roughness: 0.27 });
    const coinFaceGeo = new THREE.CircleGeometry(0.305, 48);
    const coinRimGeo = new THREE.TorusGeometry(0.305, 0.035, 8, 48);
    const coinEmblemGeo = new THREE.TorusGeometry(0.13, 0.025, 8, 32);
    const coinStarShape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + i * Math.PI / 5;
      const radius = i % 2 === 0 ? 0.105 : 0.048;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) coinStarShape.moveTo(x, y);
      else coinStarShape.lineTo(x, y);
    }
    coinStarShape.closePath();
    const coinStarGeo = new THREE.ShapeGeometry(coinStarShape);
    for (const c of lvl.coins) {
      const coin = new THREE.Group();
      const body = new THREE.Mesh(coinBodyGeo, coinBodyMat);
      const face = new THREE.Mesh(coinFaceGeo, coinFaceMat);
      face.position.z = 0.064;
      const back = new THREE.Mesh(coinFaceGeo, coinFaceMat);
      back.position.z = -0.064;
      back.rotation.y = Math.PI;
      const rim = new THREE.Mesh(coinRimGeo, coinDarkMat);
      rim.position.z = 0.067;
      const backRim = rim.clone();
      backRim.position.z = -0.067;
      backRim.rotation.y = Math.PI;
      const emblem = new THREE.Mesh(coinEmblemGeo, coinDarkMat);
      emblem.position.z = 0.071;
      const stampedStar = new THREE.Mesh(coinStarGeo, coinDarkMat);
      stampedStar.position.z = 0.073;
      coin.add(body, face, back, rim, backRim, emblem, stampedStar);
      coin.position.set(c.x, c.y, 0);
      coin.rotation.y = 0;
      this.scene.add(coin);
      this.coinObjs.push({ data: c, mesh: coin, collected: false });
    }

    // A cut gemstone silhouette with a wide crown, girdle and tapered pavilion.
    const gemProfile = [
      new THREE.Vector2(0.0, -0.62),
      new THREE.Vector2(0.23, -0.25),
      new THREE.Vector2(0.43, -0.08),
      new THREE.Vector2(0.36, 0.16),
      new THREE.Vector2(0.20, 0.48),
      new THREE.Vector2(0.0, 0.57)
    ];
    const gemGeo = new THREE.LatheGeometry(gemProfile, 8);
    const gemMat = new THREE.MeshPhysicalMaterial({
      color: 0x36dfff, emissive: 0x075d8a, emissiveIntensity: 0.22,
      metalness: 0.08, roughness: 0.07, transmission: 0.32,
      thickness: 0.7, ior: 2.1, clearcoat: 1, clearcoatRoughness: 0.04,
      flatShading: true
    });
    const gemEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xb8f7ff, metalness: 0.58, roughness: 0.12,
      emissive: 0x126c91, emissiveIntensity: 0.12
    });
    for (const st of lvl.stars) {
      const gem = new THREE.Group();
      const crystal = new THREE.Mesh(gemGeo, gemMat);
      crystal.scale.set(0.92, 1.05, 0.92);
      const girdle = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.025, 6, 8), gemEdgeMat);
      girdle.rotation.x = Math.PI / 2;
      girdle.position.y = -0.06;
      const glint = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      glint.position.set(-0.13, 0.22, 0.31);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.018, 6, 32),
        new THREE.MeshBasicMaterial({ color: 0x72eaff, transparent: true, opacity: 0.22 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = -0.18;
      gem.add(crystal, girdle, glint, halo);
      gem.position.set(st.x, st.y, 0);
      this.scene.add(gem);
      this.starObjs.push({ data: st, mesh: gem, crystal, collected: false });
    }

    // Hearts
    const heartMat = new THREE.MeshStandardMaterial({ color: 0xff5e99, emissive: 0x6e0f36, roughness: 0.3 });
    for (const h of lvl.hearts) {
      const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), heartMat);
      mesh.position.set(h.x, h.y, 0);
      this.scene.add(mesh);
      this.heartObjs.push({ data: h, mesh, collected: false });
    }

    // Checkpoints
    for (const cp of lvl.checkpoints) {
      const grp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.5, 8), new THREE.MeshStandardMaterial({ color: 0x5c4c70 }));
      pole.position.y = 1.25;
      const flagMat = new THREE.MeshStandardMaterial({ color: 0x8ea4d2, emissive: 0x111a33 });
      const flag = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.65, 0.1), flagMat);
      flag.position.set(0.5, 2.05, 0);
      grp.add(pole, flag);
      grp.position.set(cp.x, cp.y, -0.6);
      this.scene.add(grp);
      this.checkpointObjs.push({ data: cp, grp, flagMat, active: false });
    }

    // World guardians at the end of each world (levels 10, 20, 30, 40 and 50).
    if (lvl.id % 10 === 0) {
      const g = new THREE.Group(); const mat = new THREE.MeshStandardMaterial({color:[0x6e49a8,0x4c87b9,0x269c9a,0xc16b8c,0x8b3d65][lvl.id/10-1],roughness:0.4,emissive:0x21102e});
      const body = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35,1),mat); body.position.y=1.4; g.add(body);
      const eyeMat=new THREE.MeshBasicMaterial({color:0xffe68a}); for(const side of [-1,1]){const eye=new THREE.Mesh(new THREE.SphereGeometry(0.16,10,8),eyeMat);eye.position.set(side*0.48,1.7,1.08);g.add(eye);}
      const ring=new THREE.Mesh(new THREE.TorusGeometry(1.8,0.09,8,28),new THREE.MeshBasicMaterial({color:0xffd34f}));ring.rotation.x=Math.PI/2;ring.position.y=0.3;g.add(ring);
      g.position.set(lvl.goal.x-5.2,lvl.goal.y,0);this.scene.add(g);this.bossObj={group:g,body,hp:4,maxHp:4,defeated:false,hitCooldown:0,x:lvl.goal.x-5.2,y:lvl.goal.y+1.4};
    }
    // Optional zipline shortcut: tensioned steel cable, timber anchor frames and a visible pulley grip.
    const zx = lvl.spawn.x + Math.min(12, Math.max(7, (lvl.goal.x - lvl.spawn.x) * 0.28));
    const ze = Math.min(lvl.goal.x - 4.5, zx + 11);
    if (ze > zx + 4) {
      const startY = lvl.spawn.y + 5.25;
      const endY = startY - 0.72;
      const cableStart = new THREE.Vector3(zx, startY, -0.82);
      const cableEnd = new THREE.Vector3(ze, endY, -0.82);
      const cableCurve = new THREE.CatmullRomCurve3([
        cableStart,
        new THREE.Vector3((zx + ze) * 0.5, (startY + endY) * 0.5 - 0.12, -0.82),
        cableEnd
      ]);
      const zipGroup = new THREE.Group();
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x65717a, metalness: 0.92, roughness: 0.24 });
      const timberMat = new THREE.MeshStandardMaterial({ color: 0x68452b, roughness: 0.78 });
      const brassMat = new THREE.MeshStandardMaterial({ color: 0xc99438, metalness: 0.82, roughness: 0.25 });
      const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 32, 0.055, 8, false), steelMat);
      cable.castShadow = true;
      zipGroup.add(cable);
      for (const [x, y] of [[zx, startY], [ze, endY]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, 3.0, 10), timberMat);
        post.position.set(x, y - 1.48, -0.82);
        post.castShadow = true;
        zipGroup.add(post);
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 0.18), timberMat);
        brace.position.set(x + (x === zx ? 0.38 : -0.38), y - 1.5, -0.82);
        brace.rotation.z = x === zx ? -0.28 : 0.28;
        zipGroup.add(brace);
        const clamp = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 8, 18), brassMat);
        clamp.position.set(x, y, -0.82);
        zipGroup.add(clamp);
      }
      const trolley = new THREE.Group();
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.055, 10, 24), brassMat);
      wheel.rotation.x = Math.PI / 2;
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.34, 12), steelMat);
      axle.rotation.x = Math.PI / 2;
      const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.58, 8), steelMat);
      hanger.position.y = -0.38;
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.52, 10), timberMat);
      grip.position.y = -0.72;
      trolley.add(wheel, axle, hanger, grip);
      trolley.position.copy(cableStart);
      zipGroup.add(trolley);
      this.scene.add(zipGroup);
      this.ziplineObj = { start: zx, end: ze, y: startY, startY, endY, trolley, active: false };
    }
    // Goal Portal or Final Kingdom Castle!
    if (lvl.goal.isFinalCastle) {
      this.goalPortal = buildCastle(lvl.goal.x + 2.5, lvl.goal.y, -4.5, 0.95, true);
      this.scene.add(this.goalPortal);
      const beacon = new THREE.Mesh(
        new THREE.TorusGeometry(2.1, 0.22, 12, 32),
        new THREE.MeshBasicMaterial({ color: 0xffd34f })
      );
      beacon.position.set(lvl.goal.x, lvl.goal.y + 2.1, 0);
      beacon.userData.spin = true;
      this.scene.add(beacon);
      this.goalBeacon = beacon;
    } else {
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(
        new THREE.TorusGeometry(1.85, 0.22, 12, 32),
        new THREE.MeshStandardMaterial({ color: 0xffd34f, emissive: 0x996000, metalness: 0.7, roughness: 0.2 })
      );
      outer.position.y = 2.05;
      const inner = new THREE.Mesh(
        new THREE.CircleGeometry(1.62, 28),
        new THREE.MeshBasicMaterial({ color: 0xff96d6, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
      );
      inner.position.y = 2.05;
      grp.add(outer, inner);
      grp.position.set(lvl.goal.x, lvl.goal.y, 0);
      this.scene.add(grp);
      this.goalPortal = grp;
      this.goalBeacon = outer;
    }
  }

  setRemotePlayer(data) {
    if (!data) {
      this.hasPartner = false;
      this.remoteState.active = false;
      this.remoteState.downed = false;
      this.remoteState.helpRequested = false;
      this.reviveAttempt = null;
      if (this.remoteRig) {
        this.scene.remove(this.remoteRig.root);
        this.remoteRig.dispose();
        this.remoteRig = null;
      }
      return;
    }
    this.hasPartner = true;
    this.remoteState.active = true;
    this.remoteState.x = data.x ?? this.local.x + 1.5;
    this.remoteState.y = data.y ?? this.local.y;
    this.remoteState.facing = data.facing ?? 1;
    this.remoteState.action = data.action || 'idle';
    this.remoteState.downed = Boolean(data.downed);
    this.remoteState.helpRequested = Boolean(data.helpRequested);
    this.remoteState.name = data.name || 'Partner';

    const desiredChar = ['Nobita','Shizuka','Punith','Gnan','Reyanshi','Thanshi'].includes(data.character) ? data.character : 'Nobita';
    const desiredOutfit = data.outfit || 'classic';

    if (!this.remoteRig || this.remoteRig.characterName !== desiredChar) {
      if (this.remoteRig) {
        this.scene.remove(this.remoteRig.root);
        this.remoteRig.dispose();
      }
      this.remoteState.character = desiredChar;
      this.remoteState.outfit = desiredOutfit;
      this.remoteRig = new CharacterRig(desiredChar, {
        label: desiredChar,
        outfitId: desiredOutfit,
        isLocal: false
      });
      this.remoteRig.root.position.set(this.remoteState.x, this.remoteState.y, this.isMobileDevice ? 0.65 : 0);
      this.scene.add(this.remoteRig.root);
      this.remoteRig.load();
    } else if (this.remoteState.outfit !== desiredOutfit) {
      this.remoteState.outfit = desiredOutfit;
      this.remoteRig.setOutfit(desiredOutfit);
    }
  }

  applyWorldEvent(evt) {
    if (!evt) return;
    if (evt.type === 'collectCoin') {
      const c = this.coinObjs.find(o => o.data.id === evt.id);
      if (c && !c.collected) {
        c.collected = true;
        c.mesh.visible = false;
        this.local.coins += this.heroPerk === 'coins' ? 2 : 1;
        this._spawnBurst(c.mesh.position, 0xffd34f, 8);
      }
    } else if (evt.type === 'collectStar') {
      const s = this.starObjs.find(o => o.data.id === evt.id);
      if (s && !s.collected) {
        s.collected = true;
        s.mesh.visible = false;
        this.local.stars += 1;
        this._spawnBurst(s.mesh.position, 0xfff078, 16);
      }
    } else if (evt.type === 'collectKey') {
      const k = this.keyObjs.find(o => o.data.id === evt.id);
      if (k && !k.collected) {
        k.collected = true;
        k.mesh.visible = false;
        this.local.keysHeld.add(evt.id);
        this._spawnBurst(k.mesh.position, 0xffd34f, 14);
      }
    } else if (evt.type === 'openChest') {
      const ch = this.chestObjs.find(o => o.data.id === evt.id);
      if (ch && !ch.opened) {
        ch.opened = true;
        this.openedChests.add(evt.id);
        this.local.chestsOpened += 1;
        this.local.coins += ch.data.coins || 10;
        this._spawnBurst(ch.grp.position, 0xffd34f, 20);
      }
    } else if (evt.type === 'switch') {
      if (evt.active) this.activatedSwitches.add(evt.id);
      else this.activatedSwitches.delete(evt.id);
    } else if (evt.type === 'downed') {
      this.remoteState.downed = true;
    } else if (evt.type === 'downedExpired') {
      this.remoteState.downed = false;
      this.remoteState.helpRequested = false;
      this.reviveAttempt = null;
    } else if (evt.type === 'help') {
      this.remoteState.helpRequested = Boolean(evt.active);
    } else if (evt.type === 'reviveStarted') {
      this.reviveAttempt = { rescuerId: evt.rescuerId, startedAt: Date.now() };
    } else if (evt.type === 'reviveCancelled') {
      this.reviveAttempt = null;
    } else if (evt.type === 'revive') {
      this.remoteState.downed = false;
      this.remoteState.helpRequested = false;
      this.helpRequested = false;
      this.reviveAttempt = null;
      if (this.downed) { this.downed = false; this.downedTimer = 0; this.local.hp = Math.max(2, Math.ceil(this.local.maxHp * 0.6)); this.local.hurtTimer = 2.2; this.local.vx = 0; this.local.vy = 7; this._spawnBurst(new THREE.Vector3(this.local.x, this.local.y + 1, 0), 0x72ffd0, 24); this.cb.onNotice?.('Your partner brought you back!'); }
    } else if (evt.type === 'emote') {
      this.remoteRig?.setAction(evt.emote === 'cheer' ? 'celebrate' : 'wave', true);
    } else if (evt.type === 'teamPower') {
      this.teamBoostTimer = Math.max(this.teamBoostTimer, 5);
      this._spawnBurst(new THREE.Vector3(this.local.x, this.local.y + 1, 0), 0x8ceaff, 18);
    } else if (evt.type === 'bossHit') {
      if(this.bossObj&&!this.bossObj.defeated){this.bossObj.hp=Math.max(0,this.bossObj.hp-1);if(this.bossObj.hp===0){this.bossObj.defeated=true;this.bossObj.group.visible=false;this.cb.onNotice?.('World Guardian defeated!');}}
    } else if (evt.type === 'zipline') { this.cb.onNotice?.('Your partner found a zipline!');
    } else if (evt.type === 'levelComplete') {
      if (this.mode === 'playing') this._triggerVictory();
    }
  }

  requestHelp(active = true) {
    if (!this.isMultiplayer || !this.hasPartner) return false;
    this.cb.onWorldEvent?.({ type: 'help', active: Boolean(active) });
    return true;
  }

  requestRevive() {
    if (this.mode !== 'playing' || !this.isMultiplayer || !this.hasPartner || !this.remoteState.downed) return false;
    if (Math.hypot(this.local.x - this.remoteState.x, this.local.y - this.remoteState.y) > 3.1) {
      this.cb.onNotice?.('Move closer to your downed partner to revive them.');
      return false;
    }
    if (this.reviveAttempt) return false;
    this.cb.onWorldEvent?.({ type: 'reviveStart' });
    return true;
  }

  performEmote(emote = 'wave') {
    if (this.mode !== 'playing') return;
    this.local.interactTimer = 1.1; this.localRig?.setAction('wave', true);
    this._spawnBurst(new THREE.Vector3(this.local.x, this.local.y + 1.7, 0), emote === 'heart' ? 0xff75bb : emote === 'cheer' ? 0x72ffd0 : 0xffd34f, emote === 'cheer' ? 22 : 14);
    this.cb.onWorldEvent?.({ type: 'emote', emote });
  }

  activateTeamPower() {
    if (this.mode !== 'playing' || !this.hasPartner) return false;
    if (Math.hypot(this.local.x - this.remoteState.x, this.local.y - this.remoteState.y) > 3.4) { this.activePrompt = 'Get closer to your partner for a Team Boost!'; return false; }
    this.teamBoostTimer = 5; this.local.stamina = Math.min(100, this.local.stamina + 35);
    this._spawnBurst(new THREE.Vector3(this.local.x, this.local.y + 1, 0), 0x8ceaff, 20);
    this.cb.onWorldEvent?.({ type: 'teamPower' }); this.cb.onNotice?.('THREAD LINK! Team speed boost for 5 seconds!'); return true;
  }

  _spawnBurst(pos, colorHex, count = 12) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    const geo = new THREE.OctahedronGeometry(0.14);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 2.0 + Math.random() * 4.2;
      this.scene.add(m);
      this.bursts.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: Math.abs(Math.sin(ang)) * spd + 1.8,
        vz: (Math.random() - 0.5) * 3,
        life: 0.6 + Math.random() * 0.35,
        maxLife: 0.95
      });
    }
  }

  _shake(strength = 0.22, duration = 0.2) {
    if (!this.cameraShakeEnabled) return;
    this.shakeStrength = strength;
    this.shakeTimer = duration;
  }

  setInput(key, value) {
    if (key === 'jump' && value) {
      this.jumpBufferTimer = JUMP_BUFFER;
    } else if (key === 'interact' && value) {
      this.input.interactPressed = true;
    } else {
      this.input[key] = value;
    }
  }

  pause() {
    if (this.mode === 'playing') this.mode = 'paused';
  }

  resume() {
    if (this.mode === 'paused') this.mode = 'playing';
  }

  respawnAtCheckpoint() {
    if (!this.level) return;
    this.local.x = this.local.checkpoint.x;
    this.local.y = this.local.checkpoint.y + 0.5;
    this.local.vx = 0;
    this.local.vy = 0;
    this.local.hp = this.local.maxHp;
    this.local.hurtTimer = 1.2;
    this.mode = 'playing';
    this.cb.onHudUpdate?.(this.getHudSnapshot());
  }

  getHudSnapshot() {
    if (!this.level) return {};
    const dist = Math.max(0, Math.min(1, (this.local.x - this.level.spawn.x) / Math.max(1, this.level.goal.x - this.level.spawn.x)));
    return {
      levelId: this.level.id,
      levelName: this.level.name,
      worldName: this.level.worldName,
      hp: this.local.hp,
      maxHp: this.local.maxHp,
      downed: this.downed,
      reviveSeconds: this.downed ? Math.ceil(this.downedTimer) : 0,
      teamBoost: this.teamBoostTimer > 0,
      coins: this.local.coins,
      stamina: Math.round(this.local.stamina),
      airJumpReady: this.local.airJumpsRemaining > 0,
      heroPerk: this.heroPerk,
      cameraMode: this.cameraMode,
      stars: this.local.stars,
      chests: this.local.chestsOpened,
      keys: this.local.keysHeld.size,
      progress: Math.round(dist * 100),
      time: this.elapsedLevelTime,
      prompt: this.activePrompt || ''
    };
  }

  clearInputs() {
    this.input.left = false;
    this.input.right = false;
    this.input.up = false;
    this.input.run = false;
    this.input.jumpPressed = false;
    this.input.interactPressed = false;
    this.jumpBufferTimer = 0;
    this.coyoteTimer = 0;
  }

  suspendRendering() {
    this.clearInputs();
    this.renderingSuspended = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resumeRendering() {
    if (!this.renderingSuspended) return;
    this.renderingSuspended = false;
    this.resize();
    this.clock.start();
    if (this.rafId === null) this._loop();
  }

  _loop() {
    if (this.renderingSuspended || document.hidden) {
      this.rafId = null;
      return;
    }
    this.rafId = requestAnimationFrame(() => this._loop());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // Shared environmental animations
    updateParticleField(this.particleField, dt, elapsed);
    if (this.sceneryAnim) {
      this.sceneryAnim.clouds.forEach(c => {
        c.position.x += c.userData.driftSpeed * dt;
        if (this.level && c.position.x > this.level.maxX + 28) c.position.x = -24;
      });
      this.sceneryAnim.trees.forEach(t => {
        t.rotation.z = Math.sin(elapsed * 0.9 + t.userData.swayOffset) * 0.02;
      });
      this.sceneryAnim.trains?.forEach(train => {
        const travel = Math.sin(elapsed * 0.16 + train.userData.phase) * 2.2;
        train.position.x = train.userData.baseX + travel;
        train.position.y = -1.05 + Math.sin(elapsed * 1.8 + train.userData.phase) * 0.025;
      });
    }

    // Update burst particles
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      b.vy -= 9.8 * dt;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.position.z += b.vz * dt;
      b.mesh.rotation.x += dt * 5;
      b.mesh.rotation.y += dt * 4;
      const s = Math.max(0.01, b.life / b.maxLife);
      b.mesh.scale.setScalar(s);
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bursts.splice(i, 1);
      }
    }

    if (this.mode === 'showcase') {
      this.localRig?.update(dt, { action: 'wave', facing: 0.4 });
      this.remoteRig?.update(dt, { action: 'wave', facing: -0.4 });
      updateThreadLine(this.threadLine, this.localRig?.root.position, this.remoteRig?.root.position, elapsed);
      this.camera.position.x = Math.sin(elapsed * 0.28) * 3.8;
      this.camera.position.y = 3.2 + Math.sin(elapsed * 0.5) * 0.35;
      this.camera.position.z = 9.8;
      this.camera.lookAt(0, 1.4, 0);
    } else if (this.mode === 'playing') {
      this._pollGamepad();
      this._stepPhysics(dt, elapsed);
      this._stepCamera(dt);
    } else if (this.mode === 'cinematic') {
      this.cinematicTimer += dt;
      this.localRig?.update(dt, { action: 'victory', facing: 1 });
      this.remoteRig?.update(dt, { action: 'victory', facing: -1 });
      if (this.hasPartner && this.remoteRig) {
        updateThreadLine(this.threadLine, this.localRig?.root.position, this.remoteRig?.root.position, elapsed);
      }
      const g = this.level.goal;
      const ang = this.cinematicTimer * 0.42;
      this.camera.position.set(g.x + Math.sin(ang) * 14, g.y + 7.5, Math.cos(ang) * 14 + 4);
      this.camera.lookAt(g.x + 1.5, g.y + 4.5, -2.5);
      if (Math.random() < 0.14) {
        const colors = [0xff7ec3, 0xffd34f, 0x5be2ff, 0x9bffa6];
        this._spawnBurst(new THREE.Vector3(g.x + (Math.random() - 0.5) * 8, g.y + 6 + Math.random() * 4, 0), colors[Math.floor(Math.random() * colors.length)], 6);
      }
      if (this.cinematicTimer > 4.2) {
        this.mode = 'victory';
        this.cb.onEndingReady?.(this.getHudSnapshot());
      }
    } else if (this.mode === 'victory') {
      this.localRig?.update(dt, { action: 'wave', facing: 1 });
      this.remoteRig?.update(dt, { action: 'wave', facing: -1 });
    }

    this.renderer.render(this.scene, this.camera);
  }

  _pollGamepad() {
    if (typeof navigator.getGamepads !== 'function') return;
    const pads = navigator.getGamepads();
    const pad = Array.from(pads || []).find(p => p && p.connected);
    if (!pad) {
      this.gamepadPrevious.jump = false;
      this.gamepadPrevious.interact = false;
      return;
    }
    const axis = Number(pad.axes?.[0] || 0);
    this.input.left = axis < -0.22 || Boolean(pad.buttons?.[14]?.pressed);
    this.input.right = axis > 0.22 || Boolean(pad.buttons?.[15]?.pressed);
    this.input.run = Boolean(pad.buttons?.[4]?.pressed || pad.buttons?.[5]?.pressed);
    const jump = Boolean(pad.buttons?.[0]?.pressed);
    const interact = Boolean(pad.buttons?.[1]?.pressed || pad.buttons?.[2]?.pressed);
    if (jump && !this.gamepadPrevious.jump) this.setInput('jump', true);
    if (interact && !this.gamepadPrevious.interact) this.setInput('interact', true);
    this.gamepadPrevious.jump = jump;
    this.gamepadPrevious.interact = interact;
  }

  _stepPhysics(dt, elapsed) {
    const p = this.local;
    const lvl = this.level;
    const w = this.world;

    this.elapsedLevelTime += dt;
    if(this.bossObj&&!this.bossObj.defeated){this.bossObj.hitCooldown=Math.max(0,this.bossObj.hitCooldown-dt);this.bossObj.body.rotation.y+=dt*0.7;this.bossObj.group.position.y=this.bossObj.y-1.4+Math.sin(elapsed*2.2)*0.22;}
    if(this.ziplineObj&&this.input.interactPressed&&!this.ziplineObj.active&&Math.abs(p.x-this.ziplineObj.start)<1.6&&p.y<this.ziplineObj.y-1){this.ziplineObj.active=true;this.ziplineTimer=1.15;this.ziplineStart=p.x;this.cb.onWorldEvent?.({type:'zipline'});this.cb.onNotice?.('Zipline! Hold tight!');}
    if(this.ziplineObj?.active&&this.ziplineTimer>0){this.ziplineTimer=Math.max(0,this.ziplineTimer-dt);const t=1-this.ziplineTimer/1.15;p.x=THREE.MathUtils.lerp(this.ziplineStart,this.ziplineObj.end,t);const rideY=THREE.MathUtils.lerp(this.ziplineObj.startY,this.ziplineObj.endY,t);p.y=THREE.MathUtils.lerp(p.y,rideY-1,Math.min(1,dt*8));this.ziplineObj.trolley.position.set(p.x,rideY,-0.82);p.vx=0;p.vy=0;if(this.ziplineTimer===0){this.ziplineObj.active=false;p.vy=2;}}
    if (this.teamBoostTimer > 0) this.teamBoostTimer = Math.max(0, this.teamBoostTimer - dt);
    if (this.downed) {
      this.downedTimer -= dt; this.activePrompt = 'PARTNER DOWN! Your partner can revive you nearby.';
      this.localRig?.update(dt, { action: 'fall', facing: p.facing, hurtTimer: 0 });
      if (this.downedTimer <= 0) { this.downed = false; this.cb.onWorldEvent?.({ type: 'downedExpired' }); this.mode = 'gameover'; this.audio.playGameOver(); this.cb.onGameOver?.(this.getHudSnapshot()); }
      this.cb.onMoveBroadcast?.({x:Number(p.x.toFixed(2)),y:Number(p.y.toFixed(2)),facing:p.facing,action:'fall',vy:0,downed:this.downed});
      this.cb.onHudUpdate?.(this.getHudSnapshot()); return;
    }
    if (p.hurtTimer > 0) p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    if (p.interactTimer > 0) p.interactTimer = Math.max(0, p.interactTimer - dt);
    if (this.coyoteTimer > 0) this.coyoteTimer -= dt;
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer -= dt;

    // 1. Update moving platforms
    for (const mp of this.movingObjs) {
      const oldX = mp.curX;
      const oldY = mp.curY;
      const offset = Math.sin(elapsed * mp.data.speed + mp.data.phase) * mp.data.range;
      mp.curX = mp.baseX + (mp.data.axis === 'x' ? offset : 0);
      mp.curY = mp.baseY + (mp.data.axis === 'y' ? offset : 0);
      mp.dx = mp.curX - oldX;
      mp.dy = mp.curY - oldY;
      mp.mesh.position.set(mp.curX + mp.data.w / 2, mp.curY + mp.data.h / 2, 0);
    }

    // 2. Update collapsing bridges
    for (const cb of this.collapsingObjs) {
      if (cb.state === 'shaking') {
        cb.timer -= dt;
        cb.mesh.position.y = cb.baseY + Math.sin(elapsed * 45) * 0.08;
        cb.mesh.material.color.setHex(0xff5e78);
        if (cb.timer <= 0) {
          cb.state = 'gone';
          cb.respawnTimer = 3.2;
          cb.mesh.visible = false;
        }
      } else if (cb.state === 'gone') {
        cb.respawnTimer -= dt;
        if (cb.respawnTimer <= 0) {
          cb.state = 'solid';
          cb.mesh.position.y = cb.baseY;
          cb.mesh.material.color.setHex(0xc97b4b);
          cb.mesh.visible = true;
        }
      }
    }

    // 3. Update rolling rocks
    for (const rk of this.rockObjs) {
      rk.mesh.position.x += rk.dir * rk.data.speed * dt;
      rk.mesh.rotation.z -= rk.dir * rk.data.speed * dt * 1.1;
      if (rk.mesh.position.x <= rk.data.startX) { rk.mesh.position.x = rk.data.startX; rk.dir = 1; }
      if (rk.mesh.position.x >= rk.data.endX) { rk.mesh.position.x = rk.data.endX; rk.dir = -1; }
      const dx = p.x - rk.mesh.position.x;
      const dy = (p.y + 0.9) - rk.mesh.position.y;
      if (Math.hypot(dx, dy) < rk.data.r + 0.48) {
        this._hurtPlayer(1, dx >= 0 ? 1 : -1);
      }
    }

    // 4. Carry player with moving platform
    if (p.standingOn) {
      p.x += p.standingOn.dx || 0;
      p.y += p.standingOn.dy || 0;
    }

    // 5. Horizontal input
    const moveDir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    const sprinting = this.input.run && moveDir !== 0 && p.stamina > 0;
    const staminaDrain = this.heroPerk === 'stamina' ? 25 : 34;
    const staminaRegen = this.heroPerk === 'stamina' ? 30 : 22;
    p.stamina = Math.max(0, Math.min(100, p.stamina + (sprinting ? -staminaDrain : staminaRegen) * dt));
    const heroSpeed = (this.heroPerk === 'speed' ? 1.1 : 1) * (this.teamBoostTimer > 0 ? 1.32 : 1);
    const speed = w.moveSpeed * heroSpeed * (sprinting ? 1.48 : 1.0);
    p.vx = moveDir * speed;
    if (moveDir !== 0) p.facing = moveDir;

    // 6. Ladder check
    p.onLadder = lvl.ladders.some(l =>
      Math.abs(p.x - l.x) < 0.72 && p.y >= l.y - 0.3 && p.y <= l.y + l.h + 0.2
    );

    if (p.onLadder && (this.input.up || this.jumpBufferTimer > 0)) {
      p.vy = 5.4;
      p.grounded = false;
    } else {
      // Jump with coyote time & buffer
      if (this.jumpBufferTimer > 0 && (p.grounded || this.coyoteTimer > 0 || p.airJumpsRemaining > 0)) {
        const isAirJump = !p.grounded && this.coyoteTimer <= 0;
        if (isAirJump) p.airJumpsRemaining -= 1;
        p.vy = isAirJump ? w.jumpVel * 0.92 : w.jumpVel;
        p.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.localRig?.triggerSquash(isAirJump ? 0.88 : 1.24);
        this.audio.playJump();
        this._spawnBurst(new THREE.Vector3(p.x, p.y + 0.1, 0), isAirJump ? 0x8ceaff : 0xffffff, isAirJump ? 10 : 5);
      }
      // Gravity (gentler underwater!)
      p.vy -= w.gravity * dt;
      p.vy = Math.max(-22, p.vy);
    }

    // 7. Integrate X and stop the character at solid obstacle edges.
    const nextX = Math.max(lvl.minX, Math.min(lvl.maxX, p.x + p.vx * dt));
    let resolvedX = nextX;
    const overlapsVertically = (bottom, top) =>
      p.y + PLAYER_HEIGHT > bottom + 0.025 && p.y < top - 0.025;
    const blockHorizontal = (x, y, width, height) => {
      if (!overlapsVertically(y, y + height)) return;
      if (resolvedX + PLAYER_HALF_W <= x || resolvedX - PLAYER_HALF_W >= x + width) return;
      if (p.vx > 0) resolvedX = Math.min(resolvedX, x - PLAYER_HALF_W);
      else if (p.vx < 0) resolvedX = Math.max(resolvedX, x + width + PLAYER_HALF_W);
    };

    for (const s of lvl.solids) {
      if (s.kind === 'slope') continue;
      blockHorizontal(s.x, s.y, s.w, s.h);
    }
    for (const mp of this.movingObjs) {
      blockHorizontal(mp.curX, mp.curY, mp.data.w, mp.data.h);
    }
    for (const cb of this.collapsingObjs) {
      if (cb.state !== 'gone') blockHorizontal(cb.data.x, cb.data.y, cb.data.w, cb.data.h);
    }
    for (const d of this.doorObjs) {
      if (d.openProgress < 0.85) blockHorizontal(d.data.x, d.data.y, d.data.w, d.data.h);
    }
    p.x = resolvedX;
    if (Math.abs(p.x - nextX) > 0.0001) p.vx = 0;

    // 8. Integrate Y and resolve floors, platform sides, and overhead collisions.
    const prevY = p.y;
    const wasGrounded = p.grounded;
    p.y += p.vy * dt;
    p.grounded = false;
    p.standingOn = null;

    const tryLandOnTop = (surfaceY, ref = null) => {
      if (p.vy <= 0 && prevY >= surfaceY - 0.55 && p.y <= surfaceY) {
        p.y = surfaceY;
        if (!wasGrounded && p.vy < -5) {
          this.localRig?.triggerSquash(0.76);
          this.audio.playLand();
          this._spawnBurst(new THREE.Vector3(p.x, surfaceY + 0.05, 0), 0xeeeeee, 4);
        }
        p.vy = 0;
        p.grounded = true;
        this.coyoteTimer = COYOTE_TIME;
        if (ref) p.standingOn = ref;
        return true;
      }
      return false;
    };

    for (const s of lvl.solids) {
      if (p.x + PLAYER_HALF_W <= s.x || p.x - PLAYER_HALF_W >= s.x + s.w) continue;
      if (s.kind === 'slope') {
        const t = Math.max(0, Math.min(1, (p.x - s.x) / s.w));
        const surfaceY = THREE.MathUtils.lerp(s.fromY, s.toY, t);
        if (p.y <= surfaceY + 0.25 && prevY >= surfaceY - 0.9) {
          p.y = surfaceY;
          p.vy = Math.max(0, p.vy);
          p.grounded = true;
          this.coyoteTimer = COYOTE_TIME;
        }
      } else {
        const surfaceY = s.y + s.h;
        if (p.vy > 0 && prevY + PLAYER_HEIGHT <= s.y + 0.025 &&
            p.y + PLAYER_HEIGHT >= s.y && p.x + PLAYER_HALF_W > s.x &&
            p.x - PLAYER_HALF_W < s.x + s.w) {
          p.y = s.y - PLAYER_HEIGHT;
          p.vy = 0;
        } else {
          tryLandOnTop(surfaceY);
        }
      }
    }

    for (const mp of this.movingObjs) {
      if (p.x + PLAYER_HALF_W <= mp.curX || p.x - PLAYER_HALF_W >= mp.curX + mp.data.w) continue;
      tryLandOnTop(mp.curY + mp.data.h, mp);
    }

    for (const cb of this.collapsingObjs) {
      if (cb.state === 'gone') continue;
      const c = cb.data;
      if (p.x + PLAYER_HALF_W <= c.x || p.x - PLAYER_HALF_W >= c.x + c.w) continue;
      if (tryLandOnTop(c.y + c.h)) {
        if (cb.state === 'solid') {
          cb.state = 'shaking';
          cb.timer = c.delay;
        }
      }
    }

    // Landing restores the mid-air jump for the next leap.
    if (p.grounded) p.airJumpsRemaining = 1;

    // 9. Fall out of bounds -> hurt & return to checkpoint
    if (p.y < lvl.killY) {
      this._hurtPlayer(1, 0, true);
    }

    // 10. Spikes hazard check
    for (const sp of this.spikeObjs) {
      const s = sp.data;
      if (p.x + PLAYER_HALF_W * 0.6 > s.x && p.x - PLAYER_HALF_W * 0.6 < s.x + s.w &&
          p.y < s.y + s.h && p.y + 0.5 > s.y) {
        this._hurtPlayer(1, p.facing * -1);
      }
    }

    // 11. Partner rescue, boss strikes and zipline use existing ACTION.
    this.activePrompt = '';
    if(this.bossObj&&!this.bossObj.defeated&&Math.hypot(p.x-this.bossObj.x,p.y-this.bossObj.y)<3.2){this.activePrompt=`WORLD GUARDIAN ${this.bossObj.hp}/${this.bossObj.maxHp} — ACTION to strike`;if(this.input.interactPressed&&this.bossObj.hitCooldown<=0){this.bossObj.hp=Math.max(0,this.bossObj.hp-1);this.bossObj.hitCooldown=0.7;this._spawnBurst(new THREE.Vector3(this.bossObj.x,this.bossObj.y,0),0xffd34f,16);this.cb.onWorldEvent?.({type:'bossHit'});if(this.bossObj.hp===0){this.bossObj.defeated=true;this.bossObj.group.visible=false;this.cb.onNotice?.('World Guardian defeated!');}}}
    if(this.ziplineObj&&!this.ziplineObj.active&&Math.abs(p.x-this.ziplineObj.start)<2)this.activePrompt='Press ACTION to ride the zipline';
    if (this.hasPartner && this.remoteState.downed) {
      const d = Math.hypot(p.x - this.remoteState.x, p.y - this.remoteState.y);
      if (d <= 3.1) this.activePrompt = 'Partner down — use REVIVE to help.';
      if (this.reviveAttempt && d > 3.1) {
        this.cb.onWorldEvent?.({ type: 'reviveCancel' });
        this.reviveAttempt = null;
      }
    } else if (this.hasPartner && this.input.interactPressed && Math.hypot(p.x - this.remoteState.x, p.y - this.remoteState.y) < 3.4) {
      this.activateTeamPower();
    }
    for (const sw of this.switchObjs) {
      const dist = Math.hypot(p.x - sw.data.x, p.y - sw.data.y);
      const standing = dist < 1.05;
      const partnerOn = this.hasPartner && Math.hypot(this.remoteState.x - sw.data.x, this.remoteState.y - sw.data.y) < 1.25;
      const wasActive = sw.active;

      if (standing && this.input.interactPressed && !this.hasPartner) {
        // Solo Thread Echo: lock switch so solo player can cross dual-switch puzzle!
        this.lockedSwitches.add(sw.data.id);
        this.audio.playSwitch();
        this._spawnBurst(sw.grp.position, 0xffd34f, 12);
        p.interactTimer = 0.45;
      }

      const activeNow = standing || partnerOn || this.lockedSwitches.has(sw.data.id) || this.activatedSwitches.has(sw.data.id);
      sw.active = activeNow;
      sw.pad.position.y = activeNow ? 0.04 : 0.14;
      sw.mat.color.setHex(activeNow ? 0x45f09e : 0xff6b9d);
      sw.mat.emissive.setHex(activeNow ? 0x0f5c36 : 0x55122b);
      sw.halo.rotation.z += dt * (activeNow ? 4 : 1.2);

      if (standing && !this.hasPartner && !this.lockedSwitches.has(sw.data.id)) {
        this.activePrompt = 'Press E to lock switch (Thread Echo)';
      }

      if (wasActive !== activeNow && standing && this.isMultiplayer) {
        this.audio.playSwitch();
        this.cb.onWorldEvent?.({ type: 'switch', id: sw.data.id, active: activeNow });
      }
    }

    // 12. Doors update (open smoothly when required switches are active OR key collected)
    for (const d of this.doorObjs) {
      let shouldOpen = false;
      if (d.data.requiresSwitches) {
        shouldOpen = d.data.requiresSwitches.every(id => {
          const sw = this.switchObjs.find(s => s.data.id === id);
          return sw?.active;
        });
      } else if (d.data.requiresKey) {
        shouldOpen = p.keysHeld.has(d.data.requiresKey);
      }
      if (shouldOpen && !this.openedDoors.has(d.data.id)) {
        this.openedDoors.add(d.data.id);
        this.audio.playDoor();
        this._shake(0.18, 0.25);
        this._spawnBurst(d.mesh.position, 0xc48bff, 16);
      }
      if (this.openedDoors.has(d.data.id)) {
        d.openProgress = Math.min(1, d.openProgress + dt * 1.4);
      }
      d.mesh.position.y = d.baseY + d.openProgress * (d.data.h + 0.6);
    }

    // 13. Collectibles (Coins, Stars, Hearts, Keys, Chests, Checkpoints)
    for (const c of this.coinObjs) {
      if (c.collected) continue;
      c.mesh.rotation.y += dt * 3.0;
      c.mesh.position.y = c.data.y + Math.sin(elapsed * 3.5 + c.data.x) * 0.14;
      if (Math.hypot(p.x - c.data.x, (p.y + 0.9) - c.mesh.position.y) < 1.15) {
        c.collected = true;
        c.mesh.visible = false;
        p.coins += 1;
        this.audio.playCoin();
        this._spawnBurst(c.mesh.position, 0xffd34f, 8);
        this.cb.onWorldEvent?.({ type: 'collectCoin', id: c.data.id });
      }
    }

    for (const s of this.starObjs) {
      if (s.collected) continue;
      s.mesh.rotation.y += dt * 2.1;
      s.mesh.position.y = s.data.y + Math.sin(elapsed * 2.6 + s.data.x) * 0.2;
      if (Math.hypot(p.x - s.data.x, (p.y + 0.9) - s.mesh.position.y) < 1.35) {
        s.collected = true;
        s.mesh.visible = false;
        p.stars += 1;
        this.audio.playStar();
        this._spawnBurst(s.mesh.position, 0xfff078, 18);
        this.cb.onWorldEvent?.({ type: 'collectStar', id: s.data.id });
      }
    }

    for (const h of this.heartObjs) {
      if (h.collected) continue;
      h.mesh.rotation.y += dt * 2.2;
      h.mesh.position.y = h.data.y + Math.sin(elapsed * 3 + h.data.x) * 0.15;
      if (Math.hypot(p.x - h.data.x, (p.y + 0.9) - h.mesh.position.y) < 1.15) {
        h.collected = true;
        h.mesh.visible = false;
        p.hp = Math.min(p.maxHp, p.hp + 1);
        this.audio.playHeart();
        this._spawnBurst(h.mesh.position, 0xff6b9d, 14);
      }
    }

    for (const k of this.keyObjs) {
      if (k.collected) continue;
      k.mesh.rotation.y += dt * 2.4;
      k.mesh.position.y = k.data.y + Math.sin(elapsed * 3.0 + k.data.x) * 0.16;
      if (Math.hypot(p.x - k.data.x, (p.y + 0.9) - k.mesh.position.y) < 1.3) {
        k.collected = true;
        k.mesh.visible = false;
        p.keysHeld.add(k.data.id);
        this.audio.playKey();
        this._spawnBurst(k.mesh.position, 0xffd34f, 16);
        this.cb.onWorldEvent?.({ type: 'collectKey', id: k.data.id });
      }
    }

    for (const ch of this.chestObjs) {
      if (ch.opened) {
        ch.lid.rotation.x = THREE.MathUtils.lerp(ch.lid.rotation.x, -1.25, dt * 6);
        continue;
      }
      const dist = Math.hypot(p.x - ch.data.x, p.y - ch.data.y);
      if (dist < 1.85) {
        this.activePrompt = 'Press E to open Treasure Chest!';
        if (this.input.interactPressed || dist < 0.95) {
          ch.opened = true;
          this.openedChests.add(ch.data.id);
          p.chestsOpened += 1;
          p.coins += ch.data.coins || 10;
          p.interactTimer = 0.5;
          this.audio.playChest();
          this._spawnBurst(ch.grp.position.clone().add(new THREE.Vector3(0, 0.9, 0)), 0xffd34f, 22);
          this.cb.onWorldEvent?.({ type: 'openChest', id: ch.data.id });
        }
      }
    }

    for (const cp of this.checkpointObjs) {
      if (cp.active) continue;
      if (Math.abs(p.x - cp.data.x) < 1.6 && Math.abs(p.y - cp.data.y) < 2.2) {
        cp.active = true;
        cp.flagMat.color.setHex(0xffd34f);
        cp.flagMat.emissive.setHex(0x885500);
        p.checkpoint = { x: cp.data.x, y: cp.data.y + 0.5 };
        p.hp = p.maxHp;
        this.audio.playCheckpoint();
        this._spawnBurst(cp.grp.position.clone().add(new THREE.Vector3(0, 2.0, 0)), 0xffd34f, 16);
      }
    }

    // 14. Goal portal check
    if (this.goalBeacon) this.goalBeacon.rotation.z += dt * 1.1;
    if (Math.hypot(p.x - lvl.goal.x, p.y - lvl.goal.y) < 2.25) {
      if(this.bossObj&&!this.bossObj.defeated)this.activePrompt=`Defeat the World Guardian first (${this.bossObj.hp} energy left)!`;
      else if(this.isMultiplayer&&this.hasPartner&&Math.hypot(this.remoteState.x-p.x,this.remoteState.y-p.y)>14)this.activePrompt='Wait for your partner to reach the portal!';
      else this._triggerVictory();
      this.cb.onWorldEvent?.({ type: 'levelComplete', levelId: lvl.id });
    }

    // Clear one-shot interact flag
    this.input.interactPressed = false;

    // 15. Character animation selection & footsteps
    let action = 'idle';
    if (p.interactTimer > 0) action = 'wave';
    else if (!p.grounded) action = p.vy >= 0 ? 'jump' : 'fall';
    else if (Math.abs(p.vx) > 0.25) action = Math.abs(p.vx) > 8.2 ? 'run' : 'walk';
    p.action = action;

    if (p.grounded && Math.abs(p.vx) > 0.5) {
      p.stepTimer -= dt;
      if (p.stepTimer <= 0) {
        p.stepTimer = this.input.run ? 0.24 : 0.34;
        this.audio.playFootstep();
      }
    }

    if (this.localRig) {
      this.localRig.root.position.set(p.x, p.y, this.isMobileDevice ? 0.65 : 0);
      this.localRig.setAction(action);
      this.localRig.update(dt, { action, facing: p.facing, vy: p.vy, hurtTimer: p.hurtTimer });
    }

    // 16. Remote partner interpolation + Thread of Us tether
    if (this.remoteRig && this.hasPartner) {
      this.remoteRig.root.position.x = THREE.MathUtils.lerp(this.remoteRig.root.position.x, this.remoteState.x, Math.min(1, dt * 12));
      this.remoteRig.root.position.y = THREE.MathUtils.lerp(this.remoteRig.root.position.y, this.remoteState.y, Math.min(1, dt * 12));
      this.remoteRig.setAction(this.remoteState.action);
      this.remoteRig.update(dt, {
        action: this.remoteState.action,
        facing: this.remoteState.facing,
        vy: this.remoteState.vy
      });
      updateThreadLine(this.threadLine, this.localRig?.root.position, this.remoteRig?.root.position, elapsed);
    } else if (this.threadLine) {
      this.threadLine.visible = false;
    }

    // 17. Broadcast move to server & update HUD
    this.cb.onMoveBroadcast?.({
      x: Number(p.x.toFixed(2)),
      y: Number(p.y.toFixed(2)),
      facing: p.facing,
      action: p.action,
      vy: Number(p.vy.toFixed(2))
    });
    this.cb.onHudUpdate?.(this.getHudSnapshot());
  }

  _hurtPlayer(amount = 1, knockDir = 0, fell = false) {
    const p = this.local;
    if (!fell && p.hurtTimer > 0) return;
    p.hp = Math.max(0, p.hp - amount);
    p.hurtTimer = this.heroPerk === 'guard' ? 1.8 : 1.35;
    this.audio.playHurt();
    this._shake(0.32, 0.28);
    this._spawnBurst(new THREE.Vector3(p.x, p.y + 1.0, 0), 0xff4d79, 12);

    if (p.hp <= 0) {
      if (this.isMultiplayer && this.hasPartner) { this.downed = true; this.downedTimer = 14; p.hp = 0; p.vx = 0; p.vy = 0; this.cb.onWorldEvent?.({ type: 'downed' }); this.cb.onNotice?.('You are down! Your partner has 14 seconds to revive you.'); return; }
      this.mode = 'gameover'; this.audio.playGameOver(); this.cb.onGameOver?.(this.getHudSnapshot()); return;
    }

    if (fell) {
      p.x = p.checkpoint.x;
      p.y = p.checkpoint.y + 0.5;
      p.vx = 0;
      p.vy = 0;
    } else {
      p.vy = 8.5;
      p.x += knockDir * 1.1;
    }
  }

  _triggerVictory() {
    const snap = this.getHudSnapshot();
    this._spawnBurst(new THREE.Vector3(this.level.goal.x, this.level.goal.y + 2.5, 0), 0xffd34f, 28);
    this._spawnBurst(new THREE.Vector3(this.level.goal.x, this.level.goal.y + 3.0, 0), 0xff7ec3, 24);
    if (this.level.id === 50) {
      this.mode = 'cinematic';
      this.cinematicTimer = 0;
      this.audio.playEnding();
    } else {
      this.mode = 'victory';
      this.audio.playVictory();
      this.cb.onVictory?.(snap);
    }
  }

  setCameraMode(mode) {
    if (!this.cameraModes.includes(mode)) return this.cameraMode;
    this.cameraMode = mode;
    if (this.level && this.local) {
      const p = this.local;
      if (mode === 'side') {
        this.camera.position.set(p.x + p.facing * 2.4, p.y + 3.7, 14.5);
      } else if (mode === 'behind') {
        this.camera.position.set(p.x - p.facing * 1.8, p.y + 3.0, -10.5);
      } else if (mode === 'front') {
        this.camera.position.set(p.x + p.facing * 1.8, p.y + 2.8, 9.5);
      }
      this.camera.lookAt(p.x, p.y + 1.1, 0);
    }
    return this.cameraMode;
  }

  cycleCameraMode() {
    const next = (this.cameraModes.indexOf(this.cameraMode) + 1) % this.cameraModes.length;
    return this.setCameraMode(this.cameraModes[next]);
  }

  _stepCamera(dt) {
    const p = this.local;
    let targetX, targetY, targetZ;
    if (this.cameraMode === 'behind') {
      targetX = p.x - p.facing * 1.8;
      targetY = Math.max(1.8, p.y + 3.0);
      targetZ = -10.5;
    } else if (this.cameraMode === 'front') {
      targetX = p.x + p.facing * 1.8;
      targetY = Math.max(1.8, p.y + 2.8);
      targetZ = 9.5;
    } else if (this.cameraMode === 'cinematic') {
      this.cameraOrbit += dt * 0.24;
      targetX = p.x + Math.sin(this.cameraOrbit) * 10;
      targetY = Math.max(2.5, p.y + 5.2 + Math.sin(this.cameraOrbit * 0.7) * 0.8);
      targetZ = Math.cos(this.cameraOrbit) * 10 + 3;
    } else {
      // A closer mobile follow camera makes the hero and nearby hazards easier
      // to read on a phone; desktop framing remains unchanged.
      const mobileZoom = this.isMobileDevice;
      // Bring the hero and nearby platforms closer on Android without changing desktop framing.
      targetX = p.x + p.facing * (mobileZoom ? 0.2 : 1.9);
      targetY = Math.max(1.7, p.y + (mobileZoom ? 3.45 : 3.35));
      targetZ = mobileZoom ? 10.8 : 12.5;
    }
    const smooth = Math.min(1, dt * (this.cameraMode === 'cinematic' ? 2.2 : 4.0));
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetX, smooth);
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetY, smooth);
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, targetZ, smooth);

    let sx = 0, sy = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      sx = (Math.random() - 0.5) * this.shakeStrength;
      sy = (Math.random() - 0.5) * this.shakeStrength;
    }
    this.camera.lookAt(p.x + sx, p.y + (this.cameraMode === 'cinematic' ? 1.4 : 1.05) + sy, this.isMobileDevice ? 0.65 : 0);
  }

  dispose() {
    this.renderingSuspended = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('gamepadconnected', this._handleGamepadConnected);
    document.removeEventListener('visibilitychange', this._handleVisibilityChange);
    window.removeEventListener('pageshow', this._handleVisibilityChange);
    window.removeEventListener('gamepaddisconnected', this._handleGamepadDisconnected);
    this.renderer?.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer?.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    this._clearScene();
    this.renderer?.dispose();
  }
}

// 3D Interactive Character Selection Turntable
export class CharacterPreview {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40);
    this.camera.position.set(0, 1.45, 4.4);
    this.camera.lookAt(0, 1.1, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x5c3c7e, 2.2));
    const key = new THREE.DirectionalLight(0xfff6e8, 2.2);
    key.position.set(3, 6, 4);
    this.scene.add(key);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.3, 0.18, 28),
      new THREE.MeshStandardMaterial({ color: 0x3b2663, emissive: 0x1a0e33, metalness: 0.35, roughness: 0.4 })
    );
    disc.position.y = -0.09;
    this.scene.add(disc);

    this.rig = null;
    this.rotationY = 0;
    this.autoSpin = false; // Let the player inspect the hero manually.
    this.cameraDistance = 4.4;
    this.cameraHeight = 1.45;
    this.clock = new THREE.Clock();
    this.active = false;
    this.raf = null;

    // Grab and drag the actual 3D preview to inspect every side yourself.
    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.style.cursor = 'grab';
    let pointerId = null, lastX = 0, lastY = 0;
    dom.addEventListener('pointerdown', e => {
      if (e.button !== undefined && e.button !== 0) return;
      pointerId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      this.autoSpin = false;
      dom.style.cursor = 'grabbing';
      dom.setPointerCapture?.(pointerId);
      e.preventDefault();
    });
    dom.addEventListener('pointermove', e => {
      if (pointerId === null || e.pointerId !== pointerId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      this.rotationY += dx * 0.012;
      this.cameraHeight = THREE.MathUtils.clamp(this.cameraHeight + dy * 0.008, 0.85, 2.35);
      lastX = e.clientX;
      lastY = e.clientY;
      this.updateCamera();
    });
    const releasePointer = e => {
      if (pointerId === null || (e.pointerId !== undefined && e.pointerId !== pointerId)) return;
      try { dom.releasePointerCapture?.(pointerId); } catch {}
      pointerId = null;
      dom.style.cursor = 'grab';
    };
    dom.addEventListener('pointerup', releasePointer);
    dom.addEventListener('pointercancel', releasePointer);
    dom.addEventListener('lostpointercapture', releasePointer);
    dom.addEventListener('wheel', e => {
      e.preventDefault();
      this.cameraDistance = THREE.MathUtils.clamp(this.cameraDistance + Math.sign(e.deltaY) * 0.25, 2.7, 6.5);
      this.updateCamera();
    }, { passive: false });
    dom.addEventListener('dblclick', () => {
      this.rotationY = 0;
      this.cameraHeight = 1.45;
      this.cameraDistance = 4.4;
      this.updateCamera();
    });
  }

  updateCamera() {
    this.camera.position.set(0, this.cameraHeight, this.cameraDistance);
    this.camera.lookAt(0, 1.1, 0);
  }

  async show(characterName, outfitId) {
    this.resize();
    if (this.rig) {
      this.scene.remove(this.rig.root);
      this.rig.dispose();
    }
    this.rig = new CharacterRig(characterName, { label: '', outfitId, isLocal: true });
    this.scene.add(this.rig.root);
    await this.rig.load();
    this.rig.setAction('wave', true);
    if (!this.active) {
      this.active = true;
      this._tick();
    }
  }

  setOutfit(outfitId) {
    this.rig?.setOutfit(outfitId);
  }

  rotateBy(rad) {
    this.autoSpin = false;
    this.rotationY += rad;
  }

  stop() {
    this.active = false;
    cancelAnimationFrame(this.raf);
  }

  resize() {
    const w = this.container.clientWidth || 320;
    const h = this.container.clientHeight || 300;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _tick() {
    if (!this.active) return;
    this.raf = requestAnimationFrame(() => this._tick());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (this.autoSpin) this.rotationY += dt * 0.6;
    if (this.rig) {
      this.rig.root.rotation.y = this.rotationY;
      this.rig.mixer?.update(dt);
    }
    this.renderer.render(this.scene, this.camera);
  }
}
