// Main Application Controller for THREADS OF US
// Connects UI screens, Character Turntable, 50-level Progression, Audio, Multiplayer & 3D GameEngine.

import { AudioSystem } from './audio.js';
import { GameEngine, CharacterPreview } from './engine.js';
import { MultiplayerClient } from './multiplayer.js';
import { WORLDS, getLevelMetaList } from './levels.js';
import { loadSave, persistSave, recordLevelComplete, unlockOutfit, OUTFITS } from './storage.js';

const $ = id => document.getElementById(id);

const save = loadSave();
const DEFAULT_KEYBINDS = {
  left: 'KeyA', right: 'KeyD', up: 'KeyW',
  run: 'ShiftLeft', jump: 'Space', interact: 'KeyE', camera: 'KeyC'
};
save.settings.keyboardControls = { ...DEFAULT_KEYBINDS, ...(save.settings.keyboardControls || {}) };
const KEYBIND_LABELS = {
  left: 'Move Left', right: 'Move Right', up: 'Move Up',
  run: 'Run', jump: 'Jump', interact: 'Interact', camera: 'Camera'
};
let listeningForKey = null;
const audio = new AudioSystem();
audio.applySettings(save.settings);

const allLevels = getLevelMetaList();
let activeWorldTab = 1;
let currentLevelId = save.lastPlayedLevel || 1;
let returnScreenFromSettings = 'home';
let charPreview = null;
let toastTimer = null;
let mobileGameHistoryEntry = false;

function showToast(msg, duration = 2600) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), duration);
}

function showScreen(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  if (name) {
    const el = $('screen-' + name);
    if (el) el.classList.add('active');
  }
  const inGame = name === 'playing' || name === 'pause' || name === 'victory' || name === 'gameover' || name === 'ending';
  $('hud').classList.toggle('active', inGame && name === 'playing');
  document.body.classList.toggle('mobile-game-active', ['playing', 'pause', 'victory', 'gameover', 'ending'].includes(name));

  if (name !== 'chars' && charPreview) {
    charPreview.stop();
  }
  refreshHomeStats();
}

function refreshHomeStats() {
  $('home-coins').textContent = save.totalCoins;
  $('home-stars').textContent = save.totalStars;
  $('home-unlocked').textContent = save.unlockedLevel;
  $('outfit-coins').textContent = save.totalCoins;
  $('hud-total-coins').textContent = save.totalCoins;

  const muteIcon = save.settings.muted ? '🔇' : '🔊';
  $('btn-quick-mute').textContent = muteIcon;
  $('btn-hud-mute').textContent = muteIcon;
}

// ---------- MULTIPLAYER CLIENT ----------
const mp = new MultiplayerClient({
  onStatus(text, ok) {
    $('mp-conn-text').textContent = text;
    $('mp-conn-dot').className = 'dot ' + (ok ? 'on' : 'off');
  },
  onPing(ms) {
    $('mp-ping').textContent = `${ms}ms`;
  },
  onNotice(msg) {
    showToast(msg, 3200);
  },
  onJoined(data) {
    showToast(`Joined room ${data.room}!`, 2400);
    $('mp-room-display').style.display = 'block';
    $('mp-room-code').textContent = data.room;
    $('mp-lobby-players').style.display = 'block';
    renderLobbyPlayers(data.players || []);
    if (data.levelId) currentLevelId = data.levelId;
  },
  onPlayers(players) {
    renderLobbyPlayers(players);
    const partner = mp.getPartner();
    if (engine.mode === 'playing' || engine.mode === 'paused') {
      engine.setRemotePlayer(partner);
      $('hud-partner-status').textContent = partner
        ? (partner.downed ? `🆘 ${partner.name} is down` : `💚 ${partner.name}`)
        : 'Waiting for partner...';
      syncCoopAssistUI();
    }
  },
  onWorldEvent(evt) {
    engine.applyWorldEvent(evt);
    if (evt?.type === 'downed') showToast('Your partner is down! Move close and use REVIVE.', 4200);
    if (evt?.type === 'help' && evt.active) showToast(`🆘 ${evt.name || 'Your partner'} is asking for help!`, 4200);
    if (evt?.type === 'revive' && evt.rescuerId === mp.getMyId()) {
      save.coopRevives = (save.coopRevives || 0) + 1;
      persistSave(save);
      renderAchievements();
    }
    if (evt?.type === 'revive') showToast('💚 Partner rescue successful!', 2600);
    syncCoopAssistUI();
  },
  onLevelSync(data) {
    if (data?.levelId) {
      startGame(data.levelId, true);
    }
  },
  onPartnerLeft(data) {
    showToast(`${data?.name || 'Your partner'} disconnected.`, 3200);
    engine.setRemotePlayer(null);
    engine.reviveAttempt = null;
    engine.helpRequested = false;
    $('hud-partner-status').textContent = 'Partner disconnected';
    syncCoopAssistUI();
  },
  onDisconnect() {
    if (engine.mode === 'playing') {
      $('hud-partner-status').textContent = 'Reconnecting...';
    }
  }
});

function renderLobbyPlayers(players) {
  const list = $('mp-player-list');
  list.innerHTML = '';
  players.forEach(p => {
    const slot = document.createElement('div');
    slot.className = 'player-slot';
    const isMe = p.id === mp.getMyId();
    slot.innerHTML = `
      <span><span class="dot on"></span><strong>${p.name}</strong> ${isMe ? '(You)' : ''}</span>
      <span style="color:${p.character === 'Shizuka' ? '#ff8cd0' : '#66c2ff'}">${p.character}</span>
    `;
    list.appendChild(slot);
  });
}

