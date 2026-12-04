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
  <div class="page-toolbar settings-toolbar">
    <Button :disabled="state.busy" @click="refresh" variant="secondary">
      {{ msg('common.refresh') }}
    </Button>
    <span v-if="state.settings" class="badge">{{ activation }}</span>
  </div>
  <p class="page-help">{{ msg('settings.help') }}</p>
  <div v-if="state.settings" class="page-sections">
    <section
      v-for="section in settingsSections"
      :key="section"
      class="card settings-card"
      :aria-label="msg(`settings.${section}`)"
    >
      <div class="settings-card-header">
        <h2 class="section-title">{{ msg(`settings.${section}`) }}</h2>
        <Button :disabled="unavailable" @click="edit(section)" variant="secondary">
          {{ msg('common.edit') }}
        </Button>
      </div>
      <p class="page-help">{{ msg(`settings.${section}Help`) }}</p>
      <dl>
        <div v-for="row in rows(section)" :key="row.label" class="setting-row">
          <dt>{{ msg(row.label) }}</dt>
          <dd>
            {{ row.value }}
          </dd>
        </div>
      </dl>
    </section>
    <section class="card encryption-card" :aria-label="msg('settings.encryption')">
      <div class="page-toolbar">
        <h2 class="section-title">{{ msg('settings.encryption') }}</h2>
        <span class="badge">{{ encryption }}</span>
      </div>
      <p class="page-help">{{ msg('settings.encryptionHelp') }}</p>
    </section>
  </div>
  <DialogPanel v-if="form.open" :form="form" :msg="msg" />
</template>
