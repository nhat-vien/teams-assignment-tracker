import assert from "node:assert/strict";
import { date, day, status, tables, demo } from "./core.ts";
const d = date("01/12/2026 23:59:00");
assert.equal(day(d + 60000), "2026-12-02");
assert.equal(status("submitted", d, d), 0);
assert.equal(status("returned", d, d + 1), 1);
assert.equal(status("working", d, NaN, NaN, d + 1), 2);
assert.equal(status("working", d, NaN, NaN, d), 3);
assert.equal(status("excused", d, NaN), 4);
assert.equal(status("reassigned", d, d), 5);
assert.equal(status("returned", d, NaN), 6);
assert.equal(status("working", d, d - 2, d - 1, d + 1), 2);
assert.equal(status("submitted", d, d, d - 1), 0);
assert.deepEqual(
  tables(demo(), 8, true).map((t) => t.length),
  [33, 9, 5],
);
