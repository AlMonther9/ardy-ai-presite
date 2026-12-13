import type { Metadata } from "next";
import AuthPageShell from "@/components/auth/AuthPageShell";

export const metadata: Metadata = {
  title: "Forgot Password | أرضي ARDY",
  description: "Reset your ARDY account password.",
};

export default function ForgotPasswordPage() {
  return <AuthPageShell mode="forgot-password" />;
}

