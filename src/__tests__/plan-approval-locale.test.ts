/**
 * The plan approval dialog speaks the user's language throughout
 * (PRODUCT_DESIGN.md > Localisation).
 *
 * Its buttons were translated, while the summary of what the plan will do,
 * the step labels and the headings were English literals: a German user
 * approved a plan described in English, beside German buttons.
 */
import { describe, it, expect, afterEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '../i18n/locales/en.json'
import de from '../i18n/locales/de.json'
import PlanApprovalModal from '../components/PlanApprovalModal.vue'
import type { AgentPlan } from '../llm/types'

const ENGLISH_PHRASES = ['This plan will', 'New nodes', 'new node', 'names no targets', 'add connections']

const plan = {
  id: 'p1',
  title: '',
  status: 'pending_approval',
  steps: [
    { id: 's0', action: 'create', targets: ['Alpha', 'Beta'], description: 'Alpha und Beta anlegen', status: 'pending' },
    { id: 's1', action: 'edit', description: 'Alle Notizen umformatieren', status: 'pending' },
    { id: 's2', action: 'delete', description: 'Veraltete Notizen entfernen', status: 'pending' },
    { id: 's3', action: 'connect', description: 'Alpha mit Beta verbinden', status: 'pending' },
  ],
} as unknown as AgentPlan

let wrapper: VueWrapper | null = null

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

function mountIn(locale: 'en' | 'de') {
  const i18n = createI18n({ legacy: false, locale, fallbackLocale: 'en', messages: { en, de } })
  wrapper = mount(PlanApprovalModal, {
    props: { plan, visible: true },
    attachTo: document.body,
    global: { plugins: [i18n] },
  })
  return document.body.querySelector('.plan-modal') as HTMLElement
}

describe('the plan approval dialog in German', () => {
  it('shows no English text', () => {
    const text = mountIn('de').textContent ?? ''

    const english = ENGLISH_PHRASES.filter(phrase => text.includes(phrase))
    expect(english).toEqual([])
  })

  it('labels each step with its action in German', () => {
    const labels = Array.from(mountIn('de').querySelectorAll('.step-action')).map(el => el.textContent)

    expect(labels).toEqual([de.plan.action.create, de.plan.action.edit, de.plan.action.delete, de.plan.action.connect])
  })
})

describe('the plan approval dialog in English', () => {
  it('counts nodes and steps with the right plural', () => {
    const chips = Array.from(mountIn('en').querySelectorAll('.plan-intent-chip')).map(el => el.textContent)

    expect(chips).toEqual([
      'create 2 new nodes',
      'edit an unstated number of nodes (1 step names no targets)',
      'delete an unstated number of nodes (1 step names no targets)',
      'add connections',
    ])
  })

  it('names the steps in the plural when more than one names no targets', () => {
    const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
    const twoUnscoped = {
      ...plan,
      steps: [
        { id: 'e0', action: 'edit', description: 'Reformat', status: 'pending' },
        { id: 'e1', action: 'edit', description: 'Retitle', status: 'pending' },
      ],
    } as unknown as AgentPlan
    wrapper = mount(PlanApprovalModal, {
      props: { plan: twoUnscoped, visible: true },
      attachTo: document.body,
      global: { plugins: [i18n] },
    })
    const chips = Array.from(document.body.querySelectorAll('.plan-intent-chip')).map(el => el.textContent)

    expect(chips).toEqual(['edit an unstated number of nodes (2 steps name no targets)'])
  })
})
