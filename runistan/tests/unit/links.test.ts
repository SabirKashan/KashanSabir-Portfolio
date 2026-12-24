import { describe, expect, it } from "vitest";
import { hasContactDetails } from "@/lib/contact-details";
import { calendarFile, googleCalendarLink, mapLink, safePath, whatsAppShare } from "@/lib/links";

const event = { id: "race-1", title: "Margalla Trail; 5K, 10K", day: "2027-01-31", place: "Trail 4 Parking, Pir Sohawa Road", url: "http://localhost:3000/races/x" };

describe("links", () => {
  it("opens WhatsApp with the text and the link", () => {
    expect(whatsAppShare("Run & hike", "http://localhost:3000/runs/1?a=b")).toBe("https://wa.me/?text=Run%20%26%20hike%0Ahttp%3A%2F%2Flocalhost%3A3000%2Fruns%2F1%3Fa%3Db");
  });

  it("uses the club's map, or searches for the meeting point", () => {
    expect(mapLink({ map_url: "https://maps.app.goo.gl/x", meeting_point: "Gate 1" }, "Islamabad")).toBe("https://maps.app.goo.gl/x");
    expect(mapLink({ map_url: null, meeting_point: "Pak Farid Park, E-7" }, "Islamabad")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Pak%20Farid%20Park%2C%20E-7%2C%20Islamabad%2C%20Pakistan",
    );
  });

  it("adds a race to the calendar as a whole day", () => {
    expect(googleCalendarLink(event)).toContain("dates=20270131%2F20270201");
    const file = calendarFile(event, new Date("2026-12-24T10:00:00Z"));
    expect(file).toContain("DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201\r\n");
    expect(file).toContain("SUMMARY:Margalla Trail\\; 5K\\, 10K\r\n");
    expect(file.split("\r\n").every((line) => Buffer.byteLength(line) <= 75)).toBe(true);
  });

  it("folds long lines in a calendar file", () => {
    const file = calendarFile({ ...event, title: "میراتھن ".repeat(20) }, new Date());
    expect(file.split("\r\n").every((line) => Buffer.byteLength(line) <= 75)).toBe(true);
    expect(file.replace(/\r\n /g, "")).toContain("میراتھن ".repeat(20).trimEnd());
  });

  it("only goes to a path on this site after sign-in", () => {
    expect(safePath("/runs/1?x=2#top")).toBe("/runs/1?x=2#top");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "javascript:alert(1)", "", null, ["/a"]]) {
      expect(safePath(bad, "/me"), String(bad)).toBe("/me");
    }
  });
});

describe("contact details in a text", () => {
  it("finds phone numbers and emails, and leaves race talk alone", () => {
    for (const text of ["0300 1234567", "0300-1234567", "+92 300 1234567", "923001234567", "0092 300 1234567", "۰۳۰۰۱۲۳۴۵۶۷", "me@example.com"]) {
      expect(hasContactDetails(text), text).toBe(true);
    }
    for (const text of ["Ali Khan", "5K in 25:31", "2027-01-17", "Runner 100200", "PKR 4,000", "علی خان"]) {
      expect(hasContactDetails(text), text).toBe(false);
    }
  });
});
