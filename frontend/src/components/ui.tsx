"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  Info,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";
import { spring } from "@/lib/motion";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  variant?: "default" | "glass" | "interactive";
}

export function Card({
  children,
  className = "",
  variant = "default",
  ...rest
}: CardProps) {
  const variantStyles = {
    default:
      "rounded-xl border border-zinc-200 dark:border-white/10 bg-white/80 dark:bg-white/5 backdrop-blur-xl shadow-sm",
    glass: "rounded-2xl glass",
    interactive:
      "rounded-2xl border border-zinc-200 dark:border-white/10 bg-white/80 dark:bg-white/5 backdrop-blur-xl shadow-sm transition-[transform,border-color,box-shadow] duration-200 ease-[var(--ease-out-expo)] hover:-translate-y-0.5 hover:border-zinc-300 dark:hover:border-white/20 hover:shadow-md",
  }[variant];

  return (
    <div className={`${variantStyles} ${className}`} {...rest}>
      {children}
    </div>
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "emerald" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: React.ReactNode;
}

export function Button({
  children,
  className = "",
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  icon,
  type = "button",
  ...rest
}: ButtonProps) {
  const variantStyles = {
    primary:
      "bg-blue-600 text-white hover:bg-blue-500 shadow-sm shadow-blue-600/20 disabled:hover:bg-blue-600",
    emerald:
      "bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm shadow-emerald-600/20 disabled:hover:bg-emerald-600",
    secondary:
      "border border-zinc-300 dark:border-zinc-700 bg-white/80 dark:bg-zinc-900/80 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800",
    ghost:
      "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70",
    danger:
      "border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20",
  }[variant];

  const sizeStyles = {
    sm: "min-h-[36px] px-3 py-1.5 text-xs rounded-lg",
    md: "min-h-[44px] sm:min-h-[40px] px-4 py-2 text-sm rounded-xl",
    lg: "min-h-[48px] px-5 py-3 text-sm rounded-xl",
  }[size];

  const isDisabled = Boolean(disabled || loading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`relative inline-flex items-center justify-center font-medium transition-[transform,background-color,border-color,opacity,box-shadow] duration-150 active:scale-[.97] disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${variantStyles} ${sizeStyles} ${className}`}
      {...rest}
    >
      <span
        className={`inline-flex items-center justify-center gap-2 ${
          loading ? "opacity-0" : "opacity-100"
        }`}
      >
        {icon}
        {children}
      </span>
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Loader2 className="h-4 w-4 animate-spin" />
        </span>
      )}
    </button>
  );
}

