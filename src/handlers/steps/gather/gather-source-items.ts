/**
 * Gather branch B — GatherSourceItems (Map fan-out target)
 *
 * Invoked once per child item by the state machine's `Map` state (bounded
 * concurrency). Each invocation pulls one item's data from a source and writes
 * a per-item artifact into the workspace, then returns only a pointer. Because
 * the fan-out is parallel, N items are gathered in roughly the time of one.
 */

import { writeWorkspaceJson } from "../../../lib/workspace.js";
import type { StepResult } from "../../../lib/step-result.js";

interface MapItemInput {
  resourceId: string;
  workspaceRoot: string;
  /** The single item id this Map iteration is responsible for. */
  itemId: string;
}

interface SourceRecord {
  itemId: string;
  records: unknown[];
}

export async function handler(event: MapItemInput): Promise<StepResult> {
  const { workspaceRoot, itemId } = event;
  if (!workspaceRoot || !itemId) {
    throw new Error("INVALID_CONTEXT: workspaceRoot and itemId are required");
  }

  // TODO: integrate your data source. Replace this mock with a real per-item
  // query (e.g. a DynamoDB GSI query, an external API call) for `itemId`.
  const data = await fetchItemDataMock(itemId);

  // Per-item artifact key keeps parallel writers from clobbering each other.
  const s3Key = `${workspaceRoot}/items/${itemId}.json`;
  await writeWorkspaceJson(s3Key, data);

  return {
    status: data.records.length > 0 ? "SUCCESS" : "EMPTY",
    s3Key,
    count: data.records.length
  };
}

async function fetchItemDataMock(itemId: string): Promise<SourceRecord> {
  return { itemId, records: [{ id: `${itemId}-r1` }, { id: `${itemId}-r2` }] };
}
