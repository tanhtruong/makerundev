import { createRootRoute, Outlet, useLocation } from "@tanstack/react-router";
import { useLayoutEffect, useRef } from "react";

import { AppHeader } from "@/components/layouts/app-header";
import { Page, PageHeading } from "@/components/layouts/page";
import { useMotion } from "@/hooks/use-motion";

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
});

function RootLayout() {
  const path = useLocation({ select: (location) => location.pathname });
  const previous = useRef(path);
  const main = useRef<HTMLElement>(null);
  const motion = useMotion();
  useLayoutEffect(() => {
    const changed = previous.current !== path;
    previous.current = path;
    if (!motion || !changed) return;
    const entrance = main.current?.animate(
      [
        { opacity: 0.45, translate: "0 12px" },
        { opacity: 1, translate: "0 0" },
      ],
      motion,
    );
    return () => entrance?.cancel();
  }, [path, motion]);
  return (
    <>
      <AppHeader />
      <main ref={main}>
        <Outlet />
      </main>
    </>
  );
}

function NotFound() {
  return (
    <Page>
      <PageHeading>Page not found</PageHeading>
      <p className="text-muted-foreground">
        There is nothing at this address.{" "}
        <a href="/activities" className="text-foreground underline">
          Go to your activities
        </a>
        .
      </p>
    </Page>
  );
}
