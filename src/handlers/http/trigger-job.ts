/**
 * Trigger endpoint — POST /jobs
 *
 * Starts one Step Functions execution and returns immediately. The execution
 * name doubles as the job/run id (it seeds the S3 workspace root), so the
 * caller polls GET /jobs/{jobId} with the returned id.
 *
 * This is the async "fire and poll" control plane: no long-lived HTTP
 * connection, no Lambda timeout risk for multi-minute workloads.
 */

import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { config } from "../../lib/config.js";
import { ok, error } from "../../lib/http.js";
import { isValidId } from "../../lib/step-result.js";
import { startExecution } from "../../lib/sfn-client.js";
import { createJob } from "../../lib/job-store.js";

interface TriggerBody {
  resourceId?: string;
}

export async function handler(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  let body: TriggerBody;
  try {
    body = event.body ? (JSON.parse(event.body) as TriggerBody) : {};
  } catch {
    return error("Request body must be valid JSON", 400, "BAD_REQUEST");
  }

  const resourceId = body.resourceId?.trim();
  if (!isValidId(resourceId)) {
    return error(
      "A valid resourceId is required in the request body",
      400,
      "INVALID_RESOURCE_ID"
    );
  }

  try {
    const runId = buildRunId(resourceId);
    const { executionArn } = await startExecution({
      stateMachineArn: config.stateMachineArn,
      name: runId,
      input: { resourceId, runId }
    });

    await createJob(runId, resourceId, executionArn);

    return ok(
      {
        jobId: runId,
        executionArn,
        statusUrl: `/jobs/${runId}`
      },
      202
    );
  } catch (err) {
    return error(
      err instanceof Error ? err.message : "Failed to start job",
      500,
      "START_FAILED"
    );
  }
}

/** Builds a unique, Step-Functions-safe (<=80 char) execution/run name. */
function buildRunId(resourceId: string): string {
  const suffix = `-${Date.now()}`;
  const trimmed = resourceId.slice(0, 80 - suffix.length);
  return `${trimmed}${suffix}`;
}
