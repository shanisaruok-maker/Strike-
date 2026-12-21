import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  RoomManager,
  verifyMatchReceipt,
  verifyPassword,
} from './roomManager';
import type { PlayerIdentity } from '../shared/multiplayerTypes';

function makePlayer(uid: string, username: string): PlayerIdentity {
  return { uid, username, avatarColor: '#F59E0B', avatarTag: username.slice(0, 2).toUpperCase(), isGuest: true };
}

test('room password hashing uses salted scrypt and verifies accurately', () => {
  const hash = hashPassword('orbital-99');
  assert.notEqual(hash, 'orbital-99');
  assert.equal(verifyPassword('orbital-99', hash), true);
  assert.equal(verifyPassword('wrong-pass', hash), false);
});

test('room create, password join, ready state, host migration, and leave work accurately', () => {
  const mgr = new RoomManager();
  const alice = makePlayer('alice', 'Alice');
  const bob = makePlayer('bob', 'Bob');

  const room = mgr.createRoom(alice, {
    mode: 'duel_1v1',
    visibility: 'public',
    password: 'secret',
    name: 'Alpha Duel',
  });

  const denied = mgr.joinRoom(bob, room.code, 'bad');
  assert.equal(denied.ok, false);

  const joined = mgr.joinRoom(bob, room.code, 'secret');
  assert.equal(joined.ok, true);

  assert.equal(mgr.canStartMatch(room).ok, false); // Bob not ready yet
  mgr.setPlayerReady('bob', true);
  assert.equal(mgr.canStartMatch(room).ok, true);

  // Host leaves -> Bob becomes new host
  const updated = mgr.leaveRoom('alice');
  assert.equal(updated?.hostUid, 'bob');
});

test('server-authoritative word completion rejects duplicates, mismatches, and impossible speed', () => {
  const mgr = new RoomManager();
  const alice = makePlayer('alice', 'Alice');
  const bob = makePlayer('bob', 'Bob');
  const room = mgr.createRoom(alice, { mode: 'duel_1v1' });
  mgr.joinRoom(bob, room.code);
  mgr.setPlayerReady('bob', true);

  const t0 = 1_000_000;
  mgr.startCountdown(room, t0);
  mgr.beginPlaying(room, t0 + 3000);
  const firstEnemy = room.waveEnemies[0];

  // Wrong word rejected
  const badWord = mgr.submitWordCompletion('alice', firstEnemy.id, 'zzzzz', t0 + 5000);
  assert.equal(badWord.ok, false);

  // Valid completion accepted
  const ok = mgr.submitWordCompletion('alice', firstEnemy.id, firstEnemy.word, t0 + 5000);
  assert.equal(ok.ok, true);

  // Duplicate word rejected
  const dup = mgr.submitWordCompletion('alice', firstEnemy.id, firstEnemy.word, t0 + 8000);
  assert.equal(dup.ok, false);

  // Superhuman instant second word rejected
  const secondEnemy = room.waveEnemies[1];
  const cheat = mgr.submitWordCompletion('alice', secondEnemy.id, secondEnemy.word, t0 + 5010);
  assert.equal(cheat.ok, false);
});

test('match receipt HMAC signature verifies untampered results and rejects tampering', () => {
  const mgr = new RoomManager();
  const alice = makePlayer('alice', 'Alice');
  const room = mgr.createRoom(alice, { mode: 'practice_ai' });
  mgr.startCountdown(room, 1000);
  mgr.beginPlaying(room, 4000);
  const receipt = mgr.finalizeMatch(room, 25000);

  assert.equal(verifyMatchReceipt(receipt), true);
  const tampered = { ...receipt, players: receipt.players.map((p) => ({ ...p, score: 999999 })) };
  assert.equal(verifyMatchReceipt(tampered), false);
});

test('matchmaking pairs two 1v1 players and starts countdown automatically', () => {
  const mgr = new RoomManager();
  const alice = makePlayer('alice', 'Alice');
  const bob = makePlayer('bob', 'Bob');
  assert.equal(mgr.enqueueMatchmaking(alice, 'duel_1v1'), null);
  const matched = mgr.enqueueMatchmaking(bob, 'duel_1v1');
  assert.ok(matched !== null);
  assert.equal(matched?.status, 'countdown');
  assert.equal(matched?.players.size, 2);
});

test('malformed password hashes return false without throwing', () => {
  assert.equal(verifyPassword('pass', 'not-a-valid-hash'), false);
  assert.equal(verifyPassword('pass', 'zzzz:zzzz'), false);
  assert.equal(verifyPassword('pass', ''), false);
});

test('practice_ai match ends immediately when human player loses all lives', () => {
  const mgr = new RoomManager();
  const alice = makePlayer('alice', 'Alice');
  const room = mgr.createRoom(alice, { mode: 'practice_ai' });
  mgr.startCountdown(room, 1_000);
  mgr.beginPlaying(room, 4_000);

  const player = room.players.get('alice');
  assert.ok(player);
  const startingLives = player.lives;
  for (let i = 0; i < startingLives; i += 1) {
    const enemy = room.waveEnemies[i];
    mgr.recordBreach('alice', enemy.id, 5_000 + i * 500);
  }

  assert.equal(room.status, 'finished');
  assert.ok(room.lastReceipt !== null);
  assert.equal(player.lives, 0);
  assert.ok(typeof player.eliminatedAt === 'number');
});

