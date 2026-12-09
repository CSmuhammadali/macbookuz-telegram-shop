import styles from "./Logo.module.css";

export function Logo({ size = 34, withWordmark = true }: { size?: number; withWordmark?: boolean }) {
  return (
    <span className={styles.logo}>
      <img src="/logo-mark.svg" width={size} height={size} alt="" className={styles.mark} />
      {withWordmark && (
        <span className={styles.wordmark}>
          MACBOOK<span className={styles.uz}>UZ</span>
        </span>
      )}
    </span>
  );
}
