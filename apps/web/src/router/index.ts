import { createRouter, createWebHistory } from "vue-router";

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: "/",
      name: "home",
      component: () => import("@/views/HomeView.vue"),
      meta: { title: "Home" },
    },
    {
      path: "/chat",
      name: "chat",
      component: () => import("@/views/ChatView.vue"),
      meta: { title: "Chat" },
    },
    {
      path: "/chat/:sessionId",
      name: "chat-session",
      component: () => import("@/views/ChatView.vue"),
      meta: { title: "Chat" },
    },
    {
      path: "/agent",
      name: "agent",
      component: () => import("@/views/CompanionView.vue"),
      meta: { title: "Agent" },
    },
    { path: "/companion", redirect: { name: "agent" } },
    { path: "/agents", redirect: { name: "agent" } },
    { path: "/agents/:id", redirect: { name: "agent" } },
    {
      path: "/datasets",
      name: "datasets",
      component: () => import("@/views/DatasetsView.vue"),
      meta: { title: "Datasets" },
    },
    {
      path: "/datasets/:id",
      name: "dataset-detail",
      component: () => import("@/views/DatasetDetailView.vue"),
      meta: { title: "Dataset" },
    },
    {
      path: "/datasets/:id/sources/new",
      redirect: (to) => ({
        name: "grow-acquire",
        query: { dataset: to.params.id as string },
      }),
    },
    {
      path: "/datasets/:id/sources/:sourceId",
      redirect: (to) => ({
        name: "grow-ingest",
        query: {
          dataset: to.params.id as string,
          source: to.params.sourceId as string,
        },
      }),
    },
    { path: "/grow", redirect: { name: "grow-acquire" } },
    {
      path: "/grow/acquire",
      name: "grow-acquire",
      component: () => import("@/views/grow/GrowAcquireView.vue"),
      meta: { title: "Acquire" },
    },
    {
      path: "/grow/ingest/:sourceId?",
      name: "grow-ingest",
      component: () => import("@/views/grow/GrowIngestView.vue"),
      meta: { title: "Ingest" },
    },
    { path: "/grow/train", redirect: { name: "personality" } },
    { path: "/settings/training", redirect: { name: "personality" } },
    {
      path: "/personality",
      name: "personality",
      component: () => import("@/views/grow/GrowTrainView.vue"),
      meta: { title: "Personality" },
    },
    {
      path: "/settings/mcp",
      name: "mcp-servers",
      component: () => import("@/views/McpServersView.vue"),
      meta: { title: "Tools & MCP" },
    },
    {
      path: "/settings/runtime",
      name: "runtime",
      component: () => import("@/views/RuntimeSettingsView.vue"),
      meta: { title: "Runtime" },
    },
    {
      path: "/settings/about",
      name: "about",
      component: () => import("@/views/AboutView.vue"),
      meta: { title: "About" },
    },
  ],
});

export default router;