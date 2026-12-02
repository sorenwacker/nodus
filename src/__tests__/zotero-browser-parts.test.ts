/**
 * Parts of the Zotero library browser
 * (PRODUCT_DESIGN.md > Zotero Integration > Library browser).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '../i18n/locales/en.json'
import { collectionOptions } from '../components/settings/zoteroCollectionOptions'
import { formatCreators, parseCreators } from '../components/settings/zoteroCreators'
import type { ZoteroManager } from '../lib/zoteroManage'

const KEY = 'ITEMKEY1'

const api = vi.hoisted(() => ({ getItem: vi.fn(), getChildNotes: vi.fn() }))
vi.mock('../lib/zoteroApi', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/zoteroApi')>()),
  zoteroApi: api,
}))

import ZoteroItemEditor from '../components/settings/ZoteroItemEditor.vue'

describe('collections in a select', () => {
  it('lists each collection under its parent, indented by depth', () => {
    const options = collectionOptions([
      { key: 'CHILD001', name: 'Roots', parent_key: 'PARENT01' },
      { key: 'OTHER001', name: 'Water', parent_key: null },
      { key: 'PARENT01', name: 'Soil', parent_key: null },
    ])
    expect(options.map(o => o.label)).toEqual(['Soil', '  Roots', 'Water'])
  })

  it('keeps a collection whose parent is not listed at the top level', () => {
    expect(collectionOptions([{ key: 'CHILD001', name: 'Roots', parent_key: 'GONE0001' }]).map(o => o.label)).toEqual(['Roots'])
  })
})

describe('creators as lines', () => {
  it('reads a line without a comma as a single name, e.g. an institution', () => {
    expect(parseCreators('Example Institute\nSample, Bo')).toEqual([
      { creatorType: '', name: 'Example Institute' },
      { creatorType: '', lastName: 'Sample', firstName: 'Bo' },
    ])
  })

  it('writes them back as they were read', () => {
    const creators = [
      { creatorType: 'author', name: 'Example Institute' },
      { creatorType: 'editor', lastName: 'Sample', firstName: 'Bo' },
    ]
    expect(formatCreators(creators)).toBe('Example Institute\nSample, Bo')
  })
})

describe('the item editor', () => {
  function manager(): ZoteroManager {
    const none = { changed: [], unchanged: [], conflicts: [], failed: [] }
    return {
      updateItem: vi.fn(async () => ({ ...none, changed: [KEY] })),
      addNote: vi.fn(async () => ({ key: 'NOTEKEY1' })),
    } as unknown as ZoteroManager
  }

  function mountEditor(m: ZoteroManager) {
    return mount(ZoteroItemEditor, {
      props: { itemKey: KEY, manager: m },
      global: { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } })] },
    })
  }

  beforeEach(() => {
    api.getItem.mockReset().mockResolvedValue({
      key: KEY,
      version: 7,
      itemType: 'book',
      title: 'Soil',
      creators: [
        { creatorType: 'editor', lastName: 'Example', firstName: 'Ada' },
        { creatorType: 'author', lastName: 'Sample', firstName: 'Bo' },
      ],
    })
    api.getChildNotes.mockReset().mockResolvedValue([{ key: 'NOTEKEY0', note: '<p>Read <img src=x onerror="alert(1)">this</p>' }])
  })

  it('keeps the role each creator had when the creators are edited', async () => {
    const m = manager()
    const wrapper = mountEditor(m)
    await flushPromises()
    await wrapper.find('[data-test="zotero-field-creators"]').setValue('Example, Ada\nSample, Bo\nThird, Cy')
    await wrapper.find('[data-test="zotero-save"]').trigger('click')
    await flushPromises()
    expect(m.updateItem).toHaveBeenCalledWith(
      KEY,
      {
        creators: [
          { creatorType: 'editor', lastName: 'Example', firstName: 'Ada' },
          { creatorType: 'author', lastName: 'Sample', firstName: 'Bo' },
          { creatorType: 'editor', lastName: 'Third', firstName: 'Cy' },
        ],
      },
      7
    )
  })

  it('sends nothing when nothing was changed', async () => {
    const m = manager()
    const wrapper = mountEditor(m)
    await flushPromises()
    await wrapper.find('[data-test="zotero-save"]').trigger('click')
    await flushPromises()
    expect(m.updateItem).not.toHaveBeenCalled()
  })

  it('says so when the item changed in Zotero since it was opened, and keeps the edit', async () => {
    const m = manager()
    m.updateItem = vi.fn(async () => ({ changed: [], unchanged: [], conflicts: [KEY], failed: [] }))
    const wrapper = mountEditor(m)
    await flushPromises()
    await wrapper.find('[data-test="zotero-field-title"]').setValue('Soil science')
    await wrapper.find('[data-test="zotero-save"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('changed in Zotero since it was opened')
    expect((wrapper.find('[data-test="zotero-field-title"]').element as HTMLInputElement).value).toBe('Soil science')
  })

  it('shows notes as text, never as markup from the library', async () => {
    const wrapper = mountEditor(manager())
    await flushPromises()
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('.note').text()).toBe('Read this')
  })
})
