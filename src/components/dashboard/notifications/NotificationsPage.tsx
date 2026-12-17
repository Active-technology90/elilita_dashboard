
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Bell, CheckCheck } from "lucide-react";
import { useNotifications } from "../../../context/NotificationsContext";
import {
  getEventMeta,
  formatRelativeTime,
  getNotificationContent,
} from "./meta";
import PageHeader from "../../ui/PageHeader";
import { getNotificationRoute } from "../../../utils/notificationRouting";

/** Solid red Bell used in the PageHeader. */
const RedSolidBell = ((props: any) => (
  <Bell
    {...props}
    fill="currentColor"
    style={{ ...props.style, color: "#dc2626" }}
  />
)) as typeof Bell;

function getNotificationDateGroup(iso: string): string {
  try {
    const date = new Date(iso);

    if (Number.isNaN(date.getTime())) return "Earlier";

    const now = new Date();

    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();

    const startOfYesterday = startOfToday - 86_400_000;

    const startOfNotificationDay = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
    ).getTime();

    if (startOfNotificationDay >= startOfToday) return "Today";
    if (startOfNotificationDay >= startOfYesterday) return "Yesterday";

    return "Earlier";
  } catch {
    return "Earlier";
  }
}

function groupNotificationsByDate<T extends { created_at: string }>(
  items: T[],
): { label: string; items: T[] }[] {
  const groups: { label: string; items: T[] }[] = [];

  for (const item of items) {
    const label = getNotificationDateGroup(item.created_at);
    const last = groups[groups.length - 1];

    if (last && last.label === label) {
      last.items.push(item);
    } else {
      groups.push({ label, items: [item] });
    }
  }

  return groups;
}

function NotificationSkeleton() {
  return (
    <div className="flex gap-3 sm:gap-4 p-3 sm:p-4 rounded-2xl border border-gray-100 bg-white">
      <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-full bg-gray-200/80 animate-pulse" />

      <div className="flex-1 min-w-0 space-y-2">
        <div className="h-3 w-32 max-w-[60%] rounded-full bg-gray-200/80 animate-pulse" />
        <div className="h-4 w-3/4 max-w-[80%] rounded-full bg-gray-200/80 animate-pulse" />
        <div className="h-4 w-1/2 max-w-[50%] rounded-full bg-gray-200/80 animate-pulse" />
      </div>
    </div>
  );
}

interface NotificationsPageProps {
  /** Called when the arrow is clicked. If omitted, uses internal routing. */
  onNotificationClick?: (notification: any) => void;
}

