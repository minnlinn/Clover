import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import CloverWordmark from './components/CloverWordmark';
import Shell from './components/Shell';
import meadowWallpaper from './assets/clover-meadow.jpg';
import { supabase, supabaseConfigured } from './lib/supabase';
import {
  acceptInvitation,
  acceptInvitationCode,
  addGamePlayer,
  createCircle,
  deleteAppointment,
  deleteEntry,
  dismissNotification,
  inviteToCircle,
  loadAppointments,
  loadCheckIns,
  loadCircles,
  loadEntries,
  loadGameProgress,
  loadLocationShares,
  loadNotifications,
  loadProfile,
  loadReminders,
  markNotificationRead,
  recordGameWin,
  removeAvatar,
  respondToInvitation,
  resetPassword,
  saveAppointment,
  saveEntry,
  saveDiaryEntryShare,
  saveLocationShare,
  saveProfile,
  saveReminder,
  sendCircleMessage,
  sendDiaryMessage,
  setCheckIn,
  subscribeToNotifications,
  stopLocationShare,
  toggleReminder,
  updatePassword,
  uploadAvatar,
} from './services/supabaseData';
import Calendar from './pages/Calendar';
import CareCircle from './pages/CareCircle';
import CareGames from './pages/CareGames';
import Highlights from './pages/Highlights';
import { AIPreview, Auth, Capture, Diary, Groups, Home, ProfileSetup, Settings, SharedDiary, Welcome } from './pages/Pages';

const emptyProfile = { name: '', color: '#f49ab5', careView: 'simple', defaultVisibility: 'private', largeText: false, avatarPath: null };

function LoadingScreen({ message = 'Loading your Clover…' }) {
  return <div className="clover-site"><main className="route-stage"><p className="notice">{message}</p></main></div>;
}

