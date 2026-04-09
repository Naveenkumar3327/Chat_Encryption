import React, { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from '../components/Sidebar';
import ChatWindow from '../components/ChatWindow';
import EncryptionPanel from '../components/EncryptionPanel';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../utils/api';
import {
  loadOrCreateKeyPair,
  clearStoredKeyPair,
  generateECDHKeyPair,
  exportPublicKey,
  importPublicKey,
  deriveSharedSecret,
  decryptMessage,
} from '../utils/crypto';
import styles from './ChatPage.module.css';

export default function ChatPage() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState({});       // { peerId: [{ ...msg, text, encryptedContent, iv, hmac, nonce }] }
  const [onlineStatus, setOnlineStatus] = useState({});
  const [typingStatus, setTypingStatus] = useState({});
  const [search, setSearch] = useState('');
  const [keyReady, setKeyReady] = useState(false);
  const [latestEncrypted, setLatestEncrypted] = useState(null); // for live indicator

  const keyPairRef = useRef(null);
  const sharedSecretsRef = useRef({});
  const peerPubKeysRef = useRef({}); // Track latest known peer public keys for staleness check

  // ── Init key pair ──────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const kp = await loadOrCreateKeyPair();
      keyPairRef.current = kp;
      const pub = await exportPublicKey(kp.publicKey);
      try { await api.post('/auth/publickey', { publicKey: pub }); }
      catch (e) { console.error('Failed to upload public key:', e.message); }
      setKeyReady(true);
    })();
  }, []);

  // ── Key rotation every 10 min (forward secrecy) ───────────────────────────
  useEffect(() => {
    if (!keyReady) return;
    const interval = setInterval(async () => {
      clearStoredKeyPair();
      const kp = await generateECDHKeyPair();
      keyPairRef.current = kp;
      const pub = await exportPublicKey(kp.publicKey);
      sharedSecretsRef.current = {};
      try {
        await api.post('/auth/publickey', { publicKey: pub });
        // Notify active peer (backup - server will broadcast to all)
        if (socket && selectedUser) socket.emit('key_rotated', { peerId: selectedUser._id, newPublicKey: pub });
      } catch (e) { console.error('Key rotation failed:', e.message); }
    }, 10 * 60 * 1000);
    return () => clearInterval(interval);
  }, [keyReady, socket, selectedUser]);

  // ── Fetch users ────────────────────────────────────────────────────────────
  useEffect(() => {
    api.get('/auth/users').then(({ data }) => {
      setUsers(data);
      const status = {};
      data.forEach((u) => { status[u._id] = u.isOnline; });
      setOnlineStatus(status);
    }).catch(console.error);
  }, []);

  // ── Shared secret ──────────────────────────────────────────────────────────
  const getSharedSecret = useCallback(async (peerId) => {
    // Invalidate cache if pubkey changed (rotation detected)
    const fetched = await api.get(`/auth/publickey/${peerId}`);
    const { data } = fetched;
    const currentCachedPub = peerPubKeysRef.current[peerId];
    if (currentCachedPub && currentCachedPub !== data.publicKey) {
      console.warn(`Pubkey changed for ${peerId}, invalidating shared secret cache`);
      delete sharedSecretsRef.current[peerId];
      delete peerPubKeysRef.current[peerId];
    }
    peerPubKeysRef.current[peerId] = data.publicKey; // Update cache

    if (sharedSecretsRef.current[peerId]) return sharedSecretsRef.current[peerId];
    if (!keyPairRef.current) throw new Error('Key pair not ready');
    if (!data.publicKey) throw new Error(`Peer ${peerId} has no public key`);
    const peerPubKey = await importPublicKey(data.publicKey);
    const secret = await deriveSharedSecret(keyPairRef.current.privateKey, peerPubKey);
    sharedSecretsRef.current[peerId] = secret;
    return secret;
  }, []);

  // ── Load history ───────────────────────────────────────────────────────────
  const loadMessages = useCallback(async (peerId) => {
    const { data } = await api.get(`/chat/messages/${peerId}`);
    let secret;
    try { secret = await getSharedSecret(peerId); }
    catch (e) {
      setMessages((prev) => ({
        ...prev,
        [peerId]: data.map((msg) => ({ ...msg, text: '[Key exchange failed]', decrypted: false })),
      }));
      return;
    }
    const decrypted = await Promise.all(
      data.map(async (msg) => {
        try {
          const text = await decryptMessage(secret.aesKey, secret.hmacKey, msg, false);
          return { ...msg, text, decrypted: true };
        } catch (e) {
          return { ...msg, text: '[Unable to decrypt]', decrypted: false };
        }
      })
    );
    setMessages((prev) => ({ ...prev, [peerId]: decrypted }));
  }, [getSharedSecret]);

  const selectUser = useCallback(async (u) => {
    setSelectedUser(u);
    await loadMessages(u._id);
    if (socket) {
      const conversationId = [user._id, u._id].sort().join('_');
      socket.emit('message_seen', { senderId: u._id, conversationId });
    }
  }, [loadMessages, socket, user._id]);

  // ── Socket events ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    const onReceive = async (msg) => {
      const senderId = msg.sender?._id || msg.sender;
      // Track for live indicator
      setLatestEncrypted({ timestamp: msg.timestamp });
      try {
        const secret = await getSharedSecret(senderId);
        const text = await decryptMessage(secret.aesKey, secret.hmacKey, msg, true);
        const full = { ...msg, text, decrypted: true };
        setMessages((prev) => ({
          ...prev,
          [senderId]: [...(prev[senderId] || []), full],
        }));
        if (selectedUser?._id === senderId && socket) {
          socket.emit('message_seen', { senderId, conversationId: [user._id, senderId].sort().join('_') });
        }
      } catch (e) {
        console.error(`Decryption failed for sender ${senderId}:`, e.message);
        setMessages((prev) => ({
          ...prev,
          [senderId]: [...(prev[senderId] || []), { ...msg, text: '[Decryption failed]', decrypted: false }],
        }));
      }
    };

    const onStatus = ({ userId, isOnline, lastSeen }) => {
      setOnlineStatus((prev) => ({ ...prev, [userId]: isOnline }));
      if (lastSeen) setUsers((prev) => prev.map((u) => u._id === userId ? { ...u, lastSeen } : u));
    };

    const onMsgStatus = ({ messageId, status }) => {
      setMessages((prev) => {
        const updated = { ...prev };
        Object.keys(updated).forEach((pid) => {
          updated[pid] = (updated[pid] || []).map((m) =>
            String(m._id) === String(messageId) ? { ...m, status } : m
          );
        });
        return updated;
      });
    };

    const onSeen = ({ conversationId }) => {
      setMessages((prev) => {
        const updated = { ...prev };
        Object.keys(updated).forEach((pid) => {
          updated[pid] = (updated[pid] || []).map((m) => {
            const sid = m.sender?._id || m.sender;
            return m.conversationId === conversationId && sid === user._id ? { ...m, status: 'seen' } : m;
          });
        });
        return updated;
      });
    };

    const onTyping = ({ senderId, isTyping }) =>
      setTypingStatus((prev) => ({ ...prev, [senderId]: isTyping }));

    const onKeyRotated = ({ userId: peerId }) => { 
      console.log(`Peer ${peerId} rotated keys, invalidating shared secret cache`);
      delete sharedSecretsRef.current[peerId]; 
      delete peerPubKeysRef.current[peerId];
    };

    socket.on('receive_message', onReceive);
    socket.on('user_status', onStatus);
    socket.on('message_status', onMsgStatus);
    socket.on('messages_seen', onSeen);
    socket.on('typing', onTyping);
    socket.on('peer_key_rotated', onKeyRotated);

    return () => {
      socket.off('receive_message', onReceive);
      socket.off('user_status', onStatus);
      socket.off('message_status', onMsgStatus);
      socket.off('messages_seen', onSeen);
      socket.off('typing', onTyping);
      socket.off('peer_key_rotated', onKeyRotated);
    };
  }, [socket, getSharedSecret, selectedUser, user._id]);

  const filteredUsers = users.filter((u) =>
    u.username.toLowerCase().includes(search.toLowerCase())
  );

  // Messages for the current conversation (includes encrypted fields from DB)
  const currentMessages = messages[selectedUser?._id] || [];

  return (
    <div className={styles.layout}>
      <Sidebar
        users={filteredUsers}
        selectedUser={selectedUser}
        onSelect={selectUser}
        onlineStatus={onlineStatus}
        messages={messages}
        search={search}
        onSearch={setSearch}
        currentUser={user}
      />
      <ChatWindow
        selectedUser={selectedUser}
        messages={currentMessages}
        onlineStatus={onlineStatus}
        typingStatus={typingStatus}
        currentUser={user}
        socket={socket}
        getSharedSecret={getSharedSecret}
        setMessages={setMessages}
        onEncrypted={(enc) => setLatestEncrypted(enc)}
      />
      {selectedUser && (
        <EncryptionPanel
          messages={currentMessages}
          currentUser={user}
          selectedUser={selectedUser}
          latestEncrypted={latestEncrypted}
        />
      )}
    </div>
  );
}
