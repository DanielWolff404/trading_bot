import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { digest, boundary, cap, floor } from "../src/lib/archive/core";
import { valuation } from "../src/lib/archive/policy";
const root = ".local/history-center/";
function load(id: string) {
  assert.match(id, /^[a-f0-9]{64}$/);
  const value = JSON.parse(
    gunzipSync(readFileSync(root + "versions/" + id + ".json.gz")).toString(),
  );
  assert.equal(digest(value), id);
  return value;
}
const id =
  process.argv[2] ??
  JSON.parse(readFileSync(root + "version.json", "utf8")).version;
const version = load(id);
assert(
  version.floor === floor &&
    version.cap === cap &&
    version.scope === "development only" &&
    version.ready === false,
);
const days = new Set<string>();
for (const page of version.pages) {
  boundary(page.through);
  const rows = load(page.digest);
  assert.equal(rows.length, page.rows);
  for (const row of rows) {
    boundary(row.session);
    assert(row.session <= page.through);
    if (page.frame === "cal") days.add(row.session);
  }
}
Object.keys(load(version.reference)).forEach(boundary);
const rates = load(version.raw);
if (version.seed) {
  const s = version.seed;
  assert.equal(s.session, "2016-12-16");
  rates.unshift({ session: s.session, dkkPerUsd: s.dkkPerEuro / s.usdPerEuro });
}
assert.deepEqual(valuation([...days].sort(), rates), load(version.valuation));
console.log("Verified", id, version.pages.length, "pages");
