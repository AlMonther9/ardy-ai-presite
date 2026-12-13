"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, ArrowRight } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import { ArdyButton, ArdyButtonLink } from "@/components/ui/ArdyUI";
import { hectaresToFeddans } from "@/lib/egypt-agronomy";
import { useArdySession } from "./AuthSessionProvider";
import type { ArdyServerSession } from "@/lib/auth/server";

interface AccountClientProps {
  initialSession: ArdyServerSession;
  privateFieldCount: number;
  demoFieldCount: number;
}

export default function AccountClient({
  initialSession,
  privateFieldCount,
  demoFieldCount,
}: AccountClientProps) {
  const [lang, setLang] = useState<"en" | "ar">("en");
  const [signingOut, setSigningOut] = useState(false);
  const isAr = lang === "ar";
  const router = useRouter();
  const { signOut } = useArdySession();

  const user = initialSession.user!;
  const ent = initialSession.entitlements;

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOut();
    router.push("/app");
    router.refresh();
  };

  return (
    <AppShell
      lang={lang}
      onToggleLang={() => setLang((p) => (p === "en" ? "ar" : "en"))}
    >
      <div className="max-w-2xl mx-auto py-4 space-y-6">
        <div className="rounded-xl bg-white border border-sage/80 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="border-b border-sage/60 pb-5 space-y-1">
            <p className="text-xs font-medium text-teal">
              {initialSession.isSuperAdmin
                ? isAr
                  ? "مدير المنصة"
                  : "Platform administrator"
                : isAr
                ? "حسابك الشخصي"
                : "Your account"}
            </p>
            <h1 className="text-2xl font-semibold text-pine">
              {user.name || user.email}
            </h1>
            <p className="text-sm text-pine/65">{user.email}</p>
            {initialSession.isSuperAdmin && (
              <p className="text-xs text-teal pt-1">
                {isAr
                  ? "يمكنك إضافة وتعديل وحذف الحقول التجريبية العامة مباشرة من لوحة الحقول."
                  : "You can publish, edit, and replace public demo fields directly from the Field Console."}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-lg bg-cream/70 border border-sage/70 p-4 space-y-1">
              <span className="text-xs text-pine/65 block">
                {isAr ? "حقولك الخاصة" : "My fields"}
              </span>
              <div className="text-xl font-semibold font-mono text-pine">
                {privateFieldCount}{" "}
                <span className="text-xs font-normal text-pine/55">
                  / {initialSession.isSuperAdmin ? "∞" : ent.maxFields}
                </span>
              </div>
              <p className="text-[11px] text-pine/55">
                {isAr ? `+ ${demoFieldCount} حقول تجريبية` : `+ ${demoFieldCount} demo fields`}
              </p>
            </div>

            <div className="rounded-lg bg-cream/70 border border-sage/70 p-4 space-y-1">
              <span className="text-xs text-pine/65 block">
                {isAr ? "المساعد الزراعي" : "AI assistant"}
              </span>
              <div className="text-xl font-semibold font-mono text-pine">
                {initialSession.isSuperAdmin ? "∞" : ent.dailyAiMessages}
                <span className="text-xs font-normal text-pine/55">
                  {isAr ? " / يوم" : " / day"}
                </span>
              </div>
              <p className="text-[11px] text-pine/55">
                {isAr ? "محادثات خاصة متزامنة" : "Private synced history"}
              </p>
            </div>

            <div className="rounded-lg bg-cream/70 border border-sage/70 p-4 space-y-1">
              <span className="text-xs text-pine/65 block">
                {isAr ? "المساحة القصوى" : "Field size limit"}
              </span>
              <div className="text-xl font-semibold font-mono text-pine">
                {Math.round(hectaresToFeddans(ent.maxAreaHectares)).toLocaleString()}{" "}
                <span className="text-xs font-normal text-pine/55">
                  {isAr ? "فدان" : "feddans"}
                </span>
              </div>
              <p className="text-[11px] text-pine/55">
                {isAr ? "لكل حقل مرسوم" : "Per drawn parcel"}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-sage/60 flex flex-wrap items-center justify-between gap-3">
            <ArdyButtonLink href="/app" variant="primary" tone="light" size="md">
              <span>{isAr ? "فتح لوحة الحقول" : "Open Field Console"}</span>
              <ArrowRight className={`w-3.5 h-3.5 ${isAr ? "rotate-180" : ""}`} />
            </ArdyButtonLink>

            <ArdyButton
              type="button"
              variant="secondary"
              tone="light"
              size="md"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="hover:!text-danger hover:!border-danger/40 hover:!bg-danger/5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>
                {signingOut
                  ? isAr
                    ? "جاري الخروج..."
                    : "Signing out..."
                  : isAr
                  ? "تسجيل الخروج"
                  : "Sign out"}
              </span>
            </ArdyButton>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
