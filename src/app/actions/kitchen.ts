"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { parseAvatar } from "@/lib/kitchen/avatar";
import { parseInviteCode, parseName } from "@/lib/kitchen/validate";
import { createClient } from "@/lib/supabase/server";

export type KitchenFormState = { error: string | null };

const BAD_NAME = "Enter a name of up to 30 characters.";
const FAILED = "Something went wrong. Try again.";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Uses the current session, or starts an anonymous one, and saves the profile. */
async function signInAs(
  supabase: Client,
  name: string,
  avatar: string | null,
): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let userId = user?.id;
  if (!userId) {
    const { data, error } = await supabase.auth.signInAnonymously({
      options: { data: { name } },
    });
    if (error || !data.user) return null;
    userId = data.user.id;
  }

  const { error } = await supabase
    .from("profiles")
    .update({ display_name: name, ...(avatar && { avatar_url: avatar }) })
    .eq("id", userId);
  return error ? null : userId;
}

export async function createKitchen(
  _previous: KitchenFormState,
  formData: FormData,
): Promise<KitchenFormState> {
  const name = parseName(formData.get("name"));
  const kitchenName = parseName(formData.get("kitchen"));
  if (!name || !kitchenName) return { error: BAD_NAME };

  const supabase = await createClient();
  const avatar = parseAvatar(formData.get("avatar"));
  if (!(await signInAs(supabase, name, avatar))) return { error: FAILED };

  const { error } = await supabase
    .from("kitchens")
    .insert({ name: kitchenName });
  if (error) return { error: FAILED };

  // The form lives in the slide-up panel, so stay put and re-render it.
  refresh();
  return { error: null };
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
  const avatar = parseAvatar(formData.get("avatar"));
  if (!(await signInAs(supabase, name, avatar))) return { error: FAILED };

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

  redirect("/?kitchen=open");
}

export async function setAvatar(value: string): Promise<KitchenFormState> {
  const avatar = parseAvatar(value);
  if (!avatar) return { error: FAILED };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: FAILED };

  const { error } = await supabase
    .from("profiles")
    .update({ avatar_url: avatar })
    .eq("id", user.id);
  if (error) return { error: FAILED };

  refresh();
  return { error: null };
}

/** Leaves every kitchen, so an older one doesn't take its place. */
export async function leaveKitchen(): Promise<KitchenFormState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: FAILED };

  const { error } = await supabase
    .from("kitchen_members")
    .delete()
    .eq("user_id", user.id);
  if (error) return { error: FAILED };

  refresh();
  return { error: null };
}
