import { readFileSync } from "node:fs";

const DANGEROUS_CHECKS = [
  {
    pattern: /git\s+(push\s+--force|push\s+-f|reset\s+--hard|clean\s+-f|branch\s+-D)/,
    message:
      "destructive git command blocked. Normal commits are only allowed when explicitly requested or in Stage 4 of pipeline.",
  },
  {
    pattern: /(rm\s+-rf|Remove-Item\s+-Recurse)\s+(\/|\\|\.\.)/,
    message: "recursive deletion on a critical path blocked. Ask the user for explicit authorization.",
  },
  {
    pattern: /prisma\s+migrate\s+reset\s+--force/,
    message: "destructive Prisma database reset blocked without explicit authorization.",
  },
];

function readPayload() {
  try {
    const raw = readFileSync(0, "utf8").trim();

    if (!raw)
      return {};

    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function respond(output) {
  process.stdout.write(`${JSON.stringify(output)}\n`);
}

const payload = readPayload();
const args = payload?.toolCall?.args ?? {};
const command = args.CommandLine ?? args.commandLine ?? args.command ?? "";

if (typeof command === "string" && command.length > 0) {
  for (const check of DANGEROUS_CHECKS) {
    if (check.pattern.test(command)) {
      respond({
        decision: "deny",
        reason: `BLOCKED: ${check.message}`,
      });
      process.exit(0);
    }
  }
}

respond({ decision: "allow" });
