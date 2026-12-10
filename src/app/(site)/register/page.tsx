import { redirect } from "next/navigation";

export default async function RegisterShim({ searchParams }: { searchParams: Promise<{ err?: string; ref?: string }> }) {
  const { err, ref } = await searchParams;
  const q = new URLSearchParams({ auth: "register" });
  if (err) q.set("err", err);
  if (ref) q.set("ref", ref);
  redirect("/?" + q.toString());
}
