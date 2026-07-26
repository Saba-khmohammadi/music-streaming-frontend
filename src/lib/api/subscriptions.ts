import type { CurrentSubscription, PaymentTransaction, SubscriptionPlan, SubscriptionTier } from '@/types/domain';
import { apiRequest } from './client';
import { unwrapResults } from './types';
import type { Paginated } from '@/types/domain';

export async function listPlans(): Promise<SubscriptionPlan[]> {
  return unwrapResults(await apiRequest<Paginated<SubscriptionPlan>>('/plans/'));
}

export function currentSubscription(): Promise<CurrentSubscription> {
  return apiRequest('/subscriptions/current/');
}

export function returnToBase(): Promise<void> {
  return apiRequest('/subscriptions/current/', { method: 'DELETE' });
}

export function updatePricing(prices: { silver?: number; gold?: number }): Promise<SubscriptionPlan[]> {
  return apiRequest('/plans/pricing/', { method: 'PATCH', body: prices });
}

export function checkout(plan: Exclude<SubscriptionTier, 'base'>, durationMonths: 1 | 3 | 6 | 12): Promise<{ transaction: PaymentTransaction; redirectUrl: string }> {
  return apiRequest('/payments/checkout/', { method: 'POST', body: { plan, durationMonths } });
}

export async function listPayments(): Promise<PaymentTransaction[]> {
  return unwrapResults(await apiRequest<Paginated<PaymentTransaction>>('/payments/'));
}

export function paymentStatus(id: string): Promise<PaymentTransaction> {
  return apiRequest(`/payments/${id}/`);
}
