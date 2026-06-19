/**
 * Shared contracts threaded through the orchestration state machine.
 *
 * The golden rule of this blueprint: Step Functions state stays tiny. Tasks
 * never return bulk data — they persist artifacts to the S3 workspace and pass
 * back a small pointer (an {@link StepResult}), keeping every transition well
 * under the 256 KB Step Functions state-payload limit.
 */

/** Status contract every gather/aggregate task returns. */
export type StepStatus = "SUCCESS" | "EMPTY" | "FAILED";

/** Minimal output every task returns — a pointer + counters, never raw data. */
export interface StepResult {
  status: StepStatus;
  /** S3 key of the artifact this task wrote into the workspace. */
  s3Key: string;
  /** Number of records written (for observability / quick EMPTY checks). */
  count?: number;
  /** Optional human-readable note (e.g. failure reason). */
  message?: string;
}

/**
 * Context produced by the first state and threaded to every downstream task.
 * Small by design so it can live in Step Functions state.
 */
export interface JobContext {
  /** Opaque id of the resource the job operates on (genericized domain key). */
  resourceId: string;
  /** Unique run id; doubles as the workspace root segment + execution name. */
  runId: string;
  /** S3 bucket that holds this run's workspace. */
  bucket: string;
  /** Root prefix under which all artifacts for this run are written. */
  workspaceRoot: string;
  /** Child item ids to fan out over in the Map branches (e.g. segments). */
  itemIds: string[];
}

/** Standard artifact filenames written into a run's workspace root. */
export const WorkspaceArtifact = {
  Meta: "meta.json",
  EntityDict: "entity-dict.json",
  WarehouseResult: "warehouse-result.json",
  LoginHistory: "login-history.json",
  Summary: "summary.json"
} as const;

export type WorkspaceArtifactName =
  (typeof WorkspaceArtifact)[keyof typeof WorkspaceArtifact];

/** A finished artifact the status endpoint presigns for download. */
export interface JobDocument {
  label: string;
  s3Key: string;
  filename: string;
}

/** Execution output contract emitted by the final aggregate state. */
export interface FinalJobResult extends JobContext {
  documents: JobDocument[];
}

/** Presigned-download view of a {@link JobDocument} returned to the client. */
export interface JobDownload {
  label: string;
  filename: string;
  url: string;
}

const ID_REGEX = /^[A-Za-z0-9_-]+$/;

/** Validates an externally supplied id against a safe character set. */
export function isValidId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim() !== "" &&
    ID_REGEX.test(value.trim())
  );
}

/**
 * Builds an O(1) `Record<key, item>` lookup from an array in a single pass.
 * Items whose key selector returns null/undefined/"" are skipped; later items
 * win on key collision.
 */
export function toLookupMap<T, K extends string>(
  items: readonly T[],
  keyOf: (item: T) => K | null | undefined
): Record<K, T> {
  const map = {} as Record<K, T>;
  for (const item of items) {
    const key = keyOf(item);
    if (key != null && key !== "") {
      map[key] = item;
    }
  }
  return map;
}
