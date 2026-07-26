import type { Paginated, Ticket } from '@/types/domain';
import { apiRequest } from './client';
import { unwrapResults } from './types';

export async function listTickets(): Promise<Ticket[]> {
  return unwrapResults(await apiRequest<Paginated<Ticket>>('/tickets/'));
}

export function getTicket(id: string): Promise<Ticket> {
  return apiRequest(`/tickets/${id}/`);
}

export function createTicket(subject: string, body: string): Promise<Ticket> {
  return apiRequest('/tickets/', { method: 'POST', body: { subject, body } });
}

export function addTicketMessage(id: string, body: string): Promise<Ticket> {
  return apiRequest(`/tickets/${id}/message/`, { method: 'POST', body: { body } });
}

export function closeTicket(id: string): Promise<Ticket> {
  return apiRequest(`/tickets/${id}/close/`, { method: 'POST' });
}
