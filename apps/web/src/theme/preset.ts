import Aura from "@primevue/themes/aura";
import { definePreset, palette } from "@primeuix/themes";

/** Aura with slate surfaces in dark mode (light mode already uses slate). */
export const BigBrainPreset = definePreset(Aura, {
  semantic: {
    colorScheme: {
      dark: {
        surface: palette("{slate}"),
      },
    },
  },
});