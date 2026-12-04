import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vite-plus/test'
import OperationLogs from '../src/OperationLogs.vue'
import { createCopy } from '../src/i18n.ts'
import { formatOperationDuration, mergeOperationLogs } from '../src/operation-logs.ts'
import type { Event, Job, Policy } from '../src/certificates.ts'

const startedAt = '2026-12-04T12:00:00Z'
const deployingAt = '2026-12-04T12:00:03Z'
const finishedAt = '2026-12-04T12:02:05Z'
const job: Job = {
  id: 987654,
  policy_id: 'public-cert',
  action: 'issue',
  status: 'succeeded',
  automatic: true,
  created_at: startedAt,
  updated_at: finishedAt,
}
const queued: Job = {
  id: 876543,
  policy_id: 'internal-cert',
  action: 'deploy',
  status: 'queued',
  automatic: false,
  created_at: '2026-12-04T12:03:00Z',
  updated_at: '2026-12-04T12:03:00Z',
}
const policy: Policy = {
  id: job.policy_id,
  names: ['example.com', '*.example.com'],
  dns_provider: 'dns-provider',
  enabled: true,
  auto_renew: true,
  renew_before_days: 30,
  auto_deploy: true,
  upstreams: ['cloud', 'unused-upstream'],
}

function event(id: number, stage: string, fields: Partial<Event> = {}): Event {
  return {
    id,
    stage,
    job_id: job.id,
    policy_id: job.policy_id,
    message: '',
    target: '',
    created_at: deployingAt,
    ...fields,
  }
}

describe('mergeOperationLogs', () => {
  it('groups by job and sorts newest operations first and events by time then ID', () => {
    const upload = event(5, 'uploaded', { target: 'cloud' })
    const deploy = event(4, 'deploying', { target: 'cloud' })
    const issued = event(6, 'issued', { created_at: '2026-12-04T13:00:01+01:00' })
    const duplicate = { ...deploy, id: 7 }
    const complete = event(8, 'succeeded', {
      created_at: finishedAt,
      message: 'Operation completed',
    })
    const events = [{ ...complete, id: 9 }, complete, duplicate, deploy, upload, issued]
    const [first, second] = mergeOperationLogs([job, queued], events)
    expect(first).toMatchObject({ key: queued.id, steps: [], finishedAt: undefined })
    expect(second).toMatchObject({
      key: job.id,
      steps: [issued, deploy, upload, duplicate],
      summaryStep: duplicate,
      upstreams: ['cloud'],
      finishedAt,
    })
    expect(events.map((step) => step.id)).toEqual([9, 8, 7, 4, 5, 6])
  })

  it('drops consecutive copies only when stage, target and message all match', () => {
    const first = event(1, 'deploying', { target: 'cloud', message: 'Starting upload' })
    const copy = { ...first, id: 2 }
    const otherTarget = { ...first, id: 3, target: 'ssh' }
    const otherMessage = { ...otherTarget, id: 4, message: 'Retrying upload' }
    const otherStage = { ...otherMessage, id: 5, stage: 'uploaded' }
    const again = { ...first, id: 6 }
    const [entry] = mergeOperationLogs(
      [job],
      [again, otherStage, otherMessage, otherTarget, copy, first],
    )
    expect(entry.steps).toEqual([first, otherTarget, otherMessage, otherStage, again])
  })

  it('retains a success-only timeline and groups orphan events under stable keys', () => {
    const loneSuccess = event(1, 'succeeded', { created_at: finishedAt })
    const orphanSteps = [
      event(2, 'deploying', {
        job_id: 654321,
        policy_id: 'older-policy',
        created_at: '2026-12-04T12:05:00Z',
        target: 'cloud',
      }),
      event(3, 'failed', {
        job_id: 654321,
        policy_id: 'older-policy',
        created_at: '2026-12-04T12:06:00Z',
        message: 'Upload denied',
      }),
    ]
    const otherOrphan = event(4, 'issued', { job_id: 456789 })
    const result = mergeOperationLogs(
      [{ ...job, updated_at: undefined }],
      [otherOrphan, orphanSteps[1], loneSuccess, orphanSteps[0]],
    )
    expect(result.map((entry) => entry.key)).toEqual([654321, 456789, job.id])
    expect(result[0]).toMatchObject({
      hasJob: false,
      policyId: 'older-policy',
      status: 'failed',
      startedAt: orphanSteps[0].created_at,
      finishedAt: orphanSteps[1].created_at,
      steps: orphanSteps,
    })
    expect(result[1]).toMatchObject({ status: 'unknown', steps: [otherOrphan] })
    expect(result[2]).toMatchObject({ steps: [loneSuccess], finishedAt })
  })

  it.each(['Permission denied', 'upstream cloud: Permission denied'])(
    'drops a terminal failure already logged as a deployment failure (%s)',
    (message) => {
      const failure = event(1, 'deployment_failed', {
        target: 'cloud',
        message: 'Permission denied',
      })
      const terminal = event(2, 'failed', { message })
      const [entry] = mergeOperationLogs([{ ...job, status: 'failed' }], [terminal, failure])
      expect(entry.steps).toEqual([failure])
      expect(entry.summaryStep).toEqual(failure)
    },
  )

  it('keeps unique details in a joined terminal error, including similar lines', () => {
    const cloudError = 'Connection failed\nTLS handshake timed out'
    const cloud = event(1, 'deployment_failed', { target: 'cloud', message: cloudError })
    const ssh = event(2, 'deployment_failed', { target: 'ssh', message: 'Permission denied' })
    const distinct = 'upstream ssh: Permission denied for a second account'
    const terminal = event(3, 'failed', {
      message: `upstream cloud: ${cloudError}\n${distinct}\nupstream ssh: Permission denied`,
    })
    const [entry] = mergeOperationLogs([{ ...job, status: 'failed' }], [terminal, ssh, cloud])
    expect(entry.steps).toEqual([cloud, ssh, { ...terminal, message: distinct }])
    expect(entry.summaryStep?.message).toBe(distinct)
    expect(terminal.message).toContain(cloudError)
  })
})

