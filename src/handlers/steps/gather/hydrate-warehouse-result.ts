/**
 * Gather branch A, step 3 — HydrateWarehouseResult
 *
 * Reads the finished warehouse query output, enriches each row using the
 * entity dictionary built earlier (O(1) lookups), and writes the result as a
 * workspace artifact. Returns only a pointer.
 */

import {
  WorkspaceArtifact,
  type StepResult
} from "../../../lib/step-result.js";
import {
  readWorkspaceJson,
  workspaceKey,
  writeWorkspaceJson
} from "../../../lib/workspace.js";
import type { WarehousePollResult } from "./poll-warehouse-query.js";

interface EntityDict {
  [entityId: string]: { attributes: Record<string, unknown> };
}

interface HydratedRow {
  entityId: string;
  value: number;
  name: unknown;
}

export async function handler(event: WarehousePollResult): Promise<StepResult> {
  const { workspaceRoot } = event;

  // Entity dictionary was persisted by BuildEntityDict — read it back for joins.
  const dict = await readWorkspaceJson<EntityDict>(
    workspaceKey(workspaceRoot, WorkspaceArtifact.EntityDict)
  );

  // TODO: integrate your warehouse. Stream the query result (e.g. the Athena
  // results CSV from S3) instead of this mock, then enrich each row via `dict`.
  const rawRows = await readWarehouseRowsMock();

  const hydrated: HydratedRow[] = rawRows.map((row) => ({
    entityId: row.entityId,
    value: row.value,
    name: dict[row.entityId]?.attributes.name ?? null
  }));

  const s3Key = workspaceKey(workspaceRoot, WorkspaceArtifact.WarehouseResult);
  await writeWorkspaceJson(s3Key, hydrated);

  return {
    status: hydrated.length > 0 ? "SUCCESS" : "EMPTY",
    s3Key,
    count: hydrated.length
  };
}

async function readWarehouseRowsMock(): Promise<
  Array<{ entityId: string; value: number }>
> {
  return [
    { entityId: "e-1", value: 42 },
    { entityId: "e-2", value: 17 }
  ];
}
