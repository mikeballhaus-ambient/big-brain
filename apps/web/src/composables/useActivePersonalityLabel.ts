import { computed, ref } from "vue";
import { fetchVoices } from "@/api/voices";
import { fetchTrainingStatus } from "@/api/training";

const DEFAULT_LABEL = "Standard voice";

export function useActivePersonalityLabel() {
  const label = ref<string | null>(null);

  async function refreshPersonalityLabel() {
    try {
      const [voices, train] = await Promise.all([
        fetchVoices(),
        fetchTrainingStatus().catch(() => null),
      ]);
      const mode = train?.config.mode ?? "off";
      const activeId =
        mode === "merged" && train?.config.activeVoiceId
          ? train.config.activeVoiceId
          : voices.activeVoiceId;
      if (!activeId || mode === "off") {
        label.value = DEFAULT_LABEL;
        return;
      }
      const voice = voices.voices.find((v) => v.id === activeId);
      label.value = voice?.name ?? DEFAULT_LABEL;
    } catch {
      label.value = null;
    }
  }

  return {
    personalityLabel: computed(() => label.value),
    refreshPersonalityLabel,
  };
}