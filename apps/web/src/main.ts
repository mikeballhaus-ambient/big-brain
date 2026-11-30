import { createApp } from "vue";
import { createPinia } from "pinia";
import PrimeVue from "primevue/config";
import Tooltip from "primevue/tooltip";
import { BigBrainPreset } from "@/theme/preset";
import "@fortawesome/fontawesome-svg-core/styles.css";
import "./assets/main.css";
import App from "./App.vue";
import router from "./router";
import { initTheme } from "@/composables/useTheme";
import { setupIcons } from "@/icons/setup";

initTheme();

const app = createApp(App);

setupIcons(app);

app.directive("tooltip", Tooltip);

app.use(PrimeVue, {
  theme: {
    preset: BigBrainPreset,
    options: {
      darkModeSelector: ".bb-dark",
      cssLayer: {
        name: "primevue",
        order: "theme, base, primevue",
      },
    },
  },
});
app.use(createPinia());
app.use(router);
app.mount("#app");