import type { Metadata } from "next";
import { Suspense } from "react";
import { InviteButton } from "@/components/invite-button";
import { KitchenForm } from "@/components/kitchen-form";
import { PageShell } from "@/components/page-shell";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your kitchen · Grocery Slots" };

type Membership = {
  kitchens: { id: string; name: string; invite_code: string };
};
type Member = { user_id: string; profiles: { display_name: string | null } };

async function Kitchen() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return <KitchenForm />;

  const { data: membership, error } = await supabase
    .from("kitchen_members")
    .select("kitchens(id, name, invite_code)")
    .eq("user_id", user.id)
    .order("joined_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    return (
      <p role="alert">Couldn't load your kitchen. Refresh to try again.</p>
    );
  }
  if (!membership) return <KitchenForm />;

  const { kitchens: kitchen } = membership as unknown as Membership;
  const { data, error: membersError } = await supabase
    .from("kitchen_members")
    .select("user_id, profiles(display_name)")
    .eq("kitchen_id", kitchen.id)
    .order("joined_at");
  if (membersError) {
    return (
      <p role="alert">Couldn't load your kitchen. Refresh to try again.</p>
    );
  }
  const members = data as unknown as Member[];

  return (
    <>
      <h2 className="text-xl font-semibold">{kitchen.name}</h2>
      <ul className="flex flex-col gap-1">
        {members.map((member) => (
          <li key={member.user_id}>
            {member.profiles.display_name ?? "Cook"}
            {member.user_id === user.id ? " (you)" : ""}
          </li>
        ))}
      </ul>
      {members.length < 2 ? <InviteButton code={kitchen.invite_code} /> : null}
    </>
  );
}

export default function KitchenPage() {
  return (
    <PageShell title="Your kitchen">
      <Suspense fallback={<p>Loading…</p>}>
        <Kitchen />
      </Suspense>
    </PageShell>
  );
}
