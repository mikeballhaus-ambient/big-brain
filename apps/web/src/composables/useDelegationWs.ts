import { onMounted, onUnmounted } from "vue";
import { connectRuntimeWs, type WsEvent } from "@/api/runtime";

export type DelegationTabRequestedPayload = {
  delegationId: string;
  parentSessionId: string;
  title: string;
  taskBrief: string;
  childDatasetIds?: string[];
  childMcpServerIds?: string[];
  ragEnabled?: boolean;
};

export type DelegationJudgeHoldPayload = {
  holdId: string;
  parentSessionId: string;
  title: string;
  taskBrief: string;
  verdict: string;
  rationale: string;
};

export type SessionJudgeHoldPayload = {
  holdId: string;
  sessionId: string;
  turnIndex: number;
  verdict: string;
  rationale: string;
};

export function useDelegationWs(
  onTabRequested: (payload: DelegationTabRequestedPayload) => void,
  onCompleted?: (payload: Record<string, unknown>) => void,
  onJudgeHold?: (payload: DelegationJudgeHoldPayload) => void,
  onSessionJudgeHold?: (payload: SessionJudgeHoldPayload) => void,
) {
  let disconnect: (() => void) | undefined;

  function handleEvent(event: WsEvent) {
    if (event.type === "delegation.tab_requested") {
      onTabRequested(event.payload as DelegationTabRequestedPayload);
    }
    if (event.type === "delegation.completed" && onCompleted) {
      onCompleted(event.payload);
    }
    if (event.type === "delegation.judge_hold" && onJudgeHold) {
      onJudgeHold(event.payload as DelegationJudgeHoldPayload);
    }
    if (event.type === "session.judge_hold" && onSessionJudgeHold) {
      onSessionJudgeHold(event.payload as SessionJudgeHoldPayload);
    }
  }

  onMounted(() => {
    disconnect = connectRuntimeWs(handleEvent);
  });

  onUnmounted(() => {
    disconnect?.();
  });
}