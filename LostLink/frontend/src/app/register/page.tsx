import type { Metadata } from "next";
import AuthLayout from "@/components/auth/auth-layout";
import RegisterForm from "./register-form";

export const metadata: Metadata = { title: "Create Account | LostLink" };

export default function RegisterPage() {
  return (
    <AuthLayout title="Create Account" subtitle="Join LostLink and start reconnecting what matters.">
      <RegisterForm />
    </AuthLayout>
  );
}
