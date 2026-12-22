"use client";

import { useActionState } from "react";
import {
  createKitchen,
  joinKitchen,
  type KitchenFormState,
} from "@/app/actions/kitchen";
import { MAX_NAME_LENGTH } from "@/lib/kitchen/validate";

const INITIAL: KitchenFormState = { error: null };

const INPUT =
  "h-12 w-full rounded-xl border border-zinc-300 bg-white px-4 text-base text-zinc-950 focus-visible:outline-2 focus-visible:outline-amber-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50";

function Field({ name, label }: { name: string; label: string }) {
  return (
    <label className="flex w-full flex-col gap-1 text-left text-sm font-medium">
      {label}
      <input
        className={INPUT}
        maxLength={MAX_NAME_LENGTH}
        name={name}
        required
        type="text"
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

  return (
    <form action={action} className="flex w-full max-w-xs flex-col gap-4">
      <Field label="Your name" name="name" />
      {code ? (
        <input name="code" type="hidden" value={code} />
      ) : (
        <Field label="Kitchen name" name="kitchen" />
      )}
      <button
        className="h-12 rounded-full bg-zinc-950 font-semibold text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950"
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
