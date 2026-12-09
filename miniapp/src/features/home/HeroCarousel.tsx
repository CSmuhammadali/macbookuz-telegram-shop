import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";

import { Icon } from "../../components/ui/Icon";
import { telegram } from "../../services/telegram";
import type { Banner } from "../../types/api";
import styles from "./HeroCarousel.module.css";

const AUTOPLAY_MS = 6000;

export function HeroCarousel({ banners }: { banners: Banner[] }) {
  const navigate = useNavigate();
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const paused = useRef(false);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => {
      const next = Math.round(el.scrollLeft / el.clientWidth);
      setIndex((current) => (current === next ? current : next));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (banners.length < 2) return;
    const timer = window.setInterval(() => {
      const el = track.current;
      if (!el || paused.current || document.hidden) return;
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % banners.length;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  const open = (banner: Banner) => {
    if (!banner.link) return;
    telegram.haptic.impact("light");
    const link = banner.link;
    if ("url" in link) telegram.openLink(link.url);
    else if (link.type === "product") navigate(`/product/${link.slug}`);
    else navigate(`/catalog?category=${link.slug}`);
  };

  return (
    <section className={styles.hero} aria-roledescription="carousel">
      <div
        ref={track}
        className={`${styles.track} no-scrollbar`}
        onPointerDown={() => (paused.current = true)}
        onPointerUp={() => window.setTimeout(() => (paused.current = false), 4000)}
      >
        {banners.map((banner, i) => (
          <article
            key={banner.id}
            className={`${styles.slide} ${styles[banner.theme.toLowerCase()]}`}
            aria-label={`${i + 1} / ${banners.length}`}
            onClick={() => open(banner)}
          >
            <div className={styles.glow} aria-hidden="true" />
            <div className={styles.copy}>
              {banner.eyebrow && <span className={styles.eyebrow}>{banner.eyebrow}</span>}
              <h2 className={styles.title}>{banner.title}</h2>
              {banner.subtitle && <p className={styles.subtitle}>{banner.subtitle}</p>}
              {banner.cta_label && banner.link && (
                <span className={styles.cta}>
                  {banner.cta_label}
                  <Icon name="arrowRight" size={16} strokeWidth={2} />
                </span>
              )}
            </div>
            {banner.image && (
              <img
                className={styles.art}
                src={banner.image}
                alt=""
                loading={i === 0 ? "eager" : "lazy"}
                decoding="async"
              />
            )}
          </article>
        ))}
      </div>
      {banners.length > 1 && (
        <div className={styles.dots} role="tablist">
          {banners.map((banner, i) => (
            <button
              key={banner.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`${i + 1}`}
              className={i === index ? styles.dotActive : styles.dot}
              onClick={() => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" })}
            />
          ))}
        </div>
      )}
    </section>
  );
}