// ---------- 3D GAME ENGINE ----------
const engine = new GameEngine({
  container: $('canvas-root'),
  audio,
  callbacks: {
    onHudUpdate(snap) {
      updateHud(snap);
    },
    onLoadingStatus(message) {
      const status = $('loading-status');
      if (status) status.textContent = message;
    },
    onNotice(message) { showToast(message, 3000); },
    onMoveBroadcast(payload) {
      if (mp.isInRoom()) mp.sendMove(payload);
    },
    onWorldEvent(evt) {
      if (mp.isInRoom()) mp.sendWorldEvent(evt);
    },
    onRescue() {
      save.coopRevives = (save.coopRevives || 0) + 1;
      persistSave(save);
      renderAchievements();
    },
    onVictory(snap) {
      finishLevel(snap, false);
    },
    onEndingReady(snap) {
      finishLevel(snap, true);
    },
    onGameOver() {
      showScreen('gameover');
    }
  }
});
engine.applyQuality(save.settings.graphicsQuality);
engine.setCameraShake(save.settings.cameraShake);

function syncCoopAssistUI() {
  const inCoop = mp.isInRoom() && engine.mode === 'playing' && engine.hasPartner;
  const partner = mp.getPartner();
  const partnerDown = Boolean(partner?.downed || engine.remoteState.downed);
  $('btn-coop-revive').style.display = inCoop && partnerDown ? 'inline-flex' : 'none';
  $('btn-coop-help').style.display = inCoop ? 'inline-flex' : 'none';
  $('btn-coop-help').textContent = engine.helpRequested ? 'CANCEL HELP' : '🆘 HELP';
  const asking = inCoop && engine.remoteState.helpRequested && !partnerDown;
  $('coop-help-notice').textContent = asking ? `🆘 ${partner.name || 'Your partner'} is asking for help!` : '';
  $('coop-help-notice').classList.toggle('show', Boolean(asking));
  const running = Boolean(engine.reviveAttempt);
  $('coop-revive-progress').classList.toggle('show', running);
  $('coop-revive-progress').classList.toggle('running', running);
  if (!inCoop || !partnerDown) $('coop-revive-progress').classList.remove('show', 'running');
}

function updateHud(snap) {
  if (!snap || !snap.levelId) return;
  const hearts = '❤️'.repeat(Math.max(0, snap.hp)) + '🖤'.repeat(Math.max(0, snap.maxHp - snap.hp));
  $('hud-hp').textContent = hearts;
  $('hud-coins').textContent = snap.coins;
  $('hud-total-coins').textContent = save.totalCoins;
  $('hud-stamina').style.width = `${snap.stamina ?? 100}%`;
  $('hud-air-jump').textContent = snap.airJumpReady ? '✨ DOUBLE JUMP READY' : '↗ DOUBLE JUMP USED';
  $('hud-air-jump').classList.toggle('used', !snap.airJumpReady);
  $('hud-stars').textContent = snap.stars;
  $('hud-level-badge').textContent = `Lv ${snap.levelId}`;
  $('hud-progress').style.width = `${snap.progress}%`;
  $('hud-pct').textContent = `${snap.progress}%`;
  if (snap.downed) $('hud-partner-status').textContent = `🆘 DOWN — ${snap.reviveSeconds}s to rescue`;
  else if (snap.teamBoost) $('hud-partner-status').textContent = '✨ TEAM BOOST ACTIVE';
  syncCoopAssistUI();

  const hasKey = snap.keys > 0;
  $('hud-key-pill').style.display = hasKey ? 'inline-flex' : 'none';
  $('hud-keys').textContent = snap.keys;

  const promptEl = $('hud-prompt');
  if (snap.prompt) {
    promptEl.textContent = snap.prompt;
    promptEl.classList.add('show');
  } else {
    promptEl.classList.remove('show');
  }
}

function finishLevel(snap, isFinalEnding) {
  const coOpFinish = mp.isInRoom();
  const teamBonus = coOpFinish ? Math.ceil(snap.coins * 0.15) + 5 : 0;
  if (coOpFinish) { save.coopLevels = (save.coopLevels || 0) + 1; if (snap.levelId % 10 === 0) save.coopGuardians = (save.coopGuardians || 0) + 1; }
  recordLevelComplete(save, snap.levelId, {
    coins: snap.coins + teamBonus,
    stars: snap.stars,
    maxStars: 3,
    chests: snap.chests,
    time: Math.round(snap.time)
  });
  persistSave(save);
  refreshHomeStats();
  renderAchievements();
  if (teamBonus) showToast(`🤝 Partner bonus: +${teamBonus} coins!`, 2800);

  if (isFinalEnding) {
    showScreen('ending');
    return;
  }

  $('vic-subtitle').textContent = `Level ${snap.levelId}: ${snap.levelName} (${snap.worldName})`;
  const duoCelebration = $('vic-duo-celebration');
  duoCelebration.hidden = !coOpFinish;
  $('vic-stars').textContent = '⭐'.repeat(snap.stars) + '☆'.repeat(Math.max(0, 3 - snap.stars));
  $('vic-coins').textContent = snap.coins;
  $('vic-chests').textContent = snap.chests;
  $('vic-time').textContent = `${Math.round(snap.time)}s`;
  $('btn-next-level').style.display = snap.levelId < 50 ? 'inline-flex' : 'none';
  showScreen('victory');
}

