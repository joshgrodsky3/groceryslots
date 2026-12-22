import type { Metadata } from "next";
import { Suspense } from "react";
import { KitchenForm } from "@/components/kitchen-form";
import { PageShell } from "@/components/page-shell";
import { SpringIn } from "@/components/spring-in";
import { parseInviteCode } from "@/lib/kitchen/validate";

export const metadata: Metadata = { title: "Join a kitchen · Grocery Slots" };

async function Join({ params }: { params: Promise<{ code: string }> }) {
  const code = parseInviteCode((await params).code);
  if (!code) return <p role="alert">That invite link isn't valid.</p>;
  return <KitchenForm code={code} />;
}

export default function JoinPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return (
    <PageShell title="Join a kitchen">
      <SpringIn>
        <Suspense fallback={<p>Loading…</p>}>
          <Join params={params} />
        </Suspense>
      </SpringIn>
    </PageShell>
  );
}
