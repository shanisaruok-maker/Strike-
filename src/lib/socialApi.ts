import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import {
  getDateKey,
  getWeekKey,
  type MatchReceipt,
  type MultiplayerMode,
  type ServerLeaderboardRow,
} from '../../shared/multiplayerTypes';

export interface PlayerProfileDoc {
  uid: string;
  username: string;
  usernameLower: string;
  avatarColor: string;
  avatarTag: string;
  totalScore: number;
  totalWins: number;
  totalMatches: number;
  bestWpm: number;
  avgAccuracy: number;
  totalKills: number;
}

export interface FriendshipDoc {
  id: string;
  requesterUid: string;
  recipientUid: string;
  requesterName: string;
  recipientName: string;
  requesterColor: string;
  recipientColor: string;
  participants: string[];
  status: 'pending' | 'accepted' | 'rejected';
}

export interface BlockDoc {
  id: string;
  ownerUid: string;
  blockedUid: string;
  blockedName: string;
}

export interface RecentPlayerDoc {
  id: string;
  ownerUid: string;
  otherUid: string;
  otherName: string;
  otherAvatarColor: string;
  lastMode: MultiplayerMode;
}

function cleanName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9 _\-]/g, '').trim().slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'Pilot';
}

function cleanColor(raw?: string): string {
  return raw && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#F59E0B';
}

