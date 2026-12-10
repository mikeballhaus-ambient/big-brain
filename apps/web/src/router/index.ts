import { createRouter, createWebHistory } from "vue-router";
import { resolveChatRouteSessionId } from "@/composables/useChatSessionStore";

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
      meta: { title: "Chat", keepAlive: true },
      async beforeEnter(_to, _from, next) {
        const sessionId = await resolveChatRouteSessionId();
        next({ name: "chat-session", params: { sessionId }, replace: true });
      },
    },
    {
      path: "/chat/:sessionId",
      name: "chat-session",
      component: () => import("@/views/ChatView.vue"),
      meta: { title: "Chat", keepAlive: true },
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
      path: "/configure/runtime",
      name: "runtime",
      component: () => import("@/views/RuntimeSettingsView.vue"),
      meta: { title: "Runtime" },
    },
    { path: "/settings/runtime", redirect: { name: "runtime" } },
    { path: "/settings/provider", redirect: { name: "runtime" } },
    { path: "/ecan", redirect: { name: "ecan-configure" } },
    {
      path: "/ecan/configure",
      name: "ecan-configure",
      component: () => import("@/views/ecan/EcanLabConfigureView.vue"),
      meta: { title: "ECAN lab · Configuration" },
    },
    {
      path: "/ecan/reports",
      name: "ecan-reports",
      component: () => import("@/views/ecan/EcanLabReportsView.vue"),
      meta: { title: "ECAN lab · Reports" },
    },
    {
      path: "/ecan/sessions",
      name: "ecan-sessions",
      component: () => import("@/views/ecan/EcanLabSessionsView.vue"),
      meta: { title: "ECAN lab · Sessions" },
    },
    {
      path: "/ecan/turns",
      name: "ecan-turns",
      component: () => import("@/views/ecan/EcanLabTurnsView.vue"),
      meta: { title: "ECAN lab · Turn trace" },
    },
    {
      path: "/ecan/catalog",
      name: "ecan-catalog",
      component: () => import("@/views/ecan/EcanLabCatalogView.vue"),
      meta: { title: "ECAN lab · Catalog" },
    },
    {
      path: "/ecan/templates",
      redirect: { name: "ecan-catalog", query: { tab: "templates" } },
    },
    {
      path: "/about",
      name: "about",
      component: () => import("@/views/AboutView.vue"),
      meta: { title: "About" },
    },
    { path: "/settings/about", redirect: { name: "about" } },
  ],
});

export default router;