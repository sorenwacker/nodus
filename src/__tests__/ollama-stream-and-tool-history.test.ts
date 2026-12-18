/**
 * Ollama's streamed completions and its tool-call history
 * (PRODUCT_DESIGN.md > Streaming responses).
 *
 * - The stream reported success for a generation that failed or was cut: an
 *   error line Ollama sends mid-stream was ignored, the closing done line was
 *   never required, and a last line without a trailing newline was dropped.
 * - A tool-call turn was sent back with its arguments as a JSON string, as the
 *   agent keeps them; Ollama's chat API takes an object, so the second request
 *   of a tool loop was refused.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { OllamaProvider } from '../llm/providers/ollama'

const fetchMock = vi.fn()

function streamOf(...chunks: string[]): Response {
  const encoder = new TextEncoder()
  return new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  }))
}

const line = (data: object) => JSON.stringify(data) + '\n'

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

describe('a streamed Ollama completion', () => {
  const generate = () => new OllamaProvider().generate({ prompt: 'hi', onProgress: () => {} })

  it('is complete when the done line arrives, even without a trailing newline', async () => {
    fetchMock.mockResolvedValue(streamOf(line({ response: 'Hel' }), JSON.stringify({ response: 'lo', done: true })))
    await expect(generate()).resolves.toEqual({ content: 'Hello' })
  })

  it('fails on an error line Ollama sends mid-stream', async () => {
    fetchMock.mockResolvedValue(streamOf(line({ response: 'Hel' }), line({ error: 'model runner has unexpectedly stopped' })))
    await expect(generate()).rejects.toThrow('model runner has unexpectedly stopped')
  })

  it('fails when the stream ends before the done line', async () => {
    fetchMock.mockResolvedValue(streamOf(line({ response: 'Hel' })))
    await expect(generate()).rejects.toThrow(/ended before it was complete/)
  })
})

describe('an Ollama chat request with tool-call history', () => {
  it('sends tool-call arguments as objects', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ message: { role: 'assistant', content: 'ok' } })))

    await new OllamaProvider().chat({
      messages: [
        { role: 'user', content: 'connect them' },
        { role: 'assistant', content: '', tool_calls: [
          { id: 'c1', type: 'function', function: { name: 'create_edge', arguments: '{"source":"a","target":"b"}' } },
          { id: 'c2', type: 'function', function: { name: 'think', arguments: 'not json' } },
        ] },
        { role: 'tool', content: 'Created', tool_call_id: 'c1' },
      ],
    } as never)

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.messages[1].tool_calls.map((c: { function: { arguments: unknown } }) => c.function.arguments))
      .toEqual([{ source: 'a', target: 'b' }, {}])
    expect(body.messages[0]).toEqual({ role: 'user', content: 'connect them' })
  })
})
