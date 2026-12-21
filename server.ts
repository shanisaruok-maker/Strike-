import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  RoomManager,
  sanitizeAvatarColor,
  sanitizeUsername,
  verifyMatchReceipt,
} from './server/roomManager.ts';
import type {
  BotDifficulty,
  FriendInvite,
  MatchReceipt,
  MultiplayerMode,
  OnlinePlayerInfo,
  PlayerIdentity,
  RoomVisibility,
  TeamId,
} from './shared/multiplayerTypes.ts';
import { getDateKey, getWeekKey } from './shared/multiplayerTypes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Admin purely for IAM-free ID token verification (verifyIdToken).
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: true,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingInterval: 10000,
  pingTimeout: 10000,
});

const roomManager = new RoomManager();

interface ConnectedSession {
  socketId: string;
  identity: PlayerIdentity;
  connectedAt: number;
}

const activeSessionsByUid = new Map<string, ConnectedSession>();
const socketToUid = new Map<string, string>();

function buildOnlineList(): OnlinePlayerInfo[] {
  const list: OnlinePlayerInfo[] = [];
  for (const session of activeSessionsByUid.values()) {
    const room = roomManager.getRoomForPlayer(session.identity.uid);
    const status: OnlinePlayerInfo['status'] = !room
      ? 'online'
      : room.status === 'playing' || room.status === 'countdown'
      ? 'in_match'
      : 'in_lobby';
    list.push({
      uid: session.identity.uid,
      username: session.identity.username,
      avatarColor: session.identity.avatarColor,
      avatarTag: session.identity.avatarTag,
      isGuest: session.identity.isGuest,
      status,
      roomCode: room && room.visibility === 'public' ? room.code : null,
    });
  }
  return list;
}

function broadcastPresence(): void {
  io.emit('presence:update', {
    onlineCount: activeSessionsByUid.size,
    players: buildOnlineList().slice(0, 60),
  });
  io.emit('room:browser', roomManager.getPublicRoomSummaries());
}

function emitRoomState(roomCode: string): void {
  const room = roomManager.rooms.get(roomCode);
  if (!room) return;
  io.to(`room:${roomCode}`).emit('room:state', roomManager.serializeRoom(room));
}

// REST API Routes
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    onlineCount: activeSessionsByUid.size,
    activeRooms: roomManager.rooms.size,
  });
});

app.get('/api/rooms', (_req, res) => {
  res.json({ rooms: roomManager.getPublicRoomSummaries() });
});

app.get('/api/online-players', (_req, res) => {
  res.json({
    onlineCount: activeSessionsByUid.size,
    players: buildOnlineList(),
  });
});

app.get('/api/leaderboard', (req, res) => {
  const scope = String(req.query.scope || 'global');
  const mode = String(req.query.mode || 'all');
  const now = new Date();
  const todayKey = getDateKey(now);
  const weekKey = getWeekKey(now);

  let rows = [...roomManager.matchHistory];
  if (mode !== 'all') {
    rows = rows.filter((r) => r.mode === mode);
  }
  if (scope === 'daily') {
    rows = rows.filter((r) => r.dateKey === todayKey);
  } else if (scope === 'weekly') {
    rows = rows.filter((r) => r.weekKey === weekKey);
  }
  rows.sort((a, b) => b.score - a.score);
  res.json({ rows: rows.slice(0, 50) });
});

app.post('/api/matches/verify', (req, res) => {
  const receipt = req.body?.receipt as MatchReceipt | undefined;
  if (!receipt) {
    res.status(400).json({ valid: false, error: 'Missing receipt.' });
    return;
  }
  res.json({ valid: verifyMatchReceipt(receipt) });
});

