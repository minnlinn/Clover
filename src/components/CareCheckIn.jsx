import { useState } from 'react';
import InkDrawing from './InkDrawing';
import { localDateKey } from '../data/dates';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export default function CareCheckIn({ profile, checkIns = [], onCheckIn }) {
  const day = localDateKey(new Date());
  const checkIn = checkIns.find(item => item.profile_id === profile.id && item.checked_on === day);
  const [place, setPlace] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function update() {
    setBusy(true);
    setMessage('');
    try { await onCheckIn(null, place, day); setPlace(''); }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  return <section className="card care-check" aria-labelledby="daily-check-in">
    <div className="check-in-heading"><InkDrawing name="cup" /><div><h2 id="daily-check-in">Daily check-in</h2><p aria-live="polite">{checkIn ? `${profile.name || 'You'} checked in at ${timeFormat.format(new Date(checkIn.checked_at))}.` : 'Have you checked in today?'}</p>{checkIn?.place && <p>Location: {checkIn.place}</p>}</div></div>
    {!checkIn && <label className="check-in-place">Location (optional)<input value={place} maxLength={80} placeholder="e.g. Home" onChange={event => setPlace(event.target.value)} /></label>}
    <div className="check-in-actions"><button type="button" disabled={busy} className={checkIn ? 'game-secondary' : 'primary'} onClick={update}>{busy ? 'Saving…' : checkIn ? 'Undo check-in' : 'Mark checked in'}</button></div>
    {message && <p className="check-in-error" role="alert">{message}</p>}
  </section>;
}
