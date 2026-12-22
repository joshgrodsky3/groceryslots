"use server";

import { redirect } from "next/navigation";
import { parseInviteCode, parseName } from "@/lib/kitchen/validate";
import { createClient } from "@/lib/supabase/server";

export type KitchenFormState = { error: string | null };

const BAD_NAME = "Enter a name of up to 30 characters.";
const FAILED = "Something went wrong. Try again.";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Uses the current session, or starts an anonymous one, and saves the name. */
async function signInAs(
  supabase: Client,
  name: string,
): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const { data, error } = await supabase.auth.signInAnonymously({
      options: { data: { name } },
    });
    return error ? null : (data.user?.id ?? null);
  }

  const { error } = await supabase
    .from("profiles")
    .update({ display_name: name })
    .eq("id", user.id);
  return error ? null : user.id;
}

export async function createKitchen(
  _previous: KitchenFormState,
  formData: FormData,
): Promise<KitchenFormState> {
  const name = parseName(formData.get("name"));
  const kitchenName = parseName(formData.get("kitchen"));
  if (!name || !kitchenName) return { error: BAD_NAME };

  const supabase = await createClient();
  if (!(await signInAs(supabase, name))) return { error: FAILED };

  const { error } = await supabase
    .from("kitchens")
    .insert({ name: kitchenName });
  if (error) return { error: FAILED };

  redirect("/kitchen");
}

export async function joinKitchen(
  _previous: KitchenFormState,
  formData: FormData,
): Promise<KitchenFormState> {
  const name = parseName(formData.get("name"));
  const code = parseInviteCode(formData.get("code"));
  if (!name) return { error: BAD_NAME };
  if (!code) return { error: "That invite link isn't valid." };

  const supabase = await createClient();
  if (!(await signInAs(supabase, name))) return { error: FAILED };

  const { error } = await supabase.rpc("join_kitchen", { code });
  if (error) {
    if (error.message.includes("kitchen is full")) {
      return { error: "That kitchen already has two cooks." };
    }
    if (error.message.includes("invalid invite code")) {
      return { error: "That invite link isn't valid." };
    }
    return { error: FAILED };
  }

  redirect("/kitchen");
}