// Socket.IO auth middleware: verifies Firebase ID token when provided, or accepts clean Guest Pilot session
io.use(async (socket, next) => {
  const auth = socket.handshake.auth as {
    idToken?: string;
    guestId?: string;
    username?: string;
    avatarColor?: string;
  };

  try {
    if (auth?.idToken && typeof auth.idToken === 'string') {
      const decoded = await adminAuth.verifyIdToken(auth.idToken);
      const rawName = auth.username || decoded.name || decoded.email?.split('@')[0] || 'Pilot';
      const username = sanitizeUsername(rawName);
      const identity: PlayerIdentity = {
        uid: decoded.uid,
        username,
        avatarColor: sanitizeAvatarColor(auth.avatarColor),
        avatarTag: username.slice(0, 2).toUpperCase(),
        isGuest: false,
      };
      socket.data.identity = identity;
      next();
      return;
    }

    const rawGuest = typeof auth?.guestId === 'string' ? auth.guestId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 40) : '';
    const guestUid = rawGuest.length >= 4 ? rawGuest : `guest_${socket.id.slice(0, 10)}`;
    const username = sanitizeUsername(auth?.username || `Pilot-${guestUid.slice(-4).toUpperCase()}`);
    socket.data.identity = {
      uid: guestUid,
      username,
      avatarColor: sanitizeAvatarColor(auth?.avatarColor),
      avatarTag: username.slice(0, 2).toUpperCase(),
      isGuest: true,
    } satisfies PlayerIdentity;
    next();
  } catch (err) {
    console.error('Socket auth rejected:', err instanceof Error ? err.message : String(err));
    next(new Error('Authentication failed.'));
  }
});

