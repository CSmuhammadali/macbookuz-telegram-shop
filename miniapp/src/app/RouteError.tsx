import { useRouteError } from "react-router";

import { getLanguage, translate } from "../i18n";
import styles from "./RouteError.module.css";

/**
 * Last-resort boundary: a render error never leaves the user on a blank screen.
 * Deliberately free of context hooks so it still renders if a provider is what failed.
 */
export function RouteError() {
  const error = useRouteError();
  console.error(error);
  const lang = getLanguage();
  return (
    <div className={styles.wrap}>
      <h1 className={styles.title}>{translate(lang, "error.title")}</h1>
      <p className={styles.text}>{translate(lang, "error.generic")}</p>
      <button type="button" className={styles.button} onClick={() => window.location.replace("/")}>
        {translate(lang, "error.toHome")}
      </button>
    </div>
  );
}
