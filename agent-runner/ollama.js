const HOST = process.env.OLLAMA_HOST || 'http://localhost:11434';
const MODEL = process.env.OLLAMA_MODEL || 'qwen3:14b';
// Playwright snapshots are long. Ollama's default context is small, so raise it.
const NUM_CTX = Number(process.env.OLLAMA_NUM_CTX || 16384);

const ANTHROPIC_API_URL = process.env.ANTHROPIC_API_URL || 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5';
const ANTHROPIC_KEY = process.env.KEY || process.env.ANTHROPIC_API_KEY;
const ANTHROPIC_WORKSPACE = process.env.WS || process.env.ANTHROPIC_WORKSPACE_ID;
const USE_ANTHROPIC = process.env.MODEL_PROVIDER === 'anthropic';
// Price in USD per million tokens. Cache read/write tokens are not priced here (only input and output are).
const INPUT_USD_PER_MTOK = Number(process.env.ANTHROPIC_INPUT_USD_PER_MTOK || 0.1);
const OUTPUT_USD_PER_MTOK = Number(process.env.ANTHROPIC_OUTPUT_USD_PER_MTOK || 0.5);
const costUsd = (input, output) => (input * INPUT_USD_PER_MTOK + output * OUTPUT_USD_PER_MTOK) / 1_000_000;
const usd = (n) => `$${n.toFixed(6)}`;

