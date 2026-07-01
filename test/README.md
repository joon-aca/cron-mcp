# Cron MCP Test Suite

This directory contains tests for the Cron MCP server.

## Running Tests

```bash
pnpm test
```

## Test Structure

- `unit/` - Unit tests for individual modules
  - `domain/` - Parser, serializer, validator tests
  - `util/` - Utility function tests
- `integration/` - Integration tests with mock crontab

## Writing Tests

Tests use the built-in Node.js test runner (Node 18+):

```typescript
import { describe, it } from "node:test";
import assert from "node:assert";

describe("moduleName", () => {
  it("should do something", () => {
    assert.strictEqual(actual, expected);
  });
});
```
