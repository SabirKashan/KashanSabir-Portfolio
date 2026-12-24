"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

/**
 * A link that shows a thin bar at the top of the screen while the next page is on its way.
 * Links do not load pages ahead of time, because runners pay for their mobile data.
 */
export function PendingLink({ children, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link prefetch={false} {...props}>
      {children}
      <PendingBar />
    </Link>
  );
}

function PendingBar() {
  const { pending } = useLinkStatus();
  return pending ? <span className="link-bar" aria-hidden /> : null;
}
