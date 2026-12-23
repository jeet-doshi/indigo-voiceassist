// Turns the readable files in agent/ into the request Bolna expects.
import { readFileSync } from 'node:fs';
import * as cfg from '../agent/config.js';

const read = (f) => readFileSync(new URL(`../agent/${f}`, import.meta.url), 'utf8').trim();
export const TOOL_NAMES = ['get_booking', 'get_alternative_flights', 'rebook_flight', 'refund_booking'];
export const loadTool = (name) => JSON.parse(read(`tools/${name}.json`));

export function buildPrompts(hasTransfer) {
  const en = read('system-prompt.md').replace('{{HANDOFF_SECTION}}', () => read(hasTransfer ? 'handoff-available.md' : 'handoff-unavailable.md'));
  return { en, hi: `${en}\n\n${read('hindi-style.md')}` };
}

export function buildAgentPayload({ mesaKey, mesaBaseUrl, transferNumber }) {
  if (!mesaKey) throw new Error('MESA_API_KEY is missing from .env');
  if (transferNumber && !/^\+[1-9]\d{7,14}$/.test(transferNumber)) {
    throw new Error('TRANSFER_PHONE_NUMBER must include the country code, for example +91XXXXXXXXXX');
  }
  const prompts = buildPrompts(Boolean(transferNumber));
  const tools = [];
  const tools_params = {};

  for (const name of TOOL_NAMES) {
    const { value, ...definition } = loadTool(name);
    tools.push({ ...definition, pre_call_message: { en: definition.pre_call_message, hi: cfg.HINDI_WAIT_LINES[name] } });
    tools_params[name] = {
      ...value,
      url: mesaBaseUrl ? value.url.replace(/^.*\/v1/, mesaBaseUrl.replace(/\/$/, '')) : value.url,
      api_token: `Bearer ${mesaKey}`,
    };
  }

  if (transferNumber) {
    tools.push({
      name: 'transfer_call',
      key: 'transfer_call',
      description: 'Use this when the passenger asks for a human, when verification has failed twice, or when they accept your offer of a colleague. After this, use no other tool.',
      pre_call_message: { en: "Of course. I'm connecting you to a colleague now. Please stay on the line.", hi: 'जी बिल्कुल। मैं आपको अपने सहकर्मी से जोड़ रही हूँ। कृपया लाइन पर बने रहिए।' },
      parameters: {
        type: 'object',
        properties: {
          call_sid: { type: 'string', description: 'unique call id' },
          reason: { type: 'string', description: 'Why the passenger needs a human, in a few words.' },
          summary: { type: 'string', description: 'Short summary: verified or not, booking details only if verified, language, complaint, mood, options offered, actions tried.' },
        },
        required: ['call_sid'],
      },
    });
    tools_params.transfer_call = {
      method: 'POST', url: null, api_token: null,
      param: JSON.stringify({ call_transfer_number: transferNumber, call_sid: '%(call_sid)s' }),
    };
  }

  const language = (code) => ({
    transcriber: { ...cfg.TRANSCRIBER, language: code },
    synthesizer: cfg.VOICE[code],
    system_prompt: prompts[code],
    welcome_message: cfg.WELCOME[code],
    agent_name: code === 'hi' ? 'मीरा' : 'Meera',
  });

  return {
    agent_config: {
      agent_name: cfg.AGENT_NAME,
      agent_welcome_message: cfg.WELCOME.en,
      agent_type: 'other',
      call_summary_enabled: true,
      tasks: [{
        task_type: 'conversation',
        toolchain: { execution: 'parallel', pipelines: [['transcriber', 'llm', 'synthesizer']] },
        tools_config: {
          llm_agent: { agent_type: 'simple_llm_agent', agent_flow_type: 'streaming', llm_config: cfg.LLM },
          transcriber: cfg.TRANSCRIBER,
          synthesizer: cfg.VOICE.en,
          input: { provider: 'plivo', format: 'wav' },
          output: { provider: 'plivo', format: 'wav' },
          api_tools: { tools, tools_params },
          multilingual_config: {
            enabled: true, active_language: 'en', language_switch_trigger: 'requested_or_auto_detected',
            languages: { en: language('en'), hi: language('hi') },
          },
        },
        task_config: cfg.CALL_SETTINGS,
      }],
    },
    agent_prompts: { task_1: { system_prompt: prompts.en } },
  };
}
