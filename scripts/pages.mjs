import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const staticFiles = [
  ".nojekyll", "404.html", "robots.txt", "site.webmanifest", "BingSiteAuth.xml", "ByteDanceVerify.html",
  "db7ede0c23a6444c9fc69cb4edebfef9.txt", "assets/directory.js", "assets/site.js", "assets/styles.css",
  "assets/favicon.svg", "assets/og-image.png", "assets/og-image.svg",
];
const indexFile = "assets/directory.json";
const generated = ["llms.txt", "sitemap.xml", "assets/styles.min.css", indexFile];

export function checkTracked(files) {
  for (const file of files) {
    if (file === indexFile || file === "package.json" || file === "package-lock.json") continue;
    if (/\.(?:json[5l]?|ndjson|bundle)(?:\.|$)|(?:^|\/)snapshot\.tmp$/i.test(file)) {
      throw Error(`Private build input tracked: ${file}`);
    }
  }
}

export function copyStaticFiles(source, output) {
  fs.mkdirSync(path.join(output, "assets"), { recursive: true });
  for (const file of staticFiles) {
    const src = path.join(source, file);
    if (!fs.lstatSync(src).isFile()) throw Error(`Not a regular file: ${file}`);
    fs.copyFileSync(src, path.join(output, file));
  }
}

export function validIndex(rows) {
  if (!Array.isArray(rows) || !rows.length) return false;
  const text = value => typeof value === "string";
  const fields = "establishedDate latencyMs modelCount models name rank rating supportsInvoice supportsRefund topics uptime url";
  return rows.length <= 360 && rows.every((row, i) =>
    row && Object.keys(row).sort().join(" ") === fields && row.rank === i + 1 &&
    [row.name, row.url, row.rating, row.establishedDate].every(text) &&
    /^https:\/\/www\.hvoyai\.com\/sites\/[a-z0-9-]+\/$/.test(row.url) &&
    [row.models, row.topics].every(list => Array.isArray(list) && list.every(text)) &&
    [row.uptime, row.latencyMs, row.modelCount].every(n => n === null || Number.isFinite(n)) &&
    [row.supportsInvoice, row.supportsRefund].every(v => v === null || typeof v === "boolean"));
}

export function verifyPages(output, pages) {
  const allowed = new Set([...staticFiles, ...generated, ...pages]);
  for (const file of fs.readdirSync(output, { recursive: true })) {
    const target = path.join(output, file);
    const stat = fs.lstatSync(target);
    if (stat.isDirectory()) continue;
    if (!stat.isFile() || !allowed.delete(file)) throw Error(`Unexpected Pages file: ${file}`);
    if (file.endsWith(".png")) {
      if (fs.readFileSync(target).readUInt32BE() !== 0x89504e47) throw Error(`Invalid PNG: ${file}`);
      continue;
    }
    const body = fs.readFileSync(target, "utf8");
    if (/\b(?:data|snapshot)\.json\b|\/api\/exports\/|EXPORT_DATA_API_KEY|\bBearer\s+|"(?:generatedAt|measurementWindow|latencyHistory|schemaVersion|updatedDate|sites|rows)"\s*:/i.test(body)) {
      throw Error(`Private data reference in ${file}`);
    }
    if (file === indexFile && !validIndex(JSON.parse(body))) throw Error("Unexpected search index schema");
  }
  if (allowed.size) throw Error(`Missing Pages files: ${[...allowed].join(", ")}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cwd = fileURLToPath(new URL("..", import.meta.url));
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd, encoding: "utf8" }).split("\0");
  checkTracked(tracked);
  // A checked-in search copy is optional and never used as a build input.
  if (tracked.includes(indexFile) && !validIndex(JSON.parse(fs.readFileSync(path.join(cwd, indexFile))))) {
    throw Error("Invalid public index in checkout");
  }
}
