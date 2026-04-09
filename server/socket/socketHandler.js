const jwt = require('jsonwebtoken');
const Message = require('../models/Message');
const User = require('../models/User');

const onlineUsers = new Map(); // userId -> socketId

const setupSocket = (io) => {
  // Auth middleware for socket
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication error'));
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.id;
      next();
    } catch {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.userId;
    onlineUsers.set(userId, socket.id);

    // Mark user online
    await User.findByIdAndUpdate(userId, { isOnline: true });
    io.emit('user_status', { userId, isOnline: true });

    console.log(`User ${userId} connected`);

    // Send message
    socket.on('send_message', async (data) => {
      try {
        const { receiverId, encryptedContent, iv, hmac, nonce, timestamp } = data;

        // Replay attack check: reject messages older than 5 minutes
        if (Date.now() - timestamp > 5 * 60 * 1000) {
          socket.emit('error', { message: 'Message expired (replay attack prevention)' });
          return;
        }

        const conversationId = [userId, receiverId].sort().join('_');

        const message = await Message.create({
          conversationId,
          sender: userId,
          receiver: receiverId,
          encryptedContent,
          iv,
          hmac,
          nonce,
          timestamp,
          status: 'sent',
        });

        const populated = await message.populate('sender', 'username avatar');

        // Deliver to receiver if online
        const receiverSocketId = onlineUsers.get(receiverId);
        if (receiverSocketId) {
          io.to(receiverSocketId).emit('receive_message', populated);
          // Mark as delivered
          await Message.findByIdAndUpdate(message._id, { status: 'delivered' });
          socket.emit('message_status', { messageId: message._id, status: 'delivered' });
        } else {
          socket.emit('message_status', { messageId: message._id, status: 'sent' });
        }
      } catch (err) {
        socket.emit('error', { message: err.message });
      }
    });

    // Typing indicator
    socket.on('typing', ({ receiverId, isTyping }) => {
      const receiverSocketId = onlineUsers.get(receiverId);
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('typing', { senderId: userId, isTyping });
      }
    });

    // Message seen
    socket.on('message_seen', async ({ senderId, conversationId }) => {
      await Message.updateMany(
        { conversationId, receiver: userId, status: { $ne: 'seen' } },
        { status: 'seen' }
      );
      const senderSocketId = onlineUsers.get(senderId);
      if (senderSocketId) {
        io.to(senderSocketId).emit('messages_seen', { conversationId });
      }
    });

    // Key rotation: broadcast to ALL online peers (ensures all receivers invalidate caches)
    socket.on('key_rotated', ({ peerId, newPublicKey }) => {
      // Notify the specific peer (backward compat)
      const peerSocketId = onlineUsers.get(peerId);
      if (peerSocketId) {
        io.to(peerSocketId).emit('peer_key_rotated', { userId, newPublicKey });
      }
      // Broadcast to ALL online users (they'll invalidate if relevant)
      io.emit('peer_key_rotated', { userId, newPublicKey });
    });

    // Disconnect
    socket.on('disconnect', async () => {
      onlineUsers.delete(userId);
      await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen: new Date() });
      io.emit('user_status', { userId, isOnline: false, lastSeen: new Date() });
      console.log(`User ${userId} disconnected`);
    });
  });
};

module.exports = { setupSocket };
