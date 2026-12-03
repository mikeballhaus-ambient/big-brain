<script setup lang="ts">
import { computed, onMounted, watch } from "vue";
import type { RouteLocationRaw } from "vue-router";
import { useRoute, useRouter, RouterLink, RouterView } from "vue-router";
import {
  faBrain,
  faChevronDown,
  faFlask,
  faGear,
  faMoon,
  faSun,
  faWandMagicSparkles,
} from "@fortawesome/free-solid-svg-icons";
import Button from "primevue/button";
import Divider from "primevue/divider";
import PanelMenu from "primevue/panelmenu";
import BbMenuItemIcon from "@/components/BbMenuItemIcon.vue";
import { useTheme } from "@/composables/useTheme";
import type { BbMenuItem } from "@/types/menu";
import { useAppCapabilities } from "@/composables/useAppCapabilities";
import { headerIconForRoute } from "@/lib/page-header-icons";
import {
  SIDEBAR_PANEL_KEYS,
  useSidebarExpandedKeys,
} from "@/composables/useSidebarExpandedKeys";
import { useRuntimeStore } from "@/stores/runtime";
import AppProcessingFloater from "@/components/AppProcessingFloater.vue";
import { useActivePersonalityLabel } from "@/composables/useActivePersonalityLabel";

const route = useRoute();
const runtimeStore = useRuntimeStore();
const { expandedKeys } = useSidebarExpandedKeys(() => route);
const { capabilities, loadCapabilities } = useAppCapabilities();
const { isDark, toggleLightDark } = useTheme();
const router = useRouter();

const pageTitle = computed(() => (route.meta.title as string) ?? "Big Brain");
const pageIcon = computed(() => headerIconForRoute(route.name));
const isChatRoute = computed(
  () => route.name === "chat" || route.name === "chat-session",
);
const { personalityLabel, refreshPersonalityLabel } = useActivePersonalityLabel();

function routeNameFromNavTarget(to: RouteLocationRaw): string | undefined {
  if (typeof to === "object" && to !== null && "name" in to && to.name) {
    return String(to.name);
  }
  return undefined;
}

function navItem(label: string, to: RouteLocationRaw, extra?: Partial<BbMenuItem>): BbMenuItem {
  const routeName = routeNameFromNavTarget(to);
  return {
    label,
    key: `nav-${label.toLowerCase().replace(/\s+/g, "-")}`,
    faIcon:
      extra?.faIcon ??
      (routeName ? headerIconForRoute(routeName) : undefined),
    ...extra,
    command: () => {
      void router.push(to);
    },
  };
}

function navClassFor(names: string[], extra?: string) {
  const active = typeof route.name === "string" && names.includes(route.name);
  if (!active && !extra) return undefined;
  return [active ? "font-semibold! text-color!" : undefined, extra].filter(Boolean).join(" ");
}

const menuItems = computed((): BbMenuItem[] => {
  const voiceTrainingAvailable = capabilities.value?.personality.available ?? true;
  const configureItems: BbMenuItem[] = [
    navItem("Agent", { name: "agent" }),
    navItem("Personality", { name: "personality" }, {
      class: navClassFor(
        ["personality"],
        voiceTrainingAvailable ? undefined : "text-muted-color!",
      ),
    }),
    navItem("Datasets", { name: "datasets" }, {
      class: navClassFor(["datasets", "dataset-detail"]),
    }),
    navItem("Tools & MCP", { name: "mcp-servers" }, {
      class: navClassFor(["mcp-servers"]),
    }),
    navItem("Runtime", { name: "runtime" }, {
      class: navClassFor(["runtime"]),
    }),
  ];

  const showEcanLab =
    capabilities.value == null || capabilities.value.ecan.visible === true;

  return [
    {
      ...navItem("Home", { name: "home" }),
      class: navClassFor(["home"]),
    },
    {
      ...navItem("Chat", { name: "chat" }),
      class: navClassFor(["chat", "chat-session"]),
    },
    {
      label: "Grow brain",
      key: SIDEBAR_PANEL_KEYS.grow,
      faIcon: faWandMagicSparkles,
      items: [
        navItem("Acquire", { name: "grow-acquire" }),
        navItem("Ingest", { name: "grow-ingest" }),
      ],
    },
    {
      label: "Configure",
      key: SIDEBAR_PANEL_KEYS.configure,
      faIcon: faGear,
      items: configureItems,
    },
    ...(showEcanLab
      ? [
          {
            label: "ECAN lab",
            key: SIDEBAR_PANEL_KEYS.ecan,
            faIcon: faFlask,
            items: [
              navItem("Configuration", { name: "ecan-configure" }, {
                class: navClassFor(["ecan-configure"]),
              }),
              navItem("Reports", { name: "ecan-reports" }, {
                class: navClassFor(["ecan-reports"]),
              }),
              navItem("Sessions", { name: "ecan-sessions" }, {
                class: navClassFor(["ecan-sessions"]),
              }),
              navItem("Turn trace", { name: "ecan-turns" }, {
                class: navClassFor(["ecan-turns"]),
              }),
              navItem("Catalog", { name: "ecan-catalog" }, {
                class: navClassFor(["ecan-catalog"]),
              }),
            ],
          },
        ]
      : []),
    {
      ...navItem("About", { name: "about" }),
      class: navClassFor(["about"]),
    },
  ];
});

