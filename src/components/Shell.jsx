import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  ArrowRightLeft, BookOpen, CalendarDays, Camera, HeartHandshake,
  House, Images, LogOut, Settings, Sparkles, UserPlus, UserRound,
} from 'lucide-react';
import CloverWordmark from './CloverWordmark';
import tearyClover from '../assets/clover-teary.svg';
import NotificationsPanel from './NotificationsPanel';
import ChatPanel from './ChatPanel';

const links = [
  ['/', House, 'Home'],
  ['/diary', BookOpen, 'Diary'],
  ['/highlights', Images, 'Highlights'],
  ['/calendar', CalendarDays, 'Calendar'],
  ['/care', HeartHandshake, 'Care'],
  ['/ai-preview', Sparkles, 'AI preview'],
  ['/settings', Settings, 'Settings'],
  ['/capture', Camera, 'Capture'],
];

function initials(name, email) {
  const source = name?.trim() || email?.split('@')[0] || 'Clover';
  return source.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
}

export default function Shell({ children, onLogout, onSwitchAccount, user, notifications = [], circleMembers = [], circles = [], profile, onMarkNotification, onDismissNotification, onRespondInvitation, onSendMessage }) {
  const { pathname, hash } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const account = useRef(null);
  const trigger = useRef(null);
  const logoutDialog = useRef(null);
  const accountName = profile?.name?.trim() || user?.email?.split('@')[0] || 'Your account';

  useEffect(() => {
    setMenuOpen(false);
    setNotificationsOpen(false);
  }, [pathname, hash]);

  useEffect(() => {
    if (!menuOpen) return;

    function closeOutside(event) {
      if (!account.current?.contains(event.target)) setMenuOpen(false);
    }

    function closeOnEscape(event) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        trigger.current?.focus();
      }
    }

    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen]);

  return (
    <div className="app-shell">
      <header className="app-header">
        <Link className="brand" to="/" aria-label="Clover home"><CloverWordmark /></Link>
        <div className="header-actions">
        <div className="account-control" ref={account} onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
        }}>
          <button className="profile-account-toggle" type="button" ref={trigger}
            aria-label={`Account: ${accountName}`} aria-expanded={menuOpen} aria-controls="clover-account"
            onClick={() => { setNotificationsOpen(false); setMenuOpen(current => !current); }}>
            <span className="account-avatar" aria-hidden="true">{profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : initials(accountName, user?.email)}</span>
            <span className="account-name">{accountName}</span>
            <UserRound className="account-profile-icon" size={17} aria-hidden="true" />
          </button>
          <div className="account-menu" id="clover-account" hidden={!menuOpen}>
            <div className="account-summary"><span className="account-avatar account-avatar-large" aria-hidden="true">{profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : initials(accountName, user?.email)}</span><span><b>{accountName}</b><small>{user?.email || 'Signed-in Clover account'}</small></span></div>
            <p className="account-switch-note">Switching signs out securely. Passwords are never saved.</p>
            <button type="button" onClick={() => { setMenuOpen(false); onSwitchAccount(); }}><ArrowRightLeft size={19} aria-hidden="true" /> Switch account</button>
            <button type="button" onClick={() => { setMenuOpen(false); onSwitchAccount(); }}><UserPlus size={19} aria-hidden="true" /> Add another account</button>
            <button type="button" onClick={() => logoutDialog.current.showModal()}><LogOut size={19} aria-hidden="true" /> Log out</button>
          </div>
        </div>
        <NotificationsPanel notifications={notifications} members={circleMembers} open={notificationsOpen} onClose={() => { setMenuOpen(false); setNotificationsOpen(current => !current); }} onMark={onMarkNotification} onDismiss={onDismissNotification} onRespond={onRespondInvitation} />
        </div>
      </header>
      <dialog className="logout-dialog" ref={logoutDialog} aria-labelledby="logout-title" onClose={() => trigger.current?.focus()}>
        <img src={tearyClover} width="76" height="80" alt="" />
        <h2 id="logout-title">Are you sure you want to log out?</h2>
        <form method="dialog" className="logout-actions">
          <button className="game-secondary" value="cancel" autoFocus>Stay signed in</button>
          <button className="primary" type="button" onClick={() => {
            logoutDialog.current.close();
            onLogout();
          }}>Log out</button>
        </form>
      </dialog>
      <nav className="bottom-nav" aria-label="Main navigation">
        {links.map(([to, Icon, label]) => (
          <NavLink key={to} to={to} end={to !== '/care'} className={to === '/highlights' ? 'nav-highlights' : to === '/capture' ? 'nav-capture' : undefined}>
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <main className="route-stage" key={pathname}>{children}</main>
      <ChatPanel circles={circles} profile={profile} notifications={notifications} onSendMessage={onSendMessage} onMarkNotification={onMarkNotification} />
    </div>
  );
}
