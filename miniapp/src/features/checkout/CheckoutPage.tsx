import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router";

import { PageHeader } from "../../components/layout/PageHeader";
import { Button } from "../../components/ui/Button";
import { TextArea, TextField } from "../../components/ui/Field";
import { Icon, type IconName } from "../../components/ui/Icon";
import { Card, Row } from "../../components/ui/Section";
import { SmartImage } from "../../components/ui/SmartImage";
import { PageLoader } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useMainButton } from "../../hooks/useMainButton";
import { useMoney } from "../../hooks/useMoney";
import { useTelegramBack } from "../../hooks/useTelegramBack";
import { useI18n } from "../../i18n";
import { maskPhoneInput } from "../../lib/format";
import { ApiError } from "../../services/api";
import { keys, useCart, useCreateOrder, useMe, useStore } from "../../services/queries";
import { telegram } from "../../services/telegram";
import type { DeliveryMethod } from "../../types/api";
import { useQueryClient } from "@tanstack/react-query";
import { deliveryFee } from "../cart/deliveryFee";
import { checkoutKey, resetCheckoutKey, validateCheckout, type CheckoutErrors, type CheckoutForm } from "./validation";
import styles from "./CheckoutPage.module.css";

const ERROR_KEYS = { name: "checkout.err.name", phone: "checkout.err.phone", address: "checkout.err.address" } as const;

