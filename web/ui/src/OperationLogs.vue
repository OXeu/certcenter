<script setup lang="ts">
import Button from '@oxeu/center-common/ui/Button.vue'
import { computed, reactive } from 'vue'
import {
  formatOperationDuration,
  mergeOperationLogs,
  type OperationLogEntry,
} from './operation-logs.ts'
import type { Event, Job, Policy } from './certificates.ts'
import type { Copy } from './i18n.ts'

const props = defineProps<{
  jobs: Job[]
  events: Event[]
  policies: Policy[]
  lang: string
  msg: Copy['msg']
}>()
const { msg } = props
const expandLabel = msg('cert.logExpand')
const collapseLabel = msg('cert.logCollapse')
const expanded = reactive(new Set<number>())
const dateTime = computed(
  () => new Intl.DateTimeFormat(props.lang, { dateStyle: 'medium', timeStyle: 'medium' }),
)

function isExpanded(key: number): boolean {
  return expanded.has(key)
}

function toggle(key: number): void {
  if (isExpanded(key)) expanded.delete(key)
  else expanded.add(key)
}

function formatTime(value?: string): string {
  const time = value ? Date.parse(value) : NaN
  return Number.isFinite(time) ? dateTime.value.format(time) : ''
}

function stageLabel(stage: string): string {
  if (stage === 'unknown') return msg('cert.logUnknown')
  const key = `cert.${stage}`
  const label = msg(key)
  return label === key ? stage.replaceAll('_', ' ') : label
}

function summarize(log: OperationLogEntry): string {
  if (!log.steps.length) return msg('cert.logNoSteps')
  const step = log.summaryStep
  if (!step) return stageLabel(log.status)
  const message = step.message.trim() || stageLabel(step.stage)
  return step.target
    ? msg('cert.logTargetSummary', { Target: step.target, Message: message })
    : message
}

const entries = computed(() => {
  const policies = new Map(props.policies.map((policy) => [policy.id, policy]))
  return mergeOperationLogs(props.jobs, props.events).map((log) => {
    const action = log.action ? stageLabel(log.action) : msg('cert.logFallback')
    const trigger =
      log.automatic === undefined ? '' : msg(log.automatic ? 'cert.logAuto' : 'cert.logManual')
    const startLabel = msg(log.hasJob ? 'cert.logStarted' : 'cert.logFirstRecorded')
    const startTime = formatTime(log.startedAt)
    const duration = log.hasJob ? formatOperationDuration(log.startedAt, log.finishedAt, msg) : ''
    return {
      key: log.key,
      status: log.status,
      startedAt: log.startedAt,
      steps: log.steps,
      title: log.policyId ? msg('cert.logTitle', { Action: action, Policy: log.policyId }) : action,
      trigger,
      startLabel,
      startTime,
      duration,
      summary: summarize(log),
      stepCount: msg(log.steps.length === 1 ? 'cert.logOneStep' : 'cert.logStepCount', {
        Count: String(log.steps.length),
      }),
      details: [
        { label: msg('cert.policy'), value: log.policyId || msg('cert.logUnknown') },
        { label: msg('cert.names'), value: policies.get(log.policyId)?.names.join(', ') },
        { label: msg('cert.logTrigger'), value: trigger || msg('cert.logUnknown') },
        { label: startLabel, value: startTime },
        { label: msg('cert.logFinished'), value: formatTime(log.finishedAt) },
        { label: msg('cert.logDuration'), value: duration },
        { label: msg('cert.upstreams'), value: log.upstreams.join(', ') },
      ].filter(({ value }) => value),
    }
  })
})
</script>

<template>
  <ol v-if="entries.length" class="operation-list" role="list" :aria-label="msg('cert.logs')">
    <li v-for="entry in entries" :key="entry.key" class="card">
      <div class="operation-header">
        <div class="operation-heading">
          <h2 class="section-title">{{ entry.title }}</h2>
          <span class="badge operation-status" :data-status="entry.status">
            {{ stageLabel(entry.status) }}
          </span>
          <span v-if="entry.trigger" class="badge">{{ entry.trigger }}</span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          content="icon-text"
          icon="arrow-down-s-line"
          :aria-expanded="isExpanded(entry.key)"
          @click="toggle(entry.key)"
        >
          {{ isExpanded(entry.key) ? collapseLabel : expandLabel }}
        </Button>
      </div>
      <p class="operation-summary">{{ entry.summary }}</p>
      <p class="operation-facts">
        <span v-if="entry.startTime">
          {{ entry.startLabel }}
          <time :datetime="entry.startedAt">{{ entry.startTime }}</time>
        </span>
        <span v-if="entry.duration">{{ entry.duration }}</span>
        <span>{{ entry.stepCount }}</span>
      </p>

      <div v-if="isExpanded(entry.key)" class="operation-details">
        <dl class="operation-metadata">
          <div v-for="field in entry.details" :key="field.label">
            <dt>{{ field.label }}</dt>
            <dd>{{ field.value }}</dd>
          </div>
        </dl>
        <ol
          v-if="entry.steps.length"
          class="operation-timeline"
          role="list"
          :aria-label="msg('cert.logTimeline')"
        >
          <li v-for="event in entry.steps" :key="event.id" class="operation-step">
            <div class="operation-step-heading">
              <time :datetime="event.created_at">{{ formatTime(event.created_at) }}</time>
              <span class="badge">{{ stageLabel(event.stage) }}</span>
              <span v-if="event.target">{{ event.target }}</span>
            </div>
            <p v-if="event.message" class="operation-step-message">{{ event.message }}</p>
          </li>
        </ol>
        <p v-else class="page-help">{{ msg('cert.logNoSteps') }}</p>
      </div>
    </li>
  </ol>
  <p v-else class="card page-help">{{ msg('cert.logEmpty') }}</p>
</template>
