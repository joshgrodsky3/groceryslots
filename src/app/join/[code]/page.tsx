import type { Metadata } from "next";
import { Suspense } from "react";
import { KitchenForm } from "@/components/kitchen-form";
import { PageShell } from "@/components/page-shell";
import { SpringIn } from "@/components/spring-in";
import { parseInviteCode } from "@/lib/kitchen/validate";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Join a kitchen · Grocery Slots" };

async function Join({ params }: { params: Promise<{ code: string }> }) {
  const code = parseInviteCode((await params).code);
  if (!code) return <p role="alert">That invite link isn't valid.</p>;
  return (
    <>
      <CurrentKitchen code={code} />
      <KitchenForm code={code} />
    </>
  );
}

/** Joining switches kitchens, so say which one you'd be leaving behind. */
async function CurrentKitchen({ code }: { code: string }) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("kitchen_members")
    .select("kitchens(name, invite_code)")
    .eq("user_id", user.id)
    .order("joined_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const current = data?.kitchens as unknown as {
    name: string;
    invite_code: string;
  } | null;
  if (!current || current.invite_code === code) return null;
  return (
    <p className="mb-4 text-sm font-medium">
      You're in “{current.name}” now. Joining will switch you to this new
      kitchen.
    </p>
  );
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
