"use client";

import { AVATARS } from "@/lib/kitchen/avatar";

const TILE =
  "flex aspect-square items-center justify-center rounded-xl border text-2xl";
const SELECTED = "border-2 border-navy bg-butter";
const UNSELECTED = "border-navy/25";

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
          className={`${TILE} ${avatar === value ? SELECTED : UNSELECTED}`}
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
            className={`${TILE} ${avatar === value ? SELECTED : UNSELECTED} cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-navy`}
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
