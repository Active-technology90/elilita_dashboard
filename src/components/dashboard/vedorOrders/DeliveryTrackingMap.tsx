// DeliveryTrackingMap.tsx - Production Dispatch & Live Tracking UI
import {
  useEffect,
  useRef,
  useState,
  useMemo,
  useCallback,
} from "react";
import { createPortal } from "react-dom";
import {
  X, Navigation, Loader2, RefreshCw, MapPin, PanelLeftClose,
  PanelLeftOpen, Maximize2, Users, Search, Check, Package,
  Navigation2, Star, AlertTriangle, Store, ChevronDown,
  Satellite, Map as MapIcon,
} from "lucide-react";
import {
  getAdminVendorOrders,     // kept for backwards-compat if other code uses it
  getCompanyVendorOrders,
  getAvailableDeliveryDrivers,
} from "../../../services/api";
import { useAuth } from "../../../hooks/useAuth";
import { useCurrentCompany } from "../../../context/CurrentCompanyContext";
import { useReadOnly } from "../AdminDashboard";
import { useQuery } from "@tanstack/react-query";
import type * as Leaflet from "leaflet";
import { db } from "../../../services/firebase";
import { ref, onValue, off } from "firebase/database";
import type { VendorOrder } from "../../../types";
import { useToast } from "../../../hooks/useToast";
import i18n from "../../../i18n";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useCompaniesList } from "../../../hooks/useCompaniesList";   // ⬅️ NEW

/* ──────────────────────────────────────────────────────────────────
   DEBUG HELPERS
   ────────────────────────────────────────────────────────────────── */
const t = (key: string, opts?: Record<string, any>): string =>
  (opts ? (i18n.t as any)(key, opts) : (i18n.t as any)(key)) as string;

const DEBUG = false;

const routeDebugEnabled = () => {
  if (typeof window === "undefined") return DEBUG;
  return (
    DEBUG ||
    new URLSearchParams(window.location.search).get("debugDeliveryRoute") === "1" ||
    window.localStorage.getItem("debugDeliveryRoute") === "1"
  );
};

const mapDbg = {
  group(label: string) {
    if (!routeDebugEnabled()) return;
    console.group(`%c[DeliveryTrackingMap] ${label}`, "color:#6750A4;font-weight:bold");
  },
  end() {
    if (!routeDebugEnabled()) return;
    console.groupEnd();
  },
  log(label: string, value: unknown) {
    if (!routeDebugEnabled()) return;
    console.log(`  ${label}:`, value);
  },
  warn(label: string, value: unknown) {
    if (!routeDebugEnabled()) return;
    console.warn(`  ${label}:`, value);
  },
  error(label: string, value: unknown) {
    if (!routeDebugEnabled()) return;
    console.error(`  ${label}:`, value);
  },
};

// ── Types ──────────────────────────────────────────────────────────
interface Coordinates {
  lat: number;
  lon: number;
}

interface OrderDestination {
  address: string;
  lat: number | null;
  lon: number | null;
  source: "shipping" | "delivery" | "nested" | "geocoded" | "coordinates" | "unknown";
}

interface DispatchOrder {
  id: number;
  status: string;
  fulfillmentType: string;
  customerName: string;
  customerPhone: string;
  address: string;
  customerLat: number | null;
  customerLon: number | null;
  pickupName: string;
  pickupLat: number | null;
  pickupLon: number | null;
  subtotal: number;
  deliveryFee: number;
  total: number;
  currency: string;
  paymentMethod: string;
  paymentStatus: string;
  items: any[];
  canAssign: boolean;
  assignmentBlockedReason?: string;
  companyLat?: number | null;
  companyLon?: number | null;
  companyAddress?: string;
}

interface DeliveryWithLocation extends VendorOrder {
  delivery: NonNullable<VendorOrder["delivery"]> & {
    current_lat?: number;
    current_lng?: number;
    speed?: number;
    heading?: number;
    delivery_person_name: string;
    delivery_person_phone?: string;
    status: string;
    logistics_company_name?: string;
    is_in_house?: boolean;
    customer_address?: string;
    delivery_person_image?: string;
  };
}

interface FirebaseDriverData {
  lat?: number;
  lon?: number;
  speed?: number;
  heading?: number;
  status?: string;
  driver_name?: string;
  driver_phone?: string;
  customer_address?: string;
}

interface AvailableDriver {
  id: number;
  name: string;
  username: string;
  phone?: string | null;
  vehicle_type?: string;
  is_in_house: boolean;
  company_name?: string;
  current_lat?: number | null;
  current_lng?: number | null;
  last_lat?: number | null;
  last_lon?: number | null;
  distance_km?: number | null;
  average_rating?: string | number;
  total_reviews?: number;
  profile_image?: string | null;
  location_source?: "live" | "current" | "last_known" | "api" | "unknown";
  isLive?: boolean;
  distance_to_pickup?: number | null;
  distance_to_customer?: number | null;
  total_route_distance?: number | null;
  pickup_eta_minutes?: number | null;
  total_eta_minutes?: number | null;
  road_distance_to_customer?: number | null;
  road_eta_to_customer?: number | null;
  road_distance_to_pickup?: number | null;
  road_eta_to_pickup?: number | null;
  pickup_to_customer_distance?: number | null;
  pickup_to_customer_eta?: number | null;
  recommendation_rank?: number | null;
  is_nearest?: boolean;
  active_orders_count?: number;
  driver_state?: "idle" | "at_company" | "en_route" | "assigned" | string;
  is_at_vendor?: boolean;
  is_en_route?: boolean;
  can_batch?: boolean;
  is_in_addis_ababa?: boolean;
}

interface RouteSummary {
  coordinates: [number, number][];
  distanceKm: number;
  durationMinutes: number;
}

interface DeliveryTrackingMapProps {
  onClose: () => void;
  mode?: "tracking" | "driver_selection";
  selectedOrderId?: number;
  onDriverSelect?: (driverId: number) => Promise<void>;
  onAssignmentComplete?: () => void;
  initialOrder?: any;
}

type RouteCacheKey = string;
interface RouteCacheEntry {
  coordinates: [number, number][];
  timestamp: number;
  distanceKm: number;
  durationMinutes: number;
}

type SortOption = "recommended" | "nearest_pickup" | "fastest_eta" | "highest_rated";

// ── Helpers ────────────────────────────────────────────────────────
const escapeHtml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const isValidCoordinate = (lat: number | null | undefined, lon: number | null | undefined): boolean => {
  if (lat == null || lon == null) return false;
  const numLat = Number(lat);
  const numLon = Number(lon);
  return (
    Number.isFinite(numLat) && Number.isFinite(numLon) &&
    numLat >= -90 && numLat <= 90 &&
    numLon >= -180 && numLon <= 180
  );
};

const haversine = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

/* ──────────────────────────────────────────────────────────────────
   ADDIS ABABA GEOFENCE HELPERS
   ────────────────────────────────────────────────────────────────── */
const ADDIS_ABABA_BOUNDS = {
  minLat: 8.84,
  maxLat: 9.12,
  minLon: 38.65,
  maxLon: 38.90,
};

const ADDIS_ABABA_POLYGON: [number, number][] = [
  [9.12, 38.65],
  [9.12, 38.90],
  [9.05, 38.95],
  [8.92, 38.95],
  [8.84, 38.85],
  [8.84, 38.65],
];

const isPointInPolygon = (lat: number, lon: number, polygon: [number, number][]): boolean => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [latI, lonI] = polygon[i];
    const [latJ, lonJ] = polygon[j];
    const intersect =
      (lonI > lon) !== (lonJ > lon) &&
      lat < ((latJ - latI) * (lon - lonI)) / (lonJ - lonI) + latI;
    if (intersect) inside = !inside;
  }
  return inside;
};

export const isWithinAddisAbaba = (
  lat: number | null | undefined,
  lon: number | null | undefined,
): boolean => {
  if (lat == null || lon == null) return false;
  const numLat = Number(lat);
  const numLon = Number(lon);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLon)) return false;
  if (
    numLat < ADDIS_ABABA_BOUNDS.minLat ||
    numLat > ADDIS_ABABA_BOUNDS.maxLat ||
    numLon < ADDIS_ABABA_BOUNDS.minLon ||
    numLon > ADDIS_ABABA_BOUNDS.maxLon
  ) {
    return false;
  }
  return isPointInPolygon(numLat, numLon, ADDIS_ABABA_POLYGON);
};

const formatDistance = (distance: number | null | undefined): string => {
  if (distance == null) return t("deliveryMap.route.distanceUnavailable");
  if (distance < 1) return t("deliveryMap.route.meters", { count: Math.round(distance * 1000) });
  return t("deliveryMap.route.kilometers", { value: distance.toFixed(1) });
};

const formatDuration = (minutes: number | null | undefined): string => {
  if (minutes == null) return t("deliveryMap.route.etaUnavailable");
  if (minutes < 1) return t("deliveryMap.route.lessThanMinute");
  if (minutes < 60) return t("deliveryMap.route.approxMinutes", { count: Math.round(minutes) });
  const hours = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return t("deliveryMap.route.approxHoursMinutes", { hours, minutes: mins });
};

const getInitials = (name: string): string => {
  if (!name) return "?";
  return name.split(" ").map(w => w[0]?.toUpperCase() || "").slice(0, 2).join("");
};

const getVehicleIcon = (type?: string): string => {
  switch (type?.toLowerCase()) {
    case "motorcycle": return "🏍️";
    case "car": return "🚗";
    case "bicycle": return "🚲";
    case "van": return "🚐";
    case "foot": return "🚶";
    default: return "🛵";
  }
};

const getVehicleName = (type?: string): string => {
  switch (type?.toLowerCase()) {
    case "motorcycle": return t("deliveryMap.vehicle.motorcycle");
    case "car": return t("deliveryMap.vehicle.car");
    case "bicycle": return t("deliveryMap.vehicle.bicycle");
    case "van": return t("deliveryMap.vehicle.van");
    case "foot": return t("deliveryMap.vehicle.foot");
    default: return t("deliveryMap.vehicle.generic");
  }
};

const DRIVER_COLORS = [
  "#E53935", "#8E24AA", "#3949AB", "#1E88E5", "#00897B",
  "#43A047", "#7CB342", "#FDD835", "#FB8C00", "#F4511E",
  "#6D4C41", "#546E7A", "#D81B60", "#5E35B1", "#039BE5",
  "#00ACC1", "#C0CA33", "#FFB300", "#8D6E63",
];

const getDriverColor = (index: number) => DRIVER_COLORS[index % DRIVER_COLORS.length];

const markerAnimationFrames = new WeakMap<object, number>();
const animateMarkerTo = (
  marker: Leaflet.Marker,
  lat: number,
  lon: number,
  duration = 650,
) => {
  const start = marker.getLatLng();
  if (Math.abs(start.lat - lat) < 0.000001 && Math.abs(start.lng - lon) < 0.000001) return;

  const previousFrame = markerAnimationFrames.get(marker as unknown as object);
  if (previousFrame) cancelAnimationFrame(previousFrame);

  const startedAt = performance.now();
  const tick = (now: number) => {
    const progress = Math.min(1, (now - startedAt) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    marker.setLatLng([
      start.lat + (lat - start.lat) * eased,
      start.lng + (lon - start.lng) * eased,
    ]);

    if (progress < 1) {
      const frame = requestAnimationFrame(tick);
      markerAnimationFrames.set(marker as unknown as object, frame);
    } else {
      markerAnimationFrames.delete(marker as unknown as object);
    }
  };

  const frame = requestAnimationFrame(tick);
  markerAnimationFrames.set(marker as unknown as object, frame);
};

const formatMapAddress = (value: any): string => {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value !== "object") return String(value).trim();

  const parts = [
    value.address,
    value.full_address,
    value.text,
    value.street,
    value.street_address,
    value.area,
    value.subcity,
    value.city,
    value.region,
    value.country,
  ]
    .filter((part) => typeof part === "string" && part.trim())
    .map((part) => part.trim());

  return Array.from(new Set(parts)).join(", ");
};

const getOrderDestination = (order: any): OrderDestination => {
  if (!order) {
    return {
      address: t("deliveryMap.address.notAvailable"),
      lat: null,
      lon: null,
      source: "unknown",
    };
  }

  let lat: number | null = null;
  let lon: number | null = null;
  let source: OrderDestination["source"] = "unknown";

  if (isValidCoordinate(order.delivery?.customer_lat, order.delivery?.customer_lon)) {
    lat = Number(order.delivery.customer_lat);
    lon = Number(order.delivery.customer_lon);
    source = "delivery";
  }
  else if (isValidCoordinate(order.shipping_lat, order.shipping_lon)) {
    lat = Number(order.shipping_lat);
    lon = Number(order.shipping_lon);
    source = "shipping";
  }
  else if (isValidCoordinate(order.customer_lat, order.customer_lon)) {
    lat = Number(order.customer_lat);
    lon = Number(order.customer_lon);
    source = "coordinates";
  }
  else if (order.delivery_address && isValidCoordinate(order.delivery_address.lat, order.delivery_address.lon)) {
    lat = Number(order.delivery_address.lat);
    lon = Number(order.delivery_address.lon);
    source = "coordinates";
  }
  else if (order.vendor_orders?.[0]?.delivery && isValidCoordinate(order.vendor_orders[0].delivery.customer_lat, order.vendor_orders[0].delivery.customer_lon)) {
    lat = Number(order.vendor_orders[0].delivery.customer_lat);
    lon = Number(order.vendor_orders[0].delivery.customer_lon);
    source = "nested";
  }
  else if (order.vendor_orders?.[0] && isValidCoordinate(order.vendor_orders[0].shipping_lat, order.vendor_orders[0].shipping_lon)) {
    lat = Number(order.vendor_orders[0].shipping_lat);
    lon = Number(order.vendor_orders[0].shipping_lon);
    source = "nested";
  }

  let address = "";

  const addressCandidates = [
    order.shipping_address_text,
    order.vendor_orders?.[0]?.shipping_address_text,
    order.delivery?.customer_address,
    order.vendor_orders?.[0]?.delivery?.customer_address,
    order.shipping_address_ref,
    order.vendor_orders?.[0]?.shipping_address_ref,
    order.delivery_address,
    order.customer_address,
    order.address,
    order.street_address,
  ];

  for (const candidate of addressCandidates) {
    const formatted = formatMapAddress(candidate);
    if (formatted) {
      address = formatted;
      break;
    }
  }

  if (!address && lat != null && lon != null) {
    address = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
    source = "coordinates";
  }

  if (!address) {
    address = t("deliveryMap.address.notAvailable");
  }

  return { address, lat, lon, source };
};

