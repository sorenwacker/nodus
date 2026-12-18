/**
 * The bibliography import dialog offers only what the import does
 * (PRODUCT_DESIGN.md > Zotero Integration).
 *
 * It offered "Import attached PDFs" and a grid or force-directed layout. The
 * import read neither: every bibliography was laid out as a grid, without its
 * attachments, whatever was chosen.
 */
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '../i18n/locales/en.json'
import ImportOptionsModal from '../components/ImportOptionsModal.vue'

function mountDialog(collectionName: string | null) {
  return mount(ImportOptionsModal, {
    props: { filename: 'library.json', entryCount: 3, collectionName },
    global: { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } })] },
  })
}

describe('the bibliography import dialog', () => {
  it('offers the collection tag and no choice the import ignores', () => {
    const dialog = mountDialog('Thesis')
    expect(dialog.findAll('input').map(input => input.attributes('type'))).toEqual(['checkbox'])
    expect(dialog.text()).toContain(en.import.options.tagCollection)
    expect(dialog.text()).not.toContain('Import attached PDFs')
    expect(dialog.text()).not.toContain('Force-directed')
  })

  it('imports with the collection tag the reader chose', async () => {
    const dialog = mountDialog('Thesis')
    await dialog.find('.btn-import').trigger('click')
    expect(dialog.emitted('import')).toEqual([[{ tagCollection: true }]])

    await dialog.find('input[type="checkbox"]').setValue(false)
    await dialog.find('.btn-import').trigger('click')
    expect(dialog.emitted('import')?.[1]).toEqual([{ tagCollection: false }])
  })

  it('does not tag when no collection was detected', async () => {
    const dialog = mountDialog(null)
    await dialog.find('.btn-import').trigger('click')
    expect(dialog.emitted('import')).toEqual([[{ tagCollection: false }]])
  })
})
