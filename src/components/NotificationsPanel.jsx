import { Bell, BookOpen, Check, CircleAlert, MessageCircle, Users, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function details(notification, members) {
  const sender = members.find(member => member.id === notification.payload.sender_id)?.name || notification.payload.sender_name;
  if (notification.kind === 'circle_invitation') {
    if (notification.payload.invitation_status === 'accepted') return { icon: Check, title: 'Invitation accepted', text: `You accepted ${sender || 'a Clover member'}'s invitation to ${notification.payload.circle_name || 'a Clover'}.`, sender };
    if (notification.payload.invitation_status === 'declined') return { icon: Check, title: 'Invitation declined', text: `Invitation declined for ${notification.payload.circle_name || 'this Clover'}.`, sender };
    return { icon: Users, title: 'New Clover invitation', text: `${sender || 'A Clover member'} invited you to ${notification.payload.circle_name || 'a Clover'}.`, sender };
  }
  if (notification.kind === 'shared_diary_entry') return { icon: BookOpen, title: 'A new shared moment', text: `${sender || 'A Clover member'} shared a diary moment.`, sender };
  if (notification.kind === 'chat_message') return { icon: MessageCircle, title: 'New Clover message', text: `${sender || 'A Clover member'} sent a message.`, sender };
  if (notification.kind === 'invitation_accepted') return { icon: Check, title: 'Invitation accepted', text: `${sender || 'Someone'} joined one of your Clovers.`, sender };
  return { icon: CircleAlert, title: 'Clover update', text: 'There is a new update in your Clover.', sender };
}

export default function NotificationsPanel({ notifications, members, onMark, onDismiss, onRespond, open, onClose }) {
  const navigate = useNavigate();
  const [respondingId, setRespondingId] = useState(null);
  const unread = notifications.filter(notification => !notification.readAt).length;
  function activate(notification) {
    onMark(notification.id);
    if (notification.kind === 'shared_diary_entry') {
      navigate(`/groups/${notification.payload.circle_id}/diary/${notification.payload.sender_id}`);
      onClose();
    }
    if (notification.kind === 'chat_message') {
      window.dispatchEvent(new CustomEvent('clover:open-chat', { detail: { circleId: notification.payload.circle_id } }));
      onClose();
    }
  }

  async function respond(notification, accept) {
    if (respondingId || notification.payload.invitation_status) return;
    setRespondingId(notification.id);
    try { await onRespond(notification, accept); }
    finally { setRespondingId(null); }
  }

  return <div className="notification-control">
    <button className="notification-toggle" type="button" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} onClick={onClose}>
      <Bell size={20} aria-hidden="true" />
      {unread > 0 && <span className="notification-badge">{unread > 99 ? '99+' : unread}</span>}
    </button>
    {open && <section className="notification-panel" aria-label="Notifications">
      <div className="notification-panel-head"><div><p className="eyebrow">A LITTLE CLOVER NOTE</p><h2>Notifications</h2></div><button className="icon-btn" type="button" onClick={onClose} aria-label="Close notifications"><X size={18} /></button></div>
      {notifications.length ? <div className="notification-list">{notifications.map(notification => {
        const item = details(notification, members);
        const Icon = item.icon;
        const invitationStatus = notification.payload.invitation_status;
        return <article className={`notification-item ${notification.readAt ? '' : 'unread'}`} key={notification.id}>
          <div className="notification-icon"><Icon size={17} aria-hidden="true" /></div>
          <div className="notification-copy"><b>{item.title}</b><p>{item.text}</p><small>{dateFormat.format(new Date(notification.createdAt))}</small>
            {notification.kind === 'circle_invitation' && !invitationStatus && <div className="notification-actions"><button className="primary small" type="button" disabled={respondingId === notification.id} onClick={() => respond(notification, true)}>{respondingId === notification.id ? 'Please wait…' : 'Accept'}</button><button className="game-secondary small" type="button" disabled={respondingId === notification.id} onClick={() => respond(notification, false)}>Decline</button></div>}
            {notification.kind === 'circle_invitation' && invitationStatus === 'accepted' && <div className="notification-result accepted-result"><Check size={15} aria-hidden="true" /> Accepted <button className="text-btn" type="button" onClick={() => { navigate('/groups'); onClose(); }}>Open Clover</button></div>}
            {notification.kind === 'circle_invitation' && invitationStatus === 'declined' && <div className="notification-result"><Check size={15} aria-hidden="true" /> Invitation declined</div>}
            {notification.kind !== 'circle_invitation' && <button className="text-btn" type="button" onClick={() => activate(notification)}>Open</button>}
          </div>
          <button className="notification-dismiss" type="button" aria-label="Dismiss notification" onClick={() => onDismiss(notification.id)}><X size={14} /></button>
        </article>;
      })}</div> : <div className="notification-empty"><Bell size={26} /><h3>All caught up</h3><p>New Clover invitations, shared moments and messages will appear here.</p></div>}
    </section>}
  </div>;
}
