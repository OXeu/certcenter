<script setup lang="ts">
import Button from '@oxeu/center-common/ui/Button.vue'
import { computed, onMounted } from 'vue'
import DialogPanel from './DialogPanel.vue'
import { createSettingsWorkspace } from './workspace.ts'
import { settingsSections } from './settings.ts'
import type { PageContext } from './page.ts'
const props = defineProps<{ page: PageContext }>()
const { msg } = props.page
const { state, form, refresh, edit, rows } = createSettingsWorkspace(props.page)
const unavailable = computed(() => state.busy || !state.settings)
const activation = computed(() =>
  msg(state.settings?.restart_required ? 'settings.restartRequired' : 'settings.active'),
)
const encryption = computed(() =>
  msg(state.settings?.encryption_configured ? 'settings.configured' : 'settings.notConfigured'),
)
onMounted(refresh)
</script>
<template>
  <div class="flex flex-wrap items-center gap-3">
    <Button :disabled="state.busy" @click="refresh" variant="secondary">
      {{ msg('common.refresh') }}
    </Button>
    <span v-if="state.settings" class="badge">{{ activation }}</span>
  </div>
  <p class="text-sm text-muted-foreground">{{ msg('settings.help') }}</p>
  <div v-if="state.settings" class="grid min-w-0 gap-3.5">
    <section
      v-for="section in settingsSections"
      :key="section"
      class="card space-y-3"
      :aria-label="msg(`settings.${section}`)"
    >
      <div class="flex items-center justify-between gap-3">
        <h2 class="text-base font-semibold">{{ msg(`settings.${section}`) }}</h2>
        <Button :disabled="unavailable" @click="edit(section)" variant="secondary">
          {{ msg('common.edit') }}
        </Button>
      </div>
      <p class="text-sm text-muted-foreground">{{ msg(`settings.${section}Help`) }}</p>
      <dl class="divide-y divide-divider">
        <div
          v-for="row in rows(section)"
          :key="row.label"
          class="grid gap-1 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-2 sm:gap-4"
        >
          <dt class="text-sm text-muted-foreground">{{ msg(row.label) }}</dt>
          <dd class="min-w-0 whitespace-pre-wrap wrap-anywhere text-sm">
            {{ row.value }}
          </dd>
        </div>
      </dl>
    </section>
    <section class="card space-y-2" :aria-label="msg('settings.encryption')">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-base font-semibold">{{ msg('settings.encryption') }}</h2>
        <span class="badge">{{ encryption }}</span>
      </div>
      <p class="text-sm text-muted-foreground">{{ msg('settings.encryptionHelp') }}</p>
    </section>
  </div>
  <DialogPanel v-if="form.open" :form="form" :msg="msg" />
</template>
