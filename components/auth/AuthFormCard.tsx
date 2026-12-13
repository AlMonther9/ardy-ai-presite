"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { authClient, sanitizeRedirectPath } from "@/lib/auth/client";
import { ArdyButton } from "@/components/ui/ArdyUI";

export type AuthFormMode =
  | "sign-in"
  | "sign-up"
  | "forgot-password"
  | "reset-password";

interface AuthFormCardProps {
  mode: AuthFormMode;
  lang: "en" | "ar";
  redirectTo?: string;
  resetToken?: string;
}

function extractAuthErrorMessage(err: unknown, isAr: boolean): string {
  const raw =
    (err as { error?: { message?: string; code?: string }; message?: string } | null)?.error
      ?.message ||
    (err as { message?: string } | null)?.message ||
    "";

  const lower = raw.toLowerCase();
  if (
    lower.includes("invalid email or password") ||
    lower.includes("invalid_email_or_password") ||
    lower.includes("invalid credentials") ||
    lower.includes("wrong password")
  ) {
    return isAr
      ? "البريد الإلكتروني أو كلمة المرور غير صحيحة."
      : "Invalid email or password. Please check your credentials and try again.";
  }
  if (lower.includes("already exists") || lower.includes("user_already_exists")) {
    return isAr
      ? "هذا البريد الإلكتروني مسجّل بالفعل. يمكنك تسجيل الدخول مباشرة."
      : "An account with this email already exists. Try signing in instead.";
  }
  if (lower.includes("password") && (lower.includes("short") || lower.includes("8"))) {
    return isAr
      ? "يجب أن تتكون كلمة المرور من ٨ أحرف على الأقل."
      : "Password must be at least 8 characters long.";
  }
  if (lower.includes("token") && (lower.includes("invalid") || lower.includes("expired"))) {
    return isAr
      ? "رابط إعادة تعيين كلمة المرور غير صالح أو منتهي الصلاحية. اطلب رابطاً جديداً."
      : "This reset link is invalid or expired. Please request a new one.";
  }
  if (raw) return raw;
  return isAr
    ? "تعذّر إتمام الطلب حالياً. يرجى المحاولة مرة أخرى."
    : "Unable to complete authentication right now. Please try again.";
}

