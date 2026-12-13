import { Suspense } from "react";
import type { Metadata } from "next";
import AuthPageShell from "@/components/auth/AuthPageShell";

export const metadata: Metadata = {
  title: "Sign In | أرضي ARDY",
  description: "Sign in to your private ARDY precision agriculture workspace.",
};

async function SignInContent({
  searchParams,
}: {
  searchParams: Promise<{ redirectTo?: string }>;
}) {
  const params = await searchParams;
  return <AuthPageShell mode="sign-in" redirectTo={params.redirectTo ?? "/app"} />;
}

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ redirectTo?: string }>;
}) {
  return (
    <Suspense fallback={<AuthPageShell mode="sign-in" redirectTo="/app" />}>
      <SignInContent searchParams={searchParams} />
    </Suspense>
  );
}
