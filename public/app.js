// WhatsApp TTS Loudspeaker Dashboard Client Logic

const socket = io();

// State
let appSettings = {
  ttsProvider: 'edge',
  edgeVoice: 'en-US-AriaNeural',
  openaiVoice: 'alloy',
  speechRate: '+0%',
  speechPitch: '+0Hz',
  speechVolume: '+0%',
  announcementTemplate: 'Message from {sender}: {message}',
  playChime: true,
  ignoreGroups: false,
  autoPlayLoudspeaker: true,
};

let audioUnlocked = false;
let audioContext = null;
const audioQueue = [];
let isPlayingAudio = false;

// DOM Elements
const audioUnlockBanner = document.getElementById('audioUnlockBanner');
const btnUnlockAudio = document.getElementById('btnUnlockAudio');
const waStatusBadge = document.getElementById('waStatusBadge');
const waStatusDot = document.getElementById('waStatusDot');
const waStatusText = document.getElementById('waStatusText');
const btnToggleLoudspeaker = document.getElementById('btnToggleLoudspeaker');
const loudspeakerIcon = document.getElementById('loudspeakerIcon');
const loudspeakerLabel = document.getElementById('loudspeakerLabel');

const qrContainer = document.getElementById('qrContainer');
const qrLoading = document.getElementById('qrLoading');
const qrWrapper = document.getElementById('qrWrapper');
const qrImage = document.getElementById('qrImage');
const connectedView = document.getElementById('connectedView');
const btnRefreshSession = document.getElementById('btnRefreshSession');
const btnUnlink = document.getElementById('btnUnlink');

const selTTSProvider = document.getElementById('selTTSProvider');
const selVoice = document.getElementById('selVoice');
const txtTemplate = document.getElementById('txtTemplate');
const rngRate = document.getElementById('rngRate');
const lblSpeedRate = document.getElementById('lblSpeedRate');
const rngVolume = document.getElementById('rngVolume');
const lblVolume = document.getElementById('lblVolume');
const chkChime = document.getElementById('chkChime');
const chkIgnoreGroups = document.getElementById('chkIgnoreGroups');
const btnSaveSettings = document.getElementById('btnSaveSettings');
const settingsSavedHint = document.getElementById('settingsSavedHint');

const simSender = document.getElementById('simSender');
const simPhone = document.getElementById('simPhone');
const simText = document.getElementById('simText');
const btnSendTest = document.getElementById('btnSendTest');

const visSpeakerIcon = document.getElementById('visSpeakerIcon');
const currentPlaybackStatus = document.getElementById('currentPlaybackStatus');
const currentPlaybackSender = document.getElementById('currentPlaybackSender');
const audioVisualizer = document.getElementById('audioVisualizer');
const activeSpokenBox = document.getElementById('activeSpokenBox');
const messagesList = document.getElementById('messagesList');
const emptyFeedState = document.getElementById('emptyFeedState');
const msgCountBadge = document.getElementById('msgCountBadge');
const btnClearFeed = document.getElementById('btnClearFeed');

// ----------------------------------------------------
// Web Audio Context & Autoplay Unlocker
// ----------------------------------------------------
function initAudioContext() {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioContext = new AudioContextClass();
  }
  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }
  audioUnlocked = true;
  audioUnlockBanner.classList.add('hidden');
}

btnUnlockAudio.addEventListener('click', () => {
  initAudioContext();
  playMelodicChime();
});

// Auto-detect if audio is already allowed
document.addEventListener('click', () => {
  if (!audioUnlocked) {
    initAudioContext();
  }
}, { once: true });

/**
 * Play a high-quality 2-tone melodic notification chime using Web Audio synthesis
 */
function playMelodicChime() {
  return new Promise((resolve) => {
    try {
      if (!audioContext) {
        initAudioContext();
      }
      if (audioContext.state === 'suspended') {
        audioContext.resume();
      }

      const now = audioContext.currentTime;
      const osc1 = audioContext.createOscillator();
      const osc2 = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      gainNode.gain.setValueAtTime(0.01, now);
      gainNode.gain.exponentialRampToValueAtTime(0.15, now + 0.05);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now); // D5
      osc1.frequency.setValueAtTime(880.00, now + 0.12); // A5

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(587.33, now);
      osc2.frequency.setValueAtTime(880.00, now + 0.12);

      osc1.connect(gainNode);
      osc2.connect(gainNode);
      gainNode.connect(audioContext.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.5);
      osc2.stop(now + 0.5);

      setTimeout(resolve, 400);
    } catch (e) {
      resolve();
    }
  });
}

