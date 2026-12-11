"use client";

import Link from "next/link";

import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";

export function AuthNav() {
  const { user, isLoading, logout } = useAuth();
  if (isLoading) return null;
  if (!user) {
    return (
      <Button asChild size="sm" variant="outline">
        <Link href="/login">Đăng nhập</Link>
      </Button>
    );
  }
  const destination = user.role === "admin" ? "/admin" : "/dashboard";
  return (
    <div className="flex items-center gap-2">
      <Button asChild size="sm" variant="outline">
        <Link href={destination}>{user.role === "admin" ? "Quản trị" : "Quản lý quán"}</Link>
      </Button>
      <Button size="sm" variant="ghost" onClick={logout}>
        Đăng xuất
      </Button>
    </div>
  );
}
