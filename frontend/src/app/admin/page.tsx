import type { Metadata } from "next";

import { AdminDashboard } from "@/components/admin-dashboard";

export const metadata: Metadata = {
  title: "Quản trị",
  description: "Duyệt cơ sở, quản lý tài khoản, danh mục và khu vực trên Quanh Đây.",
};

export default function AdminPage() {
  return <AdminDashboard />;
}