const canAssignDriver = (order: any): { canAssign: boolean; reason?: string } => {
  if (!order) return { canAssign: false, reason: t("deliveryMap.dispatch.orderNotFound") };

  const masterStatus = order.status?.toLowerCase();
  const deliveryStatus = order.delivery?.status?.toLowerCase();
  const vendorOrders = order.vendor_orders || [];

  const blockedStatuses = ['delivered', 'cancelled', 'rejected', 'refunded', 'completed'];
  if (blockedStatuses.includes(masterStatus)) {
    return {
      canAssign: false,
      reason: t("deliveryMap.dispatch.blockedByOrderStatus", { status: masterStatus }),
    };
  }

  if (deliveryStatus && blockedStatuses.includes(deliveryStatus)) {
    return {
      canAssign: false,
      reason: t("deliveryMap.dispatch.blockedByDeliveryStatus", { status: deliveryStatus }),
    };
  }

  for (const vo of vendorOrders) {
    const voStatus = vo.status?.toLowerCase();
    const voDeliveryStatus = vo.delivery_status?.toLowerCase() || vo.delivery?.status?.toLowerCase();

    if (['cancelled', 'rejected', 'refunded'].includes(voStatus) ||
        (voDeliveryStatus && ['cancelled', 'rejected', 'refunded'].includes(voDeliveryStatus))) {
      return { canAssign: false, reason: t("deliveryMap.dispatch.vendorCancelled") };
    }
  }

  return { canAssign: true };
};

const normalizeOrder = (order: any): DispatchOrder => {
  const destination = getOrderDestination(order);
  const assignmentCheck = canAssignDriver(order);

  const vendorOrder = order.vendor_orders?.[0];
  const company = order.company || vendorOrder?.company;

  const pickupLat = company?.latitude != null ? Number(company.latitude) : null;
  const pickupLon = company?.longitude != null ? Number(company.longitude) : null;

  const items = vendorOrder?.items || order.items || order.order_items || [];

  return {
    id: order.id,
    status: order.status || "unknown",
    fulfillmentType: order.fulfillment_type || vendorOrder?.fulfillment_type || "delivery",
    customerName: order.recipient_name || order.customer_name || vendorOrder?.recipient_name || t("deliveryMap.recipients.fallback"),
    customerPhone: order.shipping_phone || order.customer_phone || vendorOrder?.shipping_phone || "",
    address: destination.address,
    customerLat: destination.lat,
    customerLon: destination.lon,
   pickupName: company?.name || t("deliveryMap.recipients.pickupFallback"),
    pickupLat: isValidCoordinate(pickupLat, pickupLon) ? pickupLat : null,
    pickupLon: isValidCoordinate(pickupLat, pickupLon) ? pickupLon : null,
    subtotal: Number(order.subtotal || vendorOrder?.subtotal || 0),
    deliveryFee: Number(order.delivery_fee || vendorOrder?.delivery_fee || 0),
    total: Number(order.total_amount || vendorOrder?.amount || 0),
    currency: order.currency || "ETB",
    paymentMethod: order.payment_method || vendorOrder?.payment_method || "",
    paymentStatus: order.payment_status || vendorOrder?.payment_status || "",
    items,
    canAssign: assignmentCheck.canAssign,
    assignmentBlockedReason: assignmentCheck.reason,
    companyLat: pickupLat,
    companyLon: pickupLon,
    companyAddress: formatMapAddress(company?.address || company?.address_am || company?.location || ""),
  };
};

const createCompanyPopup = (order: DispatchOrder, t: TFunction): string => {
  return `
    <div style="font-family:Inter,system-ui,sans-serif;min-width:240px;max-width:300px;">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">
        <div style="background:#E8F5E9;border-radius:12px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;font-size:22px;">🏢</div>
        <div>
          <div style="font-size:16px;font-weight:700;color:#111827;">${t("deliveryMap.popup.companyLocation")}</div>
          <div style="font-size:13px;color:#6B7280;">${escapeHtml(order.pickupName)}</div>
        </div>
      </div>
      ${order.companyAddress ? `
        <div style="background:#F9FAFB;border-radius:12px;padding:12px;margin-bottom:8px;">
          <div style="font-size:12px;color:#374151;">${t("deliveryMap.popup.addressLabel")} ${escapeHtml(order.companyAddress)}</div>
        </div>
      ` : ''}
      ${order.companyLat != null && order.companyLon != null ? `
        <div style="font-size:11px;color:#6B7280;font-family:monospace;">
          ${order.companyLat.toFixed(6)}, ${order.companyLon.toFixed(6)}
        </div>
      ` : ''}
    </div>
  `;
};

const createCustomerPopup = (orders: DeliveryWithLocation[], t: TFunction): string => {
  const listItems = orders
    .map(
      (o) =>
        `<li style="margin-bottom:6px;"><b>#${o.id}-${o.master_order_id || "N/A"}</b> – ${escapeHtml(o.recipient_name || o.customer_name || t("recipients.fallback"))}</li>`,
    )
    .join("");
  return `
    <div style="font-family:Inter,system-ui,sans-serif;min-width:220px;max-width:300px;">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">
        <div style="background:#FEF3C7;border-radius:12px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;font-size:22px;">📍</div>
        <div>
          <div style="font-size:16px;font-weight:700;color:#111827;">${t("deliveryMap.popup.customerLocation")}</div>
          <div style="font-size:13px;color:#6B7280;">${t(
            orders.length > 1
              ? "deliveryMap.popup.orderPlural"
              : "deliveryMap.popup.orderSingular",
            { count: orders.length },
          )}</div>
        </div>
      </div>
      <ul style="background:#F9FAFB;border-radius:12px;padding:12px;list-style:none;margin:0;">${listItems}</ul>
    </div>
  `;
};

const createCustomerPopupForOrder = (order: DispatchOrder, t: TFunction): string => {
  return `
    <div style="font-family:Inter,system-ui,sans-serif;min-width:260px;max-width:320px;">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">
        <div style="background:#FEF3C7;border-radius:12px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;font-size:22px;">📍</div>
        <div>
          <div style="font-size:16px;font-weight:700;color:#111827;">${t("deliveryMap.popup.customerLocation")}</div>
          <div style="font-size:13px;color:#6B7280;">${escapeHtml(order.customerName)}</div>
        </div>
      </div>
      <div style="background:#F9FAFB;border-radius:12px;padding:12px;margin-bottom:8px;">
        <div style="font-size:12px;color:#374151;margin-bottom:6px;">
          <strong>${t("deliveryMap.popup.addressLabel")}</strong> ${escapeHtml(order.address)}
        </div>
        ${order.customerPhone ? `
          <div style="font-size:12px;color:#374151;margin-bottom:6px;">
            <strong>${t("deliveryMap.popup.phoneLabel")}</strong> ${escapeHtml(order.customerPhone)}
          </div>
        ` : ''}
        ${order.customerLat != null && order.customerLon != null ? `
          <div style="font-size:12px;color:#374151;">
            <strong>${t("deliveryMap.popup.coordsLabel")}</strong> ${order.customerLat.toFixed(6)}, ${order.customerLon.toFixed(6)}
          </div>
        ` : ''}
      </div>
      <div style="font-size:11px;color:#6B7280;font-family:monospace;">
        ${t("deliveryMap.popup.orderLabel", { id: order.id })}
      </div>
    </div>
  `;
};

const createDriverPopup = (
  driverName: string,
  orders: DeliveryWithLocation[],
  color: string,
  phone: string | undefined = undefined,
  t: TFunction = i18n.t as unknown as TFunction
): string => {
  const safeName = escapeHtml(driverName);
  const safePhone = phone ? escapeHtml(phone) : "";
  const driverLat = orders[0]?.delivery.current_lat;
  const driverLng = orders[0]?.delivery.current_lng;
  const image = orders[0]?.delivery.delivery_person_image;

  const orderList = orders
    .map((o) => {
      const custLat = o.delivery.customer_lat!;
      const custLng = o.delivery.customer_lon!;
      let distStr = "";

      if (driverLat != null && driverLng != null) {
        const km = haversine(driverLat, driverLng, custLat, custLng).toFixed(1);
        distStr = ` (${t("deliveryMap.popup.distanceSuffix", { value: km })})`;
      }

      return `<li style="margin-bottom:4px;">
        <b>#${o.id}-${o.master_order_id || "N/A"}</b>
        → ${escapeHtml(o.recipient_name || o.customer_name || t("deliveryMap.recipients.fallback"))}${distStr}
      </li>`;
    })
    .join("");

  const imageHtml = image
    ? `<img
          src="${escapeHtml(image)}"
          alt="${safeName}"
          style="
            width:44px;
            height:44px;
            border-radius:50%;
            object-fit:cover;
            border:2px solid ${color};
          "
       />`
    : `<div
          style="
            background:${color}20;
            border-radius:50%;
            width:44px;
            height:44px;
            display:flex;
            align-items:center;
            justify-content:center;
            font-size:24px;
            border:2px solid ${color};
          "
       >
          🚚
       </div>`;

  return `
    <div style="font-family:Inter,system-ui,sans-serif;min-width:230px;max-width:300px;">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">
        ${imageHtml}
        <div>
          <div style="font-size:16px;font-weight:700;color:#111827;">
            ${safeName}
          </div>
          <div style="font-size:13px;color:${color};display:flex;align-items:center;gap:4px;">
            ${t("deliveryMap.popup.liveWithOrders", { count: orders.length })}
          </div>
        </div>
      </div>

      <ul style="background:#F9FAFB;border-radius:12px;padding:12px;list-style:none;margin-bottom:12px;">
        ${orderList}
      </ul>

      ${
        safePhone
          ? `<a
                href="tel:${safePhone}"
                style="
                  display:block;
                  background:${color};
                  color:white;
                  text-align:center;
                  padding:10px;
                  border-radius:10px;
                  text-decoration:none;
                  font-weight:600;
                "
              >
                ${t("deliveryMap.popup.callDriver", { name: safeName })}
              </a>`
          : ""
      }
    </div>
  `;
};

const createDriverPopupForSelection = (
  driver: AvailableDriver,
  order: DispatchOrder,
  color: string,
  isNearest: boolean = false,
  t: TFunction
): string => {
  const safeName = escapeHtml(driver.name);
  const hasLocation = driver.current_lat != null && driver.current_lng != null;
  const isOutOfBounds = driver.is_in_addis_ababa === false;
  const locationLabel = driver.isLive
    ? t?.("deliveryMap.popup.realtimeGps")
    : driver.location_source === "last_known"
      ? t?.("deliveryMap.popup.lastKnown")
      : t?.("deliveryMap.popup.availableLocation");

  return `
    <div style="font-family:Inter,system-ui,sans-serif;min-width:280px;max-width:340px;">
      ${isOutOfBounds ? `
        <div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;padding:8px 10px;margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span style="font-size:12px;font-weight:800;color:#B91C1C;">${t?.("deliveryMap.popup.outsideAddis")}</span>
          <span style="font-size:10px;font-weight:700;color:#DC2626;">${t?.("deliveryMap.popup.notAssignable")}</span>
        </div>
      ` : ""}
      ${isNearest && !isOutOfBounds ? `
        <div style="background:#F5F3FF;border:1px solid #DDD6FE;border-radius:10px;padding:8px 10px;margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span style="font-size:12px;font-weight:800;color:#6750A4;">${t?.("deliveryMap.popup.recommended")}</span>
          <span style="font-size:10px;font-weight:700;color:#6D28D9;">${t?.("deliveryMap.popup.bestPickupEta")}</span>
        </div>
      ` : ""}
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
        ${driver.profile_image ? `
          <img src="${escapeHtml(driver.profile_image)}" style="width:46px;height:46px;border-radius:13px;object-fit:cover;border:2px solid ${isNearest ? "#6750A4" : color};" />
        ` : `
          <div style="background:#F5F3FF;color:#6750A4;border-radius:13px;width:46px;height:46px;display:flex;align-items:center;justify-content:center;font-size:22px;border:1px solid #DDD6FE;">🚚</div>
        `}
        <div style="min-width:0;">
          <div style="font-size:15px;font-weight:800;color:#111827;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${safeName}</div>
          <div style="font-size:11px;color:#6B7280;margin-top:2px;">
            ${locationLabel} · ${getVehicleName(driver.vehicle_type)}
            ${driver.is_at_vendor ? ` · <span style="color:#B45309;font-weight:700;">${t?.("deliveryMap.popup.atStore", { count: driver.active_orders_count || 1 })}</span>` : ""}
            ${driver.is_en_route ? ` · <span style="color:#4338CA;font-weight:700;">${t?.("deliveryMap.popup.enRoute", { count: driver.active_orders_count ?? 0 })}</span>` : ""}
            ${!driver.is_at_vendor && !driver.is_en_route && (driver.active_orders_count === 0 || !driver.active_orders_count) ? ` · <span style="color:#15803D;font-weight:700;">${t?.("deliveryMap.popup.available")}</span>` : ""}
          </div>
        </div>
      </div>

      ${hasLocation ? `
        <div style="background:#F9FAFB;border:1px solid #F3F4F6;border-radius:12px;padding:11px;margin-bottom:10px;">
          <div style="font-size:10px;font-weight:800;color:#9CA3AF;text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px;">${t?.("deliveryMap.popup.dispatchRoute")}</div>
          <div style="display:flex;align-items:center;gap:7px;font-size:11px;color:#374151;margin-bottom:7px;">
            <span style="width:20px;height:20px;border-radius:7px;background:${isNearest ? "#6750A4" : color};color:white;display:flex;align-items:center;justify-content:center;font-size:10px;">1</span>
            <span style="flex:1;">${t?.("deliveryMap.popup.driverToPickup")}</span>
            <strong>${formatDistance(driver.road_distance_to_pickup ?? driver.distance_to_pickup)}</strong>
            <span style="color:#9CA3AF;">${driver.road_eta_to_pickup != null ? formatDuration(driver.road_eta_to_pickup) : ""}</span>
          </div>
          <div style="display:flex;align-items:center;gap:7px;font-size:11px;color:#374151;margin-bottom:7px;">
            <span style="width:20px;height:20px;border-radius:7px;background:#6750A4;color:white;display:flex;align-items:center;justify-content:center;font-size:10px;">2</span>
            <span style="flex:1;">${t?.("deliveryMap.popup.pickupToCustomer")}</span>
            <strong>${formatDistance(driver.pickup_to_customer_distance)}</strong>
            <span style="color:#9CA3AF;">${driver.pickup_to_customer_eta != null ? formatDuration(driver.pickup_to_customer_eta) : ""}</span>
          </div>
          <div style="border-top:1px solid #E5E7EB;padding-top:8px;display:flex;justify-content:space-between;font-size:12px;color:#111827;">
            <span style="font-weight:700;">${t?.("deliveryMap.popup.totalTrip")}</span>
            <strong style="color:#6750A4;">${formatDistance(driver.total_route_distance)} · ${formatDuration(driver.total_eta_minutes)}</strong>
          </div>
        </div>
      ` : `
        <div style="background:#F9FAFB;border-radius:12px;padding:12px;margin-bottom:8px;text-align:center;">
          <span style="font-size:12px;color:#6B7280;">${t?.("deliveryMap.popup.locationUnavailable")}</span>
        </div>
      `}

      <div style="background:#F5F3FF;border-radius:10px;padding:9px 10px;margin-bottom:10px;font-size:11px;color:#5B4A85;">
        <div style="font-weight:800;margin-bottom:3px;">${t?.("deliveryMap.popup.deliveryDestination")}</div>
        <div>${escapeHtml(order.address)}</div>
      </div>

      ${driver.phone ? `
        <a href="tel:${escapeHtml(driver.phone)}" style="
          display:block;background:${isOutOfBounds ? "#DC2626" : "#6750A4"};color:white;text-align:center;
          padding:10px;border-radius:10px;text-decoration:none;font-weight:700;font-size:12px;
        ">
          ${isOutOfBounds
            ? t?.("deliveryMap.popup.outsideServiceArea")
            : t?.("deliveryMap.popup.callNamed", { name: safeName })}
        </a>
      ` : ""}
    </div>
  `;
};

