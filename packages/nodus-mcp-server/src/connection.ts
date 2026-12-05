/**
 * What a message from Nodus means, and when a connection attempt may run.
 *
 * Kept apart from the socket so it can be exercised without one: the client
 * imports `ws`, which belongs to this package alone, so anything importing the
 * client cannot be tested from the application's own suite. That is why the
 * rules here were only ever checked by reading the file as text, and why a
 * refusal that no longer matched the expected wording went unnoticed.
 */

import { createHash, timingSafeEqual } from 'node:crypto'

export interface IncomingMessage {
  id?: string | number | null
  result?: unknown
  error?: { code: number; message?: string }
}

/** What the client should do about a message that arrived. */
export type MessageOutcome =
  | { kind: 'approved'; token?: string }
  | { kind: 'awaiting-approval' }
  | { kind: 'refused'; message: string }
  | { kind: 'settle'; id: string | number; error?: string; result?: unknown }
  | { kind: 'ignore' }

/** The code Nodus uses for "not approved", for both a wait and a refusal. */
const NOT_APPROVED = -32001

export function interpretMessage(message: IncomingMessage): MessageOutcome {
  if (message.result && typeof message.result === 'object') {
    const result = message.result as Record<string, unknown>
    if (result.status === 'approved') {
      return {
        kind: 'approved',
        token: typeof result.token === 'string' ? result.token : undefined,
      }
    }
    if (result.status === 'pending_approval') {
      return { kind: 'awaiting-approval' }
    }
  }

  if (message.error?.code === NOT_APPROVED) {
    const text = message.error.message || ''
    // The code alone does not say which of the two this is, but what the
    // message carries does: a wait names the request it concerns, a refusal
    // names none, because it is about the connection rather than any request.
    // Matching the words instead meant a refusal phrased any other way read as
    // a wait (PRODUCT_DESIGN.md > Reporting MCP errors).
    const namesARequest = message.id !== undefined && message.id !== null
    if (namesARequest) return { kind: 'awaiting-approval' }
    return { kind: 'refused', message: text || 'The user refused this connection' }
  }

  if (message.id !== undefined && message.id !== null) {
    return message.error
      ? { kind: 'settle', id: message.id, error: message.error.message }
      : { kind: 'settle', id: message.id, result: message.result }
  }

  return { kind: 'ignore' }
}

/**
 * Whether a connection attempt may start, and whether a closed socket should
 * bring about another one.
 */
export class ConnectionLifecycle {
  private attempts = 0
  private inFlight = false
  private closedOnPurpose = false

  constructor(private readonly maxAttempts: number) {}

  /** Whether the caller should start an attempt, or join one already running. */
  begin(): 'start' | 'join' {
    if (this.inFlight) return 'join'
    this.inFlight = true
    this.closedOnPurpose = false
    return 'start'
  }

  /** A connection succeeded: the retry budget is whole again. */
  succeeded(): void {
    this.inFlight = false
    this.attempts = 0
    this.closedOnPurpose = false
  }

  /** An attempt ended without connecting. */
  failed(): void {
    this.inFlight = false
  }

  /** The application asked for the socket to close. */
  closeRequested(): void {
    this.closedOnPurpose = true
  }

  /**
   * Whether a closed socket should be followed by another attempt.
   *
   * A close the application asked for is not a drop: closing the socket ran the
   * same handler as a lost link, so a deliberate disconnection reconnected at
   * once (PRODUCT_DESIGN.md > One connection attempt at a time).
   */
  shouldReconnect(): boolean {
    if (this.closedOnPurpose) return false
    return this.attempts < this.maxAttempts
  }

  /**
   * A caller explicitly wants the link: a tool call asks for one after a
   * deliberate close, and that request outranks the earlier decision to stop.
   */
  wanted(): void {
    this.closedOnPurpose = false
    this.attempts = 0
  }

  /** Count an attempt against the budget. */
  countAttempt(): number {
    return ++this.attempts
  }
}

/**
 * Where the link to Nodus stands. A tool call that cannot use it names the
 * state, because each needs different advice (PRODUCT_DESIGN.md > Reporting
 * MCP errors).
 */
export type LinkState =
  | { kind: 'unreachable' }
  | { kind: 'dropped' }
  | { kind: 'proving' }
  | { kind: 'server-unproven' }
  | { kind: 'awaiting-approval' }
  | { kind: 'refused'; reason: string }
  | { kind: 'approved' }

/** How long a tool call waits for the handshake before judging the link */
export const HANDSHAKE_WAIT_MS = 5000

/** The link's state, and a wait for the handshake in flight to finish */
export class LinkPhase {
  private state: LinkState = { kind: 'unreachable' }
  private waiters: Array<() => void> = []

  get current(): LinkState {
    return this.state
  }

  set(state: LinkState): void {
    this.state = state
    if (state.kind === 'proving') return
    const waiters = this.waiters
    this.waiters = []
    for (const wake of waiters) wake()
  }

  /**
   * The state once the handshake has finished, or as it stands after
   * `timeoutMs`. Judged at the moment the socket opened, a trusted client was
   * told to approve a prompt Nodus never showed.
   */
  settled(timeoutMs: number): Promise<LinkState> {
    if (this.state.kind !== 'proving') return Promise.resolve(this.state)
    return new Promise(resolve => {
      const wake = () => {
        clearTimeout(timer)
        resolve(this.state)
      }
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter(w => w !== wake)
        resolve(this.state)
      }, timeoutMs)
      this.waiters.push(wake)
    })
  }
}

