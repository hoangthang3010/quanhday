"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginForm({ adminOnly = false }: { adminOnly?: boolean }) {
  const router = useRouter();
  const { login, adminLogin, register } = useAuth();
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    try {
      if (adminOnly) await adminLogin(email, password);
      else if (isRegistering) await register(email, password);
      else await login(email, password);
      toast.success(isRegistering ? "Đăng ký thành công." : "Đăng nhập thành công.");
      router.push(adminOnly ? "/admin" : "/dashboard");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể đăng nhập.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="mt-7 space-y-4" onSubmit={submit}>
      <label className="block space-y-1.5 text-sm font-medium">
        {adminOnly ? "Email hoặc tài khoản admin" : "Email"}
        <Input
          autoComplete={adminOnly ? "username" : "email"}
          onChange={(event) => setEmail(event.target.value)}
          required
          type={adminOnly ? "text" : "email"}
          value={email}
        />
      </label>
      <label className="block space-y-1.5 text-sm font-medium">
        Mật khẩu
        <Input
          autoComplete={isRegistering ? "new-password" : "current-password"}
          minLength={8}
          onChange={(event) => setPassword(event.target.value)}
          required
          type="password"
          value={password}
        />
      </label>
      {isRegistering && !adminOnly && (
        <p className="text-xs text-muted-foreground">Mật khẩu cần có ít nhất 8 ký tự.</p>
      )}
      <Button className="w-full" disabled={busy} type="submit">
        {busy ? "Đang xử lý..." : !adminOnly && isRegistering ? "Tạo tài khoản chủ cơ sở" : "Đăng nhập"}
      </Button>
      {!adminOnly && (
        <Button
          className="h-10 w-full"
          onClick={() => setIsRegistering((current) => !current)}
          type="button"
          variant="link"
        >
          {isRegistering ? "Đã có tài khoản? Đăng nhập" : "Bạn là chủ cơ sở? Tạo tài khoản"}
        </Button>
      )}
    </form>
  );
}
