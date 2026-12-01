import { ref } from "vue";
import type { Capabilities } from "@big-brain/shared";
import { fetchCapabilities } from "@/api/capabilities";

const capabilities = ref<Capabilities | null>(null);
const loading = ref(false);
let loadPromise: Promise<void> | null = null;

export function useAppCapabilities() {
  async function loadCapabilities(force = false) {
    if (capabilities.value && !force) return;
    if (loadPromise && !force) return loadPromise;
    loading.value = true;
    loadPromise = (async () => {
      try {
        capabilities.value = await fetchCapabilities();
      } catch {
        capabilities.value = {
          personality: {
            available: true,
            unavailableMessage: undefined,
          },
          ecan: {
            referenceEnabled: false,
            labApiEnabled: false,
            ncpBenchmarkMode: false,
            visible: false,
          },
        };
      } finally {
        loading.value = false;
        loadPromise = null;
      }
    })();
    return loadPromise;
  }

  return { capabilities, loading, loadCapabilities };
}