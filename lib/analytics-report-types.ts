import type { FaqId, TestimonialId } from "./guest-engagement";

export type ReportDays = 7 | 30 | 90;
export type ReportPeriod = {
  days: ReportDays;
  startDate: string;
  endDate: string;
  previousStartDate: string;
  previousEndDate: string;
  timeZone: "America/Los_Angeles";
};
export type ReportTotals = {
  users: number;
  sessions: number;
  views: number;
  purchases: number;
  revenue: number;
};
export type GuestEngagement = {
  videos: Array<{
    id: TestimonialId;
    page: "/events" | "/rentals";
    starts: number;
    completions: number;
  }>;
  faqs: Array<{ id: FaqId; opens: number }>;
};
export type AnalyticsReport = {
  period: ReportPeriod;
  fetchedAt: string;
  currency: "USD";
  current: ReportTotals;
  previous: ReportTotals;
  daily: Array<{
    date: string;
    users: number;
    sessions: number;
    views: number;
  }>;
  channels: Array<{
    channel: string;
    users: number;
    sessions: number;
    purchases: number;
    revenue: number;
  }>;
  pages: Array<{ path: string; views: number; users: number }>;
  products: Array<{
    itemId: string;
    views: number;
    addToCarts: number;
    purchases: number;
    revenue: number;
  }>;
  // Empty arrays mean no reported activity. Null means GA4 could not report it.
  engagement: GuestEngagement | null;
  warnings: string[];
};
export type AnalyticsReportResult =
  | { status: "ready" | "empty"; report: AnalyticsReport }
  | {
      status: "not_configured" | "error";
      period: ReportPeriod;
      message: string;
    };
