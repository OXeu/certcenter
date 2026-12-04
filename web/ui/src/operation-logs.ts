/* oxlint-disable unicorn/no-array-sort -- These arrays are local and sort supports ES2022. */
import type { Event, Job } from './certificates.ts'
import type { Copy } from './i18n.ts'

export type OperationLogEntry = {
  key: number
  policyId: string
  action?: string
  status: string
  automatic?: boolean
  hasJob: boolean
  startedAt: string
  finishedAt?: string
  upstreams: string[]
  steps: Event[]
  summaryStep?: Event
}

const deploymentStages: ReadonlySet<string> = new Set([
  'deploying',
  'uploaded',
  'cloud_update',
  'deployed',
  'deployment_failed',
])

function isFinished(status: string | undefined): status is 'succeeded' | 'failed' {
  return status === 'succeeded' || status === 'failed'
}

function timestamp(value: string): number {
  return Date.parse(value) || 0
}

function distinctFailure(message: string, failures: readonly Event[]): string {
  if (failures.some((step) => step.message === message)) return ''

  // The worker joins wrapped upstream errors with newlines.
  const repeats = failures
    .map((step) => `upstream ${step.target}: ${step.message}`.split('\n'))
    .sort((left, right) => right.length - left.length)
  const lines = message.split('\n')
  const remaining: string[] = []
  for (let index = 0; index < lines.length;) {
    const repeat = repeats.find((part) =>
      part.every((line, offset) => line === lines[index + offset]),
    )
    if (repeat) index += repeat.length
    else {
      remaining.push(lines[index])
      index++
    }
  }
  return remaining.join('\n')
}

function timeline(ordered: readonly Event[]): Event[] {
  const steps: Event[] = []
  const failures: Event[] = []
  let previous: Event | undefined
  for (const event of ordered) {
    if (
      previous?.stage === event.stage &&
      previous.target === event.target &&
      previous.message === event.message
    ) {
      continue
    }
    previous = event
    if (event.stage === 'deployment_failed' && event.message) failures.push(event)
    if (event.stage === 'failed' && event.message && failures.length > 0) {
      const message = distinctFailure(event.message, failures)
      if (message) steps.push({ ...event, message })
    } else steps.push(event)
  }
  if (ordered.at(-1)?.stage === 'succeeded' && steps.length > 1) steps.pop()
  return steps
}

function summaryStep(steps: readonly Event[], status: string): Event | undefined {
  if (status !== 'failed') return steps.at(-1)
  for (let index = steps.length - 1; index >= 0; index--) {
    const step = steps[index]
    if (step.stage === 'failed' || step.stage === 'deployment_failed') return step
  }
  return undefined
}

export function mergeOperationLogs(
  jobs: readonly Job[],
  events: readonly Event[],
): OperationLogEntry[] {
  const jobsById = new Map(jobs.map((job) => [job.id, job]))
  const eventsByJob = new Map<number, Event[]>(jobs.map((job) => [job.id, []]))
  for (const event of events) {
    const group = eventsByJob.get(event.job_id)
    if (group) group.push(event)
    else eventsByJob.set(event.job_id, [event])
  }

  const entries = Array.from(eventsByJob, ([key, group]): OperationLogEntry => {
    const job = jobsById.get(key)
    const ordered = group.sort(
      (left, right) =>
        timestamp(left.created_at) - timestamp(right.created_at) || left.id - right.id,
    )
    const last = ordered.at(-1)
    const status = job?.status ?? (isFinished(last?.stage) ? last.stage : 'unknown')
    const steps = timeline(ordered)
    const terminal = last?.stage === status ? last : undefined
    const upstreams = ordered
      .filter((step) => step.target && deploymentStages.has(step.stage))
      .map((step) => step.target)

    return {
      key,
      policyId: job?.policy_id ?? last?.policy_id ?? '',
      action: job?.action,
      status,
      automatic: job?.automatic,
      hasJob: job !== undefined,
      startedAt: job?.created_at ?? ordered[0]?.created_at ?? '',
      finishedAt: isFinished(status) ? job?.updated_at || terminal?.created_at : undefined,
      upstreams: [...new Set(upstreams)],
      steps,
      summaryStep: summaryStep(steps, status),
    }
  })

  return entries.sort(
    (left, right) => timestamp(right.startedAt) - timestamp(left.startedAt) || right.key - left.key,
  )
}

export function formatOperationDuration(
  startedAt: string,
  finishedAt: string | undefined,
  msg: Copy['msg'],
): string {
  if (!finishedAt) return ''
  const elapsed = Date.parse(finishedAt) - Date.parse(startedAt)
  if (!Number.isFinite(elapsed) || elapsed < 0) return ''
  const seconds = Math.floor(elapsed / 1000)
  if (seconds === 0) return msg('cert.logUnderSecond')
  if (seconds < 60) return msg('cert.logSeconds', { Seconds: String(seconds) })
  return msg('cert.logMinutes', {
    Minutes: String(Math.floor(seconds / 60)),
    Seconds: String(seconds % 60),
  })
}
