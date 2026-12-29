import type { ComponentProps, ReactNode } from "react";
import { getTranslate } from "@/i18n/server";
import { cityName, type City } from "@/lib/data/places";
import { SendButton } from "./action-form";
import { PhotoInput, ScreenshotInput } from "./photo-field";
import { PlaceInput } from "./place-input";

const looks = { plain: "button", main: "button button-main", bad: "button button-bad" };

/** The button that sends a form. Only one button on a screen gets the "main" look. */
export async function Submit({
  look = "plain",
  className = "",
  ...props
}: Omit<ComponentProps<typeof SendButton>, "sendingText"> & { look?: keyof typeof looks }) {
  const t = await getTranslate();
  return <SendButton sendingText={t("form.sending")} className={`${looks[look]} ${className}`} {...props} />;
}

interface Labelled {
  name: string;
  label: ReactNode;
  hint?: ReactNode;
  optional?: boolean;
  /** Only needed when a page has two forms with the same field. */
  form?: string;
}

async function Label({ id, label, hint, optional }: Omit<Labelled, "name"> & { id: string }) {
  const t = await getTranslate();
  return (
    <div className="mb-1.5">
      <label htmlFor={id} className="font-semibold">
        {label}
        {optional && <span className="ms-1.5 font-normal text-soft">{t("form.optional")}</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-soft">
          {hint}
        </p>
      )}
    </div>
  );
}

const idOf = ({ form = "field", name }: Labelled) => `${form}-${name}`;
const describe = (field: Labelled) => (field.hint ? `${idOf(field)}-hint` : undefined);

export function TextField({ label, hint, optional, form, ...input }: Labelled & ComponentProps<"input">) {
  const field = { name: input.name, label, hint, optional, form };
  return (
    <div>
      <Label id={idOf(field)} label={label} hint={hint} optional={optional} />
      <input id={idOf(field)} aria-describedby={describe(field)} required={!optional} className="field" {...input} />
    </div>
  );
}

export function PhotoField({ label, hint, optional, form, ...input }: Labelled & ComponentProps<"input">) {
  const field = { name: input.name, label, hint, optional, form };
  return (
    <div>
      <Label id={idOf(field)} label={label} hint={hint} optional={optional} />
      <PhotoInput id={idOf(field)} aria-describedby={describe(field)} required={!optional} {...input} />
    </div>
  );
}

/** The screenshot of a run, which also fills in the numbers of the form. */
export function ScreenshotField({ label, hint, optional, form, ...input }: Labelled & ComponentProps<typeof ScreenshotInput>) {
  const field = { name: input.name, label, hint, optional, form };
  return (
    <div>
      <Label id={idOf(field)} label={label} hint={hint} optional={optional} />
      <ScreenshotInput id={idOf(field)} aria-describedby={describe(field)} required={!optional} {...input} />
    </div>
  );
}

export function TextArea({ label, hint, optional, form, ...input }: Labelled & ComponentProps<"textarea">) {
  const field = { name: input.name, label, hint, optional, form };
  return (
    <div>
      <Label id={idOf(field)} label={label} hint={hint} optional={optional} />
      <textarea id={idOf(field)} aria-describedby={describe(field)} required={!optional} className="field" {...input} />
    </div>
  );
}

/** Any town in Pakistan, by its name. */
export async function PlaceField({ city, label, hint, optional, form, ...input }: Omit<Labelled, "label"> & { label: string; city?: City; placeholder?: string }) {
  const t = await getTranslate();
  const field = { name: input.name, label, hint, optional, form };
  const id = idOf(field);
  return (
    <div>
      <Label id={id} label={label} hint={hint} optional={optional} />
      <PlaceInput
        id={id}
        aria-describedby={describe(field)}
        listLabel={label}
        required={!optional}
        locale={t.locale}
        defaultValue={city && cityName(t.locale, city)}
        unknownText={t("place.unknown")}
        {...input}
      />
    </div>
  );
}

export interface Option {
  value: string;
  label: string;
}

export function SelectField({
  label,
  hint,
  form,
  options,
  empty,
  ...input
}: Omit<Labelled, "optional"> & ComponentProps<"select"> & { options: Option[]; /** The text for "no choice". */ empty?: string }) {
  const field = { name: input.name, label, hint, form };
  return (
    <div>
      <Label id={idOf(field)} label={label} hint={hint} />
      <select id={idOf(field)} aria-describedby={describe(field)} className="field" {...input}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

const box = "size-6 shrink-0 accent-ink";

export function CheckField({ label, hint, form, ...input }: Omit<Labelled, "optional"> & ComponentProps<"input">) {
  const field = { name: input.name, label, hint, form };
  return (
    <div>
      <label className="flex min-h-12 items-center gap-3 font-semibold">
        <input type="checkbox" value="yes" aria-describedby={describe(field)} className={box} {...input} />
        <span>{label}</span>
      </label>
      {hint && (
        <p id={`${idOf(field)}-hint`} className="ms-9 text-sm text-soft">
          {hint}
        </p>
      )}
    </div>
  );
}

export function RadioField({ label, hint, name, options, defaultValue }: Omit<Labelled, "optional" | "form"> & { options: Option[]; defaultValue?: string }) {
  return (
    <fieldset aria-describedby={hint ? `field-${name}-hint` : undefined}>
      <legend className="font-semibold">{label}</legend>
      {hint && (
        <p id={`field-${name}-hint`} className="text-sm text-soft">
          {hint}
        </p>
      )}
      <div className="flex flex-wrap gap-x-8">
        {options.map((option) => (
          <label key={option.value} className="flex min-h-12 items-center gap-3">
            <input type="radio" name={name} value={option.value} defaultChecked={option.value === defaultValue} className={box} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
