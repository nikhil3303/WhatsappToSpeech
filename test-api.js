const axios = require('axios');

async function testAll() {
  const BASE_URL = 'http://localhost:3000';
  console.log('Testing WhatsApp TTS Loudspeaker Server with ElevenLabs...\n');

  // 1. Health
  const healthRes = await axios.get(`${BASE_URL}/api/health`);
  console.log('✅ 1. Health Check:', healthRes.data);

  // 2. Status
  const statusRes = await axios.get(`${BASE_URL}/api/status`);
  console.log('✅ 2. Status:', {
    whatsappStatus: statusRes.data.whatsappStatus,
    qrAvailable: Boolean(statusRes.data.qr),
    ttsProvider: statusRes.data.settings.ttsProvider,
    elevenlabsVoiceId: statusRes.data.settings.elevenlabsVoiceId,
  });

  // 3. Voices List (ElevenLabs)
  const voicesRes = await axios.get(`${BASE_URL}/api/voices?provider=elevenlabs`);
  console.log(`✅ 3. ElevenLabs Voices Available: ${voicesRes.data.voices.length} female voices.`);
  voicesRes.data.voices.forEach((v) => console.log(`   - ${v.name} (ID: ${v.id})`));

  // 4. Test Synthesis (ElevenLabs Female Voice)
  console.log('\n⏳ 4. Testing ElevenLabs Female Voice (Bella) Synthesis...');
  const synthRes = await axios.post(`${BASE_URL}/api/synthesize`, {
    text: 'Hello! Eleven Labs female voice is reading your WhatsApp message.',
    provider: 'elevenlabs',
    voice: 'EXAVITQu4vr4xnSDxMaL', // Bella
  });
  console.log('✅ 4. ElevenLabs Audio Synthesized! Base64 size:', synthRes.data.audioBase64.length, 'bytes.');

  // 5. Simulate Incoming WhatsApp Message with ElevenLabs
  console.log('\n⏳ 5. Simulating Incoming WhatsApp Message with ElevenLabs Female Voice...');
  const simRes = await axios.post(`${BASE_URL}/api/test-message`, {
    sender: 'Emma Watson',
    phone: '+14155550999',
    message: 'Hey there! Your ElevenLabs female voice loudspeaker is configured and working perfectly.',
  });
  console.log('✅ 5. Simulated Message Broadcasted:', simRes.data.payload.spokenText);
  console.log('   Audio generated:', Boolean(simRes.data.payload.audioBase64));

  console.log('\n🎉 ALL ELEVENLABS FEMALE VOICE TESTS PASSED SUCCESSFULLY!');
}

testAll().catch((err) => {
  console.error('❌ Test failed:', err.response?.data || err.message);
  process.exit(1);
});
