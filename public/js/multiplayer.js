// Resilient Socket.IO real-time multiplayer client for Threads of Us

export class MultiplayerClient {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.socket = null;
    this.connected = false;
    this.roomCode = null;
    this.role = null;
    this.players = [];
    this.pingMs = null;
    this.lastMoveSent = 0;
    this.reconnectToken = this._loadToken();
    this.lastJoinInfo = null;
  }

  _loadToken() {
    try {
      let t = sessionStorage.getItem('tou_reconnect_token');
      if (!t) {
        t = 'tok_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
        sessionStorage.setItem('tou_reconnect_token', t);
      }
      return t;
    } catch {
      return 'tok_' + Math.random().toString(36).slice(2);
    }
  }

  connect() {
    if (this.socket) return;
    if (typeof window.io !== 'function') {
      this.cb.onStatus?.('Offline mode (multiplayer server unavailable).', false);
      return;
    }

    this.socket = window.io({
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000
    });

    this.socket.on('connect', () => {
      this.connected = true;
      this.cb.onStatus?.('Connected to Threads of Us server.', true);
      // Auto-rejoin previous room if mobile internet briefly dropped
      if (this.roomCode && this.lastJoinInfo) {
        this.socket.emit('rejoinRoom', {
          room: this.roomCode,
          token: this.reconnectToken,
          ...this.lastJoinInfo
        });
      }
      this._startPing();
    });

    this.socket.on('disconnect', reason => {
      this.connected = false;
      this.cb.onStatus?.('Disconnected (' + reason + '). Reconnecting...', false);
      this.cb.onDisconnect?.(reason);
    });

    this.socket.on('connect_error', () => {
      this.connected = false;
      this.cb.onStatus?.('Cannot reach multiplayer server. Retrying...', false);
    });

    this.socket.on('notice', msg => {
      this.cb.onNotice?.(msg);
    });

    this.socket.on('joined', data => {
      this.roomCode = data.room;
      this.role = data.role;
      this.players = data.players || [];
      this.cb.onJoined?.(data);
    });

    this.socket.on('state', data => {
      if (Array.isArray(data)) {
        this.players = data;
        this.cb.onPlayers?.(this.players);
      } else if (data && typeof data === 'object') {
        this.players = data.players || [];
        this.cb.onPlayers?.(this.players, data.worldState);
      }
    });

    this.socket.on('worldEvent', evt => {
      this.cb.onWorldEvent?.(evt);
    });

    this.socket.on('levelSync', data => {
      this.cb.onLevelSync?.(data);
    });

    this.socket.on('partnerLeft', data => {
      this.cb.onPartnerLeft?.(data);
    });

    this.socket.on('pongCheck', sentAt => {
      this.pingMs = Math.max(1, Date.now() - sentAt);
      this.cb.onPing?.(this.pingMs);
    });
  }

  _startPing() {
    clearInterval(this._pingTimer);
    this._pingTimer = setInterval(() => {
      if (this.socket && this.connected) {
        this.socket.emit('pingCheck', Date.now());
      }
    }, 3500);
  }

  createRoom({ name, character, outfit, levelId }) {
    if (!this.socket || !this.connected) {
      this.cb.onNotice?.('Waiting for server connection...');
      return;
    }
    this.lastJoinInfo = { name, character, outfit, levelId };
    this.socket.emit('createRoom', {
      name,
      character,
      outfit,
      levelId,
      token: this.reconnectToken
    });
  }

  joinRoom({ room, name, character, outfit }) {
    if (!this.socket || !this.connected) {
      this.cb.onNotice?.('Waiting for server connection...');
      return;
    }
    const clean = String(room || '').trim().toUpperCase();
    if (!clean) {
      this.cb.onNotice?.('Please enter a room code first.');
      return;
    }
    this.lastJoinInfo = { name, character, outfit };
    this.socket.emit('joinRoom', {
      room: clean,
      name,
      character,
      outfit,
      token: this.reconnectToken
    });
  }

  leaveRoom() {
    if (this.socket && this.roomCode) {
      this.socket.emit('leaveRoom');
    }
    this.roomCode = null;
    this.role = null;
    this.players = [];
    this.lastJoinInfo = null;
  }

  sendMove(payload) {
    if (!this.socket || !this.connected || !this.roomCode) return;
    const now = performance.now();
    if (now - this.lastMoveSent < 45 && !payload.force) return;
    this.lastMoveSent = now;
    this.socket.emit('move', payload);
  }

  sendWorldEvent(evt) {
    if (!this.socket || !this.connected || !this.roomCode) return;
    this.socket.emit('worldEvent', evt);
  }

  sendStartLevel(levelId) {
    if (!this.socket || !this.connected || !this.roomCode) return;
    this.socket.emit('startLevel', { levelId });
  }

  getMyId() {
    return this.socket?.id || null;
  }

  getPartner() {
    const myId = this.getMyId();
    return this.players.find(p => p.id !== myId) || null;
  }

  isInRoom() {
    return Boolean(this.roomCode);
  }
}
