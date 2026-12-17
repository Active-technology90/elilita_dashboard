
import {
  CircleDollarSign,
  CircleAlert,
  ShoppingBag,
  Timer,
  Truck,
  PackageCheck,
  CalendarCheck,
  PackageX,
  type LucideIcon,
  Bell,
} from "lucide-react";
import type { TFunction } from "i18next";

export interface EventMeta {
  Icon: LucideIcon;
  label: string;
  color: string;
  bg: string;
  filled?: boolean;
  labelColor?: string;
}

export interface NotificationContent {
  title: string;
  body: string;
}

/**
 * Checks whether an event represents a new service booking.
 * Supports common backend event naming variations.
 */
function isNewBookingEvent(event: string): boolean {
  const normalized = event.toLowerCase().trim();

  const knownBookingEvents = [
    "servicebooking.new",
    "booking.new",
    "booking.created",
    "service_booking.new",
    "service_booking.created",
    "service.booking.new",
    "service.booking.created",
    "servicebooking.created",
  ];

  if (knownBookingEvents.includes(normalized)) {
    return true;
  }

  return (
    normalized.includes("booking") &&
    (normalized.includes("new") ||
      normalized.includes("created"))
  );
}

/**
 * Returns professional icon, color and translated label
 * for each notification event.
 */
export function getEventMeta(
  event: string,
  t: TFunction,
): EventMeta {
  // New service booking
  if (isNewBookingEvent(event)) {
    return {
      Icon: CalendarCheck,
      label: t("events.newBooking", {
        defaultValue: "New booking",
      }),
      color: "text-purple-600",
      bg: "bg-purple-50",
    };
  }

  switch (event.toLowerCase().trim()) {
    // Payment received
    case "order.paid":
      return {
        Icon: CircleDollarSign,
        label: t("events.paymentReceived", {
          defaultValue: "Payment received",
        }),
        color: "text-emerald-600",
        bg: "bg-emerald-50",
      };

    // Payment failed
    case "order.payment_failed":
      return {
        Icon: CircleAlert,
        label: t("events.paymentFailed", {
          defaultValue: "Payment failed",
        }),
        color: "text-red-600",
        bg: "bg-red-50",
      };

    // New vendor order
    case "vendororder.new":
      return {
        Icon: ShoppingBag,
        label: t("events.newOrder", {
          defaultValue: "New order",
        }),
        color: "text-blue-600",
        bg: "bg-blue-50",
      };

    // Order preparation
    case "vendororder.preparing":
      return {
        Icon: Timer,
        label: t("events.beingPrepared", {
          defaultValue: "Preparing",
        }),
        color: "text-amber-600",
        bg: "bg-amber-50",
      };

    // Low stock alerts
    case "vendororder.low_stock":
    case "stock.low":
    case "inventory.low_stock":
    case "product.low_stock":
      return {
        Icon: PackageX,
        label: t("events.lowStock", {
          defaultValue: "Low stock alert",
        }),
        color: "text-orange-600",
        bg: "bg-orange-50",
      };

    // Delivery assigned
    case "delivery.assigned":
      return {
        Icon: Truck,
        label: t("events.deliveryAssigned", {
          defaultValue: "Delivery assigned",
        }),
        color: "text-indigo-600",
        bg: "bg-indigo-50",
      };

    // Out for delivery
    case "delivery.out_for_delivery":
      return {
        Icon: Truck,
        label: t("events.outForDelivery", {
          defaultValue: "Out for delivery",
        }),
        color: "text-orange-600",
        bg: "bg-orange-50",
      };

    // Successfully delivered
    case "delivery.delivered":
      return {
        Icon: PackageCheck,
        label: t("events.delivered", {
          defaultValue: "Delivered",
        }),
        color: "text-emerald-600",
        bg: "bg-emerald-50",
      };

    // Default / General notification
    default:
      return {
        Icon: Bell,
        label: t("types.general", {
          defaultValue: "General",
        }),
        color: "text-red-600",
        bg: "bg-red-50",
        labelColor: "text-secondary",
        filled: true,
      };
  }
}

/**
 * Formats notification timestamps into relative time.
 */
