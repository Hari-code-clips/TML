import { redirect } from "next/navigation";

/**
 * Root page — redirects to /explore (the primary lifecycle tab).
 * Spec §E.1: anonymous prospect lands on /explore.
 */
export default function RootPage() {
  redirect("/explore");
}
