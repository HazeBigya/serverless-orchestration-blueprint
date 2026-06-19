/**
 * Gather branch A, step 2 — PollWarehouseQuery
 *
 * Polls the async warehouse query started in the previous step. Returns a
 * `queryState` the state machine's Choice inspects: when "SUCCEEDED" it moves
 * on to hydrate; otherwise it loops back through the Wait state. Throws on
 * terminal failure so Step Functions can retry/fail cleanly.
 */

import type { WarehouseQueryHandle } from "./start-warehouse-query.js";

type WarehouseState = "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";

export interface WarehousePollResult extends WarehouseQueryHandle {
  queryState: WarehouseState;
}

export async function handler(
  event: WarehouseQueryHandle
): Promise<WarehousePollResult> {
  if (!event.queryExecutionId) {
    throw new Error("INVALID_CONTEXT: queryExecutionId is required");
  }

  // TODO: integrate your warehouse. Call its get-query-status API and map the
  // native status onto WarehouseState. The mock below resolves immediately.
  const queryState: WarehouseState = await getQueryStateMock(event.queryExecutionId);

  if (queryState === "FAILED" || queryState === "CANCELLED") {
    throw new Error(`WAREHOUSE_QUERY_${queryState}: ${event.queryExecutionId}`);
  }

  return { ...event, queryState };
}

async function getQueryStateMock(_id: string): Promise<WarehouseState> {
  return "SUCCEEDED";
}
