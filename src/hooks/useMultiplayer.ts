import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { io, type Socket } from 'socket.io-client';
import type {
  BotDifficulty,
  FriendInvite,
  MatchReceipt,
  MultiplayerMode,
  OnlinePlayerInfo,
  PlayerIdentity,
  RoomSnapshot,
  RoomSummary,
  RoomVisibility,
  TeamId,
} from '../../shared/multiplayerTypes';
import { auth, googleProvider, testFirestoreConnection } from '../lib/firebase';
import { ensureUserProfile, persistVerifiedMatch, updateUserProfileAppearance } from '../lib/socialApi';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

const GUEST_STORAGE_KEY = 'type_strike_guest_identity_v1';

const AVATAR_COLORS = ['#F59E0B', '#38BDF8', '#10B981', '#F97316', '#EC4899', '#A855F7'];

function loadOrCreateGuest(): { guestId: string; username: string; avatarColor: string } {
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.guestId && parsed?.username) {
        return {
          guestId: String(parsed.guestId),
          username: String(parsed.username),
          avatarColor: String(parsed.avatarColor || '#F59E0B'),
        };
      }
    }
  } catch {
    // Ignore storage read failure
  }
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const created = {
    guestId: `guest_${Date.now().toString(36)}_${suffix.toLowerCase()}`,
    username: `Pilot-${suffix}`,
    avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
  };
  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(created));
  } catch {
    // Ignore write failure
  }
  return created;
}