export default function AuthFormCard({
  mode,
  lang,
  redirectTo = "/app",
  resetToken,
}: AuthFormCardProps) {
  const isAr = lang === "ar";
  const safeRedirect = sanitizeRedirectPath(redirectTo, "/app");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleGoogleAuth = async () => {
    setErrorMsg(null);
    setGooglePending(true);
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const callbackURL = `${origin}${safeRedirect}`;
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL,
      });
      if (result && "error" in result && result.error) {
        setErrorMsg(extractAuthErrorMessage(result.error, isAr));
        setGooglePending(false);
      }
    } catch (err) {
      setErrorMsg(extractAuthErrorMessage(err, isAr));
      setGooglePending(false);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      if (mode === "sign-in") {
        const res = await authClient.signIn.email({
          email: email.trim(),
          password,
        });
        if (res && "error" in res && res.error) {
          setErrorMsg(extractAuthErrorMessage(res.error, isAr));
          return;
        }
        window.location.assign(safeRedirect);
        return;
      }

      if (mode === "sign-up") {
        const cleanName = name.trim();
        if (cleanName.length < 2) {
          setErrorMsg(
            isAr ? "يرجى إدخال اسمك الكامل (حرفين على الأقل)." : "Please enter your full name."
          );
          return;
        }
        if (password.length < 8) {
          setErrorMsg(
            isAr
              ? "يجب أن تتكون كلمة المرور من ٨ أحرف على الأقل."
              : "Password must be at least 8 characters."
          );
          return;
        }
        const res = await authClient.signUp.email({
          name: cleanName,
          email: email.trim(),
          password,
        });
        if (res && "error" in res && res.error) {
          setErrorMsg(extractAuthErrorMessage(res.error, isAr));
          return;
        }
        window.location.assign(safeRedirect);
        return;
      }

      if (mode === "forgot-password") {
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const res = await authClient.requestPasswordReset({
          email: email.trim(),
          redirectTo: `${origin}/auth/reset-password`,
        });
        if (res && "error" in res && res.error) {
          setErrorMsg(extractAuthErrorMessage(res.error, isAr));
          return;
        }
        setSuccessMsg(
          isAr
            ? "إذا كان هذا البريد مسجلاً لدينا، فقد أرسلنا لك رابط إعادة تعيين كلمة المرور."
            : "If an account exists for that email, we've sent a password reset link."
        );
        return;
      }

      if (mode === "reset-password") {
        if (!resetToken) {
          setErrorMsg(
            isAr
              ? "رمز إعادة التعيين مفقود. افتح الرابط المرسل إلى بريدك الإلكتروني."
              : "Reset token is missing. Please open the link sent to your email."
          );
          return;
        }
        if (password.length < 8) {
          setErrorMsg(
            isAr
              ? "يجب أن تتكون كلمة المرور الجديدة من ٨ أحرف على الأقل."
              : "New password must be at least 8 characters."
          );
          return;
        }
        const res = await authClient.resetPassword({
          newPassword: password,
          token: resetToken,
        });
        if (res && "error" in res && res.error) {
          setErrorMsg(extractAuthErrorMessage(res.error, isAr));
          return;
        }
        setSuccessMsg(
          isAr
            ? "تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول."
            : "Password updated. You can now sign in with your new password."
        );
      }
    } catch (err) {
      setErrorMsg(extractAuthErrorMessage(err, isAr));
    } finally {
      setSubmitting(false);
    }
  };

  const copy: Record<
    AuthFormMode,
    { titleEn: string; titleAr: string; subEn: string; subAr: string }
  > = {
    "sign-in": {
      titleEn: "Welcome back",
      titleAr: "أهلاً بك مجدداً",
      subEn: "Sign in to access your fields, satellite scans, and saved agronomy chats.",
      subAr: "سجّل الدخول للوصول إلى حقولك الخاصة وقراءات القمر الصناعي ومحادثاتك.",
    },
    "sign-up": {
      titleEn: "Create your account",
      titleAr: "إنشاء حساب جديد",
      subEn: "Map your own farmland and keep private moisture history synced across devices.",
      subAr: "ارسم حقولك الخاصة واحفظ سجل الرطوبة والمحادثات بشكل خاص بحسابك.",
    },
    "forgot-password": {
      titleEn: "Reset your password",
      titleAr: "استعادة كلمة المرور",
      subEn: "Enter your email address and we will send a password reset link.",
      subAr: "أدخل بريدك الإلكتروني وسنرسل لك رابطاً لإعادة تعيين كلمة المرور.",
    },
    "reset-password": {
      titleEn: "Choose a new password",
      titleAr: "تعيين كلمة مرور جديدة",
      subEn: "Pick a strong password of at least 8 characters to finish resetting.",
      subAr: "اختر كلمة مرور جديدة قوية من ٨ أحرف على الأقل.",
    },
  };

  const t = copy[mode];
  const showSocial = mode === "sign-in" || mode === "sign-up";
  const isBusy = submitting || googlePending;
  const redirectQuery =
    safeRedirect !== "/app" ? `?redirectTo=${encodeURIComponent(safeRedirect)}` : "";

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold text-pine tracking-tight">
          {isAr ? t.titleAr : t.titleEn}
        </h1>
        <p className="text-xs text-pine/65 leading-relaxed">
          {isAr ? t.subAr : t.subEn}
        </p>
      </div>

      {/* Friendly Light Form (modern-web-guidance: autofill-sign-in-form / autofill-sign-up-form) */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "sign-up" && (
          <div className="space-y-1.5">
            <label htmlFor="full-name" className="block text-xs font-medium text-pine/85">
              {isAr ? "الاسم الكامل" : "Full name"}
            </label>
            <input
              id="full-name"
              name="name"
              type="text"
              autoComplete="name"
              enterKeyHint="next"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isAr ? "الاسم الكامل" : "Your name"}
              className="w-full h-11 rounded-lg bg-cream/60 border border-sage px-3.5 text-sm text-pine placeholder:text-pine/40 focus:bg-white focus:outline-none focus:border-teal transition-colors"
            />
          </div>
        )}

        {mode !== "reset-password" && (
          <div className="space-y-1.5">
            <label htmlFor="email" className="block text-xs font-medium text-pine/85">
              {isAr ? "البريد الإلكتروني" : "Email address"}
            </label>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              spellCheck={false}
              autoCapitalize="none"
              enterKeyHint={mode === "forgot-password" ? "done" : "next"}
              required
              autoFocus={mode !== "sign-up"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@farm.eg"
              className="w-full h-11 rounded-lg bg-cream/60 border border-sage px-3.5 text-sm text-pine placeholder:text-pine/40 focus:bg-white focus:outline-none focus:border-teal transition-colors"
            />
          </div>
        )}

        {mode !== "forgot-password" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={mode === "sign-in" ? "current-password" : "new-password"}
                className="block text-xs font-medium text-pine/85"
              >
                {mode === "reset-password"
                  ? isAr
                    ? "كلمة المرور الجديدة"
                    : "New password"
                  : isAr
                  ? "كلمة المرور"
                  : "Password"}
              </label>

              {mode === "sign-in" && (
                <Link
                  href="/auth/forgot-password"
                  className="text-xs text-teal hover:text-pine transition-colors"
                >
                  {isAr ? "نسيت كلمة المرور؟" : "Forgot password?"}
                </Link>
              )}
            </div>

            <div className="relative">
              <input
                id={mode === "sign-in" ? "current-password" : "new-password"}
                name={mode === "sign-in" ? "password" : "new-password"}
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
                enterKeyHint="done"
                required
                minLength={mode === "sign-in" ? 1 : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === "sign-in"
                    ? "••••••••"
                    : isAr
                    ? "٨ أحرف على الأقل"
                    : "At least 8 characters"
                }
                className="w-full h-11 rounded-lg bg-cream/60 border border-sage px-3.5 pe-11 text-sm text-pine placeholder:text-pine/40 focus:bg-white focus:outline-none focus:border-teal transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={
                  showPassword
                    ? isAr
                      ? "إخفاء كلمة المرور"
                      : "Hide password"
                    : isAr
                    ? "إظهار كلمة المرور"
                    : "Show password"
                }
                aria-pressed={showPassword}
                className="absolute inset-y-0 end-0 px-3.5 flex items-center text-pine/55 hover:text-teal transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg bg-danger/8 border border-danger/25 px-3.5 py-2.5 text-xs text-danger leading-relaxed"
          >
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="rounded-lg bg-sage/35 border border-teal/30 px-3.5 py-2.5 text-xs text-pine leading-relaxed"
          >
            {successMsg}
          </div>
        )}

        {/* Deep Pine Primary Button (Option B: pure Cream text, hover -> Nile Teal) */}
        <ArdyButton
          type="submit"
          variant="primary"
          tone="light"
          size="lg"
          fullWidth
          disabled={isBusy}
        >
          {submitting ? (
            <>
              <span className="inline-block w-12 h-2 rounded-full bg-cream/35 ardy-skel-bar" />
              <span>
                {mode === "sign-in"
                  ? isAr
                    ? "جاري تسجيل الدخول..."
                    : "Signing in..."
                  : mode === "sign-up"
                  ? isAr
                    ? "جاري إنشاء الحساب..."
                    : "Creating account..."
                  : isAr
                  ? "جاري الإرسال..."
                  : "Working..."}
              </span>
            </>
          ) : (
            <span>
              {mode === "sign-in"
                ? isAr
                  ? "تسجيل الدخول"
                  : "Sign in"
                : mode === "sign-up"
                ? isAr
                  ? "إنشاء الحساب"
                  : "Create account"
                : mode === "forgot-password"
                ? isAr
                  ? "إرسال رابط الاستعادة"
                  : "Send reset link"
                : isAr
                ? "حفظ كلمة المرور"
                : "Update password"}
            </span>
          )}
        </ArdyButton>
      </form>

      {/* Clean Google OAuth Secondary Button */}
      {showSocial && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-sage/75" />
            <span className="text-[11px] text-pine/50">{isAr ? "أو" : "or"}</span>
            <span className="h-px flex-1 bg-sage/75" />
          </div>

          <ArdyButton
            type="button"
            variant="secondary"
            tone="light"
            size="lg"
            fullWidth
            disabled={isBusy}
            onClick={() => void handleGoogleAuth()}
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>
              {googlePending
                ? isAr
                  ? "جاري التحويل إلى Google..."
                  : "Redirecting to Google..."
                : isAr
                ? "المتابعة بحساب Google"
                : "Continue with Google"}
            </span>
          </ArdyButton>
        </div>
      )}

      {/* Friendly Footer Switch */}
      <p className="text-center text-xs text-pine/65 pt-1">
        {mode === "sign-in" ? (
          <>
            {isAr ? "ليس لديك حساب بعد؟ " : "Don't have an account? "}
            <Link
              href={`/auth/sign-up${redirectQuery}`}
              className="text-teal hover:text-pine font-semibold underline underline-offset-4 transition-colors"
            >
              {isAr ? "إنشاء حساب" : "Sign up"}
            </Link>
          </>
        ) : (
          <>
            {isAr ? "لديك حساب بالفعل؟ " : "Already have an account? "}
            <Link
              href={`/auth/sign-in${redirectQuery}`}
              className="text-teal hover:text-pine font-semibold underline underline-offset-4 transition-colors"
            >
              {isAr ? "تسجيل الدخول" : "Sign in"}
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
