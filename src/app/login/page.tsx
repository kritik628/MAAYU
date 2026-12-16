import { Suspense } from "react";
import { LoginForm } from "./form";

export const metadata = { title: "Unlock · Senior" };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-xs space-y-6 pt-12">
      <header className="space-y-1 text-center">
        <h1 className="font-serif text-2xl">Senior</h1>
        <p className="text-sm text-muted">This copy is private. Enter the app password.</p>
      </header>
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
