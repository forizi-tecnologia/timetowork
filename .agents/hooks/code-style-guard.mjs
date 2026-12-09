import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const FRONTEND_FILE = /^frontend\/src\/.*\.(ts|tsx)$/;
const BACKEND_FILE = /^backend\/src\/.*\.ts$/;
const TEST_FILE = /\.(test|spec)\.(ts|tsx)$/;

const COMMON_RULES = [
  { re: /\/\/\s*TODO\b/i, msg: "TODO comment found — do not leave incomplete code" },
  { re: /(^|[^.\w])var\s+\w/, msg: "var declaration — use const or let" },
  { re: /\bconsole\.(log|debug|info)\s*\(/, msg: "console.log/debug/info — remove before delivery" },
];

const FE_RULES = [
  { re: /\.then\s*\(/, msg: ".then() chain — use async/await" },
  {
    re: /['"](Saved successfully\.?|Updated successfully\.?|Operation completed successfully\.?)['"]/i,
    msg: "generic success message — specify the affected entity or action",
  },
  {
    re: /dangerouslySetInnerHTML/,
    msg: "dangerouslySetInnerHTML — avoid raw HTML injection or audit with security-reviewer",
  },
];

const BE_RULES = [
  { re: /\$queryRawUnsafe|\$executeRawUnsafe/, msg: "unsafe raw SQL — use Prisma query builder or parameterized $queryRaw" },
];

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

function sh(command, cwd) {
  try {
    return execSync(command, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

function changedFiles(cwd) {
  const files = new Set();

  sh("git diff --name-only HEAD", cwd)
    .split("\n")
    .filter(Boolean)
    .forEach(file => files.add(file));

  sh("git ls-files --others --exclude-standard", cwd)
    .split("\n")
    .filter(Boolean)
    .forEach(file => files.add(file));

  return [...files];
}

function readFileSafe(path) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
}

function lineOf(content, index) {
  return content.slice(0, index).split("\n").length;
}

function scanRules(path, content, rules) {
  const violations = [];

  for (const { re, msg } of rules) {
    const match = re.exec(content);
    if (match)
      violations.push({ path, line: lineOf(content, match.index), msg });
  }

  return violations;
}

function stateFilePath(conversationId) {
  const safeId = String(conversationId || "default").replace(/[^a-zA-Z0-9_-]/g, "_");
  return join(tmpdir(), `agy-timetowork-style-guard-${safeId}.txt`);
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

  const cwd = payload.cwd || payload.workspacePaths?.[0] || dirname(process.cwd());
  const files = changedFiles(cwd);
  const frontend = files.filter(file => FRONTEND_FILE.test(file) && !TEST_FILE.test(file));
  const backend = files.filter(file => BACKEND_FILE.test(file) && !TEST_FILE.test(file));

  if (frontend.length === 0 && backend.length === 0) {
    respond({ decision: "allow" });
    return;
  }

  const violations = [
    ...frontend.flatMap(file =>
      scanRules(file, readFileSafe(join(cwd, file)), [...COMMON_RULES, ...FE_RULES])),
    ...backend.flatMap(file =>
      scanRules(file, readFileSafe(join(cwd, file)), [...COMMON_RULES, ...BE_RULES])),
  ];

  if (violations.length === 0) {
    respond({ decision: "allow" });
    return;
  }

  const reason = [
    "CODE-STYLE GUARD: style violations found in modified files:",
    ...violations.map(v => `  - ${v.path}:${v.line} — ${v.msg}`),
    "Fix silently following code-style-frontend / code-style-backend.",
  ].join("\n");

  const stateFile = stateFilePath(payload.conversationId);

  if (readFileSafe(stateFile) === reason) {
    respond({ decision: "allow" });
    return;
  }

  try {
    writeFileSync(stateFile, reason, "utf8");
  } catch {
    // ignore cache write failure
  }

  respond({ decision: "continue", reason });
}

main();
