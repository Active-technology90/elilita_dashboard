import { useEffect } from "react";
import { useAuth } from "../../context/authContext";
import { useCurrentCompany } from "../../context/CurrentCompanyContext";

const DEFAULT_TITLE = "Elilita Admin";

export function DocumentTitleSync() {
  const { isSuperAdmin } = useAuth();
  const { company } = useCurrentCompany();

  useEffect(() => {
    if (isSuperAdmin) {
      document.title = DEFAULT_TITLE;
    } else if (company?.name) {
      document.title = `${company.name} Admin`;
    } else {
      document.title = DEFAULT_TITLE;
    }

    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [isSuperAdmin, company?.name]);

  return null;
}
