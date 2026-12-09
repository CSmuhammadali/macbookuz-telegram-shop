import { useState, type ImgHTMLAttributes } from "react";

import { Icon } from "./Icon";
import styles from "./SmartImage.module.css";

/** Lazy image on a neutral stage; fades in and never stretches (object-fit: contain). */
export function SmartImage({ src, alt, className, fit = "contain", eager, ...rest }: ImgHTMLAttributes<HTMLImageElement> & {
  fit?: "contain" | "cover";
  eager?: boolean;
}) {
  const [state, setState] = useState<"loading" | "loaded" | "error">(src ? "loading" : "error");
  return (
    <span className={`${styles.stage} ${className ?? ""}`}>
      {src && state !== "error" ? (
        <img
          src={src}
          alt={alt ?? ""}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className={`${styles.img} ${styles[fit]} ${state === "loaded" ? styles.loaded : ""}`}
          onLoad={() => setState("loaded")}
          onError={() => setState("error")}
          {...rest}
        />
      ) : (
        <span className={styles.placeholder}>
          <Icon name="box" size={28} strokeWidth={1.4} />
        </span>
      )}
    </span>
  );
}
