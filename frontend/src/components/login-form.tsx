"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginForm() {
  const router = useRouter();
  const { login, register } = useAuth();
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    try {
      if (isRegistering) await register(email, password);
      else await login(email, password);
      toast.success(isRegistering ? "Đăng ký thành công." : "Đăng nhập thành công.");
      router.push("/dashboard");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể đăng nhập.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="mt-7 space-y-4" onSubmit={submit}>
      <label className="block space-y-1.5 text-sm font-medium">
        Email
        <Input
          autoComplete="email"
          onChange={(event) => setEmail(event.target.value)}
          required
          type="email"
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
      {isRegistering && (
        <p className="text-xs text-muted-foreground">Mật khẩu cần có ít nhất 8 ký tự.</p>
      )}
      <Button className="w-full" disabled={busy} type="submit">
        {busy ? "Đang xử lý..." : isRegistering ? "Tạo tài khoản chủ cơ sở" : "Đăng nhập"}
      </Button>
      <button
        className="w-full text-center text-sm font-medium text-primary hover:underline"
        onClick={() => setIsRegistering((current) => !current)}
        type="button"
      >
        {isRegistering ? "Đã có tài khoản? Đăng nhập" : "Bạn là chủ cơ sở? Tạo tài khoản"}
      </button>
    </form>
  );
}
