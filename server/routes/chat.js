const express = require('express');
const Message = require('../models/Message');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// Get conversation history
router.get('/messages/:userId', authMiddleware, async (req, res) => {
  try {
    const myId = req.userId;
    const otherId = req.params.userId;
    const conversationId = [myId, otherId].sort().join('_');

    const messages = await Message.find({ conversationId })
      .sort({ timestamp: 1 })
      .limit(100);

    res.json(messages);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get raw encrypted messages (for the encryption panel demo)
router.get('/encrypted/:userId', authMiddleware, async (req, res) => {
  try {
    const myId = req.userId;
    const otherId = req.params.userId;
    const conversationId = [myId, otherId].sort().join('_');

    const messages = await Message.find({ conversationId })
      .sort({ timestamp: 1 })
      .limit(100)
      .select('conversationId sender receiver encryptedContent iv hmac nonce timestamp status createdAt');

    res.json(messages);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Mark messages as seen
router.post('/seen/:userId', authMiddleware, async (req, res) => {
  try {
    const myId = req.userId;
    const otherId = req.params.userId;
    const conversationId = [myId, otherId].sort().join('_');

    await Message.updateMany(
      { conversationId, receiver: myId, status: { $ne: 'seen' } },
      { status: 'seen' }
    );
    res.json({ message: 'Marked as seen' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
