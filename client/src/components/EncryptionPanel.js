import React, { useEffect, useRef, useState, useCallback } from 'react';
import styles from './EncryptionPanel.module.css';
import api from '../utils/api';

function truncate(str, n = 32) {
  if (!str) return '';
  return str.length > n ? str.slice(0, n) + '…' : str;
}

function formatTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// Build the raw DB-style JSON object from a message
function buildEncryptedRecord(msg, currentUserId, selectedUser) {
  const senderId = msg.sender?._id || msg.sender;
  const isMine = senderId === currentUserId;
  return {
    _id: msg._id || '(pending)',
    conversationId: msg.conversationId || [currentUserId, selectedUser?._id].sort().join('_'),
    sender: senderId,
    receiver: msg.receiver?._id || msg.receiver || selectedUser?._id,
    encryptedContent: msg.encryptedContent || '(optimistic — not yet stored)',
    iv: msg.iv || '',
    hmac: msg.hmac || '',
    nonce: msg.nonce || '',
    timestamp: msg.timestamp,
    status: msg.status || 'sent',
    _meta: {
      direction: isMine ? 'SENT →' : '← RECEIVED',
      decryptedPreview: msg.text || '',
      algorithm: 'AES-256-GCM',
      keyExchange: 'ECDH P-256',
      integrity: 'HMAC-SHA256',
    },
  };
}

export default function EncryptionPanel({ messages, currentUser, selectedUser, latestEncrypted }) {
  const bottomRef = useRef(null);
  const [expanded, setExpanded] = useState({});
  const [copied, setCopied] = useState(null);
  const [dbRecords, setDbRecords] = useState([]);

  // Fetch real encrypted records from DB whenever messages change
  const fetchEncrypted = useCallback(async () => {
    if (!selectedUser) return;
    try {
      const { data } = await api.get(`/chat/encrypted/${selectedUser._id}`);
      setDbRecords(data);
    } catch (e) {
      // fallback to client-side data
    }
  }, [selectedUser]);

  useEffect(() => { fetchEncrypted(); }, [fetchEncrypted, messages.length, latestEncrypted]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [dbRecords]);

  const toggle = (id) => setExpanded((p) => ({ ...p, [id]: !p[id] }));

  const copy = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  // Merge DB records with client messages to get decrypted text
  const mergedRecords = dbRecords.map((rec) => {
    const clientMsg = messages.find((m) => String(m._id) === String(rec._id));
    return { ...rec, text: clientMsg?.text || '' };
  });

  // Also include optimistic (not yet in DB) messages
  const optimistic = messages.filter(
    (m) => m.encryptedContent && !dbRecords.find((r) => String(r._id) === String(m._id))
  );

  const allRecords = [...mergedRecords, ...optimistic];

  return (
    <div className={styles.panel}>
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.headerTitle}>
          <span className={styles.dot} />
          <span>MongoDB Encrypted Store</span>
        </div>
        <span className={styles.headerSub}>Raw ciphertext as stored in DB</span>
      </div>

      {/* Live indicator */}
      {latestEncrypted && (
        <div className={styles.liveBar}>
          <span className={styles.liveDot} />
          <span>LIVE — new message encrypted</span>
          <span className={styles.liveTime}>{formatTime(latestEncrypted.timestamp)}</span>
        </div>
      )}

      {/* Legend */}
      <div className={styles.legend}>
        <span className={styles.legendSent}>▶ SENT</span>
        <span className={styles.legendRecv}>◀ RECEIVED</span>
        <span className={styles.legendAlgo}>AES-256-GCM + HMAC-SHA256</span>
      </div>

      {/* Messages */}
      <div className={styles.list}>
        {allRecords.length === 0 && (
          <div className={styles.empty}>
            <div className={styles.emptyIcon}>🔒</div>
            <p>Send a message to see</p>
            <p>encrypted data appear here</p>
          </div>
        )}

        {allRecords.map((msg, i) => {
          const id = msg._id || i;
          const record = buildEncryptedRecord(msg, currentUser._id, selectedUser);
          const isMine = (msg.sender?._id || msg.sender) === currentUser._id;
          const isOpen = expanded[id];
          const fullJson = JSON.stringify(record, null, 2);

          return (
            <div
              key={id}
              className={`${styles.card} ${isMine ? styles.sent : styles.recv} ${isOpen ? styles.open : ''}`}
            >
              {/* Card header */}
              <div className={styles.cardHeader} onClick={() => toggle(id)}>
                <div className={styles.cardLeft}>
                  <span className={`${styles.dirBadge} ${isMine ? styles.dirSent : styles.dirRecv}`}>
                    {isMine ? '▶ SENT' : '◀ RECV'}
                  </span>
                  <span className={styles.cardTime}>{formatTime(msg.timestamp)}</span>
                  <span className={styles.cardStatus}>{msg.status}</span>
                </div>
                <div className={styles.cardRight}>
                  <button
                    className={styles.copyBtn}
                    onClick={(e) => { e.stopPropagation(); copy(fullJson, id); }}
                    title="Copy JSON"
                  >
                    {copied === id ? '✓' : '⎘'}
                  </button>
                  <span className={styles.chevron}>{isOpen ? '▲' : '▼'}</span>
                </div>
              </div>

              {/* Collapsed preview */}
              {!isOpen && (
                <div className={styles.preview}>
                  <div className={styles.previewRow}>
                    <span className={styles.key}>encryptedContent</span>
                    <span className={styles.val}>{truncate(msg.encryptedContent, 40)}</span>
                  </div>
                  <div className={styles.previewRow}>
                    <span className={styles.key}>iv</span>
                    <span className={styles.val}>{truncate(msg.iv, 24)}</span>
                  </div>
                  <div className={styles.previewRow}>
                    <span className={styles.key}>hmac</span>
                    <span className={styles.val}>{truncate(msg.hmac, 24)}</span>
                  </div>
                </div>
              )}

              {/* Expanded full JSON */}
              {isOpen && (
                <div className={styles.jsonWrap}>
                  <pre className={styles.json}>
                    {fullJson.split('\n').map((line, li) => {
                      // Syntax highlight keys vs values
                      const keyMatch = line.match(/^(\s*)("[\w_]+")(\s*:\s*)(.*)/);
                      if (keyMatch) {
                        return (
                          <div key={li}>
                            <span>{keyMatch[1]}</span>
                            <span className={styles.jsonKey}>{keyMatch[2]}</span>
                            <span className={styles.jsonColon}>{keyMatch[3]}</span>
                            <span className={getValueClass(keyMatch[4], styles)}>{keyMatch[4]}</span>
                          </div>
                        );
                      }
                      return <div key={li}>{line}</div>;
                    })}
                  </pre>
                </div>
              )}

              {/* Decrypted preview strip */}
              <div className={styles.decryptedStrip}>
                <span className={styles.lockIcon}>🔓</span>
                <span className={styles.decryptedText}>
                  Decrypted: <em>"{msg.text}"</em>
                </span>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Footer stats */}
      <div className={styles.footer}>
        <span>📦 {allRecords.length} encrypted record{allRecords.length !== 1 ? 's' : ''}</span>
        <span>🔑 ECDH P-256 · AES-GCM · HMAC-SHA256</span>
      </div>
    </div>
  );
}

function getValueClass(val, styles) {
  if (!val) return '';
  const v = val.trim();
  if (v.startsWith('"')) return styles.jsonString;
  if (v === 'true' || v === 'false') return styles.jsonBool;
  if (v === 'null') return styles.jsonNull;
  if (!isNaN(Number(v.replace(',', '')))) return styles.jsonNumber;
  return styles.jsonString;
}
