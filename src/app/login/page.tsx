import { Suspense } from "react";
import { connection } from "next/server";
import { googleEnabled, passwordEnabled } from "@/lib/auth";
import { LoginForm } from "./form";

export const metadata = { title: "Sign in · Maayu" };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-xs space-y-6 pt-12">
      <header className="space-y-1 text-center">
        <h1 className="font-serif text-3xl">Maayu</h1>
        <p className="text-sm text-muted">This copy is private. Sign in to continue.</p>
      </header>
      <Suspense>
        <Options />
      </Suspense>
    </div>
  );
}

/** Read at request time, so turning sign-in on or off needs no rebuild. */
async function Options() {
  await connection();
  return <LoginForm google={googleEnabled()} password={passwordEnabled()} />;
}
