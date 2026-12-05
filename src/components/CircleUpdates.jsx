import { useState } from 'react';
import { Link } from 'react-router-dom';
import { personKey } from '../data/circle';
import { localDateKey } from '../data/dates';
import { mapUrl } from '../data/locationShare';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export default function CircleUpdates({ circleId, members, onInvite, profile, appointments, locationShares = [] }) {
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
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
      setMessage(`Invitation link created: ${result.url}`);
      setName('');
    } catch (error) { setMessage(error.message); }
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
  </div>;
}
