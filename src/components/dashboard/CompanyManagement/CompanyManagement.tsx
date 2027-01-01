// src/components/admin/CompanyManagement/CompanyManagement.tsx
import React, {
  useEffect,
  useState,
  useMemo,
  useCallback,
  useRef,
} from "react";
import { useTranslation } from "react-i18next";
import { Building2, Plus, Send, CheckCircle2, RefreshCw } from "lucide-react";
import api from "../../../services/api";
import {
  createCompany,
  updateCompany,
  deleteCompany,
  getCategories,
  getSubCategories,
  getCompanyDetail,
  getHeadCompanies,
  resendCompanyOwnerInvite,
} from "../../../services/api";
import type {
  CompanyListItem,
  Category,
  SubCategory,
  Company,
  HeadCompany,
} from "../../../types";
import { MultiStepFormModal } from "../../ui/MultiStepFormModal";
import { DeleteConfirmModal } from "../../ui/DeleteConfirmModal";
import { ErrorView } from "../../ui/ErrorView";
import { Toast } from "../../ui/Toast";
import { useToast } from "../../../hooks/useToast";
import { usePagination } from "../../../hooks/usePagination";
import { useSorting } from "../../../hooks/useSorting";
import { useAuth } from "../../../hooks/useAuth";
import { useCurrentCompany } from "../../../context/CurrentCompanyContext";
import { useLocalizedName } from "../../../hooks/useLocalizedName";
import type { Column } from "../../ui/DataTable";
import { ImageIcon } from "lucide-react";

import SuperAdminView from "./SuperAdminView";
import NonSuperAdminView from "./NonSuperAdminView";
import CompanyFilters from "./CompanyFilters";
import CompanyForm from "./CompanyForm";
import type { CompanyFormData } from "./CompanyForm";
import LocationPickerModal from "./LocationPickerModal";
import PageHeader from "../../ui/PageHeader";
import VendorApplications from "./VendorApplications";

import {
  mapBackendErrors,
  summarizeErrors,
  FIELD_TO_STEP,
} from "../../../utils/formErrorMapper";
/* ──────────────────────────────────────────────────────────────────
   Company draft persistence (create mode only)
   ────────────────────────────────────────────────────────────────── */

const COMPANY_DRAFT_KEY = "elilita_company_create_draft_v1";
const COMPANY_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

type CompanyDraft = {
  data: Partial<CompanyFormData>;
  step: number;
  savedAt: number;
};