export function CheckoutPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const client = useQueryClient();
  const toast = useToast();
  const money = useMoney();
  const showBack = useTelegramBack("/cart");
  const cart = useCart();
  const me = useMe();
  const store = useStore();
  const create = useCreateOrder();

  const [form, setForm] = useState<CheckoutForm>({ customer_name: "", phone: "", delivery_method: "DELIVERY", address: "", note: "" });
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState(false);
  const prefilled = useRef(false);

  useEffect(() => {
    if (prefilled.current || !me.data || !store.data) return;
    prefilled.current = true;
    const tgName = [me.data.first_name, me.data.last_name].filter(Boolean).join(" ");
    setForm((f) => ({
      ...f,
      customer_name: me.data.full_name || tgName,
      phone: me.data.phone ? maskPhoneInput(me.data.phone) : "",
      address: me.data.default_address,
      delivery_method: store.data.delivery_enabled ? "DELIVERY" : "PICKUP",
    }));
  }, [me.data, store.data]);

  const set = <K extends keyof CheckoutForm>(key: K, value: CheckoutForm[K]) => {
    const next = { ...form, [key]: value };
    setForm(next);
    setServerErrors((s) => ({ ...s, [key]: "" }));
    if (touched) setErrors(validateCheckout(next));
  };

  const submit = () => {
    if (create.isPending) return;
    setTouched(true);
    const found = validateCheckout(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      telegram.haptic.notify("error");
      document.querySelector("[aria-invalid='true']")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    create.mutate(
      { ...form, customer_name: form.customer_name.trim(), address: form.address.trim(), note: form.note.trim(), idempotency_key: checkoutKey() },
      {
        onSuccess: (order) => {
          resetCheckoutKey();
          telegram.haptic.notify("success");
          telegram.requestWriteAccess();
          navigate(`/order-success/${order.number}`, { replace: true });
        },
        onError: (error) => {
          if (error instanceof ApiError && error.code === "stock_changed") {
            resetCheckoutKey();
            client.invalidateQueries({ queryKey: keys.cart });
            toast.show(t("checkout.stockChanged"), { tone: "error", duration: 4000 });
            navigate("/cart", { replace: true });
            return;
          }
          if (error instanceof ApiError && error.code === "invalid" && error.details && typeof error.details === "object") {
            const details = error.details as Record<string, string[]>;
            setServerErrors(Object.fromEntries(Object.entries(details).map(([k, v]) => [k, Array.isArray(v) ? v[0]! : String(v)])));
          }
          // Validation and business errors consume the key; network errors keep it so a retry is safe.
          if (error instanceof ApiError && error.status >= 400 && error.status < 500) resetCheckoutKey();
          toast.show(error instanceof ApiError && error.code !== "network" ? error.message : t("error.network"), { tone: "error" });
        },
      },
    );
  };

  const hasCart = !!cart.data && cart.data.items.length > 0;
  const fallback = useMainButton({
    text: create.isPending ? t("checkout.submitting") : t("checkout.submit"),
    onClick: submit,
    visible: hasCart,
    loading: create.isPending,
  });

  // The cart empties the moment the order is accepted; stay put until navigation to the success screen happens.
  if (cart.isPending || store.isPending || create.isSuccess) return <PageLoader />;
  if (!hasCart || cart.data!.has_problems) return <Navigate to="/cart" replace />;

  const info = store.data;
  const methods: { value: DeliveryMethod; icon: IconName; title: string; hint: string; enabled: boolean }[] = [
    { value: "DELIVERY", icon: "truck", title: t("checkout.delivery"), hint: info?.delivery_info || t("checkout.deliveryHint"), enabled: !!info?.delivery_enabled },
    { value: "PICKUP", icon: "store", title: t("checkout.pickup"), hint: info?.pickup_info || t("checkout.pickupHint"), enabled: !!info?.pickup_enabled },
  ];
  const fee = deliveryFee(info, form.delivery_method);
  const data = cart.data!;
  const errorText = (field: keyof CheckoutForm) =>
    serverErrors[field] || (errors[field] ? t(ERROR_KEYS[errors[field]!]) : undefined);

  const sharePhone = async () => {
    const phone = await telegram.requestPhone();
    if (phone) set("phone", maskPhoneInput(phone.startsWith("+") ? phone : `+${phone}`));
  };

  return (
    <div className={styles.page}>
      <PageHeader title={t("checkout.title")} back={showBack} />

      <form
        className={styles.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{t("checkout.contact")}</h2>
          <TextField
            label={t("checkout.name")}
            placeholder={t("checkout.namePlaceholder")}
            autoComplete="name"
            maxLength={160}
            value={form.customer_name}
            onChange={(e) => set("customer_name", e.target.value)}
            error={errorText("customer_name")}
          />
          <TextField
            label={t("checkout.phone")}
            placeholder="+998 90 123 45 67"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={20}
            value={form.phone}
            onFocus={() => !form.phone && set("phone", "+998 ")}
            onChange={(e) => set("phone", maskPhoneInput(e.target.value))}
            error={errorText("phone")}
            hint={
              telegram.canRequestPhone ? (
                <button type="button" className={styles.share} onClick={sharePhone}>
                  <Icon name="send" size={16} /> {t("checkout.sharePhone")}
                </button>
              ) : undefined
            }
          />
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{t("checkout.method")}</h2>
          <div className={styles.methods} role="radiogroup">
            {methods
              .filter((m) => m.enabled)
              .map((method) => (
                <button
                  key={method.value}
                  type="button"
                  role="radio"
                  aria-checked={form.delivery_method === method.value}
                  className={`${styles.method} ${form.delivery_method === method.value ? styles.methodActive : ""}`}
                  onClick={() => {
                    telegram.haptic.select();
                    set("delivery_method", method.value);
                  }}
                >
                  <span className={styles.methodIcon}>
                    <Icon name={method.icon} size={22} />
                  </span>
                  <span className={styles.methodText}>
                    <span className={styles.methodTitle}>{method.title}</span>
                    <span className={styles.methodHint}>{method.hint}</span>
                  </span>
                  <span className={styles.radio} aria-hidden="true" />
                </button>
              ))}
          </div>
          {form.delivery_method === "DELIVERY" ? (
            <TextArea
              label={t("checkout.address")}
              placeholder={t("checkout.addressPlaceholder")}
              autoComplete="street-address"
              maxLength={300}
              rows={2}
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
              error={errorText("address")}
            />
          ) : (
            info?.address && (
              <div className={styles.pickupCard}>
                <Icon name="pin" size={18} />
                <div>
                  <p className={styles.pickupLabel}>{t("checkout.pickupAddress")}</p>
                  <p>{info.address}</p>
                  {info.working_hours && <p className={styles.pickupHours}>{info.working_hours}</p>}
                </div>
              </div>
            )
          )}
          <TextArea
            label={t("checkout.note")}
            placeholder={t("checkout.notePlaceholder")}
            maxLength={500}
            rows={2}
            value={form.note}
            onChange={(e) => set("note", e.target.value)}
            error={serverErrors.note || undefined}
          />
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{t("checkout.summary")}</h2>
          <Card>
            <ul className={styles.lines}>
              {data.items.map((line) => (
                <li key={line.id} className={styles.line}>
                  <SmartImage src={line.product.image?.thumb} alt="" className={styles.lineImage} />
                  <div className={styles.lineInfo}>
                    <p className={styles.lineName}>{line.product.name}</p>
                    {line.variant.label && <p className={styles.lineVariant}>{line.variant.label}</p>}
                  </div>
                  <div className={styles.lineTotal}>
                    <span className="tabular">{money(line.line_total)}</span>
                    <span className={styles.lineQty}>× {line.quantity}</span>
                  </div>
                </li>
              ))}
            </ul>
            <Row label={t("cart.subtotal")} value={money(data.subtotal)} />
            <Row
              label={t("cart.delivery")}
              value={fee === null ? t("cart.deliveryAgreed") : fee === 0 ? t("cart.deliveryFree") : money(fee)}
            />
            <Row strong label={t("cart.total")} value={money(data.subtotal + (fee ?? 0))} />
          </Card>
          <p className={styles.note}>
            <Icon name="info" size={16} /> {t("cart.paymentNote")} {t("checkout.terms")}
          </p>
        </section>

        {fallback && (
          <div className={styles.submitBar}>
            <Button type="submit" size="lg" block loading={create.isPending}>
              {t("checkout.submit")}
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
