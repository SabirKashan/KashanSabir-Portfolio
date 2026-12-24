type Param = string | string[] | undefined;

/** The first value of a search parameter. An address can hold the same one twice. */
export const one = (value: Param): string | undefined => (Array.isArray(value) ? value[0] : value);

/** A page number from an address. Anything strange is page 1. */
export function pageNumber(value: Param): number {
  const number = Number(one(value));
  return Number.isInteger(number) && number >= 1 && number <= 1000 ? number : 1;
}

/** Adds the parameters that have a value to a path. */
export function pathWith(path: string, params: Record<string, string | number | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== "") query.set(name, String(value));
  }
  return query.size > 0 ? `${path}?${query}` : path;
}
