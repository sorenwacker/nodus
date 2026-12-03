/**
 * The MCP client sends its token only to the Nodus that issued it
 * (PRODUCT_DESIGN.md > Finding Nodus).
 *
 * The client used to connect to port 9742 and present its trust token at
 * once. A program holding that port before Nodus started received the token,
 * and Nodus, finding the port taken, moved silently to the next one.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ClientHandshake, clientProof, parseServerFile, serverProof } from '../../packages/nodus-mcp-server/src/connection'

/** The same vector the Rust side asserts, so both compute one proof */
const SECRET = 'abc'
const NONCE = 'xyz'
const PROOF = '1282c93310045f22506caec3c92f2680c6cb35118b3108629ad860117c562168'
const CLIENT_PROOF = '9143bcdb564d7126a4b7acef258616230e518c93557c9c983add06b0eac890b6'

describe('the server proof', () => {
  it('is the SHA-256 of secret and nonce, as Nodus computes it', () => {
    expect(serverProof(SECRET, NONCE)).toBe(PROOF)
  })
})

describe('the client handshake', () => {
  it('asks the server to prove the secret before anything else', () => {
    const handshake = new ClientHandshake(SECRET, NONCE)
    expect(handshake.proveRequest()).toMatchObject({ id: 'prove_server', method: 'prove_server', params: { nonce: NONCE } })
    expect(handshake.verified).toBe(false)
  })

  it('trusts a server that answers with the proof', () => {
    const handshake = new ClientHandshake(SECRET, NONCE)
    expect(handshake.onProof({ id: 'prove_server', result: { proof: PROOF } })).toBe('verified')
    expect(handshake.verified).toBe(true)
  })

  it.each([
    ['a wrong proof', { id: 'prove_server', result: { proof: '0'.repeat(64) } }],
    ['no proof', { id: 'prove_server', result: {} }],
    ['an error', { id: 'prove_server', error: { code: -32601, message: 'Method not found' } }],
  ])('refuses a server that answers with %s', (_label, message) => {
    const handshake = new ClientHandshake(SECRET, NONCE)
    expect(handshake.onProof(message)).toBe('refused')
    expect(handshake.verified).toBe(false)
  })
})

describe('the client proof', () => {
  // The client proves it runs under the user's account, so a process of
  // another account cannot even ask for approval (PRODUCT_DESIGN.md > MCP Server)
  it('is the SHA-256 of the prefix, secret and challenge, as Nodus checks it', () => {
    expect(clientProof(SECRET, 'xyz')).toBe(CLIENT_PROOF)
  })

  it('answers the challenge the server sent with its proof', () => {
    const handshake = new ClientHandshake(SECRET, NONCE)
    handshake.onProof({ id: 'prove_server', result: { proof: PROOF, challenge: 'xyz' } })
    expect(handshake.authenticateRequest('a-token')).toEqual({
      jsonrpc: '2.0',
      id: 'authenticate',
      method: 'authenticate',
      params: { label: 'nodus-mcp-server', token: 'a-token', client_proof: CLIENT_PROOF },
    })
  })

  it('sends no token and no proof to a server that has not proven itself', () => {
    const handshake = new ClientHandshake(SECRET, NONCE)
    handshake.onProof({ id: 'prove_server', result: { proof: '0'.repeat(64), challenge: 'xyz' } })
    expect(handshake.authenticateRequest('a-token')).toBeNull()
  })
})

describe('the server file', () => {
  it('gives the port and the secret', () => {
    expect(parseServerFile(JSON.stringify({ port: 9743, secret: 's'.repeat(64) }))).toEqual({ port: 9743, secret: 's'.repeat(64) })
  })

  it.each([
    ['no secret', { port: 9743 }],
    ['an empty secret', { port: 9743, secret: '' }],
    ['no port', { secret: 'x' }],
    ['a port out of range', { port: 70000, secret: 'x' }],
  ])('is unusable with %s', (_label, content) => {
    expect(parseServerFile(JSON.stringify(content))).toBeNull()
  })

  it('is unusable when it is not JSON', () => {
    expect(parseServerFile('port=9742')).toBeNull()
  })
})

describe('the client', () => {
  const client = readFileSync(resolve(__dirname, '../../packages/nodus-mcp-server/src/websocket-client.ts'), 'utf8')

  it('authenticates only after the proof was verified', () => {
    const openHandler = client.slice(client.indexOf("socket.on('open'"), client.indexOf("socket.on('message'"))
    expect(openHandler).not.toMatch(/this\.authenticate\(\)/)
    expect(openHandler).toMatch(/proveRequest\(\)/)
  })

  it('reads the port from the server file rather than assuming the default', () => {
    expect(client).toMatch(/mcp-server\.json/)
    expect(client).not.toMatch(/DEFAULT_PORT/)
  })
})
