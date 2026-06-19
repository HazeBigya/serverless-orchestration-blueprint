/**
 * Thin Step Functions wrapper used by the trigger/status HTTP handlers.
 * Generic and reusable — no domain logic.
 */

import {
  SFNClient,
  StartExecutionCommand,
  DescribeExecutionCommand,
  type DescribeExecutionCommandOutput
} from "@aws-sdk/client-sfn";
import { config } from "./config.js";

let cachedClient: SFNClient | null = null;

function client(): SFNClient {
  if (!cachedClient) {
    cachedClient = new SFNClient({ region: config.region });
  }
  return cachedClient;
}

export async function startExecution(input: {
  stateMachineArn: string;
  name: string;
  input: unknown;
}): Promise<{ executionArn: string }> {
  const res = await client().send(
    new StartExecutionCommand({
      stateMachineArn: input.stateMachineArn,
      name: input.name,
      input: JSON.stringify(input.input)
    })
  );
  return { executionArn: res.executionArn ?? "" };
}

export async function describeExecution(
  executionArn: string
): Promise<DescribeExecutionCommandOutput> {
  return client().send(
    new DescribeExecutionCommand({ executionArn })
  );
}

/**
 * Derives an execution ARN from the state machine ARN and an execution name.
 * Execution ARNs are `...:execution:<machineName>:<executionName>` whereas the
 * state machine ARN is `...:stateMachine:<machineName>`.
 */
export function deriveExecutionArn(
  stateMachineArn: string,
  executionName: string
): string {
  return `${stateMachineArn.replace(
    ":stateMachine:",
    ":execution:"
  )}:${executionName}`;
}
