// Every GitHub Action the workflows use is pinned to a full commit (ADR 037): a tag such as @v7 can be
// moved to other code by whoever controls the action's repository, a commit can't.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../.github/workflows/", import.meta.url);
const uses = readdirSync(dir)
  .filter((f) => /\.ya?ml$/.test(f))
  .flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)].map((m) => [f, m[1]]));

test("the workflows use actions", () => {
  assert.ok(uses.length >= 4);
});

test("every action is pinned to a 40-character commit", () => {
  for (const [file, ref] of uses) {
    if (ref.startsWith("./")) continue; // an action in this repository
    assert.match(ref, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/, `${file}: ${ref}`);
  }
});

test("checkout doesn't leave the token in .git/config", () => {
  for (const f of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
    const text = readFileSync(new URL(f, dir), "utf8");
    const checkouts = text.match(/uses:\s*actions\/checkout@/g)?.length ?? 0;
    const off = text.match(/persist-credentials:\s*false/g)?.length ?? 0;
    assert.equal(off, checkouts, f);
  }
});
