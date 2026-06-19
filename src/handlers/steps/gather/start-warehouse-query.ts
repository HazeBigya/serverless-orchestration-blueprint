/**
 * Gather branch A, step 1 — StartWarehouseQuery
 *
 * Kicks off an asynchronous analytical query against a data warehouse
 * (e.g. Amazon Athena) and returns its handle. The state machine then enters a
 * Wait -> Poll -> Choice loop until the query reaches a terminal state, so a
 * multi-second/minute query never blocks a Lambda.
 */

import type { JobContext } from "../../../lib/step-result.js";

export interface WarehouseQueryHandle extends JobContext {
  queryExecutionId: string;
}

export async function handler(event: JobContext): Promise<WarehouseQueryHandle> {
  if (!event.resourceId) {
    throw new Error("INVALID_CONTEXT: resourceId is required");
  }

  // TODO: integrate your warehouse. Start an async query (Athena
  // StartQueryExecution, Redshift Data API, BigQuery job, etc.) scoped/filtered
  // to event.resourceId and return its id. The query SQL is intentionally
  // omitted from this public skeleton.
  const queryExecutionId = `mock-query-${Date.now()}`;

  return { ...event, queryExecutionId };
}
