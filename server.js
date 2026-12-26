const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingInterval: 10000,
  pingTimeout: 20000
});

// Serve static assets from public/
app.use(express.static(path.join(__dirname, 'public')));

// Health check endpoint for Render monitoring
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    rooms: rooms.size,
    uptime: Math.round(process.uptime())
  });
});

// In-memory rooms: Map<roomCode, { players: {}, worldState: {}, levelId: number }>
const rooms = new Map();
const coopLeaderboard = new Map();
function leaderboardRows() { return [...coopLeaderboard.values()].sort((a,b)=>b.levels-a.levels||b.guardians-a.guardians||b.revives-a.revives).slice(0,20); }
app.get('/api/coop-leaderboard', (_req,res) => res.json({ entries: leaderboardRows() }));
const ALLOWED_ACTIONS = new Set(['idle', 'walk', 'run', 'jump', 'fall', 'land', 'wave', 'interact', 'victory']);
const ALLOWED_OUTFITS = new Set(['classic', 'golden', 'emerald', 'crystal', 'royal']);

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function cleanName(val, fallback) {
  const s = String(val || '').replace(/[<>&"'`]/g, '').trim().slice(0, 18);
  return s || fallback;
}

function cleanCharacter(val) {
  return ['Naman','Shizuka','Punith','Gnan','Reyanshi','Thanshi'].includes(val) ? val : 'Naman';
}

function cleanOutfit(val) {
  return ALLOWED_OUTFITS.has(val) ? val : 'classic';
}

function clamp(n, min, max, fallback = 0) {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function getRoomPlayers(room) {
  return Object.values(room.players);
}

function joinSocketToRoom(socket, roomId, data = {}, isRejoin = false) {
  const room = rooms.get(roomId);
  if (!room) return;

  const existingCount = Object.keys(room.players).length;
  const role = existingCount === 0 ? 'p1' : 'p2';
  const character = cleanCharacter(data.character);
  const outfit = cleanOutfit(data.outfit);
  const name = cleanName(data.name, character);

  room.players[socket.id] = {
    id: socket.id,
    token: String(data.token || '').slice(0, 64),
    name,
    role,
    character,
    outfit,
    x: role === 'p1' ? -4.5 : -2.8,
    y: 0.6,
    vy: 0,
    facing: 1,
    action: 'idle'
  };

  socket.join(roomId);
  socket.data.room = roomId;

  socket.emit('joined', {
    room: roomId,
    role,
    levelId: room.levelId,
    rejoined: isRejoin,
    players: getRoomPlayers(room)
  });

  io.to(roomId).emit('state', getRoomPlayers(room));
}

function cancelReviveAttempt(room, roomId, reason = 'cancelled') {
  if (!room?.reviveAttempt) return;
  clearTimeout(room.reviveAttempt.timer);
  io.to(roomId).emit('worldEvent', { type: 'reviveCancelled', reason });
  room.reviveAttempt = null;
}

function leaveCurrentRoom(socket, notifyDisconnect = false) {
  const roomId = socket.data.room;
  if (!roomId || !rooms.has(roomId)) return;

  const room = rooms.get(roomId);
  const leavingPlayer = room.players[socket.id];
  if (room.reviveAttempt && (room.reviveAttempt.rescuerId === socket.id || room.reviveAttempt.targetId === socket.id)) {
    cancelReviveAttempt(room, roomId, 'disconnect');
  }
  delete room.players[socket.id];
  socket.leave(roomId);
  socket.data.room = null;

  if (notifyDisconnect && leavingPlayer) {
    io.to(roomId).emit('partnerLeft', { name: leavingPlayer.name });
  }
  io.to(roomId).emit('state', getRoomPlayers(room));

  if (Object.keys(room.players).length === 0) {
    rooms.delete(roomId);
  }
}

io.on('connection', socket => {
  socket.on('pingCheck', sentAt => {
    socket.emit('pongCheck', Number(sentAt) || Date.now());
  });

  socket.on('createRoom', data => {
    leaveCurrentRoom(socket, false);

    let id;
    do {
      id = makeRoomCode();
    } while (rooms.has(id));

    const levelId = Math.round(clamp(data?.levelId, 1, 50, 1));
    rooms.set(id, {
      players: {},
      levelId,
      reviveAttempt: null,
      worldEvents: [], teamStats: { levels: 0, guardians: 0, revives: 0, name: 'Adventure Duo' }, completedLevels: new Set()
    });

    joinSocketToRoom(socket, id, data || {});
  });

  socket.on('joinRoom', data => {
    const id = String(data?.room || '').trim().toUpperCase();
    if (!rooms.has(id)) {
      socket.emit('notice', 'Room not found. Check the 5-letter code.');
      return;
    }

    const room = rooms.get(id);
    if (Object.keys(room.players).length >= 2) {
      socket.emit('notice', 'This room already has two players.');
      return;
    }

    leaveCurrentRoom(socket, false);
    joinSocketToRoom(socket, id, data || {});
  });

  socket.on('rejoinRoom', data => {
    const id = String(data?.room || '').trim().toUpperCase();
    if (!id) return;
    if (!rooms.has(id)) {
      const levelId = Math.round(clamp(data?.levelId, 1, 50, 1));
      rooms.set(id, { players: {}, levelId, reviveAttempt: null, worldEvents: [], teamStats: { levels: 0, guardians: 0, revives: 0, name: 'Adventure Duo' }, completedLevels: new Set() });
    }
    const room = rooms.get(id);
    if (room.players[socket.id]) return;
    if (Object.keys(room.players).length >= 2) {
      socket.emit('notice', 'Room is full while reconnecting.');
      return;
    }
    joinSocketToRoom(socket, id, data || {}, true);
  });

  socket.on('leaveRoom', () => {
    leaveCurrentRoom(socket, true);
  });

  socket.on('startLevel', data => {
    const roomId = socket.data.room;
    if (!roomId || !rooms.has(roomId)) return;
    const room = rooms.get(roomId);
    const levelId = Math.round(clamp(data?.levelId, 1, 50, 1));
    room.levelId = levelId;
    room.worldEvents = [];
    // The player who pressed Start already loads the level locally. Notify only
    // their partner; echoing to the sender caused a second load and duplicate rigs.
    socket.to(roomId).emit('levelSync', { levelId });
  });

  socket.on('move', pos => {
    const roomId = socket.data.room;
    if (!roomId || !rooms.has(roomId) || !pos) return;

    const room = rooms.get(roomId);
    const player = room.players[socket.id];
    if (!player) return;

    // Generous 3D world bounds supporting all 50 long adventure levels
    player.x = clamp(pos.x, -30, 1200, player.x);
    player.y = clamp(pos.y, -20, 60, player.y);
    player.vy = clamp(pos.vy, -30, 30, 0);
    player.downed = Boolean(pos.downed);
    player.facing = pos.facing < 0 ? -1 : 1;

    if (ALLOWED_ACTIONS.has(pos.action)) {
      player.action = pos.action;
    }

    // Broadcast live room state smoothly to partner
    socket.to(roomId).emit('state', getRoomPlayers(room));
  });

  socket.on('worldEvent', evt => {
    const roomId = socket.data.room;
    if (!roomId || !rooms.has(roomId) || !evt || typeof evt !== 'object') return;
    const room = rooms.get(roomId);
    const allowedTypes = new Set(['collectCoin', 'collectStar', 'collectKey', 'openChest', 'switch', 'levelComplete', 'downed', 'downedExpired', 'help', 'reviveStart', 'reviveCancel', 'emote', 'teamPower', 'bossHit', 'zipline']);
    if (!allowedTypes.has(evt.type)) return;

    if (evt.type === 'downedExpired') {
      const player = room.players[socket.id];
      if (player) player.downed = false;
      if (room.reviveAttempt?.targetId === socket.id) cancelReviveAttempt(room, roomId, 'downed-time-expired');
      socket.to(roomId).emit('worldEvent', { type: 'downedExpired', from: socket.id });
      socket.to(roomId).emit('state', getRoomPlayers(room));
      return;
    }

    if (evt.type === 'help') {
      const player = room.players[socket.id];
      if (!player) return;
      player.helpRequested = Boolean(evt.active);
      socket.to(roomId).emit('worldEvent', { type: 'help', active: player.helpRequested, name: player.name, from: socket.id });
      return;
    }

    if (evt.type === 'reviveStart') {
      const rescuer = room.players[socket.id];
      const target = Object.values(room.players).find(player => player.id !== socket.id && player.downed);
      if (!rescuer || rescuer.downed || !target || room.reviveAttempt) return;
      if (Math.hypot(rescuer.x - target.x, rescuer.y - target.y) > 3.1) {
        socket.emit('notice', 'Move closer to your downed partner to revive them.');
        return;
      }
      const attempt = { rescuerId: socket.id, targetId: target.id, timer: null };
      room.reviveAttempt = attempt;
      io.to(roomId).emit('worldEvent', { type: 'reviveStarted', rescuerId: socket.id, targetId: target.id });
      attempt.timer = setTimeout(() => {
        const current = rooms.get(roomId);
        const active = current?.reviveAttempt;
        const helper = current?.players?.[socket.id];
        const downed = current?.players?.[target.id];
        if (!current || active !== attempt || !helper || helper.downed || !downed || !downed.downed ||
            Math.hypot(helper.x - downed.x, helper.y - downed.y) > 3.1) {
          if (current && active === attempt) cancelReviveAttempt(current, roomId, 'interrupted');
          return;
        }
        downed.downed = false;
        downed.helpRequested = false;
        current.reviveAttempt = null;
        current.teamStats.revives += 1;
        const row = coopLeaderboard.get(roomId);
        if (row) coopLeaderboard.set(roomId, { ...row, revives: current.teamStats.revives, updatedAt: Date.now() });
        io.to(roomId).emit('worldEvent', { type: 'revive', rescuerId: socket.id, targetId: target.id });
        io.to(roomId).emit('state', getRoomPlayers(current));
      }, 3000);
      return;
    }

    if (evt.type === 'reviveCancel') {
      if (room.reviveAttempt?.rescuerId === socket.id) cancelReviveAttempt(room, roomId, 'rescuer-cancelled');
      return;
    }

    if (evt.type === 'levelComplete') {
      const levelId = Math.round(clamp(evt.levelId, 1, 50, room.levelId));
      if (!room.completedLevels.has(levelId)) {
        room.completedLevels.add(levelId);
        room.teamStats.levels += 1;
        if (levelId % 10 === 0) room.teamStats.guardians += 1;
        const names = getRoomPlayers(room).map(p => p.name).filter(Boolean);
        room.teamStats.name = names.length ? names.join(' & ') : 'Adventure Duo';
        coopLeaderboard.set(roomId, { ...room.teamStats, room: roomId, updatedAt: Date.now() });
      }
    }
    const cleanEvt = {
      type: evt.type,
      id: typeof evt.id === 'string' ? evt.id.slice(0, 40) : undefined,
      active: Boolean(evt.active),
      emote: ['wave', 'heart', 'cheer'].includes(evt.emote) ? evt.emote : undefined,
      levelId: evt.levelId ? Math.round(clamp(evt.levelId, 1, 50, 1)) : undefined,
      from: socket.id
    };
    socket.to(roomId).emit('worldEvent', cleanEvt);
  });

  socket.on('disconnect', () => {
    leaveCurrentRoom(socket, true);
  });
});

// Fallback route serves public/index.html
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const port = process.env.PORT || 3000;
server.listen(port, '0.0.0.0', () => {
  console.log(`Threads of Us 3D server running on port ${port}`);
});
