"use client";

import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Image as ImageIcon,
  Info,
  Loader2,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import { spring } from "@/lib/motion";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  variant?: "glass" | "interactive" | "default";
}

export function Card({
  children,
  className = "",
  variant = "glass",
  ...rest
}: CardProps) {
  const variantStyles = {
    default: "rounded-2xl glass-card",
    glass: "rounded-2xl glass-card",
    interactive: "rounded-2xl glass-card glass-card-interactive",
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
      "bg-gradient-to-b from-blue-500 to-indigo-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_8px_20px_-6px_rgb(59_130_246/0.55)] hover:from-blue-400 hover:to-indigo-500 hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.32),0_10px_26px_-4px_rgb(59_130_246/0.65)] disabled:from-blue-600/80 disabled:to-indigo-700/80 disabled:text-white/85 disabled:shadow-none",
    emerald:
      "bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_8px_20px_-6px_rgb(16_185_129/0.5)] hover:from-emerald-400 hover:to-emerald-500 hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.32),0_10px_24px_-4px_rgb(16_185_129/0.6)] disabled:from-emerald-600/80 disabled:to-emerald-700/80 disabled:text-white/85 disabled:shadow-none",
    secondary:
      "glass-card text-zinc-900 dark:text-zinc-100 hover:bg-white/90 dark:hover:bg-white/[0.09] hover:shadow-md disabled:text-zinc-500 dark:disabled:text-zinc-400 disabled:shadow-none",
    ghost:
      "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-900/5 dark:hover:bg-white/[0.06] disabled:text-zinc-400 dark:disabled:text-zinc-500",
    danger:
      "border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 disabled:shadow-none",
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
      className={`relative inline-flex items-center justify-center font-medium transition-[transform,background-color,border-color,opacity,box-shadow] duration-150 active:scale-[.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer ${variantStyles} ${sizeStyles} ${className}`}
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
        className={`flex items-center justify-center text-blue-500 dark:text-blue-400 ${className}`}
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
          className={`art-fade ${imgClassName}`}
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
          className={`h-full w-full art-fade ${imgClassName}`}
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
      className={`glass-card flex flex-col items-center justify-center rounded-2xl min-h-[50dvh] p-8 sm:p-12 text-center ${className}`}
    >
      {illustration && (
        <Illustration
          src={illustration}
          alt={illustrationAlt || title}
          width={220}
          height={150}
          className="mb-5 w-[220px] h-[150px]"
          imgClassName="object-contain"
          fallbackIcon={fallbackIcon}
        />
      )}
      <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-zinc-500 dark:text-zinc-400">
        {description}
      </p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  className = "",
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-end justify-between gap-4 mb-8 ${className}`}>
      <div className="min-w-0 space-y-1.5">
        {eyebrow && (
          <span className="inline-flex items-center rounded-full border border-blue-500/25 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-600 dark:text-blue-400">
            {eyebrow}
          </span>
        )}
        <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-tight leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-2xl">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>
      )}
    </div>
  );
}

export function InfoTooltip({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <span
      className={`relative inline-flex items-center ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setOpen(false)}
        aria-label={text}
        title={text}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 rounded-xl border border-zinc-200 dark:border-white/15 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl px-3 py-2 text-[11px] font-normal leading-relaxed text-zinc-700 dark:text-zinc-200 shadow-xl z-40"
        >
          {text}
        </span>
      )}
    </span>
  );
}

export interface FileButtonProps {
  label?: string;
  accept?: string;
  multiple?: boolean;
  capture?: "user" | "environment";
  disabled?: boolean;
  fileName?: string | null;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClear?: () => void;
  icon?: React.ReactNode;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function FileButton({
  label = "Choose file",
  accept,
  multiple,
  capture,
  disabled,
  fileName,
  onChange,
  onClear,
  icon,
  size = "md",
  className = "",
}: FileButtonProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [internalName, setInternalName] = useState<string | null>(null);

  const displayedName = fileName !== undefined ? fileName : internalName;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      setInternalName(
        files.length > 1 ? `${files.length} files selected` : files[0].name
      );
    } else {
      setInternalName(null);
    }
    onChange?.(e);
  };

  const handleClear = () => {
    if (inputRef.current) {
      inputRef.current.value = "";
    }
    setInternalName(null);
    onClear?.();
  };

  return (
    <div className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        capture={capture}
        disabled={disabled}
        onChange={handleChange}
        className="sr-only"
      />
      <Button
        type="button"
        variant="secondary"
        size={size}
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        icon={icon ?? <Upload className="h-4 w-4 text-blue-500" />}
      >
        {label}
      </Button>
      {displayedName && (
        <span className="inline-flex items-center gap-1.5 rounded-full glass-card px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 max-w-[200px]">
          <span className="truncate">{displayedName}</span>
          <button
            type="button"
            onClick={handleClear}
            aria-label="Remove selected file"
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}
    </div>
  );
}

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: React.ReactNode;
  disabled?: boolean;
  className?: string;
}

