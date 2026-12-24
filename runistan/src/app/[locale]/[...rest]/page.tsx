import { notFound } from "next/navigation";

/** Every other address. Without this page Next.js would show its own error page, without our layout. */
export default function UnknownPage() {
  notFound();
}
