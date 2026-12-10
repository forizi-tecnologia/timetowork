export type ErrorParams = Record<string, string | number>;

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly params?: ErrorParams;

  constructor(message: string, statusCode: number, code: string, params?: ErrorParams) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.params = params;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, code = 'VALIDATION_ERROR', params?: ErrorParams) {
    super(message, 400, code, params);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required.', code = 'UNAUTHORIZED', params?: ErrorParams) {
    super(message, 401, code, params);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Access forbidden.', code = 'FORBIDDEN', params?: ErrorParams) {
    super(message, 403, code, params);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found.', code = 'NOT_FOUND', params?: ErrorParams) {
    super(message, 404, code, params);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, code = 'CONFLICT', params?: ErrorParams) {
    super(message, 409, code, params);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(
    message = 'Too many requests. Please try again later.',
    code = 'RATE_LIMIT_EXCEEDED',
    params?: ErrorParams,
  ) {
    super(message, 429, code, params);
  }
}
