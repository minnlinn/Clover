import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, BookOpen, Check, CheckCircle2, ChevronRight, CircleAlert, Clock, Edit3, Heart, Lock, MailCheck, MessageCircle, Pencil, Plus, Share2, Trash2, Users, Volume2,
} from 'lucide-react';
import CloverWordmark from '../components/CloverWordmark';
import InkDrawing from '../components/InkDrawing';
import ProfilePhoto from '../components/ProfilePhoto';
import { resizePhoto } from '../data/photo';
import LeafGroup, { Flowerpot, MemberLeaf } from '../components/LeafGroup';
import { getMomentKind } from '../data/journal';
import { leafColour, leafPalette } from '../data/leafColours';

const Card = ({ children, className = '', id }) => <section className={`card ${className}`} id={id}>{children}</section>;
const fmt = date => date ? new Date(`${date}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';

export function Welcome({ supabaseConfigured }) {
  const { state } = useLocation();
  return (
    <main className="welcome route-stage">
      <div className="welcome-copy">
        <h1 className="welcome-wordmark"><CloverWordmark /></h1>
        <p className="tagline">Every Leaf Has a Story.</p>
        <small>{supabaseConfigured ? 'Your private space for the moments that matter.' : 'Clover needs its Supabase connection before you can continue.'}</small>
        <nav className="welcome-actions" aria-label="Account">
          <Link className="welcome-login" to="/auth" state={state}>Log in</Link>
          <Link className="primary" to="/auth?mode=signup" state={state}>Sign up</Link>
        </nav>
      </div>
    </main>
  );
}

export function Auth({ authCallback, onAuthenticate, onResetPassword, onUpdatePassword, supabaseConfigured }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [searchParams] = useSearchParams();
  const mode = searchParams.get('mode') || 'login';
  const signingUp = mode === 'signup';
  const resetting = mode === 'reset';
  const updating = mode === 'update-password';
  const returnPath = typeof state?.from === 'string' && /^\/(?![/\\])/.test(state.from) ? state.from : '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [signupConfirmationEmail, setSignupConfirmationEmail] = useState('');
  const pendingPath = typeof window !== 'undefined' ? window.sessionStorage.getItem('clover-pending-path') : null;
  const continuePath = pendingPath || returnPath;

  async function submit(event) {
    event.preventDefault();
    setError('');
    setStatus('');
    if (returnPath !== '/') window.sessionStorage.setItem('clover-pending-path', returnPath);
    if (!supabaseConfigured) {
      setError('Supabase is not configured for this deployment. Add the Vercel environment variables and redeploy.');
      return;
    }
    if (updating && password !== confirmation) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      if (resetting) {
        await onResetPassword(email);
        setStatus('Check your email for a password reset link.');
      } else if (updating) {
        await onUpdatePassword(password);
        setStatus('Your password was updated. You can continue into Clover.');
      } else {
        const result = await onAuthenticate({ email, password, signingUp });
        if (result?.requiresConfirmation) {
          setSignupConfirmationEmail(email);
          return;
        }
        navigate(signingUp ? '/setup' : (window.sessionStorage.getItem('clover-pending-path') || returnPath), { replace: true, state: signingUp ? { from: returnPath } : undefined });
      }
    } catch (authError) {
      setError(authError.message || 'We could not complete that request. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (authCallback?.status === 'verified' || authCallback?.status === 'error') {
    const verified = authCallback.status === 'verified';
    return <main className="auth-page auth-entry route-stage">
      <Link className="brand" aria-label="Clover home" to="/" state={state}><CloverWordmark /></Link>
      <section className="card auth-result-card" role={verified ? 'status' : 'alert'}>
        <div className={`auth-result-icon ${verified ? 'success' : 'error'}`} aria-hidden="true">
          {verified ? <CheckCircle2 size={34} /> : <CircleAlert size={34} />}
        </div>
        <p className="eyebrow">CLOVER ACCOUNT</p>
        <h1>{verified ? 'Email Verified Successfully!' : 'Email Verification Unsuccessful'}</h1>
        <p>{verified ? 'Your email address is confirmed and your Clover account is ready.' : authCallback.message}</p>
        {verified
          ? <button className="primary" type="button" onClick={() => { window.sessionStorage.removeItem('clover-pending-path'); navigate(continuePath, { replace: true }); }}>Continue to Clover</button>
          : <button className="primary" type="button" onClick={() => navigate('/auth', { replace: true })}>Return to Log in</button>}
      </section>
    </main>;
  }

  const heading = updating ? 'Set a new password' : resetting ? 'Reset your password' : signingUp ? 'Sign up' : 'Log in';
  return (
    <main className="auth-page auth-entry route-stage">
      <Link className="brand" aria-label="Clover home" to="/" state={state}><CloverWordmark /></Link>
      <form className="card auth-form-card" onSubmit={submit} autoComplete="off">
        <div className="auth-intro"><h1>Our Space, Our Story</h1><h2>{heading}</h2></div>
        {!updating && <label>Email<input value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" type="email" required /></label>}
        {!resetting && <label>Password<input value={password} onChange={event => setPassword(event.target.value)} placeholder="••••••••" type="password" minLength={6} required /></label>}
        {updating && <label>Confirm password<input value={confirmation} onChange={event => setConfirmation(event.target.value)} placeholder="••••••••" type="password" minLength={6} required /></label>}
        <button className="primary" type="submit" disabled={busy || !supabaseConfigured}>
          {busy ? 'Please wait…' : resetting ? 'Send reset link' : updating ? 'Update password' : signingUp ? 'Create account' : 'Log in'}
        </button>
        {!updating && !resetting && <>
          <Link className="text-btn auth-switch" state={state} to={signingUp ? '/auth' : '/auth?mode=signup'}>
            {signingUp ? 'Already have an account? Log in' : 'New here? Create an account'}
          </Link>
          {!signingUp && <Link className="text-btn auth-switch" to="/auth?mode=reset">Forgot your password?</Link>}
        </>}
        {(resetting || updating) && <Link className="text-btn auth-switch" to="/auth">Back to log in</Link>}
        {error && <p className="notice" role="alert">{error}</p>}
        {status && <p className="notice" role="status">{status}</p>}
        {!supabaseConfigured && <p className="notice">Authentication is unavailable until the Supabase environment variables are configured.</p>}
      </form>
      {signupConfirmationEmail && <div className="auth-modal-backdrop" role="presentation">
        <section className="auth-confirmation-modal" role="dialog" aria-modal="true" aria-labelledby="email-confirmation-title">
          <div className="auth-success-icon" aria-hidden="true"><MailCheck size={36} /></div>
          <p className="eyebrow">A LITTLE CLOVER NOTE</p>
          <h2 id="email-confirmation-title">Check Your Email!</h2>
          <p>We've sent a verification link to your email address. Please check your inbox and click the link to activate your Clover account.</p>
          <p className="auth-confirmation-email">{signupConfirmationEmail}</p>
          <button className="primary" type="button" onClick={() => { setSignupConfirmationEmail(''); navigate('/auth', { replace: true, state: { from: returnPath } }); }}>OK</button>
        </section>
      </div>}
    </main>
  );
}

function LeafColourPicker({ colour, onSelect }) {
  const selected = leafColour(colour).value;
  return <div className="swatches" role="group" aria-label="Leaf colour">
    {leafPalette.map(option => <button type="button" key={option.value} aria-label={option.label} title={option.label}
      aria-pressed={selected === option.value} className={selected === option.value ? 'selected' : ''}
      style={{ background: option.value }} onClick={() => onSelect(option.value)} />)}
  </div>;
}

export function ProfileSetup({ profile, setProfile }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  return <div className="auth-page route-stage"><Card>
    <p className="eyebrow">YOUR PERSONAL LEAF</p><h1>Make it yours</h1>
    <label>Your name<input value={profile.name} onChange={event => setProfile({ ...profile, name: event.target.value })} /></label>
    <p>Choose a colour for your leaf</p><LeafColourPicker colour={profile.color} onSelect={color => setProfile({ ...profile, color })} />
    <div className="profile-preview"><MemberLeaf name={profile.name} color={profile.color} showInitial={false} className="profile-leaf" />{profile.name || 'Your name'}</div>
    <button type="button" className="primary" onClick={() => { const nextPath = state?.from || window.sessionStorage.getItem('clover-pending-path') || '/'; window.sessionStorage.removeItem('clover-pending-path'); navigate(nextPath, { replace: true }); }}>Enter Clover</button>
  </Card></div>;
}

const quickActions = [
  { kind: 'photo', label: 'Photo', to: '/capture' },
  { kind: 'voice', label: 'Voice note', to: '/capture' },
  { kind: 'write', label: 'Write', to: '/diary' },
];

export function Home({ entries, appointments, profile, circles }) {
  const navigate = useNavigate();
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const openSharedDiary = (circleId, member) => navigate(`/groups/${circleId}/diary/${member.id}`);
  return <div className="home-spread">
    <section className="greeting"><div className="greeting-copy"><p className="eyebrow">{today}</p><h1>Hello, {profile.name}</h1><p>What would you like to remember today?</p></div><div className="greeting-art"><InkDrawing name="stillLife" /></div></section>
    <div className="home-actions"><div className="quick-row">{quickActions.map(({ kind, label, to }) => <Link className={`quick-action quick-action--${kind}`} key={kind} to={to}><InkDrawing name={kind === 'write' ? 'text' : kind} /><span>{label}</span></Link>)}</div>
      <Link className="highlights-teaser" to="/highlights"><InkDrawing name="letter" /><span><strong>This week’s highlights</strong><small>See what your family shared.</small></span><ChevronRight size={20} aria-hidden="true" /></Link></div>
    <section className="home-clovers" aria-labelledby="home-clovers-title"><h2 id="home-clovers-title">Your Clovers</h2><div className="group-scroll">
      {circles.map(circle => <Card key={circle.id} className="group-card"><LeafGroup members={circle.members} interactive onMemberSelect={member => openSharedDiary(circle.id, member)} /><h3>{circle.name}</h3><p>{circle.subtitle || `${circle.members.length} member${circle.members.length === 1 ? '' : 's'}`}</p><button className="text-btn" onClick={() => navigate('/groups')}>Open shared diary</button></Card>)}
      {!circles.length && <Card className="empty"><Users /><h3>Create your first Clover</h3><p>Invite the people who share your everyday.</p><button className="primary" onClick={() => navigate('/groups')}>Create a circle</button></Card>}
    </div></section>
    <section className="home-moments" aria-labelledby="home-moments-title"><div className="section-title"><h2 id="home-moments-title">Recent moments</h2><button onClick={() => navigate('/diary')}>View all</button></div><div className="moment-grid">
      {entries.slice(0, 3).map(entry => <Card key={entry.id} className="moment"><InkDrawing name={getMomentKind(entry)} className="entry-illustration" /><small>{fmt(entry.date)}</small><h3>{entry.title}</h3><p>{entry.caption}</p></Card>)}
      {!entries.length && <Card className="empty"><BookOpen /><h3>Your diary is waiting</h3><p>Capture a little part of your day.</p></Card>}
    </div></section>
    <section className="home-schedule" aria-labelledby="home-schedule-title"><div className="section-title"><h2 id="home-schedule-title">Coming up</h2><button onClick={() => navigate('/calendar')}>Calendar</button></div>
      {appointments.slice(0, 2).map(appointment => <Card key={appointment.id} className="appointment"><Clock /><div><b>{appointment.title}</b>{appointment.forName && <p>For {appointment.forName}</p>}<p>{fmt(appointment.date)} · {appointment.time}</p></div></Card>)}
      {!appointments.length && <p className="soft-copy">No upcoming appointments.</p>}
    </section>
  </div>;
}

function EntryForm({ entry, circles, onSave, onCancel }) {
  const [draft, setDraft] = useState({ ...entry, circleId: entry.circleId || '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  function change(event) { const { name, value } = event.target; setDraft(current => ({ ...current, [name]: value })); }
  async function submit() { if (!draft.title.trim()) return; setBusy(true); setError(''); try { await onSave({ ...draft, title: draft.title.trim() }); onCancel(); } catch (saveError) { setError(saveError.message || 'Could not save this moment.'); } finally { setBusy(false); } }
  return <Card className="form-card"><h2>{entry.id ? 'Edit moment' : 'New moment'}</h2>
    <label>Title<input name="title" value={draft.title} onChange={change} autoFocus /></label>
    <label>Caption<textarea name="caption" value={draft.caption} onChange={change} /></label>
    <label>Date<input type="date" name="date" value={draft.date} onChange={change} /></label>
    <div className="filters"><button type="button" className={draft.visibility === 'private' ? 'active' : ''} onClick={() => setDraft({ ...draft, visibility: 'private' })}><Lock size={14} /> Private</button><button type="button" className={draft.visibility === 'shared' ? 'active' : ''} onClick={() => setDraft({ ...draft, visibility: 'shared' })}><Share2 size={14} /> Shared</button></div>
    {draft.visibility === 'shared' && <label>Share with circle<select name="circleId" value={draft.circleId} onChange={change} required><option value="">Choose a circle</option>{circles.map(circle => <option key={circle.id} value={circle.id}>{circle.name}</option>)}</select></label>}
    <div className="form-actions"><button type="button" onClick={onCancel}>Cancel</button><button className="primary" type="button" disabled={busy || !draft.title.trim() || (draft.visibility === 'shared' && !draft.circleId)} onClick={submit}>{busy ? 'Saving…' : 'Save moment'}</button></div>{error && <p className="notice" role="alert">{error}</p>}
  </Card>;
}

function ShareDiaryDialog({ entry, circles, onCancel, onShare }) {
  const [circleId, setCircleId] = useState(entry.circleId || circles[0]?.id || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selectedCircle = circles.find(circle => circle.id === circleId);
  const alreadyShared = Boolean(entry.circleIds?.includes(circleId));
  const changesVisibility = entry.visibility !== 'shared';

  async function submit(event) {
    event.preventDefault();
    if (!selectedCircle) return;
    setBusy(true); setError('');
    try { await onShare(entry, selectedCircle.id); }
    catch (shareError) { setError(shareError.message || 'Could not share this memory in chat.'); }
    finally { setBusy(false); }
  }

  return <div className="auth-modal-backdrop" role="presentation"><section className="auth-confirmation-modal share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-diary-title"><div className="auth-success-icon" aria-hidden="true"><MessageCircle size={32} /></div><p className="eyebrow">CLOVER CHAT</p><h2 id="share-diary-title">Share this memory</h2><p>Choose a Clover conversation for <b>{entry.title}</b>.</p>{circles.length ? <form onSubmit={submit}><label>Select a Clover<select value={circleId} onChange={event => setCircleId(event.target.value)}>{circles.map(circle => <option key={circle.id} value={circle.id}>{circle.name}</option>)}</select></label>{changesVisibility && <p className="share-dialog-warning">This memory is private. Confirming will make it visible to the selected Clover.</p>}{!changesVisibility && !alreadyShared && <p className="share-dialog-warning">This memory will also be shared with the selected Clover.</p>}{alreadyShared && <p className="share-dialog-note">This memory is already shared with this Clover. We’ll send a linked preview to chat.</p>}{error && <p className="notice" role="alert">{error}</p>}<div className="form-actions"><button type="button" onClick={onCancel}>Cancel</button><button className="primary" type="submit" disabled={busy || !selectedCircle}>{busy ? 'Sharing…' : 'Share to Chat'}</button></div></form> : <><p className="notice">Join a Clover before sharing a memory in chat.</p><button className="primary" type="button" onClick={onCancel}>Done</button></>}</section></div>;
}

export function Diary({ entries, circles, profile, onSaveEntry, onDeleteEntry, onShareToChat }) {
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState(null);
  const [sharing, setSharing] = useState(null);
  const [error, setError] = useState('');
  const shown = entries.filter(entry => filter === 'all' || entry.visibility === filter);
  async function remove(entryId) {
    if (!window.confirm('Delete this diary entry?')) return;
    try { await onDeleteEntry(entryId); } catch (removeError) { setError(removeError.message); }
  }
  return <><div className="page-head"><div><p className="eyebrow">YOUR MEMORIES</p><h1>Diary</h1></div><button className="icon-btn" onClick={() => setEditing({ title: '', caption: '', visibility: profile?.defaultVisibility === 'shared' ? 'shared' : 'private', date: new Date().toISOString().slice(0, 10), type: 'text' })}><Plus /></button></div>
    <div className="filters">{[['all', 'All'], ['private', 'Private'], ['shared', 'Shared']].map(([value, label]) => <button className={filter === value ? 'active' : ''} onClick={() => setFilter(value)} key={value}>{label}</button>)}</div>
    {error && <p className="notice" role="alert">{error}</p>}
    {editing && <EntryForm entry={editing} circles={circles} onCancel={() => setEditing(null)} onSave={async entry => { await onSaveEntry(entry); setEditing(null); }} />}
    <div className="timeline">{shown.length ? shown.map(entry => <Card className="diary-entry" key={entry.id}><InkDrawing name={getMomentKind(entry)} className="entry-illustration" /><div className="entry-content"><small>{fmt(entry.date)} · {entry.visibility === 'shared' ? <><Share2 size={12} /> Shared</> : <><Lock size={12} /> Private</>}</small><h3>{entry.title}</h3><p>{entry.caption}</p>{entry.image && <img src={entry.image} alt="Diary upload" />}{entry.audio && <audio controls src={entry.audio} />}</div><div className="entry-actions"><button aria-label="Share diary entry to chat" onClick={() => setSharing(entry)}><MessageCircle size={16} /></button><button aria-label="Edit diary entry" onClick={() => setEditing(entry)}><Edit3 size={16} /></button><button aria-label="Delete diary entry" onClick={() => remove(entry.id)}><Trash2 size={16} /></button></div></Card>) : <Card className="empty"><BookOpen /><h3>No moments here yet</h3><p>Capture a little part of your day.</p></Card>}</div>
    {sharing && <ShareDiaryDialog entry={sharing} circles={circles} onCancel={() => setSharing(null)} onShare={async (entry, circleId) => { await onShareToChat(entry, circleId); setSharing(null); }} />}
  </>;
}

function SharedEntryForm({ circle, onSave, onCancel }) {
  const [draft, setDraft] = useState({ title: '', caption: '', date: new Date().toISOString().slice(0, 10) });
  const [image, setImage] = useState(null);
  const [audio, setAudio] = useState(null);
  const [audioBlob, setAudioBlob] = useState(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const recorder = useRef();

  async function addPhoto(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try { setImage(await resizePhoto(file, 960)); } catch { setError('Could not open this photo. Try a JPEG or PNG.'); }
  }

  async function toggleRecording() {
    if (recording) { recorder.current.stop(); setRecording(false); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      const current = new MediaRecorder(stream);
      current.ondataavailable = event => chunks.push(event.data);
      current.onstop = () => { const blob = new Blob(chunks, { type: 'audio/webm' }); setAudioBlob(blob); setAudio(URL.createObjectURL(blob)); stream.getTracks().forEach(track => track.stop()); };
      current.start(); recorder.current = current; setRecording(true);
    } catch { setError('Microphone permission was unavailable. You can still share a photo or written moment.'); }
  }

  async function submit(event) {
    event.preventDefault();
    if (!draft.title.trim() || (!draft.caption.trim() && !image && !audioBlob)) { setError('Add a title and a caption, photo, or voice note first.'); return; }
    setBusy(true); setError('');
    try { await onSave({ ...draft, title: draft.title.trim(), visibility: 'shared', circleId: circle.id, type: image ? 'photo' : audioBlob ? 'voice' : 'text', image, audioBlob }); onCancel(); }
    catch (saveError) { setError(saveError.message || 'Could not share this moment.'); }
    finally { setBusy(false); }
  }

  return <Card className="form-card shared-entry-form"><h2>Share a moment with {circle.name}</h2><form onSubmit={submit}><label>Title<input value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} autoFocus maxLength={160} /></label><label>Caption<textarea value={draft.caption} onChange={event => setDraft({ ...draft, caption: event.target.value })} placeholder="What would you like your Clover to remember?" /></label><label>Date<input type="date" value={draft.date} onChange={event => setDraft({ ...draft, date: event.target.value })} /></label><div className="shared-entry-media"><label className="capture-option"><input type="file" accept="image/*" onChange={addPhoto} /><InkDrawing name="photo" /><b>Add photo</b><small>{image ? 'Photo ready' : 'Choose from device'}</small></label><button className={`capture-option ${recording ? 'recording' : ''}`} type="button" onClick={toggleRecording}><InkDrawing name="voice" /><b>{recording ? 'Stop recording' : 'Voice note'}</b><small>{audio ? 'Voice note ready' : 'Use your microphone'}</small></button></div>{image && <img className="upload-preview" src={image} alt="Shared moment preview" />}{audio && <audio controls src={audio} />}{error && <p className="notice" role="alert">{error}</p>}<div className="form-actions"><button type="button" onClick={onCancel}>Cancel</button><button className="primary" type="submit" disabled={busy}>{busy ? 'Sharing…' : 'Share moment'}</button></div></form></Card>;
}

export function SharedDiary({ entries, circles, profile, onSaveEntry, onDeleteEntry, onShareToChat }) {
  const { circleId, memberId } = useParams();
  const circle = circles.find(item => item.id === circleId);
  const member = circle?.members.find(item => item.id === memberId);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [sharing, setSharing] = useState(null);
  const [error, setError] = useState('');
  const sharedEntries = entries
    .filter(entry => entry.visibility === 'shared' && (entry.circleIds?.includes(circleId) || entry.circleId === circleId) && (!memberId || entry.ownerId === memberId))
    .sort((a, b) => `${b.date}${b.id}`.localeCompare(`${a.date}${a.id}`));

  if (!circle || (memberId && !member)) {
    return <section className="shared-diary-page"><Card className="empty"><BookOpen /><h1>Shared diary unavailable</h1><p>This Clover member or circle is no longer available to you.</p><Link className="primary small" to="/groups">Back to Shared Clovers</Link></Card></section>;
  }

  return <section className="shared-diary-page">
    <div className="page-head shared-diary-head">
      <div>
        <Link className="text-btn shared-diary-back" to="/groups"><ArrowLeft size={16} aria-hidden="true" /> Shared Clovers</Link>
        <p className="eyebrow">SHARED WITH {circle.name.toUpperCase()}</p>
        <h1>{member ? `${member.name}'s shared diary` : `${circle.name}'s shared diary`}</h1>
        <p className="soft-copy">{member ? `Moments ${member.name} has chosen to share with this Clover.` : 'Moments members have chosen to share with this Clover.'}</p>
      </div>
      <div className="shared-diary-actions"><button className="game-secondary" type="button" onClick={() => window.dispatchEvent(new CustomEvent('clover:open-chat', { detail: { circleId } }))}>Open group chat</button><button className="primary" type="button" onClick={() => setCreating(current => !current)}><Plus size={17} /> {creating ? 'Close composer' : 'Share a moment'}</button></div>
    </div>
    {creating && <SharedEntryForm circle={circle} onCancel={() => setCreating(false)} onSave={async entry => { await onSaveEntry(entry); setCreating(false); }} />}
    {editing && <EntryForm entry={editing} circles={[circle]} onCancel={() => setEditing(null)} onSave={async entry => { await onSaveEntry({ ...entry, visibility: 'shared', circleId }); setEditing(null); }} />}
    {error && <p className="notice" role="alert">{error}</p>}
    <div className="timeline">
      {sharedEntries.length ? sharedEntries.map(entry => <Card className="diary-entry shared-diary-entry" key={entry.id}>
        <InkDrawing name={getMomentKind(entry)} className="entry-illustration" />
        <div className="entry-content">
          <small>{fmt(entry.date)} · <Share2 size={12} /> Shared with {circle.name}</small>
          <h2>{entry.title}</h2>
          <p>{entry.caption}</p>
          {entry.image && <img src={entry.image} alt={`${member?.name || circle.name}'s shared diary upload`} />}
          {entry.audio && <audio controls preload="metadata" src={entry.audio} aria-label={`${member?.name || circle.name}'s shared voice recording`} />}
        </div>
        {entry.ownerId === profile?.id && <div className="entry-actions"><button type="button" aria-label="Share diary entry to chat" onClick={() => setSharing(entry)}><MessageCircle size={16} /></button><button type="button" aria-label="Edit shared entry" onClick={() => setEditing(entry)}><Edit3 size={16} /></button><button type="button" aria-label="Delete shared entry" onClick={async () => { if (!window.confirm('Delete this shared diary entry?')) return; try { await onDeleteEntry(entry.id); } catch (deleteError) { setError(deleteError.message); } }}><Trash2 size={16} /></button></div>}
      </Card>) : <Card className="empty"><BookOpen /><h2>No shared moments yet</h2><p>{member ? `${member.name} hasn't shared any diary entries with ${circle.name} yet.` : `No one has shared any diary entries with ${circle.name} yet.`}</p></Card>}
    </div>
    {sharing && <ShareDiaryDialog entry={sharing} circles={circles} onCancel={() => setSharing(null)} onShare={async (entry, selectedCircleId) => { await onShareToChat(entry, selectedCircleId); setSharing(null); }} />}
  </section>;
}

