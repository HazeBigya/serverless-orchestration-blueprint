/**
 * Final state — AggregateResults
 *
 * Reads the artifacts every gather branch wrote into the workspace, combines
 * them into a single summary artifact, and returns the final job result
 * (a list of downloadable documents as pointers). The status endpoint presigns
 * those pointers on success.
 *
 * Note how this state receives only small pointers from the parallel branches —
 * never the bulk data itself — then reads the heavy artifacts back from S3.
 */

import {
  WorkspaceArtifact,
  type JobContext,
  type FinalJobResult,
  type JobDocument
} from "../../lib/step-result.js";
import {
  readWorkspaceJson,
  workspaceKey,
  writeWorkspaceJson
} from "../../lib/workspace.js";

/** Step Functions delivers the threaded context plus each branch's StepResult. */
interface AggregateInput extends JobContext {
  gather?: unknown;
}

interface JobSummary {
  resourceId: string;
  runId: string;
  generatedAt: string;
  warehouseRowCount: number;
  itemArtifactCount: number;
}

export async function handler(event: AggregateInput): Promise<FinalJobResult> {
  const { resourceId, runId, bucket, workspaceRoot, itemIds } = event;

  // Read back the heavy artifacts produced by the parallel branches.
  const warehouseRows = await safeRead<unknown[]>(
    workspaceKey(workspaceRoot, WorkspaceArtifact.WarehouseResult)
  );

  // TODO: combine all branch artifacts with your real aggregation logic. The
  // mock below only tallies counts to demonstrate the read-back + summarize
  // shape; the actual metric math is intentionally omitted.
  const summary: JobSummary = {
    resourceId,
    runId,
    generatedAt: new Date().toISOString(),
    warehouseRowCount: Array.isArray(warehouseRows) ? warehouseRows.length : 0,
    itemArtifactCount: itemIds.length
  };

  const summaryKey = workspaceKey(workspaceRoot, WorkspaceArtifact.Summary);
  await writeWorkspaceJson(summaryKey, summary);

  const documents: JobDocument[] = [
    { label: "Summary", s3Key: summaryKey, filename: `${resourceId}-summary.json` }
  ];

  return { resourceId, runId, bucket, workspaceRoot, itemIds, documents };
}

/** Reads an artifact, tolerating an EMPTY/absent branch (returns null). */
async function safeRead<T>(key: string): Promise<T | null> {
  try {
    return await readWorkspaceJson<T>(key);
  } catch {
    return null;
  }
}