function loadCompanyDraft(): CompanyDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(COMPANY_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CompanyDraft;
    if (parsed.savedAt && Date.now() - parsed.savedAt > COMPANY_DRAFT_TTL_MS) {
      window.localStorage.removeItem(COMPANY_DRAFT_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function serializeCompanyDraft(
  formData: CompanyFormData,
  step: number,
): CompanyDraft {
  // Drop File objects — they can't be serialized
  const { logo, cover_image, license, moa_file, ...rest } = formData;
  return {
    data: {
      ...rest,
      logo: null,
      cover_image: null,
      license: typeof license === "string" ? license : null,
      moa_file: typeof moa_file === "string" ? moa_file : null,
    },
    step,
    savedAt: Date.now(),
  };
}

/** Does the form contain any meaningful user input? */
function hasAnyContent(data: Partial<CompanyFormData>): boolean {
  const textFields: (keyof CompanyFormData)[] = [
    "name", "name_am", "address", "address_am", "description", "description_am",
    "business_type", "contact_phone", "contact_email", "tin_number",
    "vat_registration_number", "fan_number", "chapa_sub_account_id",
    "arifpay_subaccount_email", "terms_signatory_name",
  ];
  return (
    textFields.some((f) => String(data[f] ?? "").trim() !== "") ||
    Number(data.category ?? 0) !== 0 ||
    Number(data.sub_category ?? 0) !== 0 ||
    (data.head_company ?? null) !== null
  );
}
type PaginatedResponse<T> = {
  results: T[];
  next: string | null;
};

/* ──────────────────────────────────────────────────────────────────
   Helpers
   ────────────────────────────────────────────────────────────────── */

const pickString = (source: any, ...keys: string[]): string => {
  if (!source) return "";
  for (const k of keys) {
    const v = source[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      return String(v);
    }
  }
  return "";
};

const getPrimaryMembership = (memberships: any[] | undefined) => {
  if (!memberships?.length) return null;
  const priority: Record<string, number> = {
    owner: 5,
    admin: 4,
    staff: 3,
    delivery: 2,
    viewer: 1,
  };
  let best = memberships[0];
  let bestScore = priority[best.role] || 0;
  for (const m of memberships) {
    const score = priority[m.role] || 0;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
};

/* ──────────────────────────────────────────────────────────────────
   Created-at filter helper
   ────────────────────────────────────────────────────────────────── */

const matchesCreatedAtFilter = (
  rawCreatedAt: string | null | undefined,
  filter: string,
): boolean => {
  if (filter === "all") return true;
  if (!rawCreatedAt) return false;

  const createdAt = new Date(rawCreatedAt);
  if (Number.isNaN(createdAt.getTime())) return false;

  const now = new Date();
  const diffDays =
    (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24);

  switch (filter) {
    case "today":
      return (
        createdAt.getFullYear() === now.getFullYear() &&
        createdAt.getMonth() === now.getMonth() &&
        createdAt.getDate() === now.getDate()
      );
    case "week":
      return diffDays <= 7;
    case "month":
      return diffDays <= 30;
    case "quarter":
      return diffDays <= 90;
    case "year":
      return diffDays <= 365;
    case "older":
      return diffDays > 365;
    default:
      return true;
  }
};

/* ──────────────────────────────────────────────────────────────────
   Skeletons
   ────────────────────────────────────────────────────────────────── */

const SkeletonRow: React.FC = () => (
  <tr className="animate-pulse border-b border-gray-100/80">
    <td className="px-5 py-3.5">
      <div className="h-4 w-6 rounded bg-secondary/[0.08]"></div>
    </td>
    <td className="px-5 py-3.5">
      <div className="h-10 w-10 rounded-full bg-secondary/[0.08]"></div>
    </td>
    <td className="px-5 py-3.5">
      <div className="h-4 w-24 rounded bg-secondary/[0.08]"></div>
      <div className="mt-1 h-3 w-16 rounded bg-secondary/[0.06]"></div>
    </td>
    <td className="px-5 py-3.5">
      <div className="h-4 w-20 rounded bg-secondary/[0.08]"></div>
    </td>
    <td className="px-5 py-3.5">
      <div className="h-4 w-16 rounded bg-secondary/[0.08]"></div>
    </td>
    <td className="px-5 py-3.5">
      <div className="h-4 w-16 rounded bg-secondary/[0.08]"></div>
    </td>
    <td className="px-5 py-3.5">
      <div className="h-4 w-12 rounded bg-secondary/[0.08]"></div>
    </td>
    <td className="px-5 py-3.5">
      <div className="h-4 w-20 rounded bg-secondary/[0.08]"></div>
    </td>
    <td className="px-5 py-3.5">
      <div className="h-4 w-20 rounded bg-secondary/[0.08]"></div>
    </td>
    <td className="px-5 py-3.5">
      <div className="h-4 w-20 rounded bg-secondary/[0.08]"></div>
    </td>
    <td className="px-5 py-3.5">
      <div className="h-6 w-16 rounded-full bg-secondary/[0.08]"></div>
    </td>
    <td className="px-5 py-3.5 text-right">
      <div className="flex items-center justify-end gap-1.5">
        <div className="h-8 w-12 rounded-xl bg-secondary/[0.08]"></div>
        <div className="h-8 w-12 rounded-xl bg-secondary/[0.08]"></div>
      </div>
    </td>
  </tr>
);

const SkeletonTable: React.FC<{ rowCount?: number }> = ({ rowCount = 5 }) => (
  <div className="overflow-hidden rounded-xl border border-secondary/10 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-secondary/10 bg-secondary/[0.03]">
            {[...Array(12)].map((_h, i) => (
              <th key={i} className="px-5 py-3.5 text-left">
                <div className="h-4 w-12 rounded bg-secondary/[0.08]"></div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...Array(rowCount)].map((_, i) => (
            <SkeletonRow key={i} />
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const SkeletonDetailCard: React.FC = () => (
  <div className="animate-pulse rounded-xl border border-secondary/10 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
    <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-center">
      <div className="flex items-center gap-4">
        <div className="h-16 w-16 rounded-full bg-secondary/[0.08]"></div>
        <div>
          <div className="mb-1 h-6 w-48 rounded bg-secondary/[0.08]"></div>
          <div className="h-4 w-32 rounded bg-secondary/[0.06]"></div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="h-9 w-20 rounded-xl bg-secondary/[0.08]"></div>
        <div className="h-9 w-20 rounded-xl bg-secondary/[0.08]"></div>
      </div>
    </div>
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      {[...Array(4)].map((_, i) => (
        <div key={i}>
          <div className="mb-1 h-4 w-24 rounded bg-secondary/[0.08]"></div>
          <div className="h-5 w-32 rounded bg-secondary/[0.06]"></div>
        </div>
      ))}
    </div>
    <div className="mt-6 flex justify-end gap-2">
      <div className="h-10 w-24 rounded-xl bg-secondary/[0.08]"></div>
      <div className="h-10 w-24 rounded-xl bg-secondary/[0.08]"></div>
    </div>
  </div>
);

/* ──────────────────────────────────────────────────────────────────
   Empty form
   ────────────────────────────────────────────────────────────────── */

const EMPTY_COMPANY_FORM: CompanyFormData = {
  name: "",
  name_am: "",
  slug: "",
  head_company: null,
  category: 0,
  sub_category: 0,
  business_type: "",
  address: "",
  address_am: "",
  description: "",
  description_am: "",
  minimum_order_total: "0.00",
  maximum_cod_total: "0.00",
  latitude: "",
  longitude: "",
  delivery_fee_per_km: "0.00",
  is_active: false,
  supports_table_service: false,
  show_order_queue: false,
  meal_periods: [],
  logo: null,
  cover_image: null,
  chapa_sub_account_id: "",
  arifpay_subaccount_email: "",
  tin_number: "",
  vat_registration_number: "",
  fan_number: "",
  tax_type: "none",
  show_vat: false,
  license: null,
  moa_file: null,
  contact_phone: "",
  contact_email: "",
  terms_signatory_name: "",
  terms_signatory_role: "Owner",
};

/* ──────────────────────────────────────────────────────────────────
   Main component
   ────────────────────────────────────────────────────────────────── */

export default function CompanyManagement() {
  const { t } = useTranslation("company");
  const { pick: pickName, isAmharic } = useLocalizedName();

  const [pageSize, setPageSize] = useState(10);
  const { user } = useAuth();
  const { company: currentCompany } = useCurrentCompany();

  // Permissions
  const isMarketing = !!user?.is_marketing;
  const isSuperAdmin = !user?.memberships?.length && !isMarketing;
  const [companyViewTab] = useState<"companies" | "applications">("companies");
  const memberships = user?.memberships ?? [];
  const primaryMembership =
    !isSuperAdmin && !isMarketing ? getPrimaryMembership(memberships) : null;
  const userCompanyRole = primaryMembership?.role ?? null;

  const getCurrentCompanyRole = () => {
    if (isSuperAdmin) return "super_admin";
    if (!currentCompany?.slug || !memberships.length) return userCompanyRole;
    const membership = memberships.find(
      (m) => m.company_slug === currentCompany.slug,
    );
    return membership?.role || userCompanyRole;
  };

  const currentCompanyRole = getCurrentCompanyRole();

  const canAddCompany = isSuperAdmin || isMarketing;
  const canDeleteCompany = isSuperAdmin;
  const currentRole = getCurrentCompanyRole();
  const canEditArifpaySubaccount =
    isSuperAdmin || currentRole === "owner" || currentRole === "admin";
  const canEditCompany = useCallback(
    (companySlug: string) => {
      if (isSuperAdmin || isMarketing) return true;
      const membershipForCompany = memberships.find(
        (m) => m.company_slug === companySlug,
      );
      const roleForCompany = membershipForCompany?.role;
      return roleForCompany === "owner" || roleForCompany === "admin";
    },
    [isSuperAdmin, isMarketing, memberships],
  );

  // Data
  const [companies, setCompanies] = useState<CompanyListItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<SubCategory[]>([]);
  const [headCompanies, setHeadCompanies] = useState<HeadCompany[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & filters
  const [inputValue, setInputValue] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [businessTypeFilter, setBusinessTypeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [subCategoryFilter, setSubCategoryFilter] = useState("all");
  const [createdAtFilter, setCreatedAtFilter] = useState<string>("all");

  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleInputChange = (value: string) => {
    setInputValue(value);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      setSearchTerm(value);
    }, 200);
  };
  useEffect(() => {
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, []);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
const [draftRestored, setDraftRestored] = useState(false);
  const [formData, setFormData] = useState<CompanyFormData>({
    ...EMPTY_COMPANY_FORM,
  });
  const [originalFormData, setOriginalFormData] =
    useState<CompanyFormData | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Terms agreement
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const handleLogoChange = useCallback(
    (file: File | null) => {
      if (logoPreview && logoPreview.startsWith("blob:")) {
        URL.revokeObjectURL(logoPreview);
      }
      if (file) {
        const url = URL.createObjectURL(file);
        setLogoPreview(url);
      } else {
        setLogoPreview(null);
      }
    },
    [logoPreview],
  );

  const handleCoverChange = useCallback(
    (file: File | null) => {
      if (coverPreview && coverPreview.startsWith("blob:")) {
        URL.revokeObjectURL(coverPreview);
      }
      if (file) {
        const url = URL.createObjectURL(file);
        setCoverPreview(url);
      } else {
        setCoverPreview(null);
      }
    },
    [coverPreview],
  );

  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CompanyListItem | null>(
    null,
  );
  const { toast, showToast } = useToast();
  const [isEditingActive, setIsEditingActive] = useState(false);
  const [verificationDraft, setVerificationDraft] = useState(false);
  const [originalVerification, setOriginalVerification] = useState(false);
  const [resendingSlug, setResendingSlug] = useState<string | null>(null);

  const handleResendInvite = useCallback(
    async (slug: string, email?: string) => {
      if (resendingSlug) return;
      setResendingSlug(slug);
      try {
        const res = await resendCompanyOwnerInvite(slug);
        showToast(
          "success",
          res.data?.detail ||
            `Invitation email sent successfully to ${email || "owner"}.`,
        );
      } catch (err: any) {
        const msg =
          err?.response?.data?.detail ||
          err?.response?.data?.message ||
          "Failed to resend invitation email.";
        showToast("error", msg);
      } finally {
        setResendingSlug(null);
      }
    },
    [resendingSlug, showToast],
  );

  const handleVerificationChange = useCallback(
    (verified: boolean) => {
      if (!isSuperAdmin || !editingSlug) return;
      setVerificationDraft(verified);
      setFormData((current) => ({ ...current, is_active: verified }));
    },
    [isSuperAdmin, editingSlug],
  );

  /* ──────────────────────────────────────────────────────────────
     Filtered companies
     ────────────────────────────────────────────────────────────── */
  const filteredCompanies = useMemo(() => {
    if (!isSuperAdmin && !isMarketing) return companies;
    let data = [...companies];

    if (businessTypeFilter !== "all") {
      data = data.filter((comp) => comp.business_type === businessTypeFilter);
    }
    if (categoryFilter !== "all") {
      data = data.filter((comp) => comp.category_name === categoryFilter);
    }
    if (subCategoryFilter !== "all") {
      data = data.filter(
        (comp) => comp.sub_category_name === subCategoryFilter,
      );
    }

    if (createdAtFilter !== "all") {
      data = data.filter((comp) =>
        matchesCreatedAtFilter((comp as any).created_at, createdAtFilter),
      );
    }

    if (!searchTerm.trim()) return data;
    const term = searchTerm.toLowerCase();
    return data.filter(
      (comp) =>
        comp.name.toLowerCase().includes(term) ||
        (comp.name_am && comp.name_am.toLowerCase().includes(term)) ||
        comp.slug.toLowerCase().includes(term) ||
        (comp.business_type &&
          comp.business_type.toLowerCase().includes(term)) ||
        comp.category_name.toLowerCase().includes(term) ||
        comp.sub_category_name.toLowerCase().includes(term),
    );
  }, [
    companies,
    searchTerm,
    isSuperAdmin,
    isMarketing,
    businessTypeFilter,
    categoryFilter,
    subCategoryFilter,
    createdAtFilter,
  ]);

  const businessTypeOptions = useMemo(
    () =>
      Array.from(
        new Set(companies.map((c) => c.business_type).filter(Boolean)),
      ).sort(),
    [companies],
  );

  const categoryOptions = useMemo(
    () =>
      Array.from(
        new Set(companies.map((c) => c.category_name).filter(Boolean)),
      ).sort(),
    [companies],
  );

  const subCategoryOptions = useMemo(
    () =>
      Array.from(
        new Set(companies.map((c) => c.sub_category_name).filter(Boolean)),
      ).sort(),
    [companies],
  );

  /* ── Amharic label maps ── */
  const businessTypeLabelsAm = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of companies) {
      const english = c.business_type?.trim();
      const amharic = (c as any).business_type_am?.trim?.();
      if (english && amharic && !map[english]) map[english] = amharic;
    }
    return map;
  }, [companies]);

  const categoryLabelsAm = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of companies) {
      const english = c.category_name?.trim();
      const amharic = (c as any).category_name_am?.trim?.();
      if (english && amharic && !map[english]) map[english] = amharic;
    }
    return map;
  }, [companies]);

  const subCategoryLabelsAm = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of companies) {
      const english = c.sub_category_name?.trim();
      const amharic = (c as any).sub_category_name_am?.trim?.();
      if (english && amharic && !map[english]) map[english] = amharic;
    }
    return map;
  }, [companies]);

  const hasActiveFilters =
    !!inputValue.trim() ||
    businessTypeFilter !== "all" ||
    categoryFilter !== "all" ||
    subCategoryFilter !== "all" ||
    createdAtFilter !== "all";

  const { sortedItems, handleSort, sortField, sortOrder } = useSorting(
    isSuperAdmin || isMarketing ? filteredCompanies : companies,
    "created_at",
    "desc",
  );

  const { paginatedItems, currentPage, totalPages, goToPage, resetPage } =
    usePagination(sortedItems, pageSize);

  const paginatedItemsWithRowNumber = useMemo(
    () =>
      paginatedItems.map((item, idx) => ({
        ...item,
        rowNumber: (currentPage - 1) * pageSize + idx + 1,
      })),
    [paginatedItems, currentPage, pageSize],
  );

  useEffect(() => {
    resetPage();
  }, [
    searchTerm,
    pageSize,
    businessTypeFilter,
    categoryFilter,
    subCategoryFilter,
    createdAtFilter,
    resetPage,
  ]);

  /* ──────────────────────────────────────────────────────────────
     Table columns — language-aware display
     ────────────────────────────────────────────────────────────── */
  const columns: Column<CompanyListItem>[] = useMemo(
    () => [
      {
        key: "rowNumber",
        header: t("colNo"),
        sortable: false,
        render: (item: CompanyListItem & { rowNumber?: number }) =>
          item.rowNumber,
      },
      {
        key: "logo",
        header: t("colLogo"),
        sortable: false,
        render: (comp) =>
          comp.logo ? (
            <img
              key={comp.logo}
              src={comp.logo}
              alt={comp.name}
              className="h-8 w-8 rounded-full object-cover sm:h-10 sm:w-10"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/[0.06] sm:h-10 sm:w-10">
              <ImageIcon size={16} className="text-secondary/50" />
            </div>
          ),
      },
      {
        key: "name",
        header: t("colName"),
        sortable: true,
        className:
          "font-medium text-gray-900 max-w-[120px] sm:max-w-[200px] break-words",
      },
      {
        key: "slug",
        header: t("colSlug"),
        sortable: true,
        className:
          "font-mono text-gray-500 max-w-[100px] sm:max-w-[150px] break-words",
      },
      {
        key: "category_name",
        header: t("colCategory"),
        sortable: true,
        render: (comp) =>
          pickName(comp.category_name, (comp as any).category_name_am),
      },
      {
        key: "sub_category_name",
        header: t("colSubcategory"),
        sortable: true,
        render: (comp) =>
          pickName(comp.sub_category_name, (comp as any).sub_category_name_am),
      },
      {
        key: "business_type",
        header: t("colType"),
        sortable: true,
        render: (comp) => {
          const english = comp.business_type || "";
          if (!english) return "-";
          const backendAm = (comp as any).business_type_am;
          if (isAmharic && backendAm && String(backendAm).trim() !== "") {
            return String(backendAm);
          }
          const key = english.toLowerCase();
          const staticMap: Record<string, string> = {
            brand: t("btBrand"),
            factory: t("btFactory"),
            service: t("btService"),
            store: t("btStore"),
            delivery: t("btDelivery"),
            delivery_service: t("btDeliveryService"),
            other: t("btOther"),
          };
          return staticMap[key] ?? english.toUpperCase();
        },
      },
      {
        key: "address",
        header: t("colAddress"),
        sortable: true,
        className: "w-[190px] max-w-[190px]",
        render: (comp) => {
          const address = comp.address?.trim() || "-";
          return (
            <span
              className="block w-[190px] max-w-[190px] overflow-hidden text-ellipsis whitespace-nowrap"
              title={address === "-" ? undefined : address}
            >
              {address}
            </span>
          );
        },
      },
      {
        key: "tin_number",
        header: t("colTin"),
        sortable: true,
        render: (comp) => comp.tin_number || "-",
      },
      {
        key: "tax_type",
        header: t("colTaxType"),
        sortable: true,
        render: () => t("noTax"),
      },
      {
        key: "is_active",
        header: t("colActive"),
        sortable: true,
        render: (comp) => (
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${
              comp.is_active
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {comp.is_active ? t("yes") : t("no")}
          </span>
        ),
      },
      {
        key: "owner_status",
        header: "Owner Status",
        sortable: false,
        render: (comp) => {
          const status = comp.owner_status;
          const email = comp.owner_email || comp.contact_email;
          if (status === "active") {
            return (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"
                title={email ? `Owner: ${email}` : "Owner Active"}
              >
                <CheckCircle2 size={12} className="text-emerald-500" />
                Active
              </span>
            );
          }
          if (status === "pending_invitation") {
            return (
              <div className="flex items-center gap-1.5">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700"
                  title={
                    email ? `Invite pending for ${email}` : "Invite Pending"
                  }
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                  Invite Pending
                </span>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleResendInvite(comp.slug, email);
                    }}
                    disabled={resendingSlug === comp.slug}
                    className="p-1 rounded-md text-amber-700 hover:bg-amber-100 transition-colors"
                    title="Resend 48h Invitation Email"
                  >
                    {resendingSlug === comp.slug ? (
                      <RefreshCw size={13} className="animate-spin" />
                    ) : (
                      <Send size={13} />
                    )}
                  </button>
                )}
              </div>
            );
          }
          return <span className="text-xs text-gray-400">-</span>;
        },
      },
      {
        key: "chapa_sub_account_id",
        header: t("colChapaSplit"),
        sortable: false,
        render: (comp: any) =>
          comp.chapa_sub_account_id ? (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"
              title={t("chapaLinkedTitle", {
                id: comp.chapa_sub_account_id,
              })}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {t("chapaLinked")}
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700"
              title={t("chapaNotConfiguredTitle")}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              {t("chapaNotConfigured")}
            </span>
          ),
      },
    ],
    [t, pickName, isAmharic, handleResendInvite, resendingSlug, isSuperAdmin],
  );

  const onSortChange = useCallback(
    (value: string) => {
      const [field, desiredOrder] = value.split("|");
      if (field === sortField) {
        if (desiredOrder !== sortOrder) handleSort(field);
      } else {
        handleSort(field);
        if (desiredOrder === "desc") handleSort(field);
      }
    },
    [handleSort, sortField, sortOrder],
  );

  /* ──────────────────────────────────────────────────────────────
     fetchData
     ────────────────────────────────────────────────────────────── */
  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);

      /* ─── NON-SUPER-ADMIN PATH ─── */
      if (!isSuperAdmin && !isMarketing && currentCompany?.slug) {
        const companyRes = await getCompanyDetail(currentCompany.slug);
        const company = companyRes.data as Company;

        const companyListItem: CompanyListItem = {
          id: company.id,
          name: company.name,
          name_am: company.name_am || "",
          slug: company.slug,
          logo: company.logo,
          cover_image: company.cover_image,
          head_company: company.head_company ?? null,
          head_company_detail: company.head_company_detail ?? null,
          category: company.category,
          category_name: company.category_name,
          category_name_am: (company as any).category_name_am || "",
          sub_category: company.sub_category,
          sub_category_name: company.sub_category_name,
          sub_category_name_am: (company as any).sub_category_name_am || "",
          business_type: company.business_type,
          business_type_am: (company as any).business_type_am || "",
          minimum_order_total: company.minimum_order_total || "0.00",
          maximum_cod_total: company.maximum_cod_total || "0.00",
          latitude: company.latitude || "",
          longitude: company.longitude || "",
          delivery_fee_per_km: company.delivery_fee_per_km || "0.00",
          is_active: company.is_active,
          is_featured: (company as any).is_featured || false,
          supports_table_service: company.supports_table_service,
          show_order_queue: Boolean(company.show_order_queue),
          meal_periods: (company as any).meal_periods || [],
          description: (company as any).description || "",
          address: company.address || "",
          address_am: (company as any).address_am || "",
          contact_phone:
            (company as any).contact_phone ||
            (company as any).phone ||
            (company as any).phone_number ||
            "",
          contact_email:
            (company as any).contact_email || (company as any).email || "",
          tin_number: (company as any).tin_number || "",
          vat_registration_number:
            (company as any).vat_registration_number || "",
          fan_number: (company as any).fan_number || "",
          tax_type: "none",
          license: (company as any).license || null,
          moa_file: (company as any).moa_file || null,
          chapa_sub_account_id: (company as any).chapa_sub_account_id || "",
          arifpay_subaccount_email:
            (company as any).arifpay_subaccount_email || "",
          created_at: (company as any).created_at,
        };

        setCompanies([companyListItem]);
        setEditingSlug(companyListItem.slug);

        const newFormData: CompanyFormData = {
          name: companyListItem.name,
          name_am: companyListItem.name_am || "",
          slug: companyListItem.slug,
          head_company: companyListItem.head_company ?? null,
          category: companyListItem.category,
          sub_category: companyListItem.sub_category,
          business_type: companyListItem.business_type,
          address: companyListItem.address || "",
          address_am: (companyListItem as any).address_am || "",
          description: (companyListItem as any).description || "",
          description_am: (companyListItem as any).description_am || "",
          minimum_order_total: companyListItem.minimum_order_total || "0.00",
          maximum_cod_total: companyListItem.maximum_cod_total || "0.00",
          latitude: companyListItem.latitude || "",
          longitude: companyListItem.longitude || "",
          delivery_fee_per_km: companyListItem.delivery_fee_per_km || "0.00",
          is_active: companyListItem.is_active,
          supports_table_service: companyListItem.supports_table_service,
          show_order_queue: Boolean(companyListItem.show_order_queue),
          meal_periods: (companyListItem as any).meal_periods || [],
          logo: null,
          cover_image: null,
          contact_phone: companyListItem.contact_phone || "",
          contact_email: companyListItem.contact_email || "",
          license: (companyListItem as any).license || null,
          moa_file: (companyListItem as any).moa_file || null,
          tin_number: companyListItem.tin_number || "",
          vat_registration_number:
            companyListItem.vat_registration_number || "",
          fan_number: (companyListItem as any).fan_number || "",
          tax_type: "none",
          show_vat: Boolean((companyListItem as any).show_vat),
          chapa_sub_account_id:
            (companyListItem as any).chapa_sub_account_id || "",
          arifpay_subaccount_email:
            (companyListItem as any).arifpay_subaccount_email || "",
          terms_signatory_name:
            (companyListItem as any).terms_signatory_name || "",
          terms_signatory_role:
            (companyListItem as any).terms_signatory_role || "Owner",
        };

        setFormData(newFormData);
        setOriginalFormData({
          ...newFormData,
          logo: companyListItem.logo as any,
          cover_image: companyListItem.cover_image as any,
        });
        if (companyListItem.logo) setLogoPreview(companyListItem.logo);
        if (companyListItem.cover_image)
          setCoverPreview(companyListItem.cover_image);
      } else if (isSuperAdmin || isMarketing) {
        /* ─── SUPER-ADMIN / MARKETING PATH ─── */
        let allCompanies: CompanyListItem[] = [];
        const extraParam = isMarketing ? "&my_registrations=true" : "";
        let nextUrl: string | null =
          `/companies/?page=1&ordering=-created_at${extraParam}`;
        while (nextUrl) {
          const res = await api.get(nextUrl);
          const data = res.data as PaginatedResponse<CompanyListItem>;
          allCompanies = [...allCompanies, ...data.results];
          nextUrl = data.next;
        }

        const detailedCompanies = await Promise.all(
          allCompanies.map(async (company) => {
            try {
              const detailRes = await getCompanyDetail(company.slug);
              const detail = detailRes.data as any;

              return {
                ...company,
                logo: detail.logo ?? company.logo ?? null,
                cover_image: detail.cover_image ?? company.cover_image ?? null,
                contact_phone: pickString(
                  detail,
                  "contact_phone",
                  "phone",
                  "phone_number",
                ),
                contact_email: pickString(detail, "contact_email", "email"),
                description: pickString(detail, "description", "desc", "about"),
                description_am: pickString(
                  detail,
                  "description_am",
                  "descriptionAm",
                ),
                head_company:
                  detail.head_company ?? company.head_company ?? null,
                tin_number: pickString(detail, "tin_number", "tin"),
                vat_registration_number: pickString(
                  detail,
                  "vat_registration_number",
                  "vat",
                ),
                fan_number: pickString(detail, "fan_number", "fan"),
                tax_type: "none",
                license: detail.license ?? null,
                moa_file: detail.moa_file ?? null,
                chapa_sub_account_id: pickString(
                  detail,
                  "chapa_sub_account_id",
                ),
                arifpay_subaccount_email: pickString(
                  detail,
                  "arifpay_subaccount_email",
                ),
                delivery_fee_per_km:
                  pickString(detail, "delivery_fee_per_km") || "0.00",
                address: pickString(detail, "address") || company.address,
                address_am: pickString(detail, "address_am"),
                supports_table_service:
                  detail.supports_table_service !== undefined
                    ? detail.supports_table_service
                    : company.supports_table_service,
                show_order_queue:
                  detail.show_order_queue !== undefined
                    ? Boolean(detail.show_order_queue)
                    : Boolean(company.show_order_queue),
                meal_periods: Array.isArray(detail.meal_periods)
                  ? detail.meal_periods
                  : (company as any).meal_periods || [],
                created_at:
                  (detail as any).created_at ?? (company as any).created_at,
                category_name_am:
                  pickString(detail, "category_name_am") ||
                  (company as any).category_name_am ||
                  "",
                sub_category_name_am:
                  pickString(detail, "sub_category_name_am") ||
                  (company as any).sub_category_name_am ||
                  "",
                business_type_am:
                  pickString(detail, "business_type_am") ||
                  (company as any).business_type_am ||
                  "",
              } as CompanyListItem;
            } catch (err) {
              console.warn(
                "[fetchData] Detail fetch failed for",
                company.slug,
                err,
              );
              return company;
            }
          }),
        );

        setCompanies(detailedCompanies);
        if (detailedCompanies.length > 0) {
          const first = detailedCompanies[0];
          setEditingSlug(first.slug);
          const newFormData: CompanyFormData = {
            name: first.name,
            name_am: first.name_am || "",
            slug: first.slug,
            head_company: first.head_company ?? null,
            category: first.category,
            sub_category: first.sub_category,
            business_type: first.business_type,
            address: first.address || "",
            address_am: (first as any).address_am || "",
            description: (first as any).description || "",
            description_am: (first as any).description_am || "",
            minimum_order_total: first.minimum_order_total || "0.00",
            maximum_cod_total: first.maximum_cod_total || "0.00",
            latitude: first.latitude || "",
            longitude: first.longitude || "",
            delivery_fee_per_km: first.delivery_fee_per_km || "0.00",
            is_active: first.is_active,
            supports_table_service: first.supports_table_service,
            show_order_queue: Boolean(first.show_order_queue),
            meal_periods: (first as any).meal_periods || [],
            logo: null,
            cover_image: null,
            contact_phone: first.contact_phone || "",
            contact_email: first.contact_email || "",
            license: (first as any).license || null,
            moa_file: (first as any).moa_file || null,
            tin_number: first.tin_number || "",
            vat_registration_number: first.vat_registration_number || "",
            fan_number: (first as any).fan_number || "",
            tax_type: "none",
            show_vat: Boolean((first as any).show_vat),
            chapa_sub_account_id: (first as any).chapa_sub_account_id || "",
            arifpay_subaccount_email:
              (first as any).arifpay_subaccount_email || "",
            terms_signatory_name: (first as any).terms_signatory_name || "",
            terms_signatory_role:
              (first as any).terms_signatory_role || "Owner",
          };
          setFormData(newFormData);
          setOriginalFormData({
            ...newFormData,
            logo: first.logo as any,
            cover_image: first.cover_image as any,
          });
          if (first.logo) setLogoPreview(first.logo);
          if (first.cover_image) setCoverPreview(first.cover_image);
        }
      } else {
        setCompanies([]);
      }

      const [categoriesRes, subcategoriesRes, headCompaniesRes] =
        await Promise.all([
          getCategories(),
          getSubCategories(),
          getHeadCompanies(),
        ]);
      setCategories(categoriesRes.data);
      setSubcategories(subcategoriesRes.data);
      const headData = headCompaniesRes.data;
      setHeadCompanies(
        Array.isArray(headData) ? headData : (headData.results ?? []),
      );
    } catch (err: any) {
      console.error("[fetchData] Failed:", err);
      setError(err.message || t("loadFailed"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCompany?.slug]);
/* ─────────────── Auto-save company draft (create mode) ─────────────── */
useEffect(() => {
  // Never persist drafts when editing an existing company,
  // and only while the create modal is open.
  if (editingSlug || !modalOpen) return;
  if (!hasAnyContent(formData)) return;

  const timer = setTimeout(() => {
    try {
      window.localStorage.setItem(
        COMPANY_DRAFT_KEY,
        JSON.stringify(serializeCompanyDraft(formData, currentStep)),
      );
    } catch (e) {
      console.warn("Could not persist company draft:", e);
    }
  }, 400);

  return () => clearTimeout(timer);
}, [formData, currentStep, editingSlug, modalOpen]);
  /* ──────────────────────────────────────────────────────────────
     Validation
     ────────────────────────────────────────────────────────────── */

  const validateBasicInfo = () => {
    const errors: Record<string, string> = {};
    if (editingSlug && formData.slug && !/^[a-z0-9-]+$/.test(formData.slug)) {
      errors.slug = t("slugInvalid");
    }
    if (!formData.name.trim()) errors.name = t("nameRequired");
    if (formData.category === 0) errors.category = t("categoryRequiredError");
    if (formData.sub_category === 0)
      errors.sub_category = t("subcategoryRequiredError");
    if (!formData.business_type)
      errors.business_type = t("businessTypeRequiredError");
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      showToast("error", t("errorFieldsHighlighted"));
      return false;
    }
    return true;
  };

  const validateLocation = () => {
    const errors: Record<string, string> = {};
    if (!formData.contact_phone.trim()) {
      errors.contact_phone = t("phoneRequired");
    }
    if (!formData.contact_email.trim()) {
      errors.contact_email = t("emailRequired");
    } else if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.contact_email.trim())
    ) {
      errors.contact_email = t("emailInvalid");
    }
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      showToast("error", t("errorFieldsHighlighted"));
      return false;
    }
    return true;
  };

  const validateDocuments = () => {
    const errors: Record<string, string> = {};
    if (formData.fan_number && !/^\d{16}$/.test(formData.fan_number)) {
      errors.fan_number = t("fanInvalid");
    }
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      showToast("error", t("errorFieldsHighlighted"));
      return false;
    }
    return true;
  };

  /* ──────────────────────────────────────────────────────────────
     Submit
     ────────────────────────────────────────────────────────────── */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!validateBasicInfo()) {
      setCurrentStep(0);
      return;
    }

    if (!validateLocation()) {
      setCurrentStep(1);
      return;
    }

    if (!validateDocuments()) {
      setCurrentStep(2);
      return;
    }

    if (isMarketing && !editingSlug) {
      const errors: Record<string, string> = {};

      if (!agreedToTerms) {
        errors.terms_agreed = t("termsRequiredOwner");
      }

      if (!formData.terms_signatory_name?.trim()) {
        errors.terms_signatory_name = t("signatoryRequired");
      }

      if (Object.keys(errors).length > 0) {
        setFormErrors(errors);
        setCurrentStep(3);
        showToast("error", t("errorFieldsHighlighted"));
        return;
      }
    }

    // CHANGE DETECTION
    if (editingSlug && originalFormData) {
      const hasChanges = () => {
        const cleanString = (val: any) =>
          val === null || val === undefined ? "" : String(val).trim();

        const cleanFloat = (val: any) => {
          if (val === null || val === undefined || val === "") return 0;
          const parsed = parseFloat(val);
          return isNaN(parsed) ? 0 : parsed;
        };

        const compareFloats = (a: any, b: any) =>
          Math.abs(cleanFloat(a) - cleanFloat(b)) > 0.000001;

        if (cleanString(formData.name) !== cleanString(originalFormData.name))
          return true;
        if (
          cleanString(formData.name_am) !==
          cleanString(originalFormData.name_am)
        )
          return true;
        if (Number(formData.category) !== Number(originalFormData.category))
          return true;
        if (
          Number(formData.sub_category) !==
          Number(originalFormData.sub_category)
        )
          return true;
        if (
          cleanString(formData.business_type) !==
          cleanString(originalFormData.business_type)
        )
          return true;
        if (
          cleanString(formData.address) !==
          cleanString(originalFormData.address)
        )
          return true;
        if (
          cleanString(formData.address_am) !==
          cleanString(originalFormData.address_am)
        )
          return true;
        if (
          Number(formData.head_company ?? 0) !==
          Number(originalFormData.head_company ?? 0)
        )
          return true;
        if (
          cleanString(formData.description) !==
          cleanString(originalFormData.description)
        )
          return true;
        if (
          cleanString(formData.description_am) !==
          cleanString(originalFormData.description_am)
        )
          return true;
        if (
          compareFloats(
            formData.minimum_order_total,
            originalFormData.minimum_order_total,
          )
        )
          return true;
        if (
          compareFloats(
            formData.maximum_cod_total,
            originalFormData.maximum_cod_total,
          )
        )
          return true;
        if (compareFloats(formData.latitude, originalFormData.latitude))
          return true;
        if (compareFloats(formData.longitude, originalFormData.longitude))
          return true;
        if (
          compareFloats(
            formData.delivery_fee_per_km,
            originalFormData.delivery_fee_per_km,
          )
        )
          return true;
        if (
          isSuperAdmin &&
          Boolean(formData.is_active) !== Boolean(originalFormData.is_active)
        )
          return true;
        if (isSuperAdmin && verificationDraft !== originalVerification)
          return true;
        if (
          Boolean(formData.supports_table_service) !==
          Boolean(originalFormData.supports_table_service)
        )
          return true;
        if (
          Boolean(formData.show_order_queue) !==
          Boolean(originalFormData.show_order_queue)
        )
          return true;
        if (Boolean(formData.show_vat) !== Boolean(originalFormData.show_vat))
          return true;
        if (
          cleanString(formData.tin_number) !==
          cleanString(originalFormData.tin_number)
        )
          return true;
        if (
          cleanString(formData.vat_registration_number) !==
          cleanString(originalFormData.vat_registration_number)
        )
          return true;
        if (
          cleanString(formData.fan_number) !==
          cleanString(originalFormData.fan_number)
        )
          return true;
        if (
          cleanString(formData.chapa_sub_account_id) !==
          cleanString(originalFormData.chapa_sub_account_id)
        )
          return true;
        if (
          cleanString(formData.arifpay_subaccount_email) !==
          cleanString(originalFormData.arifpay_subaccount_email)
        )
          return true;
        if (
          cleanString(formData.contact_phone) !==
          cleanString(originalFormData.contact_phone)
        )
          return true;
        if (
          cleanString(formData.contact_email) !==
          cleanString(originalFormData.contact_email)
        )
          return true;
        if (
          cleanString(formData.terms_signatory_name) !==
          cleanString(originalFormData.terms_signatory_name)
        )
          return true;
        if (
          cleanString(formData.terms_signatory_role) !==
          cleanString(originalFormData.terms_signatory_role)
        )
          return true;

        if (formData.license instanceof File) return true;
        if (formData.license === null && originalFormData.license) return true;
        if (formData.moa_file instanceof File) return true;
        if (formData.moa_file === null && originalFormData.moa_file)
          return true;
        if (formData.logo instanceof File) return true;
        if (
          originalFormData.logo &&
          formData.logo === null &&
          logoPreview === null
        )
          return true;
        if (formData.cover_image instanceof File) return true;
        if (
          originalFormData.cover_image &&
          formData.cover_image === null &&
          coverPreview === null
        )
          return true;

        return false;
      };

      const changesExist = hasChanges();

      if (!changesExist) {
        showToast("info", t("noChangesDetected"));
        if (!isSuperAdmin && !isMarketing) {
          setIsEditingActive(false);
          resetForm();
        } else {
          setModalOpen(false);
          setCurrentStep(0);
          resetForm();
        }
        setSubmitting(false);
        return;
      }
    }

    setSubmitting(true);

    try {
      const formPayload = new FormData();

      formPayload.append("name", formData.name);
      if (formData.name_am) formPayload.append("name_am", formData.name_am);
      if (formData.slug) formPayload.append("slug", formData.slug);
      formPayload.append("category", String(formData.category));
      formPayload.append("sub_category", String(formData.sub_category));
      formPayload.append(
        "head_company",
        formData.head_company ? String(formData.head_company) : "",
      );
      formPayload.append("business_type", formData.business_type);

      formPayload.append("address", formData.address || "");
      formPayload.append("address_am", formData.address_am || "");
      formPayload.append("description", formData.description || "");
      formPayload.append("description_am", formData.description_am || "");
      formPayload.append(
        "minimum_order_total",
        formData.minimum_order_total || "0.00",
      );
      formPayload.append(
        "maximum_cod_total",
        formData.maximum_cod_total || "0.00",
      );
      formPayload.append("latitude", formData.latitude || "");
      formPayload.append("longitude", formData.longitude || "");
      formPayload.append(
        "delivery_fee_per_km",
        formData.delivery_fee_per_km || "0.00",
      );

      if (!editingSlug) {
        formPayload.append("is_active", "false");
        formPayload.append("is_verified", "false");
        formPayload.append("terms_agreed", String(agreedToTerms));
      } else {
        if (isSuperAdmin) {
          formPayload.append("is_active", String(formData.is_active));
          formPayload.append("is_verified", String(verificationDraft));
        }
        formPayload.append("terms_agreed", String(agreedToTerms));
      }
      formPayload.append(
        "terms_signatory_name",
        formData.terms_signatory_name?.trim() || "",
      );
      formPayload.append(
        "terms_signatory_role",
        formData.terms_signatory_role || "Owner",
      );

      formPayload.append(
        "supports_table_service",
        String(formData.supports_table_service),
      );
      formPayload.append("show_order_queue", String(formData.show_order_queue));

      if (
        formData.supports_table_service ||
        (formData.meal_periods && formData.meal_periods.length > 0)
      ) {
        const payloadMeals =
          formData.meal_periods && formData.meal_periods.length > 0
            ? formData.meal_periods
            : [
                {
                  id: "breakfast",
                  name: "Breakfast",
                  name_am: "ቁርስ",
                  icon: "coffee",
                },
                { id: "lunch", name: "Lunch", name_am: "ምሳ", icon: "sun" },
                {
                  id: "dinner",
                  name: "Dinner",
                  name_am: "እራት",
                  icon: "moon",
                },
              ];
        formPayload.append("meal_periods", JSON.stringify(payloadMeals));
      }

      formPayload.append("tin_number", formData.tin_number || "");
      formPayload.append(
        "vat_registration_number",
        formData.vat_registration_number || "",
      );
      formPayload.append("fan_number", formData.fan_number || "");
      formPayload.append("tax_type", "none");
      formPayload.append("show_vat", String(Boolean(formData.show_vat)));
      formPayload.append(
        "chapa_sub_account_id",
        formData.chapa_sub_account_id || "",
      );
      if (canEditArifpaySubaccount) {
        formPayload.append(
          "arifpay_subaccount_email",
          (formData.arifpay_subaccount_email || "").trim(),
        );
      }
      formPayload.append("contact_phone", formData.contact_phone || "");
      formPayload.append("contact_email", formData.contact_email || "");

      if (formData.license instanceof File) {
        formPayload.append("license", formData.license, formData.license.name);
      } else if (formData.license === null && originalFormData?.license) {
        formPayload.append("license", "");
      }

      if (formData.moa_file instanceof File) {
        formPayload.append(
          "moa_file",
          formData.moa_file,
          formData.moa_file.name,
        );
      } else if (formData.moa_file === null && originalFormData?.moa_file) {
        formPayload.append("moa_file", "");
      }

      if (formData.logo instanceof File) {
        formPayload.append("logo", formData.logo, formData.logo.name);
      } else if (
        formData.logo === null &&
        originalFormData?.logo &&
        logoPreview === null
      ) {
        formPayload.append("logo", "");
      }

      if (formData.cover_image instanceof File) {
        formPayload.append(
          "cover_image",
          formData.cover_image,
          formData.cover_image.name,
        );
      } else if (
        formData.cover_image === null &&
        originalFormData?.cover_image &&
        coverPreview === null
      ) {
        formPayload.append("cover_image", "");
      }

      if (editingSlug) {
        const response = await updateCompany(editingSlug, formPayload);
        const updatedCompany = response.data;

        setCompanies((currentCompanies) =>
          currentCompanies.map((company) =>
            company.slug === editingSlug
              ? ({
                  ...company,
                  ...updatedCompany,
                  logo: updatedCompany.logo ?? company.logo ?? null,
                  cover_image:
                    updatedCompany.cover_image ?? company.cover_image ?? null,
                } as CompanyListItem)
              : company,
          ),
        );

        if (updatedCompany.logo) setLogoPreview(updatedCompany.logo);
        if (updatedCompany.cover_image)
          setCoverPreview(updatedCompany.cover_image);

        setOriginalFormData((current) =>
          current
            ? {
                ...current,
                logo: (updatedCompany.logo ?? null) as any,
                cover_image: (updatedCompany.cover_image ?? null) as any,
              }
            : current,
        );

        if (isSuperAdmin) {
          setOriginalVerification(verificationDraft);
        }
      } else {
        await createCompany(formPayload);
      }

      showToast(
        "success",
        editingSlug ? t("updateSuccess") : t("createSuccess"),
      );
try {
  window.localStorage.removeItem(COMPANY_DRAFT_KEY);
} catch {
  /* ignore */
}
      setModalOpen(false);
      setCurrentStep(0);
      setIsEditingActive(false);
      await fetchData();
      resetForm();
    } catch (err: any) {
      console.error("[Company Creation/Update Failed]", {
        status: err?.response?.status,
        responseData: err?.response?.data,
        responseHeaders: err?.response?.headers,
        requestUrl: err?.config?.url,
        requestMethod: err?.config?.method,
        message: err?.message,
      });

      if (err?.response?.status === 401) {
        showToast("error", t("sessionExpired"));
        return;
      }

      const responseData = err?.response?.data;
      const fieldErrors = mapBackendErrors(responseData);
      const fieldCount = Object.keys(fieldErrors).length;

      if (fieldCount > 0) {
        setFormErrors((prev) => ({ ...prev, ...fieldErrors }));

        const firstField = Object.keys(fieldErrors)[0];
        const targetStep = FIELD_TO_STEP[firstField] ?? 0;
        setCurrentStep(targetStep);

        const summary = summarizeErrors(fieldErrors);
        showToast("error", summary || t("errorFieldsHighlighted"));
        return;
      }

      const msg =
        responseData?.message ||
        responseData?.detail ||
        (typeof responseData === "string" ? responseData : null) ||
        t("operationFailed");
      showToast("error", msg);
    } finally {
      setSubmitting(false);
    }
  };

  /* ──────────────────────────────────────────────────────────────
     Form Reset & Modal Close
     ────────────────────────────────────────────────────────────── */
  const resetForm = useCallback(() => {
    setEditingSlug(null);
    setCurrentStep(0);
    setFormData({ ...EMPTY_COMPANY_FORM });
    setOriginalFormData(null);
    setLogoPreview(null);
    setCoverPreview(null);
    setFormErrors({});
    setVerificationDraft(false);
    setOriginalVerification(false);
    setAgreedToTerms(false);
  }, []);
     const handleOpenCreateModal = useCallback(() => {
  resetForm();
  const draft = loadCompanyDraft();

  if (draft && hasAnyContent(draft.data as CompanyFormData)) {
    setFormData({ ...EMPTY_COMPANY_FORM, ...draft.data });
    setCurrentStep(draft.step ?? 0);
    setDraftRestored(true);
  } else {
    setCurrentStep(0);
    setDraftRestored(false);
  }

  setModalOpen(true);
}, [resetForm]);
 const handleCloseModal = useCallback(() => {
  setModalOpen(false);
  setCurrentStep(0);
  // Only discard state in edit mode; in create mode, keep the draft alive
  if (editingSlug) {
    resetForm();
  }
}, [resetForm, editingSlug]);
const handleClearAll = useCallback(() => {
  if (!window.confirm(t("clearAllConfirm"))) return;

  try {
    window.localStorage.removeItem(COMPANY_DRAFT_KEY);
  } catch {
    /* ignore */
  }

  setFormData({ ...EMPTY_COMPANY_FORM });
  setCurrentStep(0);
  setFormErrors({});
  setAgreedToTerms(false);
  setLogoPreview(null);
  setCoverPreview(null);
  setDraftRestored(false);
}, [t]);

  /* ──────────────────────────────────────────────────────────────
     Steps
     ────────────────────────────────────────────────────────────── */
  const steps = useMemo(
    () => [
      {
        id: "basic",
        title: <span className="text-secondary">{t("step1Title")}</span>,
        content: (
          <CompanyForm
            formData={formData}
            setFormData={setFormData}
            formErrors={formErrors}
            categories={categories}
            headCompanies={headCompanies}
            subcategories={subcategories}
            logoPreview={logoPreview}
            coverPreview={coverPreview}
            onLogoFileChange={handleLogoChange}
            onCoverFileChange={handleCoverChange}
            isEditingActive={true}
            canManageActiveStatus={isSuperAdmin}
            canEditArifpaySubaccount={canEditArifpaySubaccount}
            isSuperAdmin={isSuperAdmin}
            isMarketing={isMarketing}
            isCompanyVerified={verificationDraft}
            onVerificationChange={handleVerificationChange}
            submitting={submitting}
            editingSlug={editingSlug}
            headCompanyName={
              headCompanies.find((h) => h.id === formData.head_company)?.name ??
              null
            }
            currentStep={0}
            agreedToTerms={agreedToTerms}
            onAgreedToTermsChange={setAgreedToTerms}
            onSubmit={handleSubmit}
            onClose={handleCloseModal}
            showToast={showToast}
             onClearAll={!editingSlug ? handleClearAll : undefined}
  draftRestored={!editingSlug && draftRestored}
          />
        ),
        validate: validateBasicInfo,
      },
      {
        id: "location",
        title: <span className="text-secondary">{t("step2Title")}</span>,
        content: (
          <CompanyForm
            formData={formData}
            setFormData={setFormData}
            formErrors={formErrors}
            categories={categories}
            subcategories={subcategories}
            logoPreview={logoPreview}
            headCompanies={headCompanies}
            coverPreview={coverPreview}
            onLogoFileChange={handleLogoChange}
            onCoverFileChange={handleCoverChange}
            isEditingActive={true}
            canManageActiveStatus={isSuperAdmin}
            canEditArifpaySubaccount={canEditArifpaySubaccount}
            isSuperAdmin={isSuperAdmin}
            isMarketing={isMarketing}
            isCompanyVerified={verificationDraft}
            onVerificationChange={handleVerificationChange}
            submitting={submitting}
            editingSlug={editingSlug}
            headCompanyName={
              headCompanies.find((h) => h.id === formData.head_company)?.name ??
              null
            }
            currentStep={1}
            agreedToTerms={agreedToTerms}
            onAgreedToTermsChange={setAgreedToTerms}
            onSubmit={handleSubmit}
            onClose={handleCloseModal}
            showToast={showToast}
             onClearAll={!editingSlug ? handleClearAll : undefined}
  draftRestored={!editingSlug && draftRestored}
          />
        ),
        validate: validateLocation,
      },
      {
        id: "documents",
        title: <span className="text-secondary">{t("step3Title")}</span>,
        content: (
          <CompanyForm
            formData={formData}
            setFormData={setFormData}
            formErrors={formErrors}
            categories={categories}
            subcategories={subcategories}
            logoPreview={logoPreview}
            coverPreview={coverPreview}
            headCompanies={headCompanies}
            onLogoFileChange={handleLogoChange}
            onCoverFileChange={handleCoverChange}
            isEditingActive={true}
            canManageActiveStatus={isSuperAdmin}
            canEditArifpaySubaccount={canEditArifpaySubaccount}
            isSuperAdmin={isSuperAdmin}
            isMarketing={isMarketing}
            isCompanyVerified={verificationDraft}
            onVerificationChange={handleVerificationChange}
            submitting={submitting}
            editingSlug={editingSlug}
            headCompanyName={
              headCompanies.find((h) => h.id === formData.head_company)?.name ??
              null
            }
            currentStep={2}
            agreedToTerms={agreedToTerms}
            onAgreedToTermsChange={setAgreedToTerms}
            onSubmit={handleSubmit}
            onClose={handleCloseModal}
            showToast={showToast}
          />
        ),
        validate: validateDocuments,
      },
      {
        id: "summary",
        title: <span className="text-secondary">{t("step4Title")}</span>,
        content: (
          <CompanyForm
            formData={formData}
            setFormData={setFormData}
            formErrors={formErrors}
            categories={categories}
            subcategories={subcategories}
            logoPreview={logoPreview}
            coverPreview={coverPreview}
            headCompanies={headCompanies}
            onLogoFileChange={handleLogoChange}
            onCoverFileChange={handleCoverChange}
            isEditingActive={true}
            canManageActiveStatus={isSuperAdmin}
            canEditArifpaySubaccount={canEditArifpaySubaccount}
            isSuperAdmin={isSuperAdmin}
            isMarketing={isMarketing}
            isCompanyVerified={verificationDraft}
            onVerificationChange={handleVerificationChange}
            submitting={submitting}
            editingSlug={editingSlug}
            headCompanyName={
              headCompanies.find((h) => h.id === formData.head_company)?.name ??
              null
            }
            currentStep={3}
            agreedToTerms={agreedToTerms}
            onAgreedToTermsChange={setAgreedToTerms}
            onSubmit={handleSubmit}
            onClose={handleCloseModal}
            showToast={showToast}
          />
        ),
      },
    ],
    [
      formData,
      formErrors,
      categories,
      subcategories,
      headCompanies,
      logoPreview,
      coverPreview,
      submitting,
      editingSlug,
      handleSubmit,
      handleLogoChange,
      handleCoverChange,
      isSuperAdmin,
      isMarketing,
      verificationDraft,
      handleVerificationChange,
        handleClearAll,        // ← add
  draftRestored,  
      agreedToTerms,
      handleCloseModal,
      t,
      showToast,
    ],
  );

  /* ──────────────────────────────────────────────────────────────
     openEdit
     ────────────────────────────────────────────────────────────── */
  const openEdit = useCallback(
    async (company: CompanyListItem) => {
      if (!canEditCompany(company.slug)) {
        showToast("error", t("permissionDenied"));
        return;
      }

      let detail: any = company;
      try {
        const res = await getCompanyDetail(company.slug);
        detail = res.data;
      } catch (err) {
        console.warn("[openEdit] detail fetch failed, using list item", err);
      }

      setEditingSlug(company.slug);
      setCurrentStep(0);
      setAgreedToTerms(false);
      setFormErrors({});

      const newFormData: CompanyFormData = {
        name: detail.name ?? company.name ?? "",
        name_am: detail.name_am ?? company.name_am ?? "",
        slug: detail.slug ?? company.slug ?? "",
        head_company: detail.head_company ?? company.head_company ?? null,
        category: detail.category ?? company.category ?? 0,
        sub_category: detail.sub_category ?? company.sub_category ?? 0,
        business_type: detail.business_type ?? company.business_type ?? "",
        address: detail.address ?? company.address ?? "",
        address_am: detail.address_am ?? (company as any).address_am ?? "",
        description:
          detail.description ??
          (detail as any).desc ??
          (detail as any).about ??
          company.description ??
          "",
        description_am:
          detail.description_am ??
          (detail as any).descriptionAm ??
          (company as any).description_am ??
          "",
        contact_phone:
          detail.contact_phone ??
          (detail as any).phone ??
          (detail as any).phone_number ??
          company.contact_phone ??
          "",
        contact_email:
          detail.contact_email ??
          (detail as any).email ??
          company.contact_email ??
          "",
        minimum_order_total:
          detail.minimum_order_total ?? company.minimum_order_total ?? "0.00",
        maximum_cod_total:
          detail.maximum_cod_total ?? company.maximum_cod_total ?? "0.00",
        latitude: detail.latitude ?? company.latitude ?? "",
        longitude: detail.longitude ?? company.longitude ?? "",
        delivery_fee_per_km:
          detail.delivery_fee_per_km ?? company.delivery_fee_per_km ?? "0.00",
        is_active: detail.is_active ?? company.is_active ?? false,
        supports_table_service:
          detail.supports_table_service ??
          company.supports_table_service ??
          false,
        show_order_queue: Boolean(
          detail.show_order_queue ?? company.show_order_queue,
        ),
        meal_periods:
          Array.isArray(detail.meal_periods) && detail.meal_periods.length > 0
            ? detail.meal_periods
            : (company as any).meal_periods || [],
        logo: null,
        cover_image: null,
        tin_number: detail.tin_number ?? company.tin_number ?? "",
        vat_registration_number:
          detail.vat_registration_number ??
          company.vat_registration_number ??
          "",
        fan_number: detail.fan_number ?? (company as any).fan_number ?? "",
        tax_type: "none",
        show_vat: Boolean(detail.show_vat ?? (company as any).show_vat),
        license: detail.license ?? (company as any).license ?? null,
        moa_file: detail.moa_file ?? (company as any).moa_file ?? null,
        chapa_sub_account_id:
          detail.chapa_sub_account_id ??
          (company as any).chapa_sub_account_id ??
          "",
        arifpay_subaccount_email:
          (detail as any).arifpay_subaccount_email ??
          (company as any).arifpay_subaccount_email ??
          "",
        terms_signatory_name:
          detail.terms_signatory_name ??
          (company as any).terms_signatory_name ??
          "",
        terms_signatory_role:
          detail.terms_signatory_role ??
          (company as any).terms_signatory_role ??
          "Owner",
      };

      setFormData(newFormData);
      setOriginalFormData({
        ...newFormData,
        logo: detail.logo ?? company.logo ?? null,
        cover_image: detail.cover_image ?? company.cover_image ?? null,
      });

      const initialVerification = Boolean(
        detail.is_verified ?? company.is_verified,
      );
      setVerificationDraft(initialVerification);
      setOriginalVerification(initialVerification);
      setAgreedToTerms(Boolean(detail.terms_agreed ?? company.terms_agreed));

      const logoUrl = detail.logo ?? company.logo;
      const coverUrl = detail.cover_image ?? company.cover_image;
      if (logoUrl) setLogoPreview(logoUrl);
      if (coverUrl) setCoverPreview(coverUrl);

      if (isSuperAdmin || isMarketing) {
        setModalOpen(true);
      } else {
        setIsEditingActive(true);
      }
    },
    [canEditCompany, isSuperAdmin, isMarketing, showToast, t],
  );

  const closeInlineEdit = useCallback(() => {
    setEditingSlug(null);
    setIsEditingActive(false);
    setAgreedToTerms(false);
    setFormErrors({});
  }, []);

  const handleDeleteClick = useCallback((company: CompanyListItem) => {
    setDeleteTarget(company);
  }, []);

  const clearAllFilters = useCallback(() => {
    setInputValue("");
    setSearchTerm("");
    setBusinessTypeFilter("all");
    setCategoryFilter("all");
    setSubCategoryFilter("all");
    setCreatedAtFilter("all");
  }, []);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteCompany(deleteTarget.slug);
      showToast("success", t("deleteSuccess"));
      setDeleteTarget(null);
      fetchData();
    } catch (err: any) {
      showToast("error", err.response?.data?.detail || t("deleteFailed"));
    }
  };

  if (error) return <ErrorView error={error} onRetry={fetchData} />;

  // ── HEIGHT FIX: For Non-Super-Admin, increase height & remove overflow-hidden ──
  if (loading) {
    return (
      <div
        className={`rounded-2xl border border-gray-200/80 bg-white p-4 shadow-sm sm:px-6 sm:py-4 lg:px-4 lg:py-4 ${
          isSuperAdmin || isMarketing
            ? ""
            : "min-h-[calc(100vh-160px)]"
        }`}
      >
        <PageHeader
          title={
            isSuperAdmin || isMarketing ? t("pageTitle") : t("pageTitleDetail")
          }
          description={
            isSuperAdmin
              ? t("pageDescSuperAdmin")
              : isMarketing
                ? t("pageDescMarketing")
                : t("pageDescCompany")
          }
          icon={Building2}
          loading
          className="mb-0 sm:mb-6"
        />
        {isSuperAdmin || isMarketing ? (
          <SkeletonTable rowCount={pageSize} />
        ) : (
          <SkeletonDetailCard />
        )}
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border border-secondary/10 bg-white p-4 shadow-sm sm:p-6 lg:p-8 ${
        isSuperAdmin || isMarketing
          ? ""
          : "min-h-[calc(100vh-160px)]"
      }`}
    >
      <Toast toast={toast} />
      <div
        className={
          isSuperAdmin || isMarketing
            ? ""
            : "flex min-h-[calc(100vh-200px)] flex-col"
        }
      >
        <PageHeader
          title={
            isSuperAdmin || isMarketing ? t("pageTitle") : t("pageTitleDetail")
          }
          description={
            isSuperAdmin
              ? t("pageDescSuperAdmin")
              : isMarketing
                ? t("pageDescMarketing")
                : t("pageDescCompany")
          }
          icon={Building2}
          className={
            isSuperAdmin || isMarketing
              ? "mb-0 sm:mb-5"
              : "mb-0 shrink-0 sm:mb-5"
          }
          actions={
            canAddCompany ? (
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-secondary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#5b4694] hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50 focus-visible:ring-offset-2 sm:w-auto"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">{t("addCompany")}</span>
                <span className="sm:hidden">{t("add")}</span>
              </button>
            ) : undefined
          }
          actionMobile={
            canAddCompany ? (
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-secondary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#5b4694] hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/50 focus-visible:ring-offset-2 sm:w-auto"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">{t("addCompany")}</span>
                <span className="sm:hidden">{t("add")}</span>
              </button>
            ) : undefined
          }
        />

        {isSuperAdmin && companyViewTab === "applications" ? (
          <VendorApplications />
        ) : (
          <>
            {(isSuperAdmin || isMarketing) && (
              <div className="sticky -top-6 z-[2] -mt-4 w-full bg-white">
                <div className="mb-2 mt-1 w-full rounded-xl bg-white md:p-2.5">
                  <CompanyFilters
                    pageSize={pageSize}
                    onPageSizeChange={setPageSize}
                    inputValue={inputValue}
                    onInputChange={handleInputChange}
                    loading={loading}
                    sortField={sortField}
                    sortOrder={sortOrder}
                    onSortChange={onSortChange}
                    businessTypeFilter={businessTypeFilter}
                    onBusinessTypeChange={setBusinessTypeFilter}
                    businessTypeOptions={businessTypeOptions}
                    businessTypeLabelsAm={businessTypeLabelsAm}
                    categoryFilter={categoryFilter}
                    onCategoryChange={setCategoryFilter}
                    categoryOptions={categoryOptions}
                    categoryLabelsAm={categoryLabelsAm}
                    subCategoryFilter={subCategoryFilter}
                    onSubCategoryChange={setSubCategoryFilter}
                    subCategoryOptions={subCategoryOptions}
                    subCategoryLabelsAm={subCategoryLabelsAm}
                    createdAtFilter={createdAtFilter}
                    onCreatedAtChange={setCreatedAtFilter}
                    hasActiveFilters={hasActiveFilters}
                    onClearAll={clearAllFilters}
                  />
                </div>
              </div>
            )}

            {isSuperAdmin || isMarketing ? (
              <div>
                <SuperAdminView
                  paginatedItems={paginatedItemsWithRowNumber}
                  allFilteredItems={filteredCompanies}
                  columns={columns}
                  loading={loading}
                  sortField={sortField}
                  sortOrder={sortOrder}
                  onSort={handleSort}
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={goToPage}
                  onEdit={(company) => void openEdit(company)}
                  onDelete={canDeleteCompany ? handleDeleteClick : undefined}
                  inputValue={inputValue}
                  onInputChange={handleInputChange}
                  onSortChange={onSortChange}
                  businessTypeFilter={businessTypeFilter}
                  onBusinessTypeChange={setBusinessTypeFilter}
                  categoryFilter={categoryFilter}
                  onCategoryChange={setCategoryFilter}
                  subCategoryFilter={subCategoryFilter}
                  onSubCategoryChange={setSubCategoryFilter}
                  businessTypeOptions={businessTypeOptions}
                  businessTypeLabelsAm={businessTypeLabelsAm}
                  categoryOptions={categoryOptions}
                  categoryLabelsAm={categoryLabelsAm}
                  subCategoryOptions={subCategoryOptions}
                  subCategoryLabelsAm={subCategoryLabelsAm}
                  onClearAll={clearAllFilters}
                  pageSize={pageSize}
                  onPageSizeChange={setPageSize}
                />
              </div>
            ) : (
              /* HEIGHT FIX: no forced flex-1/overflow-hidden squeezing the card */
              <div className="flex-1 rounded-xl border border-secondary/10 bg-white shadow-sm">
                <NonSuperAdminView
                  companies={companies}
                  userCompanyRole={currentCompanyRole}
                  onEdit={(company) => void openEdit(company)}
                  loading={loading}
                  formData={formData}
                  headCompanies={headCompanies}
                  setFormData={setFormData}
                  formErrors={formErrors}
                  categories={categories}
                  subcategories={subcategories}
                  logoPreview={logoPreview}
                  coverPreview={coverPreview}
                  onLogoFileChange={handleLogoChange}
                  onCoverFileChange={handleCoverChange}
                  isEditingActive={isEditingActive}
                  submitting={submitting}
                  editingSlug={editingSlug}
                  headCompanyName={
                    headCompanies.find((h) => h.id === formData.head_company)
                      ?.name ??
                    companies[0]?.head_company_detail?.name ??
                    null
                  }
                  agreedToTerms={agreedToTerms}
                  onAgreedToTermsChange={setAgreedToTerms}
                  onSubmit={handleSubmit}
                  onCloseForm={closeInlineEdit}
                  showToast={showToast}
                />
              </div>
            )}
          </>
        )}

        <MultiStepFormModal
          isOpen={modalOpen}
          onClose={handleCloseModal}
          steps={steps}
         initialStep={currentStep} 
          onStepChange={setCurrentStep}
          onSubmit={handleSubmit}
          submitting={submitting}
          disableSubmit={Boolean(
            isMarketing &&
              !editingSlug &&
              (!agreedToTerms || !formData.terms_signatory_name?.trim()),
          )}
          maxWidth="2xl"
        />

        <DeleteConfirmModal
          isOpen={!!deleteTarget}
          title={deleteTarget?.name || ""}
          onConfirm={handleDelete}
          deleteTitle={t("deleteCompanyTitle")}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>

      {showMapPicker && (
        <LocationPickerModal
          isOpen={showMapPicker}
          onClose={() => setShowMapPicker(false)}
          onSelect={(selectedLat, selectedLon) => {
            setFormData((prev) => ({
              ...prev,
              latitude: selectedLat,
              longitude: selectedLon,
            }));
          }}
          onSelectAddress={(address) => {
            setFormData((prev) => ({
              ...prev,
              address: address,
            }));
          }}
          initialLat={formData.latitude}
          initialLon={formData.longitude}
          initialAddress={formData.address}
        />
      )}
    </div>
  );
}