const makeCompanyIcon = (t: TFunction): Leaflet.DivIcon => {
  const L = (window as any).L;
  return L.divIcon({
    className: "dispatch-marker dispatch-marker--pickup",
    html: `
      <div style="position:relative;width:46px;height:46px;display:flex;align-items:center;justify-content:center;">
        <div style="position:absolute;inset:0;border-radius:15px;background:#6750A4;box-shadow:0 8px 24px rgba(103,80,164,.28);border:3px solid white;"></div>
        <span style="position:relative;font-size:20px;line-height:1;">🏪</span>
        <span style="position:absolute;right:-3px;bottom:-3px;width:12px;height:12px;border-radius:999px;background:#22C55E;border:2px solid white;box-shadow:0 2px 8px rgba(34,197,94,.35);"></span>
      </div>
      <div style="position:absolute;left:50%;top:52px;transform:translateX(-50%);white-space:nowrap;background:white;color:#4B5563;border:1px solid #E5E7EB;padding:4px 8px;border-radius:999px;font-size:10px;font-weight:700;box-shadow:0 4px 12px rgba(15,23,42,.10);">${t?.("deliveryMap.popup.markerPickup")}</div>
    `,
    iconSize: [46, 46],
    iconAnchor: [23, 23],
  });
};

const makeCustomerIcon = (orders: DeliveryWithLocation[], t: TFunction): Leaflet.DivIcon => {
  const L = (window as any).L;
  const customerName =
    orders[0]?.recipient_name ||
    orders[0]?.customer_name ||
    t?.("deliveryMap.recipients.fallback");

  return L.divIcon({
    className: "dispatch-marker dispatch-marker--recipient",
    html: `
      <div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;">
        <div style="position:absolute;inset:0;border-radius:14px;background:white;border:2px solid #F59E0B;box-shadow:0 8px 22px rgba(15,23,42,.16);"></div>
        <span style="position:relative;font-size:19px;line-height:1;">📍</span>
        ${orders.length > 1 ? `<span style="position:absolute;top:-7px;right:-7px;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:#F59E0B;color:white;border:2px solid white;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;box-sizing:border-box;">${orders.length}</span>` : ""}
      </div>
      <div style="position:absolute;left:50%;top:50px;transform:translateX(-50%);max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:white;color:#4B5563;border:1px solid #E5E7EB;padding:4px 8px;border-radius:999px;font-size:10px;font-weight:700;box-shadow:0 4px 12px rgba(15,23,42,.10);">${escapeHtml(customerName)}</div>
    `,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
};

const makeDeliveryLocationIcon = (customerName: string, _t?: TFunction): Leaflet.DivIcon => {
  const L = (window as any).L;
  return L.divIcon({
    className: "dispatch-marker dispatch-marker--delivery",
    html: `
      <div style="position:relative;width:46px;height:46px;display:flex;align-items:center;justify-content:center;">
        <div style="position:absolute;inset:0;border-radius:15px;background:white;border:3px solid #6750A4;box-shadow:0 9px 24px rgba(103,80,164,.22);"></div>
        <span style="position:relative;font-size:20px;line-height:1;">📦</span>
      </div>
      <div style="position:absolute;left:50%;top:52px;transform:translateX(-50%);max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#6750A4;color:white;padding:4px 9px;border-radius:999px;font-size:10px;font-weight:800;box-shadow:0 4px 12px rgba(103,80,164,.22);">${escapeHtml(customerName)}</div>
    `,
    iconSize: [46, 46],
    iconAnchor: [23, 23],
  });
};

const makeDriverIcon = (
  driverName: string,
  count: number,
  color: string,
  isInHouse = false,
  isNearest = false,
  isLive = true,
  isOutOfBounds = false,
  t: TFunction = i18n.t as unknown as TFunction
): Leaflet.DivIcon => {
  const L = (window as any).L;
  const typeLabel = isInHouse
    ? t("deliveryMap.popup.typeInHouse")
    : t("deliveryMap.popup.typeThirdParty");
  const safeName = escapeHtml(driverName);
  const statusLabel = isLive
    ? t("deliveryMap.popup.statusLive")
    : t("deliveryMap.popup.statusViewOnly");
  const statusColor = isOutOfBounds ? "#DC2626" : isLive ? "#22C55E" : "#9CA3AF";
  const borderColor = isOutOfBounds ? "#DC2626" : isNearest ? "#C4B5FD" : "#E5E7EB";
  const leftColor = isOutOfBounds ? "#DC2626" : isNearest ? "#6750A4" : color;

  return L.divIcon({
    className: "dispatch-driver-marker",
    html: `
      <div style="position:relative;display:flex;align-items:center;gap:9px;background:white;border:1px solid ${borderColor};border-left:4px solid ${leftColor};border-radius:16px;padding:6px 10px 6px 6px;box-shadow:0 10px 28px rgba(15,23,42,.16);white-space:nowrap;font-family:Inter,system-ui,sans-serif;cursor:pointer;min-width:150px;${isOutOfBounds ? "opacity:.75;" : ""}">
        <div style="position:relative;width:38px;height:38px;border-radius:12px;background:${isOutOfBounds ? "#FEF2F2" : "#F5F3FF"};color:${isOutOfBounds ? "#DC2626" : "#6750A4"};display:flex;align-items:center;justify-content:center;font-size:18px;border:1px solid ${isOutOfBounds ? "#FECACA" : "#EDE9FE"};flex:none;">
          🚚
          <span style="position:absolute;right:-2px;bottom:-2px;width:10px;height:10px;border-radius:999px;background:${statusColor};border:2px solid white;"></span>
        </div>
        <div style="min-width:0;display:flex;flex-direction:column;gap:2px;">
          <div style="display:flex;align-items:center;gap:5px;">
            <span style="max-width:116px;overflow:hidden;text-overflow:ellipsis;font-size:12px;font-weight:800;color:#1F2937;">${safeName}</span>
            ${isOutOfBounds ? `<span style="background:#FEF2F2;color:#B91C1C;border:1px solid #FECACA;border-radius:999px;padding:2px 5px;font-size:8px;font-weight:800;">${t("deliveryMap.popup.markerOutside")}</span>` : isNearest ? `<span style="background:#F5F3FF;color:#6750A4;border:1px solid #DDD6FE;border-radius:999px;padding:2px 5px;font-size:8px;font-weight:800;">${t("deliveryMap.popup.markerBest")}</span>` : ""}
          </div>
          <span style="font-size:9px;font-weight:700;color:${isOutOfBounds ? "#DC2626" : isLive ? "#6B7280" : "#9CA3AF"};">${isOutOfBounds ? t("deliveryMap.popup.statusOutsideAddis") : statusLabel} · ${typeLabel}${count > 1 ? ` · ${t("deliveryMap.popup.stops", { count })}` : ""}</span>
        </div>
        ${count > 1 ? `<span style="position:absolute;top:-7px;right:-7px;min-width:20px;height:20px;padding:0 5px;background:#6750A4;color:white;border:2px solid white;border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:800;box-sizing:border-box;">${count}</span>` : ""}
      </div>
    `,
    iconSize: [170, 52],
    iconAnchor: [22, 26],
  });
};

// ── Main Component ────────────────────────────────────────────────
export default function DeliveryTrackingMap({
  onClose,
  mode = "tracking",
  selectedOrderId,
  onDriverSelect,
  onAssignmentComplete,
  initialOrder,
}: DeliveryTrackingMapProps) {
  const { t } = useTranslation("deliveryMap");
  const { user } = useAuth();
  const { company } = useCurrentCompany();
  const { companies } = useCompaniesList();        // ⬅️ NEW
  const readOnly = useReadOnly();
  const { showToast } = useToast();

  // ⬇️ FIX: don't rely only on membership count (super admin might have memberships)
  const isSuperAdmin =
    (user as any)?.role === "super_admin" ||
    (user as any)?.is_superuser === true ||
    !user?.memberships?.length;
  const shouldFetchAll = isSuperAdmin || readOnly;
  const companySlug = company?.slug ?? null;

  const effectiveSlug = useMemo(() => {
    if (shouldFetchAll) return null;
    if (user?.memberships?.length) {
      return (companySlug || user.memberships[0]?.company_slug) ?? null;
    }
    return null;
  }, [shouldFetchAll, companySlug, user]);

  // ⬇️ NEW: slugs of every company — used by super admin to fan out
  const companySlugs = useMemo(
    () =>
      (companies || [])
        .map((c: any) => c?.slug ?? c?.company_slug)
        .filter((s): s is string => Boolean(s)),
    [companies],
  );

  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    if (typeof window === "undefined") return true;
    return window.innerWidth >= 1024;
  });
  const toggleSidebar = useCallback(() => setIsSidebarOpen(p => !p), []);

  const [activeOrderId, setActiveOrderId] = useState<number | null>(
    selectedOrderId || initialOrder?.id || null
  );
  const [followDriver, setFollowDriver] = useState<boolean>(false);
  const [driverFilter, setDriverFilter] = useState<"all" | "in_house" | "third_party">("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [sortOption, setSortOption] = useState<SortOption>("recommended");
  const [pendingDriverId, setPendingDriverId] = useState<number | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<number | null>(null);
  const [isAssigning, setIsAssigning] = useState(false);
  const [showConfirmPanel, setShowConfirmPanel] = useState(false);
  const [showCompanyMarker, setShowCompanyMarker] = useState(true);
  const [showCustomerMarker, setShowCustomerMarker] = useState(true);
  const [showDeliveryMarker, setShowDeliveryMarker] = useState(true);
  const [isOrderRouteExpanded, setIsOrderRouteExpanded] = useState(false);
  const [isDriverToolsExpanded, setIsDriverToolsExpanded] = useState(false);
  const [mapStyle, setMapStyle] = useState<"street" | "satellite">("street");

  const [firebaseData, setFirebaseData] = useState<Record<number, FirebaseDriverData>>({});
  const [driverLocations, setDriverLocations] = useState<Record<number, {
    latitude: number; longitude: number; heading?: number; is_online?: boolean; updated_at?: number;
  }>>({});
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [realtimeUpdatedAt, setRealtimeUpdatedAt] = useState<Date | null>(null);
  const [activeRealtimeSubscriptions, setActiveRealtimeSubscriptions] = useState(0);
  const [leafletLoaded, setLeafletLoaded] = useState(false);
  const [availableDrivers, setAvailableDrivers] = useState<AvailableDriver[]>([]);
  const [loadingDrivers, setLoadingDrivers] = useState(false);
  const [routeDataByDriver, setRouteDataByDriver] = useState<Record<number, RouteSummary | null>>({});
  const [pickupCustomerRoute, setPickupCustomerRoute] = useState<RouteSummary | null>(null);

  const mapRef = useRef<Leaflet.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const driverMarkers = useRef<Map<string, Leaflet.Marker>>(new Map());
  const customerMarkers = useRef<Map<string, Leaflet.Marker>>(new Map());
  const pickupMarkerRef = useRef<Leaflet.Marker | null>(null);
  const companyMarkerRef = useRef<Leaflet.Marker | null>(null);
  const deliveryMarkerRef = useRef<Leaflet.Marker | null>(null);
  const routeLines = useRef<Map<string, Leaflet.Polyline>>(new Map());
  const clusterGroup = useRef<Leaflet.LayerGroup | null>(null);
  const subscribedIds = useRef<Set<string>>(new Set());
  const initialFitDone = useRef(false);
  const tileLayerRef = useRef<Leaflet.TileLayer | null>(null);

  const routeCache = useRef<Map<RouteCacheKey, RouteCacheEntry>>(new Map());
  const pendingRequests = useRef<Map<RouteCacheKey, Promise<RouteSummary | null>>>(new Map());
  const debounceTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const driverRoutePositionKeys = useRef<Map<number, string>>(new Map());

  // ⬇️ FIX: query key includes companySlugs so the fan-out re-fires when
  // the companies list finishes loading.
  const queryKey = useMemo(
    () => [
      "delivery-tracking-orders",
      shouldFetchAll ? "all" : effectiveSlug,
      shouldFetchAll ? companySlugs.join(",") : "",
    ],
    [shouldFetchAll, effectiveSlug, companySlugs],
  );

  const {
    data: allOrders = [],
    isLoading,
    isFetching,
    error: queryError,
    refetch,
    dataUpdatedAt,
  } = useQuery<VendorOrder[]>({
    queryKey,
    queryFn: async () => {
      // ── super admin / read-only: fan out over every company ──────────
      //     Uses getCompanyVendorOrders (rich serializer) instead of
      //     getAdminVendorOrders (thin serializer missing delivery block).
      if (shouldFetchAll) {
        if (companySlugs.length === 0) return [];

        const all: VendorOrder[] = [];
        const CHUNK = 6;
        for (let i = 0; i < companySlugs.length; i += CHUNK) {
          const batch = companySlugs.slice(i, i + CHUNK);
          const chunkResults = await Promise.all(
            batch.map(async (slug) => {
              const fetched: VendorOrder[] = [];
              let page = 1;
              let hasNext = true;
              while (hasNext) {
                const params = { page, page_size: 500, ordering: "-created_at" };
                const response = await getCompanyVendorOrders(slug, params);
                fetched.push(...(response.data.results ?? []));
                hasNext = Boolean(response.data.next);
                page++;
              }
              return fetched;
            }),
          );
          chunkResults.forEach((r) => all.push(...r));
        }
        return all;
      }

      // ── single company user ─────────────────────────────────────────
      if (!effectiveSlug) return [];
      const fetched: VendorOrder[] = [];
      let page = 1;
      let hasNext = true;
      while (hasNext) {
        const params = { page, page_size: 500, ordering: "-created_at" };
        const response = await getCompanyVendorOrders(effectiveSlug, params);
        fetched.push(...(response.data.results ?? []));
        hasNext = Boolean(response.data.next);
        page++;
      }
      return fetched;
    },
    staleTime: 30 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchInterval: mode === "tracking" ? 30 * 1000 : 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: 2,
    enabled: shouldFetchAll ? companySlugs.length > 0 : !!effectiveSlug,
  });

  useEffect(() => {
    if (dataUpdatedAt) setLastUpdated(new Date(dataUpdatedAt));
  }, [dataUpdatedAt]);

  const loading = isLoading;
const error = queryError
  ? ((queryError as any)?.response?.data?.detail ?? queryError.message ?? t("deliveryMap.errors.loadFailed"))
  : null;

  // ⬇️ FIX: normalized delivery block with defensive fallbacks so a single
  //     missing field from an older serializer cannot strip an order.
  const combinedOrders: DeliveryWithLocation[] = useMemo(() => {
    const normalize = (order: any): DeliveryWithLocation => {
      const fb = firebaseData[order.id];
      const destination = getOrderDestination(order);
      const vendorOrder = order.vendor_orders?.[0];
      const deliveryData = vendorOrder?.delivery || order.delivery || {};

      const statusRaw =
        fb?.status ??
        deliveryData?.status ??
        order.delivery_status ??
        vendorOrder?.delivery_status ??
        "pending";

     const driverName =
  fb?.driver_name ??
  deliveryData?.delivery_person_name ??
  order.delivery_person_name ??
  order.assigned_driver_name ??
  t("deliveryMap.recipients.unassigned");

      const customerLat =
        destination.lat ??
        deliveryData?.customer_lat ??
        order.customer_lat ??
        order.shipping_lat ??
        null;

      const customerLon =
        destination.lon ??
        deliveryData?.customer_lon ??
        order.customer_lon ??
        order.shipping_lon ??
        null;

      return {
        ...order,
        delivery: {
          ...deliveryData,
          current_lat: fb?.lat ?? deliveryData?.current_lat ?? undefined,
          current_lng: fb?.lon ?? deliveryData?.current_lng ?? undefined,
          speed: fb?.speed,
          heading: fb?.heading,
          delivery_person_name: driverName,
          delivery_person_phone:
            fb?.driver_phone ?? deliveryData?.delivery_person_phone ?? "",
          status: String(statusRaw).toLowerCase(),
          logistics_company_name: deliveryData?.logistics_company_name,
          is_in_house:
            !deliveryData?.logistics_company_name ||
            deliveryData?.logistics_company_name === "" ||
            deliveryData?.logistics_company_name === vendorOrder?.company?.name,
          customer_address: destination.address,
          customer_lat: customerLat,
          customer_lon: customerLon,
          delivery_person_image: deliveryData?.delivery_person_image,
        },
      } as DeliveryWithLocation;
    };

    const list = allOrders.map(normalize);

    if (initialOrder && !list.some((o) => o.id === initialOrder.id)) {
      list.push(normalize(initialOrder));
    }

    return list;
  }, [allOrders, firebaseData, initialOrder]);

  const normalizedOrder = useMemo(() => {
    const targetId = selectedOrderId ?? initialOrder?.id;
    if (!targetId) return null;

    const fromList =
      combinedOrders.find(o => o.id === targetId) ||
      allOrders.find(o => o.id === targetId);

    if (fromList) return normalizeOrder(fromList);

    if (initialOrder && initialOrder.id === targetId) {
      return normalizeOrder(initialOrder);
    }

    return null;
  }, [combinedOrders, allOrders, selectedOrderId, initialOrder]);

  const selectedOrder = useMemo(() => {
    const targetId = selectedOrderId ?? initialOrder?.id;
    if (!targetId) return null;
    return (
      combinedOrders.find(o => o.id === targetId) ||
      allOrders.find(o => o.id === targetId) ||
      (initialOrder?.id === targetId ? initialOrder : null)
    );
  }, [combinedOrders, selectedOrderId, allOrders, initialOrder]);

  // Focused tracking: only that order's driver + route.
  const focusedOrderId = selectedOrderId ?? initialOrder?.id ?? null;

  const liveDeliveries = useMemo(() => {
    let filtered = combinedOrders.filter((order) => {
      const dest = getOrderDestination(order);
      const isLiveTracking = order.delivery?.status === "out_for_delivery";
      const isSelectionMode = mode === "driver_selection";

      if (focusedOrderId != null) {
        if (order.id !== focusedOrderId) return false;
        return dest.lat != null && dest.lon != null;
      }

      if (!isSelectionMode && !isLiveTracking) return false;
      if (dest.lat == null || dest.lon == null) return false;
      if (!isSelectionMode && order.delivery.delivery_person_name === "Unassigned") {
        return false;
      }
      return true;
    });

    if (driverFilter === "in_house") {
      filtered = filtered.filter((order) => order.delivery.is_in_house === true);
    } else if (driverFilter === "third_party") {
      filtered = filtered.filter((order) => order.delivery.is_in_house === false);
    }

    return filtered;
  }, [combinedOrders, driverFilter, mode, focusedOrderId]);

  useEffect(() => {
    if (mode !== "driver_selection" || !normalizedOrder) return;

    mapDbg.group(`driver_selection order #${normalizedOrder.id}`);
    mapDbg.log("normalizedOrder.pickupLat", normalizedOrder.pickupLat);
    mapDbg.log("normalizedOrder.pickupLon", normalizedOrder.pickupLon);
    mapDbg.log("normalizedOrder.customerLat", normalizedOrder.customerLat);
    mapDbg.log("normalizedOrder.customerLon", normalizedOrder.customerLon);
    mapDbg.log("normalizedOrder.canAssign", normalizedOrder.canAssign);
    mapDbg.log("normalizedOrder.companyAddress", normalizedOrder.companyAddress);
    mapDbg.log("selectedOrder?.company", selectedOrder?.company);
    mapDbg.log("initialOrder?.company", initialOrder?.company);
    mapDbg.log("selectedOrder?.vendor_orders?.[0]?.company", selectedOrder?.vendor_orders?.[0]?.company);
    mapDbg.log("initialOrder?.vendor_orders?.[0]?.company", initialOrder?.vendor_orders?.[0]?.company);
    mapDbg.end();
  }, [
    mode,
    normalizedOrder?.id,
    normalizedOrder?.pickupLat,
    normalizedOrder?.pickupLon,
    normalizedOrder?.customerLat,
    normalizedOrder?.customerLon,
    normalizedOrder?.canAssign,
    normalizedOrder?.companyAddress,
    selectedOrder?.company,
    initialOrder?.company,
    selectedOrder?.vendor_orders,
    initialOrder?.vendor_orders,
  ]);

  // ⬇️ FIX: for super admin, wait for companies list, resolve slug via lookup.
  useEffect(() => {
    if (mode !== "driver_selection" || !normalizedOrder || !normalizedOrder.canAssign) return;

    // If we're a super admin / read-only and the companies list hasn't
    // loaded yet, wait — the effect re-runs when `companySlugs` changes.
    if (shouldFetchAll && companySlugs.length === 0) return;

    const fetchDrivers = async () => {
      setLoadingDrivers(true);
      try {
        const companySlugResolved =
          selectedOrder?.vendor_orders?.[0]?.company?.slug ||
          selectedOrder?.company?.slug ||
          initialOrder?.company?.slug ||
          initialOrder?.vendor_orders?.[0]?.company?.slug ||
          (selectedOrder as any)?.company_slug ||
          (initialOrder as any)?.company_slug ||
          (() => {
            const cid =
              (selectedOrder as any)?.company_id ??
              (initialOrder as any)?.company_id ??
              (selectedOrder as any)?.company?.id ??
              (initialOrder as any)?.company?.id;
            if (!cid) return undefined;
            const match = (companies || []).find(
              (c: any) => String(c.id) === String(cid),
            );
            return match?.slug ?? (match as any)?.company_slug;
          })();

        mapDbg.group("fetching available delivery personnel");
        mapDbg.log("companySlugResolved", companySlugResolved);
        mapDbg.log("selectedOrderId", selectedOrderId);
        mapDbg.log("initialOrder?.id", initialOrder?.id);
        mapDbg.end();

       if (!companySlugResolved) {
  showToast("error", t("deliveryMap.errors.companyNotFound"));
  setLoadingDrivers(false);
  return;
}

        const res = await getAvailableDeliveryDrivers(companySlugResolved, {
          vendor_order_id: selectedOrderId ?? initialOrder?.id,
        });
        mapDbg.log("available delivery personnel response", res.data);
        setAvailableDrivers(res.data || []);
      } catch (err) {
        mapDbg.error("Failed to fetch available delivery personnel", err);
       showToast("error", t("deliveryMap.errors.driversLoadFailed"));
      } finally {
        setLoadingDrivers(false);
      }
    };
    fetchDrivers();
  }, [
    mode,
    normalizedOrder?.id,
    selectedOrderId,
    selectedOrder?.company?.slug,
    selectedOrder?.vendor_orders,
    initialOrder?.id,
    initialOrder?.company?.slug,
    initialOrder?.vendor_orders,
    shouldFetchAll,
    companySlugs.length,        // ⬅️ re-fires when companies load
    companies,
    showToast,
  ]);

  useEffect(() => {
    if (mode !== "driver_selection" || !availableDrivers.length) return;
    const cleanups: Array<() => void> = [];

    availableDrivers.forEach((driver) => {
      const driverRef = ref(db, `drivers/${driver.id}`);
      const callback = (snapshot: any) => {
        const data = snapshot.val();
        if (data && data.latitude != null && data.longitude != null) {
          setDriverLocations(prev => ({
            ...prev,
            [driver.id]: data,
          }));
          setRealtimeUpdatedAt(new Date());
        }
      };
      onValue(driverRef, callback);
      cleanups.push(() => off(driverRef, "value", callback));
    });

    return () => {
      cleanups.forEach(c => c());
    };
  }, [mode, availableDrivers]);

  const getDriverLiveLocation = useCallback((driverId: number): Coordinates | null => {
    const directLoc = driverLocations[driverId];
    if (directLoc && isValidCoordinate(directLoc.latitude, directLoc.longitude)) {
      return { lat: Number(directLoc.latitude), lon: Number(directLoc.longitude) };
    }
    return null;
  }, [driverLocations]);

  const fetchOSRMRoute = useCallback(async (
    from: Coordinates,
    to: Coordinates
  ): Promise<RouteSummary | null> => {
    const cacheKey: RouteCacheKey = `${from.lat.toFixed(5)},${from.lon.toFixed(5)}_${to.lat.toFixed(5)},${to.lon.toFixed(5)}`;
    const CACHE_TTL = 5 * 60 * 1000;

    const cached = routeCache.current.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return {
        coordinates: cached.coordinates,
        distanceKm: cached.distanceKm,
        durationMinutes: cached.durationMinutes,
      };
    }

    const existing = pendingRequests.current.get(cacheKey);
    if (existing) return existing;

    const url = `https://router.project-osrm.org/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson&steps=true`;

    const requestPromise = fetch(url)
      .then(res => res.json())
      .then(data => {
        if (data.code !== "Ok" || !data.routes?.length) return null;
        const coords: [number, number][] = data.routes[0].geometry.coordinates.map(
          (c: [number, number]) => [c[1], c[0]]
        );
        const distanceKm = data.routes[0].distance / 1000;
        const durationMinutes = data.routes[0].duration / 60;
        routeCache.current.set(cacheKey, {
          coordinates: coords,
          timestamp: Date.now(),
          distanceKm,
          durationMinutes,
        });
        return { coordinates: coords, distanceKm, durationMinutes };
      })
      .catch((error) => {
        mapDbg.warn("OSRM request failed; caller will use haversine fallback", { from, to, error });
        return null;
      })
      .finally(() => {
        pendingRequests.current.delete(cacheKey);
      });

    pendingRequests.current.set(cacheKey, requestPromise);
    return requestPromise;
  }, []);

  const enhancedDrivers = useMemo(() => {
    if (!normalizedOrder) return [];

    const pickup: Coordinates | null =
      normalizedOrder.pickupLat != null && normalizedOrder.pickupLon != null
        ? { lat: normalizedOrder.pickupLat, lon: normalizedOrder.pickupLon }
        : null;
    const customer: Coordinates | null =
      normalizedOrder.customerLat != null && normalizedOrder.customerLon != null
        ? { lat: normalizedOrder.customerLat, lon: normalizedOrder.customerLon }
        : null;

    const fallbackPickupToCustomer =
      pickup && customer
        ? haversine(pickup.lat, pickup.lon, customer.lat, customer.lon)
        : null;

    const hasPickup =
      pickup != null && isValidCoordinate(pickup.lat, pickup.lon);

    const mapped = availableDrivers.map((d: any) => {
      let driverLoc: Coordinates | null = null;
      let locationSource: AvailableDriver["location_source"] = "unknown";
      let isLive = false;

      const liveLoc = getDriverLiveLocation(d.id);
      if (liveLoc) {
        driverLoc = liveLoc;
        locationSource = "live";
        isLive = true;
      } else if (isValidCoordinate(d.current_lat, d.current_lng)) {
        driverLoc = { lat: Number(d.current_lat), lon: Number(d.current_lng) };
        locationSource = "current";
      } else if (isValidCoordinate(d.last_lat, d.last_lon)) {
        driverLoc = { lat: Number(d.last_lat), lon: Number(d.last_lon) };
        locationSource = "last_known";
      }

      const distanceToPickup =
        driverLoc && pickup
          ? haversine(driverLoc.lat, driverLoc.lon, pickup.lat, pickup.lon)
          : null;
      const distanceToCustomer =
        driverLoc && customer
          ? haversine(driverLoc.lat, driverLoc.lon, customer.lat, customer.lon)
          : null;

      const driverToFirstStopRoute = routeDataByDriver[d.id] || null;
      const pickupToCustomerDistance = hasPickup
        ? (pickupCustomerRoute?.distanceKm ?? fallbackPickupToCustomer)
        : null;
      const pickupToCustomerEta = hasPickup
        ? (pickupCustomerRoute?.durationMinutes ?? null)
        : null;

      const roadDistanceToPickup = hasPickup
        ? (driverToFirstStopRoute?.distanceKm ?? distanceToPickup)
        : null;
      const roadEtaToPickup = hasPickup
        ? (driverToFirstStopRoute?.durationMinutes ?? null)
        : null;

      const totalDistance = hasPickup
        ? roadDistanceToPickup != null && pickupToCustomerDistance != null
          ? roadDistanceToPickup + pickupToCustomerDistance
          : null
        : (driverToFirstStopRoute?.distanceKm ?? distanceToCustomer);

      const totalEta = hasPickup
        ? roadEtaToPickup != null && pickupToCustomerEta != null
          ? roadEtaToPickup + pickupToCustomerEta
          : null
        : (driverToFirstStopRoute?.durationMinutes ?? null);

      const isInAddis = driverLoc
        ? isWithinAddisAbaba(driverLoc.lat, driverLoc.lon)
        : false;

      return {
        ...d,
        current_lat: driverLoc?.lat ?? null,
        current_lng: driverLoc?.lon ?? null,
        location_source: locationSource,
        isLive,
        is_in_addis_ababa: isInAddis,
        distance_to_pickup: distanceToPickup,
        distance_to_customer: distanceToCustomer,
        road_distance_to_pickup: roadDistanceToPickup,
        road_eta_to_pickup: roadEtaToPickup,
        pickup_to_customer_distance: pickupToCustomerDistance,
        pickup_to_customer_eta: pickupToCustomerEta,
        total_route_distance: totalDistance,
        total_eta_minutes: totalEta,
        road_distance_to_customer: totalDistance,
        road_eta_to_customer: totalEta,
        is_nearest: false,
        recommendation_rank: null,
      } as AvailableDriver;
    });

    const rankable = mapped
      .filter((d) =>
        d.isLive === true &&
        d.current_lat != null &&
        d.current_lng != null &&
        d.is_in_addis_ababa !== false
      )
      .sort((a, b) => {
        const etaA = a.road_eta_to_pickup ?? Number.POSITIVE_INFINITY;
        const etaB = b.road_eta_to_pickup ?? Number.POSITIVE_INFINITY;
        if (etaA !== etaB) return etaA - etaB;

        const distA = a.road_distance_to_pickup ?? a.distance_to_pickup ?? Number.POSITIVE_INFINITY;
        const distB = b.road_distance_to_pickup ?? b.distance_to_pickup ?? Number.POSITIVE_INFINITY;
        if (distA !== distB) return distA - distB;

        return (Number(b.average_rating) || 0) - (Number(a.average_rating) || 0);
      });

    rankable.forEach((driver, index) => {
      driver.recommendation_rank = index + 1;
      driver.is_nearest = index === 0;
    });

    mapped.sort((a, b) => {
      switch (sortOption) {
        case "nearest_pickup":
          return (
            (a.road_distance_to_pickup ?? a.distance_to_pickup ?? a.total_route_distance ?? 999999) -
            (b.road_distance_to_pickup ?? b.distance_to_pickup ?? b.total_route_distance ?? 999999)
          );
        case "highest_rated":
          return (Number(b.average_rating) || 0) - (Number(a.average_rating) || 0);
        case "fastest_eta":
          return (
            (a.total_eta_minutes ?? a.road_eta_to_pickup ?? 999999) -
            (b.total_eta_minutes ?? b.road_eta_to_pickup ?? 999999)
          );
        case "recommended":
        default:
          if ((a.recommendation_rank ?? 999999) !== (b.recommendation_rank ?? 999999)) {
            return (a.recommendation_rank ?? 999999) - (b.recommendation_rank ?? 999999);
          }
          return (Number(b.average_rating) || 0) - (Number(a.average_rating) || 0);
      }
    });

    return mapped;
  }, [
    availableDrivers,
    normalizedOrder,
    getDriverLiveLocation,
    sortOption,
    routeDataByDriver,
    pickupCustomerRoute,
  ]);

  useEffect(() => {
    if (mode !== "driver_selection" || !normalizedOrder) {
      setPickupCustomerRoute(null);
      return;
    }

    if (
      normalizedOrder.customerLat == null ||
      normalizedOrder.customerLon == null
    ) {
      setPickupCustomerRoute(null);
      return;
    }

    let cancelled = false;

    if (
      normalizedOrder.pickupLat == null ||
      normalizedOrder.pickupLon == null
    ) {
      setPickupCustomerRoute({
        coordinates: [],
        distanceKm: 0,
        durationMinutes: 0,
      });
      return;
    }

    const pickup: Coordinates = {
      lat: normalizedOrder.pickupLat,
      lon: normalizedOrder.pickupLon,
    };
    const customer: Coordinates = {
      lat: normalizedOrder.customerLat,
      lon: normalizedOrder.customerLon,
    };

    mapDbg.group("fetching pickup→customer route");
    mapDbg.log("pickup", pickup);
    mapDbg.log("customer", customer);
    mapDbg.end();

    fetchOSRMRoute(pickup, customer).then((route) => {
      if (!cancelled) {
        mapDbg.log("pickup→customer route result", route);
        setPickupCustomerRoute(route);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    mode,
    normalizedOrder?.id,
    normalizedOrder?.pickupLat,
    normalizedOrder?.pickupLon,
    normalizedOrder?.customerLat,
    normalizedOrder?.customerLon,
    fetchOSRMRoute,
  ]);

  useEffect(() => {
    if (mode !== "driver_selection" || !normalizedOrder || !enhancedDrivers.length) return;

    const target: Coordinates | null =
      normalizedOrder.pickupLat != null && normalizedOrder.pickupLon != null
        ? { lat: normalizedOrder.pickupLat, lon: normalizedOrder.pickupLon }
        : normalizedOrder.customerLat != null && normalizedOrder.customerLon != null
          ? { lat: normalizedOrder.customerLat, lon: normalizedOrder.customerLon }
          : null;

    if (!target) {
      mapDbg.warn("no pickup/customer coords — skipping delivery person road routes", {
        pickupLat: normalizedOrder.pickupLat,
        pickupLon: normalizedOrder.pickupLon,
        customerLat: normalizedOrder.customerLat,
        customerLon: normalizedOrder.customerLon,
      });
      return;
    }

    const targetType = normalizedOrder.pickupLat != null && normalizedOrder.pickupLon != null
      ? "pickup"
      : "customer";

    enhancedDrivers.forEach((driver: AvailableDriver) => {
      if (
        driver.current_lat == null ||
        driver.current_lng == null ||
        !isValidCoordinate(driver.current_lat, driver.current_lng)
      ) {
        return;
      }

      const from: Coordinates = {
        lat: driver.current_lat,
        lon: driver.current_lng,
      };
      const debounceKey = `driver_first_stop_route_${driver.id}`;
      const positionKey = `${from.lat.toFixed(5)},${from.lon.toFixed(5)}_${target.lat.toFixed(5)},${target.lon.toFixed(5)}`;

      if (driverRoutePositionKeys.current.get(driver.id) === positionKey) return;
      driverRoutePositionKeys.current.set(driver.id, positionKey);

      const existingTimer = debounceTimers.current.get(debounceKey);
      if (existingTimer) clearTimeout(existingTimer);

      debounceTimers.current.set(
        debounceKey,
        setTimeout(async () => {
          const routeSummary = await fetchOSRMRoute(from, target);
          if (!routeSummary) {
            driverRoutePositionKeys.current.delete(driver.id);
          }
          mapDbg.log("delivery person first-stop route", {
            driverId: driver.id,
            driver: from,
            targetType,
            target,
            roadDistanceKm: routeSummary?.distanceKm ?? null,
            roadEtaMinutes: routeSummary?.durationMinutes ?? null,
            fallbackHaversineKm: haversine(from.lat, from.lon, target.lat, target.lon),
          });
          setRouteDataByDriver((prev) => ({
            ...prev,
            [driver.id]: routeSummary,
          }));
          debounceTimers.current.delete(debounceKey);
        }, 550),
      );
    });
  }, [
    mode,
    normalizedOrder?.id,
    normalizedOrder?.pickupLat,
    normalizedOrder?.pickupLon,
    normalizedOrder?.customerLat,
    normalizedOrder?.customerLon,
    enhancedDrivers,
    fetchOSRMRoute,
  ]);

  useEffect(() => {
    if (mode !== "driver_selection" || !normalizedOrder || !routeDebugEnabled()) return;
    const snapshot = enhancedDrivers.map((driver) => ({
      driverId: driver.id,
      name: driver.name,
      locationSource: driver.location_source,
      driverLat: driver.current_lat,
      driverLon: driver.current_lng,
      isInAddis: driver.is_in_addis_ababa,
      pickupLat: normalizedOrder.pickupLat,
      pickupLon: normalizedOrder.pickupLon,
      customerLat: normalizedOrder.customerLat,
      customerLon: normalizedOrder.customerLon,
      pickupRoadKm: driver.road_distance_to_pickup,
      pickupHaversineKm: driver.distance_to_pickup,
      pickupToCustomerKm: driver.pickup_to_customer_distance,
      totalTripKm: driver.total_route_distance,
      totalEtaMinutes: driver.total_eta_minutes,
      osrmFirstStopKm: routeDataByDriver[driver.id]?.distanceKm ?? null,
      osrmFirstStopEta: routeDataByDriver[driver.id]?.durationMinutes ?? null,
    }));
    console.table(snapshot);
  }, [mode, normalizedOrder, enhancedDrivers, routeDataByDriver]);

  const filteredAvailableDrivers = useMemo(() => {
    let filtered = [...enhancedDrivers];

    if (driverFilter === "in_house") {
      filtered = filtered.filter(d => d.is_in_house === true);
    } else if (driverFilter === "third_party") {
      filtered = filtered.filter(d => d.is_in_house === false);
    }

    if (searchTerm.trim()) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(d =>
        d.name?.toLowerCase().includes(search) ||
        d.phone?.toLowerCase().includes(search) ||
        d.username?.toLowerCase().includes(search) ||
        d.company_name?.toLowerCase().includes(search) ||
        d.vehicle_type?.toLowerCase().includes(search)
      );
    }

    return filtered;
  }, [enhancedDrivers, driverFilter, searchTerm]);

  const customerGroups = useMemo(() => {
    const map = new Map<string, DeliveryWithLocation[]>();
    liveDeliveries.forEach(order => {
      const dest = getOrderDestination(order);
      if (dest.lat != null && dest.lon != null) {
        const key = `${dest.lat},${dest.lon}`;
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(order);
      }
    });
    return map;
  }, [liveDeliveries]);

  const driverGroups = useMemo(() => {
    const map = new Map<string, DeliveryWithLocation[]>();
    liveDeliveries.forEach(order => {
      const driver = order.delivery.delivery_person_name;
      if (!map.has(driver)) map.set(driver, []);
      map.get(driver)!.push(order);
    });
    return map;
  }, [liveDeliveries]);

  const driverColorMap = useMemo(() => {
    const drivers = (Array.from(driverGroups.keys()) as string[]).sort();
    const colorMap = new Map<string, string>();
    drivers.forEach((driver, idx) => colorMap.set(driver, getDriverColor(idx)));
    return colorMap;
  }, [driverGroups]);

  const stats = useMemo(() => {
    const today = new Date().toDateString();
    const deliveriesToday = liveDeliveries.filter(
      o => new Date(o.created_at).toDateString() === today
    ).length;
    return {
      liveVehicles: driverGroups.size,
      deliveriesToday,
      onTimeDelivery: 100,
      inHouseCount: liveDeliveries.filter(o => o.delivery.is_in_house).length,
      thirdPartyCount: liveDeliveries.filter(o => !o.delivery.is_in_house).length,
    };
  }, [liveDeliveries, driverGroups]);

  useEffect(() => {
    if ((window as any).L && (window as any).L.markerClusterGroup) {
      setLeafletLoaded(true);
      return;
    }

    const addCSS = (href: string, id: string) => {
      if (!document.getElementById(id)) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.id = id;
        document.head.appendChild(link);
      }
    };

    addCSS("https://unpkg.com/leaflet@1.9.4/dist/leaflet.css", "leaflet-css-dt");
    addCSS("https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css", "mc-css-dt");
    addCSS("https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.Default.css", "mc-default-css-dt");

    if (!document.getElementById("delivery-map-production-ui")) {
      const style = document.createElement("style");
      style.id = "delivery-map-production-ui";
      style.textContent = `
        .dispatch-marker, .dispatch-driver-marker { background: transparent !important; border: 0 !important; }
        .leaflet-popup-content-wrapper { border-radius: 16px; box-shadow: 0 18px 48px rgba(15,23,42,.18); border: 1px solid rgba(229,231,235,.9); }
        .leaflet-popup-content { margin: 14px 16px; }
        .leaflet-popup-tip { box-shadow: 2px 2px 4px rgba(15,23,42,.08); }
        .leaflet-control-zoom { border: 1px solid #E5E7EB !important; border-radius: 14px !important; overflow: hidden; box-shadow: 0 8px 24px rgba(15,23,42,.12); }
        .leaflet-control-zoom a { color: #6750A4 !important; border-color: #F3F4F6 !important; width: 34px !important; height: 34px !important; line-height: 34px !important; font-weight: 700 !important; }
        .leaflet-control-zoom a:hover { background: #F5F3FF !important; }
        .leaflet-control-attribution { background: rgba(255,255,255,.88) !important; border-radius: 8px 0 0 0; font-size: 9px !important; }
        .marker-cluster-small div, .marker-cluster-medium div, .marker-cluster-large div { background: #6750A4 !important; color: white !important; }
        .marker-cluster-small, .marker-cluster-medium, .marker-cluster-large { background: rgba(103,80,164,.22) !important; }
      `;
      document.head.appendChild(style);
    }

    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.onload = () => {
      const mcScript = document.createElement("script");
      mcScript.src = "https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js";
      mcScript.onload = () => setLeafletLoaded(true);
      document.head.appendChild(mcScript);
    };
    document.head.appendChild(script);
  }, []);

  const realtimeTrackingTargets = useMemo(() => {
    const targets = new Map<string, number[]>();
    const finalStatuses = new Set([
      "delivered", "cancelled", "rejected", "refunded", "completed",
    ]);

    allOrders.forEach((order: any) => {
      const vendorOrder = order.vendor_orders?.[0];
      const deliveryData = vendorOrder?.delivery || order.delivery;
      const trackingId = deliveryData?.tracking_id;
      const status = (
        deliveryData?.status || order.delivery_status || vendorOrder?.delivery_status || order.status || ""
      ).toLowerCase();

      if (!trackingId || finalStatuses.has(status)) return;
      const key = String(trackingId);
      const ids = targets.get(key) || [];
      ids.push(order.id);
      targets.set(key, ids);
    });

    return targets;
  }, [allOrders]);

  useEffect(() => {
    const currentTrackingIds = new Set(realtimeTrackingTargets.keys());

    subscribedIds.current.forEach(id => {
      if (!currentTrackingIds.has(id)) {
        off(ref(db, `deliveries/${id}`));
        subscribedIds.current.delete(id);
      }
    });

    currentTrackingIds.forEach(id => {
      if (subscribedIds.current.has(id)) return;

      const trackingRef = ref(db, `deliveries/${id}`);
      onValue(
        trackingRef,
        snapshot => {
          const val = snapshot.val();
          if (!val) return;

          const orderIds = realtimeTrackingTargets.get(id) || [];
          if (!orderIds.length) return;

          setFirebaseData(prev => {
            const next = { ...prev };
            orderIds.forEach(orderId => {
              next[orderId] = {
                ...next[orderId],
                lat: val.latitude ?? val.lat ?? next[orderId]?.lat,
                lon: val.longitude ?? val.lon ?? next[orderId]?.lon,
                speed: val.speed ?? next[orderId]?.speed,
                heading: val.heading ?? next[orderId]?.heading,
                status: val.status ?? next[orderId]?.status,
                driver_name: val.driver_name ?? next[orderId]?.driver_name,
                driver_phone: val.driver_phone ?? next[orderId]?.driver_phone,
                customer_address: val.customer_address ?? next[orderId]?.customer_address,
              };
            });
            return next;
          });
          setRealtimeUpdatedAt(new Date());
        },
        () => {
          setActiveRealtimeSubscriptions(subscribedIds.current.size);
        },
      );
      subscribedIds.current.add(id);
    });

    setActiveRealtimeSubscriptions(subscribedIds.current.size);
  }, [realtimeTrackingTargets]);

  useEffect(() => {
    return () => {
      subscribedIds.current.forEach(id => off(ref(db, `deliveries/${id}`)));
      subscribedIds.current.clear();
    };
  }, []);

  useEffect(() => {
    if (!leafletLoaded) return;
    const L = (window as any).L;
    if (!L || !L.markerClusterGroup || mapRef.current) return;

    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, {
      zoomControl: false,
      keyboard: true,
      keyboardPanDelta: 80,
      zoomAnimation: true,
      fadeAnimation: true,
      markerZoomAnimation: true,
      preferCanvas: true,
    }).setView([9.03, 38.74], 12);
    mapRef.current = map;

    L.control.zoom({ position: "bottomright" }).addTo(map);

  tileLayerRef.current = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution: t("deliveryMap.mapStyle.attributionOSM"),
  maxZoom: 19,
}).addTo(map);

    const cluster = L.markerClusterGroup({
      maxClusterRadius: 60,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
    });
    map.addLayer(cluster);
    clusterGroup.current = cluster;

    return () => {
      map.remove();
      mapRef.current = null;
      clusterGroup.current = null;
      tileLayerRef.current = null;
    };
  }, [leafletLoaded]);

  useEffect(() => {
    if (!mapRef.current || !tileLayerRef.current || !leafletLoaded) return;
    const L = (window as any).L;

    if (tileLayerRef.current) {
      mapRef.current.removeLayer(tileLayerRef.current);
    }

   if (mapStyle === "satellite") {
  tileLayerRef.current = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    attribution: t("deliveryMap.mapStyle.attributionEsri"),
    maxZoom: 19,
  }).addTo(mapRef.current);
} else {
  tileLayerRef.current = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: t("deliveryMap.mapStyle.attributionOSM"),
    maxZoom: 19,
  }).addTo(mapRef.current);
}
  }, [mapStyle, leafletLoaded]);

  useEffect(() => {
    if (liveDeliveries.length > 0) {
      initialFitDone.current = false;
    }
  }, [liveDeliveries.length]);

  useEffect(() => {
    const L = (window as any).L;
    if (!mapRef.current || !clusterGroup.current || !L) return;

    const cluster = clusterGroup.current;
    const currentCustomerKeys = new Set<string>();
    const currentDriverKeys = new Set<string>();

    if (mode === "tracking" && showCustomerMarker) {
      customerGroups.forEach((orders, key) => {
        const [latStr, lngStr] = key.split(",");
        const lat = parseFloat(latStr);
        const lng = parseFloat(lngStr);

        if (!isValidCoordinate(lat, lng)) {
          mapDbg.warn(`Invalid customer coordinates: ${lat}, ${lng}`, orders[0]?.id);
          return;
        }

        currentCustomerKeys.add(key);

        let marker = customerMarkers.current.get(key);
        if (!marker) {
          const icon = makeCustomerIcon(orders, t);

          const newMarker = L.marker([lat, lng], { icon }).bindPopup(
            createCustomerPopup(orders, t),
            { maxWidth: 320 }
          );

          newMarker.on("click", () => setActiveOrderId(orders[0].id));
          cluster.addLayer(newMarker);
          customerMarkers.current.set(key, newMarker);
        } else {
          marker.setLatLng([lat, lng]);
          marker.setIcon(makeCustomerIcon(orders, t));
          marker.setPopupContent(createCustomerPopup(orders, t));
        }
      });
    }

    customerMarkers.current.forEach((marker, key) => {
      if (!currentCustomerKeys.has(key)) {
        cluster.removeLayer(marker);
        customerMarkers.current.delete(key);
      }
    });

    if (mode === "driver_selection" && normalizedOrder) {
      const pickup = normalizedOrder.pickupLat != null && normalizedOrder.pickupLon != null
        ? { lat: normalizedOrder.pickupLat, lon: normalizedOrder.pickupLon }
        : null;
      const customer = normalizedOrder.customerLat != null && normalizedOrder.customerLon != null
        ? { lat: normalizedOrder.customerLat, lon: normalizedOrder.customerLon }
        : null;

      driverMarkers.current.forEach((marker, key) => {
        if (!key.startsWith("selection_")) {
          cluster.removeLayer(marker);
          driverMarkers.current.delete(key);
        }
      });
      routeLines.current.forEach((line, key) => {
        if (!key.startsWith("selection_route_")) {
          line.remove();
          routeLines.current.delete(key);
        }
      });

      if (pickup && showCompanyMarker) {
        if (!companyMarkerRef.current) {
          companyMarkerRef.current = L.marker([pickup.lat, pickup.lon], { icon: makeCompanyIcon(t) })
            .bindPopup(createCompanyPopup(normalizedOrder, t), { maxWidth: 320 })
            .addTo(mapRef.current);
        } else {
          companyMarkerRef.current.setLatLng([pickup.lat, pickup.lon]);
          companyMarkerRef.current.setIcon(makeCompanyIcon(t));
          companyMarkerRef.current.setPopupContent(createCompanyPopup(normalizedOrder, t));
        }
      } else if (companyMarkerRef.current) {
        companyMarkerRef.current.remove();
        companyMarkerRef.current = null;
      }

      if (customer && showDeliveryMarker) {
        if (!deliveryMarkerRef.current) {
          deliveryMarkerRef.current = L.marker([customer.lat, customer.lon], {
            icon: makeDeliveryLocationIcon(normalizedOrder.customerName, t),
          })
            .bindPopup(createCustomerPopupForOrder(normalizedOrder, t), { maxWidth: 340 })
            .addTo(mapRef.current);
        } else {
          deliveryMarkerRef.current.setLatLng([customer.lat, customer.lon]);
          deliveryMarkerRef.current.setIcon(makeDeliveryLocationIcon(normalizedOrder.customerName, t));
          deliveryMarkerRef.current.setPopupContent(createCustomerPopupForOrder(normalizedOrder, t));
        }
      } else if (deliveryMarkerRef.current) {
        deliveryMarkerRef.current.remove();
        deliveryMarkerRef.current = null;
      }

      const visibleSelectionKeys = new Set<string>();
      const visibleSelectionRouteKeys = new Set<string>();

      filteredAvailableDrivers.forEach((driver, index) => {
        const color = getDriverColor(index);
        const isNearest = driver.is_nearest === true;
        const isOutOfBounds = driver.is_in_addis_ababa === false;
        const markerKey = `selection_${driver.id}`;
        visibleSelectionKeys.add(markerKey);

        if (
          driver.current_lat != null &&
          driver.current_lng != null &&
          isValidCoordinate(driver.current_lat, driver.current_lng)
        ) {
          const existingMarker = driverMarkers.current.get(markerKey);
          const icon = makeDriverIcon(
            driver.name,
            1,
            color,
            driver.is_in_house,
            isNearest,
            driver.isLive === true,
            isOutOfBounds,
            t
          );
          const popup = createDriverPopupForSelection(driver, normalizedOrder, color, isNearest, t);
          let marker: Leaflet.Marker;

          if (!existingMarker) {
            const newMarker: Leaflet.Marker = L.marker([driver.current_lat, driver.current_lng], {
              icon,
              riseOnHover: true,
              riseOffset: 500,
            }).bindPopup(popup, { maxWidth: 340 });
            cluster.addLayer(newMarker);
            driverMarkers.current.set(markerKey, newMarker);
            marker = newMarker;
          } else {
            animateMarkerTo(existingMarker, driver.current_lat, driver.current_lng);
            existingMarker.setIcon(icon);
            existingMarker.setPopupContent(popup);
            marker = existingMarker;
          }

          marker.off("click");
          if (driver.isLive === true && normalizedOrder.canAssign && !isOutOfBounds) {
            marker.on("click", () => handleDriverMarkerClick(driver.id));
          }

          const lineKey = `selection_route_${driver.id}`;
          visibleSelectionRouteKeys.add(lineKey);
          const line = routeLines.current.get(lineKey);

          if (isOutOfBounds) {
            if (line) {
              line.remove();
              routeLines.current.delete(lineKey);
            }
          } else if (pickup) {
            const routeData = routeDataByDriver[driver.id];
            if (routeData?.coordinates?.length) {
              if (!line) {
                const newLine = L.polyline(routeData.coordinates, {
                  color: isNearest ? "#6750A4" : color,
                  weight: isNearest ? 5 : 2.5,
                  opacity: isNearest ? 0.95 : 0.38,
                  lineCap: "round",
                  lineJoin: "round",
                }).addTo(mapRef.current!);
                routeLines.current.set(lineKey, newLine);
              } else {
                line.setLatLngs(routeData.coordinates);
                line.setStyle({
                  color: isNearest ? "#6750A4" : color,
                  weight: isNearest ? 5 : 2.5,
                  opacity: isNearest ? 0.95 : 0.38,
                  dashArray: undefined,
                });
              }
            } else {
              const points: [number, number][] = [
                [driver.current_lat, driver.current_lng],
                [pickup.lat, pickup.lon],
              ];
              if (!line) {
                const newLine = L.polyline(points, {
                  color: isNearest ? "#6750A4" : color,
                  weight: isNearest ? 4 : 2,
                  opacity: isNearest ? 0.8 : 0.3,
                  dashArray: "7 7",
                }).addTo(mapRef.current!);
                routeLines.current.set(lineKey, newLine);
              } else {
                line.setLatLngs(points);
                line.setStyle({
                  color: isNearest ? "#6750A4" : color,
                  weight: isNearest ? 4 : 2,
                  opacity: isNearest ? 0.8 : 0.3,
                  dashArray: "7 7",
                });
              }
            }
          } else if (line) {
            line.remove();
            routeLines.current.delete(lineKey);
          }
        }
      });

      const pickupCustomerLineKey = "selection_route_pickup_customer";
      if (pickup && customer) {
        visibleSelectionRouteKeys.add(pickupCustomerLineKey);
        const existingSharedLine = routeLines.current.get(pickupCustomerLineKey);
        const sharedPoints =
          pickupCustomerRoute?.coordinates?.length
            ? pickupCustomerRoute.coordinates
            : ([
                [pickup.lat, pickup.lon],
                [customer.lat, customer.lon],
              ] as [number, number][]);

        if (!existingSharedLine) {
          const sharedLine = L.polyline(sharedPoints, {
            color: "#6750A4",
            weight: 5,
            opacity: 0.9,
            dashArray: pickupCustomerRoute?.coordinates?.length ? undefined : "8 7",
            lineCap: "round",
            lineJoin: "round",
          }).addTo(mapRef.current!);
          routeLines.current.set(pickupCustomerLineKey, sharedLine);
        } else {
          existingSharedLine.setLatLngs(sharedPoints);
          existingSharedLine.setStyle({
            color: "#6750A4",
            weight: 5,
            opacity: 0.9,
            dashArray: pickupCustomerRoute?.coordinates?.length ? undefined : "8 7",
          });
        }
      }

      driverMarkers.current.forEach((marker, key) => {
        if (key.startsWith("selection_") && !visibleSelectionKeys.has(key)) {
          cluster.removeLayer(marker);
          driverMarkers.current.delete(key);
        }
      });
      routeLines.current.forEach((line, key) => {
        if (key.startsWith("selection_route_") && !visibleSelectionRouteKeys.has(key)) {
          line.remove();
          routeLines.current.delete(key);
        }
      });

      if (!initialFitDone.current && (pickup || customer)) {
        setTimeout(() => {
          const bounds = L.latLngBounds([]);
          if (pickup && showCompanyMarker) bounds.extend([pickup.lat, pickup.lon]);
          if (customer && showDeliveryMarker) bounds.extend([customer.lat, customer.lon]);
          driverMarkers.current.forEach(m => bounds.extend(m.getLatLng()));
          if (bounds.isValid() && mapRef.current) {
            mapRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 15, animate: false });
          }
          initialFitDone.current = true;
        }, 500);
      }
    } else {
      driverMarkers.current.forEach((marker, key) => {
        if (key.startsWith("selection_")) {
          cluster.removeLayer(marker);
          driverMarkers.current.delete(key);
        }
      });
      routeLines.current.forEach((line, key) => {
        if (key.startsWith("selection_route_")) {
          line.remove();
          routeLines.current.delete(key);
        }
      });

      driverGroups.forEach((orders, driverName) => {
        currentDriverKeys.add(driverName);
        const color = driverColorMap.get(driverName)!;
        const isInHouse = orders[0]?.delivery.is_in_house;
        const firstWithCoords = orders.find(
          o => o.delivery.current_lat != null && o.delivery.current_lng != null
        );
        const driverLat = firstWithCoords?.delivery.current_lat;
        const driverLng = firstWithCoords?.delivery.current_lng;

        if (driverLat != null && driverLng != null && isValidCoordinate(driverLat, driverLng)) {
          const existingMarker = driverMarkers.current.get(driverName);
          if (!existingMarker) {
            const icon = makeDriverIcon(
              driverName,
              orders.length,
              color,
              isInHouse,
              false,
              true,
              false,
              t
            );
            const newMarker: Leaflet.Marker = L.marker([driverLat, driverLng], { icon }).bindPopup(
              createDriverPopup(driverName, orders, color, orders[0]?.delivery.delivery_person_phone, t),
              { maxWidth: 320 }
            );
            newMarker.on("click", () => setActiveOrderId(orders[0].id));
            cluster.addLayer(newMarker);
            driverMarkers.current.set(driverName, newMarker);
          } else {
            animateMarkerTo(existingMarker, driverLat, driverLng);
            existingMarker.setIcon(makeDriverIcon(driverName, orders.length, color, isInHouse, false, true, false, t));
            existingMarker.setPopupContent(
              createDriverPopup(driverName, orders, color, orders[0]?.delivery.delivery_person_phone, t)
            );
          }

          orders.forEach((order) => {
            const dest = getOrderDestination(order);
            if (dest.lat == null || dest.lon == null) return;

            const custLat = dest.lat;
            const custLng = dest.lon;
            const orderId = order.id;

            const debounceKey = `route_${orderId}`;
            if (debounceTimers.current.has(debounceKey)) return;

            debounceTimers.current.set(
              debounceKey,
              setTimeout(async () => {
                const routeSummary = await fetchOSRMRoute(
                  { lat: driverLat, lon: driverLng },
                  { lat: custLat, lon: custLng }
                );
                let line = routeLines.current.get(`${orderId}`);

                if (routeSummary && routeSummary.coordinates.length > 0) {
                  if (!line) {
                    const newLine = L.polyline(routeSummary.coordinates, {
                      color,
                      weight: 3,
                      opacity: 0.8,
                    });
                    newLine.addTo(mapRef.current!);
                    routeLines.current.set(`${orderId}`, newLine);
                  } else {
                    line.setLatLngs(routeSummary.coordinates);
                    line.setStyle({ color, weight: 3, opacity: 0.8, dashArray: undefined });
                  }
                } else {
                  if (!line) {
                    const newLine = L.polyline(
                      [
                        [driverLat, driverLng],
                        [custLat, custLng],
                      ],
                      { color, weight: 2, opacity: 0.7, dashArray: "8 6" }
                    );
                    newLine.addTo(mapRef.current!);
                    routeLines.current.set(`${orderId}`, newLine);
                  } else {
                    line.setLatLngs([
                      [driverLat, driverLng],
                      [custLat, custLng],
                    ]);
                    line.setStyle({ color, weight: 2, opacity: 0.7, dashArray: "8 6" });
                  }
                }
                debounceTimers.current.delete(debounceKey);
              }, 1400)
            );
          });
        } else {
          const existingMarker = driverMarkers.current.get(driverName);
          if (existingMarker) {
            cluster.removeLayer(existingMarker);
            driverMarkers.current.delete(driverName);
            orders.forEach((order) => {
              const line = routeLines.current.get(`${order.id}`);
              if (line) {
                line.remove();
                routeLines.current.delete(`${order.id}`);
              }
            });
          }
        }
      });

      driverMarkers.current.forEach((marker, driverName) => {
        if (!currentDriverKeys.has(driverName)) {
          cluster.removeLayer(marker);
          driverMarkers.current.delete(driverName);
          const orders = driverGroups.get(driverName);
          if (orders) {
            orders.forEach((order) => {
              const line = routeLines.current.get(`${order.id}`);
              if (line) {
                line.remove();
                routeLines.current.delete(`${order.id}`);
              }
            });
          }
        }
      });
    }

    if (!initialFitDone.current) {
      setTimeout(() => {
        const bounds = L.latLngBounds([]);
        customerMarkers.current.forEach(m => bounds.extend(m.getLatLng()));
        driverMarkers.current.forEach(m => bounds.extend(m.getLatLng()));
        if (companyMarkerRef.current) bounds.extend(companyMarkerRef.current.getLatLng());
        if (deliveryMarkerRef.current) bounds.extend(deliveryMarkerRef.current.getLatLng());
        if (pickupMarkerRef.current) bounds.extend(pickupMarkerRef.current.getLatLng());
        if (bounds.isValid() && mapRef.current) {
          mapRef.current.fitBounds(bounds, {
            padding: [60, 60],
            maxZoom: 15,
            animate: false,
          });
        }
        initialFitDone.current = true;
      }, 500);
    }

    if (followDriver && activeOrderId) {
      const order = liveDeliveries.find(o => o.id === activeOrderId);
      if (order?.delivery.current_lat && order.delivery.current_lng) {
        mapRef.current?.panTo(
          [order.delivery.current_lat, order.delivery.current_lng],
          { animate: true }
        );
      }
    }
  }, [
    customerGroups, driverGroups, driverColorMap, liveDeliveries,
    followDriver, activeOrderId, mode, normalizedOrder,
    filteredAvailableDrivers, pendingDriverId, selectedDriverId,
    fetchOSRMRoute, routeDataByDriver, pickupCustomerRoute,
    showCompanyMarker, showDeliveryMarker, showCustomerMarker,
  ]);

  useEffect(() => {
    if (!activeOrderId || !mapRef.current) return;
    const order = liveDeliveries.find(o => o.id === activeOrderId);
    if (!order) return;

    const dest = getOrderDestination(order);
    const targetLat = order.delivery.current_lat ?? dest.lat;
    const targetLng = order.delivery.current_lng ?? dest.lon;
    if (targetLat && targetLng && isValidCoordinate(targetLat, targetLng)) {
      mapRef.current.flyTo([targetLat, targetLng], 15, {
        animate: true,
        duration: 1.2,
      });
    }
  }, [activeOrderId, liveDeliveries]);

  useEffect(() => {
    if (mapRef.current) {
      setTimeout(() => mapRef.current?.invalidateSize(), 350);
    }
  }, [isSidebarOpen]);

  const fitAllMarkers = useCallback(() => {
    if (!mapRef.current) return;
    const L = (window as any).L;
    const bounds = L.latLngBounds([]);
    customerMarkers.current.forEach(m => bounds.extend(m.getLatLng()));
    driverMarkers.current.forEach(m => bounds.extend(m.getLatLng()));
    if (companyMarkerRef.current) bounds.extend(companyMarkerRef.current.getLatLng());
    if (deliveryMarkerRef.current) bounds.extend(deliveryMarkerRef.current.getLatLng());
    if (pickupMarkerRef.current) bounds.extend(pickupMarkerRef.current.getLatLng());
    if (bounds.isValid()) {
      mapRef.current.fitBounds(bounds, { padding: [60, 60], maxZoom: 15, animate: true });
    }
  }, []);

  const toggleFollow = useCallback(() => {
    setFollowDriver(prev => !prev);
  }, []);

  const handleDriverMarkerClick = (driverId: number) => {
    const driver = enhancedDrivers.find(d => d.id === driverId);
    if (!driver?.isLive) {
      showToast("error", t("deliveryMap.errors.driverNotLive"));
      return;
    }

    if (driver.is_in_addis_ababa === false) {
      showToast(
        "error",
        t("deliveryMap.errors.driverOutsideAddisToast", { name: driver.name }),
      );
      return;
    }

    setPendingDriverId(driverId);
    setShowConfirmPanel(true);

    if (driver && mapRef.current && driver.current_lat != null && driver.current_lng != null) {
      mapRef.current.flyTo([driver.current_lat, driver.current_lng], 15, {
        animate: true,
        duration: 1,
      });
    }
  };

  const handleConfirmAssignment = async () => {
    if (!pendingDriverId || !onDriverSelect || !normalizedOrder) return;

    if (!normalizedOrder.canAssign) {
      showToast(
        "error",
        normalizedOrder.assignmentBlockedReason || t("deliveryMap.errors.assignFailed"),
      );
      return;
    }

    const driver = enhancedDrivers.find(d => d.id === pendingDriverId);
    if (!driver) {
      showToast("error", t("deliveryMap.errors.driverNotFound"));
      return;
    }

    if (!driver.isLive) {
      showToast("error", t("deliveryMap.errors.driverNotLive"));
      return;
    }

    if (driver.is_in_addis_ababa === false) {
      showToast(
        "error",
        t("deliveryMap.errors.driverOutsideAddisToast", { name: driver.name }),
      );
      return;
    }

    setIsAssigning(true);
    try {
      await onDriverSelect(pendingDriverId);
      setSelectedDriverId(pendingDriverId);
      setShowConfirmPanel(false);
      setPendingDriverId(null);
      showToast("success", t("deliveryMap.errors.assignSuccess"));

      if (onAssignmentComplete) {
        onAssignmentComplete();
      }
    } catch (err) {
      showToast("error", t("deliveryMap.errors.assignFailedGeneric"));
    } finally {
      setIsAssigning(false);
    }
  };

  const handleCancelSelection = () => {
    setPendingDriverId(null);
    setShowConfirmPanel(false);
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showConfirmPanel) {
          handleCancelSelection();
        } else if (isSidebarOpen && window.innerWidth < 1024) {
          toggleSidebar();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isSidebarOpen, toggleSidebar, onClose, showConfirmPanel]);

  useEffect(() => {
    return () => {
      debounceTimers.current.forEach(timer => clearTimeout(timer));
      debounceTimers.current.clear();
      pendingRequests.current.clear();
      routeCache.current.clear();
      if (companyMarkerRef.current) {
        companyMarkerRef.current.remove();
        companyMarkerRef.current = null;
      }
      if (deliveryMarkerRef.current) {
        deliveryMarkerRef.current.remove();
        deliveryMarkerRef.current = null;
      }
      if (tileLayerRef.current) {
        tileLayerRef.current = null;
      }
    };
  }, []);

