import { apiClient } from './client';
import {
  AdminOverviewStats,
  AdminUserSummary,
  AdminActivityLogItem,
  AdminTransactionItem,
  SubscriptionPlanCode,
} from '../types';

export const adminApi = {
  async getOverview(): Promise<AdminOverviewStats> {
    return apiClient.get<AdminOverviewStats>('/admin/overview/');
  },

  async getUsers(): Promise<AdminUserSummary[]> {
    return apiClient.get<AdminUserSummary[]>('/admin/users/');
  },

  async updateUserPlan(
    userId: string,
    planCode: SubscriptionPlanCode
  ): Promise<{ id: string; planCode: SubscriptionPlanCode; storageQuotaBytes: number }> {
    return apiClient.patch<{
      id: string;
      planCode: SubscriptionPlanCode;
      storageQuotaBytes: number;
    }>(`/admin/users/${encodeURIComponent(userId)}/plan/`, { planCode });
  },

  async deleteUser(userId: string): Promise<void> {
    await apiClient.delete(`/admin/users/${encodeURIComponent(userId)}/`);
  },

  async getActivityLogs(): Promise<AdminActivityLogItem[]> {
    return apiClient.get<AdminActivityLogItem[]>('/admin/activity/');
  },

  async getTransactions(): Promise<AdminTransactionItem[]> {
    return apiClient.get<AdminTransactionItem[]>('/admin/transactions/');
  },
};
