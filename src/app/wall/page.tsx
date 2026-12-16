import { Wall } from "./wall";

export const metadata = { title: "Poster wall · Maayu" };

export default function WallPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-3xl">Poster wall</h1>
        <p className="text-sm text-muted">Lines worth keeping in view. Tap ♡ on the ones that hit; find them again under Saved.</p>
      </header>
      <Wall />
    </div>
  );
}