io.on('connection', (socket) => {
  const identity = socket.data.identity as PlayerIdentity;

  // Duplicate session prevention: disconnect stale socket for the same UID
  const previous = activeSessionsByUid.get(identity.uid);
  if (previous && previous.socketId !== socket.id) {
    const oldSocket = io.sockets.sockets.get(previous.socketId);
    if (oldSocket) {
      oldSocket.emit('session:replaced', { message: 'Signed in from another tab or device.' });
      oldSocket.disconnect(true);
    }
  }

  activeSessionsByUid.set(identity.uid, {
    socketId: socket.id,
    identity,
    connectedAt: Date.now(),
  });
  socketToUid.set(socket.id, identity.uid);

  // Cancel pending disconnect removal timer if user reconnected in time
  const existingRoom = roomManager.getRoomForPlayer(identity.uid);
  if (existingRoom) {
    const timer = existingRoom.disconnectTimers.get(identity.uid);
    if (timer) {
      clearTimeout(timer);
      existingRoom.disconnectTimers.delete(identity.uid);
    }
    const p = existingRoom.players.get(identity.uid);
    if (p) {
      p.connected = true;
      p.leftMatch = false;
      p.username = identity.username;
      p.avatarColor = identity.avatarColor;
    }
    socket.join(`room:${existingRoom.code}`);
    socket.emit('room:state', roomManager.serializeRoom(existingRoom));
  }

  socket.emit('session:ready', {
    identity,
    onlineCount: activeSessionsByUid.size,
  });
  broadcastPresence();

  socket.on('profile:update', (payload: { username?: string; avatarColor?: string }) => {
    const name = sanitizeUsername(payload?.username || identity.username);
    const color = sanitizeAvatarColor(payload?.avatarColor || identity.avatarColor);
    identity.username = name;
    identity.avatarColor = color;
    identity.avatarTag = name.slice(0, 2).toUpperCase();
    const room = roomManager.getRoomForPlayer(identity.uid);
    if (room) {
      const p = room.players.get(identity.uid);
      if (p) {
        p.username = name;
        p.avatarColor = color;
        p.avatarTag = identity.avatarTag;
        emitRoomState(room.code);
      }
    }
    broadcastPresence();
  });

  socket.on('ping:check', (sentAt: number, ack?: (serverTime: number) => void) => {
    if (typeof ack === 'function') ack(Date.now());
    const rtt = typeof sentAt === 'number' ? Math.max(1, Math.min(999, Date.now() - sentAt)) : 0;
    const room = roomManager.getRoomForPlayer(identity.uid);
    if (room && rtt > 0) {
      const p = room.players.get(identity.uid);
      if (p) p.latencyMs = rtt;
    }
  });

  socket.on(
    'room:create',
    (
      payload: {
        name?: string;
        mode: MultiplayerMode;
        visibility?: RoomVisibility;
        password?: string;
        botDifficulty?: BotDifficulty;
      },
      ack?: (res: { ok: boolean; room?: unknown; error?: string }) => void
    ) => {
      const allowedModes: MultiplayerMode[] = ['duel_1v1', 'team_2v2', 'ffa_4', 'practice_ai'];
      const mode: MultiplayerMode = allowedModes.includes(payload?.mode) ? payload.mode : 'duel_1v1';
      const prevCode = roomManager.getRoomForPlayer(identity.uid)?.code ?? null;
      if (prevCode) {
        socket.leave(`room:${prevCode}`);
      }
      const room = roomManager.createRoom(identity, {
        name: payload?.name,
        mode,
        visibility: payload?.visibility,
        password: payload?.password,
        botDifficulty: payload?.botDifficulty,
      });
      if (prevCode && prevCode !== room.code) {
        emitRoomState(prevCode);
      }
      socket.join(`room:${room.code}`);
      const snap = roomManager.serializeRoom(room);
      socket.emit('room:state', snap);
      broadcastPresence();
      if (typeof ack === 'function') ack({ ok: true, room: snap });
    }
  );

  socket.on(
    'room:join',
    (
      payload: { code: string; password?: string },
      ack?: (res: { ok: boolean; room?: unknown; error?: string }) => void
    ) => {
      if (!payload?.code || typeof payload.code !== 'string') {
        if (typeof ack === 'function') ack({ ok: false, error: 'Room code is required.' });
        return;
      }
      const prevRoom = roomManager.getRoomForPlayer(identity.uid);
      const res = roomManager.joinRoom(identity, payload.code, payload.password);
      if (!res.ok) {
        if (typeof ack === 'function') ack({ ok: false, error: res.error });
        return;
      }
      if (prevRoom && prevRoom.code !== res.room.code) {
        socket.leave(`room:${prevRoom.code}`);
        emitRoomState(prevRoom.code);
      }
      socket.join(`room:${res.room.code}`);
      const snap = roomManager.serializeRoom(res.room);
      emitRoomState(res.room.code);
      broadcastPresence();
      if (typeof ack === 'function') ack({ ok: true, room: snap });
    }
  );

  socket.on('room:leave', () => {
    const prev = roomManager.getRoomForPlayer(identity.uid);
    if (!prev) return;
    const wasPlaying = prev.status === 'playing';
    socket.leave(`room:${prev.code}`);
    const updated = roomManager.leaveRoom(identity.uid);
    if (updated) {
      if (wasPlaying && updated.status === 'finished' && updated.lastReceipt) {
        io.to(`room:${updated.code}`).emit('match:ended', updated.lastReceipt);
      }
      emitRoomState(updated.code);
    }
    socket.emit('room:left');
    broadcastPresence();
  });

  socket.on('room:ready', (ready: boolean) => {
    const room = roomManager.setPlayerReady(identity.uid, Boolean(ready));
    if (room) emitRoomState(room.code);
  });

  socket.on('room:team', (team: TeamId) => {
    const room = roomManager.setPlayerTeam(identity.uid, team);
    if (room) emitRoomState(room.code);
  });

  socket.on('room:kick', (targetUid: string) => {
    const room = roomManager.kickPlayer(identity.uid, String(targetUid || ''));
    if (!room) return;
    const targetSession = activeSessionsByUid.get(String(targetUid || ''));
    if (targetSession) {
      const targetSocket = io.sockets.sockets.get(targetSession.socketId);
      if (targetSocket) {
        targetSocket.leave(`room:${room.code}`);
        targetSocket.emit('room:kicked', { message: 'Removed by room host.' });
      }
    }
    emitRoomState(room.code);
    broadcastPresence();
  });

  socket.on(
    'room:start',
    (ack?: (res: { ok: boolean; error?: string }) => void) => {
      const room = roomManager.getRoomForPlayer(identity.uid);
      if (!room) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Not in a room.' });
        return;
      }
      if (room.hostUid !== identity.uid) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Only the host can start the match.' });
        return;
      }
      const check = roomManager.canStartMatch(room);
      if (!check.ok) {
        if (typeof ack === 'function') ack({ ok: false, error: check.reason });
        return;
      }
      roomManager.startCountdown(room);
      emitRoomState(room.code);
      broadcastPresence();
      if (typeof ack === 'function') ack({ ok: true });
    }
  );

  socket.on('room:return_lobby', () => {
    const room = roomManager.getRoomForPlayer(identity.uid);
    if (!room || room.status !== 'finished') return;
    if (room.hostUid !== identity.uid) return;
    roomManager.returnToLobby(room);
    emitRoomState(room.code);
    broadcastPresence();
  });

  socket.on(
    'room:invite',
    (payload: { targetUid: string; roomCode: string }, ack?: (res: { ok: boolean; error?: string }) => void) => {
      const targetUid = String(payload?.targetUid || '');
      const targetSession = activeSessionsByUid.get(targetUid);
      const senderRoom = roomManager.getRoomForPlayer(identity.uid);
      const requestedCode = String(payload?.roomCode || '').toUpperCase();
      if (!senderRoom || senderRoom.code !== requestedCode) {
        if (typeof ack === 'function') ack({ ok: false, error: 'You must be inside the room to invite players.' });
        return;
      }
      if (senderRoom.mode === 'practice_ai') {
        if (typeof ack === 'function') ack({ ok: false, error: 'Cannot invite players to a Practice AI room.' });
        return;
      }
      if (!targetSession) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Player is currently offline.' });
        return;
      }
      const invite: FriendInvite = {
        inviteId: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        fromUid: identity.uid,
        fromName: identity.username,
        fromColor: identity.avatarColor,
        roomCode: senderRoom.code,
        roomName: senderRoom.name,
        mode: senderRoom.mode,
        hasPassword: Boolean(senderRoom.passwordHash),
        sentAt: Date.now(),
      };
      io.to(targetSession.socketId).emit('room:invite_received', invite);
      if (typeof ack === 'function') ack({ ok: true });
    }
  );

  socket.on('matchmaking:join', (mode: 'duel_1v1' | 'team_2v2' | 'ffa_4') => {
    const valid: Array<'duel_1v1' | 'team_2v2' | 'ffa_4'> = ['duel_1v1', 'team_2v2', 'ffa_4'];
    const selected = valid.includes(mode) ? mode : 'duel_1v1';
    const queue = roomManager.matchmakingQueues.get(selected) || [];
    const prevRoomsByUid = new Map<string, string>();
    for (const qPlayer of queue) {
      const r = roomManager.getRoomForPlayer(qPlayer.uid);
      if (r) prevRoomsByUid.set(qPlayer.uid, r.code);
    }
    const myPrevRoom = roomManager.getRoomForPlayer(identity.uid);
    if (myPrevRoom) prevRoomsByUid.set(identity.uid, myPrevRoom.code);

    const matchedRoom = roomManager.enqueueMatchmaking(identity, selected);
    if (matchedRoom) {
      const affectedOldCodes = new Set<string>();
      for (const p of matchedRoom.players.values()) {
        const oldCode = prevRoomsByUid.get(p.uid);
        const sess = activeSessionsByUid.get(p.uid);
        const sock = sess ? io.sockets.sockets.get(sess.socketId) : undefined;
        if (oldCode && oldCode !== matchedRoom.code) {
          sock?.leave(`room:${oldCode}`);
          affectedOldCodes.add(oldCode);
        }
        sock?.join(`room:${matchedRoom.code}`);
      }
      for (const oldCode of affectedOldCodes) {
        emitRoomState(oldCode);
      }
      emitRoomState(matchedRoom.code);
      broadcastPresence();
    } else {
      socket.emit('matchmaking:searching', {
        mode: selected,
        queueSize: roomManager.matchmakingQueues.get(selected)?.length || 1,
      });
    }
  });

  socket.on('matchmaking:cancel', () => {
    roomManager.cancelMatchmaking(identity.uid);
    socket.emit('matchmaking:cancelled');
  });

  socket.on('match:word_complete', (payload: { enemyId: number; word: string }) => {
    const enemyId = Number(payload?.enemyId);
    if (!Number.isFinite(enemyId) || enemyId <= 0) {
      socket.emit('match:rejected', { reason: 'Invalid target ID.' });
      return;
    }
    const res = roomManager.submitWordCompletion(
      identity.uid,
      enemyId,
      String(payload?.word || '')
    );
    if (res.ok) {
      emitRoomState(res.room.code);
    } else {
      socket.emit('match:rejected', { reason: res.reason });
    }
  });

  socket.on('match:keystroke_error', () => {
    const room = roomManager.recordKeystrokeError(identity.uid);
    if (room) emitRoomState(room.code);
  });

  socket.on('match:breach', (payload: { enemyId: number }) => {
    const enemyId = Number(payload?.enemyId);
    if (!Number.isFinite(enemyId) || enemyId <= 0) return;
    const room = roomManager.recordBreach(identity.uid, enemyId);
    if (room) {
      if (room.status === 'finished' && room.lastReceipt) {
        io.to(`room:${room.code}`).emit('match:ended', room.lastReceipt);
        broadcastPresence();
      }
      emitRoomState(room.code);
    }
  });

  socket.on('disconnect', () => {
    const currentUid = socketToUid.get(socket.id);
    socketToUid.delete(socket.id);
    if (!currentUid) return;

    // Only clean up if this socket is still the active session for the UID (ignore replaced stale sockets)
    const active = activeSessionsByUid.get(currentUid);
    if (active && active.socketId !== socket.id) return;

    activeSessionsByUid.delete(currentUid);
    roomManager.cancelMatchmaking(currentUid);

    const room = roomManager.getRoomForPlayer(currentUid);
    if (room) {
      const p = room.players.get(currentUid);
      if (p) {
        p.connected = false;
        emitRoomState(room.code);
        // 20-second grace window for temporary reconnection before marking player left
        const timer = setTimeout(() => {
          const prevRoom = roomManager.getRoomForPlayer(currentUid);
          const wasPlaying = prevRoom?.status === 'playing';
          const updated = roomManager.leaveRoom(currentUid);
          if (updated) {
            if (wasPlaying && updated.status === 'finished' && updated.lastReceipt) {
              io.to(`room:${updated.code}`).emit('match:ended', updated.lastReceipt);
            }
            emitRoomState(updated.code);
          }
          broadcastPresence();
        }, room.status === 'playing' ? 20000 : 8000);
        room.disconnectTimers.set(currentUid, timer as unknown as number);
      }
    }
    broadcastPresence();
  });
});

// Authoritative server simulation ticker (countdown transitions, match end clock, AI practice rival)
setInterval(() => {
  const now = Date.now();
  for (const room of roomManager.rooms.values()) {
    if (room.status === 'countdown' && room.countdownEndsAt && now >= room.countdownEndsAt) {
      roomManager.beginPlaying(room, now);
      emitRoomState(room.code);
    } else if (room.status === 'playing') {
      let dirty = false;
      if (roomManager.tickBotIfNeeded(room, now)) {
        dirty = true;
      }
      if (room.matchEndsAt && now >= room.matchEndsAt) {
        const receipt = roomManager.finalizeMatch(room, now);
        io.to(`room:${room.code}`).emit('match:ended', receipt);
        emitRoomState(room.code);
        broadcastPresence();
        continue;
      }
      if (dirty) {
        emitRoomState(room.code);
      }
    }
  }
}, 200);

// Mount Vite in development or static dist in production
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`TYPE STRIKE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
