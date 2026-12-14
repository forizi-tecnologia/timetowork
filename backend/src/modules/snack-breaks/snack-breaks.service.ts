import { Prisma, SnackBreakMode, SnackPeriod, type TimeOffEntry } from '@prisma/client';
import {
  type ITransactionManager,
  PrismaTransactionManager,
} from '../../shared/database/transaction';
import { ConflictError, NotFoundError, ValidationError } from '../../shared/errors/AppError';
import {
  TIME_OFF_REASON_MAX_LENGTH,
  formatWorkDate,
  parseRequiredTimestamp,
  parseWorkDate,
} from '../../shared/utils/workTimeRules';
import { AuditLogRepository, type IAuditLogRepository } from '../audit/audit.repository';
import type { IWorkScheduleRepository } from '../schedules/schedules.repository';
import type { IWorkSessionRepository } from '../sessions/sessions.repository';
import {
  toSnackBreakEntryDto,
  toTimeOffEntryDto,
} from '../sessions/sessions.types';
import type {
  DelayTimeOffInput,
  ISnackBreakRepository,
  SnackBreakWithRelations,
} from './snack-breaks.repository';
import type {
  SnackBreakMutationResponse,
  StartSnackBreakRequest,
  StartSnackBreakResponse,
  StopSnackBreakRequest,
  UpdateSnackBreakRequest,
} from './snack-breaks.types';

const DEFAULT_SNACK_BREAK_MODE = SnackBreakMode.TWO_PERIODS;
const DEFAULT_SNACK_BREAK_MINUTES = 15;
const DEFAULT_DELAY_REASON = 'Snack break delay';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeDelayReason(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;

  if (typeof raw !== 'string')
    throw new ValidationError('Time off reason must be text.', 'TIME_OFF_INVALID_REASON');

  const trimmed = raw.trim();

  if (trimmed.length === 0) return null;

  if (trimmed.length > TIME_OFF_REASON_MAX_LENGTH)
    throw new ValidationError(
      `Time off reason must be at most ${TIME_OFF_REASON_MAX_LENGTH} characters.`,
      'TIME_OFF_REASON_TOO_LONG',
    );

  return trimmed;
}

function buildDelayTimeOffInput(
  workSessionId: string,
  userId: string,
  period: SnackPeriod,
  startTime: Date,
  endTime: Date,
  snackBreakMinutes: number,
  reason: string,
  session: SnackBreakWithRelations['workSession'],
  excludedSnackBreakId?: string,
): DelayTimeOffInput | null {
  const allowanceMs = snackBreakMinutes * 60_000;
  const elapsedMs = endTime.getTime() - startTime.getTime();

  if (elapsedMs <= allowanceMs) return null;

  const excessMinutes = Math.max(1, Math.ceil((elapsedMs - allowanceMs) / 60_000));
  const delayStart = new Date(startTime.getTime() + allowanceMs);
  const rawDelayEndMs = delayStart.getTime() + excessMinutes * 60_000;

  let maxBoundMs = Infinity;

  if (period === SnackPeriod.MORNING && session.lunchTime)
    maxBoundMs = Math.min(maxBoundMs, session.lunchTime.getTime());

  if (session.endTime)
    maxBoundMs = Math.min(maxBoundMs, session.endTime.getTime());

  for (const entry of session.timeOffs) {
    if (excludedSnackBreakId && entry.snackBreakEntryId === excludedSnackBreakId) continue;

    if (entry.startTime.getTime() >= endTime.getTime())
      maxBoundMs = Math.min(maxBoundMs, entry.startTime.getTime());
  }

  const boundedDelayEndMs = Math.max(
    endTime.getTime(),
    Math.min(rawDelayEndMs, maxBoundMs),
  );
  const delayEnd = new Date(boundedDelayEndMs);

  assertWithinPeriodBounds(period, delayStart, delayEnd, session);
  assertNoTimeOffOverlap(delayStart, delayEnd, session.timeOffs, excludedSnackBreakId);

  return {
    workSessionId,
    userId,
    startTime: delayStart,
    endTime: delayEnd,
    reason,
  };
}

function assertNoTimeOffOverlap(
  startTime: Date,
  endTime: Date,
  timeOffs: TimeOffEntry[],
  excludedSnackBreakId?: string,
): void {
  const startMs = startTime.getTime();
  const endMs = endTime.getTime();

  for (const entry of timeOffs) {
    if (excludedSnackBreakId && entry.snackBreakEntryId === excludedSnackBreakId) continue;

    if (startMs < entry.endTime.getTime() && endMs > entry.startTime.getTime())
      throw new ValidationError(
        'Snack break cannot overlap with an existing time off entry.',
        'SNACK_OVERLAP_TIME_OFF',
      );
  }
}

