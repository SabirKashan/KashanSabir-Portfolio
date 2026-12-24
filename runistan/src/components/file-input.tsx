"use client";

import type { ComponentProps } from "react";

/** A file field that says right away when a file is too big for the server. */
export function FileInput({ maxBytes, tooBig, ...props }: ComponentProps<"input"> & { maxBytes: number; tooBig: string }) {
  return (
    <input
      type="file"
      onChange={({ currentTarget }) => {
        const size = currentTarget.files?.[0]?.size ?? 0;
        currentTarget.setCustomValidity(size > maxBytes ? tooBig : "");
        currentTarget.reportValidity();
      }}
      {...props}
    />
  );
}
