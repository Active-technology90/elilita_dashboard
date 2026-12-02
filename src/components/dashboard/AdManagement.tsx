// src/components/dashboard/ads/AdManagement.tsx
import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "react-i18next";
import {
  Loader2,
  Plus,
  Trash2,
  Pencil,
  X,
  Search,
  LayoutDashboard,
  Activity,
  Image as ImageIcon,
  Globe,
  AlertTriangle,
  Upload,
  ChevronLeft,
  ChevronRight,
  Megaphone,
  MegaphoneOff,
  CircleCheck,
  CircleAlert,
  Info,
  Ruler,
  FileImage,
  HardDrive,
  Sliders,
  CreditCard,
  Home,
  Store,
  Building2,
  Check,
  Zap,
} from "lucide-react";
import { useReadOnly } from "./AdminDashboard";
import { useAuth } from "../../context/authContext";
import {
  getAds,
  createAd,
  updateAd,
  deleteAd,
  getCompanyAds,
  createCompanyAd,
  updateCompanyAd,
  deleteCompanyAd,
  getAdminAdPageSettings,
  getAdPricing,
  updateAdminAdPageSetting,
  initializeAdPayment,
  verifyAdPayment,
} from "../../services/api";
import { useCurrentCompany } from "../../context/CurrentCompanyContext";
import PageHeader from "../ui/PageHeader";
import i18n from "../../i18n";

// ----------------------------------------------------------------------
// Centralized image URL resolver
// ----------------------------------------------------------------------
const MEDIA_BASE = "https://backend.elilitapp.com";

function resolveAdImageUrl(path?: string | null): string {
  if (!path) return "";
  const trimmed = String(path).trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:")
  ) {
    return trimmed;
  }
  const cleaned = trimmed.replace(/^\/+/, "");
  if (cleaned.startsWith("media/")) return `${MEDIA_BASE}/${cleaned}`;
  return `${MEDIA_BASE}/media/${cleaned}`;
}

// ----------------------------------------------------------------------
// Language-aware currency formatter
//   en → "ETB 1,220.00"
//   am → "1,220.00 ብር"
// ----------------------------------------------------------------------
function formatCurrency(
  amount: number | string,
  options: { decimals?: number } = {},
): string {
  const decimals = options.decimals ?? 2;
  const num = Number(amount || 0);
  const formatted = num.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return i18n.language === "am" ? `${formatted} ብር` : `ETB ${formatted}`;
}

// ----------------------------------------------------------------------
// Recommended ad image spec — REQUIRED
// ----------------------------------------------------------------------
const AD_IMAGE_SPEC = {
  width: 1200,
  height: 400,
  ratio: "3:1",
  maxSizeMB: 2,
  formats: ["image/jpeg", "image/png", "image/webp"],
  formatLabel: "JPG, PNG, or WebP",
} as const;

const TARGET_ASPECT = AD_IMAGE_SPEC.width / AD_IMAGE_SPEC.height;
const ASPECT_TOLERANCE = 0.05;

interface ImageDimensionCheck {
  ok: boolean;
  width: number;
  height: number;
  aspect: number;
  reason?: string;
  severity: "error" | "warning" | "ok";
}

async function checkImageDimensions(file: File): Promise<ImageDimensionCheck> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const aspect = w / h;
      const diff = Math.abs(aspect - TARGET_ASPECT) / TARGET_ASPECT;
      if (diff <= ASPECT_TOLERANCE) {
        resolve({ ok: true, width: w, height: h, aspect, severity: "ok" });
        return;
      }
      const direction =
        aspect > TARGET_ASPECT ? i18n.t("ads:wider") : i18n.t("ads:taller");
      resolve({
        ok: false,
        width: w,
        height: h,
        aspect,
        severity: "error",
        reason: i18n.t("ads:imageDimensionError", {
          w,
          h,
          direction,
          targetW: AD_IMAGE_SPEC.width,
          targetH: AD_IMAGE_SPEC.height,
          ratio: AD_IMAGE_SPEC.ratio,
        }),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({
        ok: false,
        width: 0,
        height: 0,
        aspect: 0,
        severity: "error",
        reason: i18n.t("ads:imageReadError"),
      });
    };
    img.src = url;
  });
}

// ----------------------------------------------------------------------
// Types
// ----------------------------------------------------------------------
interface AdPlacement {
  id: number;
  page_name: string;
  page_name_display?: string;
  start_date: string;
  end_date: string;
  price: number | string;
  payment_status: "pending" | "paid" | "exempt";
  tx_ref?: string;
  is_active: boolean;
  is_currently_running?: boolean;
}

interface Ad {
  id: number;
  company: number;
  company_name: string;
  company_slug: string;
  title: string;
  image: string;
  target_link?: string;
  target_pages: string[];
  placements?: AdPlacement[];
  unpaid_placement_cost?: number | string;
  start_date?: string;
  end_date?: string;
  total_cost?: string | number;
  payment_status?: "pending" | "paid" | "exempt";
  tx_ref?: string;
  is_active: boolean;
}

type ToastType = "success" | "error" | "info";

interface ToastState {
  message: string;
  type: ToastType;
  visible: boolean;
}

// ----------------------------------------------------------------------
// Placement definitions — translated via keys
// ----------------------------------------------------------------------
const PLACEMENT_OPTIONS = [
  { id: "home", labelKey: "placementHomeLabel", descKey: "placementHomeDesc" },
  {
    id: "companies_list",
    labelKey: "placementCompaniesListLabel",
    descKey: "placementCompaniesListDesc",
  },
  {
    id: "company_detail",
    labelKey: "placementCompanyDetailLabel",
    descKey: "placementCompanyDetailDesc",
  },
] as const;

// ----------------------------------------------------------------------
// Toast System
// ----------------------------------------------------------------------
const useToast = () => {
  const [toast, setToast] = useState<ToastState>({
    message: "",
    type: "info",
    visible: false,
  });
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (type: ToastType, message: string, duration = 3000) => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      setToast({ message, type, visible: true });
      timeoutRef.current = setTimeout(() => {
        setToast((prev) => ({ ...prev, visible: false }));
      }, duration);
    },
    [],
  );

  const hideToast = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setToast((prev) => ({ ...prev, visible: false }));
  }, []);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  return { toast, showToast, hideToast };
};

