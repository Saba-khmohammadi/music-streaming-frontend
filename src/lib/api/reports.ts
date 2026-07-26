import type { AdminReport, ArtistReport, AuditRow, Paginated, SupportReport } from '@/types/domain';
import { apiRequest } from './client';
import { unwrapResults } from './types';

export function getArtistReport(month?: string): Promise<ArtistReport> {
  return apiRequest(`/reports/artist/${month ? `?month=${encodeURIComponent(month)}` : ''}`);
}

export function getSupportReport(): Promise<SupportReport> {
  return apiRequest('/reports/support/');
}

export function getAdminReport(month?: string): Promise<AdminReport> {
  return apiRequest(`/reports/admin/${month ? `?month=${encodeURIComponent(month)}` : ''}`);
}

export async function listPayouts(): Promise<AuditRow[]> {
  return unwrapResults(await apiRequest<Paginated<AuditRow>>('/payouts/'));
}

export function markPayoutPaid(id: string): Promise<AuditRow> {
  return apiRequest(`/payouts/${id}/mark_paid/`, { method: 'POST' });
}
