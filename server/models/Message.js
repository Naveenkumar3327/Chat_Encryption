const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    conversationId: { type: String, required: true, index: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    receiver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Encrypted payload stored in DB
    encryptedContent: { type: String, required: true }, // AES-GCM ciphertext (base64)
    iv: { type: String, required: true },               // AES IV (base64)
    hmac: { type: String, required: true },             // HMAC-SHA256 for integrity
    nonce: { type: String, required: true },            // Replay attack prevention
    timestamp: { type: Number, required: true },        // Unix ms timestamp
    status: {
      type: String,
      enum: ['sent', 'delivered', 'seen'],
      default: 'sent',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Message', messageSchema);
