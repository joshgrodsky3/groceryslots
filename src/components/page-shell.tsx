import Link from "next/link";
import type { ReactNode } from "react";

export function PageShell({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <main className="flex w-full max-w-md flex-col items-center gap-8 text-center">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <div className="on-enamel flex w-full flex-col items-center gap-4 rounded-3xl border-8 border-navy bg-enamel px-4 py-6 text-navy">
          {children}
        </div>
        <Link
          className="min-h-11 text-sm text-mist underline underline-offset-4"
          href="/"
        >
          Back to the slots
        </Link>
      </main>
    </div>
  );
}