// ----------------------------------------------------
// Voice List Loader
// ----------------------------------------------------
async function loadVoices(provider) {
  try {
    const res = await fetch(`/api/voices?provider=${provider || 'edge'}`);
    const data = await res.json();
    selVoice.innerHTML = '';

    if (data.voices && data.voices.length > 0) {
      data.voices.forEach((v) => {
        const opt = document.createElement('option');
        opt.value = v.id;
        opt.textContent = `${v.name} (${v.lang || 'Voice'})`;
        if (
          (provider === 'edge' && v.id === appSettings.edgeVoice) ||
          (provider === 'openai' && v.id === appSettings.openaiVoice) ||
          (provider === 'elevenlabs' && v.id === appSettings.elevenlabsVoiceId)
        ) {
          opt.selected = true;
        }
        selVoice.appendChild(opt);
      });
    }
  } catch (err) {
    console.error('Failed to load voices:', err);
  }
}

// ----------------------------------------------------
// Queue & Audio Playback Engine
// ----------------------------------------------------
function queueMessageForPlayback(message) {
  if (!appSettings.autoPlayLoudspeaker) return;
  audioQueue.push(message);
  processAudioQueue();
}

async function processAudioQueue() {
  if (isPlayingAudio || audioQueue.length === 0 || !appSettings.autoPlayLoudspeaker) {
    return;
  }

  isPlayingAudio = true;
  const currentItem = audioQueue.shift();

  // Highlight card in feed
  const cardElement = document.getElementById(`msg-${currentItem.id}`);
  if (cardElement) {
    cardElement.classList.add('speaking-card');
  }

  // Update visualizer state
  visSpeakerIcon.classList.add('text-brand-400', 'bg-brand-500/20', 'border-brand-500/50');
  currentPlaybackStatus.textContent = '🔊 Reading Message Loud...';
  currentPlaybackStatus.className = 'font-bold text-sm sm:text-base text-brand-400 animate-pulse';
  currentPlaybackSender.textContent = `From: ${currentItem.senderName} (${new Date(currentItem.timestamp).toLocaleTimeString()})`;
  activeSpokenBox.textContent = `"${currentItem.spokenText || currentItem.text}"`;
  audioVisualizer.classList.remove('hidden');
  audioVisualizer.classList.add('flex');

  // Play chime if enabled
  if (appSettings.playChime) {
    await playMelodicChime();
  }

  try {
    if (appSettings.ttsProvider === 'browser' || !currentItem.audioBase64) {
      // Fallback to browser SpeechSynthesis
      await speakViaBrowser(currentItem.spokenText || currentItem.text);
    } else {
      // Play Synthesized MP3
      await playAudioBuffer(currentItem.audioBase64);
    }
  } catch (err) {
    console.error('Playback error:', err);
  } finally {
    // Reset visualizer state
    if (cardElement) {
      cardElement.classList.remove('speaking-card');
    }
    visSpeakerIcon.classList.remove('text-brand-400', 'bg-brand-500/20', 'border-brand-500/50');
    currentPlaybackStatus.textContent = 'Speaker Idle';
    currentPlaybackStatus.className = 'font-bold text-sm sm:text-base text-slate-200';
    currentPlaybackSender.textContent = 'Waiting for incoming messages...';
    audioVisualizer.classList.add('hidden');
    audioVisualizer.classList.remove('flex');

    isPlayingAudio = false;
    // Process next item in queue
    setTimeout(() => processAudioQueue(), 250);
  }
}

function playAudioBuffer(base64Uri) {
  return new Promise((resolve) => {
    const audio = new Audio(base64Uri);
    const volumePercent = parseInt(rngVolume.value, 10) || 100;
    audio.volume = Math.max(0, Math.min(1, volumePercent / 100));

    audio.onended = () => resolve();
    audio.onerror = (err) => {
      console.warn('Audio playback error, resolving queue:', err);
      resolve();
    };

    audio.play().catch((err) => {
      console.warn('Autoplay blocked or error:', err);
      resolve();
    });
  });
}

function speakViaBrowser(text) {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) {
      resolve();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const rateVal = parseInt(rngRate.value, 10) || 0;
    utterance.rate = 1 + rateVal / 100;
    utterance.volume = (parseInt(rngVolume.value, 10) || 100) / 100;

    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();

    window.speechSynthesis.speak(utterance);
  });
}

