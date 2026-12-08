import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Heart } from 'lucide-react';
import { personKey } from '../data/circle';
import { localDateKey } from '../data/dates';
import { mapUrl } from '../data/locationShare';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export default function CircleUpdates({ circleId, members, onInvite, profile, appointments, locationShares = [] }) {
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [invitation, setInvitation] = useState(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const today = localDateKey(new Date());
  const self = { id: profile.id, name: profile.name.trim() || 'Me' };
  const people = [self, ...members.filter(member => personKey(member.name) !== personKey(self.name))];
  const peopleKeys = new Set(people.map(person => personKey(person.name)));
  const todayPlans = appointments.filter(appointment => appointment.date === today && peopleKeys.has(personKey(appointment.forName)))
    .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));

  async function invite(event) {
    event.preventDefault();
    const email = name.trim();
    if (!email) return;
    try {
      const result = await onInvite(circleId, email);
      setInvitation(result);
      setCopied(false);
      setCopyError('');
      setMessage('');
      setName('');
    } catch (error) { setMessage(error.message); }
  }

  async function copyInvitationLink() {
    setCopyError('');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.');
      await navigator.clipboard.writeText(invitation.url);
      setCopied(true);
    } catch { setCopied(false); setCopyError('We could not copy the link. Please select it and copy it manually.'); }
  }

  return <div className="circle-updates">
    <form className="form-card" onSubmit={invite}>
      <label>Invite by email<input value={name} onChange={event => setName(event.target.value)} type="email" autoComplete="off" maxLength={160} required /></label>
      <button className="primary" type="submit" disabled={!name.trim()}>Create invitation link</button>
      <p role="status">{message}</p>
    </form>
    {members.length > 0 && <div className="circle-summary"><section aria-labelledby="circle-today"><h3 id="circle-today">Today at a glance</h3><ul className="circle-list">
      {people.map((person, index) => {
        const plans = todayPlans.filter(plan => personKey(plan.forName) === personKey(person.name));
        const location = locationShares.find(share => share.circle_id === circleId && share.profile_id === person.id && new Date(share.expires_at) > new Date());
        const schedule = '/calendar?' + new URLSearchParams({ member: person.name });
        return <li key={person.id || personKey(person.name)}><div><strong>{person.name}{index === 0 ? ' (you)' : ''}</strong>{plans.length ? plans.map(plan => <small key={plan.id}>{plan.time ? plan.time + ' · ' : ''}{plan.title}{plan.location && ' · Venue: ' + plan.location}</small>) : <small>No plans scheduled today</small>}{location ? <small><a href={mapUrl(location)} target="_blank" rel="noreferrer">Last shared location</a> · {timeFormat.format(new Date(location.shared_at))}</small> : <small>Location not shared</small>}<Link className="text-btn" to={schedule}>View appointments<span className="visually-hidden"> for {person.name}</span></Link></div></li>;
      })}
    </ul></section></div>}
    {invitation && <div className="auth-modal-backdrop" role="presentation"><section className="auth-confirmation-modal invitation-modal" role="dialog" aria-modal="true" aria-labelledby="care-invitation-title"><div className="auth-success-icon" aria-hidden="true"><Heart size={34} /></div><p className="eyebrow">A LITTLE CLOVER NOTE</p><h2 id="care-invitation-title">Invitation Link Created!</h2><p>Your Clover invitation is ready! Share this link with someone you'd like to invite to your circle.</p><input className="invitation-link-field" aria-label="Clover invitation link" value={invitation.url} readOnly />{copyError && <p className="invitation-copy-error" role="alert">{copyError}</p>}<button className="primary invitation-copy-button" type="button" onClick={copyInvitationLink}>{copied ? <><Check size={17} aria-hidden="true" /> Copied!</> : 'Copy Link'}</button><button className="text-btn invitation-done-button" type="button" onClick={() => { setInvitation(null); setCopied(false); setCopyError(''); }}>Done</button></section></div>}
  </div>;
}
