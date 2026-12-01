<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
import { faChevronDown } from "@fortawesome/free-solid-svg-icons";
import Select from "primevue/select";
import type { EcanEffectiveConfig, NcpBenchArm } from "@big-brain/shared";
import { NCP_BENCH_ARM_LABELS } from "@/api/ecan";
import BbFieldHint from "@/components/BbFieldHint.vue";

const props = defineProps<{
  effective: EcanEffectiveConfig | null;
  modelValue: NcpBenchArm;
  overlayTo?: HTMLElement | null;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: NcpBenchArm];
}>();

const open = ref(false);
const triggerRef = ref<HTMLElement | null>(null);
const dropdownPos = ref({ top: 40, left: 0, width: 0 });
const panelId = "chat-ncp-bench-panel";

const visible = computed(
  () =>
    props.effective?.ecanReference &&
    props.effective?.ncpBenchmarkMode === true,
);

const armLocked = computed(
  () => props.effective?.chatApplyDefaultBenchArm === true,
);

const effectiveArm = computed(
  () => props.effective?.defaultNcpBenchArm ?? ("ecan" as NcpBenchArm),
);

const armOptions = (Object.keys(NCP_BENCH_ARM_LABELS) as NcpBenchArm[]).map(
  (id) => ({ label: NCP_BENCH_ARM_LABELS[id], value: id }),
);

const selectedArm = computed({
  get: () => props.modelValue,
  set: (v: NcpBenchArm) => emit("update:modelValue", v),
});

const summaryLabel = computed(() => {
  const arm = armLocked.value ? effectiveArm.value : props.modelValue;
  const base = NCP_BENCH_ARM_LABELS[arm];
  if (armLocked.value) return `${base} · lab default`;
  return base;
});

const canOverlay = computed(() => !!props.overlayTo);

const dropdownStyle = computed(() => ({
  top: `${dropdownPos.value.top}px`,
  left: `${dropdownPos.value.left}px`,
  width: `${dropdownPos.value.width}px`,
}));

function close() {
  open.value = false;
}

function toggleOpen() {
  open.value = !open.value;
}

function measureDropdownPosition() {
  const trigger = triggerRef.value;
  const panel = props.overlayTo;
  if (!trigger || !panel) {
    dropdownPos.value = { top: 40, left: 0, width: trigger?.offsetWidth ?? 0 };
    return;
  }
  const tr = trigger.getBoundingClientRect();
  const pr = panel.getBoundingClientRect();
  dropdownPos.value = {
    top: tr.bottom - pr.top,
    left: tr.left - pr.left,
    width: tr.width,
  };
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") close();
}

watch(open, async (isOpen) => {
  if (isOpen) {
    await nextTick();
    measureDropdownPosition();
    document.addEventListener("keydown", onDocumentKeydown);
  } else {
    document.removeEventListener("keydown", onDocumentKeydown);
  }
});

onUnmounted(() => {
  document.removeEventListener("keydown", onDocumentKeydown);
});
</script>

<template>
  <div
    v-if="visible"
    class="relative min-w-0 flex-1 shrink-0"
    :class="{ 'z-[62]': open }"
  >
    <button
      ref="triggerRef"
      type="button"
      class="flex w-full items-center justify-between gap-2 border border-surface px-3 py-2 text-left transition-colors dark:border-surface-600"
      :class="
        open
          ? 'relative z-[62] rounded-t-border rounded-b-none border-b-transparent bg-surface-0 dark:bg-surface-900'
          : 'rounded-border bg-surface-0 hover:bg-surface-50 dark:bg-surface-900 dark:hover:bg-surface-800'
      "
      :aria-expanded="open"
      :aria-controls="panelId"
      @click="toggleOpen"
    >
      <span class="min-w-0 truncate">
        <span class="text-sm font-medium text-color">NCP benchmark arm</span>
        <span class="ml-2 text-sm font-normal text-muted-color">{{ summaryLabel }}</span>
      </span>
      <FaIcon
        :icon="faChevronDown"
        class="h-3 w-3 shrink-0 text-muted-color transition-transform duration-200"
        :class="{ 'rotate-180': open }"
        aria-hidden="true"
      />
    </button>

    <Teleport v-if="open && canOverlay" :to="overlayTo!">
      <div class="pointer-events-none absolute inset-0 z-[70]">
        <div
          :id="panelId"
          role="region"
          aria-label="NCP benchmark arm"
          class="bb-chat-bench-dropdown pointer-events-auto absolute z-[71] overflow-hidden border border-surface border-t-0 bg-surface-50 shadow-md dark:border-surface-600 dark:bg-surface-800"
          :style="dropdownStyle"
        >
          <div class="max-h-[min(14rem,36vh)] overflow-y-auto p-3">
            <BbFieldHint
              label="NCP benchmark arm"
              hint="Compare baseline (A), orchestrator+OWM (B), full history (C), or full ECAN. Honored only when NCP benchmark mode is on in ECAN lab."
            />
            <p
              v-if="armLocked"
              class="m-0 mt-2 text-sm text-color"
            >
              {{ NCP_BENCH_ARM_LABELS[effectiveArm] }}
              <span class="text-muted-color">(from ECAN lab, every turn)</span>
            </p>
            <Select
              v-else
              v-model="selectedArm"
              :options="armOptions"
              option-label="label"
              option-value="value"
              class="mt-2 w-full"
              size="small"
            />
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.bb-chat-bench-dropdown {
  border-bottom-left-radius: var(--p-content-border-radius, var(--p-border-radius-md, 6px));
  border-bottom-right-radius: var(--p-content-border-radius, var(--p-border-radius-md, 6px));
}
</style>