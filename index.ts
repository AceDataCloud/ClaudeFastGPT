import {
  createToolHandler, defineToolSet, type InputSchemaMetaType, type OutputSchemaMetaType, type SecretSchemaMetaType
} from '@fastgpt-plugin/sdk-factory';
import z from 'zod';
import { countTokens, createMessage } from './src/client.ts';

const secretSchema = z.object({
  apiKey: z.string().min(1).meta({ title: 'Ace Data Cloud API key', description: 'Application key without Bearer.', isSecret: true } satisfies SecretSchemaMetaType)
});
const fields = {
  model: z.string().trim().min(1).max(128).default('claude-sonnet-4-6').meta({ title: 'Claude model', description: 'A Claude model available to your application.' } satisfies InputSchemaMetaType),
  prompt: z.string().trim().min(1).max(8000).meta({ title: 'Workflow text', description: 'One prompt or text from a preceding workflow node.', isToolParam: true } satisfies InputSchemaMetaType),
  system: z.string().trim().max(4000).default('').meta({ title: 'System instruction', description: 'Optional system text.' } satisfies InputSchemaMetaType)
};
const message = createToolHandler({
  secretSchema,
  inputSchema: z.object({ ...fields,
    maxOutputTokens: z.number().int().min(1).max(4096).default(1024).meta({ title: 'Maximum output tokens' } satisfies InputSchemaMetaType),
    confirmed: z.boolean().default(false).meta({ title: 'Confirm billable request', description: 'Enable after confirming this request can use credits.' } satisfies InputSchemaMetaType)
  }),
  outputSchema: z.object({
    answer: z.string().meta({ title: 'Answer text' } satisfies OutputSchemaMetaType),
    requestedModel: z.string().meta({ title: 'Requested model' } satisfies OutputSchemaMetaType),
    reportedModel: z.string().meta({ title: 'Model reported by the API' } satisfies OutputSchemaMetaType),
    status: z.enum(['completed', 'length']).meta({ title: 'Result status' } satisfies OutputSchemaMetaType),
    inputTokens: z.number().nullable().meta({ title: 'Reported input tokens' } satisfies OutputSchemaMetaType),
    outputTokens: z.number().nullable().meta({ title: 'Reported output tokens' } satisfies OutputSchemaMetaType),
    traceId: z.string().meta({ title: 'Trace ID' } satisfies OutputSchemaMetaType)
  }),
  handler: async (input, ctx) => createMessage(input, ctx.secrets?.apiKey ?? '')
});
const count = createToolHandler({
  secretSchema,
  inputSchema: z.object(fields),
  outputSchema: z.object({
    requestedModel: z.string().meta({ title: 'Requested model' } satisfies OutputSchemaMetaType),
    inputTokens: z.number().int().min(0).meta({ title: 'Input tokens' } satisfies OutputSchemaMetaType),
    traceId: z.string().meta({ title: 'Trace ID' } satisfies OutputSchemaMetaType)
  }),
  handler: async (input, ctx) => countTokens(input, ctx.secrets?.apiKey ?? '')
});
export default defineToolSet({
  manifest: {
    pluginId: 'acedataClaude', version: '0.1.1',
    name: { en: 'Ace Data Cloud Claude Messages', 'zh-CN': 'Ace Data Cloud Claude 消息' },
    description: { en: 'Count input tokens or send one confirmed Claude text message with an Ace application key.', 'zh-CN': '使用 Ace 应用密钥计算输入 token，或确认后发送一次 Claude 文本消息。' },
    versionDescription: { en: 'Honor defaults in the FastGPT host', 'zh-CN': '兼容 FastGPT 宿主默认值' },
    author: 'Ace Data Cloud', repoUrl: 'https://github.com/AceDataCloud/ClaudeFastGPT',
    tutorialUrl: 'https://github.com/AceDataCloud/ClaudeFastGPT#quick-start', tags: ['productivity'], permission: []
  },
  secretSchema,
  children: [
    { id: 'createMessage', name: { en: 'Claude text message', 'zh-CN': 'Claude 文本消息' },
      description: { en: 'Run one stateless Claude Messages text request.', 'zh-CN': '执行一次无状态的 Claude Messages 文本请求。' },
      toolDescription: 'After confirming the credit cost, send one Claude text prompt with an optional system instruction.', handler: message },
    { id: 'countTokens', name: { en: 'Count Claude input tokens', 'zh-CN': '计算 Claude 输入 token' },
      description: { en: 'Count the input tokens for one text prompt.', 'zh-CN': '计算一次文本输入的 token 数。' },
      toolDescription: 'Count input tokens for a Claude text prompt and optional system instruction.', handler: count }
  ]
});
