import type { FastifyInstance } from "fastify";
import { CapabilitiesSchema } from "@big-brain/shared";
import type { Env } from "../env.js";
import { getPersonalityCapability } from "../capabilities/voice-training-capability.js";

export async function registerCapabilityRoutes(app: FastifyInstance, env: Env) {
  app.get("/api/v1/capabilities", async () => {
    const personality = await getPersonalityCapability(env);
    return CapabilitiesSchema.parse({ personality });
  });
}