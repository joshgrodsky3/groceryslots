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
    <div className="flex flex-1 flex-col items-center justify-center bg-zinc-50 px-4 py-16 text-zinc-950 dark:bg-black dark:text-zinc-50">
      <main className="flex w-full max-w-md flex-col items-center gap-8 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {children}
        <Link className="text-sm underline" href="/">
          Back to the slots
        </Link>
      </main>
    </div>
  );
}