const Toast = ({
  toast,
  onHide,
}: {
  toast: ToastState;
  onHide: () => void;
}) => {
  useEffect(() => {
    if (toast.visible) {
      const timer = setTimeout(() => onHide(), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast.visible, onHide]);

  if (!toast.visible) return null;

  const icons = {
    success: <CircleCheck className="w-5 h-5 text-emerald-500" />,
    error: <CircleAlert className="w-5 h-5 text-red-500" />,
    info: <Info className="w-5 h-5 text-blue-500" />,
  };
  const bgColors = {
    success: "bg-white border-emerald-200",
    error: "bg-white border-red-200",
    info: "bg-white border-blue-200",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 50, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 20, scale: 0.9 }}
      className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border ${bgColors[toast.type]} backdrop-blur-sm bg-white/90`}
    >
      {icons[toast.type]}
      <span className="text-sm font-medium text-gray-800">{toast.message}</span>
      <button
        onClick={onHide}
        className="ml-2 text-gray-400 hover:text-gray-600 transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    </motion.div>
  );
};

// ----------------------------------------------------------------------
// Constants
// ----------------------------------------------------------------------
const ITEMS_PER_PAGE = 6;

// ----------------------------------------------------------------------
// Reusable UI
// ----------------------------------------------------------------------
const Button: React.FC<{
  children: React.ReactNode;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
  className?: string;
  disabled?: boolean;
}> = ({
  children,
  onClick,
  type = "button",
  variant = "primary",
  size = "md",
  isLoading = false,
  className = "",
  disabled = false,
}) => {
  const base =
    "inline-flex items-center justify-center gap-2 font-medium transition-all duration-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed";
  const variants = {
    primary:
      "bg-secondary text-white shadow-md hover:shadow-lg focus:ring-[#674FA3]",
    secondary:
      "bg-gray-100 text-gray-700 hover:bg-gray-200 focus:ring-gray-500",
    outline:
      "border border-gray-300 bg-transparent text-gray-700 hover:bg-gray-50 focus:ring-gray-500",
    ghost: "text-gray-600 hover:bg-gray-100 focus:ring-gray-500",
    danger: "bg-red-600 text-white hover:bg-red-700 focus:ring-red-500",
  };
  const sizes = {
    sm: "px-3 py-1.5 text-sm",
    md: "px-4 py-2 text-sm",
    lg: "px-5 py-2.5 text-base",
  };
  return (
    <button
      type={type}
      onClick={onClick}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled || isLoading}
    >
      {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
};

const Input: React.FC<{
  label?: string;
  type?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  required?: boolean;
  error?: string;
}> = ({
  label,
  type = "text",
  value,
  onChange,
  placeholder,
  required,
  error,
}) => (
  <div className="space-y-1.5">
    {label && (
      <label className="block text-sm font-medium text-gray-700">{label}</label>
    )}
    <input
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      required={required}
      className={`w-full px-4 py-2.5 border rounded-xl bg-white text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-secondary transition-all ${
        error ? "border-red-300 focus:ring-red-500" : "border-gray-200"
      }`}
    />
    {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
  </div>
);

const Badge: React.FC<{
  children: React.ReactNode;
  variant?: "active" | "inactive" | "info" | "pending" | "warning";
}> = ({ children, variant = "info" }) => {
  const styles = {
    active: "bg-emerald-100 text-emerald-700",
    inactive: "bg-gray-100 text-gray-600",
    info: "bg-blue-100 text-blue-700",
    pending: "bg-amber-100 text-amber-800 border border-amber-200",
    warning: "bg-yellow-100 text-yellow-800",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${styles[variant]}`}
    >
      {children}
    </span>
  );
};

const StatCard: React.FC<{
  title: string;
  value: number;
  icon: React.ElementType;
  color: string;
}> = ({ title, value, icon: Icon, color }) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3 }}
    className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 hover:shadow-md transition-all hover:-translate-y-0.5"
  >
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm font-medium text-gray-500">{title}</p>
        <p className="text-3xl font-bold text-gray-900 mt-1">{value}</p>
      </div>
      <div className={`p-3 rounded-xl bg-gradient-to-br ${color} shadow-sm`}>
        <Icon className="w-6 h-6 text-white" />
      </div>
    </div>
  </motion.div>
);