export default function NotificationsPage({
  onNotificationClick,
}: NotificationsPageProps) {
  const navigate = useNavigate();
  const { t } = useTranslation("notifications");

  const {
    notifications,
    unread,
    totalCount,
    loading,
    hasMore,
    loadingMore,
    loadMore,
    markAllRead,
    markRead,
  } = useNotifications();

  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [markingAll, setMarkingAll] = useState(false);

  // Number of notifications currently loaded
  const notificationCount = notifications.length;

  // Filter notifications correctly
  const filtered = useMemo(
    () =>
      filter === "unread"
        ? notifications.filter((n) => !n.is_read)
        : notifications,
    [notifications, filter],
  );

  // Group filtered notifications by date
  const grouped = useMemo(
    () => groupNotificationsByDate(filtered),
    [filtered],
  );

  const isInitialLoading = loading && notificationCount === 0;

  const allCount = Math.max(totalCount, unread, notificationCount);

  const headerSubtitle = isInitialLoading
    ? t("loadingNotifications")
    : unread > 0
      ? t("unreadCount", { count: unread })
      : t("allCaughtUp");

  const handleMarkAllRead = async () => {
    if (markingAll) return;

    setMarkingAll(true);

    try {
      await markAllRead();
    } finally {
      setMarkingAll(false);
    }
  };

  /** Click on card content → only marks as read. */
  const handleNotificationRead = (notification: any) => {
    if (!notification.is_read) {
      markRead([notification.id]);
    }
  };

  /** Click on arrow → mark read + route to correct detail page. */
  const handleNotificationRoute = (notification: any) => {
    if (!notification.is_read) {
      markRead([notification.id]);
    }

    // Respect parent-provided notification click handler
    if (onNotificationClick) {
      onNotificationClick(notification);
      return;
    }

    // Otherwise use the central router
    const route = getNotificationRoute(notification.event, notification);

    if (route) {
      navigate(route);
    }
  };

  const dateGroupLabels: Record<string, string> = {
    Today: t("dateGroups.today"),
    Yesterday: t("dateGroups.yesterday"),
    Earlier: t("dateGroups.earlier"),
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200/80 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title={t("title")}
        description={<span aria-live="polite">{headerSubtitle}</span>}
        icon={RedSolidBell}
        badge={
          unread > 0 && !isInitialLoading ? (
            <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-bold text-red-600 sm:text-xs">
              {t("unreadBadge", { count: unread })}
            </span>
          ) : undefined
        }
        actions={
          unread > 0 ? (
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={markingAll}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-secondary px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-secondary/85 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/60 focus-visible:ring-offset-2 sm:w-auto sm:text-sm"
            >
              <CheckCheck className="h-4 w-4" />
              {markingAll ? t("marking") : t("markAllRead")}
            </button>
          ) : undefined
        }
        loading={isInitialLoading}
        className="mb-5 sm:mb-6"
      />

      {/* Filter tabs */}
      <div
        className="flex items-center gap-1 mb-5 bg-gray-100 p-1 rounded-xl w-fit"
        role="group"
        aria-label={t("filterNotifications")}
      >
        {(["all", "unread"] as const).map((f) => {
          const count = f === "all" ? allCount : unread;
          const active = filter === f;

          return (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={active}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/60 ${
                active
                  ? "bg-white text-secondary shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {t(`filters.${f}`)}

              <span
                className={`text-[10px] sm:text-xs font-bold ${
                  active ? "text-secondary" : "text-gray-400"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* List states */}
      {isInitialLoading ? (
        <div
          className="space-y-2"
          aria-label={t("loadingNotifications")}
          aria-busy="true"
        >
          {Array.from({ length: 6 }).map((_, index) => (
            <NotificationSkeleton key={index} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 sm:py-20 text-center px-4 rounded-2xl border border-gray-100 bg-white">
          <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-red-50 flex items-center justify-center mb-4">
            {filter === "unread" ? (
              <CheckCheck className="h-7 w-7 sm:h-8 sm:w-8 text-gray-400" />
            ) : (
              <Bell
                className="h-7 w-7 sm:h-8 sm:w-8 text-red-600 fill-red-600"
                strokeWidth={1.5}
              />
            )}
          </div>

          <p className="text-sm sm:text-base font-bold text-gray-900">
            {filter === "unread"
              ? unread > 0
                ? t("empty.unreadOlderTitle")
                : t("allCaughtUp")
              : t("empty.noNotificationsTitle")}
          </p>

          <p className="text-xs sm:text-sm text-gray-500 mt-1 max-w-xs text-center">
            {filter === "unread"
              ? unread > 0
                ? t("empty.unreadOlderDescription", {
                    count: unread,
                  })
                : t("empty.noUnreadDescription")
              : t("empty.noNotificationsDescription")}
          </p>

          {filter === "unread" && unread > 0 && hasMore && (
            <button
              type="button"
              onClick={() => void loadMore()}
              disabled={loadingMore}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-secondary px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-secondary/85 disabled:opacity-60"
            >
              {loadingMore ? t("loadingOlder") : t("loadOlder")}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map((group) => (
            <section
              key={group.label}
              aria-label={dateGroupLabels[group.label] ?? group.label}
            >
              <div className="flex items-center justify-between px-1 mb-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                  {dateGroupLabels[group.label] ?? group.label}
                </h2>

                <span className="text-xs font-medium text-gray-400">
                  {group.items.length}
                </span>
              </div>

              <div className="space-y-2.5">
                {group.items.map((n) => {
                  const {
                    Icon,
                    label,
                    color,
                    bg,
                    filled,
                    labelColor,
                  } = getEventMeta(n.event, t);

                  // Translate backend notification content
                  const content = getNotificationContent(n, t);

                  return (
                    <div
                      key={n.id}
                      className={`group relative flex w-full items-center gap-3 overflow-hidden rounded-2xl border border-secondary/20 p-3.5 text-left transition-all duration-200 hover:border-secondary hover:bg-red-50 sm:gap-4 sm:p-4 ${
                        n.is_read
                          ? "bg-white hover:shadow-sm"
                          : "bg-gradient-to-r from-secondary/[0.07] via-white to-white shadow-[0_2px_10px_rgba(0,0,0,0.03)] hover:shadow-sm"
                      }`}
                    >
                      {!n.is_read && (
                        <span
                          className="absolute inset-y-0 left-0 w-1 bg-secondary"
                          aria-hidden="true"
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => handleNotificationRead(n)}
                        aria-label={
                          n.is_read
                            ? t("aria.readNotification", {
                                title: content.title,
                              })
                            : t("aria.markNotificationRead", {
                                title: content.title,
                              })
                        }
                        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/60 focus-visible:ring-offset-2 sm:gap-4"
                      >
                        {/* Notification icon */}
                        <span
                          className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl ${bg} ring-1 ring-black/[0.03] sm:h-12 sm:w-12`}
                        >
                          <Icon
                            className={`h-5 w-5 ${color}`}
                            fill={filled ? "currentColor" : "none"}
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            {/* Label: uses labelColor when provided */}
                            <span
                              className={`text-[10px] font-bold uppercase tracking-[0.08em] sm:text-[11px] ${
                                labelColor ?? color
                              }`}
                            >
                              {label}
                            </span>

                            <span className="text-[10px] font-medium text-gray-400 sm:text-[11px]">
                              · {formatRelativeTime(n.created_at, t)}
                            </span>

                            {!n.is_read && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-secondary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-secondary">
                                <span
                                  className="h-1.5 w-1.5 rounded-full bg-secondary"
                                  aria-hidden="true"
                                />
                                {t("new")}
                              </span>
                            )}
                          </span>

                          <span
                            className={`mt-1 block text-sm leading-5 sm:text-[15px] ${
                              n.is_read
                                ? "font-semibold text-gray-800"
                                : "font-bold text-gray-950"
                            }`}
                          >
                            {content.title}
                          </span>

                          <span className="mt-1 block break-words whitespace-pre-line text-xs leading-5 text-gray-500 sm:text-sm">
                            {content.body}
                          </span>
                        </span>
                      </button>

                      {/* Open notification details */}
                      <button
                        type="button"
                        onClick={() => handleNotificationRoute(n)}
                        aria-label={t("aria.openNotification", {
                          title: content.title,
                        })}
                        title={t("openDetails")}
                        className="ml-1 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 shadow-sm transition-all duration-200 hover:border-secondary hover:bg-secondary hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/60 focus-visible:ring-offset-2 sm:h-10 sm:w-10"
                      >
                        <ArrowRight className="h-4 w-4 transition-transform duration-200 hover:translate-x-0.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}

          {/* Load More Pagination */}
          {hasMore && (
            <div className="pt-4 flex flex-col items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 rounded-xl border border-secondary/20 bg-white px-5 py-2.5 text-xs font-bold text-secondary shadow-sm transition hover:bg-secondary/[0.04] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loadingMore ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-secondary/30 border-t-secondary" />
                    <span>{t("loadingMore")}</span>
                  </>
                ) : (
                  <>
                    <span>{t("loadMore")}</span>

                    <span className="rounded-full bg-secondary/10 px-2 py-0.5 text-[10px] font-bold text-secondary">
                      {t("paginationCount", {
                        current: notificationCount,
                        total: allCount,
                      })}
                    </span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
