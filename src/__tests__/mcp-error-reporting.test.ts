/**
 * An MCP failure says what actually went wrong.
 *
 * Four ways it did not. The code a handler chose was discarded and re-guessed
 * from the message text. A rejected request was reported as still waiting, and
 * its promise never settled. Requests in flight when the socket closed were
 * left pending for ever. And "not connected" covered several different
 * situations while advising on only one (PRODUCT_DESIGN.md > Reporting MCP errors).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const CLIENT = resolve(__dirname, '../../packages/nodus-mcp-server/src/websocket-client.ts')
const SERVER = resolve(__dirname, '../../packages/nodus-mcp-server/src/index.ts')
const HANDLER = resolve(__dirname, '../mcp/messageHandler.ts')

describe('the error code a handler chose', () => {
  const source = readFileSync(HANDLER, 'utf-8')

  it('is used rather than guessed from the message', () => {
    expect(source).toContain('error instanceof McpError')
    expect(source).toContain('createErrorResponse(request.id, error.code, message)')
  })

  it('no longer depends on the message wording', () => {
    expect(source).not.toMatch(/if \(message\.includes\('not found'\)\)/)
  })
})

describe('a connection the user refused', () => {
  const source = readFileSync(CLIENT, 'utf-8')

  // What it carries tells it apart, not how it is worded: a wait names the
  // request it concerns, a refusal names none. The wording was matched instead,
  // so a refusal phrased any other way read as a wait. The rule itself is
  // exercised in mcp-client-connection.test.ts, which drives the logic without
  // a socket; these check that the client acts on it.
  it('is recorded, since the socket stays open and says nothing', () => {
    expect(source).toMatch(/this\.phase\.set\(\{ kind: 'refused'/)
  })

  it('is told apart from a wait, a handshake in flight and an unproven server', () => {
    // The states the reply is chosen from (mcp-client-states.test.ts); each is
    // set where the client learns it
    expect(source).toMatch(/this\.phase\.set\(\{ kind: 'proving' \}\)/)
    expect(source).toMatch(/this\.phase\.set\(\{ kind: 'awaiting-approval' \}\)/)
    expect(source).toMatch(/this\.phase\.set\(\{ kind: 'approved' \}\)/)
    expect(source).toMatch(/this\.phase\.set\(\{ kind: 'server-unproven' \}\)/)
    expect(source).not.toContain('isAwaitingApproval')
  })

  it('fails the requests that will never be answered', () => {
    const block = source.slice(source.indexOf("case 'refused'"))
    expect(block.slice(0, 300)).toContain('rejectAllPending')
  })
})

describe('requests in flight when the socket closes', () => {
  const source = readFileSync(CLIENT, 'utf-8')

  it('are rejected rather than left pending', () => {
    expect(source).toContain('rejectAllPending')
    // Anchored on the event, not the variable holding the socket: the client
    // names it `socket` now, so that it can tell a superseded one apart
    const closeBlock = source.slice(source.indexOf("on('close'"))
    expect(closeBlock.slice(0, 600)).toContain('rejectAllPending')
  })

  it('clears the pending map, so a reconnect starts clean', () => {
    const helper = source.slice(source.indexOf('private rejectAllPending'))
    expect(helper.slice(0, 400)).toContain('this.pendingRequests.clear()')
  })
})

describe('the not-connected message', () => {
  const source = readFileSync(SERVER, 'utf-8')
  const client = readFileSync(CLIENT, 'utf-8')

  it('is chosen from the state the handshake settled in', () => {
    expect(source).toContain('await this.wsClient.ensureConnected()')
    expect(source).toContain('notConnectedMessage(')
    expect(client).toMatch(/this\.phase\.settled\(HANDSHAKE_WAIT_MS\)/)
  })

  it('is no longer written out case by case in the tool handler', () => {
    expect(source).not.toMatch(/Forget this client/)
    expect(source).not.toMatch(/Waiting for this connection to be approved/)
  })
})
