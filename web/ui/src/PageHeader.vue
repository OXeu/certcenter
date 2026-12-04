<script setup lang="ts">
import Button from '@oxeu/center-common/ui/Button.vue'
import { navigateDocument } from '@oxeu/center-common/ui/navigation.ts'
import NavigationLink from '@oxeu/center-common/ui/NavigationLink.vue'
import DropdownMenu from '@oxeu/center-common/ui/DropdownMenu.vue'
import WorkspaceShell from '@oxeu/center-common/ui/WorkspaceShell.vue'
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import { api } from './core.ts'
import { createPage } from './page.ts'
import { createForm } from './forms.ts'
import { dangerAction } from './danger.ts'
import type { PageData } from './data.ts'
import type { Copy } from './i18n.ts'
import type { Theme } from './theme.ts'

const DialogPanel = defineAsyncComponent(() => import('./DialogPanel.vue'))

const props = defineProps<{
  data: PageData
  msg: Copy['msg']
  title: string
  theme: Theme
  headerOnly?: boolean
}>()

const emit = defineEmits<{ 'toggle-theme': [] }>()
const { data, msg } = props
const brandIcon = {
  src: '/static/brand/icon-32.webp',
  srcset: '/static/brand/icon-64.webp 2x, /static/brand/icon-128.webp 4x',
}
const themeLabel = computed(() => msg(props.theme === 'dark' ? 'theme.toLight' : 'theme.toDark'))
const themeIcon = computed(() => (props.theme === 'dark' ? 'ri-moon-line' : 'ri-sun-line'))

const mode = computed(() => {
  if (props.headerOnly) return 'docs'
  if (data.page === 'login' || data.page === 'mcp-consent') return 'auth'
  return 'workspace'
})
const homeURL = computed(() => (data.certcenter ? '/domains' : '/projects'))
const navigation = computed(() => {
  const links = []
  const current = data.page
  if (data.loggedIn) {
    links.push({
      href: homeURL.value,
      label: msg(data.certcenter ? 'cert.domains' : 'nav.projects'),
      icon: data.certcenter ? 'ri-shield-check-line' : 'ri-folder-line',
      current: data.certcenter
        ? current === 'domains' || current === 'certificates'
        : current === 'projects' || current === 'project',
    })
  }
  if (data.isAdmin && data.certcenter) {
    links.push(
      {
        href: '/dns-providers',
        label: msg('cert.dnsProviders'),
        icon: 'ri-global-line',
        current: current === 'dns-providers',
      },
      {
        href: '/upstreams',
        label: msg('cert.upstreams'),
        icon: 'ri-server-line',
        current: current === 'upstreams',
      },
    )
  }
  if (data.isAdmin) {
    links.push({
      href: '/settings',
      label: msg('title.settings'),
      icon: 'ri-settings-3-line',
      current: current === 'settings' || current === 'certificate-settings',
    })
  }
  return links
})
const avatarFailed = ref(false)
const avatarSource = computed(() => data.me?.avatar_url ?? '')
const showAvatar = computed(() => Boolean(avatarSource.value) && !avatarFailed.value)
watch(avatarSource, () => {
  avatarFailed.value = false
})
const roleIcon = computed(() => {
  if (data.me?.role === 'admin') return 'ri-vip-crown-line'
  return 'ri-eye-line'
})
const avatarInitial = computed(() => {
  const name = data.me?.name.trim() || data.me?.email || ''
  return Array.from(name)[0]?.toLocaleUpperCase() ?? ''
})
const identityLabel = computed(() => `${data.me?.name ?? ''} ${roleLabel.value}`)
const roleLabel = computed(() => (data.me === null ? '' : msg(`role.${data.me.role}`)))
const form = createForm(createPage(data))
const userMenu = ref<InstanceType<typeof DropdownMenu> | null>(null)
const accountAction = computed(() =>
  dangerAction(form, 'signOut', msg('nav.signOut'), data.me?.name ?? '', logout),
)
watch(
  () => form.open,
  async (open) => {
    if (!open) {
      await nextTick()
      userMenu.value?.focus()
    }
  },
)
async function logout(): Promise<void> {
  await api('/logout', { method: 'POST', csrf: data.csrf })
  navigateDocument('/login', 'sign-out')
}
</script>