export function useMultiplayer(enabled: boolean) {
  const socketRef = useRef<Socket | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [guestInfo, setGuestInfo] = useState(() => loadOrCreateGuest());
  const [identity, setIdentity] = useState<PlayerIdentity | null>(null);

  const [connStatus, setConnStatus] = useState<ConnectionStatus>('disconnected');
  const [latencyMs, setLatencyMs] = useState<number>(0);
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerInfo[]>([]);
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [matchmaking, setMatchmaking] = useState<{ active: boolean; mode: MultiplayerMode; queueSize: number }>({
    active: false,
    mode: 'duel_1v1',
    queueSize: 0,
  });
  const [invites, setInvites] = useState<FriendInvite[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<MatchReceipt | null>(null);

  const firebaseUserRef = useRef<User | null>(null);
  firebaseUserRef.current = firebaseUser;

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  // Listen to Firebase Auth state once
  useEffect(() => {
    testFirestoreConnection().catch(() => {});
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const prof = await ensureUserProfile(user);
          setGuestInfo((prev) => ({
            ...prev,
            username: prof.username,
            avatarColor: prof.avatarColor,
          }));
          socketRef.current?.emit('profile:update', {
            username: prof.username,
            avatarColor: prof.avatarColor,
          });
        } catch {
          // Non-fatal; fallback to displayName
        }
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Connect Socket.IO whenever multiplayer is enabled and auth state is ready
  useEffect(() => {
    if (!enabled || !authReady) return;

    let cancelled = false;
    let pingTimer: number | null = null;
    let retriedAuth = false;

    const connect = async () => {
      setConnStatus('connecting');
      const authPayload: Record<string, string> = {
        username: guestInfo.username,
        avatarColor: guestInfo.avatarColor,
      };
      if (firebaseUser) {
        try {
          authPayload.idToken = await firebaseUser.getIdToken();
        } catch {
          authPayload.guestId = guestInfo.guestId;
        }
      } else {
        authPayload.guestId = guestInfo.guestId;
      }

      if (cancelled) return;

      const socket = io({
        path: '/socket.io/',
        auth: authPayload,
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 800,
        reconnectionDelayMax: 4000,
        transports: ['websocket', 'polling'],
      });
      socketRef.current = socket;

      socket.on('connect', () => {
        retriedAuth = false;
        setConnStatus('connected');
        const sent = Date.now();
        socket.emit('ping:check', sent, () => {
          setLatencyMs(Math.max(1, Date.now() - sent));
        });
      });

      socket.on('connect_error', async (err) => {
        if (cancelled) return;
        setConnStatus('reconnecting');
        if (firebaseUserRef.current && !retriedAuth && err?.message?.toLowerCase().includes('auth')) {
          retriedAuth = true;
          try {
            const freshToken = await firebaseUserRef.current.getIdToken(true);
            socket.auth = { ...authPayload, idToken: freshToken };
            socket.connect();
            return;
          } catch {
            // Fall through to notice
          }
        }
        if (err?.message && !err.message.toLowerCase().includes('websocket')) {
          showNotice(`Connection issue: ${err.message}`);
        }
      });

      socket.on('disconnect', () => {
        setConnStatus('reconnecting');
      });

      socket.io.on('reconnect_attempt', () => {
        setConnStatus('reconnecting');
      });

      socket.on('session:ready', (payload: { identity: PlayerIdentity; onlineCount: number }) => {
        setIdentity(payload.identity);
        setOnlineCount(payload.onlineCount);
      });

      socket.on('session:replaced', (payload: { message: string }) => {
        showNotice(payload.message || 'Session opened in another window.');
        setConnStatus('disconnected');
      });

      socket.on('presence:update', (payload: { onlineCount: number; players: OnlinePlayerInfo[] }) => {
        setOnlineCount(payload.onlineCount);
        setOnlinePlayers(payload.players);
      });

      socket.on('room:browser', (rooms: RoomSummary[]) => {
        setPublicRooms(rooms);
      });

      socket.on('room:state', (snapshot: RoomSnapshot) => {
        setRoom(snapshot);
        setMatchmaking((prev) => (prev.active ? { ...prev, active: false } : prev));
        if (snapshot.status === 'countdown' || snapshot.status === 'waiting') {
          setLastReceipt(null);
        } else if (snapshot.lastReceipt) {
          setLastReceipt(snapshot.lastReceipt);
        }
      });

      socket.on('room:left', () => {
        setRoom(null);
        setLastReceipt(null);
      });

      socket.on('room:kicked', (payload: { message: string }) => {
        setRoom(null);
        setLastReceipt(null);
        showNotice(payload.message || 'Removed from room.');
      });

      socket.on('room:invite_received', (invite: FriendInvite) => {
        setInvites((prev) => {
          if (prev.some((i) => i.inviteId === invite.inviteId)) return prev;
          return [invite, ...prev].slice(0, 5);
        });
      });

      socket.on('matchmaking:searching', (payload: { mode: MultiplayerMode; queueSize: number }) => {
        setMatchmaking({ active: true, mode: payload.mode, queueSize: payload.queueSize });
      });

      socket.on('matchmaking:cancelled', () => {
        setMatchmaking((prev) => ({ ...prev, active: false }));
      });

      socket.on('match:ended', (receipt: MatchReceipt) => {
        setLastReceipt(receipt);
        const user = firebaseUserRef.current;
        if (user) {
          persistVerifiedMatch(user.uid, receipt).catch(() => {});
        }
      });

      socket.on('match:rejected', (payload: { reason: string }) => {
        showNotice(`Action rejected: ${payload.reason}`);
      });

      // Live RTT ping
      pingTimer = window.setInterval(() => {
        if (!socket.connected) return;
        const sent = Date.now();
        socket.emit('ping:check', sent, () => {
          setLatencyMs(Math.max(1, Date.now() - sent));
        });
      }, 4000);
    };

    connect().catch(() => {
      if (!cancelled) setConnStatus('disconnected');
    });

    return () => {
      cancelled = true;
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
      socketRef.current?.disconnect();
      socketRef.current = null;
      setConnStatus('disconnected');
    };
    // Reconnect only when auth user identity changes or multiplayer mode toggles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, authReady, firebaseUser?.uid]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showNotice('Signed in with Google.');
    } catch {
      showNotice('Google sign-in canceled or blocked by popup settings.');
    }
  }, [showNotice]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    showNotice('Signed out. Playing as Guest Pilot.');
  }, [showNotice]);

  const updateProfile = useCallback(
    async (username: string, avatarColor: string) => {
      const cleaned = username.replace(/[^a-zA-Z0-9 _\-]/g, '').trim().slice(0, 20) || guestInfo.username;
      const next = { ...guestInfo, username: cleaned, avatarColor };
      setGuestInfo(next);
      try {
        window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      socketRef.current?.emit('profile:update', { username: cleaned, avatarColor });
      if (firebaseUser) {
        await updateUserProfileAppearance(firebaseUser.uid, cleaned, avatarColor).catch(() => {});
      }
      showNotice('Profile updated.');
    },
    [firebaseUser, guestInfo, showNotice]
  );

  const createRoom = useCallback(
    (opts: {
      name?: string;
      mode: MultiplayerMode;
      visibility?: RoomVisibility;
      password?: string;
      botDifficulty?: BotDifficulty;
    }): Promise<{ ok: boolean; error?: string }> =>
      new Promise((resolve) => {
        const sock = socketRef.current;
        if (!sock?.connected) {
          resolve({ ok: false, error: 'Not connected to server.' });
          return;
        }
        sock.timeout(6000).emit('room:create', opts, (err: Error | null, res?: { ok: boolean; error?: string }) => {
          if (err || !res) {
            resolve({ ok: false, error: 'Request timed out. Please try again.' });
            return;
          }
          resolve(res);
        });
      }),
    []
  );

  const joinRoom = useCallback(
    (code: string, password?: string): Promise<{ ok: boolean; error?: string }> =>
      new Promise((resolve) => {
        const sock = socketRef.current;
        if (!sock?.connected) {
          resolve({ ok: false, error: 'Not connected to server.' });
          return;
        }
        sock.timeout(6000).emit('room:join', { code, password }, (err: Error | null, res?: { ok: boolean; error?: string }) => {
          if (err || !res) {
            resolve({ ok: false, error: 'Request timed out. Please try again.' });
            return;
          }
          resolve(res);
        });
      }),
    []
  );

  const leaveRoom = useCallback(() => {
    socketRef.current?.emit('room:leave');
    setRoom(null);
    setLastReceipt(null);
  }, []);

  const setReady = useCallback((ready: boolean) => {
    socketRef.current?.emit('room:ready', ready);
  }, []);

  const setTeam = useCallback((team: TeamId) => {
    socketRef.current?.emit('room:team', team);
  }, []);

  const kickPlayer = useCallback((targetUid: string) => {
    socketRef.current?.emit('room:kick', targetUid);
  }, []);

  const startMatch = useCallback((): Promise<{ ok: boolean; error?: string }> =>
    new Promise((resolve) => {
      const sock = socketRef.current;
      if (!sock?.connected) {
        resolve({ ok: false, error: 'Not connected to server.' });
        return;
      }
      sock.timeout(6000).emit('room:start', (err: Error | null, res?: { ok: boolean; error?: string }) => {
        if (err || !res) {
          resolve({ ok: false, error: 'Request timed out. Please try again.' });
          return;
        }
        resolve(res);
      });
    }),
  []);

  const returnToLobby = useCallback(() => {
    setLastReceipt(null);
    socketRef.current?.emit('room:return_lobby');
  }, []);

  const sendInvite = useCallback(
    (targetUid: string, roomCode: string): Promise<{ ok: boolean; error?: string }> =>
      new Promise((resolve) => {
        const sock = socketRef.current;
        if (!sock?.connected) {
          resolve({ ok: false, error: 'Not connected to server.' });
          return;
        }
        sock.timeout(6000).emit('room:invite', { targetUid, roomCode }, (err: Error | null, res?: { ok: boolean; error?: string }) => {
          if (err || !res) {
            resolve({ ok: false, error: 'Invite timed out. Please try again.' });
            return;
          }
          resolve(res);
        });
      }),
    []
  );

  const dismissInvite = useCallback((inviteId: string) => {
    setInvites((prev) => prev.filter((i) => i.inviteId !== inviteId));
  }, []);

  const startMatchmaking = useCallback((mode: 'duel_1v1' | 'team_2v2' | 'ffa_4') => {
    socketRef.current?.emit('matchmaking:join', mode);
  }, []);

  const cancelMatchmaking = useCallback(() => {
    socketRef.current?.emit('matchmaking:cancel');
  }, []);

  const sendWordComplete = useCallback((enemyId: number, word: string) => {
    socketRef.current?.emit('match:word_complete', { enemyId, word });
  }, []);

  const sendKeystrokeError = useCallback(() => {
    socketRef.current?.emit('match:keystroke_error');
  }, []);

  const sendBreach = useCallback((enemyId: number) => {
    socketRef.current?.emit('match:breach', { enemyId });
  }, []);

  return {
    authReady,
    firebaseUser,
    identity,
    connStatus,
    latencyMs,
    onlineCount,
    onlinePlayers,
    publicRooms,
    room,
    matchmaking,
    invites,
    notice,
    lastReceipt,
    showNotice,
    signInWithGoogle,
    signOutUser,
    updateProfile,
    createRoom,
    joinRoom,
    leaveRoom,
    setReady,
    setTeam,
    kickPlayer,
    startMatch,
    returnToLobby,
    sendInvite,
    dismissInvite,
    startMatchmaking,
    cancelMatchmaking,
    sendWordComplete,
    sendKeystrokeError,
    sendBreach,
  };
}
