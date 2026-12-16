import test from "node:test";
import assert from "node:assert/strict";
import { downloadDirectory } from "../scripts/exports.mjs";

const directory = { updatedDate: "2026-01-01", generatedAt: "2026-01-01T00:00:00Z", sites: [{ name: "Example" }] };

test("only fetch the fixed directory with a bearer token and no redirects", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => Response.json(directory));
  await assert.rejects(downloadDirectory(" "), /EXPORT_DATA_API_KEY/);
  assert.equal(request.mock.callCount(), 0);
  assert.deepEqual(await downloadDirectory("test-key"), directory);
  assert.equal(request.mock.callCount(), 1);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, "https://www.hvoyai.com/api/exports/v1/relay-sites");
  assert.equal(options.headers.Authorization, "Bearer test-key");
  assert.equal(options.headers.Accept, "application/json");
  assert.equal(options.redirect, "error");
});

test("stop on authentication errors, malformed JSON or reflected credentials without leaking them", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => new Response("private", { status: 401 }));
  await assert.rejects(downloadDirectory("test-key"), { message: "Directory export failed (HTTP 401)" });
  assert.equal(request.mock.callCount(), 1);
  for (const body of ["private", JSON.stringify({ ...directory, note: "test-key" })]) {
    request.mock.mockImplementation(async () => new Response(body));
    await assert.rejects(downloadDirectory("test-key"), { message: "Directory export failed (HTTP 200)" });
  }
});
