"use client";

import { useActionState, useState } from "react";
import {
  createKitchen,
  joinKitchen,
  type KitchenFormState,
} from "@/app/actions/kitchen";
import { AvatarField } from "@/components/avatar-picker";
import { AVATARS } from "@/lib/kitchen/avatar";
import { MAX_NAME_LENGTH } from "@/lib/kitchen/validate";

const INITIAL: KitchenFormState = { error: null };

const INPUT =
  "h-12 w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-950 focus-visible:outline-2 focus-visible:outline-amber-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50";

function Field({ name, label }: { name: string; label: string }) {
  // Controlled, so a failed submit doesn't clear what was typed.
  const [value, setValue] = useState("");
  return (
    <label className="flex w-full flex-col gap-1 text-left text-sm font-medium">
      {label}
      <input
        className={INPUT}
        maxLength={MAX_NAME_LENGTH}
        name={name}
        onChange={(event) => setValue(event.target.value)}
        required
        type="text"
        value={value}
      />
    </label>
  );
}

/** Creates a kitchen, or joins one when an invite code is given. */
export function KitchenForm({ code }: { code?: string }) {
  const [state, action, pending] = useActionState(
    code ? joinKitchen : createKitchen,
    INITIAL,
  );
  const [avatar, setAvatar] = useState<string>(AVATARS[0]);

  return (
    <form action={action} className="flex w-full max-w-xs flex-col gap-4">
      <Field label="Your name" name="name" />
      {code ? (
        <input name="code" type="hidden" value={code} />
      ) : (
        <Field label="Kitchen name" name="kitchen" />
      )}
      <AvatarField onChange={setAvatar} value={avatar} />
      <button
        className="h-12 rounded-full bg-amber-400 font-semibold text-zinc-950 shadow-[0_0_24px_-4px] shadow-amber-400/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:opacity-40"
        disabled={pending}
        type="submit"
      >
        {code ? "Join kitchen" : "Create kitchen"}
      </button>
      {state.error ? (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
