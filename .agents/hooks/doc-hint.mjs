import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const SOURCE_FILE = /\.(ts|tsx)$/;
const IGNORED_FILE = /\.d\.ts$|node_modules|prisma\/migrations/;
const FLOW_DOC = /flow-[^/]+\.md$/;

const FEATURE_SIGNATURES = [
  has => has(/\.controller\.ts$/) && has(/\.service\.ts$/),
  has => has(/Page\.tsx$/) && has(/Service\.ts$/),
  has => has(/\.repository\.ts$/) && has(/\.service\.ts$/),
];

const HINT_MAX_FILES = 8;

function readPayload() {
  try {
    const raw = readFileSync(0, "utf8").trim();
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function respond(output) {
  process.stdout.write(`${JSON.stringify(output)}\n`);
}

function readFileSafe(path) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
}

function untrackedFiles(directory) {
  try {
    const output = execSync("git ls-files --others --exclude-standard", {
      cwd: directory,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });

    return output.split("\n").filter(Boolean);
  } catch {
    return [];
  }
}

function buildHint(allUntracked) {
  if (allUntracked.some(file => FLOW_DOC.test(file)))
    return undefined;

  const files = allUntracked.filter(file => SOURCE_FILE.test(file) && !IGNORED_FILE.test(file));

  if (files.length < 2)
    return undefined;

  const has = pattern => files.some(file => pattern.test(file));

  if (!FEATURE_SIGNATURES.some(matches => matches(has)))
    return undefined;

  const list = files.slice(0, HINT_MAX_FILES).map(file => `  ${file}`).join("\n");

  return [
    `DOC-HINT: new feature files detected (${files.length} files):`,
    list,
    "Consider documenting or updating .agents/ecosystem/flow-*.md and .agents/rules/timetowork-ecosystem.md if domain rules or flows changed.",
  ].join("\n");
}

function stateFilePath(conversationId) {
  const safeId = String(conversationId || "default").replace(/[^a-zA-Z0-9_-]/g, "_");
  return join(tmpdir(), `agy-timetowork-doc-hint-${safeId}.txt`);
}

function main() {
  const payload = readPayload();

  if (payload.terminationReason && payload.terminationReason !== "NO_TOOL_CALL") {
    respond({ decision: "allow" });
    return;
  }

  if (payload.continuationActive) {
    respond({ decision: "allow" });
    return;
  }

  const directory = payload.cwd || payload.workspacePaths?.[0] || dirname(process.cwd());
  const hint = buildHint(untrackedFiles(directory));

  if (!hint) {
    respond({ decision: "allow" });
    return;
  }

  const stateFile = stateFilePath(payload.conversationId);

  if (readFileSafe(stateFile) === hint) {
    respond({ decision: "allow" });
    return;
  }

  try {
    writeFileSync(stateFile, hint, "utf8");
  } catch {
    // ignore cache write failure
  }

  respond({ decision: "continue", reason: hint });
}

main();
