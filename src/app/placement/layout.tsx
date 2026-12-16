import { Suspense } from "react";
import { SubNav } from "./ui";

export const metadata = { title: "Placement · Senior" };

export default function PlacementLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <h1 className="font-serif text-2xl">Placement</h1>
        <Suspense fallback={<div className="h-[37px] border-b border-line" />}>
          <SubNav />
        </Suspense>
      </header>
      {children}
    </div>
  );
}