// ----------------------------------------------------
// UI Render Functions
// ----------------------------------------------------
function updateConnectionUI(status) {
  waStatusDot.className = 'w-2.5 h-2.5 rounded-full';

  switch (status) {
    case 'connected':
      waStatusDot.classList.add('bg-emerald-400');
      waStatusText.textContent = 'WhatsApp Connected';
      waStatusText.className = 'font-medium text-emerald-400';
      qrLoading.classList.add('hidden');
      qrWrapper.classList.add('hidden');
      connectedView.classList.remove('hidden');
      break;

    case 'qr_ready':
      waStatusDot.classList.add('bg-amber-400', 'animate-ping');
      waStatusText.textContent = 'Scan QR to Pair';
      waStatusText.className = 'font-medium text-amber-400';
      qrLoading.classList.add('hidden');
      qrWrapper.classList.remove('hidden');
      connectedView.classList.add('hidden');
      break;

    case 'connecting':
      waStatusDot.classList.add('bg-blue-400', 'animate-pulse');
      waStatusText.textContent = 'Connecting...';
      waStatusText.className = 'font-medium text-blue-400';
      qrLoading.classList.remove('hidden');
      qrWrapper.classList.add('hidden');
      connectedView.classList.add('hidden');
      break;

    case 'disconnected':
    default:
      waStatusDot.classList.add('bg-rose-500');
      waStatusText.textContent = 'Disconnected';
      waStatusText.className = 'font-medium text-rose-400';
      qrLoading.classList.remove('hidden');
      qrWrapper.classList.add('hidden');
      connectedView.classList.add('hidden');
      break;
  }
}

function renderMessageCard(msg, prepend = true) {
  if (emptyFeedState) {
    emptyFeedState.classList.add('hidden');
  }

  const timeString = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const card = document.createElement('div');
  card.id = `msg-${msg.id}`;
  card.className = 'message-card p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl transition-all duration-300 hover:border-slate-700';

  const groupBadge = msg.isGroup
    ? `<span class="text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-1.5 py-0.5 rounded">Group: ${msg.groupName || 'Group'}</span>`
    : `<span class="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded">Direct</span>`;

  card.innerHTML = `
    <div class="flex items-center justify-between mb-1.5">
      <div class="flex items-center space-x-2">
        <span class="font-bold text-xs sm:text-sm text-slate-100">${escapeHtml(msg.senderName)}</span>
        <span class="text-[11px] text-slate-400">(${escapeHtml(msg.senderPhone)})</span>
        ${groupBadge}
      </div>
      <span class="text-[10px] text-slate-500">${timeString}</span>
    </div>
    <p class="text-xs text-slate-300 mb-2 leading-relaxed">${escapeHtml(msg.text)}</p>
    <div class="flex items-center justify-between pt-1 border-t border-slate-900 text-[11px]">
      <span class="text-slate-500 italic truncate max-w-[70%]">"${escapeHtml(msg.spokenText || msg.text)}"</span>
      <button class="btn-replay px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] transition-colors flex items-center space-x-1">
        <i class="fa-solid fa-rotate-right"></i>
        <span>Replay</span>
      </button>
    </div>
  `;

  // Replay button event
  const btnReplay = card.querySelector('.btn-replay');
  btnReplay.addEventListener('click', () => {
    queueMessageForPlayback(msg);
  });

  if (prepend) {
    messagesList.prepend(card);
  } else {
    messagesList.appendChild(card);
  }

  updateMessageCount();
}

function updateMessageCount() {
  const cards = messagesList.querySelectorAll('.message-card');
  msgCountBadge.textContent = `${cards.length} ${cards.length === 1 ? 'message' : 'messages'}`;
}

function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ----------------------------------------------------
// UI Event Handlers
// ----------------------------------------------------

// Master Loudspeaker Toggle
btnToggleLoudspeaker.addEventListener('click', () => {
  appSettings.autoPlayLoudspeaker = !appSettings.autoPlayLoudspeaker;
  if (appSettings.autoPlayLoudspeaker) {
    btnToggleLoudspeaker.className = 'flex items-center space-x-2 px-4 py-1.5 rounded-lg font-semibold text-xs sm:text-sm bg-brand-600 hover:bg-brand-500 text-white shadow-md shadow-brand-600/30 transition-all active:scale-95';
    loudspeakerIcon.className = 'fa-solid fa-volume-high';
    loudspeakerLabel.textContent = 'Loudspeaker Active';
  } else {
    btnToggleLoudspeaker.className = 'flex items-center space-x-2 px-4 py-1.5 rounded-lg font-semibold text-xs sm:text-sm bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-all active:scale-95';
    loudspeakerIcon.className = 'fa-solid fa-volume-xmark text-rose-400';
    loudspeakerLabel.textContent = 'Muted / Inactive';
  }
});

// Speed & Volume Sliders
rngRate.addEventListener('input', (e) => {
  const val = e.target.value;
  lblSpeedRate.textContent = `${val >= 0 ? '+' : ''}${val}%`;
});

