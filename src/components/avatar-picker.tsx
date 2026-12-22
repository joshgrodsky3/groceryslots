"use client";

import { AVATARS } from "@/lib/kitchen/avatar";

const TILE =
  "flex aspect-square items-center justify-center rounded-xl border text-2xl";
const SELECTED =
  "border-amber-400 bg-amber-400/20 shadow-[0_0_14px_-2px] shadow-amber-400/70";
const UNSELECTED = "border-zinc-300 dark:border-zinc-700";

/** Change-avatar grid for an existing cook. */
export function AvatarPicker({
  value,
  disabled,
  onPick,
}: {
  value: string | null;
  disabled: boolean;
  onPick: (avatar: string) => void;
}) {
  return (
    <fieldset className="grid w-full grid-cols-6 gap-2" disabled={disabled}>
      <legend className="sr-only">Pick your avatar</legend>
      {AVATARS.map((avatar) => (
        <button
          aria-pressed={avatar === value}
          className={`${TILE} ${avatar === value ? SELECTED : UNSELECTED} focus-visible:outline-2 focus-visible:outline-amber-500`}
          key={avatar}
          onClick={() => onPick(avatar)}
          type="button"
        >
          {avatar}
        </button>
      ))}
    </fieldset>
  );
}

/** The same grid as radio buttons, submitted with the create and join forms. */
export function AvatarField({
  value,
  onChange,
}: {
  value: string;
  onChange: (avatar: string) => void;
}) {
  return (
    <fieldset className="w-full text-left">
      <legend className="mb-1 text-sm font-medium">Your avatar</legend>
      <div className="grid grid-cols-6 gap-2">
        {AVATARS.map((avatar) => (
          <label
            className={`${TILE} ${avatar === value ? SELECTED : UNSELECTED} cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-amber-500`}
            key={avatar}
          >
            <input
              checked={avatar === value}
              className="sr-only"
              name="avatar"
              onChange={() => onChange(avatar)}
              type="radio"
              value={avatar}
            />
            {avatar}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
