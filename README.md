# 🔊 WhatsApp to Text-to-Speech (TTS) Loudspeaker Cloud Application

A real-time, cloud-deployable application that connects to WhatsApp (via QR code pairing or Meta Cloud API webhooks) and reads incoming messages out loud using high-fidelity neural Text-to-Speech (TTS) models.

---

## 🌟 Key Features

- **Dual WhatsApp Ingestion**:
  - **WhatsApp Web QR Code Mode (Zero setup)**: Emulates a linked device via Baileys. Simply scan the QR code displayed on the web dashboard to start listening!
  - **Meta WhatsApp Cloud API / Twilio Webhook Mode**: Official enterprise-grade webhook integration at `/webhook`.
- **Multi-Engine Text-to-Speech (TTS)**:
  - **Microsoft Edge Neural TTS (Free & Default)**: Natural human voices in 70+ languages without requiring any API keys.
  - **OpenAI TTS (`tts-1`, `tts-1-hd`)**: Studio-quality voices (`alloy`, `echo`, `fable`, `onyx`, `nova`, `shimmer`).
  - **ElevenLabs AI**: Ultra-realistic voice synthesis & voice cloning.
  - **Web Speech API**: Zero-latency native client-side fallback.
- **Smart Playback Engine & Loudspeaker Dashboard**:
  - **Sequential Audio Queue**: Ensures multiple incoming messages never overlap or talk over each other.
  - **Melodic Notification Chimes**: Synthesized notification tones before announcements.
  - **Live Visual Feed**: Visualizer waveform, message timeline, and single-click replay.
  - **Customizable Rules**: Whitelist sender contacts, ignore noisy groups, adjust rate/volume, and format announcements with custom templates (e.g. `Message from {sender}: {message}`).
- **Cloud Deployment Ready**:
  - Pre-configured `Dockerfile` with multi-stage builds.
  - `docker-compose.yml` with persistent volume support for session tokens.
  - One-click deployable to Render, Railway, Fly.io, or VPS.

---

## 🚀 Quick Start (Local Setup)

### 1. Prerequisites
- Node.js (v18 or higher)
- npm or yarn

### 2. Install & Start
```bash
# 1. Clone repository & install dependencies
npm install

# 2. Start in development mode
npm run dev

# Or build and start in production mode
npm run build
npm start
```

### 3. Open the Loudspeaker Dashboard
Open your browser and navigate to:
```
http://localhost:3000
```
1. Click **"Enable Speaker"** to allow browser audio playback.
2. Scan the **WhatsApp QR Code** shown on the screen using WhatsApp on your phone (`Linked Devices` &rarr; `Link a Device`).
3. Send a message to your WhatsApp number or click **"Simulate Incoming WhatsApp Message"** to test!

---

## ☁️ Cloud Deployment Guide

Because cloud servers do not possess physical hardware speakers, this application operates as a **Cloud-to-Device Loudspeaker**. The cloud server handles message ingestion and speech synthesis, while any web browser connected to the dashboard (on your laptop, smartphone, tablet, smart display, or Bluetooth speaker) acts as the physical loudspeaker.

### Option 1: Deploy to Railway (Recommended for QR Persistence)
1. Push this repository to GitHub.
2. Go to [Railway.app](https://railway.app) and create a **New Project** &rarr; **Deploy from GitHub repo**.
3. In Railway dashboard, go to your service **Settings** &rarr; **Volumes** &rarr; Add Volume mounted to `/app/data/auth_info`.
4. Railway will automatically build the `Dockerfile` and provide a live public HTTPS URL.

### Option 2: Deploy to Render
1. Go to [Render.com](https://render.com) and create a **New Web Service**.
2. Connect your GitHub repository.
3. Select **Docker** environment.
4. Add a Disk / Persistent storage mounted to `/app/data/auth_info` (available on Render paid tiers) or connect via Meta Cloud API Webhook.
5. Set environment variables (e.g., `PORT=3000`, `DEFAULT_TTS_PROVIDER=edge`).

### Option 3: Deploy with Docker / VPS (DigitalOcean, AWS EC2, Linode)
```bash
# Clone repository on your server
git clone <repo-url>
cd <repo-folder>

# Launch with Docker Compose
docker compose up -d --build
```
Your server will be running on port `3000` with volume persistence configured.

---

## ⚙️ Environment Variables

Create a `.env` file in the root directory:

```env
# Server
PORT=3000
HOST=0.0.0.0

# Session Storage
SESSION_DIR=./data/auth_info

# Default TTS Engine: 'elevenlabs' | 'edge' | 'openai' | 'browser'
DEFAULT_TTS_PROVIDER=elevenlabs

# ElevenLabs Configuration (Female Voices: Bella, Sarah, Alice, Lily, Jessica, Matilda, Laura)
ELEVENLABS_API_KEY=sk_ff441ca8b9ee19e8ecb89d7c0d1fb245ad909b8322d1bd68
ELEVENLABS_VOICE_ID=EXAVITQu4vr4xnSDxMaL

# Microsoft Edge Neural Voice (Fallback)
EDGE_VOICE=en-US-AriaNeural

# Optional OpenAI TTS API
OPENAI_API_KEY=sk-...
OPENAI_VOICE=alloy

# Meta WhatsApp Webhook Secret (if using Meta Cloud API)
WEBHOOK_VERIFY_TOKEN=whatsapp_webhook_secret_token
```

---

## 📡 REST API & Webhook Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Healthcheck and uptime monitor |
| `GET` | `/api/status` | Current WhatsApp status and settings |
| `GET` | `/api/qr` | Get active pairing QR code |
| `POST` | `/api/restart` | Re-pair / restart WhatsApp session |
| `POST` | `/api/clear-session` | Log out and unlink device |
| `GET` | `/api/voices` | Get list of available neural voices |
| `POST` | `/api/test-message` | Simulate an incoming WhatsApp message |
| `POST` | `/api/synthesize` | Direct text-to-speech audio synthesis |
| `GET/POST`| `/webhook` | Meta WhatsApp Cloud API / Twilio Webhook |

---

## 🔒 Security & Privacy

- Authentication tokens are encrypted and stored locally in `data/auth_info` (which is gitignored).
- No message content is sent to third parties unless you explicitly select OpenAI or ElevenLabs as your TTS provider.
- All real-time communication between server and dashboard uses WebSockets with customizable CORS policies.
