/**
 * WebSocket client for connecting to Nodus MCP server
 */

import WebSocket from 'ws'
import {
  ClientHandshake,
  ConnectionLifecycle,
  HANDSHAKE_WAIT_MS,
  LinkPhase,
  interpretMessage,
  parseServerFile,
  shouldConnect,
  type LinkState,
  type ServerFile,
} from './connection.js'
import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const RECONNECT_DELAY = 3000
const MAX_RECONNECT_ATTEMPTS = 10

// Trust token issued by Nodus on first approval; presenting it on
// reconnect skips the in-app approval prompt
const TOKEN_DIR = join(homedir(), '.nodus')
const TOKEN_FILE = join(TOKEN_DIR, 'mcp-token')

// Nodus publishes its port and a fresh secret here while its MCP server runs,
// readable only by the user (PRODUCT_DESIGN.md > Finding Nodus)
const SERVER_FILE = join(TOKEN_DIR, 'mcp-server.json')

function readServerFile(): ServerFile | null {
  try {
    return parseServerFile(readFileSync(SERVER_FILE, 'utf8'))
  } catch {
    return null
  }
}

function loadTrustToken(): string | null {
  try {
    const token = readFileSync(TOKEN_FILE, 'utf8').trim()
    return token.length > 0 ? token : null
  } catch {
    return null
  }
}

function saveTrustToken(token: string): void {
  try {
    mkdirSync(TOKEN_DIR, { recursive: true })
    writeFileSync(TOKEN_FILE, token, { mode: 0o600 })
  } catch (e) {
    console.error('[MCP Client] Could not persist trust token:', e)
  }
}

export interface JsonRpcRequest {
  jsonrpc: '2.0'
  id: string | number
  method: string
  params?: Record<string, unknown>
}

export interface JsonRpcResponse {
  jsonrpc: '2.0'
  id: string | number | null
  result?: unknown
  error?: {
    code: number
    message: string
    data?: unknown
  }
}

export interface WebSocketClientOptions {
  port?: number
  host?: string
  onConnected?: () => void
  onDisconnected?: () => void
  onApproved?: () => void
  onMessage?: (request: JsonRpcRequest) => void
  onError?: (error: Error) => void
  /** How long the WebSocket upgrade may take; HANDSHAKE_WAIT_MS unless given */
  handshakeTimeoutMs?: number
}

type PendingRequest = {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
}

export class NodusWebSocketClient {
  private ws: WebSocket | null = null
  /** A port given explicitly; otherwise the one Nodus published */
  private port: number | undefined
  private host: string
  /** The proof exchange of the current socket; nothing else is sent before it succeeds */
  private handshake: ClientHandshake | null = null
  private pendingRequests = new Map<string | number, PendingRequest>()

  /**
   * Fail every request still waiting for a reply.
   *
   * A promise nobody will ever settle looks to the caller like a request still
   * in progress (PRODUCT_DESIGN.md > Reporting MCP errors).
   */
  private rejectAllPending(reason: string): void {
    for (const [, pending] of this.pendingRequests) {
      pending.reject(new Error(reason))
    }
    this.pendingRequests.clear()
  }
  private requestId = 0
  private lifecycle = new ConnectionLifecycle(MAX_RECONNECT_ATTEMPTS)
  /** The attempt in flight, so callers join it rather than start another */
  private connecting: Promise<void> | null = null
  /**
   * Where the link stands. Nodus leaves the socket open after a refusal, so
   * nothing about the socket says so and only this records it
   */
  private phase = new LinkPhase()
  private everConnected = false
  private options: WebSocketClientOptions

  constructor(options: WebSocketClientOptions = {}) {
    this.port = options.port
    this.host = options.host ?? '127.0.0.1'
    this.options = options
  }

