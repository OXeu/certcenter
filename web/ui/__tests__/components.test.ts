import type { PageData } from '../src/data.ts'
import { describe, it, expect, vi, beforeEach } from 'vite-plus/test'
import { mount, flushPromises } from '@vue/test-utils'
import App from '../src/App.vue'
import DialogPanel from '../src/DialogPanel.vue'
import PageHeader from '../src/PageHeader.vue'
import { createForm } from '../src/forms.ts'
import { createCopy } from '../src/i18n.ts'
import { createPage } from '../src/page.ts'
import { notify, mountToasts, setToastTheme } from '../src/toast.ts'
vi.mock('../src/toast.ts', () => ({
  notify: vi.fn(),
  mountToasts: vi.fn(),
  setToastTheme: vi.fn(),
}))
const data: PageData = {
  publicUrl: '',
  providerName: '',
  nonce: '',
  oauthEnabled: false,
  flash: null,
  env: '',
  project: null,
  page: 'projects',
  title: 'title.projects',
  lang: 'en',
  messages: { 'title.projects': 'Projects' },
  loggedIn: true,
  me: { id: 1, email: '', name: 'Admin', role: 'admin' },
  isAdmin: true,
  canWrite: true,
  languages: [
    { tag: 'en', label: 'English' },
    { tag: 'zh-CN', label: '中文' },
  ],
  languageLabel: 'English',
  csrf: 'csrf',
}
beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        projects: [{ slug: 'billing', name: 'Billing', description: '<script>bad</script>' }],
      }),
    }),
  )
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
})
describe('Vue pages', () => {
  it('renders projects safely and opens the shared creation dialog', async () => {
    const wrapper = mount(App, { props: { data } })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.get('a[href="/projects/billing"]').text()).toBe('Billing')
    expect(wrapper.find('script').exists()).toBe(false)
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Create')!
      .trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()
    const drawer = wrapper.get<HTMLDialogElement>('dialog.drawer-panel')
    expect(drawer.element.open).toBe(true)
    expect(drawer.get<HTMLButtonElement>('footer button[type="submit"]').element.form).toBe(
      drawer.get('form').element,
    )
    expect(wrapper.findAll('dialog input')).toHaveLength(3)
    expect(wrapper.findAll('main input:not(dialog input)')).toHaveLength(0)
    wrapper.unmount()
  })
  it('requires More and confirmation before deleting, and allows cancellation', async () => {
    const wrapper = mount(App, { props: { data } })
    await vi.dynamicImportSettled()
    await flushPromises()
    const calls = vi.mocked(fetch).mock.calls.length
    expect(wrapper.find('[data-danger-action]').exists()).toBe(false)
    const more = wrapper.findAll('button').find((button) => button.text().startsWith('More'))!
    await more.trigger('click')
    await more.trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('[data-danger-action]').exists()).toBe(false)
    await more.trigger('click')
    const action = wrapper.get('[data-danger-action="deleteProject"]')
    expect(action.classes()).toContain('btn-danger')
    await action.trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(vi.mocked(fetch).mock.calls).toHaveLength(calls)
    expect(wrapper.get<HTMLDialogElement>('dialog.dialog-panel').element.open).toBe(true)
    expect(wrapper.get('dialog button[type="submit"]').classes()).toContain('btn-danger')
    await wrapper.get('dialog button[type="button"]').trigger('click')
    expect(vi.mocked(fetch).mock.calls).toHaveLength(calls)
    await more.trigger('click')
    await wrapper.get('[data-danger-action="deleteProject"]').trigger('click')
    await wrapper.get('dialog form').trigger('submit')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/projects/billing',
      expect.objectContaining({ method: 'DELETE' }),
    )
    wrapper.unmount()
  })
  it('hides writer actions without write permission and preserves language links', async () => {
    const wrapper = mount(App, {
      props: {
        data: {
          ...data,
          canWrite: false,
          isAdmin: false,
          me: { id: 1, email: '', name: 'User', role: 'user' },
        },
      },
    })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.findAll('button').some((b) => b.text() === 'Create')).toBe(false)
    expect(wrapper.find('a[href="/users"]').exists()).toBe(false)
    const language = wrapper.get('.workspace-utilities button[aria-label="English"]')
    const languageIcon = language.get('svg[aria-hidden="true"][focusable="false"]')
    expect(languageIcon.get('path').attributes('d')).toBeTruthy()
    await language.trigger('click')
    expect(wrapper.find('a[href="/language?lang=zh-CN"]').exists()).toBe(true)
    wrapper.unmount()
  })
  it('reports a disabled login using a toast', async () => {
    const wrapper = mount(App, {
      props: { data: { ...data, page: 'login', loggedIn: false, oauthEnabled: false } },
    })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.get('.workspace-shell').attributes('data-mode')).toBe('auth')
    expect(wrapper.get('.workspace-auth-stage .auth-card').text()).toContain('Sign in')
    expect(wrapper.find('.workspace-sidebar').exists()).toBe(false)
    expect(wrapper.find('.workspace-auth-utilities button[aria-label="English"]').exists()).toBe(
      true,
    )
    expect(notify).toHaveBeenCalledWith('info', 'OAuth is not configured on this server.')
    expect(wrapper.find('a[href="/auth/login"]').exists()).toBe(false)
    wrapper.unmount()
  })
  it('switches page, dialog and toast themes from the header and restores the choice', async () => {
    localStorage.setItem('cc_theme', 'dark')
    const wrapper = mount(App, { props: { data } })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.attributes('data-theme')).toBe('dark')
    expect(mountToasts).toHaveBeenLastCalledWith('en', '', 'dark')
    const lightMode = wrapper.get('button[aria-label="Light mode"]')
    const moonPath = lightMode.get('svg path').attributes('d')
    expect(moonPath).toBeTruthy()
    await lightMode.trigger('click')
    expect(wrapper.attributes('data-theme')).toBe('light')
    expect(setToastTheme).toHaveBeenLastCalledWith('light')
    expect(localStorage.getItem('cc_theme')).toBe('light')
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Create')!
      .trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.get('dialog').element.closest('[data-theme]')!.getAttribute('data-theme')).toBe(
      'light',
    )
    const darkMode = wrapper.get('button[aria-label="Dark mode"]')
    const sunPath = darkMode.get('svg path').attributes('d')
    expect(sunPath).toBeTruthy()
    expect(sunPath).not.toBe(moonPath)
    wrapper.unmount()
    const restored = mount(App, { props: { data } })
    expect(restored.attributes('data-theme')).toBe('light')
    restored.unmount()
  })
  it('shares the OAuth avatar fallback between the trigger and account menu', async () => {
    const wrapper = mount(App, {
      props: {
        data: { ...data, me: { ...data.me!, avatar_url: 'https://images.example.com/avatar.png' } },
      },
    })
    await vi.dynamicImportSettled()
    await flushPromises()
    const trigger = wrapper.get('.workspace-account .dropdown-block > button')
    expect(trigger.classes()).toContain('btn-block')
    expect(trigger.get('.btn-label').text()).toBe('Admin')
    expect(trigger.attributes('aria-label')).toBe('Admin Admin')
    const avatar = trigger.get('.user-avatar')
    expect(avatar.attributes('aria-label')).toBe('Admin Admin')
    expect(avatar.get('img').attributes('src')).toBe('https://images.example.com/avatar.png')
    expect(avatar.get('img').attributes('referrerpolicy')).toBe('no-referrer')
    await trigger.trigger('click')
    const menu = wrapper.get('.dropdown-content')
    expect(menu.get('.user-avatar img').attributes('src')).toBe(
      'https://images.example.com/avatar.png',
    )
    await avatar.get('img').trigger('error')
    expect(avatar.find('img').exists()).toBe(false)
    expect(avatar.text()).toBe('A')
    expect(menu.find('.user-avatar img').exists()).toBe(false)
    expect(menu.get('.user-avatar').text()).toBe('A')
    wrapper.unmount()
  })
  it.each([
    ['admin', 'Admin'],
    ['user', 'User'],
  ])('shows the %s role as text and limits account links to admins', async (role, label) => {
    const wrapper = mount(App, {
      props: { data: { ...data, isAdmin: role === 'admin', me: { ...data.me!, role } } },
    })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.find('a[href="/keys"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/users"]').exists()).toBe(false)
    await wrapper.get('.workspace-account button').trigger('click')
    const menu = wrapper.get('.dropdown-content')
    expect(menu.get('.account-role').text()).toBe(label)
    expect(menu.find('.role-badge').exists()).toBe(false)
    expect(menu.find('a[href="/keys"]').exists()).toBe(true)
    expect(menu.find('a[href="/users"]').exists()).toBe(role === 'admin')
    expect(menu.find('button[aria-controls]').exists()).toBe(false)
    expect(menu.get('[data-danger-action="signOut"]').text()).toBe('Sign out')
    wrapper.unmount()
  })
  it.each([
    ['en', 'Users', 'API keys', 'Admin'],
    ['zh-CN', '用户管理', '密钥', '管理员'],
  ])(
    'puts localized admin navigation in the account menu for %s',
    async (lang, users, keys, role) => {
      const wrapper = mount(App, {
        props: { data: { ...data, lang } },
        attachTo: document.body,
      })
      const header = wrapper.get('header')
      expect(header.find('nav a[href="/keys"]').exists()).toBe(false)
      expect(header.find('nav a[href="/users"]').exists()).toBe(false)
      const trigger = header.get<HTMLButtonElement>(`button[aria-label="Admin ${role}"]`)
      trigger.element.focus()
      await trigger.trigger('click')
      const menu = header.get('.dropdown-content')
      expect(menu.get('a[href="/keys"]').text()).toBe(keys)
      expect(menu.get('a[href="/users"]').text()).toBe(users)
      expect(menu.get('.account-role').text()).toBe(role)
      await menu.get('a[href="/users"]').trigger('keydown', { key: 'Escape' })
      expect(header.find('.dropdown-content').exists()).toBe(false)
      expect(document.activeElement).toBe(trigger.element)
      expect(trigger.attributes('aria-expanded')).toBe('false')
      wrapper.unmount()
    },
  )
  it('marks the project area current and restores the collapsed sidebar after remount', async () => {
    const wrapper = mount(App, { props: { data } })
    const sidebar = wrapper.get('.workspace-shell')
    const nav = wrapper.get('.workspace-nav')
    expect(sidebar.attributes('data-mode')).toBe('workspace')
    expect(nav.get('[aria-current="page"]').attributes('href')).toBe('/projects')
    await wrapper.get('button[aria-label="Collapse sidebar"]').trigger('click')
    expect(sidebar.attributes('data-sidebar-collapsed')).toBe('true')
    expect(wrapper.get('button[aria-label="Expand sidebar"]').attributes('aria-expanded')).toBe(
      'false',
    )
    wrapper.unmount()
    const restored = mount(App, { props: { data } })
    await flushPromises()
    expect(restored.get('.workspace-shell').attributes('data-sidebar-collapsed')).toBe('true')
    restored.unmount()
  })
  it.each([
    ['domains', '/domains'],
    ['certificates', '/domains'],
    ['dns-providers', '/dns-providers'],
    ['upstreams', '/upstreams'],
    ['certificate-settings', '/settings'],
  ] as const)('marks the current link for %s', (page, path) => {
    const wrapper = mount(PageHeader, {
      props: {
        data: { ...data, certcenter: true, page },
        msg: createCopy('en').msg,
        title: '',
        theme: 'light',
      },
    })
    expect(wrapper.get('.workspace-nav [aria-current="page"]').attributes('href')).toBe(path)
    wrapper.unmount()
  })
  it('blocks repeated submit and escape while saving', async () => {
    const form = createForm(createPage(data))
    let finish!: () => void
    const action = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve
        }),
    )
    const wrapper = mount(DialogPanel, { props: { form, msg: (id: string) => id } })
    form.show('Save', [], {}, action)
    await vi.dynamicImportSettled()
    await flushPromises()
    const pending = form.submit()
    await form.submit()
    await wrapper.get('dialog').trigger('cancel')
    expect(form.open).toBe(true)
    expect(action).toHaveBeenCalledTimes(1)
    finish()
    await pending
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.get('dialog').element.open).toBe(false)
    wrapper.unmount()
  })
})
