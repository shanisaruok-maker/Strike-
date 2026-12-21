import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Bot,
  Check,
  Copy,
  Crown,
  Flag,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  Swords,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  BotDifficulty,
  FriendInvite,
  MultiplayerMode,
  OnlinePlayerInfo,
  RoomSnapshot,
  RoomSummary,
  RoomVisibility,
  ServerLeaderboardRow,
  TeamId,
} from '../../shared/multiplayerTypes';
import { MULTIPLAYER_MODE_META } from '../../shared/multiplayerTypes';
import type { GameSettings } from '../game/types';
import type { ConnectionStatus, useMultiplayer } from '../hooks/useMultiplayer';
import {
  blockPlayer,
  listBlocked,
  listFriendships,
  listRecentPlayers,
  queryCloudLeaderboard,
  removeFriendship,
  respondFriendRequest,
  searchProfiles,
  sendFriendRequest,
  submitPlayerReport,
  unblockPlayer,
  type BlockDoc,
  type FriendshipDoc,
  type PlayerProfileDoc,
  type RecentPlayerDoc,
} from '../lib/socialApi';
import { MultiplayerArena } from './MultiplayerArena';

const AVATAR_COLORS = ['#F59E0B', '#38BDF8', '#10B981', '#F97316', '#EC4899', '#A855F7'];

type HubTab = 'play' | 'friends' | 'leaderboards';
type LbScope = 'daily' | 'weekly' | 'global' | 'friends';

interface MultiplayerHubProps {
  mp: ReturnType<typeof useMultiplayer>;
  settings: GameSettings;
  initialRoomCode?: string | null;
  onToggleMute: () => void;
  onBackToSolo: () => void;
}

