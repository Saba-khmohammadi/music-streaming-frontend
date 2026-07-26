import type { AppNotification, Paginated } from '@/types/domain';
import { apiRequest } from './client';
import { unwrapResults } from './types';

export async function listNotifications(): Promise<AppNotification[]> {
  return unwrapResults(await apiRequest<Paginated<AppNotification>>('/notifications/'));
}

export function markRead(id: string): Promise<AppNotification> {
  return apiRequest(`/notifications/${id}/mark_read/`, { method: 'POST' });
}

export function markAllRead(): Promise<{ updated: number }> {
  return apiRequest('/notifications/mark_all_read/', { method: 'POST' });
}

export function deleteNotification(id: string): Promise<void> {
  return apiRequest(`/notifications/${id}/`, { method: 'DELETE' });
}
