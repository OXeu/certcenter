import { createToastController } from '@oxeu/center-common/ui/toast.ts'
import { createCopy } from './i18n.ts'

export const { mountToasts, notify, setToastTheme } = createToastController((lang) => {
  const { msg } = createCopy(lang)
  return { region: msg('toast.region'), dismiss: msg('toast.dismiss') }
})