describe('formatOperationDuration', () => {
  it.each([
    ['2026-12-04T12:00:00.012Z', '< 1s', '< 1 秒'],
    ['2026-12-04T12:00:12.290Z', '12s', '12 秒'],
    [finishedAt, '2m 5s', '2 分 5 秒'],
    [undefined, '', ''],
    ['invalid time', '', ''],
    ['2026-12-04T11:59:59Z', '', ''],
  ])('formats elapsed time in both locales for %s', (end, english, chinese) => {
    expect(formatOperationDuration(startedAt, end, createCopy('en').msg)).toBe(english)
    expect(formatOperationDuration(startedAt, end, createCopy('zh-CN').msg)).toBe(chinese)
  })
})

const copy = createCopy('en')
const longMessage = `Upload completed\n${'certificate-library-reference-'.repeat(10)}`
const issuing = event(1, 'issuing', {
  created_at: startedAt,
  target: policy.dns_provider,
  message: 'Preparing DNS validation',
})
const checking = event(2, 'provider_check')
const uploaded = event(3, 'uploaded', { target: 'cloud', message: longMessage })
const completed = event(4, 'succeeded', { created_at: finishedAt, message: 'Operation completed' })

describe('OperationLogs', () => {
  it('renders one operation list with readable summaries and no visible job IDs', () => {
    const wrapper = mount(OperationLogs, {
      props: { ...copy, jobs: [job, queued], events: [uploaded, completed], policies: [policy] },
    })
    expect(wrapper.findAll('[role="list"]')).toHaveLength(1)
    expect(wrapper.findAll('table')).toHaveLength(0)
    const [pending, success] = wrapper.findAll('.operation-list > li')
    expect(pending.get('h2').text()).toBe('Deploy · internal-cert')
    expect(pending.get('[data-status="queued"]').text()).toBe('Queued')
    expect(pending.text()).toContain('Manual')
    expect(pending.text()).toContain('0 steps')
    expect(success.get('h2').text()).toBe('Issue / renew · public-cert')
    expect(success.get('[data-status="succeeded"]').text()).toBe('Succeeded')
    expect(success.get('.operation-summary').text()).toContain('cloud · Upload completed')
    expect(success.get('time').attributes('datetime')).toBe(startedAt)
    expect(success.get('time').text()).toBe(
      new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'medium' }).format(
        new Date(startedAt),
      ),
    )
    expect(success.text()).toContain('Auto')
    expect(success.text()).toContain('2m 5s')
    expect(success.text()).toContain('1 step')
    expect(wrapper.text()).not.toMatch(/987654|876543|Operation completed/)
  })

  it('expands full metadata and chronological, untruncated messages and collapses again', async () => {
    const wrapper = mount(OperationLogs, {
      props: {
        ...copy,
        jobs: [job],
        events: [completed, uploaded, checking, issuing],
        policies: [policy],
      },
    })
    const toggle = wrapper.get('button')
    expect(toggle.text()).toBe('Expand')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('dl').exists()).toBe(false)
    await toggle.trigger('click')
    expect(toggle.text()).toBe('Collapse')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    const metadata = Object.fromEntries(
      wrapper.findAll('dl > div').map((field) => [field.get('dt').text(), field.get('dd').text()]),
    )
    expect(metadata).toEqual({
      'Certificate ID': 'public-cert',
      'DNS names': 'example.com, *.example.com',
      Trigger: 'Auto',
      Started: expect.any(String),
      Finished: expect.any(String),
      Duration: '2m 5s',
      Upstreams: 'cloud',
    })
    const steps = wrapper.findAll('ol[aria-label="Execution timeline"] > li')
    expect(steps.map((step) => step.get('.badge').text())).toEqual([
      'Issuing',
      'provider check',
      'Uploaded',
    ])
    expect(steps.map((step) => step.get('time').attributes('datetime'))).toEqual([
      startedAt,
      deployingAt,
      deployingAt,
    ])
    expect(steps[0].text()).toContain(policy.dns_provider)
    expect(steps[2].get('.operation-step-message').element.textContent).toBe(longMessage)
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('.operation-details').exists()).toBe(false)
  })

  it('keeps the expanded operation open and updates its timeline after props are replaced', async () => {
    const wrapper = mount(OperationLogs, {
      props: {
        ...copy,
        jobs: [{ ...job, status: 'running' }],
        events: [issuing],
        policies: [policy],
      },
    })
    expect(wrapper.get('[data-status="running"]').text()).toBe('Running')
    await wrapper.get('button').trigger('click')
    await wrapper.setProps({ jobs: [{ ...job }, queued], events: [completed, uploaded, issuing] })
    const [newest, original] = wrapper.findAll('.operation-list > li')
    expect(newest.get('button').attributes('aria-expanded')).toBe('false')
    expect(original.get('button').attributes('aria-expanded')).toBe('true')
    expect(original.get('[data-status="succeeded"]').text()).toBe('Succeeded')
    expect(original.findAll('.operation-step')).toHaveLength(2)
  })

  it('shows the orphan fallback in Chinese and retains its timeline', async () => {
    const orphan = event(1, 'failed', { job_id: 654321, message: 'Upload denied' })
    const wrapper = mount(OperationLogs, {
      props: { ...createCopy('zh-CN'), jobs: [], events: [orphan], policies: [] },
    })
    expect(wrapper.get('h2').text()).toBe('证书操作 · public-cert')
    expect(wrapper.text()).not.toContain('654321')
    expect(wrapper.get('[data-status="failed"]').text()).toBe('失败')
    expect(wrapper.get('button').text()).toBe('展开')
    await wrapper.get('button').trigger('click')
    expect(wrapper.get('button').text()).toBe('收起')
    expect(wrapper.get('.operation-step-message').text()).toBe('Upload denied')
    expect(wrapper.get('.operation-metadata').text()).toContain('最早记录')
    expect(wrapper.get('.operation-metadata').text()).not.toContain('耗时')
  })

  it('shows an expanded no-steps message for a queued operation', async () => {
    const wrapper = mount(OperationLogs, {
      props: { ...copy, jobs: [queued], events: [], policies: [] },
    })
    await wrapper.get('button').trigger('click')
    expect(wrapper.find('.operation-timeline').exists()).toBe(false)
    expect(wrapper.get('.operation-details > p').text()).toBe('No steps recorded yet.')
  })

  it('shows a friendly empty state without list or controls', () => {
    const wrapper = mount(OperationLogs, {
      props: { ...copy, jobs: [], events: [], policies: [] },
    })
    expect(wrapper.text()).toBe('No operations have been recorded for this domain.')
    expect(wrapper.find('ol, table, button').exists()).toBe(false)
  })
})
