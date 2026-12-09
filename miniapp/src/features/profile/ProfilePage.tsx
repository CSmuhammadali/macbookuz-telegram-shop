import { useState } from "react";
import { useNavigate } from "react-router";

import { PageHeader } from "../../components/layout/PageHeader";
import { Button } from "../../components/ui/Button";
import { Segmented } from "../../components/ui/Controls";
import { TextArea, TextField } from "../../components/ui/Field";
import { Icon, type IconName } from "../../components/ui/Icon";
import { Sheet } from "../../components/ui/Sheet";
import { Skeleton } from "../../components/ui/Skeleton";
import { ErrorState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useI18n, type Language } from "../../i18n";
import { formatPhone, initials, isValidPhone, maskPhoneInput } from "../../lib/format";
import { ApiError } from "../../services/api";
import { useMe, useStore, useUpdateMe } from "../../services/queries";
import { telegram } from "../../services/telegram";
import type { Profile } from "../../types/api";
import styles from "./ProfilePage.module.css";

export function ProfilePage() {
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const me = useMe();
  const { data: store } = useStore();
  const [editing, setEditing] = useState(false);

  if (me.isError) return <ErrorState error={me.error} onRetry={() => me.refetch()} />;
  const profile = me.data;
  const name = profile ? profile.full_name || [profile.first_name, profile.last_name].filter(Boolean).join(" ") : "";

  return (
    <div>
      <PageHeader title={t("profile.title")} />
      <div className={styles.body}>
        <section className={styles.hero}>
          {profile ? (
            <>
              <div className={styles.avatar}>
                {profile.photo_url ? <img src={profile.photo_url} alt="" /> : <span>{initials(name || "?")}</span>}
              </div>
              <div className={styles.identity}>
                <p className={styles.name}>{name}</p>
                {profile.username && <p className={styles.username}>@{profile.username}</p>}
              </div>
            </>
          ) : (
            <>
              <Skeleton width={64} height={64} radius="50%" />
              <Skeleton width={140} height={20} />
            </>
          )}
        </section>

        <div className={styles.stats}>
          <button type="button" className={styles.stat} onClick={() => navigate("/orders")}>
            <strong className="tabular">{profile?.active_orders_count ?? "–"}</strong>
            <span>{t("profile.active")}</span>
          </button>
          <button type="button" className={styles.stat} onClick={() => navigate("/orders")}>
            <strong className="tabular">{profile?.orders_count ?? "–"}</strong>
            <span>{t("profile.total")}</span>
          </button>
        </div>

        <section className={styles.group}>
          <div className={styles.groupHead}>
            <h2 className={styles.groupTitle}>{t("profile.details")}</h2>
            {profile && (
              <button type="button" className={styles.edit} onClick={() => setEditing(true)}>
                <Icon name="edit" size={16} /> {t("profile.edit")}
              </button>
            )}
          </div>
          <ListRow icon="user" label={t("checkout.name")} value={profile?.full_name || t("profile.notSet")} muted={!profile?.full_name} />
          <ListRow icon="phone" label={t("profile.phone")} value={profile?.phone ? formatPhone(profile.phone) : t("profile.notSet")} muted={!profile?.phone} />
          <ListRow icon="pin" label={t("checkout.address")} value={profile?.default_address || t("profile.notSet")} muted={!profile?.default_address} />
        </section>

        <section className={styles.group}>
          <h2 className={styles.groupTitle}>{t("profile.support")}</h2>
          {store?.support_username && (
            <ListRow
              icon="chat"
              label={t("profile.supportText")}
              value={`@${store.support_username}`}
              onClick={() => telegram.openTelegramLink(`https://t.me/${store.support_username}`)}
            />
          )}
          {store?.phone && (
            <ListRow icon="phone" label={t("profile.call")} value={store.phone} href={`tel:${store.phone.replace(/[^\d+]/g, "")}`} />
          )}
          {store?.phone_secondary && (
            <ListRow icon="phone" label={t("profile.call")} value={store.phone_secondary} href={`tel:${store.phone_secondary.replace(/[^\d+]/g, "")}`} />
          )}
          {!store?.support_username && !store?.phone && <p className={styles.empty}>{t("profile.storeEmpty")}</p>}
        </section>

        {(store?.address || store?.working_hours) && (
          <section className={styles.group}>
            <h2 className={styles.groupTitle}>{t("profile.store")}</h2>
            {store.address && (
              <ListRow
                icon="pin"
                label={t("profile.address")}
                value={store.address}
                onClick={store.map_url ? () => telegram.openLink(store.map_url) : undefined}
                action={store.map_url ? t("profile.map") : undefined}
              />
            )}
            {store.working_hours && <ListRow icon="clock" label={t("profile.hours")} value={store.working_hours} />}
          </section>
        )}

        <section className={styles.group}>
          <h2 className={styles.groupTitle}>{t("profile.language")}</h2>
          <div className={styles.lang}>
            <Segmented<Language>
              value={lang}
              onChange={setLang}
              options={[
                { value: "uz", label: "O‘zbekcha" },
                { value: "ru", label: "Русский" },
              ]}
            />
          </div>
        </section>
      </div>

      {profile && <EditSheet open={editing} onClose={() => setEditing(false)} profile={profile} />}
    </div>
  );
}

