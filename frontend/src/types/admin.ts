export interface AdminUserDto {
  id: string;
  name: string;
  email: string;
  rules: number;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AdminUsersResponse {
  users: AdminUserDto[];
}

export interface AdminErrorLogDto {
  id: string;
  userId: string | null;
  userEmail: string | null;
  method: string;
  path: string;
  statusCode: number;
  errorCode: string | null;
  message: string;
  stackTrace: string | null;
  requestContext: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminErrorLogsResponse {
  logs: AdminErrorLogDto[];
}

export interface ErrorLogFilterParams {
  date?: string;
  from?: string;
  to?: string;
}