function enterMobileImmersiveMode() {
  if (!window.matchMedia('(max-width: 760px) and (pointer: coarse)').matches) return;

  // This runs directly from the Play/Level button gesture. Android Chrome can then
  // hide its browser bars; installed PWA mode is already standalone/fullscreen.
  let fullscreenRequest = Promise.resolve();
  if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
    try {
      fullscreenRequest = document.documentElement.requestFullscreen({ navigationUI: 'hide' })
        .catch(() => document.documentElement.requestFullscreen().catch(() => null));
    } catch (_) {}
  }

  // Try the orientation lock while the original tap is still active, then retry
  // after fullscreen has settled. CSS below remains the fallback on iOS/unsupported browsers.
  try {
    const lock = screen.orientation?.lock?.('landscape');
    lock?.catch?.(() => {});
  } catch (_) {}
  Promise.resolve(fullscreenRequest)
    .then(() => screen.orientation?.lock?.('landscape'))
    .catch(() => {});
}

function exitMobileImmersiveMode() {
  if (document.fullscreenElement && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  }
  try { screen.orientation?.unlock?.(); } catch (_) {}
}

function startGame(levelId, isCoop = false) {
  audio.unlock();
  enterMobileImmersiveMode();
  currentLevelId = levelId;
  const partner = isCoop ? mp.getPartner() : null;
  $('hud-partner-status').textContent = isCoop
    ? (partner ? `💚 ${partner.name}` : 'Waiting for partner...')
    : 'Solo Mode';

  showScreen('loading');
  $('loading-status').textContent = 'Building your world…';
  if (window.matchMedia('(max-width: 760px) and (pointer: coarse)').matches) {
    try { history.pushState({ threadsOfUsGame: true }, '', location.href); mobileGameHistoryEntry = true; } catch (_) {}
  }
  applyTouchControlPref();
  const perkMessages = {
    Thanshi:'Gentle Adventurer: your journey begins!',
    Punith:'Brave Companion: ready to run into adventure!',
    Gnan:'Clever Companion: ready to solve every challenge!',
    Reyanshi:'Kind Adventurer: bring heart to the journey!',
  };
  if (perkMessages[save.selectedCharacter]) showToast(perkMessages[save.selectedCharacter], 3600);
  engine.loadLevel(levelId, {
    character: save.selectedCharacter,
    outfit: save.selectedOutfit[save.selectedCharacter] || 'classic',
    playerName: save.playerName || save.selectedCharacter,
    multiplayer: isCoop,
    partner
  }).then(() => {
    if (engine.mode === 'playing') showScreen('playing');
  }).catch(error => {
    console.error('Unable to start adventure:', error);
    showToast('The level could not be loaded. Please try again.', 3600);
    showScreen('home');
    mobileGameHistoryEntry = false;
    exitMobileImmersiveMode();
    engine.enterShowcase();
  });
}

function returnHome() {
  if (document.getElementById('screen-home')?.classList.contains('active')) return;
  audio.playClick();
  mobileGameHistoryEntry = false;
  showScreen('home'); // Remove mobile gameplay layout before browser bars/orientation change.
  exitMobileImmersiveMode();
  audio.setWorldTheme(1);
  engine.enterShowcase();
  requestAnimationFrame(() => engine.resize());
}


// Android/browser Back should return from the active game instead of leaving a
// half-rotated fullscreen canvas behind when fullscreen is dismissed.
window.addEventListener('popstate', () => {
  if (document.body.classList.contains('mobile-game-active')) {
    mobileGameHistoryEntry = false;
    returnHome();
  }
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && document.body.classList.contains('mobile-game-active')) {
    returnHome();
  }
  requestAnimationFrame(() => engine.resize());
});
window.addEventListener('orientationchange', () => {
  requestAnimationFrame(() => requestAnimationFrame(() => engine.resize()));
});

// ---------- CHARACTER SELECTION UI ----------
function openCharScreen() {
  audio.playClick();
  showScreen('chars');
  if (!charPreview) {
    charPreview = new CharacterPreview($('char-preview-canvas'));
  }
  syncCharCards();
  renderOutfits();
  charPreview.show(save.selectedCharacter, save.selectedOutfit[save.selectedCharacter] || 'classic');
}

function syncCharCards() {
  document.querySelectorAll('#screen-chars [data-character]').forEach(card => {
    const selected = card.dataset.character === save.selectedCharacter;
    card.classList.toggle('active', selected);
    card.setAttribute('aria-pressed', String(selected));
  });
  document.querySelectorAll('[data-mp-character]').forEach(btn => {
    const selected = btn.dataset.mpCharacter === save.selectedCharacter;
    btn.classList.toggle('selected', selected);
    btn.setAttribute('aria-pressed', String(selected));
  });
}