/**
 * Whether a tool call should open a connection. One proving itself or waiting
 * for approval is waited on, not replaced, and a refused one is not asked
 * again, so a declined prompt is not shown on every call.
 */
export function shouldConnect(state: LinkState): boolean {
  return state.kind === 'unreachable' || state.kind === 'dropped' || state.kind === 'server-unproven'
}

/** What a tool call that cannot use the link tells the caller */
export function notConnectedMessage(state: LinkState): string {
  switch (state.kind) {
    case 'awaiting-approval':
      return 'Error: Waiting for this connection to be approved in Nodus. Approve it in the prompt Nodus is showing.'
    case 'refused':
      return `Error: Nodus refused this connection ("${state.reason}"). Restart this MCP client to connect again (in Claude Code: /mcp, then reconnect nodus).`
    case 'server-unproven':
      return 'Error: The server on the Nodus MCP port could not prove it is Nodus, so nothing was sent to it. If it is Nodus, it is older than this client: update Nodus.'
    case 'proving':
      return `Error: Nodus did not answer the connection handshake within ${HANDSHAKE_WAIT_MS / 1000} seconds. Check that Nodus is responding, then try again.`
    case 'dropped':
      return 'Error: The connection to Nodus dropped. Nodus may have closed, or the MCP server may have been switched off in Settings > Integrations.'
    case 'unreachable':
    case 'approved':
      return 'Error: Could not reach Nodus. Check that Nodus is running and that the MCP server is enabled in Settings > Integrations.'
  }
}

// Finding Nodus (PRODUCT_DESIGN.md > Finding Nodus). Nodus writes its port and
// a fresh secret to ~/.nodus/mcp-server.json, readable only by the user. The
// client connects to that port and sends its token only after the server has
// proven it knows the secret, so a program holding a port never receives it.


/** Where Nodus listens, and the secret it proves it knows */
export interface ServerFile {
  port: number
  secret: string
}

/** The port and secret in the server file, or null when it cannot be used */
export function parseServerFile(text: string): ServerFile | null {
  try {
    const content = JSON.parse(text) as Record<string, unknown>
    const { port, secret } = content
    if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) return null
    if (typeof secret !== 'string' || secret.length === 0) return null
    return { port, secret }
  } catch {
    return null
  }
}

/** The proof Nodus answers a nonce with: SHA-256 of `<secret>:<nonce>`, hex */
export function serverProof(secret: string, nonce: string): string {
  return createHash('sha256').update(`${secret}:${nonce}`).digest('hex')
}

/**
 * The client's answer to the challenge Nodus sends with its proof: SHA-256 of
 * `client:<secret>:<challenge>`, hex. It shows the client can read the server
 * file, so a process of another account cannot ask for approval
 * (PRODUCT_DESIGN.md > MCP Server).
 */
export function clientProof(secret: string, challenge: string): string {
  return createHash('sha256').update(`client:${secret}:${challenge}`).digest('hex')
}

/** The request a proven server receives: the client's name, token and proof */
export interface AuthenticateRequest {
  jsonrpc: '2.0'
  id: 'authenticate'
  method: 'authenticate'
  params: { label: string; token?: string; client_proof?: string }
}

/**
 * The client's side of the proof. Nothing but the proof request may be sent
 * until `verified`: the token goes only to a server that knows the secret.
 */
export class ClientHandshake {
  private isVerified = false
  private challenge: string | null = null

  constructor(
    private readonly secret: string,
    private readonly nonce: string
  ) {}

  get verified(): boolean {
    return this.isVerified
  }

  proveRequest(): { jsonrpc: '2.0'; id: 'prove_server'; method: 'prove_server'; params: { nonce: string } } {
    return { jsonrpc: '2.0', id: 'prove_server', method: 'prove_server', params: { nonce: this.nonce } }
  }

  /** Judge the server's answer to the proof request */
  onProof(message: IncomingMessage): 'verified' | 'refused' {
    const result = message.result as Record<string, unknown> | undefined
    const proof = result && typeof result.proof === 'string' ? result.proof : null
    if (message.error || !proof) return 'refused'
    const expected = Buffer.from(serverProof(this.secret, this.nonce), 'utf8')
    const given = Buffer.from(proof, 'utf8')
    this.isVerified = given.length === expected.length && timingSafeEqual(given, expected)
    if (this.isVerified && result && typeof result.challenge === 'string') this.challenge = result.challenge
    return this.isVerified ? 'verified' : 'refused'
  }

  /**
   * The `authenticate` request, or null before the server has proven itself:
   * the token goes only to the Nodus that knows the secret. A Nodus that sent
   * no challenge predates the client proof and is sent none.
   */
  authenticateRequest(token: string | null): AuthenticateRequest | null {
    if (!this.isVerified) return null
    return {
      jsonrpc: '2.0',
      id: 'authenticate',
      method: 'authenticate',
      params: {
        label: 'nodus-mcp-server',
        ...(token ? { token } : {}),
        ...(this.challenge ? { client_proof: clientProof(this.secret, this.challenge) } : {}),
      },
    }
  }
}