function assertWithinPeriodBounds(
  period: SnackPeriod,
  startTime: Date,
  endTime: Date,
  session: SnackBreakWithRelations['workSession'],
): void {
  const periodStart = period === SnackPeriod.AFTERNOON ? session.returnTime : session.startTime;

  if (!periodStart)
    throw new ValidationError(
      'Snack break period start time is not registered.',
      'SNACK_OUT_OF_PERIOD_BOUNDS',
    );

  if (startTime.getTime() < periodStart.getTime()) {
    if (period === SnackPeriod.AFTERNOON)
      throw new ValidationError(
        'Afternoon snack break must start after lunch return.',
        'SNACK_AFTERNOON_AFTER_RETURN',
      );

    throw new ValidationError(
      'Snack break must start after workday start time.',
      'SNACK_AFTER_WORK_START',
    );
  }

  if (period === SnackPeriod.MORNING && session.lunchTime) {
    if (endTime.getTime() > session.lunchTime.getTime())
      throw new ValidationError(
        'Morning snack break must finish before lunch time.',
        'SNACK_MORNING_BEFORE_LUNCH',
      );
  }

  if (session.endTime && endTime.getTime() > session.endTime.getTime())
    throw new ValidationError(
      'Snack break must finish before workday end time.',
      'SNACK_BEFORE_WORK_END',
    );
}

function getDatePartsInTimeZone(
  date: Date,
  timeZone: string,
): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find(part => part.type === type)?.value ?? '0');

  return {
    year: lookup('year'),
    month: lookup('month'),
    day: lookup('day'),
    hour: lookup('hour') % 24,
    minute: lookup('minute'),
    second: lookup('second'),
  };
}

function getTimeZoneOffsetMs(utcGuessMs: number, timeZone: string): number {
  const local = getDatePartsInTimeZone(new Date(utcGuessMs), timeZone);
  const asUtcMs = Date.UTC(
    local.year,
    local.month - 1,
    local.day,
    local.hour,
    local.minute,
    local.second,
    0,
  );
  return asUtcMs - utcGuessMs;
}

function anchorTimestampToWorkDate(
  referenceNow: Date,
  workDate: Date,
  timeZone: string,
): Date {
  const targetYmd = formatWorkDate(workDate);

  try {
    const localNow = getDatePartsInTimeZone(referenceNow, timeZone);
    const localYmd = `${String(localNow.year).padStart(4, '0')}-${String(localNow.month).padStart(2, '0')}-${String(localNow.day).padStart(2, '0')}`;

    if (localYmd === targetYmd) return referenceNow;

    const [year, month, day] = targetYmd.split('-').map(Number);
    const utcGuess = Date.UTC(year, month - 1, day, localNow.hour, localNow.minute, localNow.second, 0);
    const offsetFirst = getTimeZoneOffsetMs(utcGuess, timeZone);
    const candidate = utcGuess - offsetFirst;
    const offsetSecond = getTimeZoneOffsetMs(candidate, timeZone);

    return new Date(utcGuess - offsetSecond);
  } catch {
    return referenceNow;
  }
}

function resolveStartPeriod(
  session: SnackBreakWithRelations['workSession'],
  startTime: Date,
): SnackPeriod {
  if (session.returnTime !== null && startTime.getTime() >= session.returnTime.getTime())
    return SnackPeriod.AFTERNOON;

  if (session.lunchTime !== null && startTime.getTime() < session.lunchTime.getTime())
    return SnackPeriod.MORNING;

  return session.returnTime !== null ? SnackPeriod.AFTERNOON : SnackPeriod.MORNING;
}

function resolveUpdatedPeriod(
  session: SnackBreakWithRelations['workSession'],
  startTime: Date,
  endTime: Date,
  fallbackPeriod: SnackPeriod,
): SnackPeriod {
  if (
    session.startTime &&
    startTime.getTime() >= session.startTime.getTime() &&
    (!session.lunchTime || endTime.getTime() <= session.lunchTime.getTime())
  )
    return SnackPeriod.MORNING;

  if (
    session.returnTime &&
    startTime.getTime() >= session.returnTime.getTime() &&
    (!session.endTime || endTime.getTime() <= session.endTime.getTime())
  )
    return SnackPeriod.AFTERNOON;

  return fallbackPeriod;
}

