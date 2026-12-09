import { useEffect, useRef, useState } from "react";

import type { ImageRef } from "../../types/api";
import { SmartImage } from "../ui/SmartImage";
import styles from "./Gallery.module.css";

export function Gallery({ images, alt }: { images: ImageRef[]; alt: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const signature = images.map((image) => image.id).join(",");

  useEffect(() => {
    track.current?.scrollTo({ left: 0 });
    setIndex(0);
  }, [signature]);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => setIndex(Math.round(el.scrollLeft / el.clientWidth));
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  const go = (i: number) => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" });

  if (images.length === 0) {
    return (
      <div className={styles.gallery}>
        <SmartImage className={styles.slide} alt={alt} />
      </div>
    );
  }

  return (
    <div className={styles.gallery}>
      <div ref={track} className={`${styles.track} no-scrollbar`}>
        {images.map((image, i) => (
          <SmartImage
            key={image.id}
            src={image.url}
            alt={image.alt || alt}
            className={styles.slide}
            eager={i === 0}
          />
        ))}
      </div>
      {images.length > 1 && (
        <>
          <span className={styles.counter}>
            {index + 1} / {images.length}
          </span>
          <div className={`${styles.thumbs} no-scrollbar`}>
            {images.map((image, i) => (
              <button
                key={image.id}
                type="button"
                className={`${styles.thumb} ${i === index ? styles.thumbActive : ""}`}
                onClick={() => go(i)}
                aria-label={`${i + 1}`}
              >
                <SmartImage src={image.thumb} alt="" className={styles.thumbImage} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
