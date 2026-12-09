import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";

import { ProductGrid, ProductGridSkeleton } from "../../components/product/ProductCollections";
import { Button } from "../../components/ui/Button";
import { Chip } from "../../components/ui/Controls";
import { Icon } from "../../components/ui/Icon";
import { Sheet } from "../../components/ui/Sheet";
import { EmptyState, ErrorState } from "../../components/ui/States";
import { useDebounced } from "../../hooks/useDebounced";
import { useI18n } from "../../i18n";
import { useCategories, useProducts } from "../../services/queries";
import { telegram } from "../../services/telegram";
import { activeFilterCount, FILTER_KEYS, readQuery, SORTS, type Sort } from "./catalogParams";
import { FilterSheet } from "./FilterSheet";
import styles from "./Catalog.module.css";

export function CatalogPage() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("search") ?? "");
  const debouncedSearch = useDebounced(search.trim());
  const [sheet, setSheet] = useState<"filters" | "sort" | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  const categories = useCategories();
  const category = params.get("category") ?? "";
  const ordering = (params.get("ordering") as Sort) || "popular";
  const query = useMemo(() => readQuery(params), [params]);
  const products = useProducts(query);
  const filterCount = activeFilterCount(params);

  const update = useCallback(
    (changes: Record<string, string>) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete("focus");
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  useEffect(() => {
    if ((params.get("search") ?? "") !== debouncedSearch) update({ search: debouncedSearch });
  }, [debouncedSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (params.get("focus")) inputRef.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = products;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage) fetchNextPage();
      },
      { rootMargin: "600px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const items = products.data?.pages.flatMap((page) => page.results) ?? [];
  const total = products.data?.pages[0]?.count ?? 0;
  const clearAll = () => {
    setSearch("");
    update({ search: "", ...Object.fromEntries(FILTER_KEYS.map((key) => [key, ""])) });
  };

  return (
    <div>
      <div className={styles.sticky}>
        <h1 className={styles.title}>{t("catalog.title")}</h1>
        <label className={styles.search}>
          <Icon name="search" size={19} />
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            value={search}
            placeholder={t("home.searchPlaceholder")}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            aria-label={t("catalog.search")}
          />
          {search && (
            <button type="button" className={styles.clear} onClick={() => setSearch("")} aria-label={t("common.reset")}>
              <Icon name="x" size={14} strokeWidth={2.4} />
            </button>
          )}
        </label>

        <div className={`${styles.chips} no-scrollbar`}>
          <Chip active={!category} onClick={() => update({ category: "", values: "" })}>
            {t("common.all")}
          </Chip>
          {categories.data?.map((c) => (
            <Chip key={c.id} active={category === c.slug} onClick={() => update({ category: c.slug, values: "" })}>
              {c.name}
            </Chip>
          ))}
        </div>

        <div className={styles.toolbar}>
          <button type="button" className={styles.tool} onClick={() => setSheet("filters")}>
            <Icon name="sliders" size={18} />
            {t("catalog.filters")}
            {filterCount > 0 && <span className={styles.toolCount}>{filterCount}</span>}
          </button>
          <button type="button" className={styles.tool} onClick={() => setSheet("sort")}>
            <Icon name="sort" size={18} />
            {t(`catalog.sort.${ordering}`)}
          </button>
          <span className={styles.count}>{products.isSuccess ? t("catalog.results", { n: total }) : ""}</span>
        </div>
      </div>

      <div className={`${styles.results} ${products.isPlaceholderData ? styles.stale : ""}`}>
        {products.isPending ? (
          <ProductGridSkeleton count={6} />
        ) : products.isError ? (
          <ErrorState error={products.error} onRetry={() => products.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon="search"
            title={t("catalog.empty")}
            text={t("catalog.emptyText")}
            action={
              (filterCount > 0 || search) && (
                <Button variant="secondary" onClick={clearAll}>
                  {t("catalog.clearFilters")}
                </Button>
              )
            }
          />
        ) : (
          <ProductGrid products={items} loadingMore={isFetchingNextPage} />
        )}
        <div ref={sentinel} aria-hidden="true" />
      </div>

      <FilterSheet
        open={sheet === "filters"}
        onClose={() => setSheet(null)}
        params={params}
        category={category || undefined}
        onApply={(draft) => {
          update(draft);
          setSheet(null);
        }}
      />

      <Sheet open={sheet === "sort"} onClose={() => setSheet(null)} title={t("catalog.sort")}>
        <div className={styles.sortList} role="radiogroup">
          {SORTS.map((sort) => (
            <button
              key={sort}
              type="button"
              role="radio"
              aria-checked={ordering === sort}
              className={`${styles.sortOption} ${ordering === sort ? styles.sortActive : ""}`}
              onClick={() => {
                telegram.haptic.select();
                update({ ordering: sort === "popular" ? "" : sort });
                setSheet(null);
              }}
            >
              {t(`catalog.sort.${sort}`)}
              {ordering === sort && <Icon name="check" size={20} strokeWidth={2.2} />}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
