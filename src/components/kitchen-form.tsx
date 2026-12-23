"use client";

import { useActionState, useState } from "react";
import {
  createKitchen,
  joinKitchen,
  type KitchenFormState,
} from "@/app/actions/kitchen";
import { AvatarField } from "@/components/avatar-picker";
import { AVATARS } from "@/lib/kitchen/avatar";
import { setSolo } from "@/lib/kitchen/solo";
import { MAX_NAME_LENGTH } from "@/lib/kitchen/validate";
import { BUTTER } from "@/lib/ui";

const INITIAL: KitchenFormState = { error: null };

const INPUT =
  "h-12 w-full rounded-xl border-2 border-navy/40 bg-white px-4 text-base text-navy";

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
    <form
      action={action}
      className="flex w-full max-w-xs flex-col gap-4"
      // A new kitchen is for playing in, even after an earlier solo spell.
      onSubmit={() => setSolo(false)}
    >
      <Field label="Your name" name="name" />
      {code ? (
        <input name="code" type="hidden" value={code} />
      ) : (
        <Field label="Kitchen name" name="kitchen" />
      )}
      <AvatarField onChange={setAvatar} value={avatar} />
      <button className={BUTTER} disabled={pending} type="submit">
        {code ? "Join kitchen" : "Create kitchen"}
      </button>
      {state.error ? (
        <p className="text-sm font-semibold text-[#a11d1d]" role="alert">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
