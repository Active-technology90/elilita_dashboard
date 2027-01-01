
import { createPortal } from "react-dom";
import { Package, AlertCircle, Info } from "lucide-react";
import type { ToastType } from "../../hooks/useToast";

interface ToastProps {
  toast: { type: ToastType; message: string } | null;
  zIndex?: number;
}

const TOAST_STYLES: Record<ToastType, string> = {
  success: "border-green-200 bg-green-50 text-green-800",
  error: "border-red-200 bg-red-50 text-red-800",
  info: "border-blue-200 bg-blue-50 text-blue-800",
};

export function Toast({ toast, zIndex = 999999 }: ToastProps) {
  if (!toast || typeof document === "undefined") return null;

  const Icon =
    toast.type === "success"
      ? Package
      : toast.type === "info"
        ? Info
        : AlertCircle;

  return createPortal(
    <div
      className="pointer-events-none fixed inset-x-0 top-4 flex justify-end px-4 sm:px-6 animate-in slide-in-from-top-2"
      style={{ zIndex }}
    >
      <div
        role={toast.type === "error" ? "alert" : "status"}
        aria-live={toast.type === "error" ? "assertive" : "polite"}
        className={`pointer-events-auto flex max-w-md items-center gap-2 rounded-lg border px-4 py-3 shadow-xl ${
          TOAST_STYLES[toast.type]
        }`}
      >
        <Icon className="h-5 w-5 shrink-0" />

        <span className="text-sm font-medium break-words">
          {toast.message}
        </span>
      </div>
    </div>,
    document.body
  );
}
