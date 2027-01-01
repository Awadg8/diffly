import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const variants = {
  primary: "bg-accent text-white hover:bg-accent-hover dark:text-black",
  secondary: "border border-line-strong bg-bg hover:bg-hover",
  ghost: "text-muted hover:bg-hover hover:text-fg",
  danger: "border border-line-strong bg-bg text-danger hover:bg-hover",
};
const sizes = { md: "h-8 px-3", sm: "h-7 px-2", icon: "size-8 justify-center" };

interface StyleProps {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
}

const styles = ({ variant = "secondary", size = "md" }: StyleProps, className?: string) =>
  cn(
    "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
    variants[variant],
    sizes[size],
    className,
  );

export function Button({
  variant,
  size,
  loading,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ComponentProps<"button"> & StyleProps & { loading?: boolean }) {
  return (
    <button type={type} className={styles({ variant, size }, className)} disabled={disabled || loading} aria-busy={loading} {...props}>
      {loading && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant, size, className, ...props }: ComponentProps<typeof Link> & StyleProps) {
  return <Link className={styles({ variant, size }, className)} {...props} />;
}
