import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import {
  faBrain,
  faBook,
  faChartLine,
  faCircleInfo,
  faTimeline,
  faHouse,
  faSliders,
  faCloudArrowDown,
  faComments,
  faDatabase,
  faLayerGroup,
  faMasksTheater,
  faPlug,
  faRoute,
  faServer,
  faTable,
  faUserGear,
} from "@fortawesome/free-solid-svg-icons";
import type { RouteRecordNameGeneric } from "vue-router";

/** Header icon per route `name` — should match what the page does */
const byRouteName: Record<string, IconDefinition> = {
  home: faHouse,
  chat: faComments,
  "chat-session": faComments,
  agent: faUserGear,
  datasets: faDatabase,
  "dataset-detail": faTable,
  "grow-acquire": faCloudArrowDown,
  "grow-ingest": faLayerGroup,
  personality: faMasksTheater,
  "mcp-servers": faPlug,
  runtime: faServer,
  about: faCircleInfo,
  "ecan-configure": faSliders,
  "ecan-reports": faChartLine,
  "ecan-sessions": faTimeline,
  "ecan-catalog": faBook,
  "ecan-turns": faRoute,
};

export function headerIconForRoute(
  name: RouteRecordNameGeneric | null | undefined,
): IconDefinition {
  if (typeof name === "string" && name in byRouteName) {
    return byRouteName[name]!;
  }
  return faBrain;
}