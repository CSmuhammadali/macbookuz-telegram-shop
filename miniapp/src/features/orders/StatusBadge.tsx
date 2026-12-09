import { Badge } from "../../components/ui/Badge";
import { useI18n } from "../../i18n";
import type { OrderStatus } from "../../types/api";

const TONES: Record<OrderStatus, "info" | "warning" | "success" | "neutral" | "danger" | "dark"> = {
  NEW: "info",
  CONFIRMED: "warning",
  PROCESSING: "warning",
  READY: "success",
  COMPLETED: "neutral",
  CANCELLED: "danger",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useI18n();
  return <Badge tone={TONES[status]}>{t(`status.${status}`)}</Badge>;
}
