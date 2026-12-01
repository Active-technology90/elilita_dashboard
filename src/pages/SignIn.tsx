
import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Eye,
  EyeOff,
  ArrowRight,
  Store,
  ShieldCheck,
} from "lucide-react";

import { login as loginApi, getMe } from "../services/api";
import { useAuth } from "../context/authContext";

export default function SignIn(): React.JSX.Element {
  const { t } = useTranslation("signIn");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const navigate = useNavigate();
  const { login, setUser } = useAuth();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);

    try {
      const response = await loginApi(email, password);
      const access = response?.data?.access;
      const refresh = response?.data?.refresh;

      if (!access || !refresh) {
        throw new Error("Invalid login response from server");
      }

      localStorage.setItem("access", access);
      localStorage.setItem("refresh", refresh);

      let userData: any = null;

      try {
        const userResponse = await getMe();
        userData = userResponse.data;
      } catch (profileErr: any) {
        localStorage.removeItem("access");
        localStorage.removeItem("refresh");

        try {
          setUser(null);
        } catch {
          // noop
        }

        const status = profileErr?.response?.status;
        const backendDetail =
          profileErr?.response?.data?.detail ||
          profileErr?.response?.data?.message;

        if (status === 401 || status === 403) {
          setError(t("errors.accountDeactivatedOrRestricted"));
        } else if (backendDetail) {
          setError(
            t("errors.unableToLoadProfile", {
              error: backendDetail,
            })
          );
        } else {
          setError(t("errors.profileLoadFailed"));
        }

        setLoading(false);
        return;
      }

      if (userData && userData.is_active === false) {
        localStorage.removeItem("access");
        localStorage.removeItem("refresh");

        try {
          setUser(null);
        } catch {
          // noop
        }

        setError(t("errors.accountDeactivated"));
        setLoading(false);
        return;
      }

      const isSuper = userData?.is_superuser === true;
      const isMarketing = userData?.is_marketing === true;

      const memberships = Array.isArray(userData?.memberships)
        ? userData.memberships
        : [];

      const hasActiveMembership = memberships.some(
        (m: any) => m?.is_active !== false
      );

      const canAccess =
        isSuper || isMarketing || hasActiveMembership;

      await login(access, refresh, userData);

      if (canAccess) {
        navigate("/dashboard", { replace: true });
        return;
      }

      navigate("/dashboard", { replace: true });

    } catch (err: any) {
      const status = err?.response?.status;

      const backendDetail =
        err?.response?.data?.detail ||
        err?.response?.data?.message;

      const errMessage = err?.message || "";

      if (status === 401) {
        setError(t("errors.invalidCredentials"));
      } else if (status === 400) {
        setError(
          backendDetail || t("errors.validCredentialsRequired")
        );
      } else if (
        errMessage === "NO_REFRESH_TOKEN" ||
        errMessage === "SESSION_EXPIRED"
      ) {
        setError(t("errors.sessionExpired"));
      } else if (
        status === 500 ||
        status === 502 ||
        status === 503
      ) {
        setError(t("errors.serverUnavailable"));
      } else if (!err?.response) {
        setError(t("errors.cannotReachServer"));
      } else {
        setError(backendDetail || t("errors.loginFailed"));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="signin-page min-h-[100svh] w-full flex items-center justify-center bg-gradient-to-br from-[#5f4bb6] via-[#6a5acd] to-[#4b3ca7] p-2 sm:p-3">

      {/* MAIN CONTAINER */}
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 bg-white rounded-2xl shadow-2xl overflow-hidden mx-auto">

        {/* DESKTOP BRANDING */}
        <div className="hidden md:flex flex-col justify-center items-center text-white p-6 bg-gradient-to-br from-[#6a5acd] to-[#4b3ca7] relative overflow-hidden">

          <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_20%_30%,white,transparent_40%),radial-gradient(circle_at_80%_70%,white,transparent_40%)]" />

          <div className="relative z-10 flex flex-col items-center text-center">

            <div className="w-16 h-16 rounded-full border-2 border-white/80 shadow-lg mb-3 overflow-hidden">
              <img
                src="/elilta1.jpg"
                alt={t("logoAlt")}
                className="w-full h-full object-cover"
              />
            </div>

            <h1 className="text-2xl font-bold mb-1">
              {t("companyName")}
            </h1>

            <p className="text-xs text-white/85 max-w-xs leading-relaxed">
              {t("companyTagline")}
            </p>

            <div className="mt-6 flex items-center gap-2 text-xs text-white/80">
              <ShieldCheck size={15} />
              Secure Business Platform
            </div>

          </div>
        </div>

        {/* LOGIN SECTION */}
        <div className="flex flex-col justify-center p-3.5 sm:p-5 md:p-6">

          {/* MOBILE BRANDING */}
          <div className="flex md:hidden items-center justify-center gap-2 mb-2">

            <img
              src="/elilta1.jpg"
              alt={t("logoAlt")}
              className="w-8 h-8 rounded-full object-cover border border-[#6a5acd]/20"
            />

            <h1 className="text-base font-bold text-[#6a5acd]">
              {t("companyName")}
            </h1>

          </div>

          {/* HEADER */}
          <div className="mb-3">

            <h2 className="text-lg sm:text-xl font-bold text-gray-800">
              {t("welcome")}
            </h2>

            <p className="text-gray-500 text-[11px] sm:text-xs mt-0.5">
              {t("subtitle")}
            </p>

          </div>

          {/* ERROR */}
          {error && (
            <div
              role="alert"
              className="mb-2 bg-red-50 border border-red-200 text-red-600 px-3 py-2 rounded-lg text-xs"
            >
              {error}
            </div>
          )}

          {/* FORM */}
          <form onSubmit={handleLogin} className="space-y-2.5">

            {/* USERNAME */}
            <div>
              <label
                htmlFor="signin-email"
                className="block text-xs font-semibold text-gray-600 mb-1"
              >
                {t("fields.username")}
              </label>

              <input
                id="signin-email"
                type="text"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-gray-300 bg-gray-50/50 focus:bg-white focus:border-[#6a5acd] focus:ring-2 focus:ring-[#6a5acd]/10 outline-none transition-all text-sm"
                placeholder="admin@elilita.com"
              />
            </div>

            {/* PASSWORD */}
            <div>
              <label
                htmlFor="signin-password"
                className="block text-xs font-semibold text-gray-600 mb-1"
              >
                {t("fields.password")}
              </label>

              <div className="relative">

                <input
                  id="signin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-10 px-3 pr-10 rounded-lg border border-gray-300 bg-gray-50/50 focus:bg-white focus:border-[#6a5acd] focus:ring-2 focus:ring-[#6a5acd]/10 outline-none transition-all text-sm"
                  placeholder="••••••••"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword
                      ? t("actions.hidePassword")
                      : t("actions.showPassword")
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#6a5acd]"
                >
                  {showPassword ? (
                    <Eye size={17} />
                  ) : (
                    <EyeOff size={17} />
                  )}
                </button>

              </div>
            </div>

            {/* SIGN IN */}
            <button
              type="submit"
              disabled={loading}
              className="w-full h-10 flex items-center justify-center gap-2 bg-[#6a5acd] text-white rounded-lg font-semibold text-sm shadow-sm hover:bg-[#5a4ac0] hover:shadow-md active:scale-[0.99] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <svg
                    className="animate-spin h-4 w-4"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l2-2.647z"
                    />
                  </svg>
                  {t("actions.signingIn")}
                </>
              ) : (
                <>
                  {t("actions.signIn")}
                  <ArrowRight size={16} />
                </>
              )}
            </button>

          </form>

          {/* BUSINESS REGISTRATION - COMPACT */}
         {/* BUSINESS REGISTRATION - COMPACT */}
