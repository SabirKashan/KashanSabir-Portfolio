import "server-only";

interface Answer<T> {
  data: T | null;
  error: { message: string; code?: string } | null;
}

/** Gives the rows of a query. A failed query stops the page, so an error never looks like "no races". */
export async function rows<T>(query: PromiseLike<Answer<T[]>>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(`The database said: ${error.message}`);
  return data ?? [];
}

export async function firstRow<T>(query: PromiseLike<Answer<T[]>>): Promise<T | null> {
  return (await rows(query))[0] ?? null;
}

export const isId = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
