/**
 * Status endpoint — GET /jobs/{jobId}
 *
 * Describes the Step Functions execution behind a job. While RUNNING, returns
 * the raw status. On SUCCEEDED, parses the aggregate state's output and
 * presigns each produced document (short TTL) so the client can download them.
 * On failure, surfaces the error/cause.
 */

import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { config } from "../../lib/config.js";
import { ok, error } from "../../lib/http.js";
import {
  isValidId,
  type FinalJobResult,
  type JobDocument,
  type JobDownload
} from "../../lib/step-result.js";
import { deriveExecutionArn, describeExecution } from "../../lib/sfn-client.js";
import { presignWorkspaceFile } from "../../lib/workspace.js";

export async function handler(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const jobId = event.pathParameters?.jobId?.trim();
  if (!isValidId(jobId)) {
    return error("A valid jobId path parameter is required", 400, "INVALID_JOB_ID");
  }

  try {
    const executionArn = deriveExecutionArn(config.stateMachineArn, jobId);
    const execution = await describeExecution(executionArn);
    const status = execution.status ?? "UNKNOWN";

    if (status === "SUCCEEDED") {
      return ok({
        jobId,
        status,
        startDate: execution.startDate?.toISOString() ?? null,
        stopDate: execution.stopDate?.toISOString() ?? null,
        downloads: await presignDocuments(execution.output)
      });
    }

    if (status === "FAILED" || status === "TIMED_OUT" || status === "ABORTED") {
      return ok({
        jobId,
        status,
        error: execution.error ?? null,
        cause: execution.cause ?? null,
        stopDate: execution.stopDate?.toISOString() ?? null
      });
    }

    // RUNNING / UNKNOWN — caller should keep polling.
    return ok({
      jobId,
      status,
      startDate: execution.startDate?.toISOString() ?? null
    });
  } catch (err) {
    return error(
      err instanceof Error ? err.message : "Failed to describe job",
      500,
      "STATUS_FAILED"
    );
  }
}

/** Parses the aggregate output and presigns each document; [] if absent. */
async function presignDocuments(
  output: string | undefined
): Promise<JobDownload[]> {
  if (!output) return [];

  let parsed: Partial<FinalJobResult>;
  try {
    parsed = JSON.parse(output) as Partial<FinalJobResult>;
  } catch {
    return [];
  }

  const documents = Array.isArray(parsed.documents) ? parsed.documents : [];
  return Promise.all(
    documents.filter(isJobDocument).map(async (doc) => ({
      label: doc.label,
      filename: doc.filename,
      url: await presignWorkspaceFile(doc.s3Key, doc.filename)
    }))
  );
}

function isJobDocument(value: unknown): value is JobDocument {
  if (typeof value !== "object" || value === null) return false;
  const doc = value as Record<string, unknown>;
  return (
    typeof doc.s3Key === "string" &&
    typeof doc.label === "string" &&
    typeof doc.filename === "string"
  );
}