export async function ensureUserProfile(
  user: User,
  preferredName?: string,
  preferredColor?: string
): Promise<PlayerProfileDoc> {
  const uid = user.uid;
  const profileRef = doc(db, 'profiles', uid);
  const privateRef = doc(db, 'private_profiles', uid);

  try {
    const snap = await getDoc(profileRef);
    if (snap.exists()) {
      const data = snap.data() as PlayerProfileDoc;
      // Ensure private_profiles exists as well
      const privSnap = await getDoc(privateRef);
      if (!privSnap.exists() && user.email) {
        await setDoc(privateRef, {
          uid,
          email: user.email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return data;
    }

    const baseName = cleanName(
      preferredName || user.displayName || user.email?.split('@')[0] || 'Pilot'
    );
    const color = cleanColor(preferredColor);
    const newProfile = {
      uid,
      username: baseName,
      usernameLower: baseName.toLowerCase(),
      avatarColor: color,
      avatarTag: baseName.slice(0, 2).toUpperCase(),
      totalScore: 0,
      totalWins: 0,
      totalMatches: 0,
      bestWpm: 0,
      avgAccuracy: 100,
      totalKills: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(profileRef, newProfile);
    if (user.email) {
      await setDoc(privateRef, {
        uid,
        email: user.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      uid,
      username: baseName,
      usernameLower: baseName.toLowerCase(),
      avatarColor: color,
      avatarTag: baseName.slice(0, 2).toUpperCase(),
      totalScore: 0,
      totalWins: 0,
      totalMatches: 0,
      bestWpm: 0,
      avgAccuracy: 100,
      totalKills: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `profiles/${uid}`);
  }
}

export async function updateUserProfileAppearance(
  uid: string,
  username: string,
  avatarColor: string
): Promise<void> {
  const safeName = cleanName(username);
  const safeColor = cleanColor(avatarColor);
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      username: safeName,
      usernameLower: safeName.toLowerCase(),
      avatarColor: safeColor,
      avatarTag: safeName.slice(0, 2).toUpperCase(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${uid}`);
  }
}

export async function searchProfiles(term: string): Promise<PlayerProfileDoc[]> {
  const lower = term.trim().toLowerCase().replace(/[^a-z0-9_\- ]/g, '');
  if (lower.length < 1) return [];
  try {
    const q = query(
      collection(db, 'profiles'),
      where('usernameLower', '>=', lower),
      where('usernameLower', '<=', `${lower}\uf8ff`),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PlayerProfileDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'profiles');
  }
}

export async function listFriendships(uid: string): Promise<FriendshipDoc[]> {
  try {
    const q = query(
      collection(db, 'friendships'),
      where('participants', 'array-contains', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<FriendshipDoc, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'friendships');
  }
}

export async function sendFriendRequest(
  me: { uid: string; username: string; avatarColor: string },
  target: { uid: string; username: string; avatarColor: string }
): Promise<void> {
  if (me.uid === target.uid) return;
  const pairId = [me.uid, target.uid].sort().join('_');
  const safeId = pairId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
  try {
    await setDoc(doc(db, 'friendships', safeId), {
      requesterUid: me.uid,
      recipientUid: target.uid,
      requesterName: cleanName(me.username),
      recipientName: cleanName(target.username),
      requesterColor: cleanColor(me.avatarColor),
      recipientColor: cleanColor(target.avatarColor),
      participants: [me.uid, target.uid],
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `friendships/${safeId}`);
  }
}

export async function respondFriendRequest(
  friendshipId: string,
  status: 'accepted' | 'rejected'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `friendships/${friendshipId}`);
  }
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `friendships/${friendshipId}`);
  }
}

export async function listBlocked(uid: string): Promise<BlockDoc[]> {
  try {
    const q = query(collection(db, 'blocks'), where('ownerUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BlockDoc, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'blocks');
  }
}

export async function blockPlayer(
  ownerUid: string,
  target: { uid: string; username: string }
): Promise<void> {
  if (ownerUid === target.uid) return;
  const blockId = `${ownerUid}_${target.uid}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
  try {
    await setDoc(doc(db, 'blocks', blockId), {
      ownerUid,
      blockedUid: target.uid,
      blockedName: cleanName(target.username),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `blocks/${blockId}`);
  }
}

export async function unblockPlayer(blockId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'blocks', blockId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `blocks/${blockId}`);
  }
}

export async function submitPlayerReport(
  reporterUid: string,
  target: { uid: string; username: string },
  reason: 'cheating' | 'harassment' | 'username' | 'spam' | 'other',
  details: string
): Promise<void> {
  const reportId = `rep_${Date.now()}_${reporterUid.slice(0, 6)}`.replace(/[^a-zA-Z0-9_\-]/g, '');
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reporterUid,
      targetUid: target.uid,
      targetName: cleanName(target.username),
      reason,
      details: details.trim().slice(0, 280),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
  }
}

export async function listRecentPlayers(uid: string): Promise<RecentPlayerDoc[]> {
  try {
    const q = query(
      collection(db, 'recent_players'),
      where('ownerUid', '==', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => {
      const data = d.data();
      const ts = data.updatedAt?.toMillis ? data.updatedAt.toMillis() : 0;
      return {
        id: d.id,
        ownerUid: String(data.ownerUid),
        otherUid: String(data.otherUid),
        otherName: String(data.otherName),
        otherAvatarColor: String(data.otherAvatarColor),
        lastMode: data.lastMode as MultiplayerMode,
        _ts: ts,
      };
    });
    rows.sort((a, b) => b._ts - a._ts);
    return rows.slice(0, 20).map(({ _ts: _ignored, ...rest }) => rest);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'recent_players');
  }
}

export async function persistVerifiedMatch(
  meUid: string,
  receipt: MatchReceipt
): Promise<void> {
  const me = receipt.players.find((p) => p.uid === meUid);
  if (!me || me.isBot) return;

  const now = new Date();
  const dateKey = getDateKey(now);
  const weekKey = getWeekKey(now);

  try {
    // 1. Match history doc
    const matchDocId = `${receipt.matchId}_${meUid}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
    await setDoc(doc(db, 'matches', matchDocId), {
      matchId: receipt.matchId.slice(0, 64),
      ownerUid: meUid,
      mode: receipt.mode,
      score: Math.min(250000, Math.max(0, Math.round(me.score))),
      rank: Math.min(4, Math.max(1, me.rank)),
      wpm: Math.min(260, Math.max(0, Math.round(me.wpm))),
      accuracy: Math.min(100, Math.max(0, Math.round(me.accuracy))),
      enemiesDestroyed: Math.min(1000, Math.max(0, Math.round(me.enemiesDestroyed))),
      won: Boolean(me.won),
      playerCount: Math.min(4, Math.max(1, receipt.players.length)),
      durationSec: Math.min(1800, Math.max(1, Math.round(receipt.durationSec))),
      createdAt: serverTimestamp(),
    });

    // 2. Leaderboard record (only non-zero scores)
    if (me.score > 0) {
      await setDoc(doc(db, 'leaderboards', matchDocId), {
        ownerUid: meUid,
        username: cleanName(me.username),
        avatarColor: cleanColor(me.avatarColor),
        mode: receipt.mode,
        score: Math.min(250000, Math.round(me.score)),
        wpm: Math.min(260, Math.round(me.wpm)),
        accuracy: Math.min(100, Math.round(me.accuracy)),
        enemiesDestroyed: Math.min(1000, Math.round(me.enemiesDestroyed)),
        won: Boolean(me.won),
        dateKey,
        weekKey,
        createdAt: serverTimestamp(),
      });
    }

    // 3. Update player profile aggregate stats
    const profRef = doc(db, 'profiles', meUid);
    const profSnap = await getDoc(profRef);
    if (profSnap.exists()) {
      const prev = profSnap.data() as PlayerProfileDoc;
      const matches = prev.totalMatches + 1;
      const avgAcc = Math.round((prev.avgAccuracy * prev.totalMatches + me.accuracy) / matches);
      await updateDoc(profRef, {
        totalScore: Math.min(50000000, prev.totalScore + me.score),
        totalWins: prev.totalWins + (me.won ? 1 : 0),
        totalMatches: matches,
        bestWpm: Math.max(prev.bestWpm, me.wpm),
        avgAccuracy: Math.min(100, Math.max(0, avgAcc)),
        totalKills: Math.min(5000000, prev.totalKills + me.enemiesDestroyed),
        updatedAt: serverTimestamp(),
      });
    }

    // 4. Record recent non-bot opponents
    for (const op of receipt.players) {
      if (op.uid === meUid || op.isBot || op.isGuest) continue;
      const recId = `${meUid}_${op.uid}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
      await setDoc(doc(db, 'recent_players', recId), {
        ownerUid: meUid,
        otherUid: op.uid,
        otherName: cleanName(op.username),
        otherAvatarColor: cleanColor(op.avatarColor),
        lastMode: receipt.mode,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'matches');
  }
}

export async function queryCloudLeaderboard(
  scope: 'daily' | 'weekly' | 'global' | 'friends',
  mode: MultiplayerMode | 'all',
  friendUids: string[]
): Promise<ServerLeaderboardRow[]> {
  try {
    const now = new Date();
    const todayKey = getDateKey(now);
    const weekKey = getWeekKey(now);
    const q = query(collection(db, 'leaderboards'), orderBy('score', 'desc'), limit(200));
    const snap = await getDocs(q);
    let rows: ServerLeaderboardRow[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.ownerUid),
        username: String(data.username),
        avatarColor: String(data.avatarColor),
        mode: data.mode as MultiplayerMode,
        score: Number(data.score),
        wpm: Number(data.wpm),
        accuracy: Number(data.accuracy),
        enemiesDestroyed: Number(data.enemiesDestroyed),
        won: Boolean(data.won),
        dateKey: String(data.dateKey),
        weekKey: String(data.weekKey),
        completedAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      };
    });

    if (scope === 'daily') {
      rows = rows.filter((r) => r.dateKey === todayKey);
    } else if (scope === 'weekly') {
      rows = rows.filter((r) => r.weekKey === weekKey);
    } else if (scope === 'friends') {
      const allowed = new Set(friendUids);
      rows = rows.filter((r) => allowed.has(r.uid));
    }
    if (mode !== 'all') {
      rows = rows.filter((r) => r.mode === mode);
    }
    return rows.slice(0, 50);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'leaderboards');
  }
}
