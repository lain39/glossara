import assert from "node:assert/strict";
import { createLatestTaskGuard } from "../../src/core/latest-task.js";

const guard = createLatestTaskGuard();
const first = guard.next();
assert.equal(guard.isCurrent(first), true);

const second = guard.next();
assert.equal(guard.isCurrent(first), false);
assert.equal(guard.isCurrent(second), true);

console.log("latest task ok");
