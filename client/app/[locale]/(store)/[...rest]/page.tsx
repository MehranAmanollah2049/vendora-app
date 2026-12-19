import { notFound } from "next/navigation";

/** Every URL no other page answers. Without it, Next would show its own 404
 * outside the storefront frame. */
export default function UnknownPage() {
  notFound();
}
