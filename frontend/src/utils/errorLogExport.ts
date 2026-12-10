import type { TranslationSchema } from '@/locales/types';
import type { AdminErrorLogDto } from '@/types/admin';

function sanitizeFencedBlock(content: string): string {
  return content.replace(/```/g, '\\`\\`\\`');
}

export function formatErrorLogAsMarkdown(
  log: AdminErrorLogDto,
  labels: TranslationSchema['admin']['logs']['export'],
): string {
  const loginDisplay = log.userEmail ?? labels.anonymousValue;
  const userIdDisplay = log.userId ?? labels.noneValue;
  const errorCodeDisplay = log.errorCode ?? labels.noneValue;

  const lines: string[] = [
    `# ${labels.title}`,
    '',
    `- **ID:** \`${log.id}\``,
    `- **${labels.timestampLabel}:** ${log.createdAt}`,
    `- **${labels.loginLabel}:** ${loginDisplay}`,
    `- **${labels.userIdLabel}:** ${userIdDisplay}`,
    `- **${labels.endpointLabel}:** \`${log.method} ${log.path}\``,
    `- **${labels.statusCodeLabel}:** ${log.statusCode}`,
    `- **${labels.errorCodeLabel}:** ${errorCodeDisplay}`,
    '',
    `## ${labels.messageLabel}`,
    '',
    log.message,
  ];

  if (log.requestContext !== null && Object.keys(log.requestContext).length > 0)
    lines.push(
      '',
      `## ${labels.requestContextLabel}`,
      '',
      '```json',
      sanitizeFencedBlock(JSON.stringify(log.requestContext, null, 2)),
      '```',
    );

  if (log.stackTrace)
    lines.push(
      '',
      `## ${labels.stackTraceLabel}`,
      '',
      '```text',
      sanitizeFencedBlock(log.stackTrace),
      '```',
    );

  return `${lines.join('\n')}\n`;
}

export function formatErrorLogAsJson(log: AdminErrorLogDto): string {
  return `${JSON.stringify(log, null, 2)}\n`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);

  try {
    link.click();
  } finally {
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  }
}
