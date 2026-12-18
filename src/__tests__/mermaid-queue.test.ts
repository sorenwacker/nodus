/**
 * A diagram render asked for while another is in flight renders the
 * container it asked for (PRODUCT_DESIGN.md > Rendering queued diagrams).
 *
 * When the in-flight render found no diagram in its own container, it replayed
 * that container instead of the queued one: a reader opened while the canvas
 * rendered a card without diagrams kept its diagrams as source text.
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn(async () => ({ svg: '<svg xmlns="http://www.w3.org/2000/svg"><g></g></svg>' })),
  },
}))

import { renderPendingMermaid } from '../services/MarkdownRenderService'

function container(diagram: boolean): HTMLElement {
  const el = document.createElement('div')
  el.innerHTML = diagram ? '<div class="mermaid-wrapper"><pre class="mermaid">graph TD\n  A --> B</pre></div>' : '<p>no diagram</p>'
  document.body.appendChild(el)
  return el
}

const rendered = (el: HTMLElement) => el.querySelector('.mermaid svg') !== null

describe('a queued diagram render', () => {
  it('renders the queued container when the render in flight had no diagram', async () => {
    const card = container(false)
    const reader = container(true)

    const inFlight = renderPendingMermaid(card)
    void renderPendingMermaid(reader)
    await inFlight

    await vi.waitFor(() => expect(rendered(reader)).toBe(true), { timeout: 2000 })
  })

  it('renders the queued container after a render that had diagrams', async () => {
    const card = container(true)
    const reader = container(true)

    const inFlight = renderPendingMermaid(card)
    void renderPendingMermaid(reader)
    await inFlight

    expect(rendered(card)).toBe(true)
    await vi.waitFor(() => expect(rendered(reader)).toBe(true), { timeout: 2000 })
  })
})
