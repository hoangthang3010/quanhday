import type { Metadata } from "next";

import { OwnerDashboard } from "@/components/owner-dashboard";

export const metadata: Metadata = {
  title: "Quản lý cơ sở",
  description: "Quản lý thông tin, menu và vị trí cơ sở trên Quanh Đây.",
  robots: { index: false, follow: false },
};

export default function DashboardPage() {
  return <OwnerDashboard />;
}
