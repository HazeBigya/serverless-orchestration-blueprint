/**
 * State 2 — BuildEntityDict
 *
 * Scans every entity associated with the resource (paginating to completion)
 * and reduces them into a dense `id -> entity` dictionary. Persisting this once
 * lets every downstream gather task hydrate fields via an O(1) map lookup
 * instead of re-issuing expensive per-record reads. Returns only a pointer.
 */

import {
  WorkspaceArtifact,
  toLookupMap,
  type JobContext,
  type StepResult
} from "../../lib/step-result.js";
import { workspaceKey, writeWorkspaceJson } from "../../lib/workspace.js";

interface EntityRecord {
  entityId: string;
  attributes: Record<string, unknown>;
}

export async function handler(event: JobContext): Promise<StepResult> {
  const { resourceId, workspaceRoot } = event;
  if (!resourceId || !workspaceRoot) {
    throw new Error("INVALID_CONTEXT: resourceId and workspaceRoot are required");
  }

  const entities = await collectAllEntities(resourceId);
  const dict = toLookupMap(entities, (e) => e.entityId);

  const s3Key = workspaceKey(workspaceRoot, WorkspaceArtifact.EntityDict);
  await writeWorkspaceJson(s3Key, dict);

  const count = Object.keys(dict).length;
  return { status: count > 0 ? "SUCCESS" : "EMPTY", s3Key, count };
}

/**
 * Pages through every entity for the resource and returns the full set.
 *
 * TODO: integrate your data store. The pagination loop below is the real,
 * reusable shape — replace `fetchPageMock` with a paginated query against your
 * database (DynamoDB Query, RDS cursor, external API, etc.).
 */
async function collectAllEntities(resourceId: string): Promise<EntityRecord[]> {
  const all: EntityRecord[] = [];
  let pageToken: string | undefined;
  do {
    const page = await fetchPageMock(resourceId, pageToken);
    all.push(...page.items);
    pageToken = page.nextToken;
  } while (pageToken);
  return all;
}

interface Page {
  items: EntityRecord[];
  nextToken?: string;
}

/** Mock paginated source returning two small pages. Swap for a real query. */
async function fetchPageMock(
  _resourceId: string,
  token?: string
): Promise<Page> {
  if (!token) {
    return {
      items: [
        { entityId: "e-1", attributes: { name: "Alice" } },
        { entityId: "e-2", attributes: { name: "Bob" } }
      ],
      nextToken: "page-2"
    };
  }
  return {
    items: [{ entityId: "e-3", attributes: { name: "Carol" } }],
    nextToken: undefined
  };
}
