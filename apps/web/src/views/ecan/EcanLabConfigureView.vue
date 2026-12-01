<script setup lang="ts">
import { onMounted, ref } from "vue";
import type { EcanEffectiveConfig } from "@big-brain/shared";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import TabPanel from "primevue/tabpanel";
import TabPanels from "primevue/tabpanels";
import Tabs from "primevue/tabs";
import EcanLabEffectiveCard from "@/components/EcanLabEffectiveCard.vue";
import EcanLabPageIntro from "@/components/EcanLabPageIntro.vue";
import EcanLabPageLayout from "@/components/EcanLabPageLayout.vue";
import EcanLabSubnav from "@/components/EcanLabSubnav.vue";
import EcanLabSettingsCard from "@/components/EcanLabSettingsCard.vue";
import EcanLabSubAgentPolicyCard from "@/components/EcanLabSubAgentPolicyCard.vue";
import { fetchEcanEffective } from "@/api/ecan";

const effective = ref<EcanEffectiveConfig | null>(null);
const configTab = ref<"lab" | "sub-agent">("lab");

onMounted(async () => {
  effective.value = await fetchEcanEffective();
});

function onEffective(e: EcanEffectiveConfig) {
  effective.value = e;
}
</script>

<template>
  <EcanLabPageLayout>
    <EcanLabPageIntro>
      Local overrides for ECAN reference mode, assurance, and NCP benchmark arms. Env defaults still
      apply when a field is unset — see
      <code class="text-xs">docs/local-ecan-testing.md</code>.
    </EcanLabPageIntro>
    <EcanLabSubnav />
    <EcanLabEffectiveCard
      v-if="effective"
      class="shadow-none dark:border dark:border-surface-700"
      :effective="effective"
    />
    <div
      class="rounded-border border border-surface-200 bg-surface-0 dark:border-surface-700"
    >
      <Tabs v-model:value="configTab" class="w-full">
        <TabList>
          <Tab value="lab">Lab overrides</Tab>
          <Tab value="sub-agent">Sub-agent policy</Tab>
        </TabList>
        <TabPanels class="pt-3">
          <TabPanel value="lab">
            <EcanLabSettingsCard
              class="bb-card-titled !border-0 !p-0 !shadow-none"
              @effective="onEffective"
            />
          </TabPanel>
          <TabPanel value="sub-agent">
            <EcanLabSubAgentPolicyCard
              class="!border-0 !p-0 !shadow-none"
              @effective="onEffective"
            />
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>
  </EcanLabPageLayout>
</template>