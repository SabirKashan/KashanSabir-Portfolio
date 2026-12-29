"use client";

import { useEffect, useRef, useState } from "react";
import { goalRange, paceOf, splitsOf } from "@/lib/pacing";
import { bibSize, drawRunnerBib, groundOf, looks, type Look } from "@/lib/pictures/runner-bib";
import { formatDuration } from "@/lib/results/duration";
import { shareFile } from "./share-file";

interface RacePlannerProps {
  race: { slug: string; name: string; city: string };
  /** The place and the day, for the bib. */
  where: string;
  distances: { id: string; name: string; km: number }[];
  urdu: boolean;
  site: string;
  texts: Record<
    | "name" | "nameHint" | "defaultName" | "distance" | "goal" | "myGoal" | "look" | "pace" | "km" | "splits" | "splitsNote"
    | "finish" | "share" | "save" | "alt" | "note" | "mark" | "time",
    string
  > & { looks: Record<Look, string> };
}

/** Put a goal on a slider, and the bib, the pace and the split times follow. Nothing goes to the server. */
export function RacePlanner({ race, where, distances, urdu, site, texts }: RacePlannerProps) {
  const [name, setName] = useState("");
  const [id, setId] = useState(distances[0].id);
  const [look, setLook] = useState<Look>("navy");
  const [goals, setGoals] = useState<Record<string, number>>({});
  const canvas = useRef<HTMLCanvasElement>(null);

  const distance = distances.find((one) => one.id === id)!;
  const range = goalRange(distance.km);
  const goal = goals[id] ?? range.start;
  const pace = formatDuration(paceOf(distance.km, goal));
  const time = formatDuration(goal);
  const shown = name.trim() || texts.defaultName;

  useEffect(() => {
    let old = false;
    const style = getComputedStyle(document.documentElement);
    const font = (variable: string) => style.getPropertyValue(variable).trim();
    const nastaliq = font("--font-nastaliq");
    const fonts = { number: `${font("--font-condensed")}, ${nastaliq}, sans-serif`, text: `${font("--font-barlow")}, ${nastaliq}, sans-serif` };
    const draw = () => {
      const context = canvas.current?.getContext("2d");
      if (old || !context) return;
      drawRunnerBib(context, {
        site,
        race: race.name,
        city: race.city,
        goalLabel: texts.myGoal,
        goal: time,
        facts: `${distance.name} · ${where}`,
        name: shown,
        note: texts.note,
        look,
        urdu,
        fonts,
      });
    };
    draw();
    // A canvas does not wait for a font, so draw again when the fonts are there.
    const words = `${site}${race.name}${texts.myGoal}${distance.name}${where}${shown}${texts.note}`;
    Promise.all([document.fonts.load(`700 80px ${fonts.number}`, words), document.fonts.load(`600 40px ${fonts.text}`, words)]).then(draw, draw);
    return () => {
      old = true;
    };
  }, [race, where, distance, urdu, site, texts, look, time, shown]);

  const file = `${race.slug}-bib.png`;
  const picture = () => new Promise<Blob | null>((resolve) => canvas.current!.toBlob(resolve, "image/png"));
  async function save() {
    const blob = await picture();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement("a"), { href: url, download: file }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  async function share() {
    const blob = await picture();
    await shareFile(blob && new File([blob], file, { type: "image/png" }), () => void save());
  }

  return (
    <>
      <div className="grid items-start gap-6 md:grid-cols-2">
        <canvas
          ref={canvas}
          {...bibSize}
          role="img"
          aria-label={texts.alt.replace("{name}", shown).replace("{time}", time)}
          className="h-auto w-full rounded-card border border-line md:sticky md:top-4"
        />

        <div className="space-y-6">
          <div>
            <label htmlFor="runner" className="font-semibold">
              {texts.name}
            </label>
            <p id="runner-hint" className="mb-2 text-sm text-soft">
              {texts.nameHint}
            </p>
            <input id="runner" aria-describedby="runner-hint" className="field" dir="auto" maxLength={24} autoComplete="given-name" value={name} onChange={(event) => setName(event.target.value)} />
          </div>

          <fieldset>
            <legend className="mb-2 font-semibold">{texts.distance}</legend>
            <div className="flex flex-wrap gap-2">
              {distances.map((one) => (
                <label key={one.id} className="choice">
                  <input type="radio" name="distance" checked={one.id === id} onChange={() => setId(one.id)} />
                  <span className="button px-4">{one.name}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="goal" className="font-semibold">
              {texts.goal}
            </label>
            <p aria-hidden className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 font-number font-bold rtl:leading-loose">
              <span className="text-6xl leading-none tabular-nums">{time}</span>
              <span className="text-2xl text-soft">{texts.pace.replace("{pace}", pace)}</span>
            </p>
            <input
              id="goal"
              type="range"
              dir="ltr"
              className="slider"
              min={range.min}
              max={range.max}
              step={range.step}
              value={goal}
              aria-valuetext={`${time}, ${texts.pace.replace("{pace}", pace)}`}
              onChange={(event) => setGoals({ ...goals, [id]: Number(event.target.value) })}
            />
          </div>

          <fieldset>
            <legend className="mb-2 font-semibold">{texts.look}</legend>
            <div className="flex flex-wrap gap-2">
              {looks.map((one) => (
                <label key={one} className="choice">
                  <input type="radio" name="look" checked={one === look} onChange={() => setLook(one)} />
                  <span className="button px-4">
                    <span aria-hidden className="size-5 rounded-full border-2 border-card" style={{ background: groundOf(one) }} />
                    {texts.looks[one]}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={share} className="button button-main flex-1">
              {texts.share}
            </button>
            <button type="button" onClick={save} className="button flex-1">
              {texts.save}
            </button>
          </div>
        </div>
      </div>

      <section className="mt-10">
        <h2 className="heading-line text-3xl">{texts.splits}</h2>
        <p className="mt-2 mb-4 text-soft">{texts.splitsNote}</p>
        <table className="panel w-full border-separate border-spacing-0 overflow-hidden">
          <thead className="sr-only">
            <tr>
              <th scope="col">{texts.mark}</th>
              <th scope="col">{texts.time}</th>
            </tr>
          </thead>
          <tbody>
            {splitsOf(distance.km, goal).map((split, i, all) => {
              const last = i === all.length - 1;
              return (
                <tr key={split.km} className={last ? "bg-ink text-card" : "odd:bg-page"}>
                  <th scope="row" className="px-4 py-2 text-start font-semibold">
                    {last ? texts.finish : texts.km.replace("{km}", String(split.km))}
                  </th>
                  <td className="px-4 py-2 text-end font-number text-2xl leading-tight font-bold tabular-nums">{formatDuration(split.seconds)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </>
  );
}