function ListRow({ icon, label, value, muted, onClick, href, action }: {
  icon: IconName;
  label: string;
  value: string;
  muted?: boolean;
  onClick?: () => void;
  href?: string;
  action?: string;
}) {
  const content = (
    <>
      <span className={styles.rowIcon}>
        <Icon name={icon} size={19} />
      </span>
      <span className={styles.rowText}>
        <span className={styles.rowLabel}>{label}</span>
        <span className={`${styles.rowValue} ${muted ? styles.muted : ""}`}>{value}</span>
        {action && <span className={styles.rowAction}>{action}</span>}
      </span>
      {(onClick || href) && <Icon name="chevronRight" size={18} className={styles.rowChevron} />}
    </>
  );
  if (href) return <a href={href} className={`${styles.row} ${styles.rowLink}`}>{content}</a>;
  if (onClick) return <button type="button" onClick={onClick} className={`${styles.row} ${styles.rowLink}`}>{content}</button>;
  return <div className={styles.row}>{content}</div>;
}

function EditSheet({ open, onClose, profile }: { open: boolean; onClose: () => void; profile: Profile }) {
  const { t } = useI18n();
  const toast = useToast();
  const update = useUpdateMe();
  const [fullName, setFullName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ? maskPhoneInput(profile.phone) : "");
  const [address, setAddress] = useState(profile.default_address);
  const [error, setError] = useState<string>();

  const save = () => {
    if (phone.trim() && !isValidPhone(phone)) {
      setError(t("checkout.err.phone"));
      return;
    }
    update.mutate(
      { full_name: fullName.trim(), phone: phone.trim(), default_address: address.trim() },
      {
        onSuccess: () => {
          toast.show(t("profile.saved"));
          onClose();
        },
        onError: (e) => toast.show(e instanceof ApiError ? e.message : t("error.generic"), { tone: "error" }),
      },
    );
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("profile.editTitle")}
      footer={
        <Button block size="lg" loading={update.isPending} onClick={save}>
          {t("common.save")}
        </Button>
      }
    >
      <div className={styles.form}>
        <TextField label={t("checkout.name")} value={fullName} maxLength={160} onChange={(e) => setFullName(e.target.value)} />
        <TextField
          label={t("profile.phone")}
          type="tel"
          inputMode="tel"
          placeholder="+998 90 123 45 67"
          value={phone}
          maxLength={20}
          error={error}
          onChange={(e) => {
            setError(undefined);
            setPhone(maskPhoneInput(e.target.value));
          }}
        />
        <TextArea label={t("checkout.address")} value={address} maxLength={300} rows={2} onChange={(e) => setAddress(e.target.value)} />
      </div>
    </Sheet>
  );
}
