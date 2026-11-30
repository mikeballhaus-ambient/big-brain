import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import type { MenuItem } from "primevue/menuitem";

/** Menu model with Font Awesome icons (use PanelMenu `#headericon` / `#itemicon` slots). */
export type BbMenuItem = MenuItem & { faIcon?: IconDefinition };