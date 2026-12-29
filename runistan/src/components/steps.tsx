import type { ReactNode } from "react";

/** How something works, in a few steps, next to a drawing. */
export function Steps({ art, title, steps, children }: { art: ReactNode; title: string; steps: string[]; children?: ReactNode }) {
  return (
    <section className="rise mt-6 grid items-center gap-6 rounded-card bg-ink px-5 py-7 text-card sm:grid-cols-[auto_1fr] sm:px-8">
      {art}
      <div>
        <h2 className="text-4xl rtl:text-3xl">{title}</h2>
        <ol className="mt-4 space-y-3">
          {steps.map((step, i) => (
            <li key={step} className="flex items-start gap-3">
              <span aria-hidden className="grid size-8 flex-none place-items-center rounded-full bg-main font-number text-xl leading-none font-bold text-ink">
                {i + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
        {children && <div className="mt-5">{children}</div>}
      </div>
    </section>
  );
}