export function Groups({ circles, onCreateCircle, onInviteMember, onJoinCircle, onJoinCircleByCode }) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [selectedId, setSelectedId] = useState(circles[0]?.id || '');
  const [message, setMessage] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [invitation, setInvitation] = useState(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinCodeError, setJoinCodeError] = useState('');
  const [joiningCode, setJoiningCode] = useState(false);
  const active = circles.find(circle => circle.id === selectedId) || circles[0];

  useEffect(() => {
    if (circles.length && !circles.some(circle => circle.id === selectedId)) setSelectedId(circles[0].id);
  }, [circles, selectedId]);

  useEffect(() => {
    const token = params.get('invite');
    if (!token) return;
    onJoinCircle(token).then(ok => { setMessage(ok ? 'You joined the Clover.' : 'This invitation could not be accepted.'); setParams({}, { replace: true }); });
  }, [params, onJoinCircle, setParams]);

  async function create(event) { event.preventDefault(); if (!name.trim()) return; try { await onCreateCircle(name); setName(''); setCreating(false); setMessage('Clover created. Invite someone to join it.'); } catch (error) { setMessage(error.message); } }
  async function invite(event) {
    event.preventDefault();
    if (!active || !email.trim()) return;
    setInviteError('');
    setMessage('');
    try {
      const result = await onInviteMember(active.id, email);
      if (!result?.url) throw new Error('The invitation was created but no link was returned. Please try again.');
      setEmail('');
      setCopied(false);
      setCopyError('');
      setInvitation(result);
    } catch (error) {
      setInviteError(error.message || 'Could not create this invitation. Please try again.');
    }
  }

  async function copyInvitationLink() {
    setCopyError('');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.');
      await navigator.clipboard.writeText(invitation.url);
      setCopied(true);
    } catch {
      setCopied(false);
      setCopyError('We could not copy the link. Please select it and copy it manually.');
    }
  }

  function closeInvitation() {
    setInvitation(null);
    setCopied(false);
    setCopyError('');
  }

  async function joinByCode(event) {
    event.preventDefault();
    if (!joinCode.trim() || !onJoinCircleByCode) return;
    setJoiningCode(true);
    setJoinCodeError('');
    try {
      const joined = await onJoinCircleByCode(joinCode);
      if (!joined) throw new Error('This invitation code is invalid, expired, locked, or belongs to another email address.');
      setJoinCode('');
      setMessage('You joined the Clover.');
    } catch (error) { setJoinCodeError(error.message); }
    finally { setJoiningCode(false); }
  }

  return <><div className="page-head"><div><p className="eyebrow">TOGETHER</p><h1>Shared Clovers</h1></div><button className="icon-btn" onClick={() => setCreating(!creating)}><Plus /></button></div>
    {creating && <form className="card form-card" onSubmit={create}><h2>Create a Clover</h2><label>Circle name<input value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Sunday brunch club" required /></label><button className="primary" type="submit" disabled={!name.trim()}>Create circle</button></form>}
    {message && <p className="notice" role="status">{message}</p>}
    {inviteError && <p className="notice" role="alert">{inviteError}</p>}
    <div className="invitation-grid"><Card className="form-card invitation-card"><h2>Invite someone to a Clover</h2>{circles.length ? <form onSubmit={invite}><label>Select a Clover<select value={selectedId} onChange={event => setSelectedId(event.target.value)} required>{circles.map(circle => <option key={circle.id} value={circle.id}>{circle.name}</option>)}</select></label><label>Email address<input value={email} onChange={event => setEmail(event.target.value)} type="email" placeholder="Their email address" required /></label><button className="primary" type="submit">Create invitation link</button></form> : <p className="soft-copy">Create or join a Clover first, then you can invite someone here.</p>}<p className="soft-copy">{active ? `Your invitation will add someone to ${active.name}.` : 'Only circles you belong to can be used for invitations.'}</p></Card><Card className="form-card join-clover-card invitation-card"><h2>Join a Clover</h2><form onSubmit={joinByCode}><label>Invitation code<input value={joinCode} onChange={event => setJoinCode(event.target.value.toUpperCase())} placeholder="e.g. 4A8F2C91B0D2" autoComplete="off" maxLength={12} required /></label><button className="primary" type="submit" disabled={joiningCode || !joinCode.trim()}>{joiningCode ? 'Checking…' : 'Join with code'}</button></form>{joinCodeError && <p className="notice" role="alert">{joinCodeError}</p>}<p className="soft-copy">Use the secure code shared with you. It expires after seven days and is tied to your Clover email address.</p></Card></div>
    <p className="soft-copy">The leaves in every Clover tell you who shares its memories.</p>
    <div className="spread-two shared-groups">{circles.map(circle => <Card key={circle.id} className="shared-card flowerpot-card"><Flowerpot circle={circle} onMemberSelect={member => navigate(`/groups/${circle.id}/diary/${member.id}`)} onOpen={() => navigate(`/groups/${circle.id}/diary`)} /></Card>)}{!circles.length && <Card className="empty"><Users /><h3>No circles yet</h3><p>Create a Clover and invite the people you trust.</p></Card>}</div>
    {invitation && <div className="auth-modal-backdrop" role="presentation"><section className="auth-confirmation-modal invitation-modal" role="dialog" aria-modal="true" aria-labelledby="invitation-created-title"><div className="auth-success-icon" aria-hidden="true"><Heart size={34} /></div><p className="eyebrow">A LITTLE CLOVER NOTE</p><h2 id="invitation-created-title">Invitation Link Created!</h2><p>Your Clover invitation is ready! Share this link with someone you'd like to invite to your circle.</p><input className="invitation-link-field" aria-label="Clover invitation link" value={invitation.url} readOnly /><p className="invitation-code-copy">Invitation code: <b>{invitation.code}</b></p>{copyError && <p className="invitation-copy-error" role="alert">{copyError}</p>}<button className="primary invitation-copy-button" type="button" onClick={copyInvitationLink}>{copied ? <><Check size={17} aria-hidden="true" /> Copied!</> : 'Copy Link'}</button><button className="text-btn invitation-done-button" type="button" onClick={closeInvitation}>Done</button></section></div>}
  </>;
}

export function Capture({ onSaveEntry, circles }) {
  const [image, setImage] = useState(null);
  const [audio, setAudio] = useState(null);
  const [audioBlob, setAudioBlob] = useState(null);
  const [caption, setCaption] = useState('');
  const [recording, setRecording] = useState(false);
  const recorder = useRef();
  const [photoBusy, setPhotoBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function addPhoto(event) { const file = event.target.files[0]; event.target.value = ''; if (!file) return; setPhotoBusy(true); setMessage(''); try { setImage(await resizePhoto(file, 960)); } catch { setMessage('Could not open this photo. Try a JPEG or PNG.'); } finally { setPhotoBusy(false); } }
  async function toggleRecording() {
    if (recording) { recorder.current.stop(); setRecording(false); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      const current = new MediaRecorder(stream);
      current.ondataavailable = event => chunks.push(event.data);
      current.onstop = () => { const blob = new Blob(chunks, { type: 'audio/webm' }); setAudioBlob(blob); setAudio(URL.createObjectURL(blob)); stream.getTracks().forEach(track => track.stop()); };
      current.start(); recorder.current = current; setRecording(true);
    } catch { setMessage('Microphone permission was unavailable. You can still add a photo or written moment.'); }
  }
  async function save() {
    if (!image && !audioBlob && !caption.trim()) { setMessage('Add a photo, voice note, or caption first.'); return; }
    setBusy(true); setMessage('');
    try { await onSaveEntry({ date: new Date().toISOString().slice(0, 10), title: caption.slice(0, 36) || 'A captured moment', caption, visibility: 'private', type: image ? 'photo' : audioBlob ? 'voice' : 'text', image, audioBlob }); setImage(null); setAudio(null); setAudioBlob(null); setCaption(''); setMessage('Saved securely to your Clover.'); }
    catch (error) { setMessage(error.message || 'This moment could not be saved.'); }
    finally { setBusy(false); }
  }
  return <><div className="page-head"><div><p className="eyebrow">A LITTLE MOMENT</p><h1>Capture</h1></div></div><Card className="capture"><div className="spread-two capture-spread"><div><div className="capture-options"><label className="capture-option"><input type="file" accept="image/*" onChange={addPhoto} disabled={photoBusy || busy} /><InkDrawing name="photo" /><b>Add photo</b><small>Choose from device</small></label><button className={`capture-option ${recording ? 'recording' : ''}`} onClick={toggleRecording} disabled={busy}><InkDrawing name="voice" /><b>{recording ? 'Stop recording' : 'Voice note'}</b><small>{recording ? 'Listening…' : 'Use your microphone'}</small></button></div>{image && <img className="upload-preview" src={image} alt="Selected upload preview" />}{audio && <audio controls src={audio} />}</div><div className="capture-editor"><label>Caption<textarea value={caption} onChange={event => setCaption(event.target.value)} placeholder="What made this moment special?" /></label><p role="status">{photoBusy ? 'Preparing photo…' : message}</p><div className="form-actions"><span className="notice-inline">Private by default</span><button className="primary" onClick={save} disabled={photoBusy || busy}>{busy ? 'Saving…' : 'Save moment'}</button></div></div></div></Card></>;
}

export function AIPreview({ onSaveEntry, onSaveAppointment }) {
  const [state, setState] = useState({ diary: false, appointment: false });
  async function accept(kind) {
    try {
      if (kind === 'diary') await onSaveEntry({ date: '2026-12-15', title: 'Clinic visit', caption: 'Visited the clinic today. Next appointment is at 10 AM.', visibility: 'private', type: 'text' });
      else await onSaveAppointment({ title: 'Clinic follow-up', date: '2026-12-15', time: '10:00', with: 'Community clinic', reminder: '1 day before' });
      setState(current => ({ ...current, [kind]: true }));
    } catch { /* The app-level error banner explains the failed save. */ }
  }
  return <><div className="page-head"><div><p className="eyebrow">FUTURE FEATURE</p><h1>Moments to actions</h1></div><InkDrawing name="clover" className="entry-illustration" /></div><div className="spread-two ai-spread"><Card className="quote"><Volume2 /><p>“I visited the clinic today. My next appointment is on 15 December at 10 AM.”</p><small>Example recording — no real AI interpretation is taking place.</small></Card><section className="ai-suggestions"><p className="soft-copy">Here’s how Clover may help organise a captured moment.</p><Suggestion drawing="text" title="Diary entry" text="Clinic visit · 15 December" accepted={state.diary} onAccept={() => accept('diary')} onReject={() => setState({ ...state, diary: 'rejected' })} /><Suggestion drawing="candle" title="Appointment reminder" text="15 December · 10:00 AM · Community clinic" accepted={state.appointment} onAccept={() => accept('appointment')} onReject={() => setState({ ...state, appointment: 'rejected' })} /></section></div></>;
}

function Suggestion({ drawing, title, text, accepted, onAccept, onReject }) {
  return <Card className="suggestion"><InkDrawing name={drawing} /><div className="suggestion-body"><div className="suggestion-copy"><small>DEMONSTRATION SUGGESTION</small><h3>{title}</h3><p>{text}</p></div>{accepted === true ? <p className="accepted suggestion-status"><Check /> Added to your Clover</p> : accepted === 'rejected' ? <p className="suggestion-status">Dismissed</p> : <div className="suggestion-actions"><button type="button" onClick={onReject}>Reject</button><button className="primary" type="button" onClick={onAccept}>Accept</button></div>}</div></Card>;
}

export function Settings({ profile, largeText, circles = [], onAvatarUpload, onAvatarRemove, onSaveName, onSavePreferences }) {
  const nameInput = useRef(null);
  const [nameDraft, setNameDraft] = useState(profile.name);
  const [nameState, setNameState] = useState('idle');
  const [nameError, setNameError] = useState('');
  const [preferenceState, setPreferenceState] = useState('');
  const [preferenceError, setPreferenceError] = useState('');

  useEffect(() => {
    if (nameState === 'idle' || nameState === 'saved') setNameDraft(profile.name);
  }, [profile.name, nameState]);

  useEffect(() => {
    if (nameState !== 'saved') return undefined;
    const timer = window.setTimeout(() => setNameState('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [nameState]);

  function beginNameEdit() {
    setNameDraft(profile.name);
    setNameError('');
    setNameState('editing');
    window.requestAnimationFrame(() => nameInput.current?.focus());
  }

  async function saveName() {
    const nextName = nameDraft.trim();
    if (!nextName) {
      setNameError('Please enter a name before saving.');
      return;
    }
    setNameError('');
    setNameState('saving');
    try {
      await onSaveName(nextName);
      setNameDraft(nextName);
      setNameState('saved');
    } catch (error) {
      setNameState('editing');
      setNameError(error.message || 'Could not save your name. Please try again.');
    }
  }

  async function savePreference(changes) {
    setPreferenceError('');
    setPreferenceState('saving');
    try {
      await onSavePreferences(changes);
      setPreferenceState('saved');
      window.setTimeout(() => setPreferenceState(current => current === 'saved' ? '' : current), 2200);
    } catch (error) {
      setPreferenceState('');
      setPreferenceError(error.message || 'Could not save this setting. Please try again.');
    }
  }

  return <><div className="page-head"><div><p className="eyebrow">YOUR CLOVER</p><h1>Settings</h1></div></div><div className="spread-two settings-spread">
    <Card><h2>Profile</h2><ProfilePhoto photoUrl={profile.avatarUrl} onUpload={onAvatarUpload} onRemove={onAvatarRemove} /><label>Name<div className="profile-name-control"><input ref={nameInput} value={nameDraft} readOnly={nameState !== 'editing'} onChange={event => setNameDraft(event.target.value)} aria-describedby={nameError ? 'profile-name-error' : undefined} /><div className="profile-name-action">{nameState === 'idle' && <button type="button" className="profile-name-edit" aria-label="Edit profile name" onClick={beginNameEdit}><Pencil size={16} aria-hidden="true" /></button>}{(nameState === 'editing' || nameState === 'saving') && <button type="button" className="profile-name-save" disabled={nameState === 'saving'} onClick={saveName}>{nameState === 'saving' ? 'Saving…' : 'Save'}</button>}{nameState === 'saved' && <span className="profile-name-saved" role="status"><Check size={16} aria-hidden="true" /> Saved!</span>}</div></div></label>{nameError && <p className="profile-name-error" id="profile-name-error" role="alert">{nameError}</p>}<div className="settings-label-row"><p>Leaf colour</p>{preferenceState === 'saved' && <small role="status">Saved</small>}</div><LeafColourPicker colour={profile.color} onSelect={color => savePreference({ color })} /></Card>
    <Card><h2>Privacy</h2><label>Default visibility<select value={profile.defaultVisibility === 'shared' ? 'shared' : 'private'} onChange={event => savePreference({ defaultVisibility: event.target.value })}><option value="private">Private</option><option value="shared">Shared</option></select></label><p className="setting-helper">Shared still requires choosing an authorised Clover for each entry.</p><div className="setting-row"><div><b>Shared circles</b><p>Review membership and manage sharing.</p></div><Link className="settings-link" to="/groups">Manage circles <Users size={16} aria-hidden="true" /></Link></div></Card>
    <Card id="care-preferences"><h2>Care</h2><label>View mode<select value={profile.careView === 'family' ? 'family' : 'simple'} onChange={event => savePreference({ careView: event.target.value })}><option value="simple">Simple view</option><option value="family">Family view</option></select></label><p className="setting-helper">Family view adds shared moments and appointments.</p></Card>
    <Card id="accessibility"><h2>Accessibility</h2><div className="setting-row"><div><b>Larger text</b><p>Increase reading size across Clover.</p></div><button type="button" className={largeText ? 'toggle on' : 'toggle'} aria-label="Larger reading text" aria-pressed={largeText} onClick={() => savePreference({ largeText: !largeText })}><i /></button></div></Card>
    {preferenceState === 'saving' && <p className="settings-feedback" role="status">Saving setting…</p>}{preferenceState === 'saved' && <p className="settings-feedback saved" role="status">Settings saved.</p>}{preferenceError && <p className="settings-feedback error" role="alert">{preferenceError}</p>}
  </div></>;
}
