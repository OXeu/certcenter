import { it, expect } from 'vite-plus/test'
import { useToastNotifications } from '@oxeu/center-common/ui/toast-state.ts'
import { mountToasts, notify, setToastTheme } from '../src/toast.ts'

it('uses localized labels and preserves them when the theme changes', () => {
  const state = useToastNotifications()
  mountToasts('zh-CN', '', 'light')
  const id = notify('success', 'saved')
  try {
    expect(state.labels).toEqual({ region: '通知', dismiss: '关闭通知' })
    expect(state.theme).toBe('light')
    expect(state.status).toBe('saved')
    expect(state.toasts).toContainEqual(expect.objectContaining({ id, title: 'saved' }))
    setToastTheme('dark')
    expect(state.theme).toBe('dark')
    expect(state.labels.region).toBe('通知')
  } finally {
    state.dismiss(id)
  }
})
