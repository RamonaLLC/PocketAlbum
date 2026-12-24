import { formatOunces } from '../utils/bullion.ts';
import React, { useState, useEffect } from 'react';
import { LeaderboardUser } from '../types.ts';
import { fetchLeaderboards, toggleVote, sendFriendRequest, removeFriend, fetchFriends, fetchFriendRequests } from '../utils/api.ts';
import { Heart, Eye, UserPlus, UserCheck, Flame, Clock, AlertTriangle } from 'lucide-react';

interface LeaderboardsProps {
  currentUserId: string;
  onViewUserCollection: (userId: string) => void;
}

type SortCategory = 'weekly_votes' | 'votes' | 'coins' | 'graded' | 'score';

export const Leaderboards: React.FC<LeaderboardsProps> = ({ currentUserId, onViewUserCollection }) => {
  const [users, setUsers] = useState<LeaderboardUser[]>([]);
  const [sortBy, setSortBy] = useState<SortCategory>('weekly_votes');
  const [loading, setLoading] = useState(true);
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set());
  const [pendingSentIds, setPendingSentIds] = useState<Set<string>>(new Set());
  const [votingMap, setVotingMap] = useState<Record<string, boolean>>({});
  const [weeklyWindow, setWeeklyWindow] = useState<{ start_formatted: string; end_formatted: string } | null>(null);

  // Friend removal confirmation state
  const [friendToRemove, setFriendToRemove] = useState<{ id: string; username: string } | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  const loadData = async (isCurrent: () => boolean) => {
    setLoading(true);
    try {
      const [boardRes, friends, reqs] = await Promise.all([
        fetchLeaderboards(sortBy, currentUserId),
        fetchFriends(currentUserId),
        fetchFriendRequests(currentUserId),
      ]);
      if (!isCurrent()) return;
      setUsers(boardRes.users || []);
      if (boardRes.weekly_window) {
        setWeeklyWindow(boardRes.weekly_window);
      }
      setFriendIds(new Set(friends.map(f => f.id)));
      setPendingSentIds(new Set(reqs.sent.map(r => r.receiver_id)));
    } catch (err) {
      console.error('Failed to load leaderboards:', err);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  };

  useEffect(() => {
    let current = true;
    void loadData(() => current);
    return () => { current = false; };
  }, [sortBy, currentUserId]);

  const metricClass = (metric: SortCategory) => 'text-center px-1.5 py-1 rounded-xl border '
    + (sortBy === metric ? 'bg-pine/15 border-pine/50' : 'bg-sheet/80 border-rule/40');

  const handleVote = async (targetUserId: string) => {
    if (targetUserId === currentUserId) return;
    try {
      const res = await toggleVote(currentUserId, targetUserId);
      setVotingMap(prev => ({ ...prev, [targetUserId]: res.voted }));
      setUsers(prev => prev.map(u => {
        if (u.id === targetUserId) {
          return {
            ...u,
            total_votes: res.total_votes,
            weekly_votes: res.weekly_votes ?? u.weekly_votes,
            has_voted: res.voted
          };
        }
        return u;
      }));
    } catch (err) {
      console.error('Failed to toggle vote:', err);
    }
  };

  const handleFriendAction = async (targetUser: LeaderboardUser) => {
    if (targetUser.id === currentUserId) return;
    const isFriend = friendIds.has(targetUser.id);
    if (isFriend) {
      setFriendToRemove({ id: targetUser.id, username: targetUser.username });
    } else {
      try {
        await sendFriendRequest(currentUserId, targetUser.id);
        setPendingSentIds(prev => new Set(prev).add(targetUser.id));
      } catch (err) {
        console.error('Failed to send friend request:', err);
      }
    }
  };

  const handleConfirmRemove = async () => {
    if (!friendToRemove) return;
    setIsRemoving(true);
    try {
      await removeFriend(currentUserId, friendToRemove.id);
      setFriendIds(prev => {
        const next = new Set(prev);
        next.delete(friendToRemove.id);
        return next;
      });
      setFriendToRemove(null);
    } catch (err) {
      console.error('Failed to remove friend:', err);
    } finally {
      setIsRemoving(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 w-full max-w-full overflow-hidden">
      <div className="section-title">
        <h1>Collector <em>rankings</em></h1>
        {weeklyWindow && sortBy === 'weekly_votes' && (
          <p>{weeklyWindow.start_formatted} – {weeklyWindow.end_formatted} · Resets Sunday at 00:00 UTC</p>
        )}
      </div>
      <p className="text-center text-sm text-secondary" aria-live="polite">
        Ranked by {({ weekly_votes: 'weekly votes', votes: 'all-time votes', coins: 'coin count',
          graded: 'graded coin count', score: 'collector score' })[sortBy]}
      </p>
      <div className="section-filters" role="group" aria-label="Rank collectors by">
        {([
          ['weekly_votes', 'Weekly votes'], ['votes', 'All-time votes'], ['coins', 'Coins'],
          ['graded', 'Graded'], ['score', 'Collector score'],
        ] as const).map(([value, label]) => (
          <button key={value} aria-pressed={value === sortBy} onClick={() => setSortBy(value)}>
            {label}
          </button>
        ))}
      </div>

      {/* Leaderboard Rows */}
      {loading ? (
        <div className="py-24 text-center text-xs text-secondary">Loading rankings...</div>
      ) : (
        <div className="space-y-3 w-full">
          {users.map((user, index) => {
            const rank = index + 1;
            const isMe = user.id === currentUserId;
            const isFriend = friendIds.has(user.id);
            const isPendingSent = pendingSentIds.has(user.id);
            const hasVoted = votingMap[user.id] ?? user.has_voted;

            let rankBadge = (
              <span className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs bg-sheet border border-rule/40 text-secondary shrink-0">
                #{rank}
              </span>
            );

            if (rank === 1) {
              rankBadge = (
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-serif font-bold text-xs sm:text-sm bg-pine text-sheet shadow-lg shadow-pine/30 border border-fir shrink-0">
                  1
                </div>
              );
            } else if (rank === 2) {
              rankBadge = (
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-serif font-bold text-xs sm:text-sm bg-wash text-ink shadow-md border border-rule shrink-0">
                  2
                </div>
              );
            } else if (rank === 3) {
              rankBadge = (
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-serif font-bold text-xs sm:text-sm bg-sheet text-ink shadow-md border border-brass shrink-0">
                  3
                </div>
              );
            }

            return (
              <div
                key={user.id}
                className={`flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-2xl border transition-all w-full overflow-hidden ${
                  isMe
                    ? 'bg-sheet border-pine/70 ring-1 ring-pine/40 shadow-lg'
                    : 'bg-sheet hover:bg-wash border-rule/40 hover:border-pine/60 shadow-md shadow-ink/10'
                }`}
              >
                {/* Left: Rank, Avatar & Info */}
                <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                  {rankBadge}

                  <div className="relative shrink-0">
                    <img
                      src={user.profile_photo}
                      alt={user.username}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 sm:w-12 sm:h-12 rounded-full object-cover border-2 border-rule/70"
                    />
                    {isMe && (
                      <span className="absolute -bottom-1 -right-1 bg-pine text-sheet text-[8px] sm:text-[9px] font-bold px-1 rounded-full border border-fir">
                        YOU
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <h3 className="text-sm sm:text-base font-serif font-bold text-ink truncate">{user.username}</h3>
                      <span className={'text-[10px] sm:text-[11px] text-pine font-semibold whitespace-nowrap '
                        + (sortBy === 'score' ? 'bg-pine/15 rounded-lg px-2 py-1' : '')}>
                        Score: {user.score}
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-secondary line-clamp-1 mt-0.5">
                      {user.about_me}
                    </p>
                  </div>
                </div>

                {/* Center Stats Badges: flexible responsive layout */}
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 sm:gap-2 text-xs w-full lg:w-auto">
                  {/* Weekly Votes Box */}
                  <div className={`text-center px-2 py-1 rounded-xl border ${
                    sortBy === 'weekly_votes'
                      ? 'bg-pine/15 border-pine/50'
                      : 'bg-sheet/80 border-rule/40'
                  }`}>
                    <span className="text-pine flex items-center justify-center gap-0.5 text-[9px] sm:text-[10px] uppercase font-bold">
                      <Flame className="w-2.5 h-2.5 text-orange-800" />
                      Weekly
                    </span>
                    <span className="font-serif font-bold text-fir text-xs sm:text-sm">{user.weekly_votes || 0}</span>
                  </div>

                  <div className={metricClass('coins')}>
                    <span className="text-secondary block text-[9px] sm:text-[10px] uppercase font-semibold">Coins</span>
                    <span className="font-serif font-bold text-ink text-xs sm:text-sm">{user.coins_count}</span>
                  </div>

                  <div className={metricClass('graded')}>
                    <span className="text-secondary block text-[9px] sm:text-[10px] uppercase font-semibold">Graded</span>
                    <span className="font-serif font-bold text-pine text-xs sm:text-sm">{user.graded_count}</span>
                  </div>

                  <div className="text-center px-1.5 py-1 bg-sheet/80 rounded-xl border border-rule/40">
                    <span className="text-secondary block text-[9px] sm:text-[10px] uppercase font-semibold">Bullion</span>
                    <span className="font-serif font-bold text-ink text-xs sm:text-sm">{formatOunces(user.bullion_oz)}</span>
                  </div>

                  <div className={metricClass('votes')}>
                    <span className="text-secondary block text-[9px] sm:text-[10px] uppercase font-semibold">All Votes</span>
                    <span className="font-serif font-bold text-ink text-xs sm:text-sm">{user.total_votes}</span>
                  </div>
                </div>

                {/* Right Action Buttons */}
                <div className="flex items-center justify-end gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-rule/30 w-full lg:w-auto shrink-0">
                  {/* View collection */}
                  <button
                    onClick={() => onViewUserCollection(user.id)}
                    aria-label={'View ' + user.username + '’s collection'}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-serif font-semibold text-ink hover:text-fir bg-linen hover:bg-wash border border-rule/60 rounded-xl transition-all cursor-pointer shadow-sm"
                  >
                    <Eye className="w-3.5 h-3.5 text-pine" />
                    <span>View</span>
                  </button>

                  {/* Vote button */}
                  {!isMe && (
                    <button
                      onClick={() => handleVote(user.id)}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                        hasVoted
                          ? 'bg-rose-100/40 border-rose-500/60 text-rose-800 shadow-sm'
                          : 'bg-linen hover:bg-rose-100/30 border-rule/60 hover:border-rose-400 text-ink hover:text-rose-800'
                      }`}
                      title="Vote for this collection"
                    >
                      <Heart className={`w-3.5 h-3.5 ${hasVoted ? 'fill-rose-500 text-rose-800' : ''}`} />
                      <span>{hasVoted ? 'Voted' : 'Vote'}</span>
                    </button>
                  )}

                  {/* Friend toggle */}
                  {!isMe && (
                    <button
                      onClick={() => handleFriendAction(user)}
                      className={`p-1.5 sm:p-2 rounded-xl border transition-colors cursor-pointer ${
                        isFriend
                          ? 'bg-emerald-100/40 border-emerald-400/70 text-emerald-800'
                          : isPendingSent
                          ? 'bg-linen border-pine/60 text-pine'
                          : 'bg-linen border-rule/60 text-secondary hover:text-ink'
                      }`}
                      title={isFriend ? 'Friend Added (Click to remove)' : isPendingSent ? 'Request Pending' : 'Send Friend Request'}
                    >
                      {isFriend ? (
                        <UserCheck className="w-4 h-4" />
                      ) : isPendingSent ? (
                        <Clock className="w-4 h-4" />
                      ) : (
                        <UserPlus className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* REMOVAL CONFIRMATION MODAL */}
      {friendToRemove && (
        <div className="fixed inset-0 z-50 bg-scrim/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-paper border border-rose-400/60 rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl text-center">
            <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-800 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h4 className="text-base font-serif font-bold text-ink">
                Remove Friend?
              </h4>
              <p className="text-xs text-secondary leading-relaxed">
                Are you sure you want to remove <span className="text-pine font-bold">{friendToRemove.username}</span> from your friends list? You will need to send a new friend request to reconnect.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                onClick={() => setFriendToRemove(null)}
                disabled={isRemoving}
                className="w-full py-2 bg-linen hover:bg-wash text-ink rounded-xl text-xs font-bold border border-rule/40 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmRemove}
                disabled={isRemoving}
                className="w-full py-2 bg-rose-700 hover:bg-rose-600 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 shadow cursor-pointer"
              >
                <span>{isRemoving ? 'Removing...' : 'Yes, Remove'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