export function Badge({
  children,
  variant = "default",
  className = "",
}: {
  children: React.ReactNode;
  variant?: "default" | "success" | "warning" | "danger" | "info";
  className?: string;
}) {
  const styles = {
    default: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
    success: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    warning: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    danger: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
    info: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  }[variant];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ${styles} ${className}`}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className = "h-24 w-full" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`relative overflow-hidden rounded-xl bg-zinc-200/80 dark:bg-zinc-800/80 ${className}`}
    >
      <div className="absolute inset-0 shimmer-surface animate-shimmer" />
    </div>
  );
}

export function Illustration({
  src,
  alt,
  width = 160,
  height = 96,
  fill = false,
  priority = false,
  sizes,
  className = "",
  imgClassName = "object-cover",
  fallbackIcon,
}: {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  fill?: boolean;
  priority?: boolean;
  sizes?: string;
  className?: string;
  imgClassName?: string;
  fallbackIcon?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        aria-label={alt}
        className={`flex items-center justify-center rounded-2xl border border-zinc-200/80 dark:border-white/10 bg-gradient-to-br from-blue-600/20 via-zinc-900/10 to-emerald-500/20 text-blue-500 dark:text-blue-400 ${className}`}
      >
        {fallbackIcon ?? <ImageIcon className="h-7 w-7 opacity-80" />}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden ${className}`}>
      {fill ? (
        <Image
          src={src}
          alt={alt}
          fill
          priority={priority}
          sizes={sizes}
          onError={() => setFailed(true)}
          className={imgClassName}
        />
      ) : (
        <Image
          src={src}
          alt={alt}
          width={width}
          height={height}
          priority={priority}
          sizes={sizes}
          onError={() => setFailed(true)}
          className={`h-full w-full ${imgClassName}`}
        />
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  illustration,
  illustrationAlt,
  fallbackIcon,
  className = "",
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  illustration?: string;
  illustrationAlt?: string;
  fallbackIcon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 dark:border-white/10 bg-white/50 dark:bg-white/[0.03] backdrop-blur-xl p-8 sm:p-10 text-center ${className}`}
    >
      {illustration && (
        <Illustration
          src={illustration}
          alt={illustrationAlt || title}
          width={240}
          height={135}
          className="mb-4 h-24 w-40 rounded-2xl overflow-hidden bg-gradient-to-br from-zinc-900 to-zinc-950 ring-1 ring-white/10 shadow-sm dark:bg-none dark:ring-0 dark:shadow-none"
          imgClassName="object-cover dark:mix-blend-screen"
          fallbackIcon={fallbackIcon}
        />
      )}
      <h3 className="text-base font-semibold tracking-tight">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-zinc-500 dark:text-zinc-400">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
  onDismiss,
  className = "",
}: {
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-400 ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
        <span className="break-words">{message}</span>
      </div>
      {(onRetry || onDismiss) && (
        <div className="flex items-center gap-1.5 shrink-0">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-1 text-xs font-medium hover:bg-rose-500/15 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Retry
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss error"
              className="rounded-lg p-1 hover:bg-rose-500/15 transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function LoadingProgressBar({
  label = "Working...",
  hint = "Please wait, this may take a few seconds...",
  progress,
  current,
  total,
}: {
  label?: string;
  hint?: string;
  progress?: number;
  current?: number;
  total?: number;
}) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  const hasDeterminate =
    typeof progress === "number" ||
    (typeof current === "number" && typeof total === "number" && total > 0);

  const pct =
    typeof progress === "number"
      ? Math.max(0, Math.min(100, Math.round(progress)))
      : typeof current === "number" && typeof total === "number" && total > 0
      ? Math.max(4, Math.min(100, Math.round((current / total) * 100)))
      : Math.min(92, Math.round(15 + 77 * (1 - Math.exp(-elapsed / 8))));

  return (
    <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 space-y-2">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-medium text-blue-600 dark:text-blue-300 truncate">
          {label}
        </span>
        <div className="flex items-center gap-2 shrink-0 text-zinc-500 dark:text-zinc-400 tabular-nums">
          {typeof current === "number" && typeof total === "number" && total > 0 && (
            <span>
              {current} / {total}
            </span>
          )}
          <span>{elapsed}s</span>
        </div>
      </div>
      <div className="relative h-2 w-full rounded-full bg-blue-950/15 dark:bg-zinc-800 overflow-hidden">
        <div
          className="relative h-full rounded-full bg-blue-600 transition-[width] duration-500 ease-out overflow-hidden"
          style={{ width: `${pct}%` }}
        >
          {!hasDeterminate && (
            <div className="absolute inset-0 shimmer-surface animate-shimmer" />
          )}
        </div>
      </div>
      {hint && (
        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{hint}</div>
      )}
    </div>
  );
}

export type ToastVariant = "default" | "success" | "error" | "info";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastContextValue {
  toast: (item: Omit<ToastItem, "id"> | string, variant?: ToastVariant) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => "",
  dismiss: () => {},
});

export function Toast({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const variant = item.variant ?? "default";
  const Icon =
    variant === "success"
      ? CheckCircle2
      : variant === "error"
      ? AlertCircle
      : variant === "info"
      ? Info
      : Info;

  const iconColor =
    variant === "success"
      ? "text-emerald-500"
      : variant === "error"
      ? "text-rose-500"
      : variant === "info"
      ? "text-blue-500"
      : "text-zinc-400";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.96 }}
      transition={spring}
      role="status"
      className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl px-4 py-3 shadow-lg shadow-black/15 dark:shadow-black/40"
    >
      <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${iconColor}`} />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          {item.title}
        </p>
        {item.description && (
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 break-words">
            {item.description}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Close notification"
        className="rounded-lg p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </motion.div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (itemOrTitle: Omit<ToastItem, "id"> | string, variant?: ToastVariant) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const item: ToastItem =
        typeof itemOrTitle === "string"
          ? { id, title: itemOrTitle, variant: variant ?? "default" }
          : { id, ...itemOrTitle };
      setToasts((prev) => [...prev.slice(-3), item]);
      const duration = item.durationMs ?? 4200;
      if (duration > 0 && typeof window !== "undefined") {
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, duration);
      }
      return id;
    },
    []
  );

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-20 md:bottom-5 right-4 left-4 sm:left-auto sm:w-96 z-50 flex flex-col gap-2"
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((item) => (
            <Toast key={item.id} item={item} onDismiss={dismiss} />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
