import assert from "node:assert/strict";
import { it } from "node:test";
import { lateModule } from "../lib/late-module";

it("loads once, however often it is asked", async () => {
  let imports = 0;
  const part = lateModule(async () => ({ id: ++imports }));
  assert.equal(part.loaded, undefined);
  const [first, second] = await Promise.all([part.load(), part.load()]);
  assert.equal(first, second);
  assert.equal(await part.load(), first);
  assert.equal(part.loaded, first);
  assert.equal(imports, 1);
});

it("tries again after a failure", async () => {
  let imports = 0;
  const part = lateModule(async () => {
    if (++imports === 1) throw new Error("offline");
    return { id: imports };
  });
  await assert.rejects(part.load(), /offline/);
  assert.equal(part.loaded, undefined);
  assert.deepEqual(await part.load(), { id: 2 });
});
