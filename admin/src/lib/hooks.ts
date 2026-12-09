import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";

export function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** List filters kept in the URL so reload/back keeps the view. Changing any filter resets the page. */
export function useListParams() {
  const [params, setParams] = useSearchParams();
  const get = useCallback((key: string) => params.get(key) ?? "", [params]);
  const set = useCallback(
    (changes: Record<string, string | number | null>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null || value === "") next.delete(key);
            else next.set(key, String(value));
          }
          if (!("page" in changes)) next.delete("page");
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  const page = Number(params.get("page") ?? "1") || 1;
  return { params, get, set, page };
}

/** A text search box bound to a URL param with debouncing. */
export function useSearchParam(list: ReturnType<typeof useListParams>, key = "search") {
  const [text, setText] = useState(list.get(key));
  const debounced = useDebounced(text.trim());
  useEffect(() => {
    if (debounced !== list.get(key)) list.set({ [key]: debounced });
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  return [text, setText] as const;
}
