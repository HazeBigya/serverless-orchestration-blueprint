/**
 * State 1 — ValidateAndInit
 *
 * Entry state of the orchestration. Validates the incoming resourceId, loads
 * authoritative metadata + the list of child item ids to fan out over, persists
 * a small meta artifact to the workspace, and returns only a compact
 * {@link JobContext} so the Step Functions state payload stays tiny.
 *
 * In the real system this also decrypted an optional document password via KMS;
 * that step is intentionally omitted here (see README "What was omitted").
 */

import {
  WorkspaceArtifact,
  isValidId,
  type JobContext
} from "../../lib/step-result.js";
import { config } from "../../lib/config.js";
import {
  buildWorkspaceRoot,
  workspaceKey,
  writeWorkspaceJson
} from "../../lib/workspace.js";

interface ValidateInput {
  resourceId: string;
  runId?: string;
}

interface JobMeta {
  resourceId: string;
  itemIds: string[];
  /** Placeholder for tenant/branding fields a real integration would carry. */
  attributes: Record<string, unknown>;
}

export async function handler(event: ValidateInput): Promise<JobContext> {
  if (!isValidId(event?.resourceId)) {
    throw new Error("INVALID_RESOURCE_ID: a valid resourceId is required");
  }
  const resourceId = event.resourceId.trim();
  const runId = isValidId(event.runId) ? event.runId!.trim() : `${resourceId}-${Date.now()}`;

  // TODO: integrate your data store. Replace this mock with a real lookup that
  // (a) confirms the resource exists, (b) returns the child item ids to fan out
  // over, and (c) loads any metadata the downstream steps need.
  const meta = await loadResourceMetaMock(resourceId);

  const workspaceRoot = buildWorkspaceRoot(resourceId, runId);
  await writeWorkspaceJson(workspaceKey(workspaceRoot, WorkspaceArtifact.Meta), meta);

  return {
    resourceId,
    runId,
    bucket: config.workspaceBucket,
    workspaceRoot,
    itemIds: meta.itemIds
  };
}

/** Mock metadata source. Swap for your authoritative store. */
async function loadResourceMetaMock(resourceId: string): Promise<JobMeta> {
  return {
    resourceId,
    itemIds: ["item-001", "item-002", "item-003"],
    attributes: { displayName: `Resource ${resourceId}`, locale: "en" }
  };
}
