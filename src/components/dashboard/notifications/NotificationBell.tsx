
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import {
  Bell,
  BellRing,
  CheckCheck,
  ArrowRight,
  X,
  Package,
} from "lucide-react";

import {
  useNotifications,
  type AppNotification,
} from "../../../context/NotificationsContext";

import {
  getEventMeta,
  formatRelativeTime,
  getNotificationContent,
} from "./meta";

import {
  getNotificationRoute,
  extractVendorOrderId,
} from "../../../utils/notificationRouting";

interface NotificationBellProps {
  onViewAll: () => void;
  onNotificationClick?: (notification: AppNotification) => void;
}

export default function NotificationBell({
  onViewAll,
  onNotificationClick,
}: NotificationBellProps) {
  const { t } = useTranslation("notifications");

  const {
    notifications,
    unread,
    markAllRead,
    markRead,
    refetch,
    pushState,
    enablePush,
  } = useNotifications();

  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);

  const ref = useRef<HTMLDivElement>(null);

  // Enable browser push notifications
  const handleEnablePush = async () => {
    if (enablingPush) return;

    setEnablingPush(true);

    try {
      await enablePush();

      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        toast.success(t("push.enabled"));
      } else if (
        typeof Notification !== "undefined" &&
        Notification.permission === "denied"
      ) {
        toast.error(t("push.blocked"));
      }
    } finally {
      setEnablingPush(false);
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    if (open) {
      document.addEventListener("mousedown", handler);
    }

    return () => {
      document.removeEventListener("mousedown", handler);
    };
  }, [open]);

  // Close dropdown when pressing Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    if (open) {
      window.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  // Show latest 8 notifications
  const recent = notifications.slice(0, 8);

  // Extract vendor order ID
  const getOrderId = (n: AppNotification): number | null =>
    extractVendorOrderId(n);

  // Clicking notification content only marks it as read
  const handleNotificationCardClick = (n: AppNotification) => {
    if (!n.is_read) {
      markRead([n.id]);
    }
  };

  // Clicking arrow marks as read and navigates
  const handleNotificationRouteClick = (n: AppNotification) => {
    if (!n.is_read) {
      markRead([n.id]);
    }

    setOpen(false);

    // Respect parent-provided notification click handler
    if (onNotificationClick) {
      onNotificationClick(n);
      return;
    }

    // Otherwise use central notification router
    const route = getNotificationRoute(n.event, n);

    if (route) {
      navigate(route);
    } else {
      onViewAll();
    }
  };

  return (
    <div className="relative" ref={ref}>
      {/* Main notification bell button */}
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);

          if (!open) {
            refetch();
          }
        }}
        className={`
          relative flex h-8 w-8 sm:h-9 sm:w-9
          items-center justify-center rounded-lg
          border transition-all cursor-pointer
          ${
            open
              ? "border-secondary/25 bg-secondary/[0.08] text-secondary shadow-sm"
              : "border-transparent text-gray-500 hover:border-secondary/15 hover:bg-secondary/[0.04] hover:text-secondary"
          }
        `}
        title={t("title")}
        aria-label={t("title")}
        aria-expanded={open}
      >
        {/* Solid red notification bell */}
        <Bell
          className="h-4 w-4 sm:h-[18px] sm:w-[18px] text-red-600"
          fill="currentColor"
          strokeWidth={1.8}
          aria-hidden="true"
        />

        {/* Red unread counter */}
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white shadow-sm ring-2 ring-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          {/* Mobile backdrop overlay */}
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px] z-[9998] sm:hidden"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          {/* Dropdown card */}
          <div
            className="
              fixed inset-x-2.5 top-[68px] z-[9999]
              sm:absolute sm:inset-auto sm:top-full sm:right-0 sm:mt-2.5
              w-auto sm:w-[380px] md:w-[420px]
              max-w-[calc(100vw-20px)] sm:max-w-[420px]
              max-h-[calc(100vh-145px)] sm:max-h-[540px]
              flex flex-col
              bg-white rounded-2xl shadow-2xl
              border border-gray-100/90
              overflow-hidden
              animate-in fade-in zoom-in-95 duration-150
            "
          >
            {/* Header */}
            <div className="flex items-center justify-between px-3.5 sm:px-4 py-3 border-b border-gray-100 bg-gradient-to-r from-secondary/[0.06] via-secondary/[0.02] to-transparent shrink-0">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-50 text-red-600">
                  <Bell
                    className="h-4 w-4 text-red-600"
                    fill="currentColor"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </span>

                <p className="font-bold text-sm sm:text-base text-gray-900">
                  {t("title")}
                </p>

                {unread > 0 && (
                  <span className="text-[11px] font-bold text-secondary bg-secondary/10 px-2 py-0.5 rounded-full">
                    {t("newCount", { count: unread })}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {unread > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllRead()}
                    className="flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-secondary hover:text-secondary/80 px-2 py-1 rounded-md hover:bg-secondary/10 transition-colors"
                    title={t("markAllRead")}
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>{t("markAll")}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 sm:hidden"
                  aria-label={t("close")}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Push notification opt-in */}
            {pushState === "default" && (
              <div className="flex items-center justify-between gap-2 border-b border-secondary/10 bg-secondary/[0.05] px-3.5 sm:px-4 py-2 shrink-0">
                <span className="text-[11px] font-medium text-gray-700">
                  {t("push.enableDeviceAlerts")}
                </span>

                <button
                  type="button"
                  onClick={() => void handleEnablePush()}
                  disabled={enablingPush}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-700 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                >
                  <BellRing className="h-3 w-3" />

                  <span>
                    {enablingPush
                      ? t("push.enabling")
                      : t("push.allow")}
                  </span>
                </button>
              </div>
            )}

            {/* Notification items list */}
            <div className="flex-1 overflow-y-auto divide-y divide-red-100 overscroll-contain">
              {recent.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-10 sm:py-12 text-center">
                  <div className="h-12 w-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mb-2.5">
                    <Bell
                      className="h-6 w-6"
                      fill="currentColor"
                      strokeWidth={1.8}
                    />
                  </div>

                  <p className="text-sm font-semibold text-gray-800">
                    {t("allCaughtUp")}
                  </p>

                  <p className="text-xs text-gray-400 mt-0.5 max-w-[220px]">
                    {t("empty.noNewNotifications")}
                  </p>
                </div>
              ) : (
                recent.map((n) => {
                  const {
                    Icon,
                    color,
                    bg,
                    filled,
                  } = getEventMeta(n.event, t);

                  // Translate backend notification title and body
                  const content = getNotificationContent(n, t);

                  const orderId = getOrderId(n);

                  return (
                    <div
                      key={n.id}
                      className="
                        group relative flex items-center gap-2.5 sm:gap-3
                        px-3.5 sm:px-4 py-3
                        border-b border-red-100
                        transition-all duration-200
                        hover:bg-red-50
                      "
                    >
                      {/* Unread indicator */}
                      {!n.is_read && (
                        <span
                          className="absolute inset-y-0 left-0 w-1 bg-secondary rounded-r"
                          aria-hidden="true"
                        />
                      )}

                      {/* Notification content */}
                      <button
                        type="button"
                        onClick={() => handleNotificationCardClick(n)}
                        aria-label={
                          n.is_read
                            ? t("aria.notification", {
                                title: content.title,
                              })
                            : t("aria.markNotificationRead", {
                                title: content.title,
                              })
                        }
                        className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3 text-left cursor-pointer focus-visible:outline-none"
                      >
                        {/* Notification type icon */}
                        <div
                          className={`
                            flex-shrink-0 h-8 w-8 sm:h-9 sm:w-9
                            rounded-xl ${bg}
                            flex items-center justify-center mt-0.5
                          `}
                        >
                          <Icon
                            className={`h-4 w-4 ${color}`}
                            fill={filled ? "currentColor" : "none"}
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                        </div>

                        {/* Notification details */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p
                              className={`text-xs sm:text-sm font-bold truncate ${
                                !n.is_read
                                  ? "text-gray-950"
                                  : "text-gray-800"
                              }`}
                            >
                              {content.title}
                            </p>

                            {!n.is_read && (
                              <span className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-secondary flex-shrink-0" />
                            )}
                          </div>

                          <p className="text-xs text-gray-600 line-clamp-2 mt-0.5 break-words">
                            {content.body}
                          </p>

                          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                            <span className="text-[10px] text-gray-400">
                              {formatRelativeTime(n.created_at, t)}
                            </span>

                            {orderId != null && (
                              <span className="inline-flex items-center gap-1 rounded bg-secondary/10 px-1.5 py-0.5 text-[9px] font-bold text-secondary">
                                <Package className="h-3 w-3" />

                                {t("orderNumber", {
                                  id: orderId,
                                })}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>

                      {/* Open notification details */}
                      <button
                        type="button"
                        onClick={() => handleNotificationRouteClick(n)}
                        aria-label={t("aria.openDetailsFor", {
                          title: content.title,
                        })}
                        title={
                          orderId != null
                            ? t("openOrder", { id: orderId })
                            : t("openDetails")
                        }
                        className="
                          group/btn flex h-7 w-7 sm:h-8 sm:w-8
                          shrink-0 items-center justify-center
                          rounded-full border border-gray-200
                          bg-white text-gray-400 shadow-xs
                          transition-all duration-200
                          hover:border-secondary hover:bg-secondary
                          hover:text-white cursor-pointer
                          focus-visible:outline-none
                          focus-visible:ring-2
                          focus-visible:ring-secondary/60
                        "
                      >
                        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-gray-100 bg-gray-50/70 p-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onViewAll();
                }}
                className="
                  group w-full py-2 px-3
                  text-xs sm:text-sm font-semibold text-secondary
                  hover:bg-secondary/10 rounded-xl transition-all
                  flex items-center justify-center gap-1.5
                "
              >
                <span>{t("viewAll")}</span>

                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
