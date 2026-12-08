import {
  X,
  Loader2,
  UserPlus,
  Shield,
  Phone,
  Mail,
  Lock,
  User,
  AtSign,
  AlertCircle,
  Eye,
  EyeOff,
  Info,
  Truck,
  Users,
} from "lucide-react";
import { useMemo, useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { CustomSelect } from "../../ui/CustomSelect";

const VEHICLE_CHOICES = [
  { value: "motorcycle", labelKey: "vehicles.motorcycle" },
  { value: "car", labelKey: "vehicles.car" },
  { value: "bicycle", labelKey: "vehicles.bicycle" },
  { value: "van", labelKey: "vehicles.van" },
  { value: "foot", labelKey: "vehicles.foot" },
] as const;

export type VehicleType = (typeof VEHICLE_CHOICES)[number]["value"];

interface CreateCompanyUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  loading: boolean;
  onSubmit: (data: {
    first_name: string;
    last_name: string;
    email: string;
    phone_number: string;
    username: string;
    password: string;
    role: "admin" | "staff" | "viewer" | "delivery";
    vehicle_type?: VehicleType;
  }) => void;
  serverErrors?: Record<string, string | string[]>;
  hideRoleSelector?: boolean;
  isStaffLimitReached?: boolean;
}

type FormErrors = {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone_number?: string;
  username?: string;
  password?: string;
  confirm_password?: string;
  vehicle_type?: string;
};

