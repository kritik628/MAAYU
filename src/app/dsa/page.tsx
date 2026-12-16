import { Suspense } from "react";
import { getSheet } from "@/lib/dsa/queries";
import { SheetView } from "./SheetView";

export const metadata = { title: "DSA · Senior" };

export default function DsaPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading sheet…</p>}>
      <Sheet />
    </Suspense>
  );
}

async function Sheet() {
  const { steps, extras } = await getSheet();
  if (!steps.length) {
    return (
      <p className="text-muted">
        The sheet isn&apos;t imported yet. Run <code className="font-mono">npm run db:seed</code>.
      </p>
    );
  }
  return <SheetView steps={steps} extras={extras} />;
}