function toAuditSnackSnapshot(
  entry: SnackBreakWithRelations | ReturnType<typeof toSnackBreakEntryDto>,
  generatedTimeOff: TimeOffEntry | null,
): Record<string, unknown> {
  const snackDto = 'workSession' in entry ? toSnackBreakEntryDto(entry) : entry;

  return {
    ...snackDto,
    generatedTimeOff: generatedTimeOff ? toTimeOffEntryDto(generatedTimeOff) : null,
  };
}

export class SnackBreakService {
  constructor(
    private readonly snackBreakRepository: ISnackBreakRepository,
    private readonly sessionRepository: IWorkSessionRepository,
    private readonly scheduleRepository: IWorkScheduleRepository,
    private readonly auditLogRepository: IAuditLogRepository = new AuditLogRepository(),
    private readonly transactionManager: ITransactionManager = new PrismaTransactionManager(),
  ) {}

  async start(
    userId: string,
    rawDate: string,
    payload: StartSnackBreakRequest,
  ): Promise<StartSnackBreakResponse> {
    const workDate = parseWorkDate(rawDate);
    const schedule = await this.scheduleRepository.findByUserId(userId);
    const snackBreakMode = schedule?.snackBreakMode ?? DEFAULT_SNACK_BREAK_MODE;
    const timezone = schedule?.timezone ?? 'UTC';

    const created = await this.transactionManager.run(async tx => {
      const session = tx
        ? await this.sessionRepository.findByUserAndDate(userId, workDate, tx)
        : await this.sessionRepository.findByUserAndDate(userId, workDate);

      if (!session || !session.startTime)
        throw new ValidationError(
          'Register your workday start time before starting a snack break.',
          'SNACK_WORK_START_REQUIRED',
        );

      if (session.endTime !== null)
        throw new ValidationError(
          'Cannot start a snack break after workday end time.',
          'SNACK_AFTER_WORK_END',
        );

      if (session.lunchTime !== null && session.returnTime === null)
        throw new ValidationError(
          'Cannot start a snack break during lunch break.',
          'SNACK_DURING_LUNCH',
        );

      const existingSnacks = session.snackBreaks ?? [];

      if (existingSnacks.some(entry => entry.endTime === null))
        throw new ConflictError(
          'An active snack break is already in progress.',
          'SNACK_ALREADY_ACTIVE',
        );

      const startTime =
        payload.startTime !== undefined
          ? parseRequiredTimestamp(payload.startTime, 'Snack break start time', session.workDate)
          : anchorTimestampToWorkDate(new Date(), session.workDate, timezone);
      const period = resolveStartPeriod(session, startTime);

      if (snackBreakMode === SnackBreakMode.SINGLE_PERIOD && existingSnacks.length > 0)
        throw new ConflictError(
          'Only one snack break per day is allowed for your schedule.',
          'SNACK_SINGLE_PERIOD_LIMIT',
        );

      if (
        snackBreakMode === SnackBreakMode.TWO_PERIODS &&
        existingSnacks.some(entry => entry.period === period)
      )
        throw new ConflictError(
          `A snack break for the ${period.toLowerCase()} period has already been used.`,
          'SNACK_PERIOD_ALREADY_USED',
        );

      const periodStart =
        period === SnackPeriod.AFTERNOON ? session.returnTime : session.startTime;

      if (!periodStart || startTime.getTime() < periodStart.getTime())
        throw new ValidationError(
          period === SnackPeriod.AFTERNOON
            ? 'Afternoon snack break must start after lunch return.'
            : 'Snack break must start after workday start time.',
          period === SnackPeriod.AFTERNOON
            ? 'SNACK_AFTERNOON_AFTER_RETURN'
            : 'SNACK_AFTER_WORK_START',
        );

      const startMs = startTime.getTime();

      for (const entry of session.timeOffs) {
        if (startMs >= entry.startTime.getTime() && startMs < entry.endTime.getTime())
          throw new ValidationError(
            'Snack break cannot overlap with an existing time off entry.',
            'SNACK_OVERLAP_TIME_OFF',
          );
      }

      try {
        const createData = {
          workSessionId: session.id,
          userId,
          period,
          startTime,
        };

        return tx
          ? await this.snackBreakRepository.create(createData, tx)
          : await this.snackBreakRepository.create(createData);
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
          throw new ConflictError(
            `A snack break for the ${period.toLowerCase()} period has already been used.`,
            'SNACK_PERIOD_ALREADY_USED',
          );

        throw error;
      }
    });

    return {
      snackBreak: toSnackBreakEntryDto(created),
    };
  }

