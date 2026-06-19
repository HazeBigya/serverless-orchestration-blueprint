/**
 * DynamoDB-backed job status store powering the async polling API.
 *
 * The trigger endpoint writes an initial record; the status endpoint reads it
 * for O(1) lookups by jobId. Generic and reusable — no domain logic.
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand
} from "@aws-sdk/lib-dynamodb";
import { config } from "./config.js";

export type JobState = "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED";

export interface JobRecord {
  jobId: string;
  resourceId: string;
  state: JobState;
  executionArn?: string;
  createdAt: number;
  updatedAt: number;
  /** Unix epoch (seconds) for DynamoDB TTL auto-expiry. */
  expiresAt: number;
  error?: string;
}

const TTL_DAYS = 7;

let cachedDoc: DynamoDBDocumentClient | null = null;

function doc(): DynamoDBDocumentClient {
  if (!cachedDoc) {
    cachedDoc = DynamoDBDocumentClient.from(
      new DynamoDBClient({ region: config.region }),
      { marshallOptions: { removeUndefinedValues: true } }
    );
  }
  return cachedDoc;
}

/** Creates the initial QUEUED record for a newly triggered job. */
export async function createJob(
  jobId: string,
  resourceId: string,
  executionArn?: string
): Promise<JobRecord> {
  const now = Date.now();
  const record: JobRecord = {
    jobId,
    resourceId,
    state: "QUEUED",
    executionArn,
    createdAt: now,
    updatedAt: now,
    expiresAt: Math.floor(now / 1000) + TTL_DAYS * 24 * 60 * 60
  };
  await doc().send(
    new PutCommand({ TableName: config.jobsTable, Item: record })
  );
  return record;
}

/** Fetches a job record by id, or null if not found. */
export async function getJob(jobId: string): Promise<JobRecord | null> {
  const res = await doc().send(
    new GetCommand({ TableName: config.jobsTable, Key: { jobId } })
  );
  return (res.Item as JobRecord | undefined) ?? null;
}

/** Updates the lifecycle state (and optional error) of an existing job. */
export async function updateJobState(
  jobId: string,
  state: JobState,
  error?: string
): Promise<void> {
  await doc().send(
    new UpdateCommand({
      TableName: config.jobsTable,
      Key: { jobId },
      UpdateExpression: "SET #s = :s, updatedAt = :u" + (error ? ", #e = :e" : ""),
      ExpressionAttributeNames: {
        "#s": "state",
        ...(error ? { "#e": "error" } : {})
      },
      ExpressionAttributeValues: {
        ":s": state,
        ":u": Date.now(),
        ...(error ? { ":e": error } : {})
      }
    })
  );
}
