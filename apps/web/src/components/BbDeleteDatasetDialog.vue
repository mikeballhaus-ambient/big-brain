<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { Dataset } from "@big-brain/shared";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";

const props = defineProps<{
  dataset: Dataset | null;
  loading?: boolean;
}>();

const visible = defineModel<boolean>("visible", { default: false });

const emit = defineEmits<{
  confirm: [];
}>();

const confirmName = ref("");

const canConfirm = computed(
  () =>
    !!props.dataset &&
    confirmName.value.trim() === props.dataset.name.trim(),
);

watch(visible, (open) => {
  if (!open) confirmName.value = "";
});
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    header="Delete dataset?"
    class="w-full max-w-md"
    :closable="!loading"
  >
    <p v-if="dataset" class="m-0 text-sm text-color">
      This removes <strong>{{ dataset.name }}</strong>, its sources, extracts, and
      indexed vectors. The agent will stop using this knowledge if it was attached.
    </p>
    <p class="m-0 mt-2 text-sm text-muted-color">
      Type the dataset name to confirm:
      <span class="font-medium text-color">{{ dataset?.name }}</span>
    </p>
    <InputText
      v-model="confirmName"
      class="mt-2 w-full"
      :placeholder="dataset?.name ?? ''"
      :disabled="loading"
      autocomplete="off"
      @keydown.enter.prevent="canConfirm && emit('confirm')"
    />
    <template #footer>
      <Button
        label="Cancel"
        severity="secondary"
        text
        :disabled="loading"
        @click="visible = false"
      />
      <Button
        label="Delete dataset"
        severity="danger"
        :loading="loading"
        :disabled="!canConfirm"
        @click="emit('confirm')"
      />
    </template>
  </Dialog>
</template>