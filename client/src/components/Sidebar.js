import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import Avatar from './Avatar';
import styles from './Sidebar.module.css';

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function Sidebar({ users, selectedUser, onSelect, onlineStatus, messages, search, onSearch, currentUser }) {
  const { logout } = useAuth();
  const { theme, toggle } = useTheme();

  const getLastMessage = (userId) => {
    const msgs = messages[userId];
    if (!msgs || msgs.length === 0) return null;
    return msgs[msgs.length - 1];
  };

  const getUnreadCount = (userId) => {
    const msgs = messages[userId];
    if (!msgs) return 0;
    return msgs.filter((m) => {
      const senderId = m.sender?._id || m.sender;
      return senderId !== currentUser._id && m.status !== 'seen';
    }).length;
  };

  return (
    <div className={styles.sidebar}>
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <Avatar name={currentUser.username} size={40} />
          <div className={styles.headerInfo}>
            <span className={styles.headerName}>{currentUser.username}</span>
            <span className={styles.headerStatus}>🔐 Encrypted</span>
          </div>
        </div>
        <div className={styles.headerActions}>
          <button className={styles.iconBtn} onClick={toggle} title="Toggle theme">
            {theme === 'light' ? '🌙' : '☀️'}
          </button>
          <button className={styles.iconBtn} onClick={logout} title="Logout">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
          </button>
        </div>
      </div>

      {/* Search */}
      <div className={styles.searchWrap}>
        <div className={styles.searchBox}>
          <svg className={styles.searchIcon} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input
            className={styles.searchInput}
            placeholder="Search or start new chat"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
          />
        </div>
      </div>

      {/* User list */}
      <div className={styles.list}>
        {users.length === 0 && (
          <div className={styles.empty}>No users found</div>
        )}
        {users.map((u) => {
          const last = getLastMessage(u._id);
          const unread = getUnreadCount(u._id);
          const isSelected = selectedUser?._id === u._id;
          return (
            <div
              key={u._id}
              className={`${styles.userItem} ${isSelected ? styles.selected : ''}`}
              onClick={() => onSelect(u)}
            >
              <div className={styles.avatarWrap}>
                <Avatar name={u.username} size={48} />
                {onlineStatus[u._id] && <span className={styles.onlineDot} />}
              </div>
              <div className={styles.userInfo}>
                <div className={styles.userTop}>
                  <span className={styles.userName}>{u.username}</span>
                  {last && <span className={styles.lastTime}>{formatTime(last.timestamp || last.createdAt)}</span>}
                </div>
                <div className={styles.userBottom}>
                  <span className={styles.lastMsg}>
                    {last ? (last.decrypted === false ? '🔒 Encrypted' : last.text?.slice(0, 35) + (last.text?.length > 35 ? '…' : '')) : 'Start a conversation'}
                  </span>
                  {unread > 0 && <span className={styles.badge}>{unread}</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