rngVolume.addEventListener('input', (e) => {
  lblVolume.textContent = `${e.target.value}%`;
});

// TTS Provider switch
selTTSProvider.addEventListener('change', (e) => {
  loadVoices(e.target.value);
});

// Save Settings Button
btnSaveSettings.addEventListener('click', async () => {
  const provider = selTTSProvider.value;
  const rateVal = rngRate.value;
  const volVal = rngVolume.value;

  const payload = {
    ttsProvider: provider,
    edgeVoice: provider === 'edge' ? selVoice.value : appSettings.edgeVoice,
    openaiVoice: provider === 'openai' ? selVoice.value : appSettings.openaiVoice,
    elevenlabsVoiceId: provider === 'elevenlabs' ? selVoice.value : appSettings.elevenlabsVoiceId,
    speechRate: `${rateVal >= 0 ? '+' : ''}${rateVal}%`,
    speechVolume: `${volVal >= 0 ? '+' : ''}${volVal}%`,
    announcementTemplate: txtTemplate.value,
    playChime: chkChime.checked,
    ignoreGroups: chkIgnoreGroups.checked,
    autoPlayLoudspeaker: appSettings.autoPlayLoudspeaker,
  };

  try {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (data.success) {
      settingsSavedHint.textContent = '✓ Saved!';
      settingsSavedHint.className = 'text-[11px] text-emerald-400';
      setTimeout(() => { settingsSavedHint.textContent = ''; }, 2000);
    }
  } catch (err) {
    console.error('Failed to save settings:', err);
  }
});

// Simulate Message Trigger
btnSendTest.addEventListener('click', async () => {
  const sender = simSender.value.trim() || 'Sarah Jenkins';
  const phone = simPhone.value.trim() || '+15550192834';
  const message = simText.value.trim() || 'Test message';

  btnSendTest.disabled = true;
  btnSendTest.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Synthesizing & Reading...';

  try {
    await fetch('/api/test-message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sender, phone, message }),
    });
  } catch (err) {
    console.error('Test message trigger failed:', err);
  } finally {
    btnSendTest.disabled = false;
    btnSendTest.innerHTML = '<i class="fa-solid fa-paper-plane mr-1.5"></i> Simulate Incoming WhatsApp Message';
  }
});

// Re-pair session
btnRefreshSession.addEventListener('click', async () => {
  if (confirm('Do you want to refresh the WhatsApp connection and show a new QR code?')) {
    await fetch('/api/restart', { method: 'POST' });
  }
});

// Unlink session
btnUnlink.addEventListener('click', async () => {
  if (confirm('Are you sure you want to log out and unlink WhatsApp?')) {
    await fetch('/api/clear-session', { method: 'POST' });
  }
});

// Clear message feed
btnClearFeed.addEventListener('click', () => {
  messagesList.innerHTML = '';
  if (emptyFeedState) {
    messagesList.appendChild(emptyFeedState);
    emptyFeedState.classList.remove('hidden');
  }
  updateMessageCount();
});

// ----------------------------------------------------
// Socket.io Events
// ----------------------------------------------------
socket.on('init:state', (state) => {
  if (state.settings) {
    appSettings = { ...appSettings, ...state.settings };
    selTTSProvider.value = appSettings.ttsProvider || 'edge';
    txtTemplate.value = appSettings.announcementTemplate || 'Message from {sender}: {message}';
    chkChime.checked = appSettings.playChime !== false;
    chkIgnoreGroups.checked = Boolean(appSettings.ignoreGroups);

    const rateNum = parseInt(appSettings.speechRate || '0', 10);
    rngRate.value = isNaN(rateNum) ? 0 : rateNum;
    lblSpeedRate.textContent = `${rngRate.value >= 0 ? '+' : ''}${rngRate.value}%`;

    loadVoices(appSettings.ttsProvider);
  }

  if (state.status) {
    updateConnectionUI(state.status);
  }

  if (state.qr) {
    qrImage.src = state.qr;
    updateConnectionUI('qr_ready');
  }

  if (state.recentMessages && state.recentMessages.length > 0) {
    state.recentMessages.forEach((msg) => renderMessageCard(msg, true));
  }
});

socket.on('whatsapp:status', (data) => {
  updateConnectionUI(data.status);
});

socket.on('whatsapp:qr', (data) => {
  if (data.qr) {
    qrImage.src = data.qr;
    updateConnectionUI('qr_ready');
  }
});

socket.on('message:received', (message) => {
  renderMessageCard(message, true);
  queueMessageForPlayback(message);
});

socket.on('settings:updated', (newSettings) => {
  appSettings = { ...appSettings, ...newSettings };
});
