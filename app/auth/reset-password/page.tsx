import { Suspense } from "react";
import type { Metadata } from "next";
import AuthPageShell from "@/components/auth/AuthPageShell";

export const metadata: Metadata = {
  title: "Reset Password | أرضي ARDY",
  description: "Choose a new password for your ARDY account.",
};

async function ResetPasswordContent({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  return <AuthPageShell mode="reset-password" resetToken={params.token} />;
}

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  return (
    <Suspense fallback={<AuthPageShell mode="reset-password" />}>
      <ResetPasswordContent searchParams={searchParams} />
    </Suspense>
  );
}
