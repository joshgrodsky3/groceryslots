import { connection } from "next/server";
import { KitchenForm } from "@/components/kitchen-form";
import { type Cook, VersusCard } from "@/components/versus-card";
import { parseAvatar } from "@/lib/kitchen/avatar";
import { createClient } from "@/lib/supabase/server";

type Membership = {
  kitchens: { id: string; name: string; invite_code: string };
};
type Member = {
  user_id: string;
  profiles: { display_name: string | null; avatar_url: string | null };
};

const LOAD_FAILED = (
  <p role="alert">Couldn't load your kitchen. Refresh to try again.</p>
);

/** The panel body: the create form, or your kitchen's versus card. */
export async function KitchenContent() {
  // Per-request: never bake this into the static page.
  await connection();
  // No database configured (e2e runs on the spin fixture).
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return <KitchenForm />;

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
  if (error) return LOAD_FAILED;
  if (!membership) return <KitchenForm />;

  const { kitchens: kitchen } = membership as unknown as Membership;
  const { data, error: membersError } = await supabase
    .from("kitchen_members")
    .select("user_id, profiles(display_name, avatar_url)")
    .eq("kitchen_id", kitchen.id)
    .order("joined_at");
  if (membersError) return LOAD_FAILED;

  const cooks: Cook[] = (data as unknown as Member[]).map((member) => ({
    id: member.user_id,
    name: member.profiles.display_name ?? "Cook",
    avatar: parseAvatar(member.profiles.avatar_url),
  }));
  const you = cooks.find((cook) => cook.id === user.id);
  if (!you) return LOAD_FAILED;

  return (
    <VersusCard
      inviteCode={kitchen.invite_code}
      kitchenId={kitchen.id}
      kitchenName={kitchen.name}
      partner={cooks.find((cook) => cook.id !== user.id) ?? null}
      you={you}
    />
  );
}
