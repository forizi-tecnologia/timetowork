import { afterEach, describe, expect, it, vi } from 'vitest';
import { enUS } from '@/locales/en-US';
import { ptBR } from '@/locales/pt-BR';
import type { AdminErrorLogDto } from '@/types/admin';
import {
  downloadTextFile,
  formatErrorLogAsJson,
  formatErrorLogAsMarkdown,
} from '../errorLogExport';

const SAMPLE_LOG: AdminErrorLogDto = {
  id: 'log-12345678-abcd',
  userId: 'user-1',
  userEmail: 'dev@forizi.com.br',
  method: 'POST',
  path: '/api/sessions/2026-12-10',
  statusCode: 500,
  errorCode: 'INTERNAL_SERVER_ERROR',
  message: 'Unexpected database connection timeout',
  stackTrace: 'Error: Timeout\n    at SessionService.save (session.service.ts:42:11)',
  requestContext: {
    params: { workDate: '2026-12-10' },
    body: { eventKey: 'start' },
  },
  createdAt: '2026-12-10T12:34:56.789Z',
};

describe('errorLogExport', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('should format a complete Markdown diagnostic report when all fields are present', () => {
    const markdown = formatErrorLogAsMarkdown(SAMPLE_LOG, enUS.admin.logs.export);

    expect(markdown).toContain('# Error Diagnostic Report');
    expect(markdown).toContain('`log-12345678-abcd`');
    expect(markdown).toContain('2026-12-10T12:34:56.789Z');
    expect(markdown).toContain('dev@forizi.com.br');
    expect(markdown).toContain('user-1');
    expect(markdown).toContain('`POST /api/sessions/2026-12-10`');
    expect(markdown).toContain('500');
    expect(markdown).toContain('INTERNAL_SERVER_ERROR');
    expect(markdown).toContain('Unexpected database connection timeout');
    expect(markdown).toContain('## Request Context');
    expect(markdown).toContain('```json');
    expect(markdown).toContain('"workDate": "2026-12-10"');
    expect(markdown).toContain('## Stack Trace');
    expect(markdown).toContain('```text');
    expect(markdown).toContain('SessionService.save');
  });

  it('should render anonymous and none fallbacks and omit optional sections when null', () => {
    const minimalLog: AdminErrorLogDto = {
      ...SAMPLE_LOG,
      userId: null,
      userEmail: null,
      errorCode: null,
      stackTrace: null,
      requestContext: null,
    };

    const markdown = formatErrorLogAsMarkdown(minimalLog, ptBR.admin.logs.export);

    expect(markdown).toContain('# Relatório de Diagnóstico de Erro');
    expect(markdown).toContain('Anônimo');
    expect(markdown).toContain('Nenhum');
    expect(markdown).not.toContain('## Contexto da Requisição');
    expect(markdown).not.toContain('## Stack Trace');
  });

  it('should format an error log as 2-space indented JSON', () => {
    const json = formatErrorLogAsJson(SAMPLE_LOG);
    const parsed = JSON.parse(json) as AdminErrorLogDto;

    expect(json).toContain('\n  "id": "log-12345678-abcd"');
    expect(parsed).toEqual(SAMPLE_LOG);
  });

  it('should create a Blob download link, click it, and revoke the object URL', () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:mock-url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    downloadTextFile('error-log-log12345.md', '# Report', 'text/markdown;charset=utf-8');

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blobArg = createObjectURL.mock.calls[0][0] as Blob;
    expect(blobArg).toBeInstanceOf(Blob);
    expect(blobArg.type).toBe('text/markdown;charset=utf-8');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
  });
});
