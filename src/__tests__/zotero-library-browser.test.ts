/**
 * The library browser in Settings > Zotero > Library
 * (PRODUCT_DESIGN.md > Zotero Integration > Library browser, Importing is idempotent).
 *
 * Every tool an agent has on the library is also a UI action, so no capability
 * is reachable only by an agent.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import en from '../i18n/locales/en.json'
import type { Node } from '../types'

const KEY_A = 'AAAA1111'
const KEY_B = 'BBBB2222'

const api = vi.hoisted(() => ({
  getCollections: vi.fn(),
  searchItems: vi.fn(),
  getItem: vi.fn(),
  getChildNotes: vi.fn(),
  getItemsByKey: vi.fn(),
  getCollectionItems: vi.fn(),
  getItems: vi.fn(),
  getLibraryIndex: vi.fn(),
  getItemTemplate: vi.fn(),
  createItem: vi.fn(),
}))
vi.mock('../lib/zoteroApi', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/zoteroApi')>()),
  zoteroApi: api,
}))

const store = vi.hoisted(() => ({
  graphNodes: [] as Node[],
  currentWorkspaceId: null as string | null,
  createNode: vi.fn(),
  layoutNodes: vi.fn(),
}))
vi.mock('../stores/nodes', () => ({ useNodesStore: () => store }))

import ZoteroLibraryBrowser from '../components/settings/ZoteroLibraryBrowser.vue'

const item = (key: string, title: string) => ({ key, version: 1, itemType: 'journalArticle', title, date: '2024' })

function mountBrowser() {
  const showToast = vi.fn()
  const wrapper = mount(ZoteroLibraryBrowser, {
    global: {
      plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } })],
      provide: { showToast },
    },
  })
  return { wrapper, showToast }
}

beforeEach(() => {
  Object.values(api).forEach(fn => fn.mockReset())
  api.getCollections.mockResolvedValue([
    { key: 'COLL0001', version: 1, data: { key: 'COLL0001', name: 'Soil papers', parentCollection: false } },
  ])
  api.searchItems.mockResolvedValue({ items: [item(KEY_A, 'Linked paper'), item(KEY_B, 'New paper')], nextStart: null })
  api.getLibraryIndex.mockResolvedValue({ dois: new Map([['10.5281/zenodo.1', 'OLDKEY01']]), keys: new Set() })
  api.getItemTemplate.mockImplementation(async (type: string) => ({
    itemType: type,
    title: '',
    creators: [{ creatorType: type === 'computerProgram' ? 'programmer' : 'author', firstName: '', lastName: '' }],
    date: '',
    DOI: '',
    url: '',
  }))
  api.createItem.mockResolvedValue('NEWKEY01')
  api.getItemsByKey.mockImplementation(async (keys: string[]) => keys.map(k => item(k, k)))
  store.graphNodes = [
    { id: 'n1', title: 'Linked paper', node_type: 'citation', markdown_content: `---\nzotero_key: ${KEY_A}\n---\n` } as unknown as Node,
  ]
  store.createNode.mockReset().mockResolvedValue({ id: 'new1' })
  store.layoutNodes.mockReset().mockResolvedValue(undefined)
})

describe('the Zotero library browser', () => {
  it('offers the collections as a filter', async () => {
    const { wrapper } = mountBrowser()
    await flushPromises()
    expect(wrapper.find('[data-test="zotero-collection-filter"]').text()).toContain('Soil papers')
  })

  it('searches with the filters and lists the results, marking linked items', async () => {
    const { wrapper } = mountBrowser()
    await flushPromises()
    await wrapper.find('[data-test="zotero-query"]').setValue('soil 2024')
    await wrapper.find('[data-test="zotero-collection-filter"]').setValue('COLL0001')
    await wrapper.find('[data-test="zotero-search"]').trigger('click')
    await flushPromises()

    expect(api.searchItems).toHaveBeenCalledWith(expect.objectContaining({ query: 'soil 2024', collectionKey: 'COLL0001' }))
    const rows = wrapper.findAll('[data-test="zotero-item"]')
    expect(rows.map(r => r.text())).toEqual([expect.stringContaining('Linked paper'), expect.stringContaining('New paper')])
    expect(rows[0].find('[data-test="zotero-linked"]').exists()).toBe(true)
    expect(rows[1].find('[data-test="zotero-linked"]').exists()).toBe(false)
  })

  it('lists the trash instead of the library when asked', async () => {
    const { wrapper } = mountBrowser()
    await flushPromises()
    await wrapper.find('[data-test="zotero-trash"]').setValue(true)
    await wrapper.find('[data-test="zotero-search"]').trigger('click')
    await flushPromises()
    expect(api.searchItems).toHaveBeenCalledWith(expect.objectContaining({ trashed: true }))
  })

  it('imports the selected items, skips linked ones, and says what happened', async () => {
    const { wrapper, showToast } = mountBrowser()
    await flushPromises()
    await wrapper.find('[data-test="zotero-search"]').trigger('click')
    await flushPromises()
    for (const box of wrapper.findAll('[data-test="zotero-select"]')) await box.setValue(true)
    await wrapper.find('[data-test="zotero-import"]').trigger('click')
    await flushPromises()

    expect(api.getItemsByKey).toHaveBeenCalledWith([KEY_A, KEY_B])
    expect(store.createNode).toHaveBeenCalledTimes(1)
    expect(store.layoutNodes).toHaveBeenCalledWith(['new1'])
    expect(showToast).toHaveBeenCalledWith('Imported 1 item(s), 1 already in the workspace', 'success')
  })

  it('shows a library that cannot be reached as an error, not as no results', async () => {
    api.searchItems.mockRejectedValue(new Error('Zotero API error: 503'))
    const { wrapper } = mountBrowser()
    await flushPromises()
    await wrapper.find('[data-test="zotero-search"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="zotero-error"]').text()).toContain('503')
    expect(wrapper.find('[data-test="zotero-empty"]').exists()).toBe(false)
  })

  it('pages with Load more when Zotero has more', async () => {
    api.searchItems.mockResolvedValueOnce({ items: [item(KEY_A, 'First')], nextStart: 25 })
    api.searchItems.mockResolvedValueOnce({ items: [item(KEY_B, 'Second')], nextStart: null })
    const { wrapper } = mountBrowser()
    await flushPromises()
    await wrapper.find('[data-test="zotero-search"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-test="zotero-more"]').trigger('click')
    await flushPromises()
    expect(api.searchItems).toHaveBeenLastCalledWith(expect.objectContaining({ start: 25 }))
    expect(wrapper.findAll('[data-test="zotero-item"]')).toHaveLength(2)
    expect(wrapper.find('[data-test="zotero-more"]').exists()).toBe(false)
  })
})

describe('creating an item in the browser', () => {
  async function fillForm(wrapper: ReturnType<typeof mountBrowser>['wrapper'], doi: string) {
    await wrapper.find('[data-test="zotero-new"]').trigger('click')
    await wrapper.find('[data-test="zotero-new-type"]').setValue('computerProgram')
    await wrapper.find('[data-test="zotero-new-title"]').setValue('Soil model')
    await wrapper.find('[data-test="zotero-new-creators"]').setValue('Example, Ada\nSample, Bo')
    await wrapper.find('[data-test="zotero-new-date"]').setValue('2024')
    await wrapper.find('[data-test="zotero-new-doi"]').setValue(doi)
    await wrapper.find('[data-test="zotero-new-create"]').trigger('click')
    await flushPromises()
  }

  it('creates the item with the type\'s creator role and says so', async () => {
    const { wrapper, showToast } = mountBrowser()
    await flushPromises()
    await fillForm(wrapper, '10.5281/zenodo.2')
    expect(api.createItem).toHaveBeenCalledWith(
      expect.objectContaining({
        itemType: 'computerProgram',
        title: 'Soil model',
        date: '2024',
        DOI: '10.5281/zenodo.2',
        creators: [
          { creatorType: 'programmer', lastName: 'Example', firstName: 'Ada' },
          { creatorType: 'programmer', lastName: 'Sample', firstName: 'Bo' },
        ],
      })
    )
    expect(showToast).toHaveBeenCalledWith('Created "Soil model" in Zotero', 'success')
  })

  it('names the existing item when the DOI is already in the library', async () => {
    const { wrapper, showToast } = mountBrowser()
    await flushPromises()
    await fillForm(wrapper, '10.5281/zenodo.1')
    expect(api.createItem).not.toHaveBeenCalled()
    expect(showToast).toHaveBeenCalledWith('Not created: the DOI is already in Zotero as OLDKEY01', 'info')
  })
})

describe('the Settings import buttons', () => {
  const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8')

  it('go through the one import function, so they skip items already present too', () => {
    const panel = read('components/settings/ZoteroSettingsPanel.vue')
    expect(panel).toMatch(/importFromZotero\(/)
    expect(panel).toMatch(/<ZoteroLibraryBrowser/)
    expect(panel).not.toMatch(/store\.createNode\(\{/)
    expect(read('composables/useZotero.ts')).not.toMatch(/importItemsToCanvas|importCollectionToCanvas|importAllToCanvas/)
  })
})
