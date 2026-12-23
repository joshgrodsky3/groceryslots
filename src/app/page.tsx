import { Suspense } from "react";
import { KitchenContent } from "@/components/kitchen-content";
import { KitchenSheet } from "@/components/kitchen-sheet";
import { SlotMachine } from "@/components/slot-machine";

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-1 flex-col items-center px-4 py-4 has-[[data-kitchen]]:py-2">
      <main className="group/main flex w-full max-w-md flex-1 flex-col items-center gap-4 text-center has-[[data-kitchen]]:gap-3">
        <header className="flex flex-col items-center gap-3 group-has-[[data-kitchen]]/main:sr-only max-[359px]:group-has-[[data-with-lever]]/main:pr-11">
          <h1 className="text-4xl font-bold tracking-tight group-has-[[data-kitchen]]/main:sr-only sm:text-5xl">
            Grocery Slots
          </h1>
        </header>

        <SlotMachine />

        <KitchenSheet>
          <Suspense fallback={<p>Loading…</p>}>
            <KitchenContent />
          </Suspense>
        </KitchenSheet>
      </main>
    </div>
  );
}
