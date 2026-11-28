import { readFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";

const [input, base = "https://vidik.si"] = process.argv.slice(2);
if (!input) {
  console.error(
    "Usage: node scripts/audit-clanek-urls.mjs <urls.csv> [base URL]",
  );
  process.exit(1);
}

const origin = new URL(base).origin;
const legacyPath = /^\/[^/]+\/clanek\/[^/]+\/?$/;

function readUrls(text) {
  const urls = new Map();
  for (const line of text.trim().split(/\r?\n/)) {
    // One URL per line, or the handoff CSV with url,status as its first columns.
    const columns = /^\s*(?:"((?:[^"]|"")*)"|([^,]*))(?:,\s*"?(\d+)"?)?/.exec(
      line,
    );
    if (!columns) continue;
    const value = (columns[1]?.replaceAll('""', '"') ?? columns[2]).trim();
    if (!value.startsWith("/") && !/^https?:\/\//.test(value)) continue;
    const source = new URL(value, origin);
    if (legacyPath.test(source.pathname)) {
      urls.set(
        `${origin}${source.pathname}${source.search}`,
        columns[3] === "404",
      );
    }
  }
  return [...urls];
}

async function request(url) {
  const attempt = () =>
    fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
  const response = await attempt().catch(async () => {
    await setTimeout(250);
    return attempt();
  });
  const result = {
    status: response.status,
    location: response.headers.get("location"),
  };
  await response.body?.cancel();
  return result;
}

async function audit(url, expectedMissing) {
  const { status, location } = await request(url);
  if (status === 200) return { url, status, outcome: "legacy" };
  if (status === 404 && expectedMissing)
    return { url, status, outcome: "known_404" };
  if (status !== 301 || !location) {
    return {
      url,
      status,
      location,
      issue: "expected 200 or a 301 with a Location",
    };
  }

  const target = new URL(location, url);
  if (target.origin !== origin)
    return { url, status, location, issue: "off-site redirect" };
  if (target.pathname === new URL(url).pathname) {
    return { url, status, location, issue: "redirect loop" };
  }
  const final = await request(target.href);
  if (final.status === 200) {
    if (legacyPath.test(target.pathname)) {
      return {
        url,
        status,
        location,
        finalStatus: 200,
        issue: "target is another legacy URL",
      };
    }
    return { url, status, location, finalStatus: 200, outcome: "redirected" };
  }
  const issue =
    final.status >= 300 && final.status < 400
      ? "redirect chain"
      : "target did not return 200";
  return { url, status, location, finalStatus: final.status, issue };
}

const urls = readUrls(await readFile(input, "utf8"));
if (urls.length === 0) {
  console.error("No legacy URLs found in the input file.");
  process.exit(1);
}

const counts = { legacy: 0, redirected: 0, known_404: 0, failures: 0 };
let index = 0;
async function auditUrls() {
  while (index < urls.length) {
    const [url, expectedMissing] = urls[index++];
    const result = await audit(url, expectedMissing).catch((error) => ({
      url,
      issue: error.message,
    }));
    console.log(JSON.stringify(result));
    counts[result.outcome ?? "failures"] += 1;
    await setTimeout(200);
  }
}

await Promise.all([auditUrls(), auditUrls()]);
console.error(JSON.stringify({ total: urls.length, ...counts }));
process.exitCode = counts.failures === 0 ? 0 : 1;