const ImageSpecInfo: React.FC = () => {
  const { t } = useTranslation("ads");
  return (
    <div className="rounded-2xl border border-secondary/15 bg-gradient-to-br from-secondary/[0.04] via-white to-secondary/[0.02] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-white shadow-sm shadow-secondary/20">
          <ImageIcon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-gray-900 sm:text-base">
            {t("imageSpecTitle")}
          </h3>
          <p className="mt-0.5 text-xs text-gray-500 sm:text-[13px]">
            {t("imageSpecDesc")}
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <div className="group flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-3 transition-all duration-200 hover:border-secondary/30 hover:shadow-sm">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary/10 text-secondary transition-colors group-hover:bg-secondary group-hover:text-white">
            <Ruler className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              {t("dimensions")}
            </p>
            <p className="mt-0.5 truncate text-xs font-bold text-gray-900 sm:text-sm">
              {AD_IMAGE_SPEC.width} × {AD_IMAGE_SPEC.height} px
            </p>
          </div>
        </div>
        <div className="group flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-3 transition-all duration-200 hover:border-secondary/30 hover:shadow-sm">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary/10 text-secondary transition-colors group-hover:bg-secondary group-hover:text-white">
            <FileImage className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              {t("ratioFormat")}
            </p>
            <p className="mt-0.5 truncate text-xs font-bold text-gray-900 sm:text-sm">
              {AD_IMAGE_SPEC.ratio} · {AD_IMAGE_SPEC.formatLabel}
            </p>
          </div>
        </div>
        <div className="group flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-3 transition-all duration-200 hover:border-secondary/30 hover:shadow-sm">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary/10 text-secondary transition-colors group-hover:bg-secondary group-hover:text-white">
            <HardDrive className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
              {t("maxFileSize")}
            </p>
            <p className="mt-0.5 truncate text-xs font-bold text-gray-900 sm:text-sm">
              {AD_IMAGE_SPEC.maxSizeMB} MB
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

const ImageUploader: React.FC<{
  onFileChange: (file: File | null) => void;
  previewUrl?: string | null;
  existingImage?: string;
  error?: string;
}> = ({ onFileChange, previewUrl, existingImage, error }) => {
  const { t } = useTranslation("ads");
  const [preview, setPreview] = useState<string | null>(
    previewUrl || resolveAdImageUrl(existingImage) || null,
  );
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [dimCheck, setDimCheck] = useState<ImageDimensionCheck | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setImageFailed(false);
    if (previewUrl) {
      setPreview(previewUrl);
      setDimCheck(null);
      setPendingFile(null);
    } else {
      const resolved = resolveAdImageUrl(existingImage);
      setPreview(resolved || null);
      setDimCheck(null);
      setPendingFile(null);
    }
  }, [previewUrl, existingImage]);

  const validateFile = (file: File): string | null => {
    if (!AD_IMAGE_SPEC.formats.includes(file.type as any)) {
      return t("unsupportedFormat", { formats: AD_IMAGE_SPEC.formatLabel });
    }
    if (file.size > AD_IMAGE_SPEC.maxSizeMB * 1024 * 1024) {
      return t("fileTooLarge", { size: AD_IMAGE_SPEC.maxSizeMB });
    }
    return null;
  };

  const handleFile = async (file: File) => {
    const err = validateFile(file);
    if (err) {
      setFileError(err);
      setDimCheck(null);
      setPendingFile(null);
      setPreview(null);
      onFileChange(null);
      return;
    }
    const check = await checkImageDimensions(file);
    setDimCheck(check);
    if (check.severity === "error" || !check.ok) {
      setFileError(check.reason || t("invalidDimensions"));
      setPendingFile(null);
      setPreview(null);
      onFileChange(null);
      return;
    }
    setFileError(null);
    setImageFailed(false);
    const reader = new FileReader();
    reader.onloadend = () => setPreview(reader.result as string);
    reader.readAsDataURL(file);
    setPendingFile(file);
    onFileChange(file);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };
  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const onDragLeave = () => setIsDragging(false);
  const clearImage = () => {
    onFileChange(null);
    setPreview(null);
    setFileError(null);
    setImageFailed(false);
    setDimCheck(null);
    setPendingFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="space-y-3">
      <div>
        <label className="block text-sm font-medium text-gray-700">
          {t("adImage")} <span className="text-red-500">*</span>
        </label>
        <p className="mt-0.5 text-xs text-gray-500">
          {t("required", {
            width: AD_IMAGE_SPEC.width,
            height: AD_IMAGE_SPEC.height,
            ratio: AD_IMAGE_SPEC.ratio,
            formats: AD_IMAGE_SPEC.formatLabel,
            size: AD_IMAGE_SPEC.maxSizeMB,
          })}
        </p>
      </div>
      <ImageSpecInfo />
      <div
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        className={`relative w-full rounded-xl overflow-hidden transition-all duration-200 ${
          isDragging ? "ring-2 ring-secondary ring-offset-2 bg-[#674FA3]/5" : ""
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={AD_IMAGE_SPEC.formats.join(",")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
            e.target.value = "";
          }}
          className="hidden"
        />
        {!preview ? (
          <div
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all hover:bg-gray-50 ${
              isDragging ? "border-secondary bg-[#674FA3]/5" : "border-gray-200"
            }`}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="mx-auto h-10 w-10 text-gray-400" />
            <p className="mt-2 text-sm font-medium text-gray-700">
              {t("dragDrop")}
            </p>
            <p className="mt-1 text-xs text-gray-400">
              {t("dragDropHint", {
                formats: AD_IMAGE_SPEC.formatLabel,
                size: AD_IMAGE_SPEC.maxSizeMB,
              })}
            </p>
            <div className="mx-auto mt-4 flex max-w-xs items-center justify-center">
              <div
                className="w-full rounded-lg border border-dashed border-secondary/30 bg-secondary/[0.03]"
                style={{ aspectRatio: "3 / 1" }}
              >
                <div className="flex h-full items-center justify-center">
                  <span className="text-[10px] font-medium text-secondary/60">
                    {t("requiredArea", { ratio: AD_IMAGE_SPEC.ratio })}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative group">
            <div
              className="w-full overflow-hidden rounded-xl border border-gray-200 bg-gray-50 flex items-center justify-center"
              style={{ aspectRatio: "3 / 1" }}
            >
              {imageFailed ? (
                <div className="text-center">
                  <ImageIcon className="mx-auto h-8 w-8 text-gray-400" />
                  <p className="mt-1 text-xs text-gray-500">
                    {t("imageFailed")}
                  </p>
                </div>
              ) : (
                <img
                  src={preview}
                  alt="Preview"
                  onError={() => setImageFailed(true)}
                  className="h-full w-full object-contain"
                />
              )}
            </div>
            <div className="absolute inset-x-0 bottom-0 rounded-b-xl bg-black/55 p-3 flex items-center justify-center gap-3 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="bg-white px-4 py-2 rounded-xl text-sm font-medium text-gray-800 hover:bg-gray-100"
              >
                <Upload className="w-4 h-4 inline mr-1" />
                {t("changeImage")}
              </button>
              <button
                type="button"
                onClick={clearImage}
                className="bg-white px-4 py-2 rounded-xl text-sm font-medium text-red-600 hover:bg-gray-100"
              >
                <Trash2 className="w-4 h-4 inline mr-1" />
                {t("remove")}
              </button>
            </div>
          </div>
        )}
      </div>

      {dimCheck && preview && pendingFile && dimCheck.ok && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3">
          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-emerald-900">
              {t("perfectSize", {
                width: dimCheck.width,
                height: dimCheck.height,
              })}
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-700">
              {t("perfectSizeDesc", { ratio: AD_IMAGE_SPEC.ratio })}
            </p>
          </div>
        </div>
      )}

      {pendingFile && pendingFile.size > 1.5 * 1024 * 1024 && (
        <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-blue-900">
              {t("largeFile", {
                size: (pendingFile.size / 1024 / 1024).toFixed(2),
              })}
            </p>
            <p className="mt-0.5 text-[11px] text-blue-700">
              {t("largeFileDesc")}
            </p>
          </div>
        </div>
      )}

      {(fileError || error) && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-red-900">
              {t("imageUploadBlocked")}
            </p>
            <p className="mt-0.5 text-[11px] leading-5 text-red-800">
              {fileError || error}
            </p>
            <p className="mt-1.5 text-[11px] font-medium text-red-900">
              {t("resizeHint", {
                width: AD_IMAGE_SPEC.width,
                height: AD_IMAGE_SPEC.height,
              })}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

// ----------------------------------------------------------------------
// Ad Card — currency + status pills localized
// ----------------------------------------------------------------------
const AdCard: React.FC<{
  ad: Ad;
  onEdit: (ad: Ad) => void;
  onDelete: (ad: Ad) => void;
  onPay?: (ad: Ad) => void;
  isPaying?: boolean;
  isReadOnly: boolean;
  isSuperAdmin: boolean;
}> = ({ ad, onEdit, onDelete, onPay, isPaying, isReadOnly, isSuperAdmin }) => {
  const { t } = useTranslation("ads");
  const [imageFailed, setImageFailed] = useState(false);
  const imageUrl = resolveAdImageUrl(ad.image);

  useEffect(() => {
    setImageFailed(false);
  }, [ad.image]);

  const paymentVariant =
    ad.payment_status === "paid"
      ? "active"
      : ad.payment_status === "pending"
        ? "pending"
        : "info";
  const paymentLabel =
    ad.payment_status === "paid"
      ? t("paymentPaid")
      : ad.payment_status === "pending"
        ? t("paymentUnpaid")
        : t("paymentExempt");

  const now = Date.now();
  const isWithinWindow = (start?: string | null, end?: string | null) => {
    const startMs = start ? new Date(start).getTime() : 0;
    const endMs = end ? new Date(end).getTime() : Infinity;
    return startMs <= now && now < endMs;
  };

  const hasLivePlacement =
    ad.placements && ad.placements.length > 0
      ? ad.placements.some(
          (p) =>
            p.is_active &&
            (p.payment_status === "paid" || p.payment_status === "exempt") &&
            isWithinWindow(p.start_date, p.end_date),
        )
      : isWithinWindow(ad.start_date, ad.end_date);

  const runtimeVariant = !ad.is_active
    ? "inactive"
    : hasLivePlacement
      ? "active"
      : "inactive";
  const runtimeLabel = !ad.is_active
    ? t("statusInactive")
    : hasLivePlacement
      ? t("statusLive")
      : t("expiredLabel");

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ y: -6 }}
      transition={{ duration: 0.2 }}
      className="group bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-xl transition-all duration-300 flex flex-col h-full"
    >
      <div
        className="relative w-full overflow-hidden bg-gray-100 flex items-center justify-center shrink-0"
        style={{ aspectRatio: "3 / 1" }}
      >
        {imageUrl && !imageFailed ? (
          <img
            src={imageUrl}
            alt={ad.title}
            onError={() => setImageFailed(true)}
            className="h-full w-full object-contain transition-transform duration-500"
          />
        ) : (
          <div className="text-center">
            <ImageIcon className="mx-auto h-8 w-8 text-gray-400" />
            <p className="mt-1 text-xs text-gray-400">
              {imageFailed ? t("imageFailed") : t("noImage")}
            </p>
          </div>
        )}
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          {ad.payment_status && (
            <Badge variant={paymentVariant}>{paymentLabel}</Badge>
          )}
          {ad.payment_status !== "pending" && (
            <Badge variant={runtimeVariant}>{runtimeLabel}</Badge>
          )}
        </div>
      </div>

      <div className="p-5 flex flex-col flex-1">
        <div>
          <h3 className="font-semibold text-lg text-gray-900 mb-1 truncate">
            {ad.title}
          </h3>
          {isSuperAdmin && (
            <p className="text-xs font-medium text-gray-500 mb-1 truncate">
              {ad?.company_name}
            </p>
          )}

          {/* Placements Status Pills — all text now translated */}
          {ad.placements &&
          ad.placements.filter((p) => p.is_active).length > 0 ? (
            <div className="flex flex-wrap gap-1.5 mb-2.5">
              {ad.placements
                .filter((p) => p.is_active)
                .map((p) => {
                  const remainingDays = p.end_date
                    ? Math.max(
                        0,
                        Math.ceil(
                          (new Date(p.end_date).getTime() - Date.now()) /
                            (1000 * 60 * 60 * 24),
                        ),
                      )
                    : 0;
                  const isExpired = remainingDays === 0;

                  let badgeClass =
                    "bg-emerald-50 text-emerald-700 border-emerald-200";
                  let statusLabel = t("liveWithDays", { days: remainingDays });

                  if (p.payment_status === "pending") {
                    badgeClass = "bg-amber-50 text-amber-800 border-amber-200";
                    statusLabel = t("unpaidWithPrice", {
                      price: formatCurrency(p.price, { decimals: 0 }),
                    });
                  } else if (isExpired) {
                    badgeClass = "bg-gray-100 text-gray-500 border-gray-200";
                    statusLabel =
                      p.payment_status === "exempt"
                        ? `${t("exemptLabel")} · ${t("expiredLabel")}`
                        : t("expiredLabel");
                  } else if (p.payment_status === "exempt") {
                    badgeClass = "bg-blue-50 text-blue-700 border-blue-200";
                    statusLabel = `${t("exemptLabel")} (${remainingDays}d)`;
                  }

                  return (
                    <span
                      key={p.id}
                      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md border ${badgeClass}`}
                    >
                      <span className="capitalize">
                        {p.page_name_display || p.page_name.replace("_", " ")}
                      </span>
                      : {statusLabel}
                    </span>
                  );
                })}
            </div>
          ) : ad.target_pages && ad.target_pages.length > 0 ? (
            <div className="flex flex-wrap gap-1 mb-2">
              {ad.target_pages.map((p) => (
                <span
                  key={p}
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-secondary/[0.06] text-secondary capitalize"
                >
                  {p.replace("_", " ")}
                </span>
              ))}
            </div>
          ) : null}

          {ad.target_link && (
            <a
              href={ad.target_link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center text-sm text-secondary hover:underline gap-1 mb-3"
            >
              <Globe className="w-3.5 h-3.5" />{" "}
              {ad.target_link.replace(/^https?:\/\//, "")}
            </a>
          )}
        </div>

        <div className="mt-auto pt-2">
          {(() => {
            const unpaidFee = Number(
              ad.unpaid_placement_cost !== undefined
                ? ad.unpaid_placement_cost
                : ad.payment_status === "pending"
                  ? ad.total_cost || 0
                  : 0,
            );
            if (unpaidFee <= 0) return null;
            return (
              <div className="mb-3 p-3 rounded-xl bg-amber-50/80 border border-amber-200 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-amber-950">
                    {t("fee", {
                      amount: formatCurrency(ad.total_cost || 0),
                    })}
                  </p>
                  <p className="text-[10px] text-amber-700">
                    {t("paymentRequired")}
                  </p>
                </div>
                {!isReadOnly && onPay && (
                  <Button
                    size="sm"
                    className="bg-[#F4C44E] text-[#4E3900] hover:bg-[#F0BC37] border border-[#E7C86E] shadow-sm text-xs font-bold"
                    isLoading={isPaying}
                    onClick={() => onPay(ad)}
                  >
                    <CreditCard className="w-3.5 h-3.5 mr-1" /> {t("payNow")}
                  </Button>
                )}
              </div>
            );
          })()}

          <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onEdit(ad)}
              disabled={isReadOnly}
            >
              <Pencil className="w-4 h-4 mr-1" /> {t("edit")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDelete(ad)}
              className="text-red-600 hover:bg-red-50"
              disabled={isReadOnly}
            >
              <Trash2 className="w-4 h-4 mr-1" /> {t("delete")}
            </Button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

// ----------------------------------------------------------------------
// Delete Modal
// ----------------------------------------------------------------------
const DeleteModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
}> = ({ isOpen, onClose, onConfirm, title }) => {
  const { t } = useTranslation("ads");
  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50"
            onClick={onClose}
          />
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-white rounded-2xl shadow-2xl z-50 p-6"
          >
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-2 text-red-600">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="text-lg font-semibold">
                  {t("deleteAdvertisement")}
                </h3>
              </div>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-gray-600">{t("deleteConfirm", { title })}</p>
            <div className="flex justify-end gap-3 mt-6">
              <Button variant="outline" onClick={onClose}>
                {t("cancel")}
              </Button>
              <Button variant="danger" onClick={onConfirm}>
                {t("delete")}
              </Button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

// ----------------------------------------------------------------------
// Form Modal
// ----------------------------------------------------------------------
const FormModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => Promise<void>;
  title: string;
  children: React.ReactNode;
  isSubmitting: boolean;
}> = ({ isOpen, onClose, onSubmit, title, children, isSubmitting }) => {
  const { t } = useTranslation("ads");
  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50"
            onClick={onClose}
          />
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 20 }}
            className="fixed inset-x-4 top-1/2 -translate-y-1/2 mx-auto w-auto max-w-3xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-2xl z-50"
          >
            <form onSubmit={onSubmit}>
              <div className="sticky top-0 bg-white/95 backdrop-blur-sm border-b border-gray-100 px-6 py-4 flex justify-between items-center z-10">
                <h2 className="text-xl font-bold text-gray-900">{title}</h2>
                <button
                  type="button"
                  onClick={onClose}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-6">{children}</div>
              <div className="sticky bottom-0 bg-white border-t border-gray-100 px-6 py-4 flex justify-end gap-3">
                <Button variant="outline" type="button" onClick={onClose}>
                  {t("cancel")}
                </Button>
                <Button type="submit" isLoading={isSubmitting}>
                  {t("save")}
                </Button>
              </div>
            </form>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

// ----------------------------------------------------------------------
// Search & Filter Bar
// ----------------------------------------------------------------------
const SearchFilterBar: React.FC<{
  searchQuery: string;
  onSearchChange: (query: string) => void;
  filterStatus: "all" | "active" | "inactive";
  onFilterChange: (status: "all" | "active" | "inactive") => void;
}> = ({ searchQuery, onSearchChange, filterStatus, onFilterChange }) => {
  const { t } = useTranslation("ads");
  return (
    <div className="sticky -top-6 z-[2] -mt-6 w-full bg-white pt-6">
      <div className="w-full rounded-xl border border-secondary/10 bg-white p-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.035)]">
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary/40" />
            <input
              type="text"
              placeholder={t("searchPlaceholder")}
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="h-10 w-full rounded-xl border border-secondary/15 bg-white pl-10 pr-4 text-sm text-secondary outline-none placeholder:text-secondary/35 focus:border-secondary/35 focus:ring-2 focus:ring-secondary/10"
            />
          </div>
          <div className="flex shrink-0 gap-2">
            {(["all", "active", "inactive"] as const).map((status) => (
              <motion.button
                key={status}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => onFilterChange(status)}
                className={`h-10 rounded-xl border px-4 text-xs font-semibold capitalize transition ${
                  filterStatus === status
                    ? "border-secondary bg-secondary text-white"
                    : "border-secondary/15 bg-white text-secondary hover:bg-secondary/[0.05]"
                }`}
              >
                {status === "all"
                  ? t("filterAll")
                  : status === "active"
                    ? t("filterActive")
                    : t("filterInactive")}
              </motion.button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const Pagination: React.FC<{
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}> = ({ currentPage, totalPages, onPageChange }) => {
  const { t } = useTranslation("ads");
  if (totalPages <= 1) return null;
  return (
    <div className="flex justify-center items-center gap-3 mt-10">
      <Button
        variant="outline"
        size="sm"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
      >
        <ChevronLeft className="w-4 h-4" /> {t("previous")}
      </Button>
      <span className="text-sm text-gray-500">
        {t("pageOf", { current: currentPage, total: totalPages })}
      </span>
      <Button
        variant="outline"
        size="sm"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
      >
        {t("next")} <ChevronRight className="w-4 h-4" />
      </Button>
    </div>
  );
};

const EmptyState: React.FC<{
  onCreateNew: () => void;
  isReadOnly: boolean;
}> = ({ onCreateNew, isReadOnly }) => {
  const { t } = useTranslation("ads");
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="text-center py-20 bg-white rounded-2xl border border-dashed border-gray-200"
    >
      <MegaphoneOff className="mx-auto h-14 w-14 text-gray-300" />
      <h3 className="mt-4 text-base font-semibold text-gray-900">
        {t("noAdsTitle")}
      </h3>
      <p className="mt-1 text-sm text-gray-500">{t("noAdsDesc")}</p>
      {!isReadOnly && (
        <div className="mt-6">
          <Button onClick={onCreateNew}>
            <Plus className="w-4 h-4 mr-2" /> {t("createAdvertisement")}
          </Button>
        </div>
      )}
    </motion.div>
  );
};

const LoadingSkeleton: React.FC = () => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
    {[...Array(6)].map((_, i) => (
      <div
        key={i}
        className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden animate-pulse"
      >
        <div className="w-full bg-gray-200" style={{ aspectRatio: "3 / 1" }} />
        <div className="p-5 space-y-3">
          <div className="h-6 bg-gray-200 rounded w-3/4" />
          <div className="h-4 bg-gray-200 rounded w-1/2" />
          <div className="flex justify-end gap-2 pt-4">
            <div className="h-8 w-16 bg-gray-200 rounded-lg" />
            <div className="h-8 w-16 bg-gray-200 rounded-lg" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

// ----------------------------------------------------------------------
// MAIN COMPONENT
// ----------------------------------------------------------------------
export default function AdManagement() {
  const { t } = useTranslation("ads");
  const baseReadOnly = useReadOnly();
  const { user } = useAuth();
  const { toast, showToast, hideToast } = useToast();
  const { company } = useCurrentCompany();
  const [ads, setAds] = useState<Ad[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  // Form state
  const [title, setTitle] = useState("");
  const [targetLink, setTargetLink] = useState("");
  const [targetPages, setTargetPages] = useState<string[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isActive, setIsActive] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<{
    title?: string;
    image?: string;
  }>({});
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  // UI state
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [adToDelete, setAdToDelete] = useState<Ad | null>(null);

  // Ad Slot Limits state
  const [slotsModalOpen, setSlotsModalOpen] = useState(false);
  const [pageSettings, setPageSettings] = useState<any[]>([]);
  const [savingSlotId, setSavingSlotId] = useState<number | null>(null);
  const [isPayingAdId, setIsPayingAdId] = useState<number | null>(null);

  // Role determination
  const isSuperAdmin = !user?.memberships?.length;
  const companySlug = company?.slug ?? null;
  const companyRole = (() => {
    if (!user || !company?.slug) return "";
    if (isSuperAdmin) return "admin";
    const membership = user.memberships?.find(
      (m: any) => m.company_slug === company.slug,
    );
    return membership?.role || "";
  })();
  const isCompanyAdmin = !isSuperAdmin && Boolean(company?.slug);
  const canManageAds = isSuperAdmin || companyRole === "owner";
  const isReadOnly = baseReadOnly || !canManageAds;

  const [slotDrafts, setSlotDrafts] = useState<
    Record<number, { slots: number; price: number }>
  >({});

  const fetchPageSettings = useCallback(async () => {
    try {
      let res;
      if (isSuperAdmin) {
        res = await getAdminAdPageSettings();
      } else {
        res = await getAdPricing(
          companySlug ? { company_slug: companySlug } : undefined,
        );
      }
      const settingsList = res.data?.results || res.data || [];
      setPageSettings(settingsList);
      const drafts: Record<number, { slots: number; price: number }> = {};
      settingsList.forEach((s: any) => {
        drafts[s.id] = { slots: s.max_slots, price: Number(s.price || 0) };
      });
      setSlotDrafts(drafts);
    } catch (err) {
      console.error("Failed to load ad page settings", err);
    }
  }, [isSuperAdmin, companySlug]);

  const getPagePrice = useCallback(
    (pageName: string): number => {
      const s = pageSettings.find((p) => p.page_name === pageName);
      return Number(s?.price || 0);
    },
    [pageSettings],
  );

  const getEffectivePagePrice = useCallback(
    (pageName: string): number => {
      if (isSuperAdmin) return 0;
      if (pageName === "company_detail") {
        const s = pageSettings.find((p) => p.page_name === "company_detail");
        if (s?.has_free_slot) return 0;
      }
      return getPagePrice(pageName);
    },
    [isSuperAdmin, pageSettings, getPagePrice],
  );

  useEffect(() => {
    fetchPageSettings();
  }, [fetchPageSettings]);

  const handleSlotDraftChange = (
    id: number,
    field: "slots" | "price",
    val: number,
  ) => {
    setSlotDrafts((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] || { slots: 1, price: 0 }),
        [field]: isNaN(val) ? 0 : val,
      },
    }));
  };

  const isRowModified = (setting: any) => {
    const draft = slotDrafts[setting.id];
    if (!draft) return false;
    return (
      draft.slots !== setting.max_slots ||
      draft.price !== Number(setting.price || 0)
    );
  };

  const handleUpdateSlotSetting = async (
    settingId: number,
    max_slots: number,
    price: number,
  ) => {
    setSavingSlotId(settingId);
    try {
      await updateAdminAdPageSetting(settingId, { max_slots, price });
      showToast("success", t("slotsUpdated"));
      await fetchPageSettings();
    } catch (err: any) {
      showToast("error", t("slotsUpdateFailed"));
    } finally {
      setSavingSlotId(null);
    }
  };

  const saveSettingRow = async (setting: any) => {
    if (!isRowModified(setting)) return;
    const draft = slotDrafts[setting.id] || {
      slots: setting.max_slots,
      price: Number(setting.price || 0),
    };
    if (draft.slots < 1) {
      showToast("error", t("slotsMinError"));
      return;
    }
    if (draft.price < 0) {
      showToast("error", t("priceNegativeError"));
      return;
    }
    await handleUpdateSlotSetting(setting.id, draft.slots, draft.price);
  };

  const fetchAds = useCallback(async () => {
    try {
      setIsLoading(true);
      let response;
      if (isCompanyAdmin && companySlug) {
        response = await getCompanyAds(companySlug);
      } else {
        response = await getAds();
      }
      const adsList = Array.isArray(response.data)
        ? response.data
        : response.data?.results || [];
      setAds(adsList);
    } catch (error) {
      showToast("error", t("loadFailed"));
    } finally {
      setIsLoading(false);
    }
  }, [isCompanyAdmin, companySlug, showToast, t]);

  useEffect(() => {
    fetchAds();
  }, [fetchAds]);

  const handlePayAd = async (ad: Ad) => {
    setIsPayingAdId(ad.id);
    try {
      const returnUrl = window.location.origin + window.location.pathname;
      const res = await initializeAdPayment(ad.id, returnUrl);
      if (res.data?.checkout_url) {
        window.location.href = res.data.checkout_url;
      } else if (res.data?.status === "paid") {
        showToast("success", t("paymentActivated"));
        await fetchAds();
      }
    } catch (err: any) {
      showToast("error", err.response?.data?.error || t("paymentInitFailed"));
    } finally {
      setIsPayingAdId(null);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const adTxRef = params.get("ad_tx_ref");
    if (adTxRef) {
      verifyAdPayment(adTxRef)
        .then((res) => {
          showToast("success", res.data?.message || t("paymentVerified"));
          params.delete("ad_tx_ref");
          const newUrl =
            window.location.pathname +
            (params.toString() ? `?${params.toString()}` : "");
          window.history.replaceState({}, document.title, newUrl);
          fetchAds();
        })
        .catch((err) => {
          showToast(
            "error",
            err.response?.data?.error || t("paymentVerifyFailed"),
          );
        });
    }
  }, [fetchAds, showToast, t]);

  const handleDeleteClick = useCallback(
    (ad: Ad) => {
      if (isReadOnly) return;
      setAdToDelete(ad);
      setDeleteModalOpen(true);
    },
    [isReadOnly],
  );

  const confirmDelete = useCallback(async () => {
    if (adToDelete && !isReadOnly) {
      try {
        if (isCompanyAdmin && companySlug) {
          await deleteCompanyAd(companySlug, adToDelete.id);
        } else {
          await deleteAd(adToDelete.id);
        }
        setAds((prev) => prev.filter((ad) => ad.id !== adToDelete.id));
        showToast("success", t("deleteSuccess"));
      } catch (error) {
        showToast("error", t("deleteFailed"));
      } finally {
        setDeleteModalOpen(false);
        setAdToDelete(null);
      }
    }
  }, [adToDelete, isReadOnly, isCompanyAdmin, companySlug, showToast, t]);

  const handleStartDateChange = useCallback((val: string) => {
    setStartDate(val);
    if (val) {
      const d = new Date(val);
      d.setDate(d.getDate() + 7);
      setEndDate(d.toISOString().slice(0, 10));
    }
  }, []);

  const openCreateModal = useCallback(() => {
    if (isReadOnly) return;
    const today = new Date();
    const defaultEnd = new Date(today);
    defaultEnd.setDate(defaultEnd.getDate() + 7);
    setEditingId(null);
    setTitle("");
    setTargetLink("");
    setTargetPages([]);
    setStartDate(today.toISOString().slice(0, 10));
    setEndDate(defaultEnd.toISOString().slice(0, 10));
    setIsActive(true);
    setImageFile(null);
    setImagePreview(null);
    setFormErrors({});
    setModalOpen(true);
  }, [isReadOnly]);

  const openEditModal = useCallback(
    (ad: Ad) => {
      if (isReadOnly) return;
      setEditingId(ad.id);
      setTitle(ad.title);
      setTargetLink(ad.target_link || "");
      setTargetPages(ad.target_pages);
      setStartDate(ad.start_date ? ad.start_date.slice(0, 10) : "");
      setEndDate(ad.end_date ? ad.end_date.slice(0, 10) : "");
      setIsActive(ad.is_active);
      setImageFile(null);
      setImagePreview(null);
      setFormErrors({});
      setModalOpen(true);
    },
    [isReadOnly],
  );

  const validateForm = useCallback(() => {
    const errors: { title?: string; image?: string } = {};
    if (!title.trim()) errors.title = t("titleRequired");
    if (!editingId && !imageFile)
      errors.image = t("imageRequiredError", {
        width: AD_IMAGE_SPEC.width,
        height: AD_IMAGE_SPEC.height,
        ratio: AD_IMAGE_SPEC.ratio,
      });
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }, [title, editingId, imageFile, t]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (isReadOnly) return;
      if (!validateForm()) return;
      setIsSubmitting(true);
      const formData = new FormData();
      formData.append("title", title);
      formData.append("is_active", String(isActive));
      if (imageFile) formData.append("image", imageFile);
      formData.append("target_pages", JSON.stringify(targetPages));
      formData.append("target_link", targetLink || "");
      if (isSuperAdmin && startDate) {
        formData.append("start_date", `${startDate}T00:00:00Z`);
        if (endDate) formData.append("end_date", `${endDate}T23:59:59Z`);
      }
      try {
        if (editingId) {
          if (isCompanyAdmin && companySlug) {
            await updateCompanyAd(companySlug, editingId, formData);
          } else {
            await updateAd(editingId, formData);
          }
          showToast("success", t("updateSuccess"));
        } else {
          if (isCompanyAdmin && companySlug) {
            await createCompanyAd(companySlug, formData);
          } else {
            await createAd(formData);
          }
          showToast("success", t("createSuccess"));
        }
        setModalOpen(false);
        fetchAds();
      } catch (error: any) {
        const isTimeout =
          error?.code === "ECONNABORTED" ||
          /timeout/i.test(error?.message || "");
        showToast("error", isTimeout ? t("uploadTimeout") : t("saveFailed"));
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      isReadOnly,
      validateForm,
      title,
      isActive,
      imageFile,
      targetPages,
      targetLink,
      startDate,
      endDate,
      editingId,
      isCompanyAdmin,
      companySlug,
      showToast,
      fetchAds,
      t,
    ],
  );

  const handleImageChange = useCallback((file: File | null) => {
    setImageFile(file);
    if (file) {
      setImagePreview(URL.createObjectURL(file));
    } else {
      setImagePreview(null);
    }
  }, []);

  const filteredAds = ads.filter((ad) => {
    const matchesSearch = ad.title
      .toLowerCase()
      .includes(searchQuery.toLowerCase());
    const matchesStatus =
      filterStatus === "all"
        ? true
        : filterStatus === "active"
          ? ad.is_active
          : !ad.is_active;
    return matchesSearch && matchesStatus;
  });
  const totalPages = Math.ceil(filteredAds.length / ITEMS_PER_PAGE);
  const paginatedAds = filteredAds.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE,
  );
  const totalCount = ads.length;
  const activeCount = ads.filter((ad) => ad.is_active).length;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200/80 p-4 sm:p-6 lg:p-8">
      <div className="w-full">
        <PageHeader
          title={
            isCompanyAdmin ? t("pageTitleCompany") : t("pageTitleSuperAdmin")
          }
          description={
            isCompanyAdmin ? t("pageDescCompany") : t("pageDescSuperAdmin")
          }
          icon={Megaphone}
          loading={isLoading && ads.length === 0}
          badge={
            isReadOnly ? (
              <span className="inline-flex items-center rounded-full border border-gray-200 bg-gray-100 px-2.5 py-1 text-[10px] font-semibold text-gray-600 sm:text-xs">
                {t("viewOnly")}
              </span>
            ) : undefined
          }
          actions={
            <div className="flex items-center gap-2">
              {isSuperAdmin && (
                <Button
                  onClick={() => setSlotsModalOpen(true)}
                  size="md"
                  variant="outline"
                  className="w-full shadow-sm sm:w-auto"
                >
                  <Sliders className="h-4 w-4 shrink-0" />
                  <span>{t("slotLimitsPricing")}</span>
                </Button>
              )}
              {!isReadOnly && (
                <Button
                  onClick={openCreateModal}
                  size="md"
                  className="w-full shadow-sm sm:w-auto"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span>{t("newAd")}</span>
                </Button>
              )}
            </div>
          }
          actionMobile={
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              {isSuperAdmin && (
                <Button
                  onClick={() => setSlotsModalOpen(true)}
                  size="md"
                  variant="outline"
                  className="w-full justify-center gap-2 shadow-sm sm:w-auto"
                >
                  <Sliders className="h-4 w-4 shrink-0" />
                  <span>{t("pricingSlots")}</span>
                </Button>
              )}

              {!isReadOnly && (
                <Button
                  onClick={openCreateModal}
                  size="md"
                  className="w-full justify-center gap-2 shadow-sm sm:w-auto"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span>{t("new")}</span>
                </Button>
              )}
            </div>
          }
        />

        <div className="mb-6 hidden xs:grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title={t("totalAds")}
            value={totalCount}
            icon={LayoutDashboard}
            color="from-blue-500 to-blue-600"
          />
          <StatCard
            title={t("activeAds")}
            value={activeCount}
            icon={Activity}
            color="from-emerald-500 to-emerald-600"
          />
          <StatCard
            title={t("inactiveAds")}
            value={totalCount - activeCount}
            icon={ImageIcon}
            color="from-gray-500 to-gray-600"
          />
        </div>

        <SearchFilterBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          filterStatus={filterStatus}
          onFilterChange={setFilterStatus}
        />

        {isLoading ? (
          <LoadingSkeleton />
        ) : paginatedAds.length === 0 ? (
          <EmptyState onCreateNew={openCreateModal} isReadOnly={isReadOnly} />
        ) : (
          <>
            <div className="mt-2 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {paginatedAds.map((ad) => (
                <AdCard
                  key={ad.id}
                  ad={ad}
                  onEdit={openEditModal}
                  onDelete={handleDeleteClick}
                  onPay={handlePayAd}
                  isPaying={isPayingAdId === ad.id}
                  isReadOnly={isReadOnly}
                  isSuperAdmin={isSuperAdmin}
                />
              ))}
            </div>
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
          </>
        )}

        <DeleteModal
          isOpen={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          onConfirm={confirmDelete}
          title={adToDelete?.title || ""}
        />

        <FormModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          onSubmit={handleSubmit}
          title={
            editingId ? t("editAdvertisement") : t("createNewAdvertisement")
          }
          isSubmitting={isSubmitting}
        >
          <Input
            label={t("title")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("titlePlaceholder")}
            required
            error={formErrors.title}
          />
          {editingId && (
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isActive"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 text-secondary rounded border-gray-300 focus:ring-[#674FA3]"
                />
                <label
                  htmlFor="isActive"
                  className="text-sm font-medium text-gray-700 cursor-pointer"
                >
                  {t("activeLabel")}
                </label>
              </div>
            </div>
          )}
          <Input
            label={t("targetLink")}
            type="url"
            value={targetLink}
            onChange={(e) => setTargetLink(e.target.value)}
            placeholder={t("targetLinkPlaceholder")}
          />

          {/* Schedule Section — fully localized */}
          {isSuperAdmin ? (
            <div className="rounded-2xl border border-purple-200 bg-purple-50/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-purple-950">
                  {t("superAdminScheduleControl")}
                </span>
                <span className="text-[10px] text-purple-700 font-semibold bg-purple-100/80 px-2 py-0.5 rounded-md">
                  {t("auto7Days")}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    {t("startDate")}
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => handleStartDateChange(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-secondary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1">
                    {t("calculatedEndDate")}
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-secondary"
                  />
                </div>
              </div>
            </div>
          ) : !editingId ? (
            <div className="rounded-2xl border border-secondary/20 bg-secondary/[0.04] p-4 flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary/10 text-secondary border border-secondary/20">
                <Zap className="h-4 w-4" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold text-gray-900 tracking-tight">
                    {t("instantCampaignTitle")}
                  </h4>
                  <span className="text-[10px] font-bold text-secondary bg-secondary/15 px-2 py-0.5 rounded-full">
                    {t("instantCampaignBadge")}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-gray-600 leading-relaxed">
                  {t("instantCampaignDesc")}
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-blue-50/80 border border-blue-200 text-xs text-blue-900 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
              <div>
                <p className="font-bold text-blue-950">
                  {t("campaignSchedule7Day")}
                </p>
                <p className="mt-0.5 text-[11px] text-blue-800 leading-relaxed">
                  {t("campaignSchedule7DayDesc")}
                </p>
              </div>
            </div>
          )}

          {/* Placements Section — all strings + currency localized */}
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <label className="block text-sm font-bold text-gray-900">
                  {t("targetPlacements")}
                </label>
                <p className="text-xs text-gray-500">
                  {t("targetPlacementsDesc")}
                </p>
              </div>
              {(() => {
                const currentEditingAd = editingId
                  ? ads.find((a) => a.id === editingId)
                  : null;
                const paidPages = currentEditingAd?.placements
                  ? currentEditingAd.placements
                      .filter(
                        (p) =>
                          p.payment_status === "paid" ||
                          p.payment_status === "exempt",
                      )
                      .map((p) => p.page_name)
                  : [];
                const newlySelected = targetPages.filter(
                  (p) => !paidPages.includes(p),
                );
                const newlySelectedFee = newlySelected.reduce(
                  (sum, p) => sum + getEffectivePagePrice(p),
                  0,
                );
                const totalInitialFee = targetPages.reduce(
                  (sum, p) => sum + getEffectivePagePrice(p),
                  0,
                );

                return (
                  <span className="text-xs font-bold text-secondary px-3 py-1 rounded-xl bg-secondary/10 border border-secondary/20">
                    {isSuperAdmin
                      ? t("adminExempt", { amount: formatCurrency(0) })
                      : editingId
                        ? t("dueNow", {
                            amount: formatCurrency(newlySelectedFee),
                          })
                        : t("total", {
                            amount: formatCurrency(totalInitialFee),
                          })}
                  </span>
                );
              })()}
            </div>

            <div className="space-y-2.5">
              {PLACEMENT_OPTIONS.map((item) => {
                const isChecked = targetPages.includes(item.id);
                const setting = pageSettings.find(
                  (p) => p.page_name === item.id,
                );
                const basePrice = getPagePrice(item.id);

                const currentEditingAd = editingId
                  ? ads.find((a) => a.id === editingId)
                  : null;
                const isAlreadyPaidOnThisAd = Boolean(
                  currentEditingAd?.placements?.some(
                    (p) =>
                      p.page_name === item.id &&
                      (p.payment_status === "paid" ||
                        p.payment_status === "exempt") &&
                      p.is_active,
                  ),
                );

                const isHome = item.id === "home";
                const isHomeSoldOut =
                  isHome &&
                  !isSuperAdmin &&
                  Boolean(
                    setting?.is_sold_out ||
                    (setting?.active_count !== undefined &&
                      setting.active_count >= (setting.max_slots || 7)),
                  );
                const isHomeDisabled = isHomeSoldOut && !isAlreadyPaidOnThisAd;

                const isDetail = item.id === "company_detail";
                const hasFreeDetailSlot =
                  isDetail && !isSuperAdmin && Boolean(setting?.has_free_slot);
                const detailUsedSlots = Number(setting?.used_slots || 0);
                const isDetailLimitReached =
                  isDetail &&
                  !isSuperAdmin &&
                  Boolean(setting?.has_active_pass) &&
                  detailUsedSlots >= 3 &&
                  !isAlreadyPaidOnThisAd;

                const isDisabled = isHomeDisabled || isDetailLimitReached;

                let priceLabel = formatCurrency(basePrice);
                let subtext = t("per7Days");
                let badgeNode: React.ReactNode = null;

                if (isHome) {
                  if (isHomeSoldOut) {
                    badgeNode = (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700 bg-red-100/90 border border-red-200 px-2 py-0.5 rounded-lg">
                        🔴{" "}
                        {t("soldOutWithCount", {
                          count: setting?.active_count || 7,
                          max: 7,
                        })}
                      </span>
                    );
                    subtext = t("slotsReopenAsExpire");
                  } else if (setting?.available_slots !== undefined) {
                    badgeNode = (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                        🟢{" "}
                        {t("slotsAvailable", {
                          available: setting.available_slots,
                          max: setting.max_slots || 7,
                        })}
                      </span>
                    );
                  }
                } else if (isDetail) {
                  if (hasFreeDetailSlot) {
                    priceLabel = formatCurrency(0);
                    badgeNode = (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-700 bg-purple-100/90 border border-purple-200 px-2 py-0.5 rounded-lg">
                        🎉{" "}
                        {t("freePassSlot", {
                          current: detailUsedSlots + 1,
                          total: 3,
                        })}
                      </span>
                    );
                    subtext = t("includedInStorefrontPass");
                  } else if (isDetailLimitReached) {
                    badgeNode = (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-100/90 border border-amber-200 px-2 py-0.5 rounded-lg">
                        ⚠️ {t("limitReachedBadge", { used: 3, max: 3 })}
                      </span>
                    );
                    subtext = t("max3StorefrontAds");
                  } else {
                    subtext = t("per7DaysIncludes3");
                  }
                }

                return (
                  <label
                    key={item.id}
                    className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all ${
                      isDisabled
                        ? "opacity-60 bg-gray-50 border-gray-200 cursor-not-allowed"
                        : isChecked
                          ? "border-secondary/40 bg-secondary/[0.03] shadow-xs cursor-pointer"
                          : "border-gray-200 hover:border-gray-300 hover:bg-gray-50/50 cursor-pointer"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isDisabled}
                        onChange={(e) => {
                          if (isDisabled) return;
                          if (e.target.checked) {
                            setTargetPages([...targetPages, item.id]);
                          } else {
                            setTargetPages(
                              targetPages.filter((p) => p !== item.id),
                            );
                          }
                        }}
                        className="w-4 h-4 text-secondary rounded border-gray-300 focus:ring-secondary disabled:cursor-not-allowed"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-gray-900">
                            {t(item.labelKey)}
                          </span>
                          {badgeNode}
                        </div>
                        <p className="text-[11px] text-gray-500">
                          {t(item.descKey)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="inline-block text-xs font-bold text-gray-900 bg-white border border-gray-200 px-2.5 py-1 rounded-xl shadow-xs">
                        {priceLabel}
                      </span>
                      <p className="text-[10px] text-gray-400 mt-0.5">
                        {subtext}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <ImageUploader
            onFileChange={handleImageChange}
            previewUrl={imagePreview}
            existingImage={
              editingId ? ads.find((a) => a.id === editingId)?.image : undefined
            }
            error={formErrors.image}
          />
        </FormModal>

        {/* Slots Modal — currency prefix localized */}
        <AnimatePresence>
          {slotsModalOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 transition-opacity"
                onClick={() => setSlotsModalOpen(false)}
              />
              <motion.div
                initial={{ scale: 0.96, opacity: 0, y: 16 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.96, opacity: 0, y: 16 }}
                transition={{ type: "spring", duration: 0.35, bounce: 0.1 }}
                className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-2xl bg-white rounded-3xl shadow-2xl z-50 overflow-hidden border border-gray-100 max-h-[92vh] flex flex-col"
              >
                <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 bg-gradient-to-r from-gray-50/90 via-white to-gray-50/90">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary/10 text-secondary border border-secondary/20 shadow-sm">
                      <Sliders className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-gray-900 tracking-tight">
                        {t("slotsModalTitle")}
                      </h2>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {t("slotsModalDesc")}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSlotsModalOpen(false)}
                    className="rounded-xl p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="overflow-y-auto p-6 space-y-4 flex-1">
                  {pageSettings.length === 0 ? (
                    <div className="text-center py-10 rounded-2xl border border-dashed border-gray-200 bg-gray-50/50">
                      <p className="text-sm font-medium text-gray-600">
                        {t("noSettingsFound")}
                      </p>
                      <p className="text-xs text-gray-400 mt-1">
                        {t("noSettingsDesc")}
                      </p>
                    </div>
                  ) : (
                    pageSettings.map((setting) => {
                      const modified = isRowModified(setting);
                      const isSaving = savingSlotId === setting.id;
                      const draft = slotDrafts[setting.id] || {
                        slots: setting.max_slots,
                        price: Number(setting.price || 0),
                      };

                      const getIcon = () => {
                        if (setting.page_name === "home")
                          return <Home className="h-5 w-5 text-secondary" />;
                        if (setting.page_name === "companies_list")
                          return <Store className="h-5 w-5 text-secondary" />;
                        if (setting.page_name === "company_detail")
                          return (
                            <Building2 className="h-5 w-5 text-secondary" />
                          );
                        return (
                          <LayoutDashboard className="h-5 w-5 text-gray-600" />
                        );
                      };

                      const getBadgeBg = () => {
                        if (setting.page_name === "home")
                          return "bg-indigo-50 border-indigo-100 text-indigo-700";
                        if (setting.page_name === "companies_list")
                          return "bg-purple-50 border-purple-100 text-purple-700";
                        if (setting.page_name === "company_detail")
                          return "bg-emerald-50 border-emerald-100 text-emerald-700";
                        return "bg-gray-50 border-gray-100 text-gray-700";
                      };

                      const getPageDesc = (name: string) => {
                        if (name === "home") return t("pageHomeDesc");
                        if (name === "companies_list")
                          return t("pageCompaniesListDesc");
                        return t("pageCompanyDetailDesc");
                      };

                      return (
                        <div
                          key={setting.id}
                          className="rounded-2xl border border-gray-200/80 bg-white p-4.5 shadow-xs hover:border-secondary/30 hover:shadow-md transition-all duration-200 flex flex-col md:flex-row md:items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3.5">
                            <div
                              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border shadow-xs ${getBadgeBg()}`}
                            >
                              {getIcon()}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-bold text-gray-900">
                                  {setting.page_name_display ||
                                    setting.page_name}
                                </p>
                              </div>
                              <p className="text-xs text-gray-500 mt-0.5">
                                {getPageDesc(setting.page_name)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 justify-between md:justify-end flex-wrap sm:flex-nowrap border-t md:border-t-0 pt-3 md:pt-0 border-gray-100">
                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                                {t("maxSlots")}
                              </label>
                              <div className="relative">
                                <input
                                  type="number"
                                  min="1"
                                  max="50"
                                  value={draft.slots}
                                  onChange={(e) =>
                                    handleSlotDraftChange(
                                      setting.id,
                                      "slots",
                                      parseInt(e.target.value, 10),
                                    )
                                  }
                                  className="w-20 px-3 py-1.5 text-center text-xs font-bold border border-gray-300 rounded-xl bg-gray-50/80 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/30 focus:border-secondary transition-colors"
                                />
                              </div>
                            </div>

                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                                {t("price")}
                              </label>
                              <div className="relative flex items-center">
                                <span className="absolute left-2.5 text-[10px] font-bold text-gray-400 select-none">
                                  {i18n.language === "am" ? "ብር" : "ETB"}
                                </span>
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  value={draft.price}
                                  onChange={(e) =>
                                    handleSlotDraftChange(
                                      setting.id,
                                      "price",
                                      parseFloat(e.target.value),
                                    )
                                  }
                                  className="w-28 pl-9 pr-3 py-1.5 text-right text-xs font-bold border border-gray-300 rounded-xl bg-gray-50/80 text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/30 focus:border-secondary transition-colors"
                                />
                              </div>
                            </div>

                            <div className="flex flex-col justify-end mt-5 pt-4 sm:pt-0">
                              <Button
                                size="sm"
                                disabled={savingSlotId !== null || !modified}
                                onClick={() => saveSettingRow(setting)}
                                className={`h-8.5 px-4 text-xs font-semibold rounded-xl shadow-xs transition-all ${
                                  modified
                                    ? "bg-secondary text-white hover:bg-secondary/90 shadow-secondary/20 cursor-pointer"
                                    : "bg-gray-100/80 text-gray-500 border border-gray-200 cursor-not-allowed shadow-none"
                                }`}
                              >
                                {isSaving ? (
                                  <>
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    <span>{t("saving")}</span>
                                  </>
                                ) : modified ? (
                                  t("save")
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 text-white">
                                    <Check className="h-3.5 w-3.5 text-white stroke-[2.5]" />
                                    <span>{t("saved")}</span>
                                  </span>
                                )}
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="flex items-center justify-between px-6 py-4 bg-gray-50/80 border-t border-gray-100">
                  <p className="text-xs text-gray-500"></p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSlotsModalOpen(false)}
                    className="px-5 rounded-xl border-gray-300 text-gray-700 hover:bg-gray-100"
                  >
                    {t("close")}
                  </Button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
      <Toast toast={toast} onHide={hideToast} />
    </div>
  );
}
