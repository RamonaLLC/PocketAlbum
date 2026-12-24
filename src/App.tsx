import React, { useState, useEffect } from 'react';
import { User, CollectionItem } from './types.ts';
import {
  fetchUserProfile,
  fetchSeriesById,
  fetchUsers,
  toggleVote,
  removeFriend,
  fetchFriends,
  fetchFriendRequests,
  sendFriendRequest,
  respondToFriendRequest
} from './utils/api.ts';
import { CoinsExplorer } from './components/CoinsExplorer.tsx';
import { BullionSection } from './components/BullionSection.tsx';
import { ColonialsSection } from './components/ColonialsSection.tsx';
import { Leaderboards } from './components/Leaderboards.tsx';
import { ChatSection } from './components/ChatSection.tsx';
import { SignIn, type AccountConfig } from './components/SignIn';
import { ReportContent, BlockCollector } from './components/CommunitySafety';
import {AgeScreen} from './components/AgeScreen';
import { CommunityRules } from './components/CommunityRules';
import { COMMUNITY_RULES_VERSION } from '../shared/communityRules';
import { ProfileModal } from './components/ProfileModal.tsx';
import { FriendsModal } from './components/FriendsModal.tsx';
import { QuickAddCoinModal } from './components/QuickAddCoinModal.tsx';
import { RecentlyAddedSection } from './components/RecentlyAddedSection.tsx';
import { AdminHub } from './components/admin/AdminHub';
import { FacebookAutomationCenter } from './components/admin/FacebookAutomationCenter.tsx';
import { FacebookSharingModal } from './components/FacebookSharingModal.tsx';
import { NewsCenter } from './components/news/NewsCenter.tsx';
import { Coins, Shield, Compass, Heart, ArrowLeft, Award, UserPlus, UserCheck,
  Clock, Check, AlertTriangle, ShieldAlert, Eye, EyeOff } from 'lucide-react';
import { AlbumHeading, FieldGuideHeader, FieldGuideNav, ProfileStats, type Section } from './components/FieldGuide';
import { albumRoute, goToCatalog, goToSection, pushAlbumRoute, type CollectionCategory } from './albumNavigation';
import { claimAccountWelcome, WelcomeBanner } from './components/WelcomeBanner';

