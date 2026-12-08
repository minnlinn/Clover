import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Check, Leaf, MessageCircle, Send, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { loadCircleMessages, markCircleMessagesRead, subscribeToCircleMessages } from '../services/supabaseData';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

function CircleAvatar({ circle }) {
  return <span className="chat-circle-avatar" aria-hidden="true"><Leaf size={20} style={{ color: circle?.members?.[0]?.color || 'var(--beet-red)' }} /></span>;
}

export default function ChatPanel({ circles, profile, notifications, onSendMessage, onMarkNotification }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('list');
  const [selectedId, setSelectedId] = useState(circles[0]?.id || '');
  const [conversationData, setConversationData] = useState({});
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadingList, setLoadingList] = useState(false);
  const navigate = useNavigate();
  const endRef = useRef(null);
  const messagesRef = useRef(null);
  const active = circles.find(circle => circle.id === selectedId) || circles[0];
  const unread = notifications.filter(notification => !notification.readAt && notification.kind === 'chat_message').length;
  const orderedCircles = [...circles].sort((a, b) => {
    const aMessages = conversationData[a.id] || [];
    const bMessages = conversationData[b.id] || [];
    return (new Date(bMessages.at(-1)?.createdAt || 0).getTime() - new Date(aMessages.at(-1)?.createdAt || 0).getTime());
  });

  useEffect(() => {
    if (circles.length && !circles.some(circle => circle.id === selectedId)) setSelectedId(circles[0].id);
  }, [circles, selectedId]);

  useEffect(() => {
    function openChat(event) {
      if (event.detail?.circleId) setSelectedId(event.detail.circleId);
      setView(event.detail?.circleId ? 'conversation' : 'list');
      setOpen(true);
    }
    window.addEventListener('clover:open-chat', openChat);
    return () => window.removeEventListener('clover:open-chat', openChat);
  }, []);

  useEffect(() => {
    if (!open || !circles.length) return undefined;
    let mounted = true;
    setLoadingList(true);
    Promise.all(circles.map(async circle => [circle.id, await loadCircleMessages(circle.id)]))
      .then(results => { if (mounted) setConversationData(Object.fromEntries(results)); })
      .catch(loadError => { if (mounted) setError(loadError.message || 'Could not load Clover conversations.'); })
      .finally(() => { if (mounted) setLoadingList(false); });
    return () => { mounted = false; };
  }, [open, circles]);

  useEffect(() => {
    if (!open || view !== 'conversation' || !active) return undefined;
    let mounted = true;
    setError('');
    loadCircleMessages(active.id).then(next => {
      if (!mounted) return;
      setMessages(next);
      setConversationData(current => ({ ...current, [active.id]: next }));
      markCircleMessagesRead(profile.id, next.map(message => message.id)).catch(() => {});
      notifications.filter(notification => notification.kind === 'chat_message' && !notification.readAt && notification.payload.circle_id === active.id).forEach(notification => onMarkNotification(notification.id));
      requestAnimationFrame(() => endRef.current?.scrollIntoView());
    }).catch(loadError => { if (mounted) setError(loadError.message || 'Could not load this Clover chat.'); });
    const unsubscribe = subscribeToCircleMessages(active.id, message => {
      if (!mounted) return;
      const nearBottom = messagesRef.current && messagesRef.current.scrollHeight - messagesRef.current.scrollTop - messagesRef.current.clientHeight < 90;
      setMessages(current => current.some(item => item.id === message.id) ? current : [...current, message]);
      setConversationData(current => ({ ...current, [active.id]: [...(current[active.id] || []), message].filter((item, index, list) => list.findIndex(other => other.id === item.id) === index) }));
      if (message.senderId !== profile.id) markCircleMessagesRead(profile.id, [message.id]).catch(() => {});
      if (nearBottom) requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }));
    });
    return () => { mounted = false; unsubscribe(); };
  }, [open, view, active?.id, profile.id]);

  function closeChat() {
    setOpen(false);
    setView('list');
  }

  function openConversation(circleId) {
    setSelectedId(circleId);
    setView('conversation');
    setDraft('');
  }

  async function send(event) {
    event.preventDefault();
    if (!active || !draft.trim() || busy) return;
    setBusy(true); setError('');
    try {
      const message = await onSendMessage(active.id, draft.trim());
      setMessages(current => current.some(item => item.id === message.id) ? current : [...current, message]);
      setConversationData(current => ({ ...current, [active.id]: [...(current[active.id] || []), message] }));
      setDraft('');
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }));
    } catch (sendError) { setError(sendError.message || 'Could not send this message.'); }
    finally { setBusy(false); }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  function renderDiaryMessage(message) {
    if (!message.diaryEntry) return <div className="chat-diary-unavailable">This shared memory is no longer available.</div>;
    const entry = message.diaryEntry;
    return <button className="chat-diary-message" type="button" onClick={() => navigate(`/groups/${message.circleId}/diary/${entry.ownerId}#${entry.id}`)}><span className="chat-diary-label"><BookOpen size={14} /> Shared memory</span><b>{entry.title}</b>{entry.image && <img src={entry.image} alt="" />}{entry.caption && <p>{entry.caption.slice(0, 120)}{entry.caption.length > 120 ? '…' : ''}</p>}<small>Open memory</small></button>;
  }

  return <>
    <button className={`floating-chat-button ${open ? 'is-open' : ''}`} type="button" aria-label={`Open Clover chat${unread ? `, ${unread} unread` : ''}`} onClick={() => { if (open) closeChat(); else { setView('list'); setOpen(true); } }}><MessageCircle size={23} aria-hidden="true" />{unread > 0 && <span className="chat-badge">{unread > 99 ? '99+' : unread}</span>}</button>
    {open && <section className={`chat-panel ${view === 'conversation' ? 'chat-panel-conversation' : ''}`} aria-label="Clover chat">
      {view === 'list' ? <>
        <div className="chat-list-head"><h2>Clover Chat</h2><button className="icon-btn" type="button" aria-label="Close Clover chat" onClick={closeChat}><X size={18} /></button></div>
        {loadingList && <p className="soft-copy">Loading conversations…</p>}
        {!circles.length ? <div className="chat-empty"><MessageCircle size={28} /><p>Create or join a Clover to start chatting.</p></div> : <div className="conversation-list">{orderedCircles.map(circle => {
          const circleMessages = conversationData[circle.id] || [];
          const latest = circleMessages[circleMessages.length - 1];
          const circleUnread = notifications.filter(notification => !notification.readAt && notification.kind === 'chat_message' && notification.payload.circle_id === circle.id).length;
          return <button className="conversation-row" type="button" key={circle.id} onClick={() => openConversation(circle.id)}><CircleAvatar circle={circle} /><span className="conversation-copy"><b>{circle.name}</b><small>{latest ? (latest.type === 'diary' ? 'Shared a memory' : `${latest.senderId === profile.id ? 'You: ' : ''}${latest.body}`) : 'No messages yet'}</small></span><span className="conversation-meta">{latest && <time>{dateFormat.format(new Date(latest.createdAt))}</time>}{circleUnread > 0 && <i>{circleUnread > 99 ? '99+' : circleUnread}</i>}</span></button>;
        })}</div>}
      </> : <>
        <div className="chat-conversation-head"><button className="icon-btn" type="button" aria-label="Back to conversations" onClick={() => setView('list')}><ArrowLeft size={19} /></button><CircleAvatar circle={active} /><h3>{active?.name || 'Clover chat'}</h3><span className="chat-head-spacer" /><button className="icon-btn" type="button" aria-label="Open shared diary" onClick={() => navigate(`/groups/${active.id}/diary`)}><BookOpen size={18} /></button><button className="icon-btn" type="button" aria-label="Close Clover chat" onClick={closeChat}><X size={18} /></button></div>
        <div className="chat-messages" ref={messagesRef} aria-live="polite">{messages.length ? messages.map(message => <div className={`chat-message ${message.senderId === profile.id ? 'mine' : ''}`} key={message.id}><div><b>{message.senderId === profile.id ? 'You' : message.senderName}</b><small>{timeFormat.format(new Date(message.createdAt))}</small></div>{message.type === 'diary' ? renderDiaryMessage(message) : <p>{message.body}</p>}</div>) : <div className="chat-empty"><MessageCircle size={24} /><p>No messages yet. Say hello to your Clover.</p></div>}<div ref={endRef} /></div>
        {error && <p className="notice" role="alert">{error}</p>}
        <form className="chat-compose" onSubmit={send}><textarea value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={handleKeyDown} placeholder="Message…" maxLength={2000} aria-label="Chat message" rows={1} /><button className="primary" type="submit" disabled={busy || !draft.trim()} aria-label="Send message">{busy ? <Check size={18} /> : <Send size={18} />}</button></form>
      </>}
    </section>}
  </>;
}
