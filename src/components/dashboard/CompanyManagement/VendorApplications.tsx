// src/components/dashboard/CompanyManagement/VendorApplications.tsx
import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  FileCheck,
  RefreshCw,
  Eye,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Building2,
  User,
  MapPin,
  ExternalLink,
  FileText,
  ShieldCheck,
  Send,
  Loader2,
  X,
  Percent,
  Calendar,
  Inbox,
  MessageSquare,
  Check,
  Copy,
  Phone,
  Mail,
  BriefcaseBusiness,
  Layers,
  FolderTree,
} from "lucide-react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import {
  getAdminVendorApplications,
  approveVendorApplication,
  requestVendorApplicationRevision,
  rejectVendorApplication,
  type VendorApplication,
} from "../../../services/api";
import { useToast } from "../../../hooks/useToast";
import { Toast } from "../../ui/Toast";
import { DataTable, type Column } from "../../ui/DataTable";
import { Pagination } from "../../ui/Pagination";
import { SearchInput } from "../../ui/SearchInput";
import PageHeader from "../../ui/PageHeader";
import { formatDate, formatDateTime } from "../../../utils/dateFormatter";

/* -------------------------------------------------------------------------- */
/*                              STATUS PALETTE                                */
/* -------------------------------------------------------------------------- */
// Allowed palette: #6750A4 (brand), white, black/gray text, RED for rejected.
const STATUS_CONFIG: Record<
  string,
  {
    label: string;
    labelAm: string;
    bg: string;
    text: string;
    border: string;
    dot: string;
  }
> = {
  pending: {
    label: "Pending",
    labelAm: "በመጠባበቅ",
    bg: "bg-white",
    text: "text-gray-700",
    border: "border-gray-200",
    dot: "bg-gray-400",
  },
  revision_requested: {
    label: "Revision",
    labelAm: "ክለሳ",
    bg: "bg-[#6750A4]/[0.08]",
    text: "text-[#6750A4]",
    border: "border-[#6750A4]/25",
    dot: "bg-[#6750A4]",
  },
  approved: {
    label: "Approved",
    labelAm: "ጸድቋል",
    bg: "bg-[#6750A4]",
    text: "text-white",
    border: "border-[#6750A4]",
    dot: "bg-white",
  },
  rejected: {
    label: "Rejected",
    labelAm: "ውድቅ",
    bg: "bg-red-50",
    text: "text-red-700",
    border: "border-red-200",
    dot: "bg-red-500",
  },
};

/* -------------------------------------------------------------------------- */
/*                                  STAT CARD                                 */
/* -------------------------------------------------------------------------- */
const StatCard: React.FC<{
  title: string;
  value: number;
  icon: React.ElementType;
}> = ({ title, value, icon: Icon }) => (
  <motion.div
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.25 }}
    className="rounded-xl border border-gray-200 bg-white p-3 transition hover:border-[#6750A4]/30 sm:p-3.5"
  >
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-gray-500">
          {title}
        </p>
        <p className="mt-0.5 text-xl font-bold text-gray-900 sm:text-2xl">
          {value}
        </p>
      </div>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#6750A4]/10">
        <Icon className="h-4 w-4 text-[#6750A4]" />
      </div>
    </div>
  </motion.div>
);

/* -------------------------------------------------------------------------- */
/*                                CARD WRAPPER                                */
/* -------------------------------------------------------------------------- */
const Card = ({
  children,
  title,
  icon: Icon,
  className = "",
}: {
  children?: React.ReactNode;
  title?: string;
  icon: React.ElementType;
  className?: string;
}) => (
  <div
    className={`min-w-0 rounded-xl border border-gray-200 bg-white p-3 ${className}`}
  >
    <div className="mb-2 flex items-center gap-2 border-b border-gray-100 pb-2">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#6750A4]/10">
        <Icon className="h-3.5 w-3.5 text-[#6750A4]" />
      </div>
      <h4 className="min-w-0 truncate text-xs font-semibold text-gray-900">
        {title}
      </h4>
    </div>
    {children}
  </div>
);

