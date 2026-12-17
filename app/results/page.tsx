import type { Metadata } from "next";
import Results from "@/components/Results";

export const metadata: Metadata = { title: "Your results · Store Doctor" };

export default function ResultsPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="mb-8 text-3xl font-bold">Your store audit</h1>
      <Results />
    </main>
  );
}