export const MultiplayerHub: React.FC<MultiplayerHubProps> = ({
  mp,
  settings,
  initialRoomCode,
  onToggleMute,
  onBackToSolo,
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>('play');

  // Create room form state
  const [createMode, setCreateMode] = useState<MultiplayerMode>('duel_1v1');
  const [createName, setCreateName] = useState('');
  const [createVisibility, setCreateVisibility] = useState<RoomVisibility>('public');
  const [createPassword, setCreatePassword] = useState('');
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('normal');
  const [joinCodeInput, setJoinCodeInput] = useState(initialRoomCode || '');
  const [busyAction, setBusyAction] = useState(false);

  // Modals / Popups
  const [profileOpen, setProfileOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#F59E0B');
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [passwordModalRoom, setPasswordModalRoom] = useState<{ code: string; name: string } | null>(null);
  const [passwordAttempt, setPasswordAttempt] = useState('');
  const [copiedLabel, setCopiedLabel] = useState<'code' | 'link' | null>(null);
  const [reportTarget, setReportTarget] = useState<{ uid: string; username: string } | null>(null);
  const [reportReason, setReportReason] = useState<'cheating' | 'harassment' | 'username' | 'spam' | 'other'>('cheating');
  const [reportDetails, setReportDetails] = useState('');

  // Friends / Social state
  const [searchTerm, setSearchTerm] = useState('');
  const [cloudSearchResults, setCloudSearchResults] = useState<PlayerProfileDoc[]>([]);
  const [friendships, setFriendships] = useState<FriendshipDoc[]>([]);
  const [blockedList, setBlockedList] = useState<BlockDoc[]>([]);
  const [recentList, setRecentList] = useState<RecentPlayerDoc[]>([]);
  const [socialLoading, setSocialLoading] = useState(false);

  // Leaderboard state
  const [lbScope, setLbScope] = useState<LbScope>('global');
  const [lbMode, setLbMode] = useState<MultiplayerMode | 'all'>('all');
  const [lbRows, setLbRows] = useState<ServerLeaderboardRow[]>([]);
  const [lbLoading, setLbLoading] = useState(false);

  const autoJoinedCodeRef = useRefInitialJoin(initialRoomCode, mp, setPasswordModalRoom);
  void autoJoinedCodeRef;

  useEffect(() => {
    if (mp.identity) {
      setEditName(mp.identity.username);
      setEditColor(mp.identity.avatarColor);
    }
  }, [mp.identity]);

  const loadSocialData = useCallback(async () => {
    if (!mp.firebaseUser) {
      setFriendships([]);
      setBlockedList([]);
      setRecentList([]);
      return;
    }
    setSocialLoading(true);
    try {
      const [fr, bl, rc] = await Promise.all([
        listFriendships(mp.firebaseUser.uid).catch(() => []),
        listBlocked(mp.firebaseUser.uid).catch(() => []),
        listRecentPlayers(mp.firebaseUser.uid).catch(() => []),
      ]);
      setFriendships(fr);
      setBlockedList(bl);
      setRecentList(rc);
    } finally {
      setSocialLoading(false);
    }
  }, [mp.firebaseUser]);

  useEffect(() => {
    if (activeTab === 'friends' || inviteModalOpen || activeTab === 'leaderboards') {
      loadSocialData();
    }
  }, [activeTab, inviteModalOpen, loadSocialData]);

  const acceptedFriendUids = useMemo(() => {
    if (!mp.firebaseUser) return [];
    const uid = mp.firebaseUser.uid;
    return friendships
      .filter((f) => f.status === 'accepted')
      .map((f) => (f.requesterUid === uid ? f.recipientUid : f.requesterUid));
  }, [friendships, mp.firebaseUser]);

  const loadLeaderboards = useCallback(async () => {
    setLbLoading(true);
    try {
      const serverPromise = fetch(`/api/leaderboard?scope=${lbScope === 'friends' ? 'global' : lbScope}&mode=${lbMode}`)
        .then((r) => (r.ok ? r.json() : { rows: [] }))
        .then((data) => (Array.isArray(data.rows) ? (data.rows as ServerLeaderboardRow[]) : []))
        .catch(() => [] as ServerLeaderboardRow[]);

      const cloudPromise = mp.firebaseUser
        ? queryCloudLeaderboard(lbScope, lbMode, acceptedFriendUids).catch(() => [] as ServerLeaderboardRow[])
        : Promise.resolve([] as ServerLeaderboardRow[]);

      const [serverRows, cloudRows] = await Promise.all([serverPromise, cloudPromise]);
      const byId = new Map<string, ServerLeaderboardRow>();
      for (const row of [...cloudRows, ...serverRows]) {
        if (lbScope === 'friends' && !acceptedFriendUids.includes(row.uid)) continue;
        byId.set(row.id, row);
      }
      const merged = Array.from(byId.values()).sort((a, b) => b.score - a.score);
      setLbRows(merged.slice(0, 50));
    } finally {
      setLbLoading(false);
    }
  }, [lbScope, lbMode, mp.firebaseUser, acceptedFriendUids]);

  useEffect(() => {
    if (activeTab === 'leaderboards') {
      loadLeaderboards();
    }
  }, [activeTab, loadLeaderboards]);

  const handleSearchPlayers = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!mp.firebaseUser || searchTerm.trim().length < 1) {
      setCloudSearchResults([]);
      return;
    }
    try {
      const res = await searchProfiles(searchTerm.trim());
      setCloudSearchResults(res.filter((p) => p.uid !== mp.firebaseUser?.uid));
    } catch {
      mp.showNotice('Unable to search cloud profiles right now.');
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    const res = await mp.createRoom({
      name: createName.trim() || undefined,
      mode: createMode,
      visibility: createMode === 'practice_ai' ? 'private' : createVisibility,
      password: createPassword.trim() || undefined,
      botDifficulty,
    });
    setBusyAction(false);
    if (!res.ok && res.error) {
      mp.showNotice(res.error);
    }
  };

  const handleStartPracticeAi = async () => {
    setBusyAction(true);
    const res = await mp.createRoom({
      name: `${botDifficulty[0].toUpperCase()}${botDifficulty.slice(1)} AI Spar`,
      mode: 'practice_ai',
      visibility: 'private',
      botDifficulty,
    });
    setBusyAction(false);
    if (!res.ok && res.error) {
      mp.showNotice(res.error);
    }
  };

  const handleJoinByCode = async (codeRaw: string, password?: string) => {
    const code = codeRaw.trim().toUpperCase();
    if (code.length < 4) {
      mp.showNotice('Enter a valid room code.');
      return;
    }
    setBusyAction(true);
    const res = await mp.joinRoom(code, password);
    setBusyAction(false);
    if (!res.ok) {
      if (res.error === 'Incorrect room password.') {
        setPasswordModalRoom({ code, name: `Room ${code}` });
      }
      mp.showNotice(res.error || 'Could not join room.');
    } else {
      setPasswordModalRoom(null);
      setPasswordAttempt('');
      setJoinCodeInput('');
    }
  };

  const handleCopy = async (kind: 'code' | 'link', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLabel(kind);
      window.setTimeout(() => setCopiedLabel(null), 2000);
    } catch {
      mp.showNotice(`Share code: ${text}`);
    }
  };

  const handleInviteTarget = async (targetUid: string) => {
    if (!mp.room) return;
    const res = await mp.sendInvite(targetUid, mp.room.code);
    if (res.ok) mp.showNotice('Invite sent.');
    else mp.showNotice(res.error || 'Could not send invite.');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await mp.updateProfile(editName, editColor);
    setProfileOpen(false);
  };

  const handleSendReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mp.firebaseUser || !reportTarget) {
      mp.showNotice('Sign in with Google to submit player reports.');
      return;
    }
    try {
      await submitPlayerReport(mp.firebaseUser.uid, reportTarget, reportReason, reportDetails);
      mp.showNotice(`Report submitted for ${reportTarget.username}.`);
      setReportTarget(null);
      setReportDetails('');
    } catch {
      mp.showNotice('Could not submit report.');
    }
  };

  const blockedSet = useMemo(() => new Set(blockedList.map((b) => b.blockedUid)), [blockedList]);

  // If currently inside countdown, playing, or finished match -> render the live Multiplayer Arena
  if (mp.room && mp.room.status !== 'waiting') {
    return (
      <MultiplayerArena
        room={mp.room}
        myUid={mp.identity?.uid || ''}
        connStatus={mp.connStatus}
        latencyMs={mp.latencyMs}
        settings={settings}
        lastReceipt={mp.lastReceipt}
        onWordComplete={mp.sendWordComplete}
        onKeystrokeError={mp.sendKeystrokeError}
        onBreach={mp.sendBreach}
        onToggleMute={onToggleMute}
        onReturnToLobby={mp.returnToLobby}
        onLeaveRoom={mp.leaveRoom}
      />
    );
  }

  return (
    <div className="relative w-full h-[100dvh] flex flex-col bg-[#070B14] text-slate-100 overflow-hidden">
      {/* Compact Orbital Command Top Bar */}
      <div className="shrink-0 border-b border-slate-700/50 bg-[#0A101D] px-3 sm:px-5 py-2.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (mp.room) mp.leaveRoom();
                onBackToSolo();
              }}
              className="h-9 px-2.5 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-slate-600/40 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Solo</span>
            </button>
            <div className="font-display font-black text-lg sm:text-xl tracking-[0.08em] uppercase text-white truncate">
              TYPE <span className="text-amber-400">STRIKE</span>{' '}
              <span className="hidden sm:inline text-xs font-mono font-medium text-slate-400 tracking-widest">
                MULTIPLAYER
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              data-testid="mp-online-status"
              className="hidden sm:flex items-center gap-2 text-xs font-mono text-slate-300"
            >
              {mp.connStatus === 'connected' ? (
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span className={mp.connStatus === 'connected' ? 'text-emerald-300' : 'text-amber-300'}>
                {mp.connStatus === 'connected' ? `${mp.latencyMs}ms` : mp.connStatus}
              </span>
              <span className="text-slate-600">·</span>
              <span data-testid="mp-online-count" className="text-slate-200">
                {mp.onlineCount} online
              </span>
            </div>

            {mp.identity && (
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                aria-label="Edit pilot profile"
                className="h-9 px-1.5 sm:pl-1.5 sm:pr-2.5 rounded-md bg-[#0F172A] hover:bg-slate-800 border border-slate-600/45 flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-[#070B14]"
                  style={{ backgroundColor: mp.identity.avatarColor }}
                >
                  {mp.identity.avatarTag}
                </span>
                <span className="hidden sm:inline text-xs font-semibold text-slate-100 max-w-[110px] truncate">
                  {mp.identity.username}
                </span>
              </button>
            )}

            {mp.firebaseUser ? (
              <button
                type="button"
                onClick={mp.signOutUser}
                aria-label="Sign out"
                className="h-9 px-2.5 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-slate-600/40 text-xs text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={mp.signInWithGoogle}
                className="h-9 px-3 rounded-md bg-amber-500 hover:bg-amber-400 text-[#070B14] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 sm:py-6">
        <div className="max-w-6xl mx-auto">
          {/* Mobile compact online bar */}
          <div className="flex sm:hidden items-center justify-between text-[11px] font-mono text-slate-300 mb-3 px-1">
            <span className="flex items-center gap-1">
              {mp.connStatus === 'connected' ? (
                <Wifi className="w-3 h-3 text-emerald-400" />
              ) : (
                <WifiOff className="w-3 h-3 text-amber-400" />
              )}
              {mp.connStatus === 'connected' ? `${mp.latencyMs}ms` : mp.connStatus}
            </span>
            <span>{mp.onlineCount} online</span>
          </div>

          {/* Inline Notice Banner */}
          {mp.notice && (
            <div
              role="status"
              className="mb-4 rounded-lg bg-amber-500/15 border border-amber-400/50 px-3.5 py-2 text-xs sm:text-sm text-amber-100 flex items-center justify-between"
            >
              <span>{mp.notice}</span>
            </div>
          )}

          {/* Incoming Friend Invites */}
          {mp.invites.length > 0 && (
            <div className="mb-4 flex flex-col gap-2">
              {mp.invites.map((inv: FriendInvite) => (
                <div
                  key={inv.inviteId}
                  className="rounded-lg bg-[#0E192E] border border-sky-400/50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 text-xs sm:text-sm">
                    <span
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-[#070B14]"
                      style={{ backgroundColor: inv.fromColor }}
                    >
                      {inv.fromName.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <span className="font-semibold text-white">{inv.fromName}</span>{' '}
                      <span className="text-slate-300">invited you to</span>{' '}
                      <span className="font-mono text-amber-300">{inv.roomName}</span>{' '}
                      <span className="text-slate-400">({MULTIPLAYER_MODE_META[inv.mode].shortLabel})</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        mp.dismissInvite(inv.inviteId);
                        if (inv.hasPassword) {
                          setPasswordModalRoom({ code: inv.roomCode, name: inv.roomName });
                        } else {
                          handleJoinByCode(inv.roomCode);
                        }
                      }}
                      className="h-8 px-3 rounded-md bg-sky-500 hover:bg-sky-400 text-[#070B14] text-xs font-bold whitespace-nowrap"
                    >
                      Join Room
                    </button>
                    <button
                      type="button"
                      onClick={() => mp.dismissInvite(inv.inviteId)}
                      className="h-8 w-8 rounded-md bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300"
                      aria-label="Dismiss invite"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Active Waiting Room Lobby View */}
          {mp.room && mp.room.status === 'waiting' ? (
            <WaitingLobby
              room={mp.room}
              myUid={mp.identity?.uid || ''}
              copiedLabel={copiedLabel}
              onCopyCode={() => handleCopy('code', mp.room!.code)}
              onCopyLink={() => handleCopy('link', `${window.location.origin}/?room=${mp.room!.code}`)}
              onToggleReady={(next) => mp.setReady(next)}
              onChangeTeam={(team) => mp.setTeam(team)}
              onKick={(uid) => mp.kickPlayer(uid)}
              onOpenInvite={() => setInviteModalOpen(true)}
              onStartMatch={async () => {
                const res = await mp.startMatch();
                if (!res.ok && res.error) mp.showNotice(res.error);
              }}
              onLeave={mp.leaveRoom}
            />
          ) : (
            <>
              {/* Hub Navigation Tabs */}
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0C1424] border border-slate-700/50 w-fit mb-5">
                <button
                  type="button"
                  onClick={() => setActiveTab('play')}
                  className={`h-9 px-4 rounded-md text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    activeTab === 'play'
                      ? 'bg-amber-500 text-[#070B14]'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <Swords className="w-4 h-4" />
                  Play
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('friends')}
                  className={`h-9 px-4 rounded-md text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    activeTab === 'friends'
                      ? 'bg-amber-500 text-[#070B14]'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  Friends
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('leaderboards')}
                  className={`h-9 px-4 rounded-md text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    activeTab === 'leaderboards'
                      ? 'bg-amber-500 text-[#070B14]'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <Trophy className="w-4 h-4" />
                  Leaderboards
                </button>
              </div>

              {/* Matchmaking Searching Banner */}
              {mp.matchmaking.active && (
                <div
                  data-testid="mp-matchmaking-screen"
                  className="mb-5 rounded-xl bg-[#0C182D] border border-sky-400/50 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <Loader2 className="w-6 h-6 text-sky-400 animate-spin shrink-0" />
                    <div>
                      <div className="font-display font-bold text-lg uppercase tracking-wide text-white">
                        Searching · {MULTIPLAYER_MODE_META[mp.matchmaking.mode].label}
                      </div>
                      <div className="text-xs text-slate-300 font-mono">
                        {mp.matchmaking.queueSize} pilot{mp.matchmaking.queueSize === 1 ? '' : 's'} currently in queue
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={mp.cancelMatchmaking}
                    className="h-9 px-4 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600/50 text-xs font-semibold text-slate-100 whitespace-nowrap"
                  >
                    Cancel Search
                  </button>
                </div>
              )}

              {/* PLAY TAB */}
              {activeTab === 'play' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left: Quick Modes + Matchmaking */}
                  <div className="lg:col-span-7 flex flex-col gap-5">
                    <div>
                      <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-slate-400 mb-3">
                        Quick Matchmaking
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(['duel_1v1', 'team_2v2', 'ffa_4'] as const).map((modeId) => {
                          const meta = MULTIPLAYER_MODE_META[modeId];
                          return (
                            <div
                              key={modeId}
                              className="rounded-xl bg-[#0C1424] border border-slate-700/60 p-4 flex flex-col justify-between gap-3"
                            >
                              <div>
                                <div className="flex items-center justify-between">
                                  <h3 className="font-display font-bold text-xl uppercase tracking-wide text-white">
                                    {meta.label}
                                  </h3>
                                  <span className="text-[11px] font-mono text-slate-400">
                                    {meta.durationSec}s
                                  </span>
                                </div>
                                <p className="text-xs text-slate-400 mt-1">{meta.description}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => mp.startMatchmaking(modeId)}
                                disabled={mp.connStatus !== 'connected'}
                                className="h-9 px-3 rounded-md bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400 text-[#070B14] font-bold text-xs uppercase tracking-wider whitespace-nowrap"
                              >
                                Find Match
                              </button>
                            </div>
                          );
                        })}

                        {/* Practice With AI Card */}
                        <div className="rounded-xl bg-[#0C1424] border border-sky-500/35 p-4 flex flex-col justify-between gap-3">
                          <div>
                            <div className="flex items-center justify-between">
                              <h3 className="font-display font-bold text-xl uppercase tracking-wide text-white flex items-center gap-1.5">
                                <Bot className="w-5 h-5 text-sky-400" />
                                Practice With AI
                              </h3>
                              <span className="text-[11px] font-mono text-sky-300">75s</span>
                            </div>
                            <p className="text-xs text-slate-400 mt-1">
                              Train against a server-controlled rival ship.
                            </p>
                            <div className="flex items-center gap-1 mt-2.5">
                              {(['easy', 'normal', 'hard'] as BotDifficulty[]).map((diff) => (
                                <button
                                  key={diff}
                                  type="button"
                                  onClick={() => setBotDifficulty(diff)}
                                  className={`flex-1 h-7 rounded text-[11px] font-mono uppercase font-semibold ${
                                    botDifficulty === diff
                                      ? 'bg-sky-500 text-[#070B14]'
                                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                  }`}
                                >
                                  {diff}
                                </button>
                              ))}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={handleStartPracticeAi}
                            disabled={busyAction || mp.connStatus !== 'connected'}
                            className="h-9 px-3 rounded-md bg-sky-500 hover:bg-sky-400 disabled:bg-slate-700 disabled:text-slate-400 text-[#070B14] font-bold text-xs uppercase tracking-wider whitespace-nowrap"
                          >
                            Launch AI Spar
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Public Room Browser */}
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-slate-400">
                          Public Rooms ({mp.publicRooms.length})
                        </h2>
                      </div>
                      <div className="rounded-xl bg-[#0C1424] border border-slate-700/60 overflow-hidden">
                        {mp.publicRooms.length === 0 ? (
                          <div className="p-6 text-center text-xs sm:text-sm text-slate-400">
                            No public lobbies open right now. Create a room or use Quick Matchmaking.
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-800">
                            {mp.publicRooms.map((rm: RoomSummary) => {
                              const full = rm.playerCount >= rm.maxPlayers;
                              const joinable = rm.status === 'waiting' && !full;
                              return (
                                <div
                                  key={rm.code}
                                  className="px-4 py-3 flex items-center justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                                      {rm.hasPassword && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                      <span className="truncate">{rm.name}</span>
                                      <span className="text-[11px] font-mono text-amber-300">{rm.code}</span>
                                    </div>
                                    <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                                      {MULTIPLAYER_MODE_META[rm.mode].shortLabel} · Host: {rm.hostName} ·{' '}
                                      {rm.playerCount}/{rm.maxPlayers} · {rm.status}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={!joinable}
                                    onClick={() => {
                                      if (rm.hasPassword) {
                                        setPasswordModalRoom({ code: rm.code, name: rm.name });
                                      } else {
                                        handleJoinByCode(rm.code);
                                      }
                                    }}
                                    className="h-8 px-3 rounded-md bg-slate-800 hover:bg-amber-500 hover:text-[#070B14] disabled:opacity-45 disabled:hover:bg-slate-800 disabled:hover:text-slate-200 border border-slate-600/50 text-xs font-semibold whitespace-nowrap shrink-0"
                                  >
                                    {rm.status !== 'waiting' ? 'In Match' : full ? 'Full' : 'Join'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Create Room + Join by Code */}
                  <div className="lg:col-span-5 flex flex-col gap-5">
                    {/* Join by Room Code */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleJoinByCode(joinCodeInput);
                      }}
                      className="rounded-xl bg-[#0C1424] border border-slate-700/60 p-4"
                    >
                      <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-slate-400 mb-3">
                        Join With Room Code
                      </h2>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          data-testid="mp-join-code-input"
                          value={joinCodeInput}
                          onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase().slice(0, 8))}
                          placeholder="e.g. A7K92M"
                          className="flex-1 h-10 px-3 rounded-md bg-[#070B14] border border-slate-600/50 text-sm font-mono uppercase tracking-widest text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                        />
                        <button
                          type="submit"
                          data-testid="mp-join-code-btn"
                          disabled={busyAction || mp.connStatus !== 'connected'}
                          className="h-10 px-4 rounded-md bg-slate-800 hover:bg-amber-500 hover:text-[#070B14] border border-slate-600/50 text-xs font-bold uppercase tracking-wider whitespace-nowrap"
                        >
                          Join
                        </button>
                      </div>
                    </form>

                    {/* Create Room Form */}
                    <form
                      onSubmit={handleCreateRoom}
                      className="rounded-xl bg-[#0C1424] border border-slate-700/60 p-4 flex flex-col gap-3"
                    >
                      <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-slate-400">
                        Create Room
                      </h2>
                      <div>
                        <label className="block text-[11px] font-mono text-slate-400 mb-1">Room Name</label>
                        <input
                          type="text"
                          value={createName}
                          onChange={(e) => setCreateName(e.target.value.slice(0, 32))}
                          placeholder="Optional squadron name"
                          className="w-full h-9 px-3 rounded-md bg-[#070B14] border border-slate-600/50 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-mono text-slate-400 mb-1">Mode</label>
                          <select
                            data-testid="mp-create-mode"
                            value={createMode}
                            onChange={(e) => setCreateMode(e.target.value as MultiplayerMode)}
                            className="w-full h-9 px-2.5 rounded-md bg-[#070B14] border border-slate-600/50 text-xs text-white focus:outline-none focus:border-amber-400"
                          >
                            <option value="duel_1v1">1v1 Battle</option>
                            <option value="team_2v2">2v2 Teams</option>
                            <option value="ffa_4">4P Free-for-All</option>
                            <option value="practice_ai">Practice AI</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-mono text-slate-400 mb-1">Visibility</label>
                          <select
                            value={createMode === 'practice_ai' ? 'private' : createVisibility}
                            disabled={createMode === 'practice_ai'}
                            onChange={(e) => setCreateVisibility(e.target.value as RoomVisibility)}
                            className="w-full h-9 px-2.5 rounded-md bg-[#070B14] border border-slate-600/50 text-xs text-white focus:outline-none focus:border-amber-400 disabled:opacity-50"
                          >
                            <option value="public">Public</option>
                            <option value="private">Private</option>
                          </select>
                        </div>
                      </div>

                      {createMode !== 'practice_ai' && (
                        <div>
                          <label className="block text-[11px] font-mono text-slate-400 mb-1 flex items-center gap-1">
                            <KeyRound className="w-3 h-3" /> Password (optional)
                          </label>
                          <input
                            type="password"
                            value={createPassword}
                            onChange={(e) => setCreatePassword(e.target.value.slice(0, 32))}
                            placeholder="Leave blank for open room"
                            className="w-full h-9 px-3 rounded-md bg-[#070B14] border border-slate-600/50 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                          />
                        </div>
                      )}

                      <button
                        type="submit"
                        data-testid="mp-create-room-btn"
                        disabled={busyAction || mp.connStatus !== 'connected'}
                        className="mt-1 h-10 rounded-md bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400 text-[#070B14] font-display font-bold text-base uppercase tracking-wider flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        Create Lobby
                      </button>
                    </form>

                    {!mp.firebaseUser && (
                      <div className="rounded-xl bg-[#0C1424] border border-slate-700/60 p-4 text-xs text-slate-300">
                        Playing as Guest Pilot (<span className="text-amber-300 font-mono">{mp.identity?.username}</span>).
                        Sign in with Google to save cloud stats, friend lists, and persistent leaderboards.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* FRIENDS TAB */}
              {activeTab === 'friends' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-7 flex flex-col gap-5">
                    {/* Search Players */}
                    <form
                      onSubmit={handleSearchPlayers}
                      className="rounded-xl bg-[#0C1424] border border-slate-700/60 p-4"
                    >
                      <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-slate-400 mb-3">
                        Search Pilots
                      </h2>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          placeholder="Search by callsign..."
                          className="flex-1 h-9 px-3 rounded-md bg-[#070B14] border border-slate-600/50 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                        />
                        <button
                          type="submit"
                          className="h-9 px-3.5 rounded-md bg-amber-500 hover:bg-amber-400 text-[#070B14] text-xs font-bold flex items-center gap-1"
                        >
                          <Search className="w-3.5 h-3.5" />
                          Find
                        </button>
                      </div>

                      {cloudSearchResults.length > 0 && (
                        <div className="mt-3 divide-y divide-slate-800 border-t border-slate-800">
                          {cloudSearchResults
                            .filter((p) => !blockedSet.has(p.uid))
                            .map((prof) => {
                              const already = friendships.some((f) => f.participants.includes(prof.uid));
                              return (
                                <div key={prof.uid} className="py-2.5 flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5">
                                    <span
                                      className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-[#070B14]"
                                      style={{ backgroundColor: prof.avatarColor }}
                                    >
                                      {prof.avatarTag}
                                    </span>
                                    <div>
                                      <div className="text-sm font-semibold text-white">{prof.username}</div>
                                      <div className="text-[11px] font-mono text-slate-400">
                                        {prof.totalWins}W · {prof.bestWpm} WPM best
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    {!already && mp.firebaseUser && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await sendFriendRequest(
                                            {
                                              uid: mp.firebaseUser!.uid,
                                              username: mp.identity?.username || 'Pilot',
                                              avatarColor: mp.identity?.avatarColor || '#F59E0B',
                                            },
                                            prof
                                          );
                                          mp.showNotice(`Friend request sent to ${prof.username}.`);
                                          loadSocialData();
                                        }}
                                        className="h-8 px-2.5 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-medium flex items-center gap-1"
                                      >
                                        <UserPlus className="w-3.5 h-3.5" /> Add
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setReportTarget({ uid: prof.uid, username: prof.username })}
                                      className="h-8 w-8 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 flex items-center justify-center"
                                      aria-label="Report player"
                                    >
                                      <Flag className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </form>

                    {/* Pending Requests & Friends List */}
                    <div className="rounded-xl bg-[#0C1424] border border-slate-700/60 p-4">
                      <div className="flex items-center justify-between mb-3">
                        <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-slate-400">
                          Friends & Requests
                        </h2>
                        {mp.firebaseUser && (
                          <button
                            type="button"
                            onClick={loadSocialData}
                            className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${socialLoading ? 'animate-spin' : ''}`} />
                            Refresh
                          </button>
                        )}
                      </div>

                      {!mp.firebaseUser ? (
                        <div className="py-5 text-center text-xs sm:text-sm text-slate-400">
                          Sign in with Google to save friends, send requests, and track recent pilots.
                        </div>
                      ) : friendships.filter((f) => f.status !== 'rejected').length === 0 ? (
                        <div className="py-5 text-center text-xs sm:text-sm text-slate-400">
                          No friends yet. Search by callsign above to add pilots.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-800">
                          {friendships
                            .filter((f) => f.status !== 'rejected')
                            .map((f) => {
                            const meUid = mp.firebaseUser!.uid;
                            const isIncoming = f.status === 'pending' && f.recipientUid === meUid;
                            const otherUid = f.requesterUid === meUid ? f.recipientUid : f.requesterUid;
                            const otherName = f.requesterUid === meUid ? f.recipientName : f.requesterName;
                            const otherColor = f.requesterUid === meUid ? f.recipientColor : f.requesterColor;
                            const live = mp.onlinePlayers.find((p) => p.uid === otherUid);

                            return (
                              <div key={f.id} className="py-2.5 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-[#070B14]"
                                    style={{ backgroundColor: otherColor }}
                                  >
                                    {otherName.slice(0, 2).toUpperCase()}
                                  </span>
                                  <div>
                                    <div className="text-sm font-semibold text-white">{otherName}</div>
                                    <div className="text-[11px] font-mono text-slate-400">
                                      {f.status === 'accepted'
                                        ? live
                                          ? live.status.replace('_', ' ')
                                          : 'offline'
                                        : isIncoming
                                        ? 'incoming request'
                                        : 'request sent'}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {isIncoming && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await respondFriendRequest(f.id, 'accepted');
                                          loadSocialData();
                                        }}
                                        className="h-8 px-2.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-medium flex items-center gap-1"
                                      >
                                        <UserCheck className="w-3.5 h-3.5" /> Accept
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await removeFriendship(f.id);
                                          loadSocialData();
                                        }}
                                        className="h-8 px-2 rounded bg-slate-800 text-slate-300 text-xs"
                                      >
                                        Decline
                                      </button>
                                    </>
                                  )}
                                  {f.status === 'accepted' && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await blockPlayer(meUid, { uid: otherUid, username: otherName });
                                        await removeFriendship(f.id);
                                        mp.showNotice(`Blocked ${otherName}.`);
                                        loadSocialData();
                                      }}
                                      aria-label="Block player"
                                      className="h-8 w-8 rounded bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-200 flex items-center justify-center"
                                    >
                                      <Ban className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await removeFriendship(f.id);
                                      loadSocialData();
                                    }}
                                    aria-label="Remove friend"
                                    className="h-8 w-8 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 flex items-center justify-center"
                                  >
                                    <UserMinus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Live Online Players + Recent + Blocked */}
                  <div className="lg:col-span-5 flex flex-col gap-5">
                    <div className="rounded-xl bg-[#0C1424] border border-slate-700/60 p-4">
                      <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-slate-400 mb-3">
                        Online Pilots ({mp.onlinePlayers.length})
                      </h2>
                      <div className="divide-y divide-slate-800 max-h-64 overflow-y-auto">
                        {mp.onlinePlayers
                          .filter((p) => !blockedSet.has(p.uid))
                          .map((p: OnlinePlayerInfo) => (
                            <div key={p.uid} className="py-2 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-[#070B14] shrink-0"
                                  style={{ backgroundColor: p.avatarColor }}
                                >
                                  {p.avatarTag}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-white truncate">
                                    {p.username}
                                    {p.uid === mp.identity?.uid ? ' (You)' : ''}
                                  </div>
                                  <div className="text-[10px] font-mono text-emerald-300">
                                    {p.status.replace('_', ' ')}
                                  </div>
                                </div>
                              </div>
                              {p.uid !== mp.identity?.uid && (
                                <button
                                  type="button"
                                  onClick={() => setReportTarget({ uid: p.uid, username: p.username })}
                                  className="h-7 w-7 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 flex items-center justify-center"
                                  aria-label={`Report ${p.username}`}
                                >
                                  <Flag className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          ))}
                      </div>
                    </div>

                    {mp.firebaseUser && recentList.length > 0 && (
                      <div className="rounded-xl bg-[#0C1424] border border-slate-700/60 p-4">
                        <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-slate-400 mb-2">
                          Recent Players
                        </h2>
                        <div className="divide-y divide-slate-800">
                          {recentList.map((r) => (
                            <div key={r.id} className="py-2 flex items-center justify-between text-xs">
                              <span className="font-medium text-slate-100">{r.otherName}</span>
                              <span className="font-mono text-slate-400">
                                {MULTIPLAYER_MODE_META[r.lastMode].shortLabel}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {mp.firebaseUser && blockedList.length > 0 && (
                      <div className="rounded-xl bg-[#0C1424] border border-slate-700/60 p-4">
                        <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-slate-400 mb-2">
                          Blocked ({blockedList.length})
                        </h2>
                        <div className="divide-y divide-slate-800">
                          {blockedList.map((b) => (
                            <div key={b.id} className="py-2 flex items-center justify-between text-xs">
                              <span className="text-slate-300">{b.blockedName}</span>
                              <button
                                type="button"
                                onClick={async () => {
                                  await unblockPlayer(b.id);
                                  loadSocialData();
                                }}
                                className="text-amber-300 hover:text-amber-200 font-medium"
                              >
                                Unblock
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* LEADERBOARDS TAB */}
              {activeTab === 'leaderboards' && (
                <div className="rounded-xl bg-[#0C1424] border border-slate-700/60 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-1 p-1 rounded-md bg-[#070B14] border border-slate-700/50">
                      {(['daily', 'weekly', 'global', 'friends'] as LbScope[]).map((sc) => (
                        <button
                          key={sc}
                          type="button"
                          onClick={() => setLbScope(sc)}
                          className={`h-8 px-3 rounded text-xs font-semibold capitalize whitespace-nowrap ${
                            lbScope === sc
                              ? 'bg-amber-500 text-[#070B14]'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {sc}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={lbMode}
                        onChange={(e) => setLbMode(e.target.value as MultiplayerMode | 'all')}
                        className="h-8 px-2.5 rounded-md bg-[#070B14] border border-slate-600/50 text-xs text-slate-100"
                      >
                        <option value="all">All Modes</option>
                        <option value="duel_1v1">1v1 Battle</option>
                        <option value="team_2v2">2v2 Teams</option>
                        <option value="ffa_4">4P FFA</option>
                        <option value="practice_ai">Practice AI</option>
                      </select>
                      <button
                        type="button"
                        onClick={loadLeaderboards}
                        aria-label="Refresh leaderboard"
                        className="h-8 w-8 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600/50 flex items-center justify-center text-slate-200"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${lbLoading ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {lbRows.length === 0 ? (
                    <div className="py-10 text-center text-xs sm:text-sm text-slate-400">
                      {lbLoading
                        ? 'Loading rankings...'
                        : lbScope === 'friends' && !mp.firebaseUser
                        ? 'Sign in with Google to view your Friends leaderboard.'
                        : 'No verified matches recorded for this filter yet. Play a match to claim #1.'}
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-800">
                      <table className="w-full text-left text-xs sm:text-sm">
                        <thead className="bg-slate-900/90 text-[11px] font-mono uppercase text-slate-400">
                          <tr>
                            <th className="px-3 py-2.5">Rank</th>
                            <th className="px-3 py-2.5">Pilot</th>
                            <th className="px-3 py-2.5">Mode</th>
                            <th className="px-3 py-2.5 text-right">Score</th>
                            <th className="px-3 py-2.5 text-right">WPM</th>
                            <th className="px-3 py-2.5 text-right">Acc</th>
                            <th className="px-3 py-2.5 text-right">Kills</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {lbRows.map((row, idx) => (
                            <tr key={row.id} className="hover:bg-slate-800/35">
                              <td className="px-3 py-2.5 font-mono font-bold text-amber-300">#{idx + 1}</td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-2">
                                  <span
                                    className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-[#070B14] shrink-0"
                                    style={{ backgroundColor: row.avatarColor }}
                                  >
                                    {row.username.slice(0, 2).toUpperCase()}
                                  </span>
                                  <span className="font-semibold text-white">{row.username}</span>
                                </div>
                              </td>
                              <td className="px-3 py-2.5 font-mono text-xs text-slate-400">
                                {MULTIPLAYER_MODE_META[row.mode]?.shortLabel || row.mode}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-white">
                                {row.score.toLocaleString()}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                                {row.wpm}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                                {row.accuracy}%
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                                {row.enemiesDestroyed}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Profile Editor Modal */}
      {profileOpen && (
        <ModalShell title="Pilot Profile" onClose={() => setProfileOpen(false)}>
          <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
            <div>
              <label className="block text-[11px] font-mono text-slate-400 mb-1">Callsign</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value.slice(0, 20))}
                className="w-full h-10 px-3 rounded-md bg-[#070B14] border border-slate-600/50 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-slate-400 mb-2">Ship Color</label>
              <div className="flex items-center gap-2.5">
                {AVATAR_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setEditColor(color)}
                    className={`w-8 h-8 rounded-full border-2 transition-transform ${
                      editColor === color ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: color }}
                    aria-label={`Select color ${color}`}
                  />
                ))}
              </div>
            </div>
            <button
              type="submit"
              className="h-10 rounded-md bg-amber-500 hover:bg-amber-400 text-[#070B14] font-bold text-sm uppercase tracking-wider"
            >
              Save Profile
            </button>
          </form>
        </ModalShell>
      )}

      {/* Invite Friends Popup */}
      {inviteModalOpen && mp.room && (
        <ModalShell title={`Invite to ${mp.room.code}`} onClose={() => setInviteModalOpen(false)}>
          <div className="flex flex-col gap-3">
            <p className="text-xs text-slate-400">
              Send a live invite to any online pilot or share your room link directly.
            </p>
            <button
              type="button"
              onClick={() => handleCopy('link', `${window.location.origin}/?room=${mp.room!.code}`)}
              className="h-9 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600/50 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
            >
              <Link2 className="w-3.5 h-3.5" />
              {copiedLabel === 'link' ? 'Share Link Copied' : 'Copy Invite Link'}
            </button>
            <div className="divide-y divide-slate-800 max-h-60 overflow-y-auto border-t border-slate-800">
              {mp.onlinePlayers.filter((p) => p.uid !== mp.identity?.uid && !blockedSet.has(p.uid)).length ===
              0 ? (
                <div className="py-5 text-center text-xs text-slate-400">
                  No other pilots are online right now. Share your room code or link above.
                </div>
              ) : (
                mp.onlinePlayers
                  .filter((p) => p.uid !== mp.identity?.uid && !blockedSet.has(p.uid))
                  .map((p) => (
                    <div key={p.uid} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-[#070B14]"
                          style={{ backgroundColor: p.avatarColor }}
                        >
                          {p.avatarTag}
                        </span>
                        <div>
                          <div className="text-xs font-semibold text-white">{p.username}</div>
                          <div className="text-[10px] font-mono text-slate-400">{p.status.replace('_', ' ')}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleInviteTarget(p.uid)}
                        className="h-8 px-3 rounded bg-sky-500 hover:bg-sky-400 text-[#070B14] text-xs font-bold flex items-center gap-1"
                      >
                        <Send className="w-3 h-3" /> Invite
                      </button>
                    </div>
                  ))
              )}
            </div>
          </div>
        </ModalShell>
      )}

      {/* Room Password Prompt Modal */}
      {passwordModalRoom && (
        <ModalShell
          title={`Join ${passwordModalRoom.name}`}
          onClose={() => {
            setPasswordModalRoom(null);
            setPasswordAttempt('');
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleJoinByCode(passwordModalRoom.code, passwordAttempt);
            }}
            className="flex flex-col gap-3"
          >
            <p className="text-xs text-slate-400">
              Room <span className="font-mono text-amber-300">{passwordModalRoom.code}</span> requires a password.
            </p>
            <input
              type="password"
              autoFocus
              value={passwordAttempt}
              onChange={(e) => setPasswordAttempt(e.target.value)}
              placeholder="Enter room password"
              className="w-full h-10 px-3 rounded-md bg-[#070B14] border border-slate-600/50 text-sm text-white focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              className="h-10 rounded-md bg-amber-500 hover:bg-amber-400 text-[#070B14] font-bold text-sm uppercase tracking-wider"
            >
              Unlock & Join
            </button>
          </form>
        </ModalShell>
      )}

      {/* Report Player Modal */}
      {reportTarget && (
        <ModalShell title={`Report ${reportTarget.username}`} onClose={() => setReportTarget(null)}>
          <form onSubmit={handleSendReport} className="flex flex-col gap-3">
            <div>
              <label className="block text-[11px] font-mono text-slate-400 mb-1">Reason</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as typeof reportReason)}
                className="w-full h-9 px-2.5 rounded-md bg-[#070B14] border border-slate-600/50 text-xs text-white"
              >
                <option value="cheating">Suspected cheating</option>
                <option value="harassment">Harassment</option>
                <option value="username">Inappropriate username</option>
                <option value="spam">Spam or invites</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-mono text-slate-400 mb-1">Details</label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value.slice(0, 280))}
                placeholder="Optional note..."
                className="w-full p-2.5 rounded-md bg-[#070B14] border border-slate-600/50 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              className="h-9 rounded-md bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5"
            >
              <Shield className="w-3.5 h-3.5" /> Submit Report
            </button>
          </form>
        </ModalShell>
      )}
    </div>
  );
};

function useRefInitialJoin(
  initialRoomCode: string | null | undefined,
  mp: ReturnType<typeof useMultiplayer>,
  setPasswordModalRoom: (r: { code: string; name: string } | null) => void
) {
  const attemptedRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (!initialRoomCode || mp.connStatus !== 'connected' || mp.room) return;
    if (attemptedRef.current === initialRoomCode) return;
    attemptedRef.current = initialRoomCode;
    mp.joinRoom(initialRoomCode).then((res) => {
      if (!res.ok) {
        if (res.error === 'Incorrect room password.') {
          setPasswordModalRoom({ code: initialRoomCode, name: `Room ${initialRoomCode}` });
        }
        mp.showNotice(res.error || 'Could not join shared room link.');
      }
    });
  }, [initialRoomCode, mp, setPasswordModalRoom]);
  return attemptedRef;
}

interface WaitingLobbyProps {
  room: RoomSnapshot;
  myUid: string;
  copiedLabel: 'code' | 'link' | null;
  onCopyCode: () => void;
  onCopyLink: () => void;
  onToggleReady: (ready: boolean) => void;
  onChangeTeam: (team: TeamId) => void;
  onKick: (uid: string) => void;
  onOpenInvite: () => void;
  onStartMatch: () => void;
  onLeave: () => void;
}

const WaitingLobby: React.FC<WaitingLobbyProps> = ({
  room,
  myUid,
  copiedLabel,
  onCopyCode,
  onCopyLink,
  onToggleReady,
  onChangeTeam,
  onKick,
  onOpenInvite,
  onStartMatch,
  onLeave,
}) => {
  const me = room.players.find((p) => p.uid === myUid);
  const isHost = room.hostUid === myUid;
  const humans = room.players.filter((p) => !p.isBot && !p.leftMatch);
  const allOthersReady = room.players
    .filter((p) => !p.leftMatch)
    .every((p) => p.isHost || p.isBot || p.ready);
  const enoughPlayers = room.mode === 'practice_ai' || humans.length >= 2;
  const canStart = isHost && enoughPlayers && allOthersReady;
  const startBlockReason = !enoughPlayers
    ? 'Waiting for at least 2 players'
    : !allOthersReady
    ? 'Waiting for all players to Ready up'
    : null;

  return (
    <div data-testid="mp-lobby" className="max-w-3xl mx-auto flex flex-col gap-5">
      {/* Room Header Card */}
      <div className="rounded-xl bg-[#0C1424] border border-slate-700/60 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-300">
              {MULTIPLAYER_MODE_META[room.mode].label}
              {room.hasPassword ? ' · Locked' : ''}
            </div>
            <h2 className="font-display font-black text-2xl sm:text-3xl uppercase tracking-wide text-white mt-0.5">
              {room.name}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {humans.length}/{room.maxPlayers} players · {room.visibility} lobby · {room.durationSec}s match
            </p>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-2">
            <div className="flex items-center gap-2">
              <span
                data-testid="mp-room-code"
                className="font-mono font-bold text-xl tracking-[0.2em] text-amber-300 bg-[#070B14] border border-amber-400/40 rounded-md px-3 py-1"
              >
                {room.code}
              </span>
              <button
                type="button"
                onClick={onCopyCode}
                aria-label="Copy room code"
                className="h-9 px-2.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600/50 text-xs text-slate-100 flex items-center gap-1"
              >
                {copiedLabel === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLabel === 'code' ? 'Copied' : 'Code'}</span>
              </button>
              <button
                type="button"
                onClick={onCopyLink}
                aria-label="Copy share link"
                className="h-9 px-2.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600/50 text-xs text-slate-100 flex items-center gap-1"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{copiedLabel === 'link' ? 'Copied' : 'Link'}</span>
              </button>
            </div>
            {room.mode !== 'practice_ai' && (
              <button
                type="button"
                onClick={onOpenInvite}
                className="text-xs font-medium text-sky-300 hover:text-sky-200 flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
                Invite Friends
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Player Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="mp-player-cards">
        {room.players.map((p) => {
          const isMe = p.uid === myUid;
          return (
            <div
              key={p.uid}
              className={`rounded-xl p-4 border flex items-center justify-between gap-3 ${
                isMe
                  ? 'bg-[#101C33] border-amber-400/50'
                  : 'bg-[#0C1424] border-slate-700/60'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-[#070B14] shrink-0"
                  style={{ backgroundColor: p.avatarColor }}
                >
                  {p.avatarTag}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                    <span className="truncate">{p.username}</span>
                    {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    {p.isBot && <Bot className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-mono mt-0.5">
                    <span className={p.ready ? 'text-emerald-300' : 'text-slate-400'}>
                      {p.ready ? 'Ready' : 'Not Ready'}
                    </span>
                    {!p.isBot && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span className={p.connected ? 'text-slate-400' : 'text-rose-300'}>
                          {p.connected ? `${p.latencyMs}ms` : 'Reconnecting'}
                        </span>
                      </>
                    )}
                    {room.mode === 'team_2v2' && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span className={p.team === 'alpha' ? 'text-sky-300 uppercase' : 'text-amber-300 uppercase'}>
                          {p.team}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {room.mode === 'team_2v2' && isMe && (
                  <button
                    type="button"
                    onClick={() => onChangeTeam(p.team === 'alpha' ? 'bravo' : 'alpha')}
                    className="h-7 px-2 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600/50 text-[10px] font-mono uppercase text-slate-200"
                  >
                    Switch Team
                  </button>
                )}
                {isHost && !isMe && !p.isBot && (
                  <button
                    type="button"
                    onClick={() => onKick(p.uid)}
                    aria-label={`Kick ${p.username}`}
                    className="h-8 px-2.5 rounded bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-medium"
                  >
                    Kick
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Lobby Actions */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={onLeave}
          className="w-full sm:w-auto h-11 px-5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600/50 text-sm font-semibold text-slate-200 flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <LogOut className="w-4 h-4" />
          Leave Room
        </button>

        <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
          {!isHost && me && (
            <button
              type="button"
              data-testid="mp-ready-btn"
              onClick={() => onToggleReady(!me.ready)}
              className={`w-full sm:w-auto h-11 px-6 rounded-lg font-display font-bold text-base uppercase tracking-wider whitespace-nowrap ${
                me.ready
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-[#070B14]'
                  : 'bg-slate-700 hover:bg-slate-600 text-white border border-slate-500'
              }`}
            >
              {me.ready ? 'Ready!' : 'Mark Ready'}
            </button>
          )}
          {isHost && (
            <div className="flex flex-col items-center sm:items-end gap-1 w-full sm:w-auto">
              <button
                type="button"
                data-testid="mp-start-match-btn"
                disabled={!canStart}
                onClick={onStartMatch}
                className="w-full sm:w-auto h-11 px-8 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400 text-[#070B14] font-display font-bold text-lg uppercase tracking-wider whitespace-nowrap"
              >
                Start Match
              </button>
              {startBlockReason && (
                <span className="text-[11px] font-mono text-slate-400">{startBlockReason}</span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const ModalShell: React.FC<ModalShellProps> = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
    <div className="w-full max-w-md rounded-xl bg-[#0C1424] border border-slate-600/50 p-5 shadow-2xl">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-display font-bold text-xl uppercase tracking-wide text-white">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="w-8 h-8 rounded-md bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {children}
    </div>
  </div>
);

export type { ConnectionStatus };
