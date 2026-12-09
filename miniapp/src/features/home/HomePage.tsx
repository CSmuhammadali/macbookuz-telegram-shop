import { Link, useNavigate } from "react-router";

import { Logo } from "../../components/layout/Logo";
import { ProductRail, ProductRailSkeleton } from "../../components/product/ProductCollections";
import { IconButton } from "../../components/ui/Button";
import { Icon, type IconName } from "../../components/ui/Icon";
import { SectionHeader } from "../../components/ui/Section";
import { Skeleton } from "../../components/ui/Skeleton";
import { SmartImage } from "../../components/ui/SmartImage";
import { EmptyState, ErrorState } from "../../components/ui/States";
import { useI18n, type MessageKey } from "../../i18n";
import { useCart, useHome, useStore } from "../../services/queries";
import type { Category } from "../../types/api";
import { HeroCarousel } from "./HeroCarousel";
import styles from "./HomePage.module.css";

const STEPS: { icon: IconName; n: 1 | 2 | 3 | 4 }[] = [
  { icon: "layers", n: 1 },
  { icon: "receipt", n: 2 },
  { icon: "phone", n: 3 },
  { icon: "send", n: 4 },
];

export function HomePage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const home = useHome();
  const { data: cart } = useCart();
  const { data: store } = useStore();

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <Logo />
        <IconButton icon="bag" label={t("nav.cart")} badge={cart?.count} onClick={() => navigate("/cart")} />
      </header>

      <button type="button" className={styles.search} onClick={() => navigate("/catalog?focus=1")}>
        <Icon name="search" size={19} />
        <span>{t("home.searchPlaceholder")}</span>
      </button>

      {home.isPending ? (
        <HomeSkeleton />
      ) : home.isError ? (
        <ErrorState error={home.error} onRetry={() => home.refetch()} />
      ) : (
        <>
          {home.data.banners.length > 0 && (
            <div className={styles.block}>
              <HeroCarousel banners={home.data.banners} />
            </div>
          )}

          {home.data.categories.length > 0 && (
            <section className={styles.block}>
              <SectionHeader title={t("home.categories")} to="/catalog" linkLabel={t("common.seeAll")} />
              <CategoryGrid categories={home.data.categories} />
            </section>
          )}

          <Rail title={t("home.featured")} products={home.data.featured} to="/catalog?featured=1" />
          <Rail title={t("home.popular")} products={home.data.popular} to="/catalog?ordering=popular" />

          {home.data.offers.length > 0 && (
            <section className={`${styles.block} ${styles.offers}`}>
              <SectionHeader
                title={t("home.offers")}
                subtitle={t("home.offersHint")}
                to="/catalog?discounted=1"
                linkLabel={t("common.seeAll")}
              />
              <ProductRail products={home.data.offers} />
            </section>
          )}

          <Rail title={t("home.new")} products={home.data.new_arrivals} to="/catalog?ordering=newest" />

          {home.data.categories.length === 0 && home.data.featured.length === 0 && home.data.popular.length === 0 && (
            <EmptyState icon="box" title={t("home.empty")} />
          )}

          <section className={styles.block}>
            <SectionHeader title={t("home.how.title")} />
            <ol className={styles.steps}>
              {STEPS.map((step) => (
                <li key={step.n} className={styles.step}>
                  <span className={styles.stepIcon}>
                    <Icon name={step.icon} size={20} />
                  </span>
                  <div>
                    <p className={styles.stepTitle}>{t(`home.how.${step.n}.title` as MessageKey)}</p>
                    <p className={styles.stepText}>{t(`home.how.${step.n}.text` as MessageKey)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      <footer className={styles.footer}>
        <Logo size={28} />
        {store?.tagline && <p className={styles.tagline}>{store.tagline}</p>}
        <div className={styles.footerLinks}>
          {store?.phone && (
            <a href={`tel:${store.phone.replace(/[^\d+]/g, "")}`} className={styles.footerLink}>
              <Icon name="phone" size={16} /> {store.phone}
            </a>
          )}
          {store?.address && (
            <span className={styles.footerLink}>
              <Icon name="pin" size={16} /> {store.address}
            </span>
          )}
          {store?.working_hours && (
            <span className={styles.footerLink}>
              <Icon name="clock" size={16} /> {store.working_hours}
            </span>
          )}
        </div>
        <p className={styles.copy}>© {new Date().getFullYear()} {store?.store_name || "MACBOOKUZ"}</p>
      </footer>
    </div>
  );
}

function Rail({ title, products, to }: { title: string; products: import("../../types/api").ProductCard[]; to: string }) {
  const { t } = useI18n();
  if (products.length === 0) return null;
  return (
    <section className={styles.block}>
      <SectionHeader title={title} to={to} linkLabel={t("common.seeAll")} />
      <ProductRail products={products} />
    </section>
  );
}

function CategoryGrid({ categories }: { categories: Category[] }) {
  const { t } = useI18n();
  return (
    <div className={`${styles.categories} no-scrollbar`}>
      {categories.map((category) => (
        <Link key={category.id} to={`/catalog?category=${category.slug}`} className={styles.category}>
          <SmartImage src={category.image ?? undefined} alt="" className={styles.categoryImage} />
          <span className={styles.categoryName}>{category.name}</span>
          <span className={styles.categoryCount}>{t("home.products", { n: category.product_count })}</span>
        </Link>
      ))}
    </div>
  );
}

function HomeSkeleton() {
  return (
    <>
      <div className={styles.block} style={{ padding: "0 var(--page-x)" }}>
        <Skeleton height={330} radius="var(--r-xl)" />
      </div>
      <div className={styles.block} style={{ padding: "0 var(--page-x)", display: "flex", gap: 12 }}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} width={120} height={140} radius="var(--r-lg)" />
        ))}
      </div>
      <div className={styles.block}>
        <ProductRailSkeleton />
      </div>
    </>
  );
}
