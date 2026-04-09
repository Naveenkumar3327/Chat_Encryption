# 🔐 SecureChat — End-to-End Encrypted Chat Application

A full-stack real-time chat application with **End-to-End Encryption (E2EE)** and **Forward Secrecy** built using the MERN stack.

## 🌟 Features

### Security
- **End-to-End Encryption (E2EE)** using AES-256-GCM
- **ECDH (P-256)** key exchange for secure shared secret derivation
- **Forward Secrecy**: Ephemeral key pairs per session + automatic key rotation every 10 minutes
- **Message Integrity**: HMAC-SHA256 verification
- **Replay Attack Prevention**: Timestamp-based nonce validation
- **Encrypted Storage**: Only encrypted messages stored in MongoDB
- **No Private Keys on Server**: All encryption happens client-side

### Real-Time Features
- Real-time messaging via Socket.io
- Online/offline user status
- Typing indicators
- Message delivery status (sent/delivered/seen)
- Last message preview in chat list
- Unread message badges

### UI/UX
- Modern WhatsApp-inspired interface
- Dark/Light theme toggle
- Smooth animations with Framer Motion
- Responsive design
- Avatar generation with color coding
- Search functionality
- Clean and intuitive layout

## 🏗️ Architecture

```
secure-chat/
├── server/                 # Node.js + Express backend
│   ├── models/            # MongoDB schemas (User, Message)
│   ├── routes/            # REST API routes (auth, chat)
│   ├── socket/            # Socket.io event handlers
│   ├── middleware/        # JWT authentication
│   └── index.js           # Server entry point
│
├── client/                # React frontend
│   ├── src/
│   │   ├── components/   # UI components (Sidebar, ChatWindow, Avatar)
│   │   ├── context/      # React contexts (Auth, Socket, Theme)
│   │   ├── pages/        # Main pages (AuthPage, ChatPage)
│   │   ├── utils/        # Crypto utilities & API client
│   │   └── App.js        # Root component
│   └── public/
│
└── README.md
```

## 🔒 Security Implementation

### Key Exchange Flow
1. Each user generates an ECDH key pair on login
2. Public keys are uploaded to server (private keys never leave client)
3. When chatting, clients fetch peer's public key
4. Shared secret derived using ECDH (your private key + peer's public key)
5. AES-256 and HMAC keys derived from shared secret

### Message Encryption Flow
1. **Encrypt**: Message → AES-GCM → Ciphertext + IV
2. **Sign**: HMAC(ciphertext + nonce + timestamp)
3. **Send**: Only encrypted payload sent to server
4. **Store**: MongoDB stores encrypted data only
5. **Receive**: Peer decrypts using shared secret
6. **Verify**: HMAC validation + replay attack check

### Forward Secrecy
- New ephemeral key pair generated every 10 minutes
- Old shared secrets discarded
- Peers notified of key rotation via Socket.io
- Even if one session key is compromised, past/future messages remain secure

## 🚀 Getting Started

### Prerequisites
- Node.js (v16+)
- MongoDB running on `localhost:27017`
- npm or yarn

### Installation

1. **Clone the repository**
```bash
git clone <repo-url>
cd secure-chat
```

2. **Install server dependencies**
```bash
cd server
npm install
```

3. **Install client dependencies**
```bash
cd ../client
npm install
```

4. **Start MongoDB**
```bash
# Make sure MongoDB is running on localhost:27017
mongod
```

5. **Start the server**
```bash
cd server
npm start
# Server runs on http://localhost:5000
```

6. **Start the client**
```bash
cd client
npm start
# Client runs on http://localhost:3000
```

### Usage

1. Open `http://localhost:3000` in your browser
2. Create an account (Sign Up)
3. Open another browser/incognito window and create another account
4. Start chatting securely!

## 🧪 Testing Encryption

### Verify Encrypted Storage
1. Send some messages between users
2. Open MongoDB:
```bash
mongosh
use securechat
db.messages.find().pretty()
```
3. You'll see `encryptedContent`, `iv`, `hmac` fields — no plaintext!

### Verify Forward Secrecy
1. Open browser console
2. Send messages
3. Wait 10 minutes (or modify rotation interval in `ChatPage.js`)
4. New keys generated automatically
5. Old messages still decrypt (keys cached), but new session uses new keys

## 📦 Tech Stack

### Backend
- **Node.js** + **Express**: REST API
- **MongoDB** + **Mongoose**: Database
- **Socket.io**: Real-time communication
- **JWT**: Authentication
- **bcryptjs**: Password hashing

### Frontend
- **React**: UI framework
- **Socket.io-client**: Real-time client
- **Web Crypto API**: Encryption (ECDH, AES-GCM, HMAC)
- **Axios**: HTTP client
- **Framer Motion**: Animations
- **CSS Modules**: Styling

## 🔐 Security Notes

### What's Protected
✅ Message content encrypted end-to-end  
✅ Forward secrecy via key rotation  
✅ Message integrity via HMAC  
✅ Replay attack prevention  
✅ Passwords hashed with bcrypt  

### Limitations (Production Considerations)
⚠️ Public key verification: In production, implement certificate pinning or PKI  
⚠️ HTTPS required: Use TLS for transport security  
⚠️ Key backup: No key recovery mechanism (by design for E2EE)  
⚠️ Group chat: Current implementation is 1-to-1 only  
⚠️ File encryption: Text messages only  

## 📝 API Endpoints

### Authentication
- `POST /api/auth/register` - Create account
- `POST /api/auth/login` - Login
- `GET /api/auth/users` - Get all users (authenticated)
- `POST /api/auth/publickey` - Upload public key
- `GET /api/auth/publickey/:userId` - Get user's public key

### Chat
- `GET /api/chat/messages/:userId` - Get conversation history
- `POST /api/chat/seen/:userId` - Mark messages as seen

### Socket Events
- `send_message` - Send encrypted message
- `receive_message` - Receive encrypted message
- `typing` - Typing indicator
- `message_seen` - Mark as seen
- `user_status` - Online/offline status
- `key_rotated` - Forward secrecy key rotation

## 🎨 UI Features

- **Sidebar**: User list with online status, last message, unread badges
- **Chat Window**: Message bubbles, timestamps, delivery status
- **Theme Toggle**: Dark/Light mode with smooth transitions
- **Typing Indicator**: Animated dots when peer is typing
- **Responsive**: Works on desktop and mobile
- **Avatars**: Color-coded initials for each user

## 🛠️ Development

### Environment Variables
Create `server/.env`:
```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/securechat
JWT_SECRET=your_secret_key_here
```

### Modify Key Rotation Interval
In `client/src/pages/ChatPage.js`, change:
```javascript
10 * 60 * 1000  // 10 minutes
```
to a shorter interval for testing.

## 📄 License

MIT License - feel free to use this project for learning and development.

## 🙏 Acknowledgments

- Web Crypto API for browser-native encryption
- Socket.io for real-time communication
- MongoDB for flexible data storage
- React community for excellent tooling

---

**Built with ❤️ for secure communication**
