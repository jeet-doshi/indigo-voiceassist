// Every tunable setting for the voice agent, in one place.

export const AGENT_NAME = 'Indigo VoiceAssist';

// Spoken by Bolna as soon as the call connects. The prompt tells the agent not to repeat it.
export const WELCOME = {
  en: "Hello! This is Meera from IndiGo, calling about your recent booking. Do you have your PNR handy?",
  hi: 'नमस्ते! मैं IndiGo से मीरा बोल रही हूँ, आपकी हाल की बुकिंग के बारे में। क्या आपका PNR आपके पास है?',
};

export const LLM = { provider: 'openai', model: 'gpt-4.1', temperature: 0.2, max_tokens: 250 };

// Sarvam customer-support voices. Same persona, Ishita, in both, so she does not change mid-call.
// The Hindi one is made for Hindi mixed with English.
const voice = (name, voice_id, language) => ({
  provider: 'sarvam',
  provider_config: { voice: name, voice_id, model: 'bulbul:v4-flash', language, speed: 1 },
  stream: true,
  buffer_size: 200,
  audio_format: 'wav',
});
export const VOICE = {
  en: voice('Ishita (Customer)', 'ishita_en_customer', 'en'),
  hi: voice('Ishita (Customer)', 'ishita_enhi_customer', 'hi'),
};

export const TRANSCRIBER = {
  provider: 'deepgram', model: 'nova-3', language: 'en', stream: true,
  encoding: 'linear16', sampling_rate: 16000, endpointing: 500, // silence (ms) before a pause counts as finished; 250 cut people off while spelling
  // Product words, plus common Indian surnames so names are heard correctly
  keywords: 'IndiGo,PNR,refund,rebook,Sharma,Verma,Gupta,Agarwal,Singh,Kumar,Patel,Shah,Mehta,Joshi,Das,Dey,Ghosh,Banerjee,Mukherjee,Reddy,Rao,Naidu,Iyer,Nair,Menon,Pillai,Khan,Ahmed,Kaur,Gill,Mishra,Pandey,Tiwari,Yadav,Jain,Desai,Kulkarni,Patil,Fernandes,Thomas',
};

// Short lines spoken while a tool runs. These replace the assignment's sample lines, which sounded scripted.
export const WAIT_LINES = {
  get_booking: { en: 'Okay, let me pull that up.', hi: 'ठीक है, मैं अभी देखती हूँ।' },
  get_alternative_flights: { en: 'Just a moment.', hi: 'बस एक सेकंड।' },
  rebook_flight: { en: "Great, I'm booking that for you now.", hi: 'जी, मैं अभी बुक कर देती हूँ।' },
  refund_booking: { en: 'Sure, let me raise that refund for you.', hi: 'जी, मैं आपका रिफंड शुरू कर देती हूँ।' },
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