export default function App() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const authMode = new URLSearchParams(search).get('mode');
  const callbackParams = new URLSearchParams(hash.replace(/^#/, ''));
  const isVerificationCallback = pathname === '/auth'
    && authMode !== 'update-password'
    && (callbackParams.get('type') === 'signup' || callbackParams.has('access_token') || callbackParams.has('error') || callbackParams.has('error_code') || callbackParams.has('error_description'));
  const previousPath = useRef(pathname);
  const [arrival, setArrival] = useState(0);
  const [session, setSession] = useState(null);
  const [authCallback, setAuthCallback] = useState(null);
  const [authReady, setAuthReady] = useState(!supabaseConfigured);
  const [dataReady, setDataReady] = useState(!supabaseConfigured);
  const [dataError, setDataError] = useState('');
  const [entries, setEntries] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [profile, setProfileState] = useState(emptyProfile);
  const [largeText, setLargeTextState] = useState(false);
  const [circles, setCircles] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [checkIns, setCheckIns] = useState([]);
  const [locationShares, setLocationShares] = useState([]);
  const [gameProgress, setGameProgress] = useState({ players: [], wins: [] });
  const [notifications, setNotifications] = useState([]);
  const [respondingInvitationId, setRespondingInvitationId] = useState(null);
  const signedIn = Boolean(session);
  const user = session?.user ?? null;

  useEffect(() => {
    if (!supabaseConfigured) return undefined;

    let mounted = true;
    const callbackHash = isVerificationCallback;
    const callbackDetails = new URLSearchParams(hash.replace(/^#/, ''));
    supabase.auth.getSession().then(({ data: { session: nextSession }, error }) => {
      if (!mounted) return;
      if (error) setDataError(error.message);
      setSession(nextSession);
      if (callbackHash) {
        const callbackError = callbackDetails.get('error') || callbackDetails.get('error_code');
        setAuthCallback({
          status: !error && !callbackError && nextSession ? 'verified' : 'error',
          message: callbackError === 'otp_expired'
            ? 'This verification link has expired or has already been used. Please request a new verification email.'
            : 'We could not verify your email. This link may be invalid or expired. Please request a new verification email.',
        });
        window.history.replaceState({}, document.title, `${window.location.pathname}${window.location.search}`);
      }
      setAuthReady(true);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (callbackHash && event === 'SIGNED_IN' && nextSession) setAuthCallback({ status: 'verified' });
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [hash, isVerificationCallback]);

  useEffect(() => {
    if (!isVerificationCallback) setAuthCallback(null);
  }, [isVerificationCallback]);

  useEffect(() => {
    if (!authReady || !user) {
      if (authReady) setDataReady(true);
      return;
    }

    let mounted = true;
    setDataReady(false);
    setDataError('');
    Promise.all([
      loadProfile(user),
      loadEntries(),
      loadAppointments(),
      loadCircles(),
      loadReminders(),
      loadCheckIns(),
      loadLocationShares(),
      loadGameProgress(),
      loadNotifications(),
    ]).then(([nextProfile, nextEntries, nextAppointments, nextCircles, nextReminders, nextCheckIns, nextLocations, nextGames, nextNotifications]) => {
      if (!mounted) return;
      setProfileState(nextProfile);
      setLargeTextState(nextProfile.largeText);
      setEntries(nextEntries);
      setAppointments(nextAppointments);
      setCircles(nextCircles);
      setReminders(nextReminders);
      setCheckIns(nextCheckIns);
      setLocationShares(nextLocations);
      setGameProgress(nextGames);
      setNotifications(nextNotifications);
      setDataReady(true);
    }).catch(error => {
      if (!mounted) return;
      setDataError(error.message || 'Clover could not load your data.');
      setDataReady(true);
    });

    return () => { mounted = false; };
  }, [authReady, user?.id]);

  useEffect(() => {
    if (!user) return undefined;
    return subscribeToNotifications(user.id, notification => {
      setNotifications(current => [notification, ...current.filter(item => item.id !== notification.id)].slice(0, 100));
    });
  }, [user?.id]);

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('large-text', largeText);
    return () => document.documentElement.classList.remove('large-text');
  }, [largeText]);

  useLayoutEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
    } else if (previousPath.current !== pathname && navigationType !== 'POP') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    previousPath.current = pathname;
  }, [hash, navigationType, pathname]);

  function report(error) {
    setDataError(error?.message || 'Clover could not save that change.');
    throw error;
  }

  async function authenticate({ email, password, signingUp }) {
    if (!supabaseConfigured) throw new Error('Supabase is not configured for this deployment.');
    const redirectTo = `${window.location.origin}/auth`;
    const response = signingUp
      ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } })
      : await supabase.auth.signInWithPassword({ email, password });
    if (response.error) throw response.error;
    if (signingUp && !response.data.session) return { requiresConfirmation: true };
    setArrival(current => current + 1);
    return { ok: true };
  }

  async function leaveClover() {
    const { error } = await supabase.auth.signOut();
    if (error) setDataError(error.message);
    setSession(null);
    navigate('/', { replace: true });
  }

  function updateProfile(next) {
    setProfileState(current => {
      const resolved = typeof next === 'function' ? next(current) : next;
      if (user) saveProfile(user.id, { ...resolved, largeText }).catch(error => setDataError(error.message));
      return resolved;
    });
  }

  async function saveProfileName(name) {
    const saved = await saveProfile(user.id, { ...profile, name });
    setProfileState(current => ({ ...current, ...saved }));
    return saved;
  }

  async function saveProfilePreferences(changes) {
    const saved = await saveProfile(user.id, { ...profile, ...changes });
    setProfileState(current => ({ ...current, ...saved }));
    setLargeTextState(saved.largeText);
    return saved;
  }

  function updateLargeText(next) {
    setLargeTextState(current => {
      const resolved = typeof next === 'function' ? next(current) : next;
      setProfileState(currentProfile => {
        const nextProfile = { ...currentProfile, largeText: resolved };
        if (user) saveProfile(user.id, nextProfile).catch(error => setDataError(error.message));
        return nextProfile;
      });
      return resolved;
    });
  }

  async function persistEntry(entry) {
    try {
      const saved = await saveEntry(user.id, entry);
      setEntries(current => entry.id ? current.map(item => item.id === entry.id ? saved : item) : [saved, ...current]);
      return saved;
    } catch (error) { return report(error); }
  }

  async function removeEntry(entryId) {
    try {
      await deleteEntry(entryId);
      setEntries(current => current.filter(entry => entry.id !== entryId));
    } catch (error) { report(error); }
  }

  async function persistAppointment(appointment) {
    try {
      await saveAppointment(user.id, appointment);
      setAppointments(await loadAppointments());
    } catch (error) { return report(error); }
  }

  async function removeAppointment(appointmentId) {
    try {
      await deleteAppointment(appointmentId);
      setAppointments(current => current.filter(item => item.id !== appointmentId));
    } catch (error) { report(error); }
  }

  async function persistCircle(name) {
    try { setCircles(await createCircle(user.id, name)); }
    catch (error) { return report(error); }
  }

  async function inviteMember(circleId, email) {
    try { return await inviteToCircle(circleId, email); }
    catch (error) { return report(error); }
  }

  async function joinCircle(token) {
    try {
      await acceptInvitation(token);
      setCircles(await loadCircles());
      return true;
    } catch (error) {
      setDataError(error.message || 'Could not accept this invitation.');
      return false;
    }
  }

  async function joinCircleByCode(code) {
    try {
      await acceptInvitationCode(code);
      setCircles(await loadCircles());
      return true;
    } catch (error) {
      setDataError(error.message || 'Could not accept this invitation code.');
      return false;
    }
  }

  async function markNotification(notificationId) {
    try {
      await markNotificationRead(notificationId);
      setNotifications(current => current.map(item => item.id === notificationId ? { ...item, readAt: new Date().toISOString() } : item));
    } catch (error) { setDataError(error.message); }
  }

  async function removeNotification(notificationId) {
    try {
      await dismissNotification(notificationId);
      setNotifications(current => current.filter(item => item.id !== notificationId));
    } catch (error) { setDataError(error.message); }
  }

  async function respondInvitation(notification, accept) {
    if (respondingInvitationId === notification.id) return;
    setRespondingInvitationId(notification.id);
    try {
      const circleId = await respondToInvitation(notification.payload.invitation_id, accept);
      setNotifications(current => current.map(item => item.id === notification.id ? {
        ...item,
        readAt: item.readAt || new Date().toISOString(),
        payload: { ...item.payload, circle_id: circleId || item.payload.circle_id, invitation_status: accept ? 'accepted' : 'declined' },
      } : item));
      if (accept) {
        try { setCircles(await loadCircles()); }
        catch (loadError) { setDataError(loadError.message || 'The invitation was accepted, but Clover could not refresh your circles.'); }
      }
      await markNotificationRead(notification.id);
    } catch (error) {
      setDataError(error.message || 'Could not respond to this invitation.');
    } finally {
      setRespondingInvitationId(null);
    }
  }

  async function switchAccount() {
    const pendingPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (pendingPath !== '/') window.sessionStorage.setItem('clover-pending-path', pendingPath);
    const { error } = await supabase.auth.signOut();
    if (error) {
      setDataError(error.message || 'Could not switch accounts.');
      return;
    }
    setSession(null);
    navigate('/auth', { replace: true, state: { from: pendingPath, switchAccount: true } });
  }

  async function sendMessage(circleId, body) {
    return sendCircleMessage(user.id, circleId, body);
  }

  async function shareEntryToChat(entry, circleId) {
    try {
      let currentEntry = entry;
      if (entry.visibility !== 'shared') {
        currentEntry = await saveEntry(user.id, { ...entry, visibility: 'shared', circleId });
      }
      await saveDiaryEntryShare(user.id, currentEntry.id, circleId);
      setEntries(await loadEntries());
      return await sendDiaryMessage(user.id, circleId, currentEntry.id);
    } catch (error) { return report(error); }
  }

  async function persistReminder(reminder) {
    try {
      await saveReminder(user.id, reminder);
      setReminders(await loadReminders());
    } catch (error) { report(error); }
  }

  async function completeReminder(reminder) {
    try {
      await toggleReminder(reminder);
      setReminders(await loadReminders());
    } catch (error) { report(error); }
  }

  async function updateCheckIn(circleId, place, date) {
    try {
      await setCheckIn(user.id, circleId, place, date);
      setCheckIns(await loadCheckIns());
    } catch (error) { report(error); }
  }

  async function updateLocation(circleId, position, enabled) {
    try {
      if (enabled) await saveLocationShare(user.id, circleId, position);
      else await stopLocationShare(user.id, circleId);
      setLocationShares(await loadLocationShares());
    } catch (error) { report(error); }
  }

  async function addPlayer(name) {
    try {
      const added = await addGamePlayer(user.id, name);
      setGameProgress(await loadGameProgress());
      return added;
    } catch (error) { return report(error); }
  }

  async function completeGame(win, points) {
    try {
      await recordGameWin(user.id, win, points);
      setGameProgress(await loadGameProgress());
    } catch (error) { report(error); }
  }

  async function handleAvatarUpload(file) {
    try {
      const next = await uploadAvatar(user.id, file);
      setProfileState(current => ({ ...current, avatarPath: next.path, avatarUrl: next.url }));
    } catch (error) { report(error); }
  }

  async function handleAvatarRemove() {
    try {
      await removeAvatar(user.id, profile.avatarPath);
      setProfileState(current => ({ ...current, avatarPath: null, avatarUrl: null }));
    } catch (error) { report(error); }
  }

  const circleMembers = [...new Map(circles.flatMap(circle => circle.members).map(member => [member.id, member])).values()];
  const pageData = {
    entries, appointments, profile, circles, circleMembers, reminders, checkIns, locationShares, gameProgress,
    setProfile: updateProfile, onSaveEntry: persistEntry, onDeleteEntry: removeEntry,
    onSaveAppointment: persistAppointment, onDeleteAppointment: removeAppointment,
    onCreateCircle: persistCircle, onInviteMember: inviteMember, onJoinCircle: joinCircle, onJoinCircleByCode: joinCircleByCode,
    onSaveReminder: persistReminder, onToggleReminder: completeReminder, onCheckIn: updateCheckIn,
    onUpdateLocation: updateLocation, onAddPlayer: addPlayer, onCompleteGame: completeGame,
    onAvatarUpload: handleAvatarUpload, onAvatarRemove: handleAvatarRemove,
    largeText, setLargeText: updateLargeText, onSaveName: saveProfileName, onSavePreferences: saveProfilePreferences,
    accountEmail: user?.email || '',
    notifications, onMarkNotification: markNotification, onDismissNotification: removeNotification,
    onRespondInvitation: respondInvitation, onSendMessage: sendMessage, onShareToChat: shareEntryToChat,
  };
  const theme = pathname.split('/')[1] || (signedIn ? 'home' : 'welcome');
  const showAuthCallback = isVerificationCallback || authCallback;
  const landing = pathname === '/'
    ? <Welcome supabaseConfigured={supabaseConfigured} />
    : <Navigate to="/" replace state={{ from: pathname + search + hash }} />;

  if (!authReady) return <LoadingScreen />;
  if (signedIn && !dataReady) return <LoadingScreen />;

  return (
    <div className="clover-site" data-theme={theme}>
      <div className="clover-wallpaper" aria-hidden="true"><img src={meadowWallpaper} alt="" fetchPriority="high" /></div>
      <div className="clover-content">
        {dataError && signedIn && <p className="card notice" role="alert">{dataError}</p>}
        <Routes>
          <Route path="/welcome" element={<Navigate to="/" replace />} />
          <Route path="/auth" element={signedIn && !showAuthCallback && authMode !== 'update-password' ? <Navigate to="/" replace /> : <Auth authCallback={authCallback} onAuthenticate={authenticate} onResetPassword={resetPassword} onUpdatePassword={updatePassword} supabaseConfigured={supabaseConfigured} />} />
          <Route path="/setup" element={signedIn ? <ProfileSetup {...pageData} /> : <Navigate to="/" replace />} />
          <Route path="*" element={signedIn ? (
            <Shell onLogout={leaveClover} onSwitchAccount={switchAccount} user={user} {...pageData}>
              <Routes>
                <Route path="/" element={<Home {...pageData} />} />
                <Route path="/diary" element={<Diary {...pageData} />} />
                <Route path="/groups/:circleId/diary" element={<SharedDiary {...pageData} />} />
                <Route path="/groups/:circleId/diary/:memberId" element={<SharedDiary {...pageData} />} />
                <Route path="/highlights" element={<Highlights entries={entries} />} />
                <Route path="/groups" element={<Groups {...pageData} />} />
                <Route path="/capture" element={<Capture {...pageData} />} />
                <Route path="/calendar" element={<Calendar {...pageData} />} />
                <Route path="/care" element={<CareCircle {...pageData} />} />
                <Route path="/care/games" element={<CareGames {...pageData} />} />
                <Route path="/ai-preview" element={<AIPreview {...pageData} />} />
                <Route path="/settings" element={<Settings {...pageData} />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Shell>
          ) : landing} />
        </Routes>
      </div>
      <div className="clover-arrival" key={arrival} aria-hidden="true"><CloverWordmark className="arrival-wordmark" /></div>
    </div>
  );
}
