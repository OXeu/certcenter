import { it, expect, vi } from 'vite-plus/test'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, nextTick } from 'vue'
import ToastViewport from '@oxeu/center-common/ui/ToastViewport.vue'
import { useToastNotifications } from '@oxeu/center-common/ui/toast-state.ts'
import DialogPanel from '../src/DialogPanel.vue'
import { createForm } from '../src/forms.ts'
import { createCopy } from '../src/i18n.ts'
import { describeError } from '../src/errors.ts'
import { api } from '../src/core.ts'
import { mountToasts, notify } from '../src/toast.ts'

it('shows API failure toasts inside the open drawer and keeps values available for retry', async () => {
  const { msg } = createCopy('zh-CN')
  const form = createForm({
    msg,
    csrf: 'csrf',
    describe: (err) => describeError(msg, err),
    report: (err) => {
      notify('error', msg('error.title'), describeError(msg, err))
    },
  })
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ error: 'certificate policy is disabled' }),
    })
    .mockResolvedValueOnce({ ok: true, status: 204 })
  vi.stubGlobal('fetch', fetchMock)
  mountToasts('zh-CN')
  const wrapper = mount(
    defineComponent({
      components: { DialogPanel, ToastViewport },
      setup: () => ({ form, msg }),
      template:
        '<div><ToastViewport /><DialogPanel v-if="form.open" :form="form" :msg="msg" /></div>',
    }),
    { attachTo: document.body },
  )
  try {
    form.show('Issue', [{ key: 'name', label: 'common.name' }], { name: 'keep' }, async () => {
      await api('/issue', { method: 'POST' })
    })
    await flushPromises()
    wrapper.get<HTMLButtonElement>('.drawer-footer button[type="submit"]').element.click()
    await flushPromises()
    expect(form.open).toBe(true)
    expect(form.busy).toBe(false)
    expect(form.values.name).toBe('keep')
    const viewport = wrapper.get('dialog.drawer-panel .ui-toast-host')
    expect(viewport.attributes('aria-label')).toBe('通知')
    expect(viewport.get('[role="alert"]').text()).toContain('certificate policy is disabled')
    expect(viewport.get('.ui-toast').attributes('data-tone')).toBe('error')
    expect(wrapper.get('form').text()).not.toContain('certificate policy is disabled')
    expect(document.body.querySelectorAll('.ui-toast-host')).toHaveLength(1)
    wrapper.get<HTMLButtonElement>('.drawer-footer button[type="submit"]').element.click()
    await flushPromises()
    expect(form.open).toBe(false)
    expect(wrapper.find('dialog').exists()).toBe(false)
    expect(document.body.querySelector(':scope > .ui-toast-host')).not.toBeNull()
  } finally {
    const notifications = useToastNotifications()
    for (const item of notifications.toasts) notifications.dismiss(item.id)
    await nextTick()
    wrapper.unmount()
    vi.unstubAllGlobals()
  }
})
