/**
 * Centralized environment configuration loader.
 *
 * All values come from the Lambda environment (wired in serverless.yml). No
 * secrets are read here — secret material should be fetched at runtime from a
 * secrets manager in your own integration code.
 */

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optional(name: string, fallback: string): string {
  const value = process.env[name];
  return value && value.trim() !== "" ? value : fallback;
}

export const config = {
  /** AWS region; Lambda sets AWS_REGION automatically. */
  region: optional("AWS_REGION", "ap-southeast-1"),

  /** S3 bucket that holds per-run workspace artifacts (pointers, not state). */
  get workspaceBucket(): string {
    return required("WORKSPACE_BUCKET");
  },

  /** DynamoDB table tracking job lifecycle/status for the polling API. */
  get jobsTable(): string {
    return required("JOBS_TABLE");
  },

  /** ARN of the orchestration state machine (used by the trigger/status APIs). */
  get stateMachineArn(): string {
    return required("STATE_MACHINE_ARN");
  }
};
