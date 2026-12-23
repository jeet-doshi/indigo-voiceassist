// Every tunable setting for the voice agent, in one place.

export const AGENT_NAME = 'Indigo VoiceAssist';

export const WELCOME = {
  en: "Hello, this is Meera, IndiGo's virtual assistant. I'm calling about a cancellation that affects your upcoming flight, and I'd like to help you sort it out. Could you please tell me your booking reference and last name?",
  hi: 'नमस्ते, मैं मीरा, IndiGo की वर्चुअल असिस्टेंट बोल रही हूँ। आपकी आने वाली फ्लाइट के कैंसिलेशन के बारे में कॉल किया है, और मैं आपकी मदद करना चाहती हूँ। क्या आप अपना बुकिंग रेफरेंस और सरनेम बता सकते हैं?',
};

export const LLM = { provider: 'openai', model: 'gpt-4.1', temperature: 0.2, max_tokens: 250 };

// One voice for both languages, so the agent does not change personality mid-call.
const voice = (language) => ({
  provider: 'sarvam',
  provider_config: { voice: 'Priya', voice_id: 'priya', model: 'bulbul:v3', language, speed: 1 },
  stream: true,
  buffer_size: 200,
  audio_format: 'wav',
});
export const VOICE = { en: voice('en'), hi: voice('hi') };

export const TRANSCRIBER = {
  provider: 'deepgram', model: 'nova-3', language: 'en', stream: true,
  encoding: 'linear16', sampling_rate: 16000, endpointing: 250,
  keywords: 'IndiGo,PNR,refund,rebook,option',
};

// Hindi lines spoken while a tool runs. The English ones come from the assignment's tool JSON.
export const HINDI_WAIT_LINES = {
  get_booking: 'धन्यवाद। एक मिनट, मैं आपकी बुकिंग देख रही हूँ।',
  get_alternative_flights: 'मैं आपके लिए दूसरी फ्लाइट्स देख रही हूँ।',
  rebook_flight: 'जी, मैं आपको उस फ्लाइट में शिफ्ट कर रही हूँ।',
  refund_booking: 'जी, मैं आपका रिफंड शुरू कर रही हूँ।',
};

export const CALL_SETTINGS = {
  call_terminate: 600,
  hangup_after_silence: 25,
  hangup_after_LLMCall: true,
  call_cancellation_prompt:
    'End the call only if the matter is finished (rebooking or refund read back, callback noted, or team request noted) AND the passenger has said they need nothing else or has said goodbye. Never end the call while a question is open, during verification, while choosing a flight, or while a transfer is in progress.',
  number_of_words_for_interruption: 2,
  check_if_user_online: true,
  trigger_user_online_message_after: 10,
  check_user_online_message: { en: 'Are you still there?', hi: 'क्या आप लाइन पर हैं?' },
  ambient_noise: false,
  backchanneling: false,
  voicemail: true,
  auto_reschedule: true, // Bolna beta feature: calls back at the time the passenger asked for (phone calls only)
};

// Questions Bolna answers from the transcript after each call. These are AI estimates, and the dashboard says so.
const choice = (name, question, options) => ({
  name, question, is_objective: true, is_subjective: false,
  objective_options: Object.entries(options).map(([value, condition]) => ({ value, condition })),
});
const text = (name, question) => ({ name, question, is_objective: false, is_subjective: true, subjective_type: 'text' });
export const EXTRACTIONS = [
  choice('Language', 'Which language did the passenger mainly speak?', {
    english: 'Only or almost only English', hindi: 'Only or almost only Hindi', mixed: 'A real mixture of Hindi and English, or a full switch between them',
  }),
  choice('Sentiment', "What was the passenger's overall mood?", {
    positive: 'Friendly, relieved or thankful', neutral: 'Calm and matter of fact', frustrated: 'Annoyed, stressed or upset', angry: 'Shouting, insulting or very angry',
  }),
  choice('Escalation Reason', 'Why did the call need a human?', {
    none: 'No human was asked for or needed', asked_for_human: 'The passenger asked for a person', verification_failed: 'Booking reference and last name failed twice',
    system_error: 'A booking system error stopped the call', outside_scope: 'The passenger needed help the agent cannot give',
  }),
  text('Callback Time', 'If the passenger said they were busy and asked for a call back, what exact day and time did they agree? Reply "none" if no call back was requested.'),
  text('Main Complaint', "What was the passenger's main complaint, in under 15 words? Reply \"none\" if there was none."),
  text('Handoff Brief', 'Write a brief for a human colleague in under 70 words: whether verified, booking details only if verified, language, main complaint, mood, options offered, actions tried, and what the passenger needs next. Use only facts from the transcript.'),
];