  async stop(
    userId: string,
    rawDate: string,
    snackId: string,
    payload: StopSnackBreakRequest,
  ): Promise<SnackBreakMutationResponse> {
    const workDate = parseWorkDate(rawDate);

    if (!UUID_PATTERN.test(snackId))
      throw new NotFoundError('Snack break entry not found.', 'SNACK_BREAK_NOT_FOUND');

    const schedule = await this.scheduleRepository.findByUserId(userId);
    const snackBreakMinutes = schedule?.snackBreakMinutes ?? DEFAULT_SNACK_BREAK_MINUTES;
    const timezone = schedule?.timezone ?? 'UTC';

    return this.transactionManager.run(async tx => {
      const existing = tx
        ? await this.snackBreakRepository.findByIdForUser(snackId, userId, tx)
        : await this.snackBreakRepository.findByIdForUser(snackId, userId);

      if (!existing || formatWorkDate(existing.workSession.workDate) !== formatWorkDate(workDate))
        throw new NotFoundError('Snack break entry not found.', 'SNACK_BREAK_NOT_FOUND');

      if (existing.endTime !== null)
        throw new ValidationError('Snack break is not active.', 'SNACK_NOT_ACTIVE');

      const rawStopTime = payload.stopTime !== undefined ? payload.stopTime : payload.endTime;
      const stopTime =
        rawStopTime !== undefined
          ? parseRequiredTimestamp(
              rawStopTime,
              'Snack break stop time',
              existing.workSession.workDate,
            )
          : anchorTimestampToWorkDate(new Date(), existing.workSession.workDate, timezone);

      if (stopTime.getTime() < existing.startTime.getTime())
        throw new ValidationError(
          'Snack break stop time cannot be earlier than start time.',
          'SNACK_INVALID_RANGE',
        );

      assertWithinPeriodBounds(existing.period, existing.startTime, stopTime, existing.workSession);
      assertNoTimeOffOverlap(
        existing.startTime,
        stopTime,
        existing.workSession.timeOffs,
        existing.id,
      );

      const normalizedDelayReason = normalizeDelayReason(
        payload.reason !== undefined ? payload.reason : payload.delayReason,
      );
      const delayTimeOff = buildDelayTimeOffInput(
        existing.workSessionId,
        userId,
        existing.period,
        existing.startTime,
        stopTime,
        snackBreakMinutes,
        normalizedDelayReason ?? DEFAULT_DELAY_REASON,
        existing.workSession,
        existing.id,
      );

      const result = tx
        ? await this.snackBreakRepository.stopWithOptionalDelay(
            existing.id,
            userId,
            stopTime,
            delayTimeOff,
            tx,
          )
        : await this.snackBreakRepository.stopWithOptionalDelay(
            existing.id,
            userId,
            stopTime,
            delayTimeOff,
          );

      if (!result)
        throw new ValidationError('Snack break is not active.', 'SNACK_NOT_ACTIVE');

      return {
        snackBreak: toSnackBreakEntryDto(result.snackBreak),
        generatedTimeOff: result.generatedTimeOff
          ? toTimeOffEntryDto(result.generatedTimeOff)
          : null,
      };
    });
  }