onMounted(() => {
  void loadCapabilities();
  void runtimeStore.bootstrap();
  void refreshPersonalityLabel();
});

watch(isChatRoute, (chat) => {
  if (chat) {
    void refreshPersonalityLabel();
    void runtimeStore.refreshProbedStatus();
  }
});

watch(
  () => runtimeStore.llmPhase,
  (phase, prev) => {
    if (
      prev !== "ready" &&
      phase === "ready" &&
      runtimeStore.operationReason === "voice_switch"
    ) {
      void refreshPersonalityLabel();
    }
  },
);
</script>

<template>
  <AppProcessingFloater />
  <div class="flex min-h-screen bg-surface-100 text-color dark:bg-surface-950">
    <aside
      class="flex w-60 shrink-0 flex-col border-r border-surface bg-surface-0 p-4 dark:border-surface-700 dark:bg-surface-900"
    >
      <RouterLink
        to="/"
        class="mb-2 flex items-center gap-2 px-2 text-lg font-semibold text-primary no-underline"
      >
        <FaIcon :icon="faBrain" class="bb-menu-fa-icon" aria-hidden="true" />
        <span>Big Brain</span>
      </RouterLink>
      <Divider class="my-2" />
      <PanelMenu
        v-model:expanded-keys="expandedKeys"
        :model="menuItems"
        multiple
        class="bb-panelmenu w-full border-0!"
      >
        <template #headericon="{ item, class: iconClass }">
          <BbMenuItemIcon :item="item" :icon-class="iconClass" />
        </template>
        <template #itemicon="{ item, class: iconClass }">
          <BbMenuItemIcon :item="item" :icon-class="iconClass" />
        </template>
        <template #submenuicon="{ active }">
          <FaIcon
            :icon="faChevronDown"
            class="bb-menu-fa-icon ml-auto text-sm transition-transform duration-200"
            :class="active ? 'rotate-180' : ''"
          />
        </template>
      </PanelMenu>
    </aside>
    <main class="flex min-w-0 flex-1 flex-col dark:bg-surface-950">
      <header
        class="flex items-center justify-between border-b border-surface bg-surface-0 px-6 py-4 dark:border-surface-700 dark:bg-surface-900"
      >
        <span
          class="flex items-center gap-2 text-xl font-medium text-color dark:text-surface-100"
        >
          <FaIcon
            :icon="pageIcon"
            class="bb-menu-fa-icon text-primary"
            aria-hidden="true"
          />
          {{ pageTitle }}
          <span
            v-if="isChatRoute && personalityLabel"
            class="text-base font-normal text-muted-color"
          >
            · {{ personalityLabel }}
          </span>
        </span>
        <Button
          :title="isDark ? 'Light mode' : 'Dark mode'"
          severity="secondary"
          rounded
          text
          :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
          @click="toggleLightDark"
        >
          <template #icon>
            <FaIcon
              :icon="isDark ? faSun : faMoon"
              class="bb-menu-fa-icon text-current"
            />
          </template>
        </Button>
      </header>
      <section class="flex-1 bg-surface-50 p-6 dark:bg-surface-950">
        <RouterView v-slot="{ Component, route }">
          <KeepAlive>
            <component
              :is="Component"
              v-if="route.meta.keepAlive"
              key="chat-keepalive"
            />
          </KeepAlive>
          <component
            :is="Component"
            v-if="!route.meta.keepAlive"
            :key="route.path"
          />
        </RouterView>
      </section>
    </main>
  </div>
</template>