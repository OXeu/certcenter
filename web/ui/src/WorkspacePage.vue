<script setup lang="ts">
import Button from '@oxeu/center-common/ui/Button.vue'
import DropdownMenu from '@oxeu/center-common/ui/DropdownMenu.vue'
import NavigationLink from '@oxeu/center-common/ui/NavigationLink.vue'
import { computed, defineAsyncComponent, onMounted } from 'vue'
import DangerActions from './DangerActions.vue'
const DialogPanel = defineAsyncComponent(() => import('./DialogPanel.vue'))
import { createWorkspace } from './workspace.ts'

const props = defineProps({
  data: { type: Object, required: true },
  page: { type: Object, required: true },
  title: { type: String, required: true },
})
const data = props.data as import('./data.ts').PageData
const page = props.page as import('./page.ts').PageContext
const { msg } = page
const {
  state,
  form,
  refresh,
  select,
  edit,
  editChoices,
  choose,
  toggleView,
  actionsFor,
  environment,
  newEnvironment,
} = createWorkspace(data, page)
const choiceEditor = computed(() => ['settings', 'users'].includes(data.page))
const environmentLabel = computed(() => `${msg('projects.environment')}: ${state.env}`)
const canCreate = computed(
  () =>
    data.canWrite && data.page !== 'users' && data.page !== 'settings' && state.tab !== 'proposals',
)
const keyDescription = computed(() =>
  data.certcenter ? 'keys.domainDescription' : 'keys.description',
)
const showViewSwitch = computed(() => data.isAdmin && data.page === 'projects')
const viewLabel = computed(() => msg(state.view === 'all' ? 'projects.mine' : 'projects.all'))
const reviewing = computed(() => data.page === 'project' && state.tab === 'proposals')
const columns = computed(() => {
  if (data.page === 'settings') return ['key', 'value']
  if (data.page === 'projects') return ['name', 'slug', 'description']
  if (data.page === 'users') return ['name', 'email', 'role', 'last_login_at']
  if (state.tab === 'keys') return ['name', 'prefix', 'scopes', 'last_used_at']
  if (state.tab === 'proposals') return ['environment', 'key', 'action', 'value', 'reason']
  return ['key', 'value', 'description', 'updated_at']
})
const labels: Record<string, string> = {
  name: 'common.name',
  slug: 'common.slug',
  description: 'common.description',
  email: 'users.email',
  role: 'users.role',
  last_login_at: 'users.lastLogin',
  prefix: 'projects.prefix',
  scopes: 'keys.scopes',
  last_used_at: 'projects.lastUsed',
  environment: 'projects.environment',
  key: 'projects.key',
  action: 'projects.proposalAction',
  value: 'projects.value',
  reason: 'projects.proposalReason',
  updated_at: 'projects.updated',
}
function cell(row: any, column: string) {
  if (data.page === 'settings')
    return msg(
      column === 'key'
        ? 'settings.registration'
        : row.value
          ? 'settings.allowed'
          : 'settings.closed',
    )
  if (column === 'scopes') return scopeText(row.scopes)
  if (column === 'role') return msg(`role.${row[column]}`)
  if (column.endsWith('_at'))
    return row[column] ? new Date(row[column]).toLocaleString(data.lang) : ''
  return row[column] ?? ''
}
function scopeText(scopes: { project?: string; domain?: string; permissions: string[] }[]) {
  if (!scopes.length) return msg('keys.noScopes')
  return scopes
    .map((scope) => {
      const target = data.certcenter ? scope.domain : scope.project
      const all = data.certcenter ? 'keys.allDomains' : 'keys.allProjects'
      const project = target === '*' ? msg(all) : target
      return `${project}: ${scope.permissions.map((permission) => msg(`scope.${permission}`)).join(', ')}`
    })
    .join('\n')
}
onMounted(refresh)
</script>
<template>
  <p v-if="data.page === 'keys'" class="text-sm text-muted-foreground">
    {{ msg(keyDescription) }}
  </p>
  <div class="flex flex-wrap items-center gap-2">
    <template v-if="data.page === 'project'">
      <Button
        v-for="tab in ['items', 'keys', 'proposals']"
        :key="tab"
        :data-active="state.tab === tab"
        :aria-pressed="state.tab === tab"
        :disabled="state.busy"
        @click="select(tab)"
        variant="ghost"
        size="sm"
      >
        {{ msg(`projects.${tab}`) }}
      </Button>
      <DropdownMenu :disabled="state.busy" :label="environmentLabel">
        <Button
          v-for="env in state.environments"
          :key="env.slug"
          :aria-pressed="state.env === env.slug"
          :data-active="state.env === env.slug"
          :disabled="state.busy"
          @click="environment(env.slug)"
          variant="ghost"
          block
          align="start"
        >
          {{ env.name }} ({{ env.slug }})
        </Button>
      </DropdownMenu>
      <Button
        v-if="data.canWrite"
        :disabled="state.busy"
        @click="newEnvironment"
        variant="secondary"
      >
        {{ msg('common.newEnvironment') }}
      </Button>
    </template>
    <Button v-if="showViewSwitch" :disabled="state.busy" @click="toggleView" variant="secondary">
      {{ viewLabel }}
    </Button>
    <Button :disabled="state.busy" @click="refresh" variant="secondary">
      {{ msg('common.refresh') }}
    </Button>
    <Button v-if="canCreate" :disabled="state.busy" @click="edit()" variant="primary">
      {{ msg('common.create') }}
    </Button>
  </div>
  <div class="card table-scroll p-0 max-sm:bg-transparent">
    <table class="table" :aria-label="title" :aria-busy="state.busy">
      <thead>
        <tr>
          <th v-for="column in columns" :key="column" scope="col">
            {{ msg(labels[column]) }}
          </th>
          <th v-if="data.canWrite || data.isAdmin" scope="col">
            {{ msg('common.actions') }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in state.rows" :key="row.id ?? row.slug ?? row.key">
          <td v-for="column in columns" :key="column" :data-label="msg(labels[column])">
            <NavigationLink
              v-if="data.page === 'projects' && column === 'name'"
              :href="`/projects/${encodeURIComponent(row.slug)}`"
              class="font-medium hover:underline"
              >{{ row.name }}</NavigationLink
            >
            <span v-else class="whitespace-pre-wrap wrap-anywhere">{{ cell(row, column) }}</span>
          </td>
          <td v-if="data.canWrite || data.isAdmin" :data-label="msg('common.actions')">
            <DropdownMenu v-if="choiceEditor" :disabled="state.busy" :label="msg('common.edit')">
              <Button
                v-for="choice in editChoices(row)"
                :key="choice.value"
                :aria-pressed="choice.selected"
                :data-active="choice.selected"
                :disabled="state.busy"
                @click="choose(row, choice.value)"
                variant="ghost"
                block
                align="start"
              >
                {{ choice.label }}
              </Button>
            </DropdownMenu>
            <Button
              v-else-if="!reviewing"
              :disabled="state.busy"
              @click="edit(row)"
              variant="ghost"
            >
              {{ msg('common.edit') }}
            </Button>
            <DangerActions
              v-if="data.page !== 'settings'"
              :actions="actionsFor(row)"
              :label="msg('common.more')"
              :disabled="state.busy"
            />
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <DialogPanel v-if="form.open" :form="form" :msg="msg" />
</template>
