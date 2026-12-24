import { BlockedCollectors } from './CommunitySafety';
import React, { useState } from 'react';
import { AlbumLayout, User } from '../types.ts';
import { updateUserProfile, registerUser, fetchUsers, submitAppSuggestion } from '../utils/api.ts';
import { fileToBase64 } from '../utils/photoPresets.ts';
import { X, Shield, Upload, UserPlus, ArrowRightLeft, Check, Send, Lightbulb, Loader2, Lock, Eye, Share2, Facebook, LayoutGrid, Layers } from 'lucide-react';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  onLayoutChanged: (layout: AlbumLayout) => void;
  onUserChanged: (user: User) => void;
  onOpenFacebookAdmin?: () => void;
  onOpenAdminHub?: () => void;
  preview?: boolean;
  onLogout?: () => Promise<void>;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onLayoutChanged,
  onUserChanged,
  onOpenFacebookAdmin,
  onOpenAdminHub,
  preview = false,
  onLogout,
}) => {
  const [tab, setTab] = useState<'edit' | 'switch' | 'register'>('edit');
  const layout = currentUser.album_layout ?? 'all';
  const [savingLayout, setSavingLayout] = useState(false);
  const [layoutError, setLayoutError] = useState('');

  async function changeLayout(next: AlbumLayout) {
    if (next === layout || savingLayout) return;
    setSavingLayout(true);
    setLayoutError('');
    try {
      await updateUserProfile(currentUser.id, { album_layout: next });
      onLayoutChanged(next);
    } catch {
      setLayoutError('Could not save the album layout. Please try again.');
    } finally {
      setSavingLayout(false);
    }
  }

  // Edit Profile form state
  const [username, setUsername] = useState(currentUser.username);
  const [profilePhoto, setProfilePhoto] = useState(currentUser.profile_photo);
  const [aboutMe, setAboutMe] = useState(currentUser.about_me);
  const [accountInfo, setAccountInfo] = useState(currentUser.account_info);
  const [isCollectionPrivate, setIsCollectionPrivate] = useState(Boolean(currentUser.is_collection_private));
  const [facebookSharingPref, setFacebookSharingPref] = useState<'auto' | 'ask' | 'never'>(currentUser.facebook_sharing_pref || 'auto');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Switch User state
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Register New User state
  const [newUsername, setNewUsername] = useState('');
  const [newAboutMe, setNewAboutMe] = useState('Numismatic enthusiast & variety hunter');
  const [newAccountInfo, setNewAccountInfo] = useState('New Numismatist');
  const [newPhoto, setNewPhoto] = useState('https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&auto=format&fit=crop&q=80');

  // Suggestion feature (sent to devinjjenkins90@gmail.com)
  const [suggestionText, setSuggestionText] = useState('');
  const [isSubmittingSuggestion, setIsSubmittingSuggestion] = useState(false);
  const [suggestionFeedback, setSuggestionFeedback] = useState<string | null>(null);
  const [isSuggestionOpen, setIsSuggestionOpen] = useState(false);

  const handleSubmitSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestionText.trim()) return;
    setIsSubmittingSuggestion(true);
    setSuggestionFeedback(null);
    try {
      const res = await submitAppSuggestion(currentUser.id, suggestionText.trim());
      setSuggestionFeedback('Your suggestion was submitted to the PocketAlbum Admin Hub. Thank you.');
      setSuggestionText('');
      if (res.mailto_link) {
        window.location.href = res.mailto_link;
      }
    } catch (err: any) {
      setSuggestionFeedback(err.message || 'Failed to submit suggestion.');
    } finally {
      setIsSubmittingSuggestion(false);
    }
  };

  if (!isOpen) return null;

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const updated = await updateUserProfile(currentUser.id, {
        username: username.trim(),
        profile_photo: profilePhoto,
        about_me: aboutMe.trim(),
        account_info: accountInfo.trim(),
        is_collection_private: isCollectionPrivate ? 1 : 0,
        facebook_sharing_pref: facebookSharingPref,
      });
      onUserChanged(updated);
      setSuccessMsg('Profile updated successfully!');
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 1000);
    } catch (err: any) {
      setError(err.message || 'Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim()) {
      setError('Username is required');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const created = await registerUser({
        username: newUsername.trim(),
        about_me: newAboutMe.trim(),
        account_info: newAccountInfo.trim(),
        profile_photo: newPhoto,
      });
      onUserChanged(created);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to register account');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoadUsersForSwitch = async () => {
    setLoadingUsers(true);
    try {
      const users = await fetchUsers();
      setAllUsers(users);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingUsers(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>, isNew = false) => {
    if (!e.target.files || e.target.files.length === 0) return;
    try {
      const base64 = await fileToBase64(e.target.files[0]);
      if (isNew) {
        setNewPhoto(base64);
      } else {
        setProfilePhoto(base64);
      }
    } catch (err: any) {
      setError('Error reading photo: ' + err.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/55 backdrop-blur-sm p-4 overflow-y-auto">
      <div role="dialog" aria-modal="true" aria-label="Account settings" className="bg-paper border border-rule/70 rounded-3xl max-w-lg w-full shadow-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-paper border-b border-rule/40 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-pine" />
            <h3 className="text-lg font-serif font-bold text-ink">Account settings</h3>
          </div>
          <button
            onClick={onClose} aria-label="Close settings"
            className="text-secondary hover:text-ink p-1.5 rounded-lg cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Navigation Tabs */}
        <div className="flex border-b border-rule/30 bg-sheet p-1.5 gap-1 text-xs font-serif font-semibold">
          <button
            onClick={() => setTab('edit')}
            className={`flex-1 py-2 rounded-xl transition-all cursor-pointer ${
              tab === 'edit'
                ? 'bg-pine text-sheet font-bold shadow'
                : 'text-secondary hover:text-ink'
            }`}
          >
            Edit Profile
          </button>
          {preview && <button
            onClick={() => {
              setTab('switch');
              handleLoadUsersForSwitch();
            }}
            className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'switch'
                ? 'bg-pine text-sheet font-bold shadow'
                : 'text-secondary hover:text-ink'
            }`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            Switch User
          </button>}
          {preview && <button
            onClick={() => setTab('register')}
            className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'register'
                ? 'bg-pine text-sheet font-bold shadow'
                : 'text-secondary hover:text-ink'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            New Account
          </button>}
          {!preview && <button className="flex-1 py-2 rounded-xl text-secondary hover:text-ink"
            onClick={() => onLogout?.().catch(err => setError(err.message))}>Sign out</button>}
        </div>

        {!preview && <div className="px-6 py-3 border-b border-rule/30 text-sm">
          <a href="/privacy" className="text-pine underline font-semibold mr-5">Privacy notice</a>
          <a href="/community-rules" className="text-brass underline font-semibold mr-5">Community rules</a>
          <a href="/account-deletion" className="text-red-800 underline font-semibold">Delete account and data</a>
          <a className="block mt-2 underline text-pine" href="/child-safety">Safety and reporting contact</a>
          <a className="block mt-2 underline text-pine" href="/licenses/README.txt" target="_blank" rel="noreferrer">Image credits and licenses</a>
          <BlockedCollectors />
        </div>}
        {error && (
          <div className="mx-6 mt-4 p-3 bg-red-100/60 border border-red-400 rounded-xl text-xs text-red-800">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="mx-6 mt-4 p-3 bg-emerald-100/60 border border-emerald-400 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
            <Check className="w-4 h-4" /> {successMsg}
          </div>
        )}

        {/* Tab 1: Edit Profile */}
        {tab === 'edit' && (
          <section className="mx-5 pt-5 pb-4 border-b border-rule/40" aria-labelledby="album-layout-title">
            <div className="flex items-center justify-between mb-2">
              <h4 id="album-layout-title" className="font-serif font-bold text-ink text-lg">Album layout</h4>
              <span className="text-xs text-secondary" role="status">{savingLayout ? 'Saving…' : 'Saves automatically'}</span>
            </div>
            <div className="album-modes" role="group" aria-label="Album layout">
              <button type="button" aria-pressed={layout === 'all'} disabled={savingLayout || isSaving}
                onClick={() => changeLayout('all')}><LayoutGrid size={16} />Show All Album</button>
              <button type="button" aria-pressed={layout !== 'all'} disabled={savingLayout || isSaving}
                onClick={() => changeLayout(layout === 'all' ? 'series' : layout)}><Layers size={16} />Stack Album</button>
            </div>
            {layout !== 'all' && (
              <label className="flex items-center gap-3 mt-3 text-sm text-ink font-semibold">
                Stack by
                <select className="min-w-0 flex-1 rounded-xl border border-rule/70 bg-sheet p-2 text-sm text-ink"
                  value={layout} disabled={savingLayout || isSaving}
                  onChange={e => changeLayout(e.target.value as AlbumLayout)}>
                  <option value="series">All years in the series</option>
                  <option value="stack">Same date and mint</option>
                </select>
              </label>
            )}
            <p className="text-xs text-secondary leading-relaxed mt-2">
              {layout === 'all' ? 'Each coin has its own slot, including copies of the same date.'
                : layout === 'series' ? 'One stack holds every year. Open it to browse coins from oldest to newest.'
                : 'Copies share a slot. Open a stack to see each coin and its grade.'}
            </p>
            {layoutError && <p role="alert" className="text-xs mt-2 text-red-800">{layoutError}</p>}
          </section>
        )}
        {tab === 'edit' && (
          <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
            {/* Avatar picker */}
            <div className="flex items-center gap-4">
              <img
                src={profilePhoto}
                alt={username}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover border-2 border-pine shadow-md"
              />
              <div className="space-y-1">
                <label className="text-xs font-serif font-semibold text-ink block">Avatar Photo</label>
                <div className="flex items-center gap-2">
                  <label className="px-3 py-1.5 text-xs font-serif font-semibold bg-paper hover:bg-wash text-ink rounded-xl border border-rule/60 cursor-pointer flex items-center gap-1.5 transition-colors">
                    <Upload className="w-3.5 h-3.5 text-pine" />
                    Upload Image
                    <input
                      type="file"
                      accept="image/*"
                      onChange={e => handlePhotoUpload(e, false)}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setProfilePhoto('https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&auto=format&fit=crop&q=80')}
                    className="px-2.5 py-1.5 text-xs text-secondary hover:text-ink cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-serif font-semibold text-ink mb-1">
                Username (Must be unique)
              </label>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                required
                className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink focus:outline-none focus:border-pine"
              />
            </div>

            <div>
              <label className="block text-xs font-serif font-semibold text-ink mb-1">
                Account Status / Title
              </label>
              <input
                type="text"
                value={accountInfo}
                onChange={e => setAccountInfo(e.target.value)}
                placeholder="e.g. Master Numismatist, Copper Specialist"
                className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink placeholder-secondary/50 focus:outline-none focus:border-pine"
              />
            </div>

            <div>
              <label className="block text-xs font-serif font-semibold text-ink mb-1">
                About Me / Bio
              </label>
              <textarea
                value={aboutMe}
                onChange={e => setAboutMe(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink placeholder-secondary/50 focus:outline-none focus:border-pine resize-none"
              />
            </div>

            {/* Collection Privacy Setting */}
            <div className="p-3 bg-sheet border border-rule/40 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-lg ${isCollectionPrivate ? 'bg-pine/10 text-pine' : 'bg-linen text-secondary'}`}>
                  {isCollectionPrivate ? <Lock className="w-4 h-4" /> : <Eye className="w-4 h-4 text-secondary" />}
                </div>
                <div>
                  <div className="text-xs font-serif font-bold text-ink">Collection Privacy</div>
                  <div className="text-[10px] text-secondary">
                    {isCollectionPrivate
                      ? 'Private — Only you can see your coins & recent additions'
                      : 'Public — Visible to visiting friends and collectors'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCollectionPrivate(!isCollectionPrivate)}
                className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors cursor-pointer ${
                  isCollectionPrivate ? 'bg-pine' : 'bg-wash'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-sheet transition-transform ${
                    isCollectionPrivate ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Facebook Sharing Preference */}
            <div className="p-3.5 bg-sheet border border-rule/40 rounded-xl space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-blue-700/20 border border-blue-400/40 text-blue-700">
                  <Share2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-serif font-bold text-ink">Facebook Sharing Preference</div>
                  <div className="text-[10px] text-secondary">
                    Connected Facebook Page
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                  facebookSharingPref === 'auto'
                    ? 'bg-linen border-pine text-ink'
                    : 'bg-sheet border-rule/40 text-secondary hover:border-rule'
                }`}>
                  <input
                    type="radio"
                    name="facebook_sharing_pref"
                    value="auto"
                    checked={facebookSharingPref === 'auto'}
                    onChange={() => setFacebookSharingPref('auto')}
                    className="mt-0.5 accent-pine"
                  />
                  <div>
                    <div className="text-xs font-bold text-ink">Allow public highlights</div>
                    <div className="text-[10px] text-secondary leading-relaxed">
                      Include my first coin welcome, daily coin wins and weekly rankings.
                    </div>
                  </div>
                </label>

                <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                  facebookSharingPref === 'ask'
                    ? 'bg-linen border-pine text-ink'
                    : 'bg-sheet border-rule/40 text-secondary hover:border-rule'
                }`}>
                  <input
                    type="radio"
                    name="facebook_sharing_pref"
                    value="ask"
                    checked={facebookSharingPref === 'ask'}
                    onChange={() => setFacebookSharingPref('ask')}
                    className="mt-0.5 accent-pine"
                  />
                  <div>
                    <div className="text-xs font-bold text-ink">Ask before a welcome</div>
                    <div className="text-[10px] text-secondary leading-relaxed">
                      Ask before my first coin welcome. Exclude me from Facebook rankings and daily wins.
                    </div>
                  </div>
                </label>

                <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                  facebookSharingPref === 'never'
                    ? 'bg-linen border-red-400/80 text-ink'
                    : 'bg-sheet border-rule/40 text-secondary hover:border-rule'
                }`}>
                  <input
                    type="radio"
                    name="facebook_sharing_pref"
                    value="never"
                    checked={facebookSharingPref === 'never'}
                    onChange={() => setFacebookSharingPref('never')}
                    className="mt-0.5 accent-red-500"
                  />
                  <div>
                    <div className="text-xs font-bold text-red-800">Never Post My Coins</div>
                    <div className="text-[10px] text-secondary leading-relaxed">
                      Strict privacy: never publish your username, coins, or albums to Facebook.
                    </div>
                  </div>
                </label>
              </div>

              {!preview && Boolean(currentUser.is_admin || currentUser.is_mod) && onOpenAdminHub && <div className="pt-2 border-t border-rule/30">
                <button type="button" className="w-full py-3 px-3 rounded-xl bg-pine text-sheet font-semibold flex items-center justify-center gap-2" onClick={()=>{onClose();onOpenAdminHub();}}><Shield size={18}/>Open Admin Hub</button>
              </div>}
              {Boolean(currentUser.is_admin) && onOpenFacebookAdmin && (
                <div className="pt-2 border-t border-rule/30">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFacebookAdmin();
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-blue-700/15 hover:bg-blue-700/25 border border-blue-400/50 text-blue-900 hover:text-fir text-xs font-serif font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Facebook className="w-3.5 h-3.5 text-blue-700" />
                    <span>Admin: Manage Facebook Automation</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-rule/30">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-secondary hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving || savingLayout}
                className="px-5 py-2 text-xs font-serif font-bold text-sheet bg-pine hover:bg-fir rounded-xl shadow border border-fir/70 cursor-pointer transition-all"
              >
                {isSaving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        )}

        {/* Tab 2: Switch User */}
        {preview && tab === 'switch' && (
          <div className="p-6 space-y-3">
            <p className="text-xs text-secondary">
              Select an account below to log into their collection:
            </p>
            {loadingUsers ? (
              <div className="py-8 text-center text-xs text-secondary">Loading collectors...</div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {allUsers.map(u => {
                  const isCurrent = u.id === currentUser.id;
                  return (
                    <div
                      key={u.id}
                      onClick={() => {
                        onUserChanged(u);
                        onClose();
                      }}
                      className={`flex items-center justify-between p-3 rounded-2xl border cursor-pointer transition-all ${
                        isCurrent
                          ? 'bg-linen border-pine text-fir'
                          : 'bg-sheet border-rule/40 hover:border-rule hover:bg-wash text-ink'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={u.profile_photo}
                          alt={u.username}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover border border-rule/60"
                        />
                        <div>
                          <div className="text-sm font-serif font-bold text-ink flex items-center gap-2">
                            {u.username}
                            {isCurrent && (
                              <span className="text-[10px] font-bold bg-pine text-sheet px-1.5 rounded">
                                ACTIVE
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-secondary truncate max-w-[200px]">
                            {u.account_info || 'Collector'}
                          </div>
                        </div>
                      </div>

                      <div className="text-right text-xs text-secondary">
                        <div>{u.coins_count || 0} Coins</div>
                        <div className="text-pine font-semibold">{u.total_votes || 0} Votes</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Register New Account */}
        {preview && tab === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-serif font-semibold text-ink mb-1">
                Choose Unique Username *
              </label>
              <input
                type="text"
                value={newUsername}
                onChange={e => setNewUsername(e.target.value)}
                placeholder="e.g. CopperKing, CarsonCityHunter"
                required
                className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink placeholder-secondary/50 focus:outline-none focus:border-pine"
              />
            </div>

            <div>
              <label className="block text-xs font-serif font-semibold text-ink mb-1">
                Account Title
              </label>
              <input
                type="text"
                value={newAccountInfo}
                onChange={e => setNewAccountInfo(e.target.value)}
                placeholder="e.g. Early American Copper Collector"
                className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink placeholder-secondary/50 focus:outline-none focus:border-pine"
              />
            </div>

            <div>
              <label className="block text-xs font-serif font-semibold text-ink mb-1">
                About Me Bio
              </label>
              <textarea
                value={newAboutMe}
                onChange={e => setNewAboutMe(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink placeholder-secondary/50 focus:outline-none focus:border-pine resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-rule/30">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-secondary hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2 text-xs font-serif font-bold text-sheet bg-pine hover:bg-fir rounded-xl shadow border border-fir/70 cursor-pointer transition-all"
              >
                {isSaving ? 'Creating...' : 'Create Account & Log In'}
              </button>
            </div>
          </form>
        )}

        {/* App Suggestion Section at the Very Bottom of Settings */}
        <div className="p-4 sm:p-5 border-t border-rule/40 bg-sheet">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-pine/10 border border-pine/40 flex items-center justify-center text-pine">
                <Lightbulb className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-serif font-bold text-ink flex items-center gap-1.5">
                  App Suggestion & Feedback
                  <span className="text-[10px] font-sans font-normal text-pine">devinjjenkins90@gmail.com</span>
                </h4>
                <p className="text-[10px] text-secondary">Have an idea to improve Coin Collector? Send up to 1,000 characters.</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsSuggestionOpen(!isSuggestionOpen)}
              className="px-3 py-1.5 bg-linen hover:bg-wash text-ink text-xs font-serif font-semibold rounded-xl border border-rule/60 transition-colors cursor-pointer"
            >
              {isSuggestionOpen ? 'Close' : 'Add Suggestion'}
            </button>
          </div>

          {isSuggestionOpen && (
            <form onSubmit={handleSubmitSuggestion} className="mt-3 space-y-2">
              {suggestionFeedback && (
                <div className={`p-2.5 rounded-xl text-xs ${
                  suggestionFeedback.includes('Thank you') || suggestionFeedback.includes('submitted')
                    ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-800'
                    : 'bg-rose-500/10 border border-rose-500/30 text-rose-800'
                }`}>
                  {suggestionFeedback}
                </div>
              )}

              <div className="relative">
                <textarea
                  value={suggestionText}
                  onChange={e => setSuggestionText(e.target.value)}
                  maxLength={1000}
                  rows={3}
                  placeholder="Type your suggestion here (e.g., new coin series to support, grading tracker enhancements, chat moderation tips)..."
                  className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-xs text-ink placeholder-secondary/50 focus:outline-none focus:border-pine resize-none pr-16"
                />
                <div className="absolute bottom-2 right-2.5 text-[11px] text-secondary pointer-events-none">
                  {suggestionText.length}/1000
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[10px] text-secondary flex items-center gap-1">
                  <Send className="w-3 h-3 text-pine" />
                  Sends directly to devinjjenkins90@gmail.com
                </span>

                <button
                  type="submit"
                  disabled={isSubmittingSuggestion || !suggestionText.trim()}
                  className="px-4 py-1.5 bg-pine hover:bg-fir text-sheet text-xs font-serif font-bold rounded-xl shadow border border-fir/70 disabled:opacity-50 flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  {isSubmittingSuggestion ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="w-3 h-3" />
                      Submit Suggestion
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
