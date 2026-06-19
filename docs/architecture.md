# Architecture

## The problem

Some workloads can't fit the synchronous request/response model:

- They run for **minutes**, exceeding API Gateway's 29s and most sane HTTP client timeouts.
- They pull from **many sources** that are faster to query in parallel than in series.
- They move **large payloads** — too big to thread through Step Functions, which caps
  state at **256 KB** per transition.
- They need **retries, partial-failure isolation, and observable status**.

This blueprint is the reusable skeleton for that class of job: an async control
plane plus a durable, parallel, pointer-based orchestration core.

## High-level flow

```mermaid
flowchart TB
  client["Client"] -->|"POST /jobs"| trigger["triggerJob Lambda"]
  trigger -->|"StartExecution"| sfn["Step Functions"]
  trigger --> jobs[("DynamoDB job status")]
  client -->|"GET /jobs/{id}"| status["jobStatus Lambda"]
  status --> sfn
  status -.->|"presign"| s3[("S3 workspace")]

  subgraph sfn ["Orchestration state machine"]
    validate["ValidateAndInit"] --> dict["BuildEntityDict"]
    dict --> gather["GatherData (Parallel)"]
    subgraph gather ["GatherData"]
      warehouse["A: start -> wait -> poll -> hydrate"]
      mapfan["B: Map fan-out over items"]
    end
    gather --> agg["AggregateResults"]
  end

  validate -.->|"pointer only"| s3
  dict -.-> s3
  warehouse -.-> s3
  mapfan -.-> s3
  agg -.-> s3
```

## The S3 workspace pointer pattern

The central idea: **state stays tiny, data lives in S3.**

```mermaid
sequenceDiagram
  participant T1 as Task (writer)
  participant S3 as S3 workspace
  participant SFN as Step Functions state
  participant T2 as Task (reader)

  T1->>S3: PutObject(workspace/<resource>/<run>/artifact.json)
  T1->>SFN: return { status, s3Key, count }   %% small pointer
  SFN->>T2: pass pointer (well under 256 KB)
  T2->>S3: GetObject(s3Key)
  T2->>T2: process full payload in memory
```

Each run gets a unique root prefix — `workspace/orchestration/<resourceId>/<runId>` —
so concurrent runs never collide, and a single S3 lifecycle rule expires every
artifact after 30 days.

## Component rationale

| Component | Choice | Why |
| --- | --- | --- |
| Orchestration | **AWS Step Functions** | Durable execution, built-in retries/backoff, `Parallel` + `Map`, visual history. No custom queue/state plumbing. |
| Bulk data transport | **S3 workspace pointers** | Sidesteps the 256 KB state cap; tasks exchange keys, not payloads. Cheap, durable, presignable. |
| Status store | **DynamoDB** (PK `jobId`, TTL) | O(1) status polling; auto-expiry; serverless and pay-per-request. |
| API shape | **Trigger + poll** (`POST /jobs`, `GET /jobs/{id}`) | Returns `202` immediately; no long-lived HTTP connection or Lambda timeout risk. |
| Parallelism | **`Parallel` branches + bounded `Map`** | Independent boundaries run concurrently; `MaxConcurrency` protects downstreams from overload. |
| External queries | **start -> wait -> poll -> choice -> hydrate** | Long warehouse queries (e.g. Athena) run async without holding a Lambda open. |
| Packaging | **Serverless Framework v4 + esbuild + arm64** | Fast bundling, smaller/cheaper Lambdas, lower cold starts. |
| Security | **Least-privilege IAM**, scoped to this stack | No wildcard ARNs; role can touch only its own table, bucket, and state machine. |

## Failure handling

- **Task retries** with exponential backoff on transient Lambda/Step Functions errors.
- **Partial failure isolation**: each `Parallel` branch and each `Map` iteration fails
  independently; `AggregateResults` tolerates an absent/EMPTY branch artifact.
- **Pollable status**: the status endpoint surfaces `RUNNING` / `SUCCEEDED` /
  `FAILED` plus error/cause straight from the execution.