export function formatRelativeTime(
  iso: string,
  t: TFunction,
): string {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const diffSeconds = Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 1000),
  );

  if (diffSeconds < 60) {
    return t("relativeTime.justNow", {
      defaultValue: "Just now",
    });
  }

  const minutes = Math.floor(diffSeconds / 60);

  if (minutes < 60) {
    return t("relativeTime.minutes", {
      count: minutes,
      defaultValue: `${minutes} minutes ago`,
    });
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return t("relativeTime.hours", {
      count: hours,
      defaultValue: `${hours} hours ago`,
    });
  }

  const days = Math.floor(hours / 24);

  if (days < 7) {
    return t("relativeTime.days", {
      count: days,
      defaultValue: `${days} days ago`,
    });
  }

  return new Intl.DateTimeFormat(
    t("locale", { defaultValue: "en-US" }),
    {
      year: "numeric",
      month: "short",
      day: "numeric",
    },
  ).format(date);
}

/**
 * Translates known backend notification messages while
 * preserving dynamic values.
 */
export function getNotificationContent(
  notification: {
    event: string;
    title: string;
    body: string;
  },
  t: TFunction,
): NotificationContent {
  const { event, title, body } = notification;
  const normalizedEvent = event.toLowerCase().trim();

  // New service booking - supports event naming variations.
  if (isNewBookingEvent(normalizedEvent)) {
    const match = body.match(
      /^(.+?)\s+booked\s+(.+?)\s+at\s+(.+?)\s+for\s+([\d-]+)\s+at\s+([\d:]+)\.?$/i,
    );

    if (match) {
      return {
        title: t("messages.newBookingTitle", {
          defaultValue: "New service booking",
        }),
        body: t("messages.newBookingBody", {
          defaultValue: `${match[1]} booked ${match[2]} at ${match[3]} for ${match[4]} at ${match[5]}.`,
          customer: match[1],
          service: match[2],
          company: match[3],
          date: match[4],
          time: match[5],
        }),
      };
    }
  }

  switch (normalizedEvent) {
    // New order
    case "vendororder.new": {
      const match = body.match(
        /^New order #(\d+) for (.+?)\s*[—–-]\s*([\d,]+(?:\.\d{1,2})?)\s*ETB\.?$/i,
      );

      if (match) {
        return {
          title: t("messages.newOrderTitle"),
          body: t("messages.newOrderBody", {
            orderId: match[1],
            company: match[2],
            amount: match[3],
          }),
        };
      }

      break;
    }

    // Order preparing
    case "vendororder.preparing": {
      const match = body.match(
        /^(.+?) is now preparing your order #(\d+)\.?$/i,
      );

      if (match) {
        return {
          title: t("messages.orderPreparingTitle"),
          body: t("messages.orderPreparingBody", {
            company: match[1],
            orderId: match[2],
          }),
        };
      }

      break;
    }

    // Payment received
    case "order.paid": {
      const match = body.match(
        /^Your payment for order #(\d+)\s+([\d,]+(?:\.\d{1,2})?)\s*ETB was received\.\s*We'll keep you posted as your items are prepared\.?$/i,
      );

      if (match) {
        return {
          title: t("messages.paymentReceivedTitle"),
          body: t("messages.paymentReceivedBody", {
            orderId: match[1],
            amount: match[2],
          }),
        };
      }

      break;
    }

    // Out for delivery
    case "delivery.out_for_delivery": {
      const match = body.match(
        /^Your order from (.+?) is out for delivery\.?$/i,
      );

      if (match) {
        return {
          title: t("messages.outForDeliveryTitle"),
          body: t("messages.outForDeliveryBody", {
            company: match[1],
          }),
        };
      }

      break;
    }

    // Delivered
    case "delivery.delivered": {
      const match = body.match(
        /^Your order from (.+?) has been delivered\. Enjoy!?$/i,
      );

      if (match) {
        return {
          title: t("messages.deliveredTitle"),
          body: t("messages.deliveredBody", {
            company: match[1],
          }),
        };
      }

      break;
    }

    // Low stock alert
    case "vendororder.low_stock":
    case "stock.low":
    case "inventory.low_stock":
    case "product.low_stock": {
      const match = body.match(
        /^(?:Low stock alert:\s*)?(.+?)\s+at\s+(.+?)\s+has only\s+(\d+)\s+left\s*\(threshold:\s*(\d+)\)\.?$/i,
      );

      if (match) {
        return {
          title: t("messages.lowStockTitle", {
            defaultValue: `Low stock alert: ${match[1]}`,
            product: match[1],
          }),
          body: t("messages.lowStockBody", {
            defaultValue: `${match[1]} at ${match[2]} has only ${match[3]} left (threshold: ${match[4]}).`,
            product: match[1],
            company: match[2],
            remaining: match[3],
            threshold: match[4],
          }),
        };
      }

      break;
    }
  }

  // Preserve original backend content for unknown events.
  return { title, body };
}
