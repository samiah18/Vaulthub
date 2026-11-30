import { apiClient } from './client';
import {
  PaymentTransaction,
  StorageSummary,
  StudentUser,
  SubscriptionPlan,
  SubscriptionPlanCode,
} from '../types';

export interface PlansResponse {
  plans: SubscriptionPlan[];
  xenditConfigured: boolean;
  mode: 'live' | 'test';
}

export interface CheckoutResponse {
  transaction: PaymentTransaction;
  checkoutUrl: string;
}

export interface VerifyPaymentResponse {
  verified: boolean;
  status: string;
  upgraded?: boolean;
  alreadyConfirmed?: boolean;
  detail?: string;
  transaction: PaymentTransaction;
  user?: StudentUser;
}

export const subscriptionsApi = {
  async getPlans(): Promise<PlansResponse> {
    return apiClient.get<PlansResponse>('/subscriptions/plans/');
  },

  async getStorageSummary(): Promise<StorageSummary> {
    return apiClient.get<StorageSummary>('/storage/summary/');
  },

  async getTransactions(): Promise<PaymentTransaction[]> {
    return apiClient.get<PaymentTransaction[]>('/payments/transactions/');
  },

  async createCheckout(planCode: SubscriptionPlanCode): Promise<CheckoutResponse> {
    return apiClient.post<CheckoutResponse>('/payments/checkout/', { planCode });
  },

  async verifyPayment(referenceNumber: string): Promise<VerifyPaymentResponse> {
    return apiClient.post<VerifyPaymentResponse>('/payments/verify/', {
      referenceNumber,
    });
  },

  async cancelPayment(referenceNumber: string): Promise<{ status: string }> {
    return apiClient.post<{ status: string }>('/payments/cancel/', {
      referenceNumber,
    });
  },
};
