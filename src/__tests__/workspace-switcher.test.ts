/**
 * The workspace list has to stay usable as workspaces accumulate.
 *
 * The workspace scopes the canvas, search, the agent's context and file sync,
 * so choosing one is the most consequential control in the toolbar - and it was
 * a plain dropdown of every workspace in creation order, which stops working
 * somewhere around a dozen entries (PRODUCT_DESIGN.md > Choosing a workspace).
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { ref } from 'vue'
import { useWorkspaceSwitcher } from '../composables/useWorkspaceSwitcher'

function setup(names: string[]) {
  // Created in list order, so the last name is the newest workspace
  const workspaces = ref(names.map((name, i) => ({ id: `w${i}`, name, created_at: 1000 + i })))
  const nodes = ref([
    { workspace_id: 'w0' },
    { workspace_id: 'w0' },
    { workspace_id: 'w1' },
    { workspace_id: null },
  ])
  const switcher = useWorkspaceSwitcher({
    workspaces,
    nodes,
    currentWorkspaceId: ref('w0'),
    defaultName: ref('Default'),
  } as never)
  return { switcher, workspaces }
}

/** The named workspaces' rows, below the pinned default workspace */
function named(switcher: ReturnType<typeof useWorkspaceSwitcher>) {
  return switcher.rows.value.filter(r => r.id !== null)
}

describe('choosing a workspace', () => {
  beforeEach(() => localStorage.clear())

  it('lists workspaces alphabetically when none has been opened', () => {
    const { switcher } = setup(['Tulip', 'Genomics', 'CropXR'])
    expect(named(switcher).map(r => r.name)).toEqual(['CropXR', 'Genomics', 'Tulip'])
  })

  it('puts recently opened workspaces first, most recent leading', () => {
    const { switcher } = setup(['Tulip', 'Genomics', 'CropXR'])

    switcher.remember('w0') // Tulip
    switcher.remember('w1') // Genomics

    expect(named(switcher).map(r => r.name)).toEqual(['Genomics', 'Tulip', 'CropXR'])
  })

  it('filters by name, ignoring case and accents', () => {
    const { switcher } = setup(['Zoterö Notes', 'Kubernetes', 'kubectl'])

    switcher.query.value = 'zotero'
    expect(named(switcher).map(r => r.name)).toEqual(['Zoterö Notes'])

    switcher.query.value = 'KUBE'
    expect(named(switcher).map(r => r.name)).toEqual(['kubectl', 'Kubernetes'])
  })

  it('says how many nodes each workspace holds', () => {
    const { switcher } = setup(['Tulip', 'Genomics'])
    const byName = Object.fromEntries(named(switcher).map(r => [r.name, r.nodeCount]))
    expect(byName).toEqual({ Tulip: 2, Genomics: 1 })
  })

  it('moves a highlight with the keyboard and stays inside the list', () => {
    const { switcher } = setup(['Tulip', 'Genomics', 'CropXR'])
    expect(switcher.highlighted.value).toBe(0)

    // Four rows: the default workspace and three named ones
    switcher.moveHighlight(1)
    switcher.moveHighlight(1)
    switcher.moveHighlight(1)
    expect(switcher.highlighted.value).toBe(3)

    switcher.moveHighlight(1) // already at the end
    expect(switcher.highlighted.value).toBe(3)

    switcher.moveHighlight(-5)
    expect(switcher.highlighted.value).toBe(0)
  })

  it('returns the highlighted workspace so Enter can switch to it', () => {
    const { switcher } = setup(['Tulip', 'Genomics', 'CropXR'])
    switcher.query.value = 'gen'
    expect(switcher.highlighted.value).toBe(0)
    expect(switcher.highlightedRow.value?.id).toBe('w1')
  })

  it('drops a remembered workspace that no longer exists', () => {
    const { switcher, workspaces } = setup(['Tulip', 'Genomics'])
    switcher.remember('w1')
    workspaces.value = workspaces.value.filter(w => w.id !== 'w1')

    expect(named(switcher).map(r => r.id)).toEqual(['w0'])
  })

  it('tracks every opened workspace, not only the latest few', () => {
    const names = Array.from({ length: 12 }, (_, i) => `Space ${String(i).padStart(2, '0')}`)
    const { switcher } = setup(names)

    for (let i = 0; i < 12; i++) switcher.remember(`w${i}`)

    expect(named(switcher).map(r => r.id)).toEqual(
      Array.from({ length: 12 }, (_, i) => `w${11 - i}`)
    )
  })

  it('sorts by name when asked, ignoring when each was opened', () => {
    const { switcher } = setup(['Tulip', 'genomics', 'Ärzte', 'CropXR'])
    switcher.remember('w0')

    switcher.sortOrder.value = 'name'

    expect(named(switcher).map(r => r.name)).toEqual(['Ärzte', 'CropXR', 'genomics', 'Tulip'])
  })

  it('sorts newest first by creation date when asked', () => {
    const { switcher } = setup(['Tulip', 'Genomics', 'CropXR'])
    switcher.remember('w0')

    switcher.sortOrder.value = 'created'

    expect(named(switcher).map(r => r.name)).toEqual(['CropXR', 'Genomics', 'Tulip'])
  })

  it('keeps the chosen order while filtering', () => {
    const { switcher } = setup(['Kubernetes', 'Tulip', 'kubectl'])
    switcher.sortOrder.value = 'created'
    switcher.query.value = 'kub'

    expect(named(switcher).map(r => r.name)).toEqual(['kubectl', 'Kubernetes'])
  })

  it('remembers the chosen order across sessions', () => {
    setup(['Tulip']).switcher.sortOrder.value = 'created'

    expect(setup(['Tulip']).switcher.sortOrder.value).toBe('created')
  })

  it('sorts by last use when nothing was chosen', () => {
    expect(setup(['Tulip']).switcher.sortOrder.value).toBe('used')
  })

  it('pins the default workspace above the others in every order, with its node count', () => {
    const { switcher } = setup(['Tulip', 'Genomics'])
    for (const order of ['used', 'name', 'created'] as const) {
      switcher.sortOrder.value = order
      expect(switcher.rows.value[0]).toMatchObject({ id: null, name: 'Default', nodeCount: 1, isCurrent: false })
    }
  })

  it('lets the keyboard return to the default workspace', () => {
    const { switcher } = setup(['Tulip', 'Genomics'])
    switcher.query.value = 'def'
    expect(switcher.rows.value.map(r => r.id)).toEqual([null])
    expect(switcher.highlightedRow.value?.id).toBeNull()

    switcher.query.value = 'zzz'
    expect(switcher.highlightedRow.value).toBeUndefined()
  })
})
