/**
 * An OpenAI-compatible chat reply that stops mid-stream is an error, as a
 * completion that stops mid-stream already was
 * (PRODUCT_DESIGN.md > Streaming responses).
 *
 * chat(), the request every agent run makes, accepted whatever had arrived:
 * a gateway that cut the stream returned partial text, or a tool call with
 * half its arguments, as a successful reply, and the retry never saw an error.
 */
import { describe, it, expect, vi } from 'vitest'

const stream = vi.hoisted(() => vi.fn())
vi.mock('../llm/providers/http', () => ({ httpFetch: vi.fn(), httpStreamFetch: stream }))

import { OpenAICompatibleProvider } from '../llm/providers/openai-compatible'

function provider() {
  const p = new OpenAICompatibleProvider()
  p.configure({ baseUrl: 'https://api.example.org/v1', model: 'm' })
  return p
}

function serves(...events: string[]) {
  stream.mockImplementation(async (_url: string, opts: { onChunk: (c: string) => void }) => {
    for (const e of events) opts.onChunk(`data: ${e}\n\n`)
    return 200
  })
}

const toolDelta = (args: string) =>
  JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'create_node', arguments: args } }] } }] })

describe('a streamed chat reply', () => {
  it('fails when the stream stops before it is complete', async () => {
    serves(toolDelta('{"title": "Half'))
    await expect(provider().chat({ messages: [{ role: 'user', content: 'hi' }] })).rejects.toThrow(/ended before it was complete/)
  })

  it('is read whole when it completes', async () => {
    serves(toolDelta('{"title": "Whole"}'), '[DONE]')
    const { message } = await provider().chat({ messages: [{ role: 'user', content: 'hi' }] })
    expect(message.tool_calls?.[0].function.name).toBe('create_node')
  })
})
