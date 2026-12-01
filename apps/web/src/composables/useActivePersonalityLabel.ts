import { computed, ref } from "vue";
import {
  ACTIVE_PERSONALITY_STANDARD_LABEL,
  activePersonalityLabel,
} from "@big-brain/shared";
import { fetchVoices } from "@/api/voices";
import { fetchTrainingStatus } from "@/api/training";

export function useActivePersonalityLabel() {
  const label = ref<string | null>(null);

  async function refreshPersonalityLabel() {
    try {
      const [voices, train] = await Promise.all([
        fetchVoices(),
        fetchTrainingStatus().catch(() => null),
      ]);
      label.value = activePersonalityLabel(voices, train?.config ?? null);
    } catch {
      label.value = null;
    }
  }

  return {
    personalityLabel: computed(
      () => label.value ?? ACTIVE_PERSONALITY_STANDARD_LABEL,
    ),
    refreshPersonalityLabel,
  };
}