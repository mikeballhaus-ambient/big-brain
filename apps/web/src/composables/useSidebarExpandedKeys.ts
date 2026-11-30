import { ref, watch } from "vue";
import type { RouteLocationNormalizedLoaded } from "vue-router";

export const SIDEBAR_PANEL_KEYS = {
  grow: "panel-grow",
  configure: "panel-configure",
  settings: "panel-settings",
} as const;

const CONFIGURE_ROUTES = new Set([
  "agent",
  "personality",
  "datasets",
  "dataset-detail",
  "mcp-servers",
]);
const GROW_ROUTES = new Set(["grow-acquire", "grow-ingest"]);
const SETTINGS_ROUTES = new Set(["runtime", "about"]);

export function panelKeysForRoute(route: RouteLocationNormalizedLoaded): Record<string, boolean> {
  const name = route.name;
  if (typeof name !== "string") return {};
  const keys: Record<string, boolean> = {};
  if (CONFIGURE_ROUTES.has(name)) keys[SIDEBAR_PANEL_KEYS.configure] = true;
  if (GROW_ROUTES.has(name)) keys[SIDEBAR_PANEL_KEYS.grow] = true;
  if (SETTINGS_ROUTES.has(name)) keys[SIDEBAR_PANEL_KEYS.settings] = true;
  return keys;
}

export function useSidebarExpandedKeys(getRoute: () => RouteLocationNormalizedLoaded) {
  const expandedKeys = ref<Record<string, boolean>>({});

  watch(
    () => getRoute().name,
    () => {
      expandedKeys.value = {
        ...expandedKeys.value,
        ...panelKeysForRoute(getRoute()),
      };
    },
    { immediate: true },
  );

  return { expandedKeys };
}