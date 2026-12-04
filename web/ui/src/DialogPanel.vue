<script setup lang="ts">
import Button from '@oxeu/center-common/ui/Button.vue'
import CheckboxField from '@oxeu/center-common/ui/CheckboxField.vue'
import DropdownSelect from '@oxeu/center-common/ui/DropdownSelect.vue'
import ModalDialog from '@oxeu/center-common/ui/ModalDialog.vue'
import SideDrawer from '@oxeu/center-common/ui/SideDrawer.vue'
import { computed, useId } from 'vue'
import type { createForm } from './forms.ts'
import type { Copy } from './i18n.ts'

const props = defineProps<{ form: ReturnType<typeof createForm>; msg: Copy['msg'] }>()
const { form } = props
const formId = useId()
const showDrawer = computed(() => !form.token && (form.fields.length > 0 || form.scopes !== null))
const visibleFields = computed(() =>
  form.fields.filter((field) => !field.kinds || field.kinds.includes(form.values.kind)),
)
const canAddScope = computed(() =>
  form.scopeProjects.some(
    (option) => !form.scopes?.some((scope) => scope.project === option.value),
  ),
)

function close() {
  if (!form.busy) form.open = false
}
</script>
<template>
  <SideDrawer
    v-if="showDrawer"
    :open="form.open"
    :title="form.title"
    :busy="form.busy"
    :close-label="msg('common.close')"
    :expand-label="msg('dialog.expand')"
    @close="close"
  >
    <form :id="formId" class="space-y-4 pb-3" @submit.prevent="form.submit">
      <div v-for="field in visibleFields" :key="field.key" class="field">
        <label v-if="!field.choices" :for="`${formId}-${field.key}`">{{ msg(field.label) }}</label>
        <DropdownSelect
          v-if="field.options"
          :id="`${formId}-${field.key}`"
          v-model="form.values[field.key]"
          :label="msg(field.label)"
          :options="field.options"
          :required="field.required"
          :disabled="form.busy || field.readonly"
        />
        <div
          v-else-if="field.choices"
          class="space-y-1"
          role="group"
          :aria-label="msg(field.label)"
        >
          <p>{{ msg(field.label) }}</p>
          <CheckboxField
            v-for="choice in field.choices"
            :key="choice.value"
            v-model="form.selections[field.key]"
            :label="choice.label"
            :value="choice.value"
            :disabled="form.busy"
          />
        </div>
        <textarea
          v-else-if="field.multiline"
          :id="`${formId}-${field.key}`"
          v-model="form.values[field.key]"
          class="input"
          :required="field.required"
          :disabled="form.busy"
        ></textarea>
        <input
          v-else-if="field.secret"
          :id="`${formId}-${field.key}`"
          v-model="form.values[field.key]"
          type="password"
          autocomplete="new-password"
          class="input"
          :required="field.required"
          :disabled="form.busy"
        />
        <input
          v-else
          :id="`${formId}-${field.key}`"
          v-model="form.values[field.key]"
          class="input"
          :required="field.required"
          :disabled="form.busy"
        />
        <p v-if="field.help" class="field">{{ msg(field.help) }}</p>
      </div>
      <section v-if="form.scopes !== null" class="space-y-3">
        <h3 class="text-sm font-medium">{{ msg('keys.scopes') }}</h3>
        <p class="field">{{ msg(form.scopeHelp) }}</p>
        <fieldset
          v-for="scope in form.scopes"
          :key="scope.id"
          class="card space-y-3"
          :aria-label="msg(form.scopeLabel)"
        >
          <div class="flex items-center gap-2">
            <DropdownSelect
              :id="`${formId}-scope-${scope.id}`"
              v-model="scope.project"
              @update:model-value="form.limitScope(scope)"
              class="min-w-0 flex-1"
              :label="msg(form.scopeLabel)"
              :options="form.scopeProjects"
              :disabled="form.busy"
              required
            />
            <Button
              type="button"
              :aria-label="msg('keys.excludeScope')"
              :disabled="form.busy"
              @click="form.excludeScope(scope.id)"
              variant="secondary"
              content="icon"
              icon="ri-close-line"
            >
            </Button>
          </div>
          <div class="grid gap-1 sm:grid-cols-2">
            <CheckboxField
              v-for="permission in form.permissionsFor(scope)"
              :key="permission.value"
              v-model="scope.permissions"
              :label="permission.label"
              :value="permission.value"
              :disabled="form.busy"
            />
          </div>
        </fieldset>
        <Button
          v-if="canAddScope"
          type="button"
          :disabled="form.busy"
          @click="form.addScope()"
          variant="secondary"
        >
          {{ msg('keys.addScope') }}
        </Button>
      </section>
    </form>
    <template #footer>
      <div class="flex flex-wrap justify-end gap-2">
        <Button :disabled="form.busy" @click="close" variant="ghost">
          {{ msg('common.cancel') }}
        </Button>
        <Button
          :variant="form.danger ? 'danger' : 'primary'"
          type="submit"
          :form="formId"
          :disabled="form.busy"
        >
          {{ msg('confirm.ok') }}
        </Button>
      </div>
    </template>
  </SideDrawer>
  <ModalDialog
    v-else
    :open="form.open"
    :title="form.title"
    :busy="form.busy"
    :close-label="msg('common.close')"
    @close="close"
  >
    <template v-if="form.token">
      <p class="field">
        {{ msg('projects.tokenIssued') }}
        <code class="rounded-md bg-muted p-3 break-all text-foreground">{{ form.token }}</code>
      </p>
      <div class="flex justify-end">
        <Button :disabled="form.busy" @click="close" variant="secondary">
          {{ msg('common.close') }}
        </Button>
      </div>
    </template>
    <form v-else class="flex flex-wrap justify-end gap-2" @submit.prevent="form.submit">
      <Button :disabled="form.busy" @click="close" variant="ghost">
        {{ msg('common.cancel') }}
      </Button>
      <Button :variant="form.danger ? 'danger' : 'primary'" type="submit" :disabled="form.busy">
        {{ msg('confirm.ok') }}
      </Button>
    </form>
  </ModalDialog>
</template>
