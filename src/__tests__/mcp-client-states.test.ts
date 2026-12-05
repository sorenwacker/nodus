/**
 * A tool call that cannot reach Nodus says which of six states applies, and
 * judges only once the handshake has finished (PRODUCT_DESIGN.md > Reporting
 * MCP errors).
 *
 * It judged as soon as the socket opened, so a trusted client whose token was
 * still on its way was told to approve a prompt Nodus never showed; and every
 * refusal advised forgetting the client in Settings, which applies to neither
 * a declined prompt nor a missing client proof.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  LinkPhase,
  notConnectedMessage,
  shouldConnect,
  type LinkState,
} from '../../packages/nodus-mcp-server/src/connection'

const PROOF_REFUSAL =
  "Nodus refused this connection: the client did not prove it runs under this user's account. Update nodus-mcp-server."

describe('the handshake', () => {
  afterEach(() => vi.useRealTimers())

  it('is waited for, so a trusted client is not told to approve a prompt', async () => {
    const phase = new LinkPhase()
    phase.set({ kind: 'proving' })
    const settled = phase.settled(5000)
    phase.set({ kind: 'approved' })
    expect(await settled).toEqual({ kind: 'approved' })
  })

  it('is judged at once when it has already finished', async () => {
    const phase = new LinkPhase()
    phase.set({ kind: 'awaiting-approval' })
    expect(await phase.settled(5000)).toEqual({ kind: 'awaiting-approval' })
  })

  it('is given up on after the wait, and still reads as unfinished', async () => {
    vi.useFakeTimers()
    const phase = new LinkPhase()
    phase.set({ kind: 'proving' })
    const settled = phase.settled(5000)
    await vi.advanceTimersByTimeAsync(5000)
    expect(await settled).toEqual({ kind: 'proving' })
  })
})

describe('the reply to a tool call that cannot reach Nodus', () => {
  const approvalAdvice = /approve|prompt/i

  it('mentions approval only when Nodus said the connection waits for it', () => {
    expect(notConnectedMessage({ kind: 'awaiting-approval' })).toMatch(/approve it in the prompt Nodus is showing/i)
    const others: LinkState[] = [
      { kind: 'proving' },
      { kind: 'unreachable' },
      { kind: 'dropped' },
      { kind: 'server-unproven' },
      { kind: 'refused', reason: PROOF_REFUSAL },
    ]
    for (const state of others) expect(notConnectedMessage(state)).not.toMatch(approvalAdvice)
  })

  it("quotes Nodus's reason for a refusal and says a restart asks again", () => {
    const message = notConnectedMessage({ kind: 'refused', reason: PROOF_REFUSAL })
    expect(message).toContain(PROOF_REFUSAL)
    expect(message).toMatch(/restart/i)
  })

  it('no longer advises forgetting the client, which fits no refusal', () => {
    for (const reason of [PROOF_REFUSAL, 'Connection rejected by user']) {
      expect(notConnectedMessage({ kind: 'refused', reason })).not.toMatch(/forget/i)
    }
  })

  it('says a server that could not prove itself may be an older Nodus', () => {
    const message = notConnectedMessage({ kind: 'server-unproven' })
    expect(message).toMatch(/could not prove it is Nodus/)
    expect(message).toMatch(/update Nodus/i)
  })

  it('says an unfinished handshake means Nodus did not answer', () => {
    expect(notConnectedMessage({ kind: 'proving' })).toMatch(/did not answer/)
  })

  it('tells never reached apart from dropped', () => {
    expect(notConnectedMessage({ kind: 'unreachable' })).toMatch(/Could not reach Nodus/)
    expect(notConnectedMessage({ kind: 'dropped' })).toMatch(/connection to Nodus dropped/)
  })
})

describe('a tool call', () => {
  it('connects when there is no usable link', () => {
    for (const kind of ['unreachable', 'dropped', 'server-unproven'] as const) {
      expect(shouldConnect({ kind })).toBe(true)
    }
  })

  it('does not replace a connection that is proving itself or waiting for approval', () => {
    expect(shouldConnect({ kind: 'proving' })).toBe(false)
    expect(shouldConnect({ kind: 'awaiting-approval' })).toBe(false)
  })

  it('does not ask again after a refusal, so a declined prompt is not shown on every call', () => {
    expect(shouldConnect({ kind: 'refused', reason: 'Connection rejected by user' })).toBe(false)
  })
})