const renderDriverSelectionSidebar = () => {
  if (!normalizedOrder) return null;

  const bestDriver =
    filteredAvailableDrivers.find(
      (driver) => driver.is_nearest && driver.isLive === true && driver.is_in_addis_ababa !== false,
    ) ||
    filteredAvailableDrivers.find(
      (driver) =>
        driver.isLive === true &&
        driver.current_lat != null &&
        driver.current_lng != null &&
        driver.is_in_addis_ababa !== false,
    ) ||
    null;
  const liveDriverCount = filteredAvailableDrivers.filter(
    (driver) =>
      driver.isLive === true &&
      driver.current_lat != null &&
      driver.current_lng != null &&
      driver.is_in_addis_ababa !== false,
  ).length;
  const outOfBoundsCount = filteredAvailableDrivers.filter(
    (driver) => driver.is_in_addis_ababa === false,
  ).length;
  const viewOnlyDriverCount = filteredAvailableDrivers.length - liveDriverCount;

  const compactDistance = (value: number | null | undefined) =>
    value == null ? "—" : formatDistance(value);
  const compactDuration = (value: number | null | undefined) =>
    value == null ? "—" : formatDuration(value);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-[#6750A4] text-white">
      <div className="shrink-0 border-b border-white/10 px-3 py-3 lg:px-3.5">
        <div className="flex items-center gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-[9px] font-extrabold uppercase tracking-[0.16em] text-white/55">
                {t("deliveryMap.selection.dispatchAssignment")}
              </p>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[8px] font-extrabold ${
                  normalizedOrder.canAssign ? "bg-white/15 text-white" : "bg-rose-500/25 text-rose-100"
                }`}
              >
                {normalizedOrder.canAssign
                  ? t("deliveryMap.selection.ready")
                  : t("deliveryMap.selection.blocked")}
              </span>
            </div>
            <div className="mt-0.5 flex min-w-0 items-center gap-2">
              <h3 className="truncate text-sm font-bold text-white">
                {t("deliveryMap.selection.orderLabel", { id: normalizedOrder.id })}
              </h3>
              <span className="truncate text-[10px] text-white/65">· {normalizedOrder.customerName}</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <div className="hidden items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2 py-1 text-[9px] font-semibold text-white/85 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {t("deliveryMap.popup.live")}
            </div>
            <button
              type="button"
              onClick={toggleSidebar}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white"
              aria-label={t("deliveryMap.selection.collapseSidebarAria")}
              title={t("deliveryMap.selection.collapseSidebarTitle")}
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-2 overflow-hidden rounded-xl border border-white/15 bg-black/10">
          <button
            type="button"
            onClick={() => setIsOrderRouteExpanded((expanded) => !expanded)}
            className="flex w-full items-center gap-2 px-2.5 py-2 text-left transition hover:bg-white/[0.05]"
            aria-expanded={isOrderRouteExpanded}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/80">
              <Package className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <p className="shrink-0 text-[8px] font-extrabold uppercase tracking-[0.11em] text-white/45">
                  {t("deliveryMap.selection.orderRoute")}
                </p>
                {bestDriver && (
                  <span className="truncate rounded-full bg-emerald-400/15 px-1.5 py-0.5 text-[8px] font-bold text-emerald-100">
                    {bestDriver.name}
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-[10px] font-semibold text-white/90">
                {t("deliveryMap.selection.pickupToDropoff")}
              </p>
            </div>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 text-white/55 transition-transform ${
                isOrderRouteExpanded ? "rotate-180" : ""
              }`}
            />
          </button>

          {isOrderRouteExpanded && (
            <div className="space-y-1.5 border-t border-white/10 px-2.5 py-2 text-[10px]">
              <div className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-white/10 text-white/75">
                  <Store className="h-3 w-3" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[8px] font-extrabold uppercase tracking-wider text-white/45">
                    {t("deliveryMap.selection.pickupLabel")}
                  </p>
                  <p className="truncate text-white/85">{normalizedOrder.pickupName}</p>
                  {normalizedOrder.companyAddress && (
                    <p className="truncate text-white/55">{normalizedOrder.companyAddress}</p>
                  )}
                </div>
              </div>
              <div className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-white/10 text-white/75">
                  <MapPin className="h-3 w-3" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[8px] font-extrabold uppercase tracking-wider text-white/45">
                    {t("deliveryMap.selection.dropoffLabel")}
                  </p>
                  <p className="truncate text-white/85">{normalizedOrder.customerName}</p>
                  <p className="truncate text-white/55">{normalizedOrder.address}</p>
                  {normalizedOrder.customerPhone && (
                    <p className="text-white/55">{normalizedOrder.customerPhone}</p>
                  )}
                </div>
              </div>
              {pickupCustomerRoute && (
                <div className="flex items-center gap-2 rounded-lg bg-white/5 px-2 py-1.5">
                  <Navigation2 className="h-3 w-3 text-white/70" />
                  <span className="font-semibold text-white/90">
                    {compactDistance(pickupCustomerRoute.distanceKm)}
                  </span>
                  <span className="text-white/55">·</span>
                  <span className="text-white/70">
                    {compactDuration(pickupCustomerRoute.durationMinutes)}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Driver list toolbar */}
      <div className="shrink-0 space-y-2 border-b border-white/10 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-white/55">
            <Users className="h-3 w-3" />
            <span>{t("deliveryMap.selection.availableDriversTitle")}</span>
            <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] text-white/85">
              {filteredAvailableDrivers.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsDriverToolsExpanded((v) => !v)}
              className="rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[9px] font-semibold text-white/75 hover:bg-white/10"
            >
              {t("deliveryMap.sidebar.filters")}
            </button>
            <button
              type="button"
              onClick={fitAllMarkers}
              title={t("deliveryMap.actions.fitAll")}
              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-white/5 text-white/75 hover:bg-white/10"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/45" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t("deliveryMap.sidebar.searchDrivers")}
            className="w-full rounded-lg border border-white/15 bg-white/10 py-1.5 pl-7 pr-2 text-[11px] text-white placeholder:text-white/40 focus:outline-none focus:ring-1 focus:ring-white/30"
          />
        </div>

        {isDriverToolsExpanded && (
          <div className="space-y-2 rounded-lg bg-white/5 p-2">
            <div className="grid grid-cols-3 gap-1">
              {(["all", "in_house", "third_party"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setDriverFilter(f)}
                  className={`rounded-md px-1.5 py-1 text-[9px] font-bold ${
                    driverFilter === f
                      ? "bg-white text-[#6750A4]"
                      : "bg-white/10 text-white/70 hover:bg-white/15"
                  }`}
                >
                  {f === "all"
                    ? t("deliveryMap.sidebar.filterAll")
                    : f === "in_house"
                      ? t("deliveryMap.sidebar.filterInHouse")
                      : t("deliveryMap.sidebar.filterThirdParty")}
                </button>
              ))}
            </div>
            <select
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value as SortOption)}
              className="w-full rounded-md border border-white/15 bg-white/10 px-2 py-1 text-[10px] text-white"
            >
              <option value="recommended">{t("deliveryMap.sort.recommended")}</option>
              <option value="nearest_pickup">{t("deliveryMap.sort.nearestPickup")}</option>
              <option value="fastest_eta">{t("deliveryMap.sort.fastestEta")}</option>
              <option value="highest_rated">{t("deliveryMap.sort.highestRated")}</option>
            </select>
          </div>
        )}

        {outOfBoundsCount > 0 && (
          <div className="flex items-start gap-1.5 rounded-lg border border-rose-300/30 bg-rose-500/15 px-2 py-1.5 text-[10px] text-rose-100">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
            <span>
              {t("deliveryMap.selection.outsideAddisBanner", { count: outOfBoundsCount })}
            </span>
          </div>
        )}
      </div>

      {/* Driver list */}
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-2 py-2">
        {loadingDrivers ? (
          <div className="flex items-center justify-center gap-2 py-6 text-white/70">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-[11px]">{t("deliveryMap.sidebar.loadingDrivers")}</span>
          </div>
        ) : filteredAvailableDrivers.length === 0 ? (
          <div className="rounded-lg bg-white/5 px-3 py-4 text-center text-[11px] text-white/65">
            {t("deliveryMap.sidebar.noMatchingDrivers")}
          </div>
        ) : (
          filteredAvailableDrivers.map((driver, index) => {
            const color = getDriverColor(index);
            const isSelected =
              pendingDriverId === driver.id || selectedDriverId === driver.id;
            const isOut = driver.is_in_addis_ababa === false;
            const isLive = driver.isLive === true;
            const canPick = isLive && normalizedOrder.canAssign && !isOut;

            return (
              <button
                key={driver.id}
                type="button"
                onClick={() => handleDriverMarkerClick(driver.id)}
                disabled={!canPick}
                className={`w-full rounded-lg border px-2.5 py-2 text-left transition ${
                  isSelected
                    ? "border-white/60 bg-white/20"
                    : "border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10"
                } ${!canPick ? "cursor-not-allowed opacity-55" : ""}`}
              >
                <div className="flex items-center gap-2">
                  {driver.profile_image ? (
                    <img
                      src={driver.profile_image}
                      alt={driver.name}
                      className="h-8 w-8 rounded-lg border border-white/20 object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[11px] font-extrabold"
                      style={{
                        backgroundColor: `${color}33`,
                        border: `1px solid ${color}`,
                      }}
                    >
                      {getInitials(driver.name)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[12px] font-bold text-white">
                        {driver.name}
                      </span>
                      {driver.is_nearest && isLive && !isOut && (
                        <span className="rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-[8px] font-extrabold text-emerald-100">
                          {t("deliveryMap.selection.bestBadge")}
                        </span>
                      )}
                      {isOut && (
                        <span className="rounded-full bg-rose-400/25 px-1.5 py-0.5 text-[8px] font-extrabold text-rose-50">
                          {t("deliveryMap.popup.markerOutside")}
                        </span>
                      )}
                      {!isLive && (
                        <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[8px] font-extrabold text-white/70">
                          {t("deliveryMap.selection.viewOnly")}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[9px] text-white/60">
                      <span>{getVehicleName(driver.vehicle_type)}</span>
                      {driver.average_rating != null && (
                        <>
                          <span>·</span>
                          <span className="flex items-center gap-0.5">
                            <Star className="h-2.5 w-2.5 fill-amber-300 text-amber-300" />
                            {Number(driver.average_rating).toFixed(1)}
                          </span>
                        </>
                      )}
                      {driver.is_in_house === false && driver.company_name && (
                        <>
                          <span>·</span>
                          <span className="truncate">{driver.company_name}</span>
                        </>
                      )}
                    </div>
                    {isLive && !isOut && (
                      <div className="mt-1 flex items-center gap-2 text-[9px] text-white/70">
                        <span>
                          {t("deliveryMap.selection.toPickupLabel")}{" "}
                          {compactDistance(
                            driver.road_distance_to_pickup ?? driver.distance_to_pickup,
                          )}
                        </span>
                        <span className="text-white/40">·</span>
                        <span>{compactDuration(driver.road_eta_to_pickup)}</span>
                      </div>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Confirm assignment */}
      {showConfirmPanel && pendingDriverId && (
        <div className="shrink-0 space-y-2 border-t border-white/10 bg-black/25 px-3 py-2.5">
          <div className="flex items-center gap-2 text-[11px] text-white/85">
            <Check className="h-3.5 w-3.5 text-emerald-300" />
            <span className="truncate">
              {t("deliveryMap.actions.assignPrompt", {
                name:
                  enhancedDrivers.find((d) => d.id === pendingDriverId)?.name ??
                  t("deliveryMap.selection.driverFallback"),
              })}
            </span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleCancelSelection}
              disabled={isAssigning}
              className="flex-1 rounded-lg border border-white/20 bg-white/5 px-2 py-1.5 text-[11px] font-semibold text-white/85 hover:bg-white/10 disabled:opacity-50"
            >
              {t("deliveryMap.actions.cancel")}
            </button>
            <button
              type="button"
              onClick={handleConfirmAssignment}
              disabled={isAssigning}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-2 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
            >
              {isAssigning ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Check className="h-3 w-3" />
              )}
              {isAssigning
                ? t("deliveryMap.actions.assigning")
                : t("deliveryMap.selection.confirm")}
            </button>
          </div>
        </div>
      )}

      {/* Footer */}
      {!showConfirmPanel && (
        <div className="flex shrink-0 items-center justify-between border-t border-white/10 px-3 py-2 text-[10px] text-white/65">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {t("deliveryMap.sidebar.liveCount", { count: liveDriverCount })}
            </span>
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-white/40" />
              {t("deliveryMap.sidebar.viewOnlyCount", { count: viewOnlyDriverCount })}
            </span>
          </div>
          <button
            type="button"
            onClick={fitAllMarkers}
            className="rounded-md bg-white/10 px-2 py-1 text-[9px] font-semibold text-white/85 hover:bg-white/15"
          >
            {t("deliveryMap.actions.fitMap")}
          </button>
        </div>
      )}

      {/* NEW: bottom-right collapse button */}
      <button
        type="button"
        onClick={toggleSidebar}
        className="absolute bottom-3 right-3 z-30 flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-white/15 text-white shadow-lg backdrop-blur transition hover:bg-white/25 hover:text-white"
        aria-label={t("deliveryMap.selection.collapseSidebarAria")}
        title={t("deliveryMap.selection.collapseSidebarTitle")}
      >
        <PanelLeftClose className="h-4 w-4" />
      </button>
    </div>
  );
};

// ── Tracking mode sidebar ─────────────────────────────────────────

const renderTrackingSidebar = () => {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-gradient-to-b from-[#6750A4] to-[#514087] text-white">

      {/* HEADER */}
      <div className="shrink-0 border-b border-white/10 px-3 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-white/55">
              {t("deliveryMap.header.title")}
            </p>
            <h3 className="mt-0.5 truncate text-sm font-bold text-white">
              {t("deliveryMap.tracking.deliveriesTitle")}
            </h3>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1.5 text-[9px] font-bold text-emerald-100">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            {t("deliveryMap.popup.live")}
          </div>
        </div>

        {/* STATISTICS */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-white/10 bg-white/10 px-2 py-2 text-center transition hover:bg-white/15">
            <div className="text-[9px] font-medium text-white/60">
              {t("deliveryMap.stats.live")}
            </div>
            <div className="mt-0.5 text-base font-extrabold text-white">
              {stats.liveVehicles}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/10 px-2 py-2 text-center transition hover:bg-white/15">
            <div className="text-[9px] font-medium text-white/60">
              {t("deliveryMap.stats.today")}
            </div>
            <div className="mt-0.5 text-base font-extrabold text-white">
              {stats.deliveriesToday}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/10 px-2 py-2 text-center transition hover:bg-white/15">
            <div className="text-[9px] font-medium text-white/60">
              {t("deliveryMap.stats.onTime")}
            </div>
            <div className="mt-0.5 text-base font-extrabold text-white">
              {stats.onTimeDelivery}%
            </div>
          </div>
        </div>
      </div>

      {/* DRIVER FILTERS */}
      <div className="shrink-0 border-b border-white/10 px-3 py-2.5">
        <div className="flex gap-1.5 rounded-lg bg-black/10 p-1">
          {(["all", "in_house", "third_party"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setDriverFilter(f)}
              className={`flex-1 rounded-md px-1.5 py-2 text-[9px] font-bold transition-all duration-200 ${
                driverFilter === f
                  ? "bg-white text-[#6750A4] shadow-sm"
                  : "text-white/70 hover:bg-white/10 hover:text-white"
              }`}
            >
              {f === "all"
                ? t("deliveryMap.sidebar.filterAll")
                : f === "in_house"
                  ? t("deliveryMap.sidebar.filterInHouse")
                  : t("deliveryMap.sidebar.filterThirdParty")}
            </button>
          ))}
        </div>
      </div>

      {/* DRIVER LIST */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-2.5 py-3 [scrollbar-color:rgba(255,255,255,0.2)_transparent] [scrollbar-width:thin]">
        {driverGroups.size === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/5 px-3 py-8 text-center">
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-white/10">
              <span className="h-2 w-2 rounded-full bg-white/40" />
            </div>
            <p className="text-[11px] font-semibold text-white/80">
              {t("deliveryMap.empty.noLiveDeliveries")}
            </p>
            <p className="mt-1 text-[9px] text-white/50">
              {t("deliveryMap.tracking.activeDriversAppearHere")}
            </p>
          </div>
        ) : (
          Array.from(driverGroups.entries()).map(([driverName, orders]) => {
            const color = driverColorMap.get(driverName)!;
            const first = orders[0];
            const isSelected = orders.some(
              (o) => o.id === activeOrderId
            );

            return (
              <button
                key={driverName}
                type="button"
                onClick={() => setActiveOrderId(first.id)}
                className={`group w-full rounded-xl border px-3 py-2.5 text-left transition-all duration-200 ${
                  isSelected
                    ? "border-white/50 bg-white/20 shadow-sm"
                    : "border-white/10 bg-white/[0.06] hover:border-white/25 hover:bg-white/10"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/10"
                    style={{ backgroundColor: color }}
                  />

                  <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-white">
                    {driverName}
                  </span>

                  <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-white/15 px-1.5 text-[9px] font-extrabold text-white">
                    {orders.length}
                  </span>
                </div>

                {first.delivery.delivery_person_phone && (
                  <div className="mt-2 flex items-center gap-1.5 pl-4 text-[10px] text-white/60">
                    <span className="truncate">
                      {first.delivery.delivery_person_phone}
                    </span>
                  </div>
                )}

                {isSelected && (
                  <div className="mt-2 flex items-center gap-1.5 border-t border-white/10 pt-2 text-[9px] font-semibold text-white/80">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {t("deliveryMap.tracking.currentlySelected")}
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* FOOTER */}
      <div className="shrink-0 border-t border-white/10 bg-black/10 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 text-[9px] font-medium text-white/65">
            <span className="whitespace-nowrap">
              {t("deliveryMap.tracking.inHouseCount", { count: stats.inHouseCount })}
            </span>
            <span className="text-white/30">·</span>
            <span className="whitespace-nowrap">
              {t("deliveryMap.tracking.thirdPartyCount", { count: stats.thirdPartyCount })}
            </span>
          </div>

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-[9px] font-bold text-white/90 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${
                isFetching ? "animate-spin" : ""
              }`}
            />
            {t("deliveryMap.actions.refresh")}
          </button>
        </div>
      </div>

      {/* FLOATING COLLAPSE BUTTON - BOTTOM RIGHT */}
      <button
        type="button"
        onClick={toggleSidebar}
        aria-label={t("deliveryMap.selection.collapseSidebarAria")}
        title={t("deliveryMap.selection.collapseSidebarTitle")}
        className="
          absolute bottom-[58px] right-3 z-50
          flex h-9 w-9 items-center justify-center
          rounded-xl border border-white/25
          bg-white text-[#6750A4]
          shadow-lg shadow-black/25
          transition-all duration-200
          hover:scale-105 hover:bg-white/90
          active:scale-95
          focus:outline-none focus:ring-2
          focus:ring-white/70 focus:ring-offset-2
          focus:ring-offset-[#514087]
        "
      >
        <PanelLeftClose className="h-[17px] w-[17px]" />
      </button>

    </div>
  );
};

// ── Main render ────────────────────────────────────────────────────
return createPortal(
  <div className="fixed inset-0 z-[9999] flex bg-black/60">
    {/* Sidebar */}
    <aside
      className={`${
        isSidebarOpen ? "w-full max-w-md lg:w-[320px]" : "w-0"
      } flex min-h-0 flex-col overflow-hidden bg-[#6750A4] shadow-2xl transition-all duration-300`}
    >
      {isSidebarOpen &&
        (mode === "driver_selection"
          ? renderDriverSelectionSidebar()
          : renderTrackingSidebar())}
    </aside>

    {/* Map */}
    <div className="relative flex-1">
      <div ref={containerRef} className="absolute inset-0" />

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] flex items-start justify-between gap-3 p-3">
        <div className="pointer-events-auto flex items-center gap-2">
          {!isSidebarOpen && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="fixed bottom-4 left-4 z-[9999] flex h-11 w-11 items-center justify-center rounded-xl bg-[#6750A4] text-white shadow-xl border border-white/20 transition hover:bg-[#5a4493]"
              aria-label={t("deliveryMap.selection.expandSidebarAria")}
              title={t("deliveryMap.selection.expandSidebarTitle")}
            >
              <PanelLeftOpen className="h-5 w-5" />
            </button>
          )}
          <div className="rounded-lg bg-white px-3 py-1.5 shadow-lg">
            <div className="flex items-center gap-2">
              <Navigation className="h-4 w-4 text-[#6750A4]" />
              <span className="text-sm font-bold text-gray-900">
                {mode === "driver_selection"
                  ? t("deliveryMap.header.dispatchDriver")
                  : t("deliveryMap.header.title")}
              </span>
            </div>
            {lastUpdated && (
              <div className="mt-0.5 text-[10px] text-gray-500">
                {t("deliveryMap.header.updatedAt", {
                  time: lastUpdated.toLocaleTimeString(),
                })}
              </div>
            )}
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMapStyle((s) => (s === "street" ? "satellite" : "street"))}
            title={t("deliveryMap.controls.toggleMapStyle")}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-white px-2.5 shadow-lg hover:bg-gray-50"
          >
            {mapStyle === "street" ? (
              <Satellite className="h-4 w-4 text-gray-700" />
            ) : (
              <MapIcon className="h-4 w-4 text-gray-700" />
            )}
            <span className="hidden text-xs font-semibold text-gray-700 sm:inline">
              {mapStyle === "street"
                ? t("deliveryMap.actions.mapSatellite")
                : t("deliveryMap.actions.mapStreet")}
            </span>
          </button>

          <button
            type="button"
            onClick={fitAllMarkers}
            title={t("deliveryMap.actions.fitAll")}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white shadow-lg hover:bg-gray-50"
          >
            <Maximize2 className="h-4 w-4 text-gray-700" />
          </button>

          <button
            type="button"
            onClick={toggleFollow}
            title={t("deliveryMap.actions.followDriver")}
            className={`flex h-9 items-center gap-1.5 rounded-lg px-2.5 shadow-lg transition ${
              followDriver
                ? "bg-[#6750A4] text-white hover:bg-[#5A4494]"
                : "bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            <Navigation2 className="h-4 w-4" />
            <span className="hidden text-xs font-semibold sm:inline">
              {followDriver
                ? t("deliveryMap.actions.following")
                : t("deliveryMap.actions.followDriver")}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            title={t("deliveryMap.actions.close")}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white shadow-lg hover:bg-red-50"
          >
            <X className="h-4 w-4 text-gray-700" />
          </button>
        </div>
      </div>

      {/* Loading overlay */}
      {loading && (
        <div className="absolute inset-0 z-[500] flex items-center justify-center bg-white/70 backdrop-blur-sm">
          <div className="flex items-center gap-2 rounded-lg bg-white px-4 py-3 shadow-lg">
            <Loader2 className="h-5 w-5 animate-spin text-[#6750A4]" />
            <span className="text-sm font-semibold text-gray-800">
              {t("deliveryMap.overlay.loadingDeliveries")}
            </span>
          </div>
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <div className="absolute inset-x-0 top-24 z-[500] mx-auto max-w-md px-4">
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 shadow-lg">
            <AlertTriangle className="mt-0.5 h-4 w-4 text-red-600" />
            <div className="flex-1 text-xs text-red-800">
              <div className="font-bold">{t("deliveryMap.errors.ordersLoadFailed")}</div>
              <div className="mt-0.5 text-red-700">{error}</div>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="rounded-md bg-red-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-red-700"
            >
              {t("deliveryMap.actions.retry")}
            </button>
          </div>
        </div>
      )}
    </div>
  </div>,
  document.body,
);
}