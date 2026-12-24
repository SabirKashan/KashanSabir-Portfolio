"use client";

import { createContext, startTransition, useActionState, useContext, type ComponentProps, type ReactNode } from "react";
import type { FormAction } from "@/lib/forms";

const Sending = createContext(false);

/** A form that a server action answers. It also works before the scripts of the page have loaded. */
export function ActionForm({ action, className, children }: { action: FormAction; className?: string; children: ReactNode }) {
  const [state, send, sending] = useActionState(action, null);
  return (
    <form
      action={send}
      className={className}
      // React empties a form after its action. Sending it by hand keeps what someone typed.
      onSubmit={(event) => {
        event.preventDefault();
        if (sending) return;
        const { submitter } = event.nativeEvent as SubmitEvent;
        const data = new FormData(event.currentTarget, submitter);
        startTransition(() => send(data));
      }}
    >
      <Sending value={sending}>
        {children}
        <div role="status">
          {state && (
            <p className={`mt-3 rounded-card border-2 bg-card px-4 py-3 font-semibold ${state.ok ? "border-good" : "border-bad"}`}>
              {state.message}
            </p>
          )}
        </div>
        {/* Can hold a second button, such as "Save" under the preview of an import. */}
        {state?.details}
      </Sending>
    </form>
  );
}

/** The button stays in place while the form is on its way, so the focus does not jump. */
export function SendButton({ sendingText, children, ...props }: ComponentProps<"button"> & { sendingText: string }) {
  const sending = useContext(Sending);
  return (
    <button type="submit" aria-disabled={sending || undefined} {...props}>
      {sending ? sendingText : children}
    </button>
  );
}
