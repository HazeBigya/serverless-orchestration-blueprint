import { describe, it, expect } from "vitest";
import { buildWorkspaceRoot, workspaceKey } from "../src/lib/workspace.js";
import {
  WorkspaceArtifact,
  isValidId,
  toLookupMap
} from "../src/lib/step-result.js";

describe("workspace pointer helpers", () => {
  it("builds a per-run root scoped by resource and run", () => {
    const root = buildWorkspaceRoot("res-123", "run-456");
    expect(root).toBe("workspace/orchestration/res-123/run-456");
  });

  it("isolates concurrent runs under distinct roots", () => {
    const a = buildWorkspaceRoot("res-1", "run-a");
    const b = buildWorkspaceRoot("res-1", "run-b");
    expect(a).not.toBe(b);
  });

  it("joins a root with an artifact filename into a full key", () => {
    const root = buildWorkspaceRoot("res-1", "run-1");
    expect(workspaceKey(root, WorkspaceArtifact.Summary)).toBe(
      "workspace/orchestration/res-1/run-1/summary.json"
    );
  });
});

describe("isValidId", () => {
  it("accepts safe ids", () => {
    expect(isValidId("abc-123_DEF")).toBe(true);
  });

  it("rejects empty, non-string, and unsafe ids", () => {
    expect(isValidId("")).toBe(false);
    expect(isValidId("  ")).toBe(false);
    expect(isValidId(42)).toBe(false);
    expect(isValidId("../etc/passwd")).toBe(false);
    expect(isValidId(undefined)).toBe(false);
  });
});

describe("toLookupMap", () => {
  it("reduces an array into an O(1) keyed dictionary", () => {
    const items = [
      { id: "a", v: 1 },
      { id: "b", v: 2 }
    ];
    const map = toLookupMap(items, (i) => i.id);
    expect(map.a.v).toBe(1);
    expect(map.b.v).toBe(2);
  });

  it("skips items with empty keys and lets later items win collisions", () => {
    const items = [
      { id: "", v: 0 },
      { id: "a", v: 1 },
      { id: "a", v: 9 }
    ];
    const map = toLookupMap(items, (i) => i.id);
    expect(Object.keys(map)).toEqual(["a"]);
    expect(map.a.v).toBe(9);
  });
});
