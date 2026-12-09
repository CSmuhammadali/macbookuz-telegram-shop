import { useNavigate } from "react-router";

import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/States";
import { useI18n } from "../i18n";

export function NotFoundPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  return (
    <EmptyState
      icon="search"
      title={t("error.notFound")}
      text={t("error.notFoundText")}
      action={<Button onClick={() => navigate("/", { replace: true })}>{t("error.toHome")}</Button>}
    />
  );
}
