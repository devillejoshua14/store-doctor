import Link from "next/link";

// Placeholder until the Phase 9 landing page.
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-16">
      <h1 className="mb-4 text-4xl font-bold">Store Doctor</h1>
      <Link href="/audit" className="underline">
        Audit your store
      </Link>
    </main>
  );
}
