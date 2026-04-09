# Fix Receiver Decryption Issue - "[Unable to decrypt]"

## Status: ✅ In Progress

### Plan Summary
**Root Cause**: Shared secret cache not invalidated on peer key rotation → HMAC mismatch.
**Fix**: Invalidate receiver caches on `peer_key_rotated` + server broadcasts to all peers.

### Steps
- [x] **Step 1**: Create TODO.md (current)
- [x] **Step 2**: Edit `client/src/pages/ChatPage.js` - Add cache invalidation on `peer_key_rotated`, pubkey tracking, debug logs  
- [x] **Step 3**: Edit `server/socket/socketHandler.js` - Broadcast `peer_key_rotated` to ALL online peers (io.emit)
- [ ] **Step 4**: Test fixes:
  ```
  1. .\start-mongodb.ps1
  2. cd server && npm start  
  3. cd client && npm start
  4. Login 2 users (2 browser tabs)
  5. Send messages → verify decrypt
  6. Wait 10min or clearStoredKeyPair() → send new msg → verify receiver decrypts (no "[Unable to decrypt]")
  ```
- [ ] **Step 5**: Update TODO.md → mark complete → attempt_completion

**Next**: Test the fixes!


