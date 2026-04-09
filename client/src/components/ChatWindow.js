import React, { useState, useRef, useEffect } from 'react';
import Avatar from './Avatar';
import { encryptMessage } from '../utils/crypto';
import styles from './ChatWindow.module.css';

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function ChatWindow({ selectedUser, messages, onlineStatus, typingStatus, currentUser, socket, getSharedSecret, setMessages, onEncrypted }) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleTyping = () => {
    if (!socket || !selectedUser) return;
    socket.emit('typing', { receiverId: selectedUser._id, isTyping: true });
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing', { receiverId: selectedUser._id, isTyping: false });
    }, 1000);
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!input.trim() || !selectedUser || !socket || sending) return;

    setSending(true);
    const text = input.trim();
    setInput('');

    try {
      const secret = await getSharedSecret(selectedUser._id);
      const encrypted = await encryptMessage(secret.aesKey, secret.hmacKey, text);

      socket.emit('send_message', {
        receiverId: selectedUser._id,
        ...encrypted,
      });

      // Notify parent about the encrypted payload (for the panel)
      if (onEncrypted) onEncrypted(encrypted);

      // Optimistic UI — include encrypted fields so panel can show them
      const tempMsg = {
        _id: Date.now(),
        sender: currentUser._id,
        receiver: selectedUser._id,
        conversationId: [currentUser._id, selectedUser._id].sort().join('_'),
        text,
        encryptedContent: encrypted.encryptedContent,
        iv: encrypted.iv,
        hmac: encrypted.hmac,
        nonce: encrypted.nonce,
        timestamp: encrypted.timestamp,
        status: 'sent',
        decrypted: true,
      };
      setMessages((prev) => ({
        ...prev,
        [selectedUser._id]: [...(prev[selectedUser._id] || []), tempMsg],
      }));
    } catch (err) {
      alert('Failed to send message: ' + err.message);
    }
    setSending(false);
  };

  if (!selectedUser) {
    return (
      <div className={styles.empty}>
        <div className={styles.emptyIcon}>💬</div>
        <h2 className={styles.emptyTitle}>SecureChat</h2>
        <p className={styles.emptyText}>Select a conversation to start chatting</p>
        <p className={styles.emptySubtext}>All messages are end-to-end encrypted</p>
      </div>
    );
  }

  const isOnline = onlineStatus[selectedUser._id];
  const isTyping = typingStatus[selectedUser._id];

  return (
    <div className={styles.chatWindow}>
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <Avatar name={selectedUser.username} size={40} />
          <div className={styles.headerInfo}>
            <span className={styles.headerName}>{selectedUser.username}</span>
            <span className={styles.headerStatus}>
              {isOnline ? '🟢 Online' : `Last seen ${formatTime(selectedUser.lastSeen)}`}
            </span>
          </div>
        </div>
        <div className={styles.headerRight}>
          <span className={styles.encBadge}>🔐 E2EE</span>
        </div>
      </div>

      {/* Messages */}
      <div className={styles.messages}>
        {messages.length === 0 && (
          <div className={styles.noMessages}>
            <p>🔒 Messages are end-to-end encrypted</p>
            <p>No one outside this chat can read them</p>
          </div>
        )}
        {messages.map((msg, i) => {
          const isMine = (msg.sender?._id || msg.sender) === currentUser._id;
          return (
            <div key={msg._id || i} className={`${styles.msgWrap} ${isMine ? styles.mine : styles.theirs}`}>
              <div className={styles.bubble}>
                <p className={styles.msgText}>{msg.text}</p>
                <div className={styles.msgMeta}>
                  <span className={styles.msgTime}>{formatTime(msg.timestamp || msg.createdAt)}</span>
                  {isMine && (
                    <span className={`${styles.msgStatus} ${msg.status === 'seen' ? styles.seen : ''}`}>
                      {msg.status === 'seen' ? '✓✓' : msg.status === 'delivered' ? '✓✓' : '✓'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {isTyping && (
          <div className={`${styles.msgWrap} ${styles.theirs}`}>
            <div className={styles.bubble}>
              <div className={styles.typing}>
                <span></span><span></span><span></span>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form className={styles.inputWrap} onSubmit={sendMessage}>
        <input
          className={styles.input}
          placeholder="Type a message"
          value={input}
          onChange={(e) => { setInput(e.target.value); handleTyping(); }}
          disabled={sending}
        />
        <button type="submit" className={styles.sendBtn} disabled={!input.trim() || sending}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
          </svg>
        </button>
      </form>
    </div>
  );
}
