import { NotFoundError, ValidationError } from '../../shared/errors/AppError';
import { parseWorkDate } from '../../shared/utils/workTimeRules';
import { validateDeleteAccountInput } from '../auth/auth.validation';
import type { IAdminRepository } from './admin.repository';
import {
  toAdminErrorLogDto,
  toAdminUserDto,
  type AdminErrorLogDto,
  type AdminUserDto,
  type ListErrorLogsQuery,
} from './admin.types';
import {
  DEFAULT_ERROR_LOG_LIMIT,
  MAX_ERROR_LOG_LIMIT,
  type IErrorLogRepository,
} from './errorLog.repository';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIN_ERROR_LOG_LIMIT = 1;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

function parseLogLimit(raw: unknown): number {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_ERROR_LOG_LIMIT;

  const parsed = Number(raw);

  if (!Number.isFinite(parsed))
    throw new ValidationError('Limit must be a valid number.', 'ADMIN_INVALID_LOG_LIMIT');

  return Math.min(Math.max(Math.trunc(parsed), MIN_ERROR_LOG_LIMIT), MAX_ERROR_LOG_LIMIT);
}

function parseIsoTimestamp(raw: unknown, fieldName: string): Date | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;

  if (typeof raw !== 'string')
    throw new ValidationError(`Invalid ${fieldName} timestamp.`, 'ADMIN_INVALID_LOG_DATE');

  const parsed = new Date(raw.trim());

  if (Number.isNaN(parsed.getTime()))
    throw new ValidationError(`Invalid ${fieldName} timestamp.`, 'ADMIN_INVALID_LOG_DATE');

  return parsed;
}

export class AdminService {
  constructor(
    private readonly adminRepository: IAdminRepository,
    private readonly errorLogRepository: IErrorLogRepository,
  ) {}

  async listUsers(): Promise<AdminUserDto[]> {
    const users = await this.adminRepository.findAllUsers();
    return users.map(toAdminUserDto);
  }

  async deleteUser(
    actorUserId: string,
    targetUserId: string,
    payload: unknown,
  ): Promise<void> {
    if (!UUID_PATTERN.test(targetUserId))
      throw new ValidationError('User ID must be a valid UUID.', 'ADMIN_INVALID_USER_ID');

    const normalizedTargetUserId = targetUserId.toLowerCase();

    if (normalizedTargetUserId === actorUserId.toLowerCase())
      throw new ValidationError(
        'You cannot delete your own admin account here.',
        'ADMIN_CANNOT_DELETE_SELF',
      );

    validateDeleteAccountInput(payload ?? {});

    const deleted = await this.adminRepository.deleteUserById(normalizedTargetUserId);

    if (!deleted)
      throw new NotFoundError('User not found.', 'ADMIN_USER_NOT_FOUND');
  }

  async listErrorLogs(query: ListErrorLogsQuery): Promise<AdminErrorLogDto[]> {
    const limit = parseLogLimit(query.limit);
    let from = parseIsoTimestamp(query.from, 'from');
    let to = parseIsoTimestamp(query.to, 'to');

    if (!from && !to && query.date !== undefined && query.date !== null && query.date !== '') {
      if (typeof query.date !== 'string')
        throw new ValidationError('Date filter must be formatted as YYYY-MM-DD.', 'ADMIN_INVALID_LOG_DATE');

      const dayStart = parseWorkDate(query.date.trim());
      from = dayStart;
      to = new Date(dayStart.getTime() + MILLISECONDS_PER_DAY - 1);
    }

    if (from && to && from.getTime() > to.getTime())
      throw new ValidationError(
        'Start date must be earlier than or equal to end date.',
        'ADMIN_INVALID_LOG_DATE',
      );

    const logs = await this.errorLogRepository.findMany({ from, to, limit });
    return logs.map(toAdminErrorLogDto);
  }
}
