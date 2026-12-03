import type { FastifyReply } from "fastify";
import type {
  ChatStreamErrorClass,
  ChatStreamRiskCode,
} from "@big-brain/shared";

export function replyChatStreamFailure(
  reply: FastifyReply,
  statusCode: number,
  body: {
    error: string;
    errorClass: ChatStreamErrorClass;
    riskCode?: ChatStreamRiskCode;
    details?: unknown;
  },
) {
  return reply.status(statusCode).send({
    error: body.error,
    errorClass: body.errorClass,
    ...(body.riskCode ? { riskCode: body.riskCode } : {}),
    ...(body.details !== undefined ? { details: body.details } : {}),
  });
}