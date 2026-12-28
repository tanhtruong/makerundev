import { Link } from "@tanstack/react-router";
import { type ReactNode, useCallback, useLayoutEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { PAGE_SIZE } from "@/features/activities/utils/list-search";

type PageItem = number | "gap-before" | "gap-after";

function pageItems(current: number, last: number): PageItem[] {
  const shown = [...new Set([1, current - 1, current, current + 1, last])]
    .filter((page) => page >= 1 && page <= last)
    .sort((a, b) => a - b);
  return shown.flatMap((page, index): PageItem[] => {
    const before = shown[index - 1];
    if (before === undefined || page - before === 1) return [page];
    if (page - before === 2) return [page - 1, page];
    return [page < current ? "gap-before" : "gap-after", page];
  });
}

const NUMBER =
  "inline-flex h-8 min-w-8 items-center justify-center border-b-2 border-transparent px-1 font-medium text-muted-foreground hover:border-rule/40 hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-primary";

export function Paging({
  page,
  shown,
  total,
  loading,
  focusFirstActivity,
}: {
  page: number;
  shown: number;
  total: number;
  loading: boolean;
  focusFirstActivity: () => void;
}) {
  const offset = (page - 1) * PAGE_SIZE;
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <nav aria-label="Pages" className="@container mt-5 flex flex-wrap items-center justify-between gap-4">
      <span className="text-muted-foreground">
        {loading ? `Loading page ${page}` : `${offset + 1}-${offset + shown} of ${total}`}
      </span>
      <div className="flex items-center gap-2">
        <PageLink page={page - 1} enabled={page > 1} loading={loading} focusFirstActivity={focusFirstActivity}>
          Previous
        </PageLink>
        {last > 1 && (
          <ol className="hidden items-center gap-1 @lg:flex">
            {pageItems(page, last).map((item) =>
              typeof item === "number" ? (
                <li key={item}>
                  <Link
                    to="/activities"
                    search={(previous) => ({ ...previous, activity: undefined, page: item > 1 ? item : undefined })}
                    activeOptions={{ exact: true }}
                    aria-current={item === page ? "page" : undefined}
                    aria-label={`Page ${item}`}
                    className={NUMBER}
                  >
                    {item}
                  </Link>
                </li>
              ) : (
                <li key={item} aria-hidden className="px-1 text-muted-foreground">
                  …
                </li>
              ),
            )}
          </ol>
        )}
        <PageLink
          page={page + 1}
          enabled={offset + shown < total}
          loading={loading}
          focusFirstActivity={focusFirstActivity}
        >
          Next
        </PageLink>
      </div>
    </nav>
  );
}

function PageLink({
  page,
  enabled,
  loading,
  focusFirstActivity,
  children,
}: {
  page: number;
  enabled: boolean;
  loading: boolean;
  focusFirstActivity: () => void;
  children: ReactNode;
}) {
  const link = useRef<HTMLAnchorElement>(null);
  const restore = useRef(false);
  // Loading and reaching the end of the list both replace the link with a button.
  const rememberLink = useCallback((node: HTMLAnchorElement | null) => {
    if (!node) return;
    link.current = node;
    return () => {
      restore.current = node === document.activeElement;
      link.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    if (loading || !restore.current) return;
    restore.current = false;
    // Leave focus alone if the user moved on while the page loaded.
    if (document.activeElement !== document.body) return;
    if (link.current) link.current.focus({ preventScroll: true });
    else focusFirstActivity();
  }, [enabled, loading, focusFirstActivity]);

  if (!enabled || loading) {
    return <Button disabled>{children}</Button>;
  }
  return (
    <Button asChild>
      <Link
        ref={rememberLink}
        to="/activities"
        search={(previous) => ({ ...previous, activity: undefined, page: page > 1 ? page : undefined })}
        activeOptions={{ exact: true }}
      >
        {children}
      </Link>
    </Button>
  );
}
