// src/App.tsx
import { Routes, Route } from "react-router-dom";
import SignIn from "./pages/SignIn";
import SSOCallback from "./pages/SSOCallback";
import SetupPassword from "./pages/SetupPassword";
import VendorRegister from "./pages/VendorRegister";
import AdminDashboard from "./components/dashboard/AdminDashboard";
import BankManagement from "./components/dashboard/bank/BankManagement";
import DashboardGuard from "./components/guards/DashboardGuard";
import { CurrentCompanyProvider } from "./context/CurrentCompanyContext";
import { useAuth } from "./context/authContext";
import { ThemeProvider } from "./context/ThemeContext";
import { NotificationsProvider } from "./context/NotificationsContext";
import { PWAInstallPrompt } from "./components/pwa/PWAInstallPrompt";
import { PWAUpdatePrompt } from "./components/pwa/PWAUpdatePrompt";
import { DocumentTitleSync } from "./components/common/DocumentTitleSync";

export default function App() {
  const { user } = useAuth();

  const dashboardElement = (
    <DashboardGuard>
      <CurrentCompanyProvider userMemberships={user?.memberships || null}>
        <DocumentTitleSync />
        <ThemeProvider>
          <NotificationsProvider>
            <AdminDashboard />
          </NotificationsProvider>
        </ThemeProvider>
      </CurrentCompanyProvider>
    </DashboardGuard>
  );

  return (
    <>
      <PWAInstallPrompt />
      <PWAUpdatePrompt />
      <Routes>
        <Route path="/sso" element={<SSOCallback />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/setup-password" element={<SetupPassword />} />
        <Route path="/setup-password/*" element={<SetupPassword />} />
        <Route path="/vendor/register" element={<VendorRegister />} />

        {/* Dashboard — restricted to super admins & users with active memberships */}
        <Route path="/dashboard" element={dashboardElement} />
        <Route path="/dashboard/*" element={dashboardElement} />

        {/* Bank Management — same restriction */}
        <Route
          path="/bank-accounts"
          element={
            <DashboardGuard>
              <CurrentCompanyProvider
                userMemberships={user?.memberships || null}
              >
                <DocumentTitleSync />
                <ThemeProvider>
                  <NotificationsProvider>
                    <BankManagement />
                  </NotificationsProvider>
                </ThemeProvider>
              </CurrentCompanyProvider>
            </DashboardGuard>
          }
        />

        <Route path="/" element={<SignIn />} />
        <Route path="*" element={<SignIn />} />
      </Routes>
    </>
  );
}