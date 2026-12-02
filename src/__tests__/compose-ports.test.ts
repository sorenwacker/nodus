/**
 * The development containers publish their ports on loopback only
 * (development.md > Development container).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'

const compose = parse(readFileSync(resolve(__dirname, '../../docker-compose.yml'), 'utf8')) as {
  services: Record<string, { ports?: string[] }>
}

describe('docker-compose ports', () => {
  it('are published on 127.0.0.1', () => {
    const open = Object.entries(compose.services).flatMap(([name, service]) =>
      (service.ports ?? []).filter(port => !String(port).startsWith('127.0.0.1:')).map(port => `${name}: ${port}`)
    )
    expect(open).toEqual([])
  })
})