/* -------------------------------------------------------------------------- */
/*                            MAIN COMPONENT                                  */
/* -------------------------------------------------------------------------- */
export default function VendorApplications(): React.JSX.Element {
  const { i18n } = useTranslation();
  const isAmharic = i18n.language?.startsWith("am");
  const tr = (en: string, am: string) => (isAmharic ? am : en);

  const { toast, showToast } = useToast();

  const [applications, setApplications] = useState<VendorApplication[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const [selectedApp, setSelectedApp] = useState<VendorApplication | null>(null);

  const [actionTab, setActionTab] = useState<"approve" | "revision" | "reject">(
    "approve",
  );
  const [platformFee, setPlatformFee] = useState<string>("2.50");
  const [graceMonths, setGraceMonths] = useState<number>(3);
  const [adminNotes, setAdminNotes] = useState<string>("");
  const [revisionFeedback, setRevisionFeedback] = useState<string>("");
  const [rejectionReason, setRejectionReason] = useState<string>("");
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  const [copiedField, setCopiedField] = useState("");

  const handleCopy = async (value: string, field: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(""), 1500);
    } catch {
      console.error("Failed to copy text");
    }
  };

  const fetchApplications = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getAdminVendorApplications();
      const list = Array.isArray(res.data)
        ? res.data
        : (res.data as any)?.results || [];
      setApplications(list);
    } catch (err: any) {
      console.error("Failed to load vendor applications:", err);
      showToast(
        "error",
        tr(
          "Failed to load vendor applications.",
          "የሻጭ ማመልከቻዎችን ማምጣት አልተቻለም።",
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, searchTerm]);

  const filteredApplications = useMemo(() => {
    return applications.filter((app) => {
      if (statusFilter !== "all" && app.status !== statusFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        return (
          app.reference_code?.toLowerCase().includes(q) ||
          app.name?.toLowerCase().includes(q) ||
          app.tin_number?.toLowerCase().includes(q) ||
          app.contact_name?.toLowerCase().includes(q) ||
          app.contact_email?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [applications, statusFilter, searchTerm]);

  const paginatedApplications = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredApplications.slice(start, start + pageSize);
  }, [filteredApplications, currentPage]);

  const counts = useMemo(
    () => ({
      all: applications.length,
      pending: applications.filter((a) => a.status === "pending").length,
      revision_requested: applications.filter(
        (a) => a.status === "revision_requested",
      ).length,
      approved: applications.filter((a) => a.status === "approved").length,
      rejected: applications.filter((a) => a.status === "rejected").length,
    }),
    [applications],
  );

  const handleOpenReview = (app: VendorApplication) => {
    setSelectedApp(app);
    setActionTab("approve");
    setPlatformFee("2.50");
    setGraceMonths(3);
    setAdminNotes(app.admin_notes || "");
    setRevisionFeedback(app.revision_feedback || "");
    setRejectionReason("");
  };

  const handleApprove = async () => {
    if (!selectedApp) return;
    try {
      setActionLoading(true);
      const res = await approveVendorApplication(selectedApp.id, {
        platform_fee_percent: platformFee,
        platform_fee_grace_period_months: graceMonths,
        admin_notes: adminNotes,
      });

      showToast(
        "success",
        res.data.message ||
          tr(
            "Company approved and owner onboarding email sent!",
            "ኩባንያው ጸድቆ የባለቤት ማስጀመሪያ ኢሜይል ተልኳል!",
          ),
      );

      setApplications((prev) =>
        prev.map((a) =>
          a.id === selectedApp.id
            ? {
                ...a,
                status: "approved",
                promoted_company_slug: res.data.company_slug,
                admin_notes: adminNotes,
              }
            : a,
        ),
      );
      setSelectedApp(null);
    } catch (err: any) {
      console.error("Approval error:", err);
      const msg =
        err.response?.data?.detail ||
        tr("Failed to approve application.", "ማመልከቻውን ማጽደቅ አልተቻለም።");
      showToast("error", msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRequestRevision = async () => {
    if (!selectedApp) return;
    if (!revisionFeedback.trim()) {
      showToast(
        "error",
        tr(
          "Please provide revision feedback instructions for the vendor.",
          "እባክዎ ለሻጩ የክለሳ መመሪያ ያቅርቡ።",
        ),
      );
      return;
    }
    try {
      setActionLoading(true);
      const res = await requestVendorApplicationRevision(selectedApp.id, {
        revision_feedback: revisionFeedback.trim(),
      });

      showToast(
        "success",
        res.data.message ||
          tr(
            "Revision request email dispatched to applicant.",
            "የክለሳ ጥያቄ ኢሜይል ለአመልካቹ ተልኳል።",
          ),
      );

      setApplications((prev) =>
        prev.map((a) =>
          a.id === selectedApp.id
            ? {
                ...a,
                status: "revision_requested",
                revision_feedback: revisionFeedback.trim(),
              }
            : a,
        ),
      );
      setSelectedApp(null);
    } catch (err: any) {
      console.error("Revision request error:", err);
      const msg =
        err.response?.data?.detail ||
        tr("Failed to request revision.", "ክለሳ መጠየቅ አልተቻለም።");
      showToast("error", msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!selectedApp) return;
    try {
      setActionLoading(true);
      const res = await rejectVendorApplication(selectedApp.id, {
        rejection_reason: rejectionReason.trim(),
      });

      showToast(
        "success",
        res.data.message ||
          tr(
            "Application rejected and vendor notified.",
            "ማመልከቻው ውድቅ ተደርጓል፤ ሻጩም ተመልክቷል።",
          ),
      );

      setApplications((prev) =>
        prev.map((a) =>
          a.id === selectedApp.id
            ? {
                ...a,
                status: "rejected",
                admin_notes: rejectionReason.trim()
                  ? `${a.admin_notes || ""}\nRejection Reason: ${rejectionReason.trim()}`
                  : a.admin_notes,
              }
            : a,
        ),
      );
      setSelectedApp(null);
    } catch (err: any) {
      console.error("Rejection error:", err);
      const msg =
        err.response?.data?.detail ||
        tr("Failed to reject application.", "ማመልከቻውን ውድቅ ማድረግ አልተቻለም።");
      showToast("error", msg);
    } finally {
      setActionLoading(false);
    }
  };

  /* ------------------------------- COLUMNS -------------------------------- */
  const columns: Column<VendorApplication>[] = [
    {
      key: "reference_code",
      header: tr("Ref", "ማጣቀሻ"),
      className: "whitespace-nowrap",
      render: (app) => (
        <div>
          <div className="font-mono text-xs font-bold text-[#6750A4]">
            #{app.reference_code}
          </div>
          <div className="text-[10px] text-gray-500">
            {formatDate(app.created_at, i18n.language)}
          </div>
        </div>
      ),
    },
    {
      key: "name",
      header: tr("Business", "ንግድ"),
      render: (app) => (
        <div className="min-w-[140px]">
          <div className="text-xs font-semibold text-gray-900">{app.name}</div>
          {app.name_am && (
            <div className="text-[10px] text-gray-500">{app.name_am}</div>
          )}
        </div>
      ),
    },
    {
      key: "category",
      header: tr("Category", "ምድብ"),
      render: (app) => (
        <div className="min-w-[110px]">
          <div className="text-xs font-medium text-gray-800">
            {app.category_name || tr("—", "—")}
          </div>
          {app.sub_category_name && (
            <div className="text-[10px] text-gray-500">
              {app.sub_category_name}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "contact",
      header: tr("Contact", "እውቂያ"),
      render: (app) => (
        <div className="min-w-[140px]">
          <div className="text-xs font-medium text-gray-800">
            {app.contact_name}
          </div>
          <div className="text-[10px] text-gray-500">{app.contact_email}</div>
        </div>
      ),
    },
    {
      key: "tin_number",
      header: tr("TIN", "TIN"),
      className: "whitespace-nowrap font-mono text-xs text-gray-700",
      render: (app) => app.tin_number,
    },
    {
      key: "status",
      header: tr("Status", "ሁኔታ"),
      className: "whitespace-nowrap",
      render: (app) => {
        const cfg = STATUS_CONFIG[app.status] || STATUS_CONFIG.pending;
        return (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cfg.bg} ${cfg.text} ${cfg.border}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
            {isAmharic ? cfg.labelAm : cfg.label}
          </span>
        );
      },
    },
    {
      key: "actions",
      header: "",
      className: "whitespace-nowrap text-right",
      render: (app) => (
        <button
          type="button"
          onClick={() => handleOpenReview(app)}
          className="inline-flex items-center gap-1 rounded-lg bg-[#6750A4] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#554187] active:scale-95"
        >
          <Eye className="h-3 w-3" />
          {tr("Review", "ገምግም")}
        </button>
      ),
    },
  ];

  const tabs: { id: string; label: string; labelAm: string }[] = [
    { id: "all", label: "All", labelAm: "ሁሉም" },
    { id: "pending", label: "Pending", labelAm: "በመጠባበቅ" },
    { id: "revision_requested", label: "Revisions", labelAm: "ክለሳዎች" },
    { id: "approved", label: "Approved", labelAm: "የጸደቁ" },
    { id: "rejected", label: "Rejected", labelAm: "ውድቅ" },
  ];

  /* -------------------------------- RENDER -------------------------------- */
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-3 sm:p-4 lg:p-5">
      <Toast toast={toast} />

      <PageHeader
        title={tr(
          "Vendor Self-Registration Requests",
          "የሻጭ ራስ-ምዝገባ ጥያቄዎች",
        )}
        description={tr(
          "Review submitted Trade Licenses and compliance documents, request revisions, or approve & promote stores.",
          "የቀረቡ የንግድ ፈቃዶችን እና የተገዢነት ሰነዶችን ይገምግሙ፣ ክለሳ ይጠይቁ ወይም ሱቆችን ያጽድቁ።",
        )}
        icon={FileCheck}
        loading={loading && applications.length === 0}
        badge={
          counts.pending > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#6750A4]/25 bg-[#6750A4]/10 px-2 py-0.5 text-[10px] font-semibold text-[#6750A4]">
              <Clock className="h-3 w-3" />
              {counts.pending} {tr("Pending", "በመጠባበቅ")}
            </span>
          ) : undefined
        }
        actions={
          <button
            type="button"
            onClick={fetchApplications}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6750A4] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#554187] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {tr("Refresh", "አድስ")}
          </button>
        }
        className="mb-4"
      />

      {/* Stats */}
      <div className="mb-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard
          title={tr("Total", "ጠቅላላ")}
          value={counts.all}
          icon={Inbox}
        />
        <StatCard
          title={tr("Pending", "በመጠባበቅ")}
          value={counts.pending}
          icon={Clock}
        />
        <StatCard
          title={tr("Revisions", "ክለሳ")}
          value={counts.revision_requested}
          icon={MessageSquare}
        />
        <StatCard
          title={tr("Approved", "የጸደቁ")}
          value={counts.approved}
          icon={CheckCircle2}
        />
      </div>

      {/* Tabs + Search */}
      <div className="mb-3 flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-2 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
          {tabs.map((tab) => {
            const active = statusFilter === tab.id;
            const isReject = tab.id === "rejected";
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`h-8 shrink-0 whitespace-nowrap rounded-md px-2.5 text-[11px] font-semibold transition ${
                  active
                    ? isReject
                      ? "bg-red-600 text-white"
                      : "bg-[#6750A4] text-white"
                    : "bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                {isAmharic ? tab.labelAm : tab.label}
              </button>
            );
          })}
        </div>
        <div className="w-full sm:w-56">
          <SearchInput
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder={tr(
              "Search reference, name, TIN…",
              "በማጣቀሻ፣ ስም ወይም TIN ይፈልጉ…",
            )}
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <DataTable
          columns={columns}
          data={paginatedApplications}
          loading={loading}
          emptyMessage={
            searchTerm || statusFilter !== "all"
              ? tr(
                  "No vendor applications match your filter.",
                  "ከማጣሪያው ጋር የሚዛመድ ማመልከቻ የለም።",
                )
              : tr(
                  "No vendor applications yet.",
                  "እስካሁን ማመልከቻ የለም።",
                )
          }
        />
        {filteredApplications.length > pageSize && (
          <div className="border-t border-gray-100 p-2.5">
            <Pagination
              currentPage={currentPage}
              totalPages={Math.ceil(filteredApplications.length / pageSize)}
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </div>

      {/* ======================= REVIEW MODAL ======================= */}
      {selectedApp && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-sm sm:p-4">
          <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            {/* HEADER */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-100 bg-white px-4 py-2.5 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#6750A4]/10 text-[#6750A4]">
                  <Building2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="truncate text-sm font-bold text-gray-900 sm:text-base">
                      {selectedApp.name}
                    </h3>
                    <span className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-gray-600">
                      {selectedApp.reference_code}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_CONFIG[selectedApp.status]?.bg} ${STATUS_CONFIG[selectedApp.status]?.text} ${STATUS_CONFIG[selectedApp.status]?.border}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${STATUS_CONFIG[selectedApp.status]?.dot}`}
                      />
                      {isAmharic
                        ? STATUS_CONFIG[selectedApp.status]?.labelAm
                        : STATUS_CONFIG[selectedApp.status]?.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-gray-500">
                    {tr("Submitted", "የቀረበበት")} ·{" "}
                    {formatDateTime(selectedApp.created_at, i18n.language)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                aria-label={tr("Close", "ዝጋ")}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition hover:bg-gray-50 hover:text-gray-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* BODY */}
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-gray-50/60 p-3 sm:p-4">
              {/* Status banners */}
              {selectedApp.status === "approved" && (
                <div className="flex items-start gap-2 rounded-lg border border-[#6750A4]/25 bg-[#6750A4]/[0.06] p-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6750A4]" />
                  <div className="min-w-0 text-xs">
                    <p className="font-semibold text-gray-900">
                      {tr("Application approved", "ማመልከቻው ጸድቋል")}
                    </p>
                    {selectedApp.promoted_company_slug && (
                      <p className="mt-0.5 text-gray-600">
                        {tr("Live slug:", "Slug፦")}{" "}
                        <span className="break-all font-mono font-semibold text-[#6750A4]">
                          {selectedApp.promoted_company_slug}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              )}

              {selectedApp.status === "revision_requested" &&
                selectedApp.revision_feedback && (
                  <div className="flex items-start gap-2 rounded-lg border border-[#6750A4]/25 bg-[#6750A4]/[0.06] p-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#6750A4]" />
                    <div className="min-w-0 text-xs">
                      <p className="font-semibold text-gray-900">
                        {tr("Revision requested", "ክለሳ ተጠይቋል")}
                      </p>
                      <p className="mt-0.5 leading-relaxed text-gray-600">
                        {selectedApp.revision_feedback}
                      </p>
                    </div>
                  </div>
                )}

              {selectedApp.status === "rejected" && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <div className="min-w-0 text-xs">
                    <p className="font-semibold text-red-700">
                      {tr("Application rejected", "ማመልከቻው ውድቅ ተደርጓል")}
                    </p>
                    {selectedApp.admin_notes && (
                      <p className="mt-0.5 leading-relaxed text-red-700/90">
                        {selectedApp.admin_notes}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* INFO GRID */}
              <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                {/* 1. BUSINESS PROFILE */}
                <Card
                  title={tr("Business Profile", "የንግድ መገለጫ")}
                  icon={Building2}
                >
                  <div className="space-y-2 text-xs">
                    <div className="rounded-lg bg-[#6750A4]/[0.05] p-2">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-gray-500">
                        {tr("Name", "ስም")}
                      </p>
                      <p className="mt-0.5 break-words text-xs font-semibold text-gray-900">
                        {selectedApp.name || "—"}
                      </p>
                      {selectedApp.name_am && (
                        <p className="text-[11px] text-gray-600">
                          {selectedApp.name_am}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="rounded-md border border-gray-100 bg-white p-1.5">
                        <p className="flex items-center gap-1 text-[10px] text-gray-500">
                          <Layers className="h-3 w-3 text-[#6750A4]" />
                          {tr("Category", "ምድብ")}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] font-semibold text-gray-900">
                          {selectedApp.category_name || "—"}
                        </p>
                      </div>
                      <div className="rounded-md border border-gray-100 bg-white p-1.5">
                        <p className="flex items-center gap-1 text-[10px] text-gray-500">
                          <FolderTree className="h-3 w-3 text-[#6750A4]" />
                          {tr("Sub-cat", "ንዑስ")}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] font-semibold text-gray-900">
                          {selectedApp.sub_category_name || "—"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-md border border-gray-100 bg-white p-1.5">
                      <span className="flex items-center gap-1 text-[10px] text-gray-500">
                        <BriefcaseBusiness className="h-3 w-3 text-[#6750A4]" />
                        {tr("Type", "አይነት")}
                      </span>
                      <span className="rounded-full bg-[#6750A4]/10 px-2 py-0.5 text-[10px] font-semibold capitalize text-[#6750A4]">
                        {selectedApp.business_type || "—"}
                      </span>
                    </div>

                    {selectedApp.description && (
                      <div className="rounded-md border border-gray-100 bg-white p-1.5">
                        <p className="flex items-center gap-1 text-[10px] text-gray-500">
                          <FileText className="h-3 w-3 text-[#6750A4]" />
                          {tr("Overview", "አጠቃላይ እይታ")}
                        </p>
                        <p className="mt-0.5 line-clamp-3 text-[11px] leading-relaxed text-gray-700">
                          {selectedApp.description}
                        </p>
                      </div>
                    )}
                  </div>
                </Card>

                {/* 2. APPLICANT & SIGNATORY */}
                <Card
                  title={tr("Applicant & Signatory", "አመልካች እና ፈራሚ")}
                  icon={User}
                >
                  <div className="space-y-2 text-xs">
                    {/* Applicant */}
                    <div className="flex items-center gap-2 rounded-lg border border-gray-100 bg-white p-2">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#6750A4]/10 text-sm font-bold text-[#6750A4]">
                        {selectedApp.contact_name?.charAt(0)?.toUpperCase() ||
                          "A"}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-gray-900">
                          {selectedApp.contact_name || "—"}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-gray-500">
                          <Phone className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {selectedApp.contact_phone || "—"}
                          </span>
                          {selectedApp.contact_phone && (
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(selectedApp.contact_phone!, "phone")
                              }
                              className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-gray-400 hover:text-[#6750A4]"
                            >
                              {copiedField === "phone" ? (
                                <Check className="h-3 w-3 text-[#6750A4]" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-gray-500">
                          <Mail className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {selectedApp.contact_email || "—"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Signatory */}
                    <div className="flex items-center gap-2 rounded-lg border border-gray-100 bg-white p-2">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#6750A4]/10 text-sm font-bold text-[#6750A4]">
                        {(
                          selectedApp.terms_signatory_name ||
                          selectedApp.contact_name
                        )
                          ?.charAt(0)
                          ?.toUpperCase() || "A"}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-gray-900">
                          {selectedApp.terms_signatory_name ||
                            selectedApp.contact_name ||
                            "—"}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-gray-500">
                          <ShieldCheck className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {selectedApp.terms_signatory_role ||
                              tr("Owner", "ባለቤት")}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Terms agreed */}
                    <div className="flex items-center justify-between gap-2 rounded-md bg-[#6750A4]/[0.05] px-2 py-1.5 text-[10px]">
                      <span className="text-gray-600">
                        {tr("Terms agreed", "ውሎች ተስማምተዋል")}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#6750A4]">
                        <CheckCircle2 className="h-3 w-3" />
                        {formatDate(selectedApp.created_at, i18n.language)}
                      </span>
                    </div>
                  </div>
                </Card>

                {/* 3. LOCATION */}
                <Card
                  title={tr("Location & GPS", "አካባቢ እና GPS")}
                  icon={MapPin}
                >
                  <div className="space-y-2 text-xs">
                    <div className="rounded-md border border-gray-100 bg-white p-2">
                      <p className="text-[10px] text-gray-500">
                        {tr("Address", "አድራሻ")}
                      </p>
                      <p className="mt-0.5 break-words text-[11px] leading-relaxed text-gray-800">
                        {selectedApp.address || "—"}
                      </p>
                    </div>

                    {selectedApp.latitude && selectedApp.longitude && (
                      <div className="flex items-center justify-between gap-2 rounded-md border border-gray-100 bg-white p-2">
                        <div className="min-w-0">
                          <p className="text-[10px] text-gray-500">
                            {tr("Coordinates", "መጋጠሚያ")}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-[11px] font-semibold text-gray-700">
                            {selectedApp.latitude}, {selectedApp.longitude}
                          </p>
                        </div>
                        <a
                          href={`https://www.google.com/maps?q=${selectedApp.latitude},${selectedApp.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#6750A4]/10 px-2 py-1 text-[10px] font-semibold text-[#6750A4] transition hover:bg-[#6750A4]/15"
                        >
                          <MapPin className="h-3 w-3" />
                          {tr("Map", "ካርታ")}
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                    )}
                  </div>
                </Card>

                {/* 4. TAX COMPLIANCE */}
                <Card
                  title={tr("Tax Compliance", "የታክስ ተገዢነት")}
                  icon={ShieldCheck}
                >
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    <div className="rounded-md border border-gray-100 bg-white p-1.5">
                      <p className="text-[10px] text-gray-500">
                        {tr("TIN", "TIN")}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[11px] font-bold text-gray-900">
                        {selectedApp.tin_number || "—"}
                      </p>
                    </div>
                    <div className="rounded-md border border-gray-100 bg-white p-1.5">
                      <p className="text-[10px] text-gray-500">
                        {tr("Tax type", "የግብር አይነት")}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] font-semibold capitalize text-gray-900">
                        {selectedApp.tax_type?.replace(/_/g, " ") || "—"}
                      </p>
                    </div>
                    {selectedApp.vat_registration_number && (
                      <div className="col-span-2 rounded-md border border-gray-100 bg-white p-1.5">
                        <p className="text-[10px] text-gray-500">
                          {tr("VAT number", "የVAT ቁጥር")}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-gray-800">
                          {selectedApp.vat_registration_number}
                        </p>
                      </div>
                    )}
                    {selectedApp.fan_number && (
                      <div className="col-span-2 rounded-md border border-gray-100 bg-white p-1.5">
                        <p className="text-[10px] text-gray-500">
                          {tr("FAN number", "የFAN ቁጥር")}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-gray-800">
                          {selectedApp.fan_number}
                        </p>
                      </div>
                    )}
                  </div>
                </Card>
              </div>

              {/* DOCUMENTS */}
              <div className="rounded-xl border border-gray-200 bg-white p-2.5">
                <div className="mb-2 flex items-center gap-2">
                  <FileText className="h-3.5 w-3.5 text-[#6750A4]" />
                  <h4 className="text-xs font-semibold text-gray-900">
                    {tr("KYC Documents", "የKYC ሰነዶች")}
                  </h4>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {/* Trade License */}
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50/60 p-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#6750A4]/10 text-[#6750A4]">
                        <FileCheck className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-gray-900">
                          {tr("Trade License", "የንግድ ፈቃድ")}
                        </p>
                        <p className="text-[10px] text-gray-500">
                          {tr("Required", "አስፈላጊ")}
                        </p>
                      </div>
                    </div>
                    {selectedApp.license_file ? (
                      <a
                        href={selectedApp.license_file}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#6750A4] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#554187]"
                      >
                        <Eye className="h-3 w-3" />
                        {tr("View", "ተመልከት")}
                      </a>
                    ) : (
                      <span className="shrink-0 rounded-md bg-red-50 px-2 py-1 text-[10px] font-semibold text-red-600">
                        {tr("Missing", "የለም")}
                      </span>
                    )}
                  </div>

                  {/* MOA */}
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50/60 p-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#6750A4]/10 text-[#6750A4]">
                        <FileText className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-gray-900">
                          {tr("MOA", "MOA")}
                        </p>
                        <p className="text-[10px] text-gray-500">
                          {tr("Optional", "አማራጭ")}
                        </p>
                      </div>
                    </div>
                    {selectedApp.moa_file ? (
                      <a
                        href={selectedApp.moa_file}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#6750A4]/30 bg-white px-2 py-1 text-[10px] font-semibold text-[#6750A4] hover:bg-[#6750A4]/5"
                      >
                        <Eye className="h-3 w-3" />
                        {tr("View", "ተመልከት")}
                      </a>
                    ) : (
                      <span className="shrink-0 rounded-md bg-gray-100 px-2 py-1 text-[10px] font-medium text-gray-500">
                        {tr("—", "—")}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* ACTION CONTROLS */}
              {selectedApp.status !== "approved" && (
                <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
                  {/* Tabs */}
                  <div className="flex items-center gap-1 border-b border-gray-100 bg-gray-50/60 p-1.5">
                    <button
                      type="button"
                      onClick={() => setActionTab("approve")}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-semibold transition ${
                        actionTab === "approve"
                          ? "bg-[#6750A4] text-white"
                          : "text-gray-600 hover:bg-white"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {tr("Approve", "አጽድቅ")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActionTab("revision")}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-semibold transition ${
                        actionTab === "revision"
                          ? "bg-[#6750A4] text-white"
                          : "text-gray-600 hover:bg-white"
                      }`}
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {tr("Revision", "ክለሳ")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActionTab("reject")}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-semibold transition ${
                        actionTab === "reject"
                          ? "bg-red-600 text-white"
                          : "text-red-600 hover:bg-red-50"
                      }`}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {tr("Reject", "ውድቅ")}
                    </button>
                  </div>

                  {/* APPROVE */}
                  {actionTab === "approve" && (
                    <div className="space-y-3 p-3">
                      <div className="rounded-md border border-[#6750A4]/20 bg-[#6750A4]/[0.05] p-2 text-[11px] leading-relaxed text-gray-700">
                        {tr(
                          "Approving creates an active company, seeds subscriptions, and sends a 48h password setup email to",
                          "ማጽደቅ ንቁ ኩባንያ ይፈጥራል፣ ምዝገባ ይዘራል፣ እና የ48 ሰዓት ይለፍ ቃል ማዋቀሪያ ኢሜይል ይልካል ወደ",
                        )}{" "}
                        <strong className="text-gray-900">
                          {selectedApp.contact_email}
                        </strong>
                        .
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                            {tr("Platform Fee (%)", "የመድረክ ክፍያ (%)")}
                          </label>
                          <div className="relative">
                            <Percent className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                            <input
                              type="number"
                              step="0.01"
                              value={platformFee}
                              onChange={(e) => setPlatformFee(e.target.value)}
                              className="w-full rounded-lg border border-gray-200 bg-white py-1.5 pl-8 pr-2 text-xs font-semibold text-gray-900 outline-none transition focus:border-[#6750A4] focus:ring-2 focus:ring-[#6750A4]/10"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                            {tr("Grace period (months)", "ነፃ ጊዜ (በወራት)")}
                          </label>
                          <div className="relative">
                            <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                            <input
                              type="number"
                              min="0"
                              value={graceMonths}
                              onChange={(e) =>
                                setGraceMonths(Number(e.target.value) || 0)
                              }
                              className="w-full rounded-lg border border-gray-200 bg-white py-1.5 pl-8 pr-2 text-xs font-semibold text-gray-900 outline-none transition focus:border-[#6750A4] focus:ring-2 focus:ring-[#6750A4]/10"
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                          {tr(
                            "Internal notes (optional)",
                            "የውስጥ ማስታወሻ (አማራጭ)",
                          )}
                        </label>
                        <textarea
                          rows={2}
                          value={adminNotes}
                          onChange={(e) => setAdminNotes(e.target.value)}
                          placeholder={tr(
                            "e.g. License verified against ERCA registry",
                            "ለምሳሌ፦ ፈቃዱ ከERCA መዝገብ ጋር ተረጋግጧል",
                          )}
                          className="w-full resize-y rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-[#6750A4] focus:ring-2 focus:ring-[#6750A4]/10"
                        />
                      </div>

                      <div className="flex justify-end border-t border-gray-100 pt-2.5">
                        <button
                          type="button"
                          onClick={handleApprove}
                          disabled={actionLoading}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#6750A4] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#554187] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {actionLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          {tr("Approve & send invite", "አጽድቅ እና ግብዣ ላክ")}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* REVISION */}
                  {actionTab === "revision" && (
                    <div className="space-y-3 p-3">
                      <div className="rounded-md border border-[#6750A4]/20 bg-[#6750A4]/[0.05] p-2 text-[11px] leading-relaxed text-gray-700">
                        {tr(
                          "A revision email will be sent to",
                          "የክለሳ ኢሜይል ይላካል ወደ",
                        )}{" "}
                        <strong className="text-gray-900">
                          {selectedApp.contact_email}
                        </strong>{" "}
                        {tr(
                          "with the feedback below.",
                          "ከታች ካለው አስተያየት ጋር።",
                        )}
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                          {tr("Revision feedback", "የክለሳ አስተያየት")}{" "}
                          <span className="text-red-500">*</span>
                        </label>
                        <textarea
                          rows={3}
                          required
                          value={revisionFeedback}
                          onChange={(e) => setRevisionFeedback(e.target.value)}
                          placeholder={tr(
                            "e.g. Please re-upload a clearer scan of your renewed Trade License.",
                            "ለምሳሌ፦ እባክዎ የታደሰ የንግድ ፈቃድዎን ግልጽ ስካን እንደገና ይስቀሉ።",
                          )}
                          className="w-full resize-y rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-[#6750A4] focus:ring-2 focus:ring-[#6750A4]/10"
                        />
                      </div>

                      <div className="flex justify-end border-t border-gray-100 pt-2.5">
                        <button
                          type="button"
                          onClick={handleRequestRevision}
                          disabled={actionLoading || !revisionFeedback.trim()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#6750A4] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#554187] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {actionLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          {tr("Send revision email", "የክለሳ ኢሜይል ላክ")}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* REJECT */}
                  {actionTab === "reject" && (
                    <div className="space-y-3 p-3">
                      <div className="rounded-md border border-red-200 bg-red-50 p-2 text-[11px] leading-relaxed text-red-700">
                        {tr(
                          "This application will be rejected and the vendor notified at",
                          "ይህ ማመልከቻ ውድቅ ይደረጋል፤ ሻጩ በዚህ አድራሻ ይታወቃል፦",
                        )}{" "}
                        <strong>{selectedApp.contact_email}</strong>.
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                          {tr("Rejection reason (optional)", "የውድቅ ምክንያት (አማራጭ)")}
                        </label>
                        <textarea
                          rows={3}
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                          placeholder={tr(
                            "e.g. Ineligible business category under platform terms.",
                            "ለምሳሌ፦ በመድረክ ውሎች መሰረት ብቁ ያልሆነ የንግድ ምድብ።",
                          )}
                          className="w-full resize-y rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                        />
                      </div>

                      <div className="flex justify-end border-t border-gray-100 pt-2.5">
                        <button
                          type="button"
                          onClick={handleReject}
                          disabled={actionLoading}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {actionLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                          {tr("Confirm rejection", "ውድቅ መደረጉን አረጋግጥ")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* FOOTER */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-gray-200 bg-white px-3 py-2 sm:px-4">
              <p className="hidden items-center gap-2 text-[10px] text-gray-400 sm:flex">
                <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono font-semibold text-gray-500">
                  ID #{selectedApp.id}
                </span>
                <span className="font-mono text-gray-500">
                  {selectedApp.reference_code}
                </span>
              </p>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-gray-50"
              >
                <X className="h-3.5 w-3.5" />
                {tr("Close", "ዝጋ")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}