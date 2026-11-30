import type { App } from "vue";
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome";
import "./registry";

export function setupIcons(app: App) {
  app.component("FaIcon", FontAwesomeIcon);
}