<div className="mt-3 p-2.5 rounded-lg border border-[#6a5acd]/20 bg-[#6a5acd]/[0.04]">
  <div className="flex items-center gap-2.5">
    <div className="w-9 h-9 shrink-0 rounded-lg bg-[#6a5acd]/10 flex items-center justify-center text-[#6a5acd]">
      <Store size={19} />
    </div>

    <div className="min-w-0 flex-1">
      <h3 className="text-xs sm:text-sm font-bold text-gray-800">
        {t("registration.title")}
      </h3>

      <p className="text-[10px] sm:text-[11px] text-gray-500 mt-0.5">
        {t("registration.description")}
      </p>
    </div>

    <Link
      to="/vendor/register"
      aria-label={t("registration.ariaLabel")}
      className="shrink-0 inline-flex items-center justify-center gap-1.5 bg-[#6a5acd] hover:bg-[#5a4ac0] text-white px-3 py-2.5 rounded-lg text-[11px] sm:text-xs font-bold shadow-sm transition-all active:scale-95"
    >
      {t("registration.button")}
      <ArrowRight size={14} />
    </Link>
  </div>
</div>
          {/* FOOTER */}
          <div className="mt-3 text-[10px] text-gray-400 text-center">
            {t("footer")}
          </div>

        </div>
      </div>
    </div>
  );
}
