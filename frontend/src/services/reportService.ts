import type { MonthlyReportDto } from '@/types/work';
import { apiClient } from './apiClient';

export const reportService = {
  async getMonthlyReport(month: string): Promise<MonthlyReportDto> {
    const response = await apiClient.get<MonthlyReportDto>('/reports/monthly', {
      params: { month },
    });
    return response.data;
  },
};