export function Checkbox({
  checked,
  onChange,
  label,
  disabled = false,
  className = "",
}: CheckboxProps) {
  const id = useId();

  return (
    <label
      htmlFor={id}
      className={`inline-flex items-center gap-2.5 min-h-[44px] select-none ${
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
      } ${className}`}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <span
        aria-hidden="true"
        className={`relative flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-blue-500 peer-focus-visible:outline-offset-2 ${
          checked
            ? "border-emerald-500 bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-sm shadow-emerald-500/30"
            : "border-zinc-300 dark:border-white/20 bg-white/70 dark:bg-white/5"
        }`}
      >
        <motion.span
          initial={false}
          animate={{ scale: checked ? 1 : 0.4, opacity: checked ? 1 : 0 }}
          transition={spring}
          className="inline-flex items-center justify-center"
        >
          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
        </motion.span>
      </span>
      <span className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
        {label}
      </span>
    </label>
  );
}

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: React.ReactNode;
  disabled?: boolean;
  className?: string;
}

export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
  className = "",
}: SwitchProps) {
  const id = useId();

  return (
    <label
      htmlFor={id}
      className={`inline-flex items-center gap-2.5 min-h-[44px] select-none ${
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
      } ${className}`}
    >
      <input
        id={id}
        type="checkbox"
        role="switch"
        aria-checked={checked}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-blue-500 peer-focus-visible:outline-offset-2 ${
          checked
            ? "border-emerald-500 bg-gradient-to-r from-emerald-500 to-emerald-600 shadow-sm shadow-emerald-500/30"
            : "border-zinc-300 dark:border-white/20 bg-zinc-200/80 dark:bg-white/10"
        }`}
      >
        <motion.span
          initial={false}
          animate={{ x: checked ? 22 : 3 }}
          transition={spring}
          className="h-4 w-4 rounded-full bg-white shadow-sm"
        />
      </span>
      <span className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
        {label}
      </span>
    </label>
  );
}

export interface RangeSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  ariaLabel?: string;
  formatValue?: (value: number) => string;
  className?: string;
}

export function RangeSlider({
  value,
  min,
  max,
  step = 0.05,
  onChange,
  ariaLabel,
  formatValue,
  className = "",
}: RangeSliderProps) {
  const pct =
    max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  const display = formatValue ? formatValue(value) : `${Math.round(value * 100)}%`;

  return (
    <div className={`relative flex items-center gap-3 ${className}`}>
      <div className="relative flex-1 h-7 flex items-center">
        <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-5 w-5 rounded-full bg-white border-2 border-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.55)]"
          style={{ left: `${pct}%` }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={ariaLabel}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </div>
      <span className="inline-flex items-center justify-center rounded-full glass-card px-2.5 py-0.5 text-xs font-semibold tabular-nums text-zinc-800 dark:text-zinc-100 min-w-[48px]">
        {display}
      </span>
    </div>
  );
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  wrapperClassName?: string;
}

export function Select({
  children,
  className = "",
  wrapperClassName = "",
  ...rest
}: SelectProps) {
  return (
    <div className={`relative inline-flex items-center ${wrapperClassName}`}>
      <select
        className={`appearance-none glass-card min-h-[44px] sm:min-h-[40px] rounded-xl pl-3.5 pr-9 py-2 text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-100 focus:outline-none cursor-pointer [&>option]:bg-white dark:[&>option]:bg-zinc-900 ${className}`}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 h-4 w-4 text-zinc-500 dark:text-zinc-400"
      />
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
