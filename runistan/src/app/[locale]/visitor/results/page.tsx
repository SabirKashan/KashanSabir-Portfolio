import { generateMetadata as describe } from "@/app/[locale]/results/page";

export { default } from "@/app/[locale]/results/page";

export const dynamic = "force-static";
export const revalidate = 300;

/** Next.js refuses to read the search for the title of a ready-made page. This one has no search at all. */
export const generateMetadata = (props: PageProps<"/[locale]/results">) =>
  describe({ ...props, searchParams: Promise.resolve({}) });
