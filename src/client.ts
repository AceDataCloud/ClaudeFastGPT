export type PromptInput = { model?: string; prompt: string; system?: string };
export type MessageInput = PromptInput & { maxOutputTokens?: number; confirmed?: boolean };
export type MessageOutput = {
  answer: string;
  requestedModel: string;
  reportedModel: string;
  status: 'completed' | 'length';
  inputTokens: number | null;
  outputTokens: number | null;
  traceId: string;
};
export type CountOutput = { requestedModel: string; inputTokens: number; traceId: string };

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
function tokenCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}
function validate(input: PromptInput, apiKey: string): { model: string; prompt: string; system: string; key: string } {
  const key = apiKey.trim();
  if (!key || /^Bearer\s/i.test(key)) throw new Error('Enter the application API key without the Bearer prefix.');
  if (input.system != null && typeof input.system !== 'string') throw new Error('Enter system text up to 4000 characters.');
  const model = input.model == null ? 'claude-sonnet-4-6' : typeof input.model === 'string' ? input.model.trim() : '';
  const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
  const system = (input.system ?? '').trim();
  if (!/^claude-[A-Za-z0-9][A-Za-z0-9:._-]{0,120}$/.test(model)) throw new Error('Enter a valid Claude model name.');
  if (!prompt || prompt.length > 8000) throw new Error('Enter text up to 8000 characters.');
  if (system.length > 4000) throw new Error('Enter system text up to 4000 characters.');
  return { model, prompt, system, key };
}
async function post(path: string, key: string, payload: unknown): Promise<{ body: Record<string, unknown>; traceId: string }> {
  let response: Response;
  try {
    response = await fetch('https://api.acedata.cloud' + path, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'anthropic-version': '2023-06-01' },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(60_000)
    });
  } catch {
    throw new Error('Could not confirm the Claude request. Check the original application request before retrying.');
  }
  if (!response.ok) throw new Error(`Ace Data Cloud HTTP ${response.status}. Check application access and the original request.`);
  let raw: unknown;
  try {
    raw = await response.json();
  } catch {
    throw new Error('Ace Data Cloud returned invalid JSON.');
  }
  const body = object(raw);
  if (!body || body.error) throw new Error('Ace Data Cloud did not return a usable response.');
  const traceId = typeof body.trace_id === 'string' ? body.trace_id : response.headers.get('x-trace-id') ?? '';
  return { body, traceId };
}

export async function createMessage(input: MessageInput, apiKey: string): Promise<MessageOutput> {
  const { model, prompt, system, key } = validate(input, apiKey);
  const maxOutputTokens = input.maxOutputTokens ?? 1024;
  if (!Number.isInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 4096) {
    throw new Error('Set the output token limit between 1 and 4096.');
  }
  if (input.confirmed !== true) throw new Error('Confirm the billable request before running this tool.');
  const { body, traceId } = await post('/v1/messages', key, {
    model,
    messages: [{ role: 'user', content: prompt }],
    max_tokens: maxOutputTokens,
    stream: false,
    ...(system ? { system } : {})
  });
  const reason = body.stop_reason;
  if (body.type !== 'message' || body.role !== 'assistant' || !Array.isArray(body.content) ||
      (reason !== 'end_turn' && reason !== 'stop_sequence' && reason !== 'max_tokens') ||
      typeof body.model !== 'string' || !body.model) {
    throw new Error('Ace Data Cloud did not return a usable final Claude text message.');
  }
  const pieces = body.content.map(object).filter(part => part?.type === 'text' && typeof part.text === 'string' && part.text.trim())
    .map(part => part!.text as string);
  if (!pieces.length) throw new Error('Ace Data Cloud did not return a usable final Claude text message.');
  const usage = object(body.usage);
  return { answer: pieces.join('\n'), requestedModel: model, reportedModel: body.model,
    status: reason === 'max_tokens' ? 'length' : 'completed', inputTokens: tokenCount(usage?.input_tokens),
    outputTokens: tokenCount(usage?.output_tokens), traceId };
}

export async function countTokens(input: PromptInput, apiKey: string): Promise<CountOutput> {
  const { model, prompt, system, key } = validate(input, apiKey);
  const { body, traceId } = await post('/v1/messages/count_tokens', key, {
    model, messages: [{ role: 'user', content: prompt }], ...(system ? { system } : {})
  });
  const count = tokenCount(body.input_tokens);
  if (count === null) throw new Error('Ace Data Cloud did not return a valid input token count.');
  return { requestedModel: model, inputTokens: count, traceId };
}
