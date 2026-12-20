// @vitest-environment node
/**
 * A connection attempt to a program that accepts the connection and never
 * answers the WebSocket upgrade ends, rather than waiting for ever.
 *
 * Nodus may leave its server file behind when it crashes, and another program
 * may later hold that port. The client set no handshake timeout, so the
 * attempt never settled: startup never reached the stdio transport, and every
 * tool call joined the attempt that never finished (PRODUCT_DESIGN.md >
 * Reconnecting to Nodus).
 */
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import { createServer, type Server, type Socket } from 'node:net'
import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

// The client reads Nodus's server file from the home directory, so the test
// gives it a home of its own
const { home } = vi.hoisted(() => ({
  home: `${process.env.TMPDIR ?? '/tmp'}/nodus-mcp-home-${process.pid}`,
}))

vi.mock('node:os', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:os')>()
  return { ...actual, homedir: () => home }
})

import { NodusWebSocketClient } from '../../packages/nodus-mcp-server/src/websocket-client'

describe('connecting to a port that never answers the upgrade', () => {
  let silent: Server
  const held: Socket[] = []
  let port = 0

  beforeAll(async () => {
    silent = createServer((socket) => {
      // Accept the connection, read nothing back, answer nothing
      held.push(socket)
    })
    await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve))
    port = (silent.address() as { port: number }).port
    mkdirSync(join(home, '.nodus'), { recursive: true })
    writeFileSync(join(home, '.nodus', 'mcp-server.json'), JSON.stringify({ port, secret: 's'.repeat(64) }))
  })

  afterAll(async () => {
    for (const socket of held) socket.destroy()
    await new Promise<void>((resolve) => silent.close(() => resolve()))
    rmSync(home, { recursive: true, force: true })
  })

  it('gives up after the handshake timeout and can try again', async () => {
    const client = new NodusWebSocketClient({ handshakeTimeoutMs: 200 })
    const settle = (p: Promise<void>) =>
      Promise.race([
        p.then(() => 'connected', () => 'failed'),
        new Promise((resolve) => setTimeout(() => resolve('still waiting'), 2000)),
      ])

    expect(await settle(client.connect())).toBe('failed')
    // The failed attempt is over, so a later one starts afresh instead of
    // joining it
    expect(await settle(client.connect())).toBe('failed')
    client.disconnect()
  })
})