  /**
   * Connect to the Nodus WebSocket server
   */
  async connect(): Promise<void> {
    // One attempt at a time. Each tool call made its own, so with Nodus down
    // ten calls produced ten reconnection chains, each replacing the socket the
    // others held (PRODUCT_DESIGN.md > One connection attempt at a time)
    if (this.lifecycle.begin() === 'join' && this.connecting) return this.connecting

    this.connecting = new Promise<void>((resolve, reject) => {
      // The port and secret come from the file Nodus writes; without it there
      // is no Nodus to talk to, and nothing to check a server against
      // (PRODUCT_DESIGN.md > Finding Nodus)
      const server = readServerFile()
      if (!server) {
        this.lifecycle.failed()
        this.phase.set(this.everConnected ? { kind: 'dropped' } : { kind: 'unreachable' })
        reject(new Error(`Nodus is not running its MCP server (no ${SERVER_FILE})`))
        return
      }
      this.handshake = new ClientHandshake(server.secret, randomBytes(32).toString('hex'))
      const url = `ws://${this.host}:${this.port ?? server.port}`
      console.error(`[MCP Client] Connecting to ${url}...`)

      // A socket being replaced is closed and detached: handlers on superseded
      // sockets went on firing, authenticating down whichever socket was
      // current and scheduling further attempts
      const previous = this.ws
      if (previous) {
        previous.removeAllListeners()
        previous.close()
      }

      // A program that accepts the connection and never answers the upgrade
      // left the attempt pending for ever: ws sets no timeout of its own
      // (PRODUCT_DESIGN.md > Reconnecting to Nodus)
      const socket = new WebSocket(url, {
        handshakeTimeout: this.options.handshakeTimeoutMs ?? HANDSHAKE_WAIT_MS,
      })
      this.ws = socket
      const isCurrent = () => this.ws === socket

      socket.on('open', () => {
        if (!isCurrent()) return
        console.error('[MCP Client] Connected')
        // The server proves it knows the secret before the token is sent
        this.phase.set({ kind: 'proving' })
        socket.send(JSON.stringify(this.handshake!.proveRequest()))
        this.everConnected = true
        // A fresh budget after every successful connection: the counter never
        // reset, so ten drops over a long session ended reconnection for good
        // (PRODUCT_DESIGN.md > Reconnecting to Nodus)
        this.lifecycle.succeeded()
        this.options.onConnected?.()
        resolve()
      })

      socket.on('message', (data) => {
        if (!isCurrent()) return
        this.handleMessage(data.toString())
      })

      socket.on('close', () => {
        if (!isCurrent()) return
        console.error('[MCP Client] Disconnected')
        this.phase.set({ kind: 'dropped' })
        // Every request still waiting will never be answered, so reject them
        // rather than leaving their promises pending for ever
        // (PRODUCT_DESIGN.md > Reporting MCP errors)
        this.rejectAllPending('Disconnected from Nodus before a reply arrived')
        this.options.onDisconnected?.()
        this.attemptReconnect()
      })

      socket.on('error', (error) => {
        if (!isCurrent()) return
        console.error('[MCP Client] Error:', error.message)
        this.lifecycle.failed()
        this.phase.set(this.everConnected ? { kind: 'dropped' } : { kind: 'unreachable' })
        this.options.onError?.(error)
        reject(error)
      })
    })

    try {
      await this.connecting
    } finally {
      this.connecting = null
    }
  }

  /**
   * Disconnect from the server
   */
  disconnect(): void {
    // Asked for by the application, so the close handler must not reconnect
    this.lifecycle.closeRequested()
    if (this.ws) {
      this.ws.removeAllListeners()
      this.ws.close()
      this.ws = null
    }
  }