function renderOutfits() {
  const container = $('outfit-list');
  container.innerHTML = '';
  const currentOutfit = save.selectedOutfit[save.selectedCharacter] || 'classic';
  OUTFITS.forEach(o => {
    const unlocked = save.unlockedOutfits.includes(o.id);
    const chip = document.createElement('div');
    chip.className = 'outfit-chip' + (currentOutfit === o.id ? ' selected' : '');
    chip.innerHTML = `
      <div class="swatch" style="background:${o.color};"></div>
      <strong>${o.name}</strong>
      <div class="small-muted">${unlocked ? (currentOutfit === o.id ? 'Equipped' : 'Owned') : `🪙 ${o.cost}`}</div>
    `;
    chip.onclick = () => {
      audio.playClick();
      if (unlocked) {
        save.selectedOutfit[save.selectedCharacter] = o.id;
        persistSave(save);
        charPreview?.setOutfit(o.id);
        renderOutfits();
      } else {
        const res = unlockOutfit(save, o.id);
        if (res.ok) {
          audio.playChest();
          save.selectedOutfit[save.selectedCharacter] = o.id;
          persistSave(save);
          charPreview?.setOutfit(o.id);
          showToast(`Unlocked ${o.name}! ✨`);
          refreshHomeStats();
          renderOutfits();
        } else {
          showToast(`Need ${o.cost} coins to unlock ${o.name}.`);
        }
      }
    };
    container.appendChild(chip);
  });
}


function renderStore() {
  const grid = $('store-grid');
  if (!grid) return;
  $('store-coins').textContent = save.totalCoins;
  grid.innerHTML = '';
  const current = save.selectedOutfit[save.selectedCharacter] || 'classic';
  OUTFITS.forEach(item => {
    const owned = save.unlockedOutfits.includes(item.id);
    const equipped = current === item.id;
    const card = document.createElement('article');
    card.className = 'store-item' + (equipped ? ' equipped' : '');
    card.innerHTML = `
      <div class="store-item-art" style="--item-color:${item.color};--item-accent:${item.accent}">
        <span class="store-item-spark">✦</span><span class="store-item-icon">${item.icon || '👕'}</span>
        <span class="store-item-tag">${item.id === 'classic' ? 'STARTER' : 'FULL LOOK • CLOTHES + SHOES + ACCESSORY'}</span>
      </div>
      <div class="store-item-copy"><h3>${item.name}</h3><p>${item.desc}</p>
      <div class="store-item-bottom"><strong>${owned ? 'OWNED' : '🪙 ' + item.cost}</strong>
      <button class="btn ${equipped ? '' : 'primary'} store-buy" type="button">${equipped ? '✓ EQUIPPED' : owned ? 'EQUIP' : 'UNLOCK'}</button></div></div>`;
    const button = card.querySelector('button');
    button.disabled = equipped;
    button.onclick = () => {
      audio.playClick();
      if (owned) {
        save.selectedOutfit[save.selectedCharacter] = item.id;
        persistSave(save);
        charPreview?.setOutfit(item.id);
        showToast(item.name + ' equipped!');
      } else {
        const result = unlockOutfit(save, item.id);
        if (!result.ok) { showToast(`You need ${item.cost - save.totalCoins} more coins.`); return; }
        save.selectedOutfit[save.selectedCharacter] = item.id;
        persistSave(save);
        charPreview?.setOutfit(item.id);
        audio.playChest();
        showToast(item.name + ' unlocked and equipped!');
      }
      renderStore();
      refreshHomeStats();
      renderOutfits();
    };
    grid.appendChild(card);
  });
}
function openStore() {
  audio.playClick();
  renderStore();
  showScreen('store');
}

// ---------- LEVEL SELECT UI ----------
function openLevelSelect() {
  audio.playClick();
  renderWorldTabs();
  renderLevelGrid();
  showScreen('levels');
}

function renderWorldTabs() {
  const tabs = $('world-tabs');
  tabs.innerHTML = '';
  WORLDS.forEach(w => {
    const btn = document.createElement('button');
    btn.className = 'btn' + (activeWorldTab === w.id ? ' selected' : '');
    btn.textContent = `${w.icon} ${w.name}`;
    btn.onclick = () => {
      audio.playClick();
      activeWorldTab = w.id;
      renderWorldTabs();
      renderLevelGrid();
    };
    tabs.appendChild(btn);
  });
  const curW = WORLDS.find(w => w.id === activeWorldTab);
  $('world-desc').textContent = curW ? `${curW.subtitle} — ${curW.desc}` : '';
}

function renderLevelGrid() {
  const grid = $('level-grid');
  grid.innerHTML = '';
  allLevels
    .filter(l => l.worldId === activeWorldTab)
    .forEach(l => {
      const done = save.completedLevels[l.id];
      const unlocked = l.id <= save.unlockedLevel;
      const stars = done ? done.stars : 0;
      const card = document.createElement('button');
      card.className = 'level-card' + (unlocked ? '' : ' locked');
      card.innerHTML = `
        <div class="num">Level ${l.id} ${unlocked ? '' : '🔒'}</div>
        <div class="name">${l.name}</div>
        <div class="small-muted">${l.subtitle}</div>
        <div class="stars">${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
      `;
      card.onclick = () => {
        if (!unlocked) {
          showToast(`Complete Level ${l.id - 1} to unlock this adventure!`);
          return;
        }
        audio.playClick();
        if (mp.isInRoom()) {
          mp.sendStartLevel(l.id);
        }
        startGame(l.id, mp.isInRoom());
      };
      grid.appendChild(card);
    });
}

