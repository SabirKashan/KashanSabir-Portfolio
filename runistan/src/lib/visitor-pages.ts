/**
 * The pages that are the same for every visitor without an account. Each one has a ready-made copy under
 * app/[locale]/visitor. A page about one person, such as a profile or a result, is never here.
 */
const pages = [
  /^\/(races|runs|clubs|challenges|league|results|best-time|about|privacy)?$/,
  /^\/(races|clubs|challenges|best-time|ramadan|runs)\/[\w-]+$/,
  /^\/races\/[\w-]+\/plan$/,
];

/** What WhatsApp, Facebook and others add to a link. It changes nothing on the page. */
const isNoise = (name: string) => /^(utm_\w+|fbclid|gclid|igsh|igshid|_rsc)$/.test(name);

/** "path" has no language in front. A page with a filter or a search in its address is made for that visit. */
export const hasReadyPage = (path: string, search: URLSearchParams) =>
  pages.some((page) => page.test(path)) && [...search.keys()].every(isNoise);
