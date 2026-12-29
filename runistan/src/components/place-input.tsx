"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type ComponentProps } from "react";
import { localePath, type Locale } from "@/i18n/config";
import { findPlace, matchPlaces, nearestPlace, type Spot } from "@/lib/places";

const SHOWN = 6;

let loading: Promise<Spot[]> | null = null;
/** Loads the list once for all fields of a page. After a failure the next try starts again. */
const loadPlaces = () =>
  (loading ??= fetch("/places.json")
    .then((answer) => (answer.ok ? (answer.json() as Promise<Spot[]>) : Promise.reject(new Error("No list of places"))))
    .catch((error) => {
      loading = null;
      throw error;
    }));

interface PlaceInputProps extends Omit<ComponentProps<"input">, "defaultValue" | "onChange"> {
  locale: Locale;
  defaultValue?: string;
  /** The name of the list of suggestions. */
  listLabel: string;
  /** What to do when no town has this name. */
  unknownText: string;
  onPick?: (place: Spot) => void;
}

/**
 * A field for a town. It suggests names while someone types, in English and Urdu. The form sends the text
 * itself, and the server finds the town in it, so the field also works without scripts.
 */
export function PlaceInput({ locale, defaultValue = "", listLabel, unknownText, onPick, ...input }: PlaceInputProps) {
  const listId = useId();
  const [text, setText] = useState(defaultValue);
  const [places, setPlaces] = useState<Spot[] | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const nameOf = (place: Spot) => (locale === "ur" ? place.name_ur : place.name);
  const matches = places ? matchPlaces(places, text) : [];
  const shown = open ? matches.slice(0, SHOWN) : [];
  const isUnknown = places !== null && text.trim().length > 2 && matches.length === 0;

  const load = () => {
    if (!places) loadPlaces().then(setPlaces, () => {});
  };
  const pick = (place: Spot) => {
    setText(nameOf(place));
    setOpen(false);
    setActive(-1);
    onPick?.(place);
  };

  return (
    <div className="relative">
      <input
        {...input}
        type="text"
        role="combobox"
        aria-expanded={shown.length > 0}
        aria-controls={shown.length > 0 ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        dir="auto"
        maxLength={80}
        className="field"
        value={text}
        onFocus={load}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          load();
          setText(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={(event) => {
          if (shown.length === 0) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((active + step + shown.length + (active < 0 && step < 0 ? 1 : 0)) % shown.length);
          } else if (event.key === "Enter" && shown[active]) {
            event.preventDefault();
            pick(shown[active]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {shown.length > 0 && <ul
        id={listId}
        role="listbox"
        aria-label={listLabel}
        className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-button border-2 border-ink bg-card text-ink shadow-lg"
      >
        {shown.map((place, i) => (
          <li
            key={place.slug}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            className={`flex min-h-12 cursor-pointer items-center justify-between gap-4 px-3 ${i === active ? "bg-page" : "hover:bg-page"}`}
            // The field keeps the focus, so the list does not close before the tap counts.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => pick(place)}
          >
            <span className="font-semibold">{nameOf(place)}</span>
            <bdi lang={locale === "ur" ? "en" : "ur"} className="text-sm text-soft">
              {locale === "ur" ? place.name : place.name_ur}
            </bdi>
          </li>
        ))}
      </ul>}
      <p role="status" className={isUnknown ? "mt-1.5 text-sm font-semibold" : "sr-only"}>
        {isUnknown && unknownText}
      </p>
    </div>
  );
}

interface TownFinderProps {
  locale: Locale;
  /** The page of a town: /best-time/chitral or /ramadan/chitral. */
  target: "best-time" | "ramadan";
  isMain: boolean;
  id: string;
  texts: { label: string; hint: string; show: string; near: string; looking: string; denied: string; far: string; unknown: string };
}

/** Opens the page of any town: by its name, or by the place where the phone is. */
export function TownFinder({ locale, target, isMain, id, texts }: TownFinderProps) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const open = (place: Spot) => router.push(localePath(locale, `/${target}/${place.slug}`));

  const findMe = () => {
    if (busy) return;
    if (!navigator.geolocation) return setStatus(texts.denied);
    setBusy(true);
    setStatus(texts.looking);
    const stop = (message: string | null) => {
      setBusy(false);
      setStatus(message);
    };
    // The phone compares its own place with the list. The place is never sent anywhere.
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        loadPlaces().then(
          (places) => {
            const place = nearestPlace(places, { lat: coords.latitude, lng: coords.longitude });
            stop(place ? null : texts.far);
            if (place) open(place);
          },
          () => stop(texts.denied),
        ),
      () => stop(texts.denied),
      { maximumAge: 600_000, timeout: 15_000 },
    );
  };

  return (
    <form
      action={localePath(locale, "/best-time")}
      onSubmit={(event) => {
        // A name that is clear opens at once. For the rest the page shows what it found.
        const typed = String(new FormData(event.currentTarget).get("town") ?? "");
        event.preventDefault();
        const search = new URLSearchParams({ town: typed, ...(target === "ramadan" && { for: target }) });
        const ask = () => router.push(localePath(locale, `/best-time?${search}`));
        loadPlaces().then((places) => {
          const place = findPlace(places, typed);
          if (place) open(place);
          else ask();
        }, ask);
      }}
    >
      {target === "ramadan" && <input type="hidden" name="for" value="ramadan" />}
      <label htmlFor={id} className="font-semibold">
        {texts.label}
      </label>
      <p id={`${id}-hint`} className="mb-1.5 text-sm text-soft">
        {texts.hint}
      </p>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <PlaceInput id={id} name="town" aria-describedby={`${id}-hint`} listLabel={texts.label} required enterKeyHint="search" locale={locale} unknownText={texts.unknown} onPick={open} />
        <button className={`button ${isMain ? "button-main" : ""} self-start`}>{texts.show}</button>
      </div>
      <button type="button" onClick={findMe} aria-disabled={busy || undefined} className="link link-row">
        {texts.near}
      </button>
      <p role="status" className="text-sm font-semibold">
        {status}
      </p>
    </form>
  );
}
