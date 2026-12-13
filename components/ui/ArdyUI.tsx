import Link, { type LinkProps } from "next/link";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

export type ArdyButtonVariant = "primary" | "secondary" | "ghost" | "destructive";
export type ArdyTone = "light" | "dark";
export type ArdyButtonSize = "sm" | "md" | "lg";

const BASE_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal whitespace-nowrap";

const SIZE_CLASSES: Record<ArdyButtonSize, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-xs sm:text-sm",
  lg: "h-11 px-5 text-sm font-semibold",
};

const VARIANT_CLASSES: Record<ArdyTone, Record<ArdyButtonVariant, string>> = {
  light: {
    // Option B: Deep Pine with pure Cream text & icon, calm Nile Teal hover
    primary: "bg-pine text-cream hover:bg-teal",
    secondary:
      "bg-white text-pine border border-pine/20 hover:bg-sage/30 hover:border-teal",
    ghost: "text-pine/75 hover:text-pine hover:bg-sage/25",
    destructive: "bg-danger text-cream hover:bg-danger/90",
  },
  dark: {
    // Flat Leaf Lime on Deep Pine / Smoked Glass (zero neon glow shadow)
    primary: "bg-lime text-pine hover:bg-cream font-semibold",
    secondary:
      "bg-white/10 text-cream border border-white/15 hover:bg-white/18",
    ghost: "text-cream/75 hover:text-cream hover:bg-white/10",
    destructive: "bg-danger text-cream hover:bg-danger/90",
  },
};

export function ardyButtonClass({
  variant = "primary",
  tone = "light",
  size = "md",
  fullWidth = false,
  className = "",
}: {
  variant?: ArdyButtonVariant;
  tone?: ArdyTone;
  size?: ArdyButtonSize;
  fullWidth?: boolean;
  className?: string;
} = {}): string {
  return [
    BASE_BUTTON,
    SIZE_CLASSES[size],
    VARIANT_CLASSES[tone][variant],
    fullWidth ? "w-full" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

export interface ArdyButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ArdyButtonVariant;
  tone?: ArdyTone;
  size?: ArdyButtonSize;
  fullWidth?: boolean;
}

export function ArdyButton({
  variant = "primary",
  tone = "light",
  size = "md",
  fullWidth = false,
  type = "button",
  className = "",
  ...props
}: ArdyButtonProps) {
  return (
    <button
      type={type}
      className={ardyButtonClass({ variant, tone, size, fullWidth, className })}
      {...props}
    />
  );
}

export interface ArdyButtonLinkProps extends LinkProps {
  variant?: ArdyButtonVariant;
  tone?: ArdyTone;
  size?: ArdyButtonSize;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
  title?: string;
  "aria-label"?: string;
}

export function ArdyButtonLink({
  variant = "primary",
  tone = "light",
  size = "md",
  fullWidth = false,
  className = "",
  children,
  ...props
}: ArdyButtonLinkProps) {
  return (
    <Link
      className={ardyButtonClass({ variant, tone, size, fullWidth, className })}
      {...props}
    >
      {children}
    </Link>
  );
}

export function ardyTabClass({
  active,
  tone = "light",
  compact = false,
}: {
  active: boolean;
  tone?: ArdyTone;
  compact?: boolean;
}): string {
  const base = compact
    ? "inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
    : "inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap";

  if (tone === "dark") {
    return `${base} ${
      active
        ? "bg-white/[0.16] text-cream border border-white/[0.18]"
        : "text-cream/75 hover:text-cream hover:bg-white/[0.08]"
    }`;
  }

  return `${base} ${
    active
      ? "bg-pine text-cream"
      : "text-pine/75 hover:text-pine hover:bg-sage/25"
  }`;
}

export function ardySegmentClass({
  active,
  tone = "light",
}: {
  active: boolean;
  tone?: ArdyTone;
}): string {
  const base =
    "px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap";
  if (tone === "dark") {
    return `${base} ${
      active
        ? "bg-lime text-pine font-semibold"
        : "text-cream/80 hover:text-cream hover:bg-white/[0.10]"
    }`;
  }
  return `${base} ${
    active
      ? "bg-pine text-lime font-semibold"
      : "text-pine/70 hover:bg-sage/25 hover:text-pine"
  }`;
}

export interface ArdyCardProps extends HTMLAttributes<HTMLDivElement> {
  surface?: "white" | "cream" | "sage";
}

export function ArdyCard({
  surface = "white",
  className = "",
  ...props
}: ArdyCardProps) {
  const surfaceClass =
    surface === "sage"
      ? "bg-sage/25 border border-sage/80 text-pine"
      : surface === "cream"
      ? "bg-cream border border-sage/75 text-pine"
      : "bg-white border border-sage/75 text-pine";

  return (
    <div
      className={`rounded-xl shadow-xs ${surfaceClass} ${className}`}
      {...props}
    />
  );
}

