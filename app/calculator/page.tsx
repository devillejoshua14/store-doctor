import type { Metadata } from "next";
import Calculator from "@/components/Calculator";

export const metadata: Metadata = { title: "Revenue calculator · Store Doctor" };

export default function CalculatorPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="mb-2 text-3xl font-bold">Revenue calculator</h1>
      <p className="mb-8 text-neutral-700">See what your store could earn in a month. Everything stays in your browser.</p>
      <Calculator />
    </main>
  );
}
