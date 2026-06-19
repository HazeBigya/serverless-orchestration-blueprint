/**
 * S3 "workspace" pattern — the heart of this blueprint.
 *
 * Step Functions caps state payloads at 256 KB. Instead of passing bulk data
 * between states, every task writes JSON artifacts to a per-run prefix in S3
 * and passes back only a small pointer. Downstream tasks read those artifacts
 * back by key. All artifacts for one run live under a single workspace root,
 * which a lifecycle rule on the bucket expires automatically.
 *
 * This module is intentionally generic and reusable — there is no business
 * logic here, only the read/write/presign mechanics.
 */

import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { config } from "./config.js";
import type { WorkspaceArtifactName } from "./step-result.js";

const WORKSPACE_PREFIX = "workspace/orchestration";
const DEFAULT_DOWNLOAD_TTL_SECONDS = 300;

let cachedClient: S3Client | null = null;

function client(): S3Client {
  if (!cachedClient) {
    cachedClient = new S3Client({ region: config.region });
  }
  return cachedClient;
}

/** Returns the S3 key prefix that holds every artifact for a single run. */
export function buildWorkspaceRoot(resourceId: string, runId: string): string {
  return `${WORKSPACE_PREFIX}/${resourceId}/${runId}`;
}

/** Joins a workspace root with an artifact filename into a full S3 key. */
export function workspaceKey(
  workspaceRoot: string,
  artifact: WorkspaceArtifactName
): string {
  return `${workspaceRoot}/${artifact}`;
}

/** Serializes and writes a JSON artifact to the workspace. */
export async function writeWorkspaceJson<T>(key: string, data: T): Promise<void> {
  await client().send(
    new PutObjectCommand({
      Bucket: config.workspaceBucket,
      Key: key,
      Body: JSON.stringify(data),
      ContentType: "application/json"
    })
  );
}

/** Reads and parses a JSON artifact previously written to the workspace. */
export async function readWorkspaceJson<T>(key: string): Promise<T> {
  const res = await client().send(
    new GetObjectCommand({
      Bucket: config.workspaceBucket,
      Key: key
    })
  );
  const text = await res.Body?.transformToString();
  if (!text) {
    throw new Error(`Workspace artifact is empty or missing: ${key}`);
  }
  return JSON.parse(text) as T;
}

/**
 * Presigns a workspace artifact for time-limited download with a friendly
 * filename. Used by the status endpoint to hand finished documents to clients.
 */
export async function presignWorkspaceFile(
  key: string,
  filename: string,
  ttlSeconds = DEFAULT_DOWNLOAD_TTL_SECONDS
): Promise<string> {
  return getSignedUrl(
    client(),
    new GetObjectCommand({
      Bucket: config.workspaceBucket,
      Key: key,
      ResponseContentDisposition: `attachment; filename="${filename}"`
    }),
    { expiresIn: ttlSeconds }
  );
}