// ---------- ACHIEVEMENTS & ADVENTURE MILESTONES ----------
const ACHIEVEMENTS = [
  { id:'first-step', icon:'🌱', title:'First Steps', desc:'Complete your first adventure level.', target:1, value:() => Object.keys(save.completedLevels).length },
  { id:'pathfinder', icon:'🧭', title:'Pathfinder', desc:'Complete 10 different levels.', target:10, value:() => Object.keys(save.completedLevels).length },
  { id:'world-hopper', icon:'🌍', title:'World Hopper', desc:'Complete a level in all five worlds.', target:5, value:() => new Set(Object.keys(save.completedLevels).map(id => Math.ceil(Number(id) / 10))).size },
  { id:'star-seeker', icon:'✨', title:'Star Seeker', desc:'Collect 15 level stars.', target:15, value:() => save.totalStars },
  { id:'treasure-keeper', icon:'🧰', title:'Treasure Keeper', desc:'Open 10 treasure chests.', target:10, value:() => save.totalChests },
  { id:'coin-collector', icon:'🪙', title:'Coin Collector', desc:'Earn 100 coins.', target:100, value:() => save.totalCoins },
  { id:'perfect-run', icon:'💎', title:'Perfect Run', desc:'Earn three stars on any level.', target:1, value:() => Object.values(save.completedLevels).some(level => level.stars >= 3) ? 1 : 0 },
  { id:'thread-legend', icon:'👑', title:'Thread Legend', desc:'Complete the Final Kingdom Castle.', target:1, value:() => save.completedLevels[50] ? 1 : 0 },
  { id:'duo-debut', icon:'🤝', title:'Better Together', desc:'Complete 5 levels online with a partner.', target:5, value:() => save.coopLevels || 0 },
  { id:'lifeline', icon:'💚', title:'Lifeline', desc:'Revive your partner 3 times.', target:3, value:() => save.coopRevives || 0 },
  { id:'guardian-duo', icon:'🐉', title:'Guardian Duo', desc:'Defeat 5 world guardians in co-op.', target:5, value:() => save.coopGuardians || 0 },
  { id:'trailblazer-25', icon:'🧗', title:'Trailblazer', desc:'Complete 25 different adventure levels.', target:25, value:() => Object.keys(save.completedLevels).length },
  { id:'golden-thread', icon:'🧵', title:'Golden Thread', desc:'Complete all 50 levels and unite every world.', target:50, value:() => Object.keys(save.completedLevels).length >= 50 ? 50 : 0 },
  { id:'star-champion', icon:'🌟', title:'Star Champion', desc:'Earn 30 stars across your adventures.', target:30, value:() => save.totalStars || 0 },
  { id:'master-treasure', icon:'💰', title:'Master Treasure Hunter', desc:'Open 25 treasure chests.', target:25, value:() => save.totalChests || 0 }
];

function renderAchievements() {
  const grid = $('achievement-grid');
  if (!grid) return;
  const unlocked = ACHIEVEMENTS.filter(a => a.value() >= a.target).length;
  $('achievement-count').textContent = unlocked;
  $('achievement-total').textContent = ACHIEVEMENTS.length;
  grid.innerHTML = ACHIEVEMENTS.map(a => {
    const value = Math.min(a.target, a.value());
    const done = value >= a.target;
    const pct = Math.round((value / a.target) * 100);
    return '<article class="achievement-card ' + (done ? 'unlocked' : 'locked') + '">' +
      '<div class="achievement-icon">' + a.icon + '</div>' +
      '<div class="achievement-copy"><div class="achievement-title">' + a.title + ' <span>' + (done ? 'UNLOCKED' : 'LOCKED') + '</span></div>' +
      '<p>' + a.desc + '</p><div class="achievement-track"><i style="width:' + pct + '%"></i></div>' +
      '<small>' + value + ' / ' + a.target + '</small></div></article>';
  }).join('');
}
// ---------- SETTINGS UI ----------
function openSettings(from) {
  returnScreenFromSettings = from;
  syncSettingsUI();
  showScreen('settings');
}

function syncSettingsUI() {
  $('set-mute').textContent = save.settings.muted ? 'On' : 'Off';
  $('set-master').value = save.settings.masterVolume;
  $('set-music').value = save.settings.musicVolume;
  $('set-sfx').value = save.settings.sfxVolume;
  renderKeybindUI();
  $('set-shake').textContent = save.settings.cameraShake ? 'On' : 'Off';
  $('set-touch').textContent = save.settings.showControlsOnDesktop ? 'Always On' : 'Auto';
  $('set-reduced-motion').textContent = save.settings.reduceMenuMotion ? 'On' : 'Off';
  $('set-reduced-motion').setAttribute('aria-pressed', String(!!save.settings.reduceMenuMotion));
  $('set-larger-text').textContent = save.settings.largerText ? 'On' : 'Off';
  $('set-larger-text').setAttribute('aria-pressed', String(!!save.settings.largerText));
  $('set-high-contrast').textContent = save.settings.highContrast ? 'On' : 'Off';
  $('set-high-contrast').setAttribute('aria-pressed', String(!!save.settings.highContrast));
  document.querySelectorAll('[data-quality]').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.quality === save.settings.graphicsQuality);
  });
}

function applyTouchControlPref() {
  $('touch-controls').classList.toggle('auto-hide', !save.settings.showControlsOnDesktop);
}

function applyAccessibilityPrefs() {
  document.body.classList.toggle('reduce-menu-motion', !!save.settings.reduceMenuMotion);
  document.body.classList.toggle('larger-accessibility-text', !!save.settings.largerText);
  document.body.classList.toggle('high-contrast-accessibility', !!save.settings.highContrast);
}

// ---------- WIRE ALL BUTTONS ----------
document.querySelectorAll('[data-close]').forEach(btn => {
  btn.onclick = () => {
    audio.playClick();
    showScreen(btn.dataset.close);
  };
});

