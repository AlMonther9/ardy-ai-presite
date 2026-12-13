import { Suspense } from "react";
import type { Metadata } from "next";
import AuthPageShell from "@/components/auth/AuthPageShell";

export const metadata: Metadata = {
  title: "Create Account | أرضي ARDY",
  description: "Create a free ARDY account to map private farm parcels and sync AI agronomy chats.",
};

async function SignUpContent({
  searchParams,
}: {
  searchParams: Promise<{ redirectTo?: string }>;
}) {
  const params = await searchParams;
  return <AuthPageShell mode="sign-up" redirectTo={params.redirectTo ?? "/app"} />;
}

export default function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ redirectTo?: string }>;
}) {
  return (
    <Suspense fallback={<AuthPageShell mode="sign-up" redirectTo="/app" />}>
      <SignUpContent searchParams={searchParams} />
    </Suspense>
  );
}
