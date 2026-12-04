<script setup lang="ts">
import AuthCard from '@oxeu/center-common/ui/AuthCard.vue'
import ToastViewport from '@oxeu/center-common/ui/ToastViewport.vue'
import { computed, defineAsyncComponent, onMounted, watch } from 'vue'
import PageHeader from './PageHeader.vue'
import type { PageData } from './data.ts'
import { createPage } from './page.ts'
import { useTheme } from './theme.ts'
import { mountToasts, notify, setToastTheme } from './toast.ts'

const MCPConsentPage = defineAsyncComponent(() => import('./MCPConsentPage.vue'))
const WorkspacePage = defineAsyncComponent(() => import('./WorkspacePage.vue'))
const CertificatePage = defineAsyncComponent(() => import('./CertificatePage.vue'))
const CertificateSettingsPage = defineAsyncComponent(() => import('./CertificateSettingsPage.vue'))
const ProviderPage = defineAsyncComponent(() => import('./ProviderPage.vue'))

const { data } = defineProps<{ data: PageData }>()
const { theme, toggleTheme } = useTheme()
watch(theme, (value) => setToastTheme(value))
const isCertificatePage = computed(() => ['domains', 'certificates'].includes(data.page))
const isSettingsPage = computed(() => data.page === 'certificate-settings')
const isProviderPage = computed(() => ['dns-providers', 'upstreams'].includes(data.page))
const isWorkspace = computed(() =>
  ['projects', 'project', 'users', 'settings', 'keys'].includes(data.page),
)
const page = createPage(data)
const { msg } = page
const title = computed(() => data.project?.name ?? msg(data.title))
const oauthHref = computed(() => (data.oauthEnabled ? '/auth/login' : ''))
const oauthLabel = computed(() => msg('login.continue', { ProviderName: data.providerName }))
const loginSubtitle = computed(() => msg('login.subtitle', { ProviderName: data.providerName }))
onMounted(() => {
  mountToasts(data.lang, data.nonce, theme.value)
  if (data.flash) notify(data.flash.level, data.flash.message)
  if (data.page === 'login' && !data.oauthEnabled) notify('info', msg('login.notConfigured'))
})
</script>
<template>
  <div :data-theme="theme" class="min-h-dvh bg-background text-foreground">
    <ToastViewport />
    <PageHeader :data="data" :msg="msg" :title="title" :theme="theme" @toggle-theme="toggleTheme">
      <AuthCard
        v-if="data.page === 'login'"
        :title="msg('login.title')"
        :eyebrow="msg('app.name')"
        logo-src="/static/brand/icon-32.webp"
        logo-srcset="/static/brand/icon-64.webp 2x"
        :subtitle="loginSubtitle"
        :oauth-href="oauthHref"
        :oauth-label="oauthLabel"
      />
      <MCPConsentPage v-if="data.page === 'mcp-consent'" :data="data" :page="page" />
      <WorkspacePage v-if="isWorkspace" :data="data" :page="page" :title="title" />
      <CertificatePage v-if="isCertificatePage" :data="data" :page="page" />
      <CertificateSettingsPage v-if="isSettingsPage" :page="page" />
      <ProviderPage v-if="isProviderPage" :data="data" :page="page" />
    </PageHeader>
  </div>
</template>
