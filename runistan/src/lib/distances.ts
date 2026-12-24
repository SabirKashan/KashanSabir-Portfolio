import { distanceGroups } from "@/config/running";

export type DistanceGroup = (typeof distanceGroups)[number]["key"] | "kids" | "other";

/** The filter on the race calendar, in this order. */
export const distanceFilter: DistanceGroup[] = ["5k", "10k", "half", "full", "longer", "kids", "other"];

/** Puts a distance in a group. A 21K counts as a half and a 42K as a full marathon. */
export function groupOf(distance: { km: number | null; is_kids?: boolean }): DistanceGroup {
  if (distance.is_kids) return "kids";
  const { km } = distance;
  if (km === null) return "other";
  return distanceGroups.find(({ from, to }) => km >= from && km <= to)?.key ?? "other";
}
