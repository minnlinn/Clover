import { useEffect, useRef, useState } from 'react';
import { Check, MessageCircle, Send, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { loadCircleMessages, markCircleMessagesRead, subscribeToCircleMessages } from '../services/supabaseData';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export default function ChatPanel({ circles, profile, notifications, onSendMessage, onMarkNotification }) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(circles[0]?.id || '');
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const endRef = useRef(null);
  const active = circles.find(circle => circle.id === selectedId) || circles[0];
  const unread = notifications.filter(notification => !notification.readAt && notification.kind === 'chat_message').length;

  useEffect(() => {
    if (circles.length && !circles.some(circle => circle.id === selectedId)) setSelectedId(circles[0].id);
  }, [circles, selectedId]);

  useEffect(() => {
    function openChat(event) {
      if (event.detail?.circleId) setSelectedId(event.detail.circleId);
      setOpen(true);
    }
    window.addEventListener('clover:open-chat', openChat);
    return () => window.removeEventListener('clover:open-chat', openChat);
  }, []);

  useEffect(() => {
    if (!open || !active) return undefined;
    let mounted = true;
    setError('');
    loadCircleMessages(active.id).then(next => {
      if (!mounted) return;
      setMessages(next);
      markCircleMessagesRead(profile.id, next.map(message => message.id)).catch(() => {});
      notifications.filter(notification => notification.kind === 'chat_message' && !notification.readAt && notification.payload.circle_id === active.id).forEach(notification => onMarkNotification(notification.id));
    }).catch(loadError => { if (mounted) setError(loadError.message); });
    const unsubscribe = subscribeToCircleMessages(active.id, message => {
      if (!mounted) return;
      setMessages(current => current.some(item => item.id === message.id) ? current : [...current, message]);
      if (message.senderId !== profile.id) markCircleMessagesRead(profile.id, [message.id]).catch(() => {});
    });
    return () => { mounted = false; unsubscribe(); };
  }, [open, active?.id, profile.id]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length]);

  async function send(event) {
    event.preventDefault();
    if (!active || !draft.trim() || busy) return;
    setBusy(true); setError('');
    try {
      const message = await onSendMessage(active.id, draft.trim());
      setMessages(current => current.some(item => item.id === message.id) ? current : [...current, message]);
      setDraft('');
    } catch (sendError) { setError(sendError.message || 'Could not send this message.'); }
    finally { setBusy(false); }
  }

  return <>
    <button className="floating-chat-button" type="button" aria-label={`Open Clover chat${unread ? `, ${unread} unread` : ''}`} onClick={() => setOpen(current => !current)}><MessageCircle size={23} aria-hidden="true" />{unread > 0 && <span className="chat-badge">{unread > 99 ? '99+' : unread}</span>}</button>
    {open && <section className="chat-panel" aria-label="Clover chat">
      <div className="chat-panel-head"><div><p className="eyebrow">A LITTLE CLOSER</p><h2>Clover chat</h2>{active && <button className="text-btn chat-diary-link" type="button" onClick={() => { setOpen(false); navigate(`/groups/${active.id}/diary`); }}>Open shared diary</button>}</div><button className="icon-btn" type="button" aria-label="Close Clover chat" onClick={() => setOpen(false)}><X size={18} /></button></div>
      {!circles.length ? <div className="chat-empty"><MessageCircle size={28} /><p>Create or join a Clover to start chatting.</p></div> : <>
        <label className="chat-circle-select">Circle<select value={active?.id || ''} onChange={event => setSelectedId(event.target.value)}>{circles.map(circle => <option key={circle.id} value={circle.id}>{circle.name}</option>)}</select></label>
        <div className="chat-messages" aria-live="polite">{messages.length ? messages.map(message => <div className={`chat-message ${message.senderId === profile.id ? 'mine' : ''}`} key={message.id}><div><b>{message.senderId === profile.id ? 'You' : message.senderName}</b><small>{timeFormat.format(new Date(message.createdAt))}</small></div><p>{message.body}</p></div>) : <div className="chat-empty"><MessageCircle size={24} /><p>No messages yet. Say hello to your Clover.</p></div>}<div ref={endRef} /></div>
        {error && <p className="notice" role="alert">{error}</p>}
        <form className="chat-compose" onSubmit={send}><input value={draft} onChange={event => setDraft(event.target.value)} placeholder="Write a message…" maxLength={2000} aria-label="Chat message" /><button className="primary" type="submit" disabled={busy || !draft.trim()} aria-label="Send message">{busy ? <Check size={18} /> : <Send size={18} />}</button></form>
      </>}
    </section>}
  </>;
}
