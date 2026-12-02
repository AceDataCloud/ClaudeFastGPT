import { afterEach, expect, test, vi } from 'vitest';
import { countTokens, createMessage } from './client.js';

const input = { model: 'claude-sonnet-4-6', prompt: 'Summarize these notes.', system: 'Be concise.', maxOutputTokens: 512, confirmed: true };
const message = { type: 'message', role: 'assistant', model: 'claude-sonnet-4-6', stop_reason: 'end_turn',
  content: [{ type: 'thinking', thinking: 'hidden reasoning' }, { type: 'text', text: 'Summary.' }], usage: { input_tokens: 8, output_tokens: 3 } };
afterEach(() => vi.unstubAllGlobals());

test('Messages sends one bounded request and returns text and usage', async () => {
  const mock = vi.fn().mockResolvedValue(Response.json(message, { headers: { 'x-trace-id': 'trace-fixture' } }));
  vi.stubGlobal('fetch', mock);
  const result = await createMessage(input, 'fixture-key');
  expect(result).toEqual({ answer: 'Summary.', requestedModel: input.model, reportedModel: input.model, status: 'completed', inputTokens: 8, outputTokens: 3, traceId: 'trace-fixture' });
  expect(JSON.stringify(result)).not.toContain('hidden reasoning');
  expect(mock).toHaveBeenCalledTimes(1);
  const [url, options] = mock.mock.calls[0]!;
  expect(url).toBe('https://api.acedata.cloud/v1/messages');
  expect(options.redirect).toBe('error');
  expect(options.headers.Authorization).toBe('Bearer fixture-key');
  expect(options.headers['anthropic-version']).toBe('2023-06-01');
  expect(JSON.parse(options.body)).toEqual({ model: input.model, messages: [{ role: 'user', content: input.prompt }], max_tokens: 512, stream: false, system: input.system });
});

test('token count uses the count endpoint without generation fields', async () => {
  const mock = vi.fn().mockResolvedValue(Response.json({ input_tokens: 11 }));
  vi.stubGlobal('fetch', mock);
  await expect(countTokens({ ...input, system: '' }, 'fixture-key')).resolves.toEqual({ requestedModel: input.model, inputTokens: 11, traceId: '' });
  const [url, options] = mock.mock.calls[0]!;
  expect(url).toBe('https://api.acedata.cloud/v1/messages/count_tokens');
  expect(JSON.parse(options.body)).toEqual({ model: input.model, messages: [{ role: 'user', content: input.prompt }] });
  expect(mock).toHaveBeenCalledTimes(1);
});

test('omitted optional inputs receive defaults when the host does not apply schema defaults', async () => {
  const mock = vi.fn().mockResolvedValueOnce(Response.json(message)).mockResolvedValueOnce(Response.json({ input_tokens: 11 }));
  vi.stubGlobal('fetch', mock);
  await expect(createMessage({ prompt: 'Hello', confirmed: true }, 'fixture-key')).resolves.toMatchObject({ requestedModel: 'claude-sonnet-4-6' });
  await expect(countTokens({ prompt: 'Hello' }, 'fixture-key')).resolves.toMatchObject({ requestedModel: 'claude-sonnet-4-6', inputTokens: 11 });
  expect(JSON.parse(mock.mock.calls[0]![1].body)).toEqual({ model: 'claude-sonnet-4-6', messages: [{ role: 'user', content: 'Hello' }], max_tokens: 1024, stream: false });
  expect(JSON.parse(mock.mock.calls[1]![1].body)).toEqual({ model: 'claude-sonnet-4-6', messages: [{ role: 'user', content: 'Hello' }] });
});

test('key, model, input limits and confirmation fail before a request', async () => {
  const mock = vi.fn(); vi.stubGlobal('fetch', mock);
  await expect(createMessage({ ...input, confirmed: false }, 'fixture-key')).rejects.toThrow('Confirm');
  await expect(createMessage({ ...input, maxOutputTokens: 4097 }, 'fixture-key')).rejects.toThrow('4096');
  await expect(countTokens({ ...input, model: 'gpt-4.1' }, 'fixture-key')).rejects.toThrow('Claude model');
  await expect(countTokens({ ...input, prompt: 'x'.repeat(8001) }, 'fixture-key')).rejects.toThrow('8000');
  await expect(countTokens({ ...input, system: 'x'.repeat(4001) }, 'fixture-key')).rejects.toThrow('4000');
  await expect(createMessage(input, 'Bearer fixture-key')).rejects.toThrow('without the Bearer prefix');
  expect(mock).not.toHaveBeenCalled();
});

test('explicitly reports max token truncation and rejects tool-use or refusal', async () => {
  const mock = vi.fn().mockResolvedValueOnce(Response.json({ ...message, stop_reason: 'max_tokens', usage: undefined }))
    .mockResolvedValueOnce(Response.json({ ...message, stop_reason: 'tool_use' }))
    .mockResolvedValueOnce(Response.json({ ...message, stop_reason: 'refusal', content: [] }));
  vi.stubGlobal('fetch', mock);
  await expect(createMessage(input, 'fixture-key')).resolves.toMatchObject({ status: 'length', inputTokens: null, outputTokens: null });
  await expect(createMessage(input, 'fixture-key')).rejects.toThrow('final Claude text message');
  await expect(createMessage(input, 'fixture-key')).rejects.toThrow('final Claude text message');
  expect(mock).toHaveBeenCalledTimes(3);
});

test('token counts must be nonnegative safe integers', async () => {
  const mock = vi.fn().mockResolvedValueOnce(Response.json({ input_tokens: -1 })).mockResolvedValueOnce(Response.json({ input_tokens: 1.5 }));
  vi.stubGlobal('fetch', mock);
  await expect(countTokens(input, 'fixture-key')).rejects.toThrow('valid input token count');
  await expect(countTokens(input, 'fixture-key')).rejects.toThrow('valid input token count');
});

test('access and rate-limit errors omit bodies and do not retry', async () => {
  const mock = vi.fn().mockResolvedValueOnce(Response.json({ error: 'private diagnostic' }, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ error: 'private diagnostic' }, { status: 429 }));
  vi.stubGlobal('fetch', mock);
  await expect(createMessage(input, 'fixture-key')).rejects.toThrow('HTTP 403');
  const limited = countTokens(input, 'fixture-key');
  await expect(limited).rejects.toThrow('HTTP 429');
  await expect(limited).rejects.not.toThrow('private diagnostic');
  expect(mock).toHaveBeenCalledTimes(2);
});

test('ambiguous transport failures make one request and require checking the original', async () => {
  const mock = vi.fn().mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));
  vi.stubGlobal('fetch', mock);
  await expect(createMessage(input, 'fixture-key')).rejects.toThrow('Check the original application request');
  expect(mock).toHaveBeenCalledTimes(1);
});
