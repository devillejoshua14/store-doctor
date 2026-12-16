import type { Metadata } from "next";
import StoreForm from "@/components/StoreForm";

export const metadata: Metadata = { title: "Audit your store · Store Doctor" };

export default function AuditPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="mb-2 text-3xl font-bold">Audit your store</h1>
      <p className="mb-8 text-neutral-700">Type in your store details. Nothing is fetched from your store page.</p>
      <StoreForm />
    </main>
  );
}
