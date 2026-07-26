import type { Paginated } from '@/types/domain';

export type ApiList<T> = Paginated<T> | T[];

export const unwrapResults = <T>(value: ApiList<T>): T[] => Array.isArray(value) ? value : value.results;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
