<script setup lang="ts">
import Button from '@oxeu/center-common/ui/Button.vue'
import { useRouter } from 'vue-router'
import NavigationLink from '@oxeu/center-common/ui/NavigationLink.vue'
import { computed, onMounted, onUnmounted } from 'vue'
import DialogPanel from './DialogPanel.vue'
import DangerActions from './DangerActions.vue'
import { createCertificateWorkspace } from './workspace.ts'
import type { PageData } from './data.ts'
import type { PageContext } from './page.ts'

const props = defineProps<{ data: PageData; page: PageContext }>()
const { msg } = props.page
const router = useRouter()
const {
  state,
  form,
  refresh,
  createDomain,
  editPolicy,
  actionsFor,
  pending,
  validity,
  status,
  checkDelegations,
  delegationStatus,
  providerLabel,
} = createCertificateWorkspace(props.data, props.page, (path) => router.push(path))
const isDomains = computed(() => props.data.page === 'domains')
const policies = computed(() => state.detail?.domain.certificates ?? [])
const tabs = ['policies', 'history', 'logs']
const canCreate = computed(() => isDomains.value && props.data.isAdmin)
function domainURL(name: string) {
  return `/domains/${encodeURIComponent(name)}`
}
function date(value: string) {
  return new Date(value).toLocaleString(props.data.lang)
}
function yes(value: boolean) {
  return msg(value ? 'cert.yes' : 'cert.no')
}
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  void refresh()
  timer = setInterval(() => {
    void refresh()
  }, 10000)
})
onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div class="flex flex-wrap gap-2">
    <Button :disabled="state.busy" @click="refresh" variant="secondary">
      {{ msg('common.refresh') }}
    </Button>
    <Button v-if="canCreate" :disabled="state.busy" @click="createDomain" variant="primary">
      {{ msg('cert.addDomain') }}
    </Button>
    <Button v-if="state.detail" :disabled="state.busy" @click="editPolicy()" variant="primary">
      {{ msg('cert.addCertificate') }}
    </Button>
  </div>

  <div v-if="isDomains" class="card table-scroll p-0 max-sm:bg-transparent">
    <table class="table" :aria-label="msg('cert.domains')" :aria-busy="state.busy">
      <thead>
        <tr>
          <th>{{ msg('cert.domain') }}</th>
          <th>{{ msg('cert.owner') }}</th>
          <th>{{ msg('cert.certificates') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="domain in state.domains" :key="domain.name">
          <td :data-label="msg('cert.domain')">
            <NavigationLink class="font-medium hover:underline" :href="domainURL(domain.name)">
              {{ domain.name }}
            </NavigationLink>
          </td>
          <td :data-label="msg('cert.owner')">{{ domain.owner }}</td>
          <td class="ui-numeric" :data-label="msg('cert.certificates')">{{ domain.count }}</td>
        </tr>
        <tr v-if="!state.domains.length">
          <td colspan="3">{{ msg('cert.emptyDomains') }}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <template v-if="state.detail">
    <nav class="flex flex-wrap gap-2" :aria-label="msg('cert.certificates')">
      <Button
        v-for="tab in tabs"
        :key="tab"
        :data-active="state.tab === tab"
        :aria-pressed="state.tab === tab"
        @click="state.tab = tab"
        variant="ghost"
        size="sm"
      >
        {{ msg(`cert.${tab}`) }}
      </Button>
    </nav>
    <div v-if="state.tab === 'policies'" class="grid gap-3.5">
      <div class="space-y-1 text-sm text-muted-foreground">
        <p>{{ msg('cert.policyHelp') }}</p>
        <p>{{ msg('cert.upstreams') }}: {{ state.detail.upstreams.join(', ') }}</p>
      </div>
      <div class="card table-scroll p-0 max-sm:bg-transparent">
        <table class="table" :aria-label="msg('cert.policies')">
          <thead>
            <tr>
              <th>{{ msg('cert.policy') }}</th>
              <th>{{ msg('cert.names') }}</th>
              <th>{{ msg('cert.expires') }}</th>
              <th>{{ msg('cert.automation') }}</th>
              <th>{{ msg('common.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="policy in policies" :key="policy.id">
              <td :data-label="msg('cert.policy')">
                <span class="font-medium">{{ policy.id }}</span>
                <p>{{ status(policy) }}</p>
                <span v-if="!policy.enabled" class="badge">{{ msg('cert.disabled') }}</span>
              </td>
              <td :data-label="msg('cert.names')">
                {{ policy.names.join(', ') }}
                <p class="text-muted-foreground">{{ providerLabel(policy.dns_provider) }}</p>
              </td>
              <td class="ui-numeric" :data-label="msg('cert.expires')">{{ validity(policy) }}</td>
              <td :data-label="msg('cert.automation')">
                <p>{{ msg('cert.autoRenew') }}: {{ yes(policy.auto_renew) }}</p>
                <p>{{ msg('cert.autoDeploy') }}: {{ yes(policy.auto_deploy) }}</p>
              </td>
              <td :data-label="msg('common.actions')">
                <Button :disabled="state.busy" @click="editPolicy(policy)" variant="ghost">
                  {{ msg('common.edit') }}
                </Button>
                <DangerActions
                  :actions="actionsFor(policy)"
                  :label="msg('common.more')"
                  :disabled="pending(policy)"
                />
              </td>
            </tr>
            <tr v-if="!policies.length">
              <td colspan="5">{{ msg('cert.emptyCertificates') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <section v-if="state.detail.delegations.length" class="card space-y-3">
        <h2 class="text-base font-semibold">{{ msg('cert.delegation') }}</h2>
        <p class="text-sm text-muted-foreground">{{ msg('cert.delegationHelp') }}</p>
        <p
          v-for="record in state.detail.delegations"
          :key="record.name + record.target"
          class="break-all font-mono text-sm"
        >
          {{ record.name }} CNAME {{ record.target }}
          <span class="badge">{{ delegationStatus(record) }}</span>
        </p>
        <Button :disabled="state.checking" @click="checkDelegations" variant="secondary">
          {{ msg('cert.checkDelegation') }}
        </Button>
      </section>
    </div>

    <div v-if="state.tab === 'history'" class="card table-scroll p-0 max-sm:bg-transparent">
      <table class="table" :aria-label="msg('cert.history')">
        <thead>
          <tr>
            <th>{{ msg('cert.policy') }}</th>
            <th>{{ msg('cert.names') }}</th>
            <th>{{ msg('cert.validFrom') }}</th>
            <th>{{ msg('cert.expires') }}</th>
            <th>{{ msg('cert.fingerprint') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="certificate in state.detail.certificates" :key="certificate.id">
            <td :data-label="msg('cert.policy')">{{ certificate.policy_id }}</td>
            <td :data-label="msg('cert.names')">{{ certificate.names.join(', ') }}</td>
            <td class="ui-numeric" :data-label="msg('cert.validFrom')">
              {{ date(certificate.not_before) }}
            </td>
            <td class="ui-numeric" :data-label="msg('cert.expires')">
              {{ date(certificate.not_after) }}
            </td>
            <td class="break-all font-mono text-xs" :data-label="msg('cert.fingerprint')">
              {{ certificate.fingerprint }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="state.tab === 'logs'" class="grid gap-3.5">
      <div class="card table-scroll p-0 max-sm:bg-transparent">
        <table class="table" :aria-label="msg('cert.jobs')">
          <thead>
            <tr>
              <th>{{ msg('cert.job') }}</th>
              <th>{{ msg('cert.policy') }}</th>
              <th>{{ msg('common.actions') }}</th>
              <th>{{ msg('cert.status') }}</th>
              <th>{{ msg('cert.time') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="job in state.detail.jobs" :key="job.id">
              <td class="ui-numeric" :data-label="msg('cert.job')">{{ job.id }}</td>
              <td :data-label="msg('cert.policy')">{{ job.policy_id }}</td>
              <td :data-label="msg('common.actions')">{{ msg(`cert.${job.action}`) }}</td>
              <td :data-label="msg('cert.status')">{{ msg(`cert.${job.status}`) }}</td>
              <td class="ui-numeric" :data-label="msg('cert.time')">{{ date(job.created_at) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="card table-scroll p-0 max-sm:bg-transparent">
        <table class="table" :aria-label="msg('cert.logs')">
          <thead>
            <tr>
              <th>{{ msg('cert.time') }}</th>
              <th>{{ msg('cert.job') }}</th>
              <th>{{ msg('cert.stage') }}</th>
              <th>{{ msg('cert.upstreams') }}</th>
              <th>{{ msg('cert.message') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="event in state.detail.events" :key="event.id">
              <td class="ui-numeric" :data-label="msg('cert.time')">
                {{ date(event.created_at) }}
              </td>
              <td class="ui-numeric" :data-label="msg('cert.job')">{{ event.job_id }}</td>
              <td :data-label="msg('cert.stage')">{{ msg(`cert.${event.stage}`) }}</td>
              <td :data-label="msg('cert.upstreams')">{{ event.target }}</td>
              <td :data-label="msg('cert.message')">{{ event.message }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </template>
  <DialogPanel v-if="form.open" :form="form" :msg="msg" />
</template>
