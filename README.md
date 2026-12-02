# Ace Data Cloud Claude Messages for FastGPT

![Claude](logo.png)

Use a service-scoped Ace Data Cloud application key for Claude Messages text workflows. One tool counts input tokens and another sends one confirmed message. This community integration is maintained by Ace Data Cloud and is not an Anthropic endorsement. [API contract](https://docs.acedata.cloud/openapi/claude.json)

## Quick start

1. Install the plugin and configure an application key that can use the Claude Messages API and your chosen model. [Applications](https://platform.acedata.cloud/console/applications)
2. Select a Claude model available to the application, enter one prompt of up to 8000 characters and an optional system instruction. **Count Claude input tokens** returns the API's input-token count.
3. For **Claude text message**, set an output-token limit and confirm the request may use credits. Run once; downstream nodes receive text, requested and returned model, status, token counts, and trace ID. Status `length` means the output reached its limit.

Calls are stateless and non-streaming. This release does not support attachments, function tools, or multi-turn history. Model availability, access and billing depend on the application and current platform terms. After a timeout, check the original application request before retrying. [Privacy](PRIVACY.md)

## Development

Use Node.js 22+ and pnpm 10. Run `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm run type-check`, `pnpm run build`, `pnpm run check`, and `pnpm run pack`. Tests use fixtures and make no paid requests. [Apache 2.0 license](LICENSE) · [Product artwork](https://cdn.acedata.cloud/8fnw4v.jpg)
