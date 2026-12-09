import { NotFoundError, ValidationError } from '../../shared/errors/AppError';
import {
  parseRequiredTimestamp,
  parseWorkDate,
  validateTimeOffBounds,
} from '../../shared/utils/workTimeRules';
import type { IWorkSessionRepository } from '../sessions/sessions.repository';
import { toTimeOffEntryDto, type TimeOffEntryDto } from '../sessions/sessions.types';
import type { ITimeOffRepository } from './time-off.repository';
import type { CreateTimeOffRequest } from './time-off.types';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class TimeOffService {
  constructor(
    private readonly timeOffRepository: ITimeOffRepository,
    private readonly sessionRepository: IWorkSessionRepository,
  ) {}

  async create(
    userId: string,
    rawDate: string,
    payload: CreateTimeOffRequest,
  ): Promise<TimeOffEntryDto> {
    const workDate = parseWorkDate(rawDate);
    const startTime = parseRequiredTimestamp(payload.startTime, 'Time off start time');
    const endTime = parseRequiredTimestamp(payload.endTime, 'Time off end time');

    const session = await this.sessionRepository.findByUserAndDate(userId, workDate);
    if (!session || !session.startTime) {
      throw new ValidationError('Register your workday start time before adding time off.');
    }

    validateTimeOffBounds(
      { startTime, endTime },
      {
        startTime: session.startTime,
        lunchTime: session.lunchTime,
        returnTime: session.returnTime,
        endTime: session.endTime,
      },
      session.timeOffs,
    );

    const reason =
      typeof payload.reason === 'string' && payload.reason.trim().length > 0
        ? payload.reason.trim()
        : null;

    const created = await this.timeOffRepository.create({
      workSessionId: session.id,
      userId,
      startTime,
      endTime,
      reason,
    });

    return toTimeOffEntryDto(created);
  }

  async remove(userId: string, entryId: string): Promise<void> {
    if (!UUID_PATTERN.test(entryId)) {
      throw new NotFoundError('Time off entry not found.');
    }

    const existing = await this.timeOffRepository.findByIdForUser(entryId, userId);
    if (!existing) {
      throw new NotFoundError('Time off entry not found.');
    }

    await this.timeOffRepository.deleteById(existing.id);
  }
}
