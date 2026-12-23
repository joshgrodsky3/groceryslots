/** The metal and enamel colours of the machine, shared so lever and cabinet always match. */
export const GOLD = {
  shine: "#fff8d6",
  light: "#f7da7c",
  mid: "#d8a532",
  dark: "#9c6c14",
  edge: "#6e4a0b",
} as const;

export const RED = {
  shine: "#ffd3d3",
  light: "#ff4d55",
  mid: "#d20f20",
  dark: "#72030f",
} as const;

/** Reel faces. */
export const CREAM = { light: "#fffcef", base: "#fbefc8" } as const;

/** Lettering on gold and cream; both pass 4.5:1 on every surface that carries text. */
export const INK = { strong: "#2e1c00", soft: "#5a400a" } as const;

/** The same colours as CSS variables (--gold-mid, --ink-soft...), for the styles in globals.css. */
export const PALETTE_VARS: Record<string, string> = Object.fromEntries(
  Object.entries({ gold: GOLD, red: RED, cream: CREAM, ink: INK }).flatMap(
    ([family, shades]) =>
      Object.entries(shades).map(([shade, hex]) => [
        `--${family}-${shade}`,
        hex,
      ]),
  ),
);
