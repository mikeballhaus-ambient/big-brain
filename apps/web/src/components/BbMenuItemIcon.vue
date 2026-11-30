<script setup lang="ts">
import type { MenuItem } from "primevue/menuitem";
import type { BbMenuItem } from "@/types/menu";

defineProps<{
  item: MenuItem;
  iconClass?: unknown;
}>();

function faIcon(item: MenuItem) {
  return (item as BbMenuItem).faIcon;
}
</script>

<template>
  <FaIcon
    v-if="faIcon(item)"
    :icon="faIcon(item)!"
    :class="[iconClass, 'bb-menu-fa-icon']"
  />
</template>