import type { ReactNode } from "react";

/** What a server action answers to its form. Null means that the page itself shows what changed. */
export type FormState = {
  ok: boolean;
  message: string;
  /** More to show under the message, such as the preview of an import. */
  details?: ReactNode;
} | null;

export type FormAction = (state: FormState, data: FormData) => Promise<FormState>;
