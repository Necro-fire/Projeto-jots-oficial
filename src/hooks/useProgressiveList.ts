import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export const TAMANHO_LOTE = 12;

export function useProgressiveList<T>(items: T[], resetDeps: readonly unknown[], pageSize = TAMANHO_LOTE) {
  const [count, setCount] = useState(pageSize);
  const [sentinel, sentinelRef] = useState<HTMLElement | null>(null);
  const lastDeps = useRef(resetDeps);
  if (lastDeps.current.length !== resetDeps.length ||
      lastDeps.current.some((v, i) => !Object.is(v, resetDeps[i]))) {
    lastDeps.current = resetDeps;
    if (count !== pageSize) setCount(pageSize);
  }

  const hasMore = count < items.length;
  const visible = useMemo(() => items.slice(0, count), [items, count]);
  // Ignora avisos antigos e cliques simultâneos para não pular um lote.
  const loadMore = useCallback(() => {
    if (hasMore) setCount(n => n === count ? n + pageSize : n);
  }, [count, hasMore, pageSize]);

  useEffect(() => {
    if (!sentinel || !hasMore || typeof IntersectionObserver === "undefined") return;
    let ativo = true;
    const observer = new IntersectionObserver(entries => {
      if (ativo && entries.some(e => e.isIntersecting)) {
        loadMore();
      }
    }, { rootMargin: "0px 0px 0px" });
    observer.observe(sentinel);
    return () => { ativo = false; observer.disconnect(); };
  }, [sentinel, hasMore, loadMore]);

  return { visible, hasMore, sentinelRef, total: items.length, loadMore };
}