  async update(
    userId: string,
    snackId: string,
    payload: UpdateSnackBreakRequest,
  ): Promise<SnackBreakMutationResponse> {
    if (!UUID_PATTERN.test(snackId))
      throw new NotFoundError('Snack break entry not found.', 'SNACK_BREAK_NOT_FOUND');

    const schedule = await this.scheduleRepository.findByUserId(userId);
    const snackBreakMode = schedule?.snackBreakMode ?? DEFAULT_SNACK_BREAK_MODE;
    const snackBreakMinutes = schedule?.snackBreakMinutes ?? DEFAULT_SNACK_BREAK_MINUTES;

    return this.transactionManager.run(async tx => {
      const existing = tx
        ? await this.snackBreakRepository.findByIdForUser(snackId, userId, tx)
        : await this.snackBreakRepository.findByIdForUser(snackId, userId);

      if (!existing)
        throw new NotFoundError('Snack break entry not found.', 'SNACK_BREAK_NOT_FOUND');

      const startTime =
        payload.startTime !== undefined
          ? parseRequiredTimestamp(
              payload.startTime,
              'Snack break start time',
              existing.workSession.workDate,
            )
          : existing.startTime;
      const endTime =
        payload.endTime !== undefined
          ? parseRequiredTimestamp(
              payload.endTime,
              'Snack break end time',
              existing.workSession.workDate,
            )
          : existing.endTime;

      if (!endTime)
        throw new ValidationError('Snack break end time is required.', 'SNACK_INVALID_RANGE');

      if (startTime.getTime() >= endTime.getTime())
        throw new ValidationError(
          'Snack break start time must be earlier than end time.',
          'SNACK_INVALID_RANGE',
        );

      const targetPeriod = resolveUpdatedPeriod(
        existing.workSession,
        startTime,
        endTime,
        existing.period,
      );

      if (targetPeriod !== existing.period && snackBreakMode === SnackBreakMode.TWO_PERIODS) {
        const sessionSnacks = tx
          ? await this.snackBreakRepository.findBySessionId(existing.workSessionId, userId, tx)
          : await this.snackBreakRepository.findBySessionId(existing.workSessionId, userId);

        if (sessionSnacks.some(entry => entry.id !== existing.id && entry.period === targetPeriod))
          throw new ConflictError(
            `A snack break for the ${targetPeriod.toLowerCase()} period has already been used.`,
            'SNACK_PERIOD_ALREADY_USED',
          );
      }

      assertWithinPeriodBounds(targetPeriod, startTime, endTime, existing.workSession);
      assertNoTimeOffOverlap(startTime, endTime, existing.workSession.timeOffs, existing.id);

      const rawReason = payload.reason !== undefined ? payload.reason : payload.delayReason;
      const reason =
        rawReason !== undefined
          ? normalizeDelayReason(rawReason) ?? DEFAULT_DELAY_REASON
          : existing.timeOffEntry?.reason ?? DEFAULT_DELAY_REASON;
      const delayTimeOff = buildDelayTimeOffInput(
        existing.workSessionId,
        userId,
        targetPeriod,
        startTime,
        endTime,
        snackBreakMinutes,
        reason,
        existing.workSession,
        existing.id,
      );

      let result;

      try {
        result = tx
          ? await this.snackBreakRepository.updateWithOptionalDelay(
              existing.id,
              userId,
              { period: targetPeriod, startTime, endTime },
              delayTimeOff,
              tx,
            )
          : await this.snackBreakRepository.updateWithOptionalDelay(
              existing.id,
              userId,
              { period: targetPeriod, startTime, endTime },
              delayTimeOff,
            );
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
          throw new ConflictError(
            `A snack break for the ${targetPeriod.toLowerCase()} period has already been used.`,
            'SNACK_PERIOD_ALREADY_USED',
          );

        throw error;
      }

      if (!result)
        throw new NotFoundError('Snack break entry not found.', 'SNACK_BREAK_NOT_FOUND');

      const snackBreakDto = toSnackBreakEntryDto(result.snackBreak);
      const auditData = {
        userId,
        entityType: 'SNACK_BREAK',
        entityId: existing.id,
        action: 'UPDATE',
        beforeData: toAuditSnackSnapshot(existing, existing.timeOffEntry),
        afterData: toAuditSnackSnapshot(snackBreakDto, result.generatedTimeOff),
      };

      if (tx) await this.auditLogRepository.create(auditData, tx);
      else await this.auditLogRepository.create(auditData);

      return {
        snackBreak: snackBreakDto,
        generatedTimeOff: result.generatedTimeOff
          ? toTimeOffEntryDto(result.generatedTimeOff)
          : null,
      };
    });
  }

  async remove(userId: string, snackId: string): Promise<void> {
    if (!UUID_PATTERN.test(snackId))
      throw new NotFoundError('Snack break entry not found.', 'SNACK_BREAK_NOT_FOUND');

    await this.transactionManager.run(async tx => {
      const existing = tx
        ? await this.snackBreakRepository.findByIdForUser(snackId, userId, tx)
        : await this.snackBreakRepository.findByIdForUser(snackId, userId);

      if (!existing)
        throw new NotFoundError('Snack break entry not found.', 'SNACK_BREAK_NOT_FOUND');

      if (tx) await this.snackBreakRepository.deleteWithLinkedTimeOff(existing.id, userId, tx);
      else await this.snackBreakRepository.deleteWithLinkedTimeOff(existing.id, userId);

      const auditData = {
        userId,
        entityType: 'SNACK_BREAK',
        entityId: existing.id,
        action: 'DELETE',
        beforeData: toAuditSnackSnapshot(existing, existing.timeOffEntry),
        afterData: null,
      };

      if (tx) await this.auditLogRepository.create(auditData, tx);
      else await this.auditLogRepository.create(auditData);
    });
  }
}
