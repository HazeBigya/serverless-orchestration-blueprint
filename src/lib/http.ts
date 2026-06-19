/**
 * Minimal API Gateway proxy response helpers. Generic and reusable.
 */

import type { APIGatewayProxyResult } from "aws-lambda";

const JSON_HEADERS = {
  "Content-Type": "application/json"
};

export function ok(body: unknown, statusCode = 200): APIGatewayProxyResult {
  return {
    statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify(body)
  };
}

export function error(
  message: string,
  statusCode = 500,
  code = "INTERNAL_ERROR"
): APIGatewayProxyResult {
  return {
    statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify({ error: { code, message } })
  };
}
