import type { Metadata } from "next";
import AuthLayout from "@/components/auth/auth-layout";
import LoginForm from "./login-form";

export const metadata: Metadata = { title: "Login | LostLink" };

export default function LoginPage() {
  return (
    <AuthLayout title="Welcome Back" subtitle="Log in to continue to LostLink">
      <LoginForm />
    </AuthLayout>
  );
}