export default function App() {
  // Navigation tabs: 'collection' | 'leaderboards' | 'chat' | 'news'
  const [activeTab, setActiveTab] = useState<Section>(() => {
    const route = albumRoute();
    return route?.page === 'section' ? route.tab : 'collection';
  });
  const [searching, setSearching] = useState(false);

  const navigate = (section: Section) => {
    if (section === 'collection') goToCatalog(collectionCategory);
    else goToSection(section, collectionCategory);
    setCatalogVersion(v => v + 1);
    setSearching(false);
    setActiveTab(section);
    setViewingUser(null);
    setScreenHistory([]);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };


  // Collection sub-categories: 'coins' | 'bullion' | 'colonials' | 'commemoratives'
  const [collectionCategory, setCollectionCategory] = useState<CollectionCategory>(() => albumRoute()?.category ?? 'coins');
  const [catalogVersion, setCatalogVersion] = useState(0);
  const [photoMode, setPhotoMode] = useState(() => localStorage.getItem('pocketalbum.seriesView') === 'photos');
  const togglePhotoMode = () => {
    setPhotoMode(!photoMode);
    localStorage.setItem('pocketalbum.seriesView', photoMode ? 'banners' : 'photos');
  };

  // Current logged in user (persisted in localStorage or default to Devin)
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [accountConfig, setAccountConfig] = useState<AccountConfig | null>(null);
  const [accountError, setAccountError] = useState('');
  const [authReady, setAuthReady] = useState(false);
  const [pendingAgeUser,setPendingAgeUser]=useState<string|null>(null);
  const [pendingRulesUser, setPendingRulesUser] = useState<string | null>(null);
  const [welcomeUserId, setWelcomeUserId] = useState<string | null>(null);
  useEffect(() => {
    if (!currentUser?.id) return;
    let active = true;
    claimAccountWelcome(currentUser.id).then(show => {
      if (active && show) setWelcomeUserId(currentUser.id);
    }).catch(err => console.error('Welcome check failed:', err));
    return () => { active = false; };
  }, [currentUser?.id]);

  // If viewing someone else's public collection
  const [viewingUser, setViewingUser] = useState<User | null>(null);

  // Modals
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isFriendsOpen, setIsFriendsOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isAdminHubOpen,setIsAdminHubOpen]=useState(false);
  const [isFacebookAdminOpen, setIsFacebookAdminOpen] = useState(false);
  const [facebookPromptCoin, setFacebookPromptCoin] = useState<CollectionItem | null>(null);
  const [friendsCount, setFriendsCount] = useState(0);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);

  // Friend removal confirmation state from banner/profile
  const [friendConfirmModal, setFriendConfirmModal] = useState<{ id: string; username: string } | null>(null);
  const [isRemovingFriend, setIsRemovingFriend] = useState(false);

  useEffect(() => {
    if (!albumRoute()) goToCatalog('coins', undefined, true);
    function restore() {
      const route = albumRoute();
      if (!route) return;
      setCollectionCategory(route.category);
      setActiveTab(route.page === 'section' ? route.tab : 'collection');
      setViewingUser(null);
      setSearching(false);
    }
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);

  function selectCategory(category: CollectionCategory) {
    if (category === collectionCategory) {
      const route = albumRoute();
      if (route?.page === 'album') window.history.back();
      return;
    }
    goToCatalog(category);
    setCollectionCategory(category);
  }

  // Breadcrumb / Screen history tracking to always allow returning to the exact previous screen
  const [screenHistory, setScreenHistory] = useState<{
    tab: 'collection' | 'leaderboards' | 'chat' | 'news';
    category: 'coins' | 'bullion' | 'colonials' | 'commemoratives';
    viewingUserId: string | null;
    fromFriendsModal?: boolean;
    scrollY: number;
  }[]>([]);


  // Real authentication always asks the server who is signed in. Demo
  // profile switching is limited to the explicitly selected local preview.
  useEffect(() => {
    let alive = true;
    async function boot() {
      try {
        const configResponse = await fetch('/api/auth/config', { cache: 'no-store' });
        if (!configResponse.ok) throw new Error('Authentication unavailable');
        const config: AccountConfig = await configResponse.json();
        if (!alive) return;
        setAccountConfig(config);
        if (config.mode === 'preview') {
          const id = localStorage.getItem('pocket_album_user_id') || 'user_devin';
          await loadUser(id, true);
        } else if (config.mode === 'firebase') {
          localStorage.removeItem('pocket_album_user_id');
          const session = await fetch('/api/auth/me', { cache: 'no-store' });
          if (session.ok) {
            const { userId, ageEligible, communityRulesAccepted } = await session.json();
            if(!ageEligible)setPendingAgeUser(userId);
            else if (communityRulesAccepted) await loadUser(userId);
            else setPendingRulesUser(userId);
          } else if (session.status !== 401) throw new Error('Could not check session');
        } else throw new Error('Unknown authentication configuration');
      } catch {
        if (alive) setAccountError('Could not start PocketAlbum. Please refresh and try again.');
      } finally {
        if (alive) setAuthReady(true);
      }
    }
    void boot();
    return () => { alive = false; };
  }, []);

  const loadUser = async (userId: string, preview = false) => {
    const [u, fList, reqs] = await Promise.all([
      fetchUserProfile(userId), fetchFriends(userId), fetchFriendRequests(userId),
    ]);
    setCurrentUser(u);
    setFriendsCount(fList.length);
    setPendingRequestsCount(reqs.received?.length || 0);
    if (preview) localStorage.setItem('pocket_album_user_id', u.id);
  };

  const onRealSignIn = async (userId: string) => {
    const response = await fetch('/api/auth/me', {cache:'no-store'});
    if (!response.ok) throw new Error('Unable to check community rules.');
    const session = await response.json();
    if (session.userId !== userId) throw new Error('Session changed.');
    if(!session.ageEligible)setPendingAgeUser(userId);
    else if (session.communityRulesAccepted) await loadUser(userId);
    else setPendingRulesUser(userId);
  };

  const confirmExistingAge=async()=>{
    if(!pendingAgeUser)return;
    const response=await fetch('/api/auth/age-confirm',{method:'POST'});
    if(!response.ok)throw new Error('Could not confirm eligibility.');
    await onRealSignIn(pendingAgeUser);setPendingAgeUser(null);
  };

  const acceptRules = async () => {
    if (!pendingRulesUser) return;
    const response = await fetch('/api/auth/community-rules', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({accepted:true,version:COMMUNITY_RULES_VERSION}),
    });
    if (!response.ok) throw new Error('Unable to accept community rules.');
    await loadUser(pendingRulesUser);
    setPendingRulesUser(null);
  };

  const logout = async () => {
    const result = await fetch('/api/auth/logout', { method: 'POST' });
    if (!result.ok) throw new Error('Could not sign out. Try again.');
    localStorage.removeItem('pocket_album_user_id');
    window.location.reload();
  };

  const refreshSocialCounts = async () => {
    if (!currentUser) return;
    try {
      const [fList, reqs] = await Promise.all([
        fetchFriends(currentUser.id),
        fetchFriendRequests(currentUser.id),
      ]);
      setFriendsCount(fList.length);
      setPendingRequestsCount(reqs.received?.length || 0);
    } catch (err) {
      console.error('Failed to refresh social counts:', err);
    }
  };

  const handleSwitchUser = async (newUser: User) => {
    setSearching(false);
    setCurrentUser(newUser);
    setViewingUser(null);
    setScreenHistory([]);
    if (accountConfig?.mode === 'preview') localStorage.setItem('pocket_album_user_id', newUser.id);
    await loadUser(newUser.id, accountConfig?.mode === 'preview');
  };

  const handleViewOtherUser = async (targetUserId: string, options?: { fromFriendsModal?: boolean }) => {
    if (!currentUser) return;
    if (viewingUser?.id === targetUserId) return;

    setSearching(false);
    const previous = {
      tab: activeTab,
      category: collectionCategory,
      viewingUserId: viewingUser ? viewingUser.id : null,
      fromFriendsModal: options?.fromFriendsModal ?? false,
      scrollY: window.scrollY,
    };

    try {
      const profile = await fetchUserProfile(targetUserId, currentUser.id);
      setScreenHistory(prev => [...prev, previous]);
      setViewingUser(profile);
      setActiveTab('collection');
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (err) {
      console.error('Failed to fetch user collection:', err);
    }
  };

  const handleReturnToLastScreen = async () => {
    setSearching(false);
    if (screenHistory.length === 0) {
      setViewingUser(null);
      setActiveTab('collection');
      return;
    }

    const previous = screenHistory[screenHistory.length - 1];
    setScreenHistory(prev => prev.slice(0, -1));
    const restoreScroll = () => requestAnimationFrame(() => window.scrollTo({ top: previous.scrollY, behavior: 'instant' }));

    if (previous.viewingUserId) {
      // Return to previously viewed profile
      try {
        if (currentUser) {
          const profile = await fetchUserProfile(previous.viewingUserId, currentUser.id);
          setViewingUser(profile);
          setActiveTab('collection');
        }
      } catch (err) {
        console.error('Failed to restore previous user profile:', err);
        setViewingUser(null);
        setActiveTab('collection');
      }
    } else {
      // Return to previous tab/screen (leaderboards, chat, or my collection)
      setViewingUser(null);
      setActiveTab(previous.tab);
      if (previous.category) {
        setCollectionCategory(previous.category);
      }
      if (previous.fromFriendsModal) {
        setIsFriendsOpen(true);
      }
    }
    restoreScroll();
  };

  const handleVoteForViewingUser = async () => {
    if (!currentUser || !viewingUser) return;
    try {
      const res = await toggleVote(currentUser.id, viewingUser.id);
      setViewingUser(prev => prev ? {
        ...prev,
        has_voted: res.voted,
        total_votes: res.total_votes,
        weekly_votes: res.weekly_votes ?? prev.weekly_votes
      } : null);
    } catch (err) {
      console.error('Failed to vote:', err);
    }
  };

  const handleFriendClickViewingUser = async () => {
    if (!currentUser || !viewingUser) return;
    if (viewingUser.is_friend) {
      // Prompt confirmation before removing
      setFriendConfirmModal({ id: viewingUser.id, username: viewingUser.username });
    } else if (viewingUser.friend_status === 'request_received' && viewingUser.friend_request_id) {
      // Accept request
      try {
        await respondToFriendRequest(viewingUser.friend_request_id, currentUser.id, 'accept');
        setViewingUser(prev => prev ? { ...prev, is_friend: true, friend_status: 'friends' } : null);
        setFriendsCount(c => c + 1);
        setPendingRequestsCount(c => Math.max(0, c - 1));
      } catch (err) {
        console.error('Failed to accept request:', err);
      }
    } else if (viewingUser.friend_status === 'request_sent') {
      // Already sent request
      return;
    } else {
      // Send friend request
      try {
        const res = await sendFriendRequest(currentUser.id, viewingUser.id);
        if (res.status === 'accepted') {
          setViewingUser(prev => prev ? { ...prev, is_friend: true, friend_status: 'friends' } : null);
          setFriendsCount(c => c + 1);
        } else {
          setViewingUser(prev => prev ? { ...prev, friend_status: 'request_sent' } : null);
        }
      } catch (err) {
        console.error('Failed to send friend request:', err);
      }
    }
  };

  const handleConfirmRemoveFriendFromBanner = async () => {
    if (!currentUser || !friendConfirmModal) return;
    setIsRemovingFriend(true);
    try {
      await removeFriend(currentUser.id, friendConfirmModal.id);
      if (viewingUser && viewingUser.id === friendConfirmModal.id) {
        setViewingUser(prev => prev ? { ...prev, is_friend: false, friend_status: 'none' } : null);
      }
      setFriendsCount(c => Math.max(0, c - 1));
      setFriendConfirmModal(null);
    } catch (err) {
      console.error('Failed to remove friend:', err);
    } finally {
      setIsRemovingFriend(false);
    }
  };

  if(pendingAgeUser)return <AgeScreen onEligible={confirmExistingAge} onLogout={logout}/>;
  if (pendingRulesUser) return <CommunityRules onAccept={acceptRules} onLogout={logout} />;

  if (!currentUser) {
    if (authReady && accountError) return <main className="min-h-screen bg-sheet flex items-center justify-center p-4"><div role="alert">{accountError} <button className="underline" onClick={() => window.location.reload()}>Reload</button></div></main>;
    if (authReady && accountConfig?.mode === 'firebase') return <SignIn config={accountConfig.firebase} onSignedIn={onRealSignIn} />;
    return (
      <div className="min-h-screen bg-sheet flex items-center justify-center text-secondary">
        <div className="text-center">
          <div className="w-10 h-10 border-3 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold tracking-wide text-brass">Starting PocketAlbum...</p>
        </div>
      </div>
    );
  }

  // Active display user is either the viewingUser or currentUser
  const displayUser = viewingUser || currentUser;
  const isViewingSelf = !viewingUser || viewingUser.id === currentUser.id;

  return (
    <div className="guide-shell">
      <FieldGuideHeader
        user={currentUser}
        friends={friendsCount}
        pending={pendingRequestsCount}
        searching={searching}
        onSearch={() => {
          if (activeTab !== 'collection') navigate('collection');
          setActiveTab('collection');
          setSearching(!searching);
          window.scrollTo({ top: 0, behavior: 'instant' });
        }}
        onSettings={() => setIsProfileOpen(true)}
        onRefreshProfile={() => {
          fetchUserProfile(currentUser.id).then(setCurrentUser).catch(err => console.error('Profile refresh failed:', err));
        }}
        onFriends={() => setIsFriendsOpen(true)}
        onAdmin={() => accountConfig?.mode==='firebase' ? setIsAdminHubOpen(true) : setIsFacebookAdminOpen(true)}
      />
      <main className={activeTab === 'collection' ? 'guide-content' : 'guide-content secondary-page'}>
        {/* A profile opened from another screen always has a return action. */}
        {viewingUser && (
          <div className="bg-paper border border-rule/60 rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3.5 sm:gap-4 mt-5 shadow-xl shadow-ink/10 w-full max-w-full overflow-hidden">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={displayUser.profile_photo}
                alt={displayUser.username}
                referrerPolicy="no-referrer"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover border-2 border-brass shadow-md shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[10px] sm:text-xs font-serif font-semibold text-pine uppercase tracking-wider truncate">
                  Public Numismatic Registry
                </div>
                <h2 className="text-base sm:text-lg font-serif font-bold text-ink truncate">
                  Viewing {displayUser.username}'s Collection
                </h2>
                <details className="mt-1 text-sm">
                  <summary className="cursor-pointer text-pine">Collector profile</summary>
                  <p className="my-3 wrap-anywhere">{displayUser.about_me}</p>
                  <ProfileStats user={displayUser} />
                </details>
              </div>
            </div>

            {/* Action buttons: structured so NOTHING ever bleeds off-screen */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 w-full md:w-auto shrink-0">
              {!isViewingSelf && <>
              {/* Vote for this user */}
              <button
                onClick={handleVoteForViewingUser}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all border min-w-0 ${
                  displayUser.has_voted
                    ? 'bg-rose-500/20 border-rose-500 text-rose-800'
                    : 'bg-paper hover:bg-rose-100/40 border-rule/60 text-ink'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 shrink-0 ${displayUser.has_voted ? 'fill-rose-500 text-rose-800' : ''}`} />
                <span className="truncate">{displayUser.has_voted ? 'Voted' : 'Vote'} ({displayUser.total_votes || 0})</span>
              </button>

              {/* Friend action button */}
              <button
                onClick={handleFriendClickViewingUser}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all border min-w-0 ${
                  displayUser.is_friend
                    ? 'bg-emerald-100/50 border-emerald-400 text-emerald-800'
                    : displayUser.friend_status === 'request_sent'
                    ? 'bg-amber-100/50 border-amber-400 text-brass'
                    : displayUser.friend_status === 'request_received'
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-paper hover:bg-wash border-rule/60 text-ink'
                }`}
              >
                {displayUser.is_friend ? (
                  <>
                    <UserCheck className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                    <span className="truncate">Friends</span>
                  </>
                ) : displayUser.friend_status === 'request_sent' ? (
                  <>
                    <Clock className="w-3.5 h-3.5 text-pine shrink-0" />
                    <span className="truncate">Requested</span>
                  </>
                ) : displayUser.friend_status === 'request_received' ? (
                  <>
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Accept Request</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Add Friend</span>
                  </>
                )}
              </button>
              <ReportContent kind="profile" id={displayUser.id} label="Report profile" />
              <BlockCollector id={displayUser.id} username={displayUser.username} />
              </>}

              {/* Return to last screen: spans 2 columns on mobile, auto width on desktop, wrapped text */}
              <button
                onClick={handleReturnToLastScreen}
                className="col-span-2 sm:col-auto w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-bold bg-pine hover:bg-fir text-sheet flex items-center justify-center gap-1.5 shadow-md transition-all shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span className="whitespace-normal text-center">Return to Last Screen</span>
              </button>
            </div>
          </div>
        )}

        {/* View 1: Collection Dashboard (My Collection or Other User's Collection) */}
        {activeTab === 'collection' && (
          <div className={photoMode ? 'min-w-0 photo-view' : 'min-w-0'}>
            <AlbumHeading user={displayUser} />

            {/* If other user's collection is private, show private notification */}
            {!isViewingSelf && Boolean(displayUser.is_collection_private) ? (
              <div className="rounded-3xl bg-paper border border-rule/45 p-8 text-center shadow-2xl shadow-ink/10 space-y-3 my-6">
                <div className="w-14 h-14 mx-auto rounded-full bg-sheet border border-brass/50 flex items-center justify-center text-pine">
                  <ShieldAlert className="w-7 h-7" />
                </div>
                <h3 className="font-serif text-lg text-ink tracking-wide">
                  Private Numismatic Collection
                </h3>
                <p className="text-xs text-secondary max-w-md mx-auto leading-relaxed">
                  {displayUser.username} has configured their coin album and acquisitions to private. Only verified profile overview and summary statistics are visible.
                </p>
              </div>
            ) : (
              <>
                <RecentlyAddedSection
                  key={displayUser.id}
                  searching={searching}
                  onCloseSearch={() => setSearching(false)}
                  totalCount={displayUser.coins_count ?? 0}
                  onAdd={isViewingSelf ? () => setIsQuickAddOpen(true) : undefined}
                  userId={displayUser.id}
                  currentUserId={currentUser.id}
                  isCollectionPrivate={Boolean(displayUser.is_collection_private)}
                  refreshKey={displayUser.coins_count}
                  onCollectionUpdated={() => {
                    fetchUserProfile(displayUser.id, currentUser.id).then(u => {
                      if (u) {
                        if (viewingUser && viewingUser.id === u.id) {
                          setViewingUser(u);
                        } else if (currentUser.id === u.id) {
                          setCurrentUser(u);
                        }
                      }
                    }).catch(() => {});
                  }}
                />

                <section className="catalog-page">
                <div className="catalog-toolbar">
                  <header>
                    <h2>Browse albums</h2>
                    {collectionCategory === 'coins' && (
                      <button type="button" className="series-toggle" onClick={togglePhotoMode}
                        aria-label="Coin photo view" aria-pressed={photoMode}
                        title={photoMode ? 'Show series banners' : 'Show coin photos and facts'}>
                        {photoMode ? <EyeOff size={21} /> : <Eye size={21} />}
                      </button>
                    )}
                  </header>
                  <div role="group" aria-label="Collection category">
                    {([
                      ['coins', 'Coins', Coins],
                      ['bullion', 'Bullion', Shield],
                      ['colonials', 'Colonials', Compass],
                      ['commemoratives', 'Commemoratives', Award],
                    ] as const).map(([value, label, Icon]) => (
                      <button key={value} aria-pressed={collectionCategory === value}
                        onClick={() => selectCategory(value)}>
                        <Icon size={16} />{label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Render Category View */}
                {collectionCategory === 'coins' && (
                  <CoinsExplorer
                    key={'coins-' + catalogVersion}
                    category="coins"
                    layout={currentUser.album_layout}
                    refreshKey={displayUser.coins_count}
                    photoMode={photoMode}
                    viewerId={currentUser.id}
                    userId={displayUser.id}
                    isReadOnly={!isViewingSelf}
                    onCollectionUpdated={() => loadUser(currentUser.id)}
                  />
                )}

                {collectionCategory === 'bullion' && (
                  <BullionSection
                    userId={displayUser.id}
                    isReadOnly={!isViewingSelf}
                    onCollectionUpdated={() => loadUser(currentUser.id)}
                  />
                )}

                {collectionCategory === 'colonials' && (
                  <ColonialsSection
                    userId={displayUser.id}
                    isReadOnly={!isViewingSelf}
                    onCollectionUpdated={() => loadUser(currentUser.id)}
                  />
                )}

                {collectionCategory === 'commemoratives' && (
                  <CoinsExplorer
                    key={'commemoratives-' + catalogVersion}
                    category="commemoratives"
                    layout={currentUser.album_layout}
                    refreshKey={displayUser.coins_count}
                    photoMode={false}
                    viewerId={currentUser.id}
                    userId={displayUser.id}
                    isReadOnly={!isViewingSelf}
                    onCollectionUpdated={() => loadUser(currentUser.id)}
                    forceDenominationId="denom_commem"
                    categoryTitle="U.S. Commemorative Issues"
                    categorySubtitle="Official United States commemorative silver, gold, clad, and medal series albums"
                  />
                )}
                </section>
              </>
            )}
          </div>
        )}

        {/* View 2: Leaderboards */}
        {(activeTab === 'leaderboards' || screenHistory.some(screen => screen.tab === 'leaderboards')) && (
          <div hidden={activeTab !== 'leaderboards'}>
            <Leaderboards
              currentUserId={currentUser.id}
              onViewUserCollection={(targetId) => handleViewOtherUser(targetId)}
            />
          </div>
        )}

        {/* View 3: Chat */}
        {(activeTab === 'chat' || screenHistory.some(screen => screen.tab === 'chat')) && (
          <div hidden={activeTab !== 'chat'}>
            <ChatSection
              key={'chat-' + catalogVersion}
              currentUser={currentUser}
              isActive={activeTab === 'chat'}
              onViewUserCollection={(targetId) => handleViewOtherUser(targetId)}
            />
          </div>
        )}

        {/* View 4: News Center */}
        {activeTab === 'news' && (
          <NewsCenter
            currentUser={currentUser}
            onNavigateToSeries={async (seriesId) => {
              try {
                const series = await fetchSeriesById(seriesId);
                if (!series) return;
                const category = series.denomination_id === 'denom_commem' ? 'commemoratives' : 'coins';
                goToCatalog(category, series.denomination_id);
                pushAlbumRoute({ page: 'album', category, seriesId: series.id, denominationId: series.denomination_id });
                setActiveTab('collection');
                setCollectionCategory(category);
                setViewingUser(null);
                setScreenHistory([]);
              } catch (err) { console.error('Could not open series:', err); }
            }}
          />
        )}
      </main>


      <FieldGuideNav
        active={activeTab}
        onSelect={navigate}
        onAdd={isViewingSelf ? () => setIsQuickAddOpen(true) : undefined}
      />

      {/* Quick Add Coin Modal */}
      {currentUser && (
        <QuickAddCoinModal
          isOpen={isQuickAddOpen}
          onClose={() => setIsQuickAddOpen(false)}
          ownerId={currentUser.id}
          onCoinSaved={(savedCoin) => {
            loadUser(currentUser.id);
            if (savedCoin?.facebook_status === 'ask_needed') {
              setFacebookPromptCoin(savedCoin);
            }
          }}
        />
      )}

      {/* Facebook Sharing Prompt for 'Ask' user preference */}
      {facebookPromptCoin && currentUser && (
        <FacebookSharingModal
          isOpen={!!facebookPromptCoin}
          onClose={() => setFacebookPromptCoin(null)}
          coin={facebookPromptCoin}
          userId={currentUser.id}
        />
      )}

      {/* Admin Facebook Automation Center */}
      {isAdminHubOpen && currentUser && (currentUser.is_admin||currentUser.is_mod) && <AdminHub currentUser={currentUser} onClose={()=>setIsAdminHubOpen(false)} onFacebook={()=>setIsFacebookAdminOpen(true)} onNews={()=>navigate('news')} />}
      {isFacebookAdminOpen && currentUser && (
        <FacebookAutomationCenter
          isOpen={isFacebookAdminOpen}
          onClose={() => setIsFacebookAdminOpen(false)}
          adminUserId={currentUser.id}
        />
      )}

      {welcomeUserId === currentUser.id && (
        <WelcomeBanner onClose={() => setWelcomeUserId(null)} onOpenAlbum={() => {
          setWelcomeUserId(null);
          navigate('collection');
        }} />
      )}

      {/* Profile & Account Switcher Modal */}
      <ProfileModal
        key={currentUser.id}
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        currentUser={currentUser}
        onLayoutChanged={layout => setCurrentUser(user => user?.id === currentUser.id ? { ...user, album_layout: layout } : user)}
        onUserChanged={handleSwitchUser}
        preview={accountConfig?.mode === 'preview'}
        onLogout={logout}
        onOpenFacebookAdmin={() => setIsFacebookAdminOpen(true)}
        onOpenAdminHub={()=>setIsAdminHubOpen(true)}
      />

      {/* Friends & Network Modal */}
      <FriendsModal
        isOpen={isFriendsOpen}
        onClose={() => {
          setIsFriendsOpen(false);
          refreshSocialCounts();
        }}
        currentUser={currentUser}
        onViewUserCollection={(targetId) => handleViewOtherUser(targetId, { fromFriendsModal: true })}
      />

      {/* GLOBAL FRIEND REMOVAL CONFIRMATION MODAL */}
      {friendConfirmModal && (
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
                Are you sure you want to remove <span className="text-pine font-bold">{friendConfirmModal.username}</span> from your friends list? You will need to send a new friend request to reconnect.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                onClick={() => setFriendConfirmModal(null)}
                disabled={isRemovingFriend}
                className="w-full py-2 bg-paper hover:bg-wash text-ink border border-rule/50 rounded-xl text-xs font-bold transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmRemoveFriendFromBanner}
                disabled={isRemovingFriend}
                className="w-full py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 shadow"
              >
                <span>{isRemovingFriend ? 'Removing...' : 'Yes, Remove'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