export function CreateCompanyUserModal({
  isOpen,
  onClose,
  loading,
  onSubmit,
  serverErrors,
  hideRoleSelector = false,
  isStaffLimitReached = false,
}: CreateCompanyUserModalProps) {
  const { t } = useTranslation("companyUsers");

  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    email: "",
    username: "",
    phone_number: "",
    password: "",
    confirm_password: "",
    role: "staff" as "admin" | "staff" | "viewer" | "delivery",
    vehicle_type: "" as VehicleType | "",
      plate_number: "",
  insurance: "",
  licence: "",
  fayda: "",
  third_party: "",
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const phoneRegex = /^(\+251|0)(9|7)\d{8}$/;
  const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;

  useEffect(() => {
    if (isOpen && isStaffLimitReached && formData.role !== "delivery") {
      setFormData((prev) => ({ ...prev, role: "delivery" }));
    }
  }, [isOpen, isStaffLimitReached, formData.role]);

  useEffect(() => {
    if (formData.role !== "delivery" && (formData.vehicle_type || formData.plate_number || formData.insurance || formData.licence || formData.fayda || formData.third_party)) {
      setFormData((prev) => ({
        ...prev,
        vehicle_type: "",
        plate_number: "",
        insurance: "",
        licence: "",
        fayda: "",
        third_party: "",
      }));
      setErrors((prev) => ({ ...prev, vehicle_type: undefined }));
    }
  }, [formData.role, formData.vehicle_type, formData.plate_number, formData.insurance, formData.licence, formData.fayda, formData.third_party]);

  const normalizedServerErrors = useMemo(() => {
    const map: Record<string, string> = {};
    if (!serverErrors) return map;
    Object.entries(serverErrors).forEach(([key, value]) => {
      const msg = Array.isArray(value) ? value[0] : value;
      if (msg) map[key] = String(msg);
    });
    return map;
  }, [serverErrors]);

  const generalServerError =
    normalizedServerErrors["non_field_errors"] ||
    normalizedServerErrors["detail"] ||
    normalizedServerErrors["__all__"];

  const getFieldError = (field: keyof FormErrors): string | undefined => {
    if (normalizedServerErrors[field]) return normalizedServerErrors[field];
    return errors[field];
  };

  const validate = () => {
    const newErrors: FormErrors = {};

    if (!formData.first_name.trim()) {
      newErrors.first_name = t("createModal.errors.firstNameRequired");
    } else if (formData.first_name.trim().length < 2) {
      newErrors.first_name = t("createModal.errors.firstNameMin");
    }

    if (!formData.last_name.trim()) {
      newErrors.last_name = t("createModal.errors.lastNameRequired");
    } else if (formData.last_name.trim().length < 2) {
      newErrors.last_name = t("createModal.errors.lastNameMin");
    }

    if (!formData.username.trim()) {
      newErrors.username = t("createModal.errors.usernameRequired");
    } else if (!usernameRegex.test(formData.username)) {
      newErrors.username = t("createModal.errors.usernameFormat");
    }

    if (!formData.email.trim()) {
      newErrors.email = t("createModal.errors.emailRequired");
    } else if (!emailRegex.test(formData.email)) {
      newErrors.email = t("createModal.errors.emailInvalid");
    }

    if (!formData.phone_number.trim()) {
      newErrors.phone_number = t("createModal.errors.phoneRequired");
    } else if (!phoneRegex.test(formData.phone_number)) {
      newErrors.phone_number = t("createModal.errors.phoneInvalid");
    }

    if (!formData.password) {
      newErrors.password = t("createModal.errors.passwordRequired");
    } else if (formData.password.length < 8) {
      newErrors.password = t("createModal.errors.passwordMin");
    } else if (
      !/[A-Z]/.test(formData.password) ||
      !/[0-9]/.test(formData.password) ||
      !/[^A-Za-z0-9]/.test(formData.password)
    ) {
      newErrors.password = t("createModal.errors.passwordComplexity");
    }

    if (!formData.confirm_password) {
      newErrors.confirm_password = t(
        "createModal.errors.confirmPasswordRequired",
      );
    } else if (formData.confirm_password !== formData.password) {
      newErrors.confirm_password = t(
        "createModal.errors.confirmPasswordMismatch",
      );
    }

    if (formData.role === "delivery" && !formData.vehicle_type) {
      newErrors.vehicle_type = t("createModal.errors.vehicleTypeRequired");
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (field: keyof typeof formData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    validate();
  };

  const passwordStrength = useMemo(() => {
    let score = 0;
    if (formData.password.length >= 8) score++;
    if (/[A-Z]/.test(formData.password)) score++;
    if (/[0-9]/.test(formData.password)) score++;
    if (/[^A-Za-z0-9]/.test(formData.password)) score++;
    return score;
  }, [formData.password]);

  const passwordStrengthText = () => {
    if (passwordStrength <= 1) return t("createModal.passwordStrengthWeak");
    if (passwordStrength <= 3) return t("createModal.passwordStrengthMedium");
    return t("createModal.passwordStrengthStrong");
  };

  const handleSubmit = () => {
    const isValid = validate();
    if (!isValid) {
      setTouched({
        first_name: true,
        last_name: true,
        email: true,
        username: true,
        phone_number: true,
        password: true,
        confirm_password: true,
        vehicle_type: true,
      });
      return;
    }

    const payload: {
      first_name: string;
      last_name: string;
      email: string;
      phone_number: string;
      username: string;
      password: string;
      role: "admin" | "staff" | "viewer" | "delivery";
      vehicle_type?: VehicleType;
       plate_number?: string;
  insurance?: string;
  licence?: string;
  fayda?: string;
  third_party?: string;
    } = {
      first_name: formData.first_name,
      last_name: formData.last_name,
      email: formData.email,
      username: formData.username,
      phone_number: formData.phone_number,
      password: formData.password,
      role: formData.role,
    };

    if (formData.role === "delivery") {
      if (formData.vehicle_type) {
        payload.vehicle_type = formData.vehicle_type as VehicleType;
      }
      if (formData.plate_number.trim()) payload.plate_number = formData.plate_number.trim();
      if (formData.insurance.trim()) payload.insurance = formData.insurance.trim();
      if (formData.licence.trim()) payload.licence = formData.licence.trim();
      if (formData.fayda.trim()) payload.fayda = formData.fayda.trim();
      if (formData.third_party.trim()) payload.third_party = formData.third_party.trim();
    }

    onSubmit(payload);
  };

  const inputClass = (field: keyof FormErrors) => {
    const hasError =
      (touched[field] && !!getFieldError(field)) || !!getFieldError(field);
    return `
      w-full pl-8 sm:pl-10 pr-8 sm:pr-12 py-2.5 sm:py-3 text-sm sm:text-base rounded-2xl border bg-white
      outline-none transition-all duration-200
      ${
        hasError
          ? "border-red-300 focus:ring-4 focus:ring-red-100 focus:border-red-500"
          : "border-gray-200 focus:ring-4 focus:ring-secondary/10 focus:border-secondary"
      }
    `;
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 md:p-8"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[95%] sm:max-w-5xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] sm:max-h-[85vh] flex flex-col"
      >
        <div className="sticky top-0 z-30 px-4 sm:px-6 py-4 sm:py-5 border-b border-gray-100 flex items-start justify-between bg-gradient-to-r from-secondary/5 to-indigo-50 backdrop-blur-sm bg-opacity-95">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-secondary">
              {!hideRoleSelector && formData.role === "staff"
                ? t("createModal.createDispatcherTitle")
                : t("createModal.createUserTitle")}
            </h2>
            <p className="text-xs sm:text-sm text-secondary/60 mt-1">
              {!hideRoleSelector && formData.role === "staff"
                ? t("createModal.createDispatcherSubtitle")
                : t("createModal.createUserSubtitle")}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 sm:p-2 rounded-full hover:bg-white/80 transition flex-shrink-0"
            aria-label={t("createModal.closeAria")}
          >
            <X className="h-4 w-4 sm:h-5 sm:w-5 text-secondary/60" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4 sm:space-y-6 flex-1 overflow-y-auto">
          {generalServerError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
              <span>{generalServerError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            <div>
              <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
                {t("createModal.firstNameLabel")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder={t("createModal.firstNamePlaceholder")}
                  value={formData.first_name}
                  onChange={(e) => handleChange("first_name", e.target.value)}
                  onBlur={() => handleBlur("first_name")}
                  className={inputClass("first_name")}
                />
              </div>
              {getFieldError("first_name") && (
                <p className="mt-1.5 text-xs sm:text-sm text-red-500 flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5" />{" "}
                  {getFieldError("first_name")}
                </p>
              )}
            </div>

            <div>
              <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
                {t("createModal.lastNameLabel")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder={t("createModal.lastNamePlaceholder")}
                  value={formData.last_name}
                  onChange={(e) => handleChange("last_name", e.target.value)}
                  onBlur={() => handleBlur("last_name")}
                  className={inputClass("last_name")}
                />
              </div>
              {getFieldError("last_name") && (
                <p className="mt-1.5 text-xs sm:text-sm text-red-500 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5" />{" "}
                  {getFieldError("last_name")}
                </p>
              )}
            </div>

            <div>
              <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
                {t("createModal.usernameLabel")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder={t("createModal.usernamePlaceholder")}
                  value={formData.username}
                  onChange={(e) =>
                    handleChange("username", e.target.value.replace(/\s/g, ""))
                  }
                  onBlur={() => handleBlur("username")}
                  className={inputClass("username")}
                />
              </div>
              {getFieldError("username") && (
                <p className="mt-1.5 text-xs sm:text-sm text-red-500 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5" />{" "}
                  {getFieldError("username")}
                </p>
              )}
            </div>

            <div>
              <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
                {t("createModal.emailLabel")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-gray-400" />
                <input
                  type="email"
                  placeholder={t("createModal.emailPlaceholder")}
                  value={formData.email}
                  onChange={(e) => handleChange("email", e.target.value)}
                  onBlur={() => handleBlur("email")}
                  className={inputClass("email")}
                />
              </div>
              {getFieldError("email") && (
                <p className="mt-1.5 text-xs sm:text-sm text-red-500 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5" />{" "}
                  {getFieldError("email")}
                </p>
              )}
            </div>

            <div>
              <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
                {t("createModal.phoneLabel")}{" "}
                <span className="text-red-500">*</span>
                <span className="text-[10px] sm:text-xs text-gray-400 ml-1">
                  {t("createModal.phoneVendorHint")}
                </span>
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder={t("createModal.phonePlaceholder")}
                  value={formData.phone_number}
                  onChange={(e) => handleChange("phone_number", e.target.value)}
                  onBlur={() => handleBlur("phone_number")}
                  className={inputClass("phone_number")}
                />
                <div
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 cursor-help"
                  title={t("createModal.phoneTooltip")}
                >
                  <Info className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </div>
              </div>
              {getFieldError("phone_number") ? (
                <p className="mt-1.5 text-xs sm:text-sm text-red-500 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5" />{" "}
                  {getFieldError("phone_number")}
                </p>
              ) : (
                <p className="mt-1 text-[10px] sm:text-xs text-gray-400">
                  {t("createModal.phoneExample")}
                </p>
              )}
            </div>

            {!hideRoleSelector && (
              <div>
                <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
                  {t("createModal.roleLabel")}
                </label>
                <div className="relative">
                  <CustomSelect
                    value={formData.role}
                    onChange={(value) => handleChange("role", value)}
                    options={
                      isStaffLimitReached
                        ? [
                            {
                              label: t("roles.delivery"),
                              value: "delivery",
                              icon: (
                                <Truck className="h-4 w-4 text-secondary" />
                              ),
                            },
                          ]
                        : [
                            {
                              label: t("roles.admin"),
                              value: "admin",
                              icon: (
                                <Shield className="h-4 w-4 text-secondary" />
                              ),
                            },
                            {
                              label: t("roles.staff"),
                              value: "staff",
                              icon: (
                                <Users className="h-4 w-4 text-secondary" />
                              ),
                            },
                            {
                              label: t("roles.viewer"),
                              value: "viewer",
                              icon: <Eye className="h-4 w-4 text-secondary" />,
                            },
                            {
                              label: t("roles.delivery"),
                              value: "delivery",
                              icon: (
                                <Truck className="h-4 w-4 text-secondary" />
                              ),
                            },
                          ]
                    }
                    placeholder={t("createModal.rolePlaceholder")}
                    className="w-full"
                  />
                  {isStaffLimitReached && (
                    <p className="mt-1.5 text-[11px] font-medium text-amber-700">
                      {t("page.limitReachedDescription")}
                    </p>
                  )}
                </div>
              </div>
            )}

       {!hideRoleSelector && formData.role === "delivery" && (
  <div className="sm:col-span-2">
    <h3 className="text-sm font-semibold text-gray-800 mb-3">
      {t("createModal.deliveryDetailsTitle")}
    </h3>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
      {/* Vehicle Type - Left */}
      <div>
        <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
          <span className="inline-flex items-center gap-1.5">
            <Truck className="h-3.5 w-3.5" />
            {t("createModal.vehicleTypeLabel")}
            <span className="text-red-500">*</span>
          </span>
        </label>

        <CustomSelect
          value={formData.vehicle_type}
          onChange={(value) => handleChange("vehicle_type", value)}
          options={[
            {
              value: "",
              label: t("createModal.vehicleTypePlaceholder"),
            },
            ...VEHICLE_CHOICES.map((v) => ({
              value: v.value,
              label: t(v.labelKey),
            })),
          ]}
          placeholder={t("createModal.vehicleTypePlaceholder")}
          className={
            getFieldError("vehicle_type") ? "border-red-500" : ""
          }
        />

        {getFieldError("vehicle_type") && (
          <p className="mt-1.5 text-xs text-red-500">
            {getFieldError("vehicle_type")}
          </p>
        )}
      </div>

      {/* Plate Number */}
      <div>
        <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
          {t("createModal.plateNumberLabel")}
        </label>
        <input
          type="text"
          value={formData.plate_number}
          onChange={(e) => handleChange("plate_number", e.target.value)}
          placeholder={t("createModal.plateNumberPlaceholder")}
          className="w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 bg-white outline-none transition-all focus:ring-4 focus:ring-secondary/10 focus:border-secondary"
        />
      </div>

      {/* Insurance */}
      <div>
        <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
          {t("createModal.insuranceLabel")}
        </label>
        <input
          type="text"
          value={formData.insurance}
          onChange={(e) => handleChange("insurance", e.target.value)}
          placeholder={t("createModal.insurancePlaceholder")}
          className="w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 bg-white outline-none transition-all focus:ring-4 focus:ring-secondary/10 focus:border-secondary"
        />
      </div>

      {/* Driving Licence */}
      <div>
        <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
          {t("createModal.licenceLabel")}
        </label>
        <input
          type="text"
          value={formData.licence}
          onChange={(e) => handleChange("licence", e.target.value)}
          placeholder={t("createModal.licencePlaceholder")}
          className="w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 bg-white outline-none transition-all focus:ring-4 focus:ring-secondary/10 focus:border-secondary"
        />
      </div>

      {/* Fayda */}
      <div>
        <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
          {t("createModal.faydaLabel")}
        </label>
        <input
          type="text"
          value={formData.fayda}
          onChange={(e) => handleChange("fayda", e.target.value)}
          placeholder={t("createModal.faydaPlaceholder")}
          className="w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 bg-white outline-none transition-all focus:ring-4 focus:ring-secondary/10 focus:border-secondary"
        />
      </div>

      {/* Third Party - Right */}
      <div>
        <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
          {t("createModal.thirdPartyLabel")}
        </label>
        <input
          type="text"
          value={formData.third_party}
          onChange={(e) => handleChange("third_party", e.target.value)}
          placeholder={t("createModal.thirdPartyPlaceholder")}
          className="w-full px-3 py-2.5 text-sm rounded-xl border border-gray-200 bg-white outline-none transition-all focus:ring-4 focus:ring-secondary/10 focus:border-secondary"
        />
      </div>
    </div>
  </div>
)}
            <div>
              <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
                {t("createModal.passwordLabel")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-gray-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder={t("createModal.passwordPlaceholder")}
                  value={formData.password}
                  onChange={(e) => handleChange("password", e.target.value)}
                  onBlur={() => handleBlur("password")}
                  className={inputClass("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  )}
                </button>
              </div>
              {formData.password && (
                <div className="mt-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] sm:text-xs text-gray-500">
                      {t("createModal.passwordStrengthLabel")}
                    </span>
                    <span
                      className={`text-[10px] sm:text-xs font-medium ${
                        passwordStrength <= 1
                          ? "text-red-500"
                          : passwordStrength <= 3
                            ? "text-yellow-500"
                            : "text-green-600"
                      }`}
                    >
                      {passwordStrengthText()}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4].map((level) => (
                      <div
                        key={level}
                        className={`h-2 flex-1 rounded-full transition ${
                          passwordStrength >= level
                            ? passwordStrength <= 1
                              ? "bg-red-500"
                              : passwordStrength <= 3
                                ? "bg-yellow-500"
                                : "bg-green-500"
                            : "bg-gray-200"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}
              {getFieldError("password") && (
                <p className="mt-1.5 text-xs sm:text-sm text-red-500 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5" />{" "}
                  {getFieldError("password")}
                </p>
              )}
            </div>

            <div>
              <label className="text-xs sm:text-sm font-medium text-gray-700 mb-1.5 block">
                {t("createModal.confirmPasswordLabel")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-gray-400" />
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder={t("createModal.confirmPasswordPlaceholder")}
                  value={formData.confirm_password}
                  onChange={(e) =>
                    handleChange("confirm_password", e.target.value)
                  }
                  onBlur={() => handleBlur("confirm_password")}
                  className={inputClass("confirm_password")}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  )}
                </button>
              </div>
              {getFieldError("confirm_password") && (
                <p className="mt-1.5 text-xs sm:text-sm text-red-500 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5" />{" "}
                  {getFieldError("confirm_password")}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="sticky bottom-0 z-20 mt-auto px-4 sm:px-6 py-4 sm:py-5 border-t border-gray-100 bg-gray-50/95 backdrop-blur-sm flex flex-row justify-end gap-2 sm:gap-3 rounded-b-2xl sm:rounded-b-3xl">
          <button
            onClick={onClose}
            className="flex-1 px-4 sm:px-5 py-2 sm:py-3 rounded-xl border border-gray-200 hover:bg-white transition font-medium text-sm sm:text-base"
          >
            {t("createModal.cancel")}
          </button>
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="flex-1 px-4 sm:px-5 py-2 sm:py-3 rounded-xl bg-secondary hover:bg-secondary/80 text-white transition shadow-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed text-sm sm:text-base"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 animate-spin" />
                {t("actions.creating")}
              </>
            ) : (
              <>
                <UserPlus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                {!hideRoleSelector && formData.role === "staff"
                  ? t("createModal.submitCreateDispatcher")
                  : t("createModal.submitCreateUser")}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default CreateCompanyUserModal;