let usage = {
  apiCalls: 0,
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

const printUsage = (data) => {
  const current = data.usage || {};
  const input = Number(current.input_tokens || 0);
  const output = Number(current.output_tokens || 0);
  const cacheRead = Number(current.cache_read_input_tokens || 0);
  const cacheWrite = Number(current.cache_creation_input_tokens || 0);
  usage.apiCalls++;
  usage.inputTokens += input;
  usage.outputTokens += output;
  usage.cacheReadTokens += cacheRead;
  usage.cacheWriteTokens += cacheWrite;

  console.log(
    `      [Anthropic usage] this call: ${input} input + ${output} output tokens` +
    `; cumulative: ${usage.inputTokens} input + ${usage.outputTokens} output` +
    ` (${usage.cacheReadTokens} cache read, ${usage.cacheWriteTokens} cache write, ${usage.apiCalls} API calls)` +
    `; cost so far: ${usd(costUsd(usage.inputTokens, usage.outputTokens))}` +
    '; workspace credits: provider-reported workspace credit total not returned by Messages API',
  );
};

/** Final summary of every Anthropic call made in this run. Prints nothing for Ollama or when no call was made. */
const printTotalUsage = () => {
  if (!USE_ANTHROPIC || usage.apiCalls === 0) return;
  console.log(
    `\n[Anthropic usage - total] model ${ANTHROPIC_MODEL}, ${usage.apiCalls} API calls\n` +
    `      input tokens : ${usage.inputTokens}\n` +
    `      output tokens: ${usage.outputTokens}\n` +
    `      total tokens : ${usage.inputTokens + usage.outputTokens}\n` +
    `      cache read   : ${usage.cacheReadTokens}, cache write: ${usage.cacheWriteTokens}\n` +
    `      input cost   : ${usd((usage.inputTokens * INPUT_USD_PER_MTOK) / 1_000_000)} (${INPUT_USD_PER_MTOK} USD per million input tokens)\n` +
    `      output cost  : ${usd((usage.outputTokens * OUTPUT_USD_PER_MTOK) / 1_000_000)} (${OUTPUT_USD_PER_MTOK} USD per million output tokens)\n` +
    `      total cost   : ${usd(costUsd(usage.inputTokens, usage.outputTokens))}`,
  );
};

const stripThinking = (s) => (s || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();

function anthropicMessages(messages) {
  const output = [];
  for (const message of messages) {
    if (message.role === 'system') continue;

    if (message.role === 'tool') {
      output.push({
        role: 'user',
        content: [{
          type: 'tool_result',
          tool_use_id: message.tool_use_id,
          content: String(message.content || ''),
          is_error: false,
        }],
      });
      continue;
    }

    if (message.role === 'assistant') {
      const content = [];
      if (message.content) content.push({ type: 'text', text: String(message.content) });
      for (const call of message.tool_calls || []) {
        content.push({
          type: 'tool_use',
          id: call.id,
          name: call.function.name,
          input: call.function.arguments || {},
        });
      }
      output.push({ role: 'assistant', content });
      continue;
    }

    output.push({
      role: message.role === 'assistant' ? 'assistant' : 'user',
      content: String(message.content || ''),
    });
  }
  return output;
}

async function chatAnthropic(messages, opts = {}) {
  if (!ANTHROPIC_KEY) {
    throw new Error(
      'ANTHROPIC_API_KEY/KEY is missing. Set KEY for the API key and optionally WS for the workspace ID.',
    );
  }

  const systemParts = messages
    .filter((message) => message.role === 'system')
    .map((message) => String(message.content || ''));

  if (opts.schema) {
    systemParts.push(
      'Return only one valid JSON object that follows this JSON Schema exactly. ' +
      'Do not wrap the JSON in Markdown or add explanation.\n' +
      JSON.stringify(opts.schema),
    );
  }

  const tools = (opts.tools || []).map((tool) => ({
    name: tool.function.name,
    description: tool.function.description || '',
    input_schema: tool.function.parameters || {
      type: 'object',
      properties: {},
    },
  }));

  const headers = {
    'x-api-key': ANTHROPIC_KEY,
    'anthropic-version': process.env.ANTHROPIC_VERSION || '2023-06-01',
    'content-type': 'application/json',
  };
  if (ANTHROPIC_WORKSPACE) headers['anthropic-workspace-id'] = ANTHROPIC_WORKSPACE;

  let res;
  try {
    res = await fetch(ANTHROPIC_API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: ANTHROPIC_MODEL,
        max_tokens: Number(process.env.ANTHROPIC_MAX_TOKENS || 8192),
        ...(systemParts.length ? { system: systemParts.join('\n\n') } : {}),
        messages: anthropicMessages(messages),
        ...(tools.length ? { tools } : {}),
      }),
      signal: AbortSignal.timeout(10 * 60_000),
    });
  } catch (e) {
    throw new Error(`Cannot reach Anthropic Messages API: ${e.message}`);
  }

  const body = await res.text();
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    throw new Error(`Anthropic returned non-JSON HTTP ${res.status}: ${body.slice(0, 300)}`);
  }
  if (!res.ok) {
    throw new Error(`Anthropic returned ${res.status}: ${JSON.stringify(data.error || data).slice(0, 500)}`);
  }

  printUsage(data);

  const text = (data.content || [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('');

  const toolCalls = (data.content || [])
    .filter((block) => block.type === 'tool_use')
    .map((block) => ({
      id: block.id,
      function: {
        name: block.name,
        arguments: block.input || {},
      },
    }));

  return { content: text, tool_calls: toolCalls };
}

/**
 * One chat call to a local Ollama server. Returns the assistant message
 * ({ content, tool_calls? }).
 *   messages: [{ role: 'system' | 'user' | 'assistant' | 'tool', content, ... }]
 *   opts.schema: JSON schema that forces structured output (cannot be combined with tools)
 *   opts.tools:  Ollama tool definitions, so the model can call them
 */
async function chatMessage(messages, opts = {}) {
  if (USE_ANTHROPIC) {
    return chatAnthropic(messages, opts);
  }

  let res;
  try {
    res = await fetch(`${HOST}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        messages,
        stream: false,
        think: false, // qwen3: skip the long reasoning trace, we want the answer
        ...(opts.schema ? { format: opts.schema } : {}),
        ...(opts.tools && opts.tools.length ? { tools: opts.tools } : {}),
        options: { temperature: 0, num_ctx: NUM_CTX },
      }),
      signal: AbortSignal.timeout(10 * 60_000),
    });
  } catch (e) {
    throw new Error(
      `Cannot reach Ollama at ${HOST}. Is it running (ollama serve) and is "${MODEL}" pulled? (${e.message})`,
    );
  }
  if (!res.ok) {
    throw new Error(`Ollama returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const data = await res.json();
  const msg = data.message || {};
  return { ...msg, content: stripThinking(msg.content) };
}

/** Plain text (or schema-constrained JSON text) answer. */
async function chat(messages, schema) {
  return (await chatMessage(messages, { schema })).content;
}

const ACTIVE_MODEL = USE_ANTHROPIC ? ANTHROPIC_MODEL : MODEL;

module.exports = { chat, chatMessage, printTotalUsage, MODEL: ACTIVE_MODEL };