$('btn-play').onclick = () => startGame(save.lastPlayedLevel || 1, false);
$('btn-open-mp').onclick = () => {
  audio.playClick();
  mp.connect();
  $('mp-name').value = save.playerName || '';
  syncCharCards();
  showScreen('mp');
};
$('btn-open-chars').onclick = openCharScreen;
$('btn-open-store').onclick = openStore;
const btnOpenLevels = $('btn-open-levels');
if (btnOpenLevels) btnOpenLevels.onclick = openLevelSelect;
$('btn-open-tutorial').onclick = () => {
  audio.playClick();
  returnScreenFromSettings = 'home';
  showScreen('tutorial');
};
$('btn-pause-tutorial').onclick = () => {
  audio.playClick();
  returnScreenFromSettings = 'pause';
  showScreen('tutorial');
};
$('btn-close-tutorial').onclick = () => {
  audio.playClick();
  showScreen(returnScreenFromSettings === 'pause' && engine.mode === 'paused' ? 'pause' : 'home');
};

$('btn-open-achievements').onclick = () => {
  audio.playClick();
  renderAchievements();
  showScreen('achievements');
};
async function loadCoopLeaderboard() {
  const list = $('coop-leaderboard-list');
  list.innerHTML = '<p class="small-muted">Loading duo scores…</p>';
  try {
    const response = await fetch('/api/coop-leaderboard');
    if (!response.ok) throw new Error('Unavailable');
    const entries = (await response.json()).entries || [];
    list.innerHTML = entries.length ? entries.map((team, i) => '<div class="achievement-card"><strong>#' + (i + 1) + ' ' + String(team.name || 'Adventure Duo').replace(/[<>&"']/g, '') + '</strong><p class="small-muted">' + team.levels + ' levels • ' + team.guardians + ' guardians • ' + team.revives + ' rescues</p></div>').join('') : '<p class="small-muted">No duo scores yet. Complete an online level together!</p>';
  } catch (_) { list.innerHTML = '<p class="small-muted">Could not load scores. Try again when the server is online.</p>'; }
}
$('btn-open-leaderboard').onclick = () => { audio.playClick(); showScreen('leaderboard'); loadCoopLeaderboard(); };
$('btn-refresh-leaderboard').onclick = loadCoopLeaderboard;

$('btn-open-credits').onclick = () => { audio.playClick(); showScreen('credits'); };
$('btn-open-settings').onclick = () => { audio.playClick(); openSettings('home'); };

const toggleMute = () => {
  audio.unlock();
  save.settings.muted = !save.settings.muted;
  persistSave(save);
  audio.applySettings(save.settings);
  refreshHomeStats();
  syncSettingsUI();
};
$('btn-quick-mute').onclick = toggleMute;
$('btn-hud-mute').onclick = toggleMute;

const cameraModeNames = { side: 'SIDE', behind: 'BEHIND', front: 'FRONT', cinematic: 'CINEMA' };
function syncCameraMode() {
  const mode = engine.cameraMode || 'side';
  $('camera-mode-label').textContent = cameraModeNames[mode] || 'SIDE';
  $('btn-camera-mode').title = 'Camera view: ' + (cameraModeNames[mode] || 'SIDE') + ' (press C to change)';
}
function cycleCameraMode() {
  const mode = engine.cycleCameraMode();
  syncCameraMode();
  showToast('Camera: ' + (cameraModeNames[mode] || 'SIDE'), 1500);
}
$('btn-camera-mode').onclick = cycleCameraMode;
// Camera key is handled by the configurable keyboard controls below.

// Character Selection — all six intended heroes share one safe selection path.
function chooseCharacter(name) {
  if (!["Naman","Shizuka","Punith","Gnan","Reyanshi","Thanshi"].includes(name)) return;
  audio.playClick();
  save.selectedCharacter = name;
  persistSave(save);
  syncCharCards();
  renderOutfits();
  charPreview?.show(name, save.selectedOutfit[name] || 'classic');
}
document.querySelectorAll('#screen-chars [data-character]').forEach(card => {
  card.addEventListener('click', () => chooseCharacter(card.dataset.character));
});
document.querySelectorAll('[data-mp-character]').forEach(btn => btn.addEventListener('click', () => {
  chooseCharacter(btn.dataset.mpCharacter);
}));
$('btn-rot-left').onclick = () => charPreview?.rotateBy(-0.55);
$('btn-rot-right').onclick = () => charPreview?.rotateBy(0.55);
$('btn-confirm-char').onclick = () => {
  audio.playClick();
  showToast(`Playing as ${save.selectedCharacter}!`);
  showScreen('home');
};

// Multiplayer character buttons are handled by the shared seven-hero selection path above.
$('btn-create-room').onclick = () => {
  audio.unlock();
  audio.playClick();
  save.playerName = $('mp-name').value.trim() || save.selectedCharacter;
  persistSave(save);
  mp.createRoom({
    name: save.playerName,
    character: save.selectedCharacter,
    outfit: save.selectedOutfit[save.selectedCharacter] || 'classic',
    levelId: currentLevelId
  });
};
$('btn-join-room').onclick = () => {
  audio.unlock();
  audio.playClick();
  save.playerName = $('mp-name').value.trim() || save.selectedCharacter;
  persistSave(save);
  mp.joinRoom({
    room: $('mp-join-code').value.trim().toUpperCase(),
    name: save.playerName,
    character: save.selectedCharacter,
    outfit: save.selectedOutfit[save.selectedCharacter] || 'classic'
  });
};
$('btn-copy-code').onclick = () => {
  const code = $('mp-room-code').textContent;
  navigator.clipboard?.writeText(code).then(
    () => showToast(`Copied code ${code}!`),
    () => showToast(`Room code: ${code}`)
  );
};
$('btn-start-coop').onclick = () => {
  audio.playClick();
  const lvl = Math.min(50, save.unlockedLevel, currentLevelId || 1);
  mp.sendStartLevel(lvl);
  startGame(lvl, true);
};
$('btn-leave-room').onclick = () => {
  audio.playClick();
  mp.leaveRoom();
  $('mp-room-display').style.display = 'none';
  $('mp-lobby-players').style.display = 'none';
  showToast('Left the room.');
};

// Settings controls
$('btn-close-settings').onclick = () => {
  audio.playClick();
  if (returnScreenFromSettings === 'pause') {
    showScreen('pause');
  } else {
    showScreen('home');
  }
};
$('set-mute').onclick = toggleMute;
$('set-master').oninput = e => {
  save.settings.masterVolume = Number(e.target.value);
  persistSave(save);
  audio.applySettings(save.settings);
};
$('set-music').oninput = e => {
  save.settings.musicVolume = Number(e.target.value);
  persistSave(save);
  audio.applySettings(save.settings);
};
$('set-sfx').oninput = e => {
  save.settings.sfxVolume = Number(e.target.value);
  persistSave(save);
  audio.applySettings(save.settings);
};
document.querySelectorAll('[data-quality]').forEach(btn => {
  btn.onclick = () => {
    audio.playClick();
    save.settings.graphicsQuality = btn.dataset.quality;
    persistSave(save);
    engine.applyQuality(save.settings.graphicsQuality);
    syncSettingsUI();
  };
});
$('set-shake').onclick = () => {
  audio.playClick();
  save.settings.cameraShake = !save.settings.cameraShake;
  persistSave(save);
  engine.setCameraShake(save.settings.cameraShake);
  syncSettingsUI();
};
$('set-touch').onclick = () => {
  audio.playClick();
  save.settings.showControlsOnDesktop = !save.settings.showControlsOnDesktop;
  persistSave(save);
  applyTouchControlPref();
  syncSettingsUI();
};
$('set-reduced-motion').onclick = () => {
  audio.playClick();
  save.settings.reduceMenuMotion = !save.settings.reduceMenuMotion;
  persistSave(save);
  applyAccessibilityPrefs();
  syncSettingsUI();
};
$('set-larger-text').onclick = () => {
  audio.playClick();
  save.settings.largerText = !save.settings.largerText;
  persistSave(save);
  applyAccessibilityPrefs();
  syncSettingsUI();
};
$('set-high-contrast').onclick = () => {
  audio.playClick();
  save.settings.highContrast = !save.settings.highContrast;
  persistSave(save);
  applyAccessibilityPrefs();
  syncSettingsUI();
};

// Keyboard remapping uses physical key codes so it works consistently across layouts.
function keyCodeLabel(code) {
  if (code === 'Space') return 'Space';
  if (code === 'ShiftLeft') return 'Left Shift';
  if (code === 'ShiftRight') return 'Right Shift';
  if (code.startsWith('Arrow')) return code.replace('Arrow', 'Arrow ');
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}
function renderKeybindUI() {
  document.querySelectorAll('[data-keybind]').forEach(btn => {
    const action = btn.dataset.keybind;
    const code = save.settings.keyboardControls[action] || DEFAULT_KEYBINDS[action];
    btn.textContent = listeningForKey === action ? 'Press a key…' : keyCodeLabel(code);
    btn.classList.toggle('selected', listeningForKey === action);
    btn.setAttribute('aria-label', KEYBIND_LABELS[action] + ': ' + btn.textContent);
  });
}
document.querySelectorAll('[data-keybind]').forEach(btn => {
  btn.addEventListener('click', () => {
    listeningForKey = btn.dataset.keybind;
    showToast('Press the new key for ' + KEYBIND_LABELS[listeningForKey] + '. Esc cancels.', 3500);
    renderKeybindUI();
  });
});
$('btn-reset-keybinds').onclick = () => {
  listeningForKey = null;
  save.settings.keyboardControls = { ...DEFAULT_KEYBINDS };
  persistSave(save);
  renderKeybindUI();
  showToast('Keyboard controls restored to defaults.');
};

// Pause / Victory / Game Over / Ending buttons
const pauseGame = () => {
  if (engine.mode === 'playing') {
    engine.pause();
    showScreen('pause');
  } else if (engine.mode === 'paused') {
    engine.resume();
    showScreen('playing');
  }
};
$('btn-hud-pause').onclick = pauseGame;
$('btn-coop-revive').onclick = () => {
  audio.playClick();
  if (engine.requestRevive()) showToast('💚 Stay close — helping your partner…', 3200);
};
$('btn-coop-help').onclick = () => {
  audio.playClick();
  engine.helpRequested = !engine.helpRequested;
  engine.requestHelp(engine.helpRequested);
  showToast(engine.helpRequested ? '🆘 Help request sent to your partner.' : 'Help request cancelled.', 2200);
  syncCoopAssistUI();
};
$('btn-emote-wave').onclick = () => { audio.playClick(); engine.performEmote('wave'); showToast('👋 Hello, partner!', 1400); };
$('btn-emote-heart').onclick = () => { audio.playClick(); engine.performEmote('heart'); showToast('💗 Sending love!', 1400); };
$('btn-emote-cheer').onclick = () => { audio.playClick(); engine.performEmote('cheer'); showToast('🎉 Let’s go, team!', 1400); };
$('btn-resume').onclick = () => { audio.playClick(); engine.resume(); showScreen('playing'); };
$('btn-restart').onclick = () => { audio.playClick(); startGame(currentLevelId, mp.isInRoom()); };
$('btn-pause-settings').onclick = () => { audio.playClick(); openSettings('pause'); };
$('btn-pause-home').onclick = returnHome;

$('btn-next-level').onclick = () => {
  audio.playClick();
  const next = Math.min(50, currentLevelId + 1);
  if (mp.isInRoom()) mp.sendStartLevel(next);
  startGame(next, mp.isInRoom());
};
$('btn-vic-replay').onclick = () => { audio.playClick(); startGame(currentLevelId, mp.isInRoom()); };
$('btn-vic-home').onclick = returnHome;

$('btn-checkpoint').onclick = () => {
  audio.playClick();
  engine.respawnAtCheckpoint();
  showScreen('playing');
};
$('btn-retry').onclick = () => { audio.playClick(); startGame(currentLevelId, mp.isInRoom()); };
$('btn-go-home').onclick = returnHome;

$('btn-end-home').onclick = returnHome;
$('btn-end-levels').onclick = openLevelSelect;

// ---------- KEYBOARD & MOBILE TOUCH CONTROLS ----------
const KEY_ACTIONS = ['left', 'right', 'up', 'run', 'jump', 'interact'];
function keyMatchesAction(code, action) {
  if (code === save.settings.keyboardControls[action]) return true;
  // Keep familiar arrow-key movement as an always-available alternative.
  return (action === 'left' && code === 'ArrowLeft') ||
    (action === 'right' && code === 'ArrowRight') ||
    (action === 'up' && code === 'ArrowUp');
}
window.addEventListener('keydown', e => {
  if (listeningForKey) {
    if (e.code === 'Escape') {
      listeningForKey = null;
      renderKeybindUI();
      showToast('Key change cancelled.');
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (!e.code || e.code === 'Tab') return;
    if (e.code === 'Enter') {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const action = listeningForKey;
    const arrowAlias = ['ArrowLeft', 'ArrowRight', 'ArrowUp'].includes(e.code);
    const conflict = arrowAlias
      ? ['ArrowLeft', 'ArrowRight', 'ArrowUp'].map(code => [code, 'built-in arrow movement']).find(([code]) => code === e.code)
      : Object.entries(save.settings.keyboardControls).find(([name, code]) => name !== action && code === e.code);
    if (conflict) {
      showToast(arrowAlias ? 'Arrow keys are reserved for movement. Choose another key.' : 'That key is already assigned to ' + KEYBIND_LABELS[conflict[0]] + '. Choose another key.');
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    save.settings.keyboardControls[action] = e.code;
    listeningForKey = null;
    persistSave(save);
    renderKeybindUI();
    showToast(KEYBIND_LABELS[action] + ' set to ' + keyCodeLabel(e.code) + '.');
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  if (e.code === 'Escape') {
    if (engine.mode === 'playing' || engine.mode === 'paused') {
      e.preventDefault();
      pauseGame();
    }
    return;
  }
  if (engine.mode !== 'playing') return;
  for (const action of KEY_ACTIONS) {
    if (keyMatchesAction(e.code, action)) {
      if (action === 'jump') e.preventDefault();
      engine.setInput(action, true);
    }
  }
  if (e.code === save.settings.keyboardControls.camera && !e.repeat) {
    e.preventDefault();
    cycleCameraMode();
  }
});
window.addEventListener('keyup', e => {
  for (const action of KEY_ACTIONS) {
    if (keyMatchesAction(e.code, action)) engine.setInput(action, false);
  }
});

window.addEventListener('blur', () => {
  engine.clearInputs();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (engine.mode === 'playing') {
      pauseGame();
      showToast('Adventure paused while this tab was hidden.', 3200);
    }
    engine.suspendRendering();
  } else {
    // Rebuild the drawing size and restart the frame clock without a huge
    // catch-up delta. Gameplay stays paused until the player taps Resume.
    engine.resumeRendering();
    engine.clearInputs();
  }
});

function bindTouchHold(id, inputKey) {
  const btn = $(id);
  const start = e => {
    e.preventDefault();
    audio.unlock();
    try { btn.setPointerCapture(e.pointerId); } catch {}
    engine.setInput(inputKey, true);
  };
  const stop = () => engine.setInput(inputKey, false);
  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointercancel', stop);
  btn.addEventListener('lostpointercapture', stop);
}

bindTouchHold('touch-left', 'left');
bindTouchHold('touch-right', 'right');
bindTouchHold('touch-run', 'run');

$('touch-jump').addEventListener('pointerdown', e => {
  e.preventDefault();
  audio.unlock();
  engine.setInput('jump', true);
});
$('touch-interact').addEventListener('pointerdown', e => {
  e.preventDefault();
  audio.unlock();
  engine.setInput('interact', true);
});

// Unlock audio cleanly on first gesture
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });

// Initial HUD sync
refreshHomeStats();
applyTouchControlPref();
applyAccessibilityPrefs();
