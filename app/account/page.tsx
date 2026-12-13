import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getServerSession } from "@/lib/auth/server";
import { countUserPrivateFields, listFields } from "@/lib/repository";
import AccountClient from "@/components/auth/AccountClient";
import { TelemetryPanelSkeleton } from "@/components/app/ArdySkeleton";

export const metadata: Metadata = {
  title: "Account | أرضي ARDY",
  description: "Manage your ARDY precision agriculture account and workspace entitlements.",
};

async function AccountContent() {
  await connection();
  const session = await getServerSession();
  if (!session.isAuthenticated || !session.user) {
    redirect("/auth/sign-in?redirectTo=/account");
  }

  const [privateCount, { fields }] = await Promise.all([
    countUserPrivateFields(session.user.id),
    listFields({ userId: session.user.id, isSuperAdmin: session.isSuperAdmin }),
  ]);
  const demoCount = fields.filter((f) => f.isPreset).length;

  return (
    <AccountClient
      initialSession={session}
      privateFieldCount={privateCount}
      demoFieldCount={demoCount}
    />
  );
}

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-cream p-8 max-w-3xl mx-auto">
          <TelemetryPanelSkeleton label="Loading ARDY account..." />
        </div>
      }
    >
      <AccountContent />
    </Suspense>
  );
}
