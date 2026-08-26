const axios = require('axios');

async function testAll() {
  const BASE_URL = 'http://localhost:3000';
  console.log('Testing WhatsApp TTS Loudspeaker Server endpoints...\n');

  // 1. Health
  const healthRes = await axios.get(`${BASE_URL}/api/health`);
  console.log('✅ 1. Health Check:', healthRes.data);

  // 2. Status & QR
  const statusRes = await axios.get(`${BASE_URL}/api/status`);
  console.log('✅ 2. Status:', {
    whatsappStatus: statusRes.data.whatsappStatus,
    qrAvailable: Boolean(statusRes.data.qr),
    ttsProvider: statusRes.data.settings.ttsProvider,
  });

  // 3. Voices List
  const voicesRes = await axios.get(`${BASE_URL}/api/voices?provider=edge`);
  console.log(`✅ 3. Voices Available: ${voicesRes.data.voices.length} neural voices.`);

  // 4. Test Synthesis (Edge-TTS)
  console.log('⏳ 4. Testing Edge Neural TTS Audio Synthesis...');
  const synthRes = await axios.post(`${BASE_URL}/api/synthesize`, {
    text: 'WhatsApp Loudspeaker is ready for real time voice announcements.',
    voice: 'en-US-AriaNeural',
  });
  console.log('✅ 4. TTS Audio Synthesized! Base64 size:', synthRes.data.audioBase64.length, 'bytes.');

  // 5. Simulate Incoming WhatsApp Message
  console.log('⏳ 5. Simulating Incoming WhatsApp Message...');
  const simRes = await axios.post(`${BASE_URL}/api/test-message`, {
    sender: 'Alex Morgan',
    phone: '+14155552671',
    message: 'Hey! The cloud loudspeaker application is running smoothly.',
  });
  console.log('✅ 5. Simulated Message Broadcasted:', simRes.data.payload.spokenText);

  console.log('\n🎉 ALL AUTOMATED TESTS PASSED SUCCESSFULLY!');
}

testAll().catch((err) => {
  console.error('❌ Test failed:', err.response?.data || err.message);
  process.exit(1);
});