<template>
  <NavigationLink
    v-if="mode === 'workspace'"
    class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:p-2"
    href="#main"
  >
    {{ msg('nav.skip') }}
  </NavigationLink>
  <WorkspaceShell
    :mode="mode"
    :links="navigation"
    :nav-label="msg('nav.main')"
    :collapse-label="msg('nav.collapseSidebar')"
    :expand-label="msg('nav.expandSidebar')"
    sidebar-storage-key="cc_sidebar_collapsed"
  >
    <template #brand>
      <NavigationLink class="workspace-brand-link" :href="homeURL">
        <img
          :src="brandIcon.src"
          :srcset="brandIcon.srcset"
          class="size-8 shrink-0 rounded-md"
          width="32"
          height="32"
          alt=""
        />
        <span>{{ msg('app.name') }}</span>
      </NavigationLink>
    </template>
    <template #utilities>
      <Button
        :aria-label="themeLabel"
        @click="emit('toggle-theme')"
        variant="ghost"
        content="icon"
        :icon="themeIcon"
      />
      <DropdownMenu :label="data.languageLabel" compact>
        <template #trigger><i class="ri-global-line" aria-hidden="true"></i></template>
        <Button
          v-for="language in data.languages"
          :key="language.tag"
          :href="`/language?lang=${language.tag}`"
          :aria-current="language.tag === data.lang ? 'true' : undefined"
          :data-active="language.tag === data.lang"
          variant="ghost"
          block
          align="start"
        >
          {{ language.label }}
        </Button>
      </DropdownMenu>
    </template>
    <template v-if="data.loggedIn && data.me" #account>
      <DropdownMenu ref="userMenu" :label="identityLabel" compact>
        <template #trigger>
          <div class="user-avatar" role="img" :aria-label="identityLabel">
            <img
              v-if="showAvatar"
              :src="avatarSource"
              class="avatar-image"
              alt=""
              referrerpolicy="no-referrer"
              @error="avatarFailed = true"
            />
            <span v-else-if="avatarInitial" aria-hidden="true">{{ avatarInitial }}</span>
            <i v-else class="ri-user-line" aria-hidden="true"></i>
          </div>
        </template>
        <div class="w-56 max-w-full">
          <div class="flex flex-col items-center gap-2 p-3 text-center">
            <div class="user-avatar h-10 w-10" role="img" :aria-label="identityLabel">
              <img
                v-if="showAvatar"
                :src="avatarSource"
                class="avatar-image"
                alt=""
                referrerpolicy="no-referrer"
                @error="avatarFailed = true"
              />
              <span v-else-if="avatarInitial" aria-hidden="true">{{ avatarInitial }}</span>
              <i v-else class="ri-user-line" aria-hidden="true"></i>
            </div>
            <p class="w-full break-words text-sm font-semibold">{{ data.me.name }}</p>
            <div class="flex items-center justify-center gap-2">
              <span class="badge role-badge" :data-role="data.me.role" aria-hidden="true">
                <i :class="roleIcon" aria-hidden="true"></i>
              </span>
              <p class="text-sm text-muted-foreground">{{ roleLabel }}</p>
            </div>
          </div>
          <div class="border-t border-divider pt-1">
            <Button
              href="/keys"
              :aria-label="msg('title.keys')"
              :aria-current="data.page === 'keys' ? 'page' : undefined"
              :data-active="data.page === 'keys'"
              variant="ghost"
              block
              align="start"
              content="icon-text"
              icon="ri-key-2-line"
            >
              <span>{{ msg('nav.keys') }}</span>
            </Button>
            <Button
              v-if="data.isAdmin"
              href="/users"
              :aria-current="data.page === 'users' ? 'page' : undefined"
              :data-active="data.page === 'users'"
              variant="ghost"
              block
              align="start"
              content="icon-text"
              icon="ri-group-line"
            >
              <span>{{ msg('nav.users') }}</span>
            </Button>
          </div>
          <div class="mt-1 border-t border-divider pt-1">
            <Button
              type="button"
              data-danger-action="signOut"
              :disabled="form.busy"
              @click="accountAction.request()"
              variant="danger"
              block
              align="start"
            >
              {{ msg('nav.signOut') }}
            </Button>
          </div>
        </div>
      </DropdownMenu>
    </template>
    <h1
      v-if="mode === 'workspace'"
      id="main"
      tabindex="-1"
      class="break-words text-xl font-semibold tracking-tight"
    >
      {{ title }}
    </h1>
    <slot v-if="!headerOnly" />
  </WorkspaceShell>
  <DialogPanel v-if="form.open" :form="form" :msg="msg" />
</template>
