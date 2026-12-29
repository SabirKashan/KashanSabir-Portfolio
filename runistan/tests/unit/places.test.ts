import { describe, expect, it } from "vitest";
import { findPlace, matchPlaces, nearestPlace } from "@/lib/places";

const place = (slug: string, name: string, name_ur: string, lat = 0, lng = 0) => ({ slug, name, name_ur, lat, lng });
const places = [
  place("lahore", "Lahore", "لاہور", 31.52, 74.36),
  place("mirpur", "Mirpur", "میرپور", 33.15, 73.75),
  place("mirpur-khas", "Mirpur Khas", "میرپور خاص", 25.53, 69.01),
  place("mingora-swat", "Mingora (Swat)", "مینگورہ (سوات)", 34.77, 72.36),
  place("bahrain-swat", "Bahrain (Swat)", "بحرین (سوات)", 35.21, 72.55),
  place("dera-ghazi-khan", "Dera Ghazi Khan", "ڈیرہ غازی خان", 30.05, 70.63),
];
const slugs = (text: string) => matchPlaces(places, text).map(({ slug }) => slug);

describe("finding a town by its name", () => {
  it("knows English and Urdu, and does not mind capitals, spaces or an Arabic keyboard", () => {
    for (const text of ["Lahore", " LAHORE ", "لاہور", "لاهور"]) expect(findPlace(places, text)?.slug, text).toBe("lahore");
    expect(findPlace(places, "dera-ghazi  khan")?.slug).toBe("dera-ghazi-khan");
  });

  it("puts the whole name first, then the start of a name, then a word in it", () => {
    expect(slugs("mirpur")).toEqual(["mirpur", "mirpur-khas"]);
    expect(slugs("gha")).toEqual(["dera-ghazi-khan"]);
    expect(slugs("ahore")).toEqual([]);
  });

  it("never guesses between two towns", () => {
    expect(findPlace(places, "mirpur")?.slug).toBe("mirpur");
    expect(findPlace(places, "mi")).toBeNull();
    expect(findPlace(places, "Swat")).toBeNull();
    expect(slugs("سوات")).toEqual(["mingora-swat", "bahrain-swat"]);
  });

  it("finds nothing for an empty or unknown text", () => {
    expect([slugs(""), slugs(" - "), slugs("Paris")]).toEqual([[], [], []]);
    expect(findPlace(places, "")).toBeNull();
  });
});

describe("the nearest town", () => {
  it("takes the closest one", () => {
    expect(nearestPlace(places, { lat: 31.4, lng: 74.2 })?.slug).toBe("lahore");
    expect(nearestPlace(places, { lat: 35.4, lng: 72.6 })?.slug).toBe("bahrain-swat");
  });
  it("finds none for a phone in another country", () => {
    expect(nearestPlace(places, { lat: 51.5, lng: -0.1 })).toBeNull();
    expect(nearestPlace([], { lat: 31.4, lng: 74.2 })).toBeNull();
  });
});