  /**
   * Check if connected and approved
   */
  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN && this.phase.current.kind === 'approved'
  }

  /**
   * Connect if there is no usable link, then wait for the handshake to finish,
   * for a caller about to need the link. Returns the state it settled in.
   *
   * Startup says the server will retry when tools are called, and it did not:
   * after the initial failure nothing tried again (PRODUCT_DESIGN.md >
   * Reconnecting to Nodus). A connection proving itself or waiting for
   * approval is waited on rather than replaced, and a refused one is not asked
   * again (PRODUCT_DESIGN.md > Reporting MCP errors).
   */
  async ensureConnected(): Promise<LinkState> {
    if (this.isConnected()) return this.phase.current
    if (shouldConnect(this.phase.current)) {
      this.lifecycle.wanted()
      try {
        await this.connect()
      } catch {
        // The state records why
      }
    }
    return this.phase.settled(HANDSHAKE_WAIT_MS)
  }

  /**
   * Send a JSON-RPC request and wait for response
   */
  async request<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('Not connected to Nodus')
    }

    const id = ++this.requestId
    const request: JsonRpcRequest = {
      jsonrpc: '2.0',
      id,
      method,
      params,
    }

    return new Promise<T>((resolve, reject) => {
      this.pendingRequests.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
      })

      this.ws!.send(JSON.stringify(request))

      // Timeout after 30 seconds
      setTimeout(() => {
        if (this.pendingRequests.has(id)) {
          this.pendingRequests.delete(id)
          reject(new Error('Request timeout'))
        }
      }, 30000)
    })
  }

  /**
   * Present the stored trust token (if any) right after connecting, so a
   * previously approved client skips the in-app approval prompt
   */
  private authenticate(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return
    const request = this.handshake?.authenticateRequest(loadTrustToken())
    if (request) this.ws.send(JSON.stringify(request))
  }

  /**
   * Handle incoming message
   */
  private handleMessage(data: string): void {
    try {
      const message = JSON.parse(data) as JsonRpcResponse

      // Until the server has proven the secret, only its answer to the proof
      // counts; anything else it says is ignored
      if (!this.handshake?.verified) {
        if (message.id === 'prove_server' && this.handshake?.onProof(message) === 'verified') {
          this.authenticate()
        } else if (message.id === 'prove_server') {
          this.refuseServer()
        }
        return
      }

      const outcome = interpretMessage(message)

      switch (outcome.kind) {
        case 'approved':
          console.error('[MCP Client] Connection approved')
          if (outcome.token) saveTrustToken(outcome.token)
          this.phase.set({ kind: 'approved' })
          this.options.onApproved?.()
          return

        case 'awaiting-approval':
          console.error('[MCP Client] Waiting for user approval...')
          this.phase.set({ kind: 'awaiting-approval' })
          return

        case 'refused':
          console.error(`[MCP Client] Refused: ${outcome.message}`)
          this.phase.set({ kind: 'refused', reason: outcome.message })
          this.rejectAllPending(outcome.message)
          return

        case 'settle': {
          const pending = this.pendingRequests.get(outcome.id)
          if (pending) {
            this.pendingRequests.delete(outcome.id)
            if (outcome.error) pending.reject(new Error(outcome.error))
            else pending.resolve(outcome.result)
          }
          return
        }

        case 'ignore':
          return
      }
    } catch (error) {
      console.error('[MCP Client] Failed to parse message:', error)
    }
  }

  /**
   * Leave a server that could not prove it is Nodus. Nothing was sent to it
   * but the nonce, and no reconnection follows (PRODUCT_DESIGN.md > Finding Nodus).
   */
  private refuseServer(): void {
    const reason = 'The server on the MCP port could not prove it is Nodus; nothing was sent to it'
    console.error(`[MCP Client] ${reason}`)
    this.lifecycle.closeRequested()
    this.phase.set({ kind: 'server-unproven' })
    if (this.ws) {
      this.ws.removeAllListeners()
      this.ws.close()
      this.ws = null
    }
    this.rejectAllPending(reason)
    this.options.onError?.(new Error(reason))
  }

  /**
   * Attempt to reconnect
   */
  private attemptReconnect(): void {
    if (!this.lifecycle.shouldReconnect()) {
      console.error('[MCP Client] Not reconnecting')
      return
    }

    const attempt = this.lifecycle.countAttempt()
    console.error(`[MCP Client] Reconnecting in ${RECONNECT_DELAY / 1000}s (attempt ${attempt})...`)

    setTimeout(() => {
      this.connect().catch((error) => {
        console.error('[MCP Client] Reconnection failed:', error.message)
      })
    }, RECONNECT_DELAY)
  }
}
