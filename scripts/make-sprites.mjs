// Draws the ingredient sprites. Run: node scripts/make-sprites.mjs
// Writes public/sprites/*.svg and src/lib/spin/sprites.json (ingredient name -> file).
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

const INK = "#4a3426";
const S = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;

const path = (d, fill) => `<path d="${d}" fill="${fill}" ${S}/>`;
const line = (d, color = INK, w = 2) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const circ = (x, y, r, fill) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${S}/>`;
const ell = (x, y, rx, ry, fill, rot = 0) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" transform="rotate(${rot} ${x} ${y})" ${S}/>`;
const rect = (x, y, w, h, r, fill) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${S}/>`;
const dot = (x, y, r, fill) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const dots = (pts, r, fill) => pts.map(([x, y]) => dot(x, y, r, fill)).join("");
const at = (x, y, k, body) =>
  `<g transform="translate(${x} ${y}) scale(${k}) translate(-32 -32)">${body}</g>`;

// ---- small pictures, used alone or on a label -------------------------------
const pile = (fill, r = 6) =>
  [
    [20, 42],
    [32, 44],
    [44, 42],
    [26, 33],
    [39, 32],
    [32, 23],
  ]
    .map(([x, y]) => circ(x, y, r, fill))
    .join("");
const beans = (fill) =>
  [
    [21, 24, -30],
    [41, 22, 35],
    [31, 36, 10],
    [19, 45, 40],
    [44, 42, -40],
  ]
    .map(
      ([x, y, a]) =>
        ell(x, y, 10, 7, fill, a) + line(`M${x - 3} ${y}h6`, "#ffffff", 1.5),
    )
    .join("");
const pepper = (fill) =>
  path("M42 18c8 8 2 30-28 38 6-8 12-12 14-24 1-10 8-17 14-14z", fill) +
  line("M41 18c0-6 4-9 9-10", "#4f7d32", 4);
const leaf = (fill, x = 32, y = 32, a = 0) =>
  `<g transform="rotate(${a} ${x} ${y})">${path(`M${x} ${y - 24}c18 10 18 34 0 48c-18-14-18-38 0-48z`, fill)}${line(`M${x} ${y - 16}v38`, "#ffffff", 1.5)}</g>`;
const fish = (fill) =>
  path("M8 32c10-18 30-18 40 0c-10 18-30 18-40 0z", fill) +
  path("M46 32l12-12v24z", fill) +
  dot(19, 28, 2.5, INK);
const citrus = (fill) =>
  ell(32, 34, 23, 18, fill, -20) +
  path("M50 20c4-6 8-4 8-4-1 5-4 7-6 8z", "#6b9b3a");
const chili = pepper("#d8392b");
const garlicBulb = (fill) =>
  path(
    "M32 10c2 10 20 14 20 30c0 10-10 14-20 14s-20-4-20-14c0-16 18-20 20-30z",
    fill,
  ) + line("M32 20c-8 10-10 22-6 32M32 20c8 10 10 22 6 32", "#8a7a66", 1.5);
const cube = (top, side, front) =>
  path("M10 22L32 12l22 10l-22 10z", top) +
  path("M10 22v22l22 11V32z", front) +
  path("M54 22v22L32 55V32z", side);

// ---- containers ------------------------------------------------------------
const label = (motif) =>
  rect(18, 29, 28, 22, 4, "#fff7e6") + at(32, 40, 0.34, motif);
const jar = (fill, motif, lid = "#d8a23a") =>
  rect(14, 17, 36, 41, 9, fill) + rect(17, 7, 30, 11, 3, lid) + label(motif);
const bottle = (fill, motif, cap = "#c9402f") =>
  path(
    "M26 16h12v6c8 4 10 8 10 14v20q0 4-4 4H20q-4 0-4-4V36c0-6 2-10 10-14z",
    fill,
  ) +
  rect(25, 5, 14, 11, 2, cap) +
  at(32, 45, 0.72, label(motif));
const can = (fill, motif) =>
  rect(14, 13, 36, 44, 4, fill) + ell(32, 13, 18, 5, "#cfd4d8") + label(motif);
const tin = (fill, motif) =>
  rect(6, 18, 52, 30, 10, "#cfd4d8") +
  rect(11, 23, 42, 20, 6, fill) +
  at(32, 33, 0.38, motif);
const bag = (fill, motif) =>
  path("M14 8h36l-3 8c5 12 6 28 3 42H14c-3-14-2-30 3-42z", fill) +
  line("M17 16h30", INK, 2) +
  label(motif);
const bowl = (fill, bits) =>
  path("M12 32c2-14 38-14 40 0z", fill) +
  bits +
  path("M7 32h50c0 16-11 24-25 24S7 48 7 32z", "#5d8fb8");
const grain = (fill, speck) =>
  bowl(
    fill,
    dots(
      [
        [22, 27],
        [28, 24],
        [35, 26],
        [42, 28],
        [31, 29],
        [38, 22],
        [17, 30],
        [47, 30],
      ],
      2,
      speck,
    ),
  );
const noodles = (color) =>
  bowl(
    color,
    line("M14 29q6-9 12 0t12 0t12 0M18 24q5-6 10 0t10 0t9 0", INK, 1.5),
  );

// ---- meats and seafood -----------------------------------------------------
const mince = (fill, fat) =>
  rect(7, 36, 50, 18, 5, "#e8e4da") +
  path("M11 40c-2-12 8-12 10-16c3-8 16-9 20-2c10 0 14 8 11 18z", fill) +
  line("M19 33q4-4 8 0t8 0M27 26q4-4 8 0M38 35q4-4 8 0", fat, 2.5);
const shrimp = (fill) =>
  path(
    "M50 20C34 4 8 16 10 36c2 16 20 22 32 14l-5-9c-8 4-15 0-15-8c0-9 12-13 20-5z",
    fill,
  ) +
  path("M37 41l14 1l-3 12l-6-4z", "#e2604a") +
  line("M20 20l8 9M13 30l10 3M18 44l8-6", "#ffffff", 1.5) +
  dot(45, 20, 2.5, INK);
const fillet = (fill, stripe) =>
  path("M6 40c8-16 28-22 50-18c2 10-2 20-12 22c-14 3-28 6-38-4z", fill) +
  line("M18 33q6 7 4 13M28 28q7 8 5 17M39 25q7 8 5 18", stripe, 2.5);
const chop = (fill, fat) =>
  path(
    "M14 18c14-12 40-6 40 14c0 18-16 24-28 20c-6-2-6-8-12-10c-8-4-8-18 0-24z",
    fat,
  ) +
  path(
    "M19 23c11-9 29-4 29 10c0 13-12 17-21 14c-4-2-5-7-9-9c-5-3-5-10 1-15z",
    fill,
  ) +
  circ(27, 32, 4, "#f6ecd9");
const layered = (a, b) =>
  path("M8 24l40-8l8 6v24l-40 8l-8-6z", a) +
  line("M9 32l8 5l38-8M9 41l8 5l38-8", b, 4) +
  line("M16 29v24M16 29l39-8", INK, 2);
const sausage = (fill) =>
  [
    [24, 22],
    [34, 34],
    [44, 46],
  ]
    .map(
      ([x, y]) =>
        ell(x - 2, y - 2, 19, 7, fill, -28) +
        line(`M${x - 12} ${y}q8-8 18-10`, "#ffffff", 1.5),
    )
    .join("");
const florets = (fill, stem) =>
  path("M22 36h20l-4 20H26z", stem) +
  [
    [18, 32],
    [46, 32],
    [25, 21],
    [39, 21],
    [32, 30],
  ]
    .map(([x, y]) => circ(x, y, 11, fill))
    .join("");
const head = (fill, vein) =>
  circ(32, 33, 23, fill) +
  line("M32 54c0-18-8-28-18-32M32 54c0-20 8-30 18-34M32 54V13", vein, 2);
const spears = (fill, tip) =>
  [20, 32, 44]
    .map(
      (x) =>
        rect(x - 4, 18, 8, 40, 4, fill) +
        path(`M${x} 4c7 8 6 14 0 18c-6-4-7-10 0-18z`, tip),
    )
    .join("") + rect(12, 40, 40, 7, 3, "#d9a94f");
const bulb = (body, top) =>
  line("M27 30L18 6M32 30V5M37 30l9-22", top, 5) +
  path("M32 24c14 0 22 8 22 18s-10 15-22 15s-22-5-22-15s8-18 22-18z", body) +
  line("M24 30q-6 12 0 24M40 30q6 12 0 24", "#8faa72", 1.5);
const log = (white, green) =>
  [
    [-7, 0],
    [8, 3],
  ]
    .map(
      ([dx, dy]) =>
        `<g transform="rotate(35 32 32) translate(${dx} ${dy})">${rect(26, 26, 12, 32, 6, white)}${path("M26 28L18 4l12 10l2-12l3 12l11-9l-8 25z", green)}</g>`,
    )
    .join("");

// ---- the ingredients -------------------------------------------------------
const art = {
  // produce
  beets:
    line("M32 24L20 5M32 24l2-20M32 24L47 8", "#3f7d3a", 4) +
    path(
      "M32 20c14 0 21 8 21 17s-10 16-19 17l-2 8l-2-8c-9-1-19-8-19-17s7-17 21-17z",
      "#8e2457",
    ) +
    line("M19 34q5-8 13-8", "#d98ab0", 2.5),
  "brussels-sprouts": head("#7fae45", "#cfe59a"),
  cabbage: head("#a9cf7a", "#eef7d8"),
  cauliflower:
    path("M8 30c2 22 14 28 24 28s22-6 24-28l-12 8H20z", "#6b9b3a") +
    florets("#f4ecd4", "#f4ecd4"),
  zucchini:
    ell(32, 32, 29, 10, "#3f7a35", -38) +
    line("M15 45L46 20M22 46L50 24", "#8fc26a", 2) +
    rect(51, 9, 8, 8, 2, "#b8a35a"),
  "butternut-squash":
    path(
      "M27 10h11c-1 12 2 16 7 22c8 10 6 26-13 26S11 42 19 32c6-6 9-10 8-22z",
      "#e8b56a",
    ) + rect(29, 4, 7, 7, 2, "#7a8b3a"),
  leeks: log("#f1f4e0", "#4f8a3c"),
  fennel: bulb("#eef4df", "#6b9b3a"),
  artichokes:
    rect(28, 46, 8, 14, 3, "#6f8f4a") +
    path(
      "M32 6c16 10 24 24 20 34c-4 12-36 12-40 0C8 30 16 16 32 6z",
      "#8aa85a",
    ) +
    line(
      "M15 34q8 10 17 0q9 10 17 0M21 22q5 9 11 0q6 9 11 0M24 45q8 7 16 0",
      INK,
      2,
    ),
  "artichoke-hearts": jar(
    "#d9e3a8",
    path("M32 8c18 12 22 40 0 46C10 48 14 20 32 8z", "#8aa85a") +
      line("M20 34q12 14 24 0", INK, 5),
  ),
  asparagus: spears("#7ea94a", "#5c7f33"),
  "green-beans": [0, 11, 22]
    .map(
      (d) =>
        line(`M${10 + d} 52C${14 + d} 34 ${20 + d} 22 ${32 + d} 10`, INK, 9) +
        line(
          `M${10 + d} 52C${14 + d} 34 ${20 + d} 22 ${32 + d} 10`,
          "#5f9e3f",
          5,
        ),
    )
    .join(""),
  okra: [-18, 18]
    .map(
      (a) =>
        `<g transform="rotate(${a} 32 40)">${path("M25 16h14l-7 44z", "#6fa146")}${line("M32 18v36", "#c5e09a", 1.5)}${rect(27, 9, 10, 8, 2, "#a8b85a")}</g>`,
    )
    .join(""),
  "cremini-mushrooms":
    path("M25 34h14l3 20q-10 6-20 0z", "#efe3cc") +
    path("M7 34C8 6 56 6 57 34q-25 8-50 0z", "#a8764a") +
    line("M17 24q6-9 15-9", "#d9b48a", 3),
  shiitake:
    path("M27 36h10l1 18q-6 4-12 0z", "#e6d5b8") +
    path("M5 36C8 8 56 8 59 36q-27 8-54 0z", "#6e4527") +
    line("M26 17l6 7l7-8M16 27l6 2M43 28l6-3", "#d9b48a", 2.5),
  // A wide, lumpy root with one cut slice. Keep it free of upright knobs and
  // paired rounds, which read badly.
  "fresh-ginger":
    path(
      "M6 33c0-6 7-7 10-3c-1-8 9-11 11-3c2-8 12-7 11 1c4-6 13-4 12 3c6-2 10 4 7 9c-4 7-12 5-15 2c-4 8-15 7-17 1c-5 5-13 3-12-3c-5 1-7-2-7-7z",
      "#d9b071",
    ) +
    line("M17 31q3 4 1 8M28 28q-1 6 2 10M39 29q1 4-1 7", "#9a7440", 1.5) +
    circ(46, 45, 12, "#f6dc8c") +
    line("M41 43l3 2M49 41l-1 3M45 50l1-3M51 47l-3-1", "#c9a24e", 1.5),
  radishes: [
    [22, 40],
    [43, 36],
  ]
    .map(
      ([x, y]) =>
        line(`M${x} ${y - 10}l-6-22M${x} ${y - 10}l6-20`, "#4f8a3c", 5) +
        circ(x, y, 12, "#dc3b5b") +
        line(`M${x} ${y + 12}l1 9`, INK, 2),
    )
    .join(""),
  "baby-bok-choy":
    path("M22 34C4 26 8 6 22 8c6 1 9 8 8 22z", "#4f8a3c") +
    path("M42 34c18-8 14-28 0-26c-6 1-9 8-8 22z", "#4f8a3c") +
    path("M32 4c14 6 10 22 4 28h-8c-6-6-10-22 4-28z", "#63a046") +
    path(
      "M20 26c4 8 8 6 12 4c4 2 8 4 12-4c2 18 0 30-12 30S18 44 20 26z",
      "#eef4df",
    ),
  "poblano-peppers":
    path("M20 18c6-5 18-5 24 0c10 8 2 30-12 42C18 48 10 26 20 18z", "#2f5d35") +
    line("M32 18c0-8 2-10 7-13", "#6b8f3a", 4) +
    line("M22 28q0 10 6 18", "#77a36b", 2),
  "lacinato-kale": leaf("#2f5b45", 24, 34, -18) + leaf("#3d7254", 40, 32, 18),
  durian:
    path(
      "M32 6l5 6l8-3l1 9l9 2l-4 8l8 6l-7 6l5 8l-9 2l-1 9l-8-3l-7 7l-7-7l-8 3l-1-9l-9-2l5-8l-7-6l8-6l-4-8l9-2l1-9l8 3z",
      "#a9a83a",
    ) + line("M22 24l4 6l4-6M36 24l4 6l4-6M29 40l4 6l4-6", INK, 1.5),
  // protein
  "chicken-breast":
    path(
      "M10 38c0-16 16-26 30-22c14 4 18 18 8 26c-12 10-38 12-38-4z",
      "#f3b9a8",
    ) + line("M20 34q10-12 24-8M24 42q10-8 22-8", "#ffffff", 2),
  "ground-turkey": mince("#e9a99a", "#fbe3dc"),
  "ground-beef": mince("#b8323a", "#f2b9b0"),
  "dried-lentils": bag("#d8c39a", at(32, 32, 1, pile("#8a7a3a", 8))),
  "red-lentils": grain("#e2733f", "#f7b58a"),
  "greek-yogurt":
    path("M15 20h34l-4 36q-13 5-26 0z", "#f4f7fb") +
    ell(32, 20, 19, 6, "#cfd9e8") +
    rect(17, 31, 30, 13, 2, "#4f86c6") +
    path("M24 17q8-12 16 0z", "#ffffff"),
  salmon: fillet("#f28a62", "#ffd2bd"),
  cod: fillet("#f1ede2", "#c9c0ab"),
  shrimp: shrimp("#f6a68c"),
  "frozen-shrimp": bag("#8cc4e8", shrimp("#f6a68c")),
  "firm-tofu": cube("#fffdf3", "#e6dfc6", "#f5efd9"),
  tempeh:
    cube("#e8d3a4", "#b8935a", "#d4b47a") +
    dots(
      [
        [24, 20],
        [34, 17],
        [41, 23],
        [29, 25],
        [17, 33],
        [24, 41],
        [19, 42],
        [26, 35],
        [40, 38],
        [46, 33],
        [39, 47],
        [47, 42],
      ],
      2.2,
      "#8a6434",
    ),
  "italian-sausage": sausage("#c4704f"),
  chorizo: sausage("#b02f22"),
  "pork-shoulder":
    path(
      "M10 30c0-14 18-18 30-14c16 4 18 14 14 24s-20 16-34 10S10 40 10 30z",
      "#e98f93",
    ) +
    line("M20 24q12-6 24 4", "#fbe8e4", 6) +
    line("M20 40q8-6 14 0t14-2", "#fbe8e4", 3),
  "pork-belly": layered("#e58a8e", "#fbeae4"),
  "pork-chop": chop("#e9999a", "#f8e3d6"),
  "pork-tenderloin":
    ell(30, 36, 24, 12, "#dd8c8a", -20) +
    circ(48, 28, 10, "#eaa6a0") +
    line("M45 28q3-4 6 0", "#fbe8e4", 2),
  "lamb-chops":
    path("M36 30L52 8l7 6l-15 23z", "#f6ecd9") +
    chop("#a83b46", "#f3ddd0").replace("<circle", "<circle opacity='0'"),
  halloumi:
    rect(8, 20, 48, 30, 6, "#f8eec2") +
    line("M18 24l10 22M30 24l10 22M42 24l10 22", "#a8692c", 4),
  "sea-scallops": [
    [22, 40],
    [43, 38],
    [32, 22],
  ]
    .map(
      ([x, y]) => ell(x, y, 13, 10, "#f7ead2") + ell(x, y - 3, 9, 5, "#d99a4a"),
    )
    .join(""),
  mussels: [-35, 5, 45]
    .map(
      (a) =>
        `<g transform="rotate(${a} 32 52)">${path("M32 54C18 40 20 14 32 10c12 4 14 30 0 44z", "#2b3556")}${line("M32 18q-6 12-2 26", "#8a9ac8", 2)}</g>`,
    )
    .join(""),
  "duck-breast":
    path("M8 34c6-18 34-22 46-8c6 8 2 18-8 22c-16 7-40 2-38-14z", "#9c3440") +
    path("M8 34c6-18 34-22 46-8c-14-4-34-2-46 8z", "#f0c98a") +
    line("M22 23l6 6M32 20l6 7M42 21l5 6", "#a8692c", 1.5),
  natto: bowl(
    "#a8763c",
    pile("#c6904a", 5) +
      line("M16 24q16-18 32-2M22 20q10 8 22-6", "#ffffff", 1),
  ),
  "rotisserie-chicken":
    ell(32, 40, 24, 16, "#c47a2c") +
    ell(14, 40, 6, 12, "#a85f1e", 30) +
    ell(50, 40, 6, 12, "#a85f1e", -30) +
    line("M22 32q10-7 22-1", "#f0b866", 3) +
    line("M26 25q-3-6 0-11M38 25q-3-6 0-11", "#cfcfcf", 2),
  "canned-tuna": tin("#2f6fa8", fish("#cfe6f5")),
  // pantry
  "crushed-tomatoes": can(
    "#c93a2c",
    circ(32, 34, 22, "#e8503a") +
      path("M32 14l6 8l10-4l-8 10H24l-8-10l10 4z", "#4f8a3c"),
  ),
  "olive-oil": bottle(
    "#b7b83a",
    ell(32, 36, 14, 19, "#5f7a2c") + dot(27, 28, 4, "#c5d98a"),
    "#3d5a2a",
  ),
  chickpeas: can("#e3b23c", pile("#e8cf8f", 9)),
  breadcrumbs: bowl(
    "#d9a95a",
    dots(
      [
        [18, 26],
        [24, 21],
        [31, 25],
        [38, 20],
        [44, 27],
        [28, 30],
        [36, 29],
        [49, 30],
        [15, 31],
      ],
      3,
      "#b8782c",
    ),
  ),
  "maple-syrup": bottle(
    "#a85a1e",
    path(
      "M32 8l6 14l10-4l-3 14l11 2l-14 10l2 8l-10-3v9h-4v-9l-10 3l2-8L8 34l11-2l-3-14l10 4z",
      "#c9402f",
    ),
    "#e0b14a",
  ),
  "coconut-milk": can(
    "#3f8f86",
    circ(32, 32, 22, "#7a4a2a") + circ(32, 32, 15, "#ffffff"),
  ),
  quinoa: grain("#eadbb0", "#b59455"),
  "egg-noodles": noodles("#f2cf5c"),
  couscous: grain("#efd58a", "#c9a53f"),
  "chicken-stock": bag(
    "#f0c24a",
    at(32, 34, 1, ell(30, 38, 20, 15, "#c47a2c") + circ(46, 24, 8, "#f6ecd9")),
  ),
  cornstarch: can(
    "#f2d857",
    path("M32 8c14 8 14 40 0 48c-14-8-14-40 0-48z", "#f5b82e") +
      line("M32 12v40M24 24h16M22 36h20", "#b9821a", 3),
  ),
  "peanut-butter": jar(
    "#c68a45",
    ell(25, 32, 12, 17, "#d9ab6a", -25) + ell(40, 34, 12, 17, "#c9984f", 25),
    "#c9402f",
  ),
  farro: grain("#c99a5b", "#8a6030"),
  "rice-noodles": noodles("#f6f4ec"),
  "sushi-rice":
    rect(9, 34, 46, 18, 9, "#fdfcf6") +
    path("M7 36c2-18 46-22 50-4c-14-6-34-4-50 4z", "#f28a62") +
    line("M18 28l6 5M30 24l6 7M43 25l5 5", "#ffd2bd", 2.5),
  tahini: jar("#e3c78a", at(32, 32, 1, beans("#f2e2b8")), "#8a6a3a"),
  "squid-ink-pasta": noodles("#2c2a33"),
  "young-jackfruit": can(
    "#6f9a3a",
    ell(32, 32, 18, 24, "#c5cf4a") +
      dots(
        [
          [26, 20],
          [38, 22],
          [30, 32],
          [40, 36],
          [26, 44],
          [36, 46],
        ],
        2.5,
        "#7a7a1e",
      ),
  ),
  "black-beans": can("#3a3a44", beans("#22222a")),
  "black-beans-dry": bag("#d8c39a", beans("#2a2a33")),
  barley: grain("#e6c98a", "#a9813f"),
  polenta: bowl("#f3c332", line("M18 27q14-10 28 0", "#fff1a8", 3)),
  "soy-sauce": bottle("#3a1f14", beans("#c9a15a"), "#c9402f"),
  "dijon-mustard": jar(
    "#d9a520",
    circ(32, 34, 20, "#e8c22a") +
      dots(
        [
          [24, 30],
          [38, 28],
          [30, 42],
          [42, 40],
        ],
        3,
        "#8a6a10",
      ),
    "#2f4a6a",
  ),
  "dried-cranberries": bag("#b83248", pile("#8e1c34", 8)),
  peanuts:
    path(
      "M24 8c12 0 14 12 10 18c10 2 20 12 16 22s-20 12-24 2c-2-6 2-10-4-14C10 30 10 8 24 8z",
      "#d9ab6a",
    ) + line("M18 16l12 10M16 24l8 6M32 36l12 12M40 34l8 8", "#9a7440", 1.5),
  // wildcard
  marshmallows: [
    [22, 42],
    [43, 40],
    [32, 22],
  ]
    .map(
      ([x, y]) =>
        rect(x - 11, y - 9, 22, 19, 7, "#fdf6f8") +
        ell(x, y - 8, 11, 4, "#f7d9e2"),
    )
    .join(""),
  "cheese-puffs": bag(
    "#e0442e",
    line("M14 40q4-22 24-14M24 50q18 4 28-14", "#f59a23", 11),
  ),
  sriracha:
    path(
      "M25 20h14c8 6 9 10 9 16v20q0 4-4 4H20q-4 0-4-4V36c0-6 1-10 9-16z",
      "#d8392b",
    ) +
    path("M27 20l3-16h4l3 16z", "#3f8f3a") +
    label(chili),
  pickles: jar(
    "#b9cf6a",
    ell(24, 32, 8, 22, "#5f8a2c", 10) + ell(41, 32, 8, 22, "#709a35", -10),
    "#8a8f96",
  ),
  gochujang:
    rect(12, 22, 40, 36, 7, "#c4281f") +
    rect(9, 13, 46, 11, 4, "#e0453a") +
    label(chili),
  kimchi: jar(
    "#e2572e",
    leaf("#f3e2b0", 32, 32, 30) +
      dots(
        [
          [26, 24],
          [38, 38],
          [28, 40],
        ],
        4,
        "#c4281f",
      ),
    "#8a8f96",
  ),
  anchovies: tin("#e8b33c", fish("#8fa9bd")),
  "fish-sauce": bottle("#c47a22", fish("#8fa9bd")),
  "hot-honey": jar("#e8a21e", chili, "#c9402f"),
  "pickled-jalapenos": jar(
    "#cfd98a",
    [
      [24, 24],
      [40, 30],
      [27, 43],
    ]
      .map(([x, y]) => circ(x, y, 11, "#4f8a2c") + circ(x, y, 6, "#cfe59a"))
      .join(""),
    "#4f8a2c",
  ),
  "potato-chips": bag(
    "#3f7fc4",
    ell(28, 34, 19, 14, "#f2c14e", -20) + ell(40, 32, 17, 13, "#f7d272", 25),
  ),
  "chocolate-chips": [
    [20, 44],
    [42, 44],
    [31, 26],
    [50, 25],
    [13, 24],
  ]
    .map(([x, y]) =>
      path(
        `M${x} ${y - 13}c3 7 11 9 11 15q-11 6-22 0c0-6 8-8 11-15z`,
        "#6b3f23",
      ),
    )
    .join(""),
  sardines:
    rect(6, 14, 52, 38, 10, "#cfd4d8") +
    rect(11, 19, 42, 28, 6, "#e3b23c") +
    at(32, 27, 0.55, fish("#8fa9bd")) +
    at(32, 39, 0.55, fish("#a9c0d2")),
  capers: jar("#c9d29a", pile("#6f8a2c", 8), "#8a8f96"),
  mochi: [
    [21, 41, "#f6b8c8"],
    [43, 40, "#cfe5b0"],
    [32, 24, "#fdf6ee"],
  ]
    .map(
      ([x, y, c]) =>
        ell(x, y, 14, 11, c) +
        line(`M${x - 7} ${y - 4}q5-5 11-3`, "#ffffff", 2),
    )
    .join(""),
  harissa: jar("#b8321f", chili, "#e0b14a"),
  miso:
    rect(10, 24, 44, 32, 9, "#e8dcc0") +
    path("M13 26c4-16 34-18 38 0z", "#b8803a") +
    line("M22 22q8-8 18-2", "#e3b877", 3) +
    at(32, 43, 0.3, beans("#b8803a")),
  olives: [
    [22, 40, -25],
    [42, 36, 20],
    [30, 22, 60],
  ]
    .map(
      ([x, y, a]) =>
        ell(x, y, 13, 9, "#4a2a4a", a) + dot(x - 3, y - 3, 2, "#b08ab0"),
    )
    .join(""),
  "truffle-oil": bottle(
    "#d9b23a",
    circ(32, 32, 19, "#3a2c24") +
      dots(
        [
          [26, 26],
          [38, 30],
          [30, 40],
        ],
        3,
        "#8a735f",
      ),
    "#2c2a33",
  ),
  "preserved-lemons": jar("#e8d67a", citrus("#f2c928"), "#8a8f96"),
  "yuzu-kosho": jar("#8fb23a", citrus("#f7d832"), "#f2c928"),
  "black-garlic": garlicBulb("#3a2a30"),
  "fermented-tofu": jar(
    "#d98a4a",
    at(32, 32, 1.1, cube("#fffdf3", "#e6dfc6", "#f5efd9")),
    "#c9402f",
  ),
  "shrimp-paste": jar("#8a5a6a", shrimp("#f6a68c"), "#c9402f"),
  nutella: jar(
    "#5a3320",
    ell(32, 34, 17, 19, "#b8762f") +
      path("M16 26q16-16 32 0q-16 8-32 0z", "#7a4a22"),
    "#f4f1ea",
  ),
  "instant-ramen":
    path("M12 24h40l-6 34H18z", "#f4f1ea") +
    rect(9, 17, 46, 9, 3, "#c9402f") +
    rect(16, 34, 32, 12, 2, "#e8a21e") +
    line("M20 14q4-6 0-10M32 14q4-6 0-10M44 14q4-6 0-10", "#f2cf5c", 3),
  "canned-pumpkin": can(
    "#e8a23a",
    ell(32, 36, 24, 19, "#e8701e") +
      line("M32 18v36M20 22q-8 14 0 28M44 22q8 14 0 28", INK, 2) +
      rect(28, 8, 8, 12, 2, "#4f8a3c"),
  ),
  "cream-cheese":
    path("M8 30l12-10h36l-12 10z", "#dfe6ee") +
    path("M56 20v22L44 54V30z", "#b9c6d6") +
    rect(8, 30, 36, 24, 2, "#f4f7fb") +
    rect(8, 37, 36, 9, 0, "#4f86c6"),
  "goat-cheese":
    rect(8, 24, 38, 24, 4, "#fdfbf2") +
    ell(46, 36, 9, 12, "#f1ead4") +
    dots(
      [
        [16, 30],
        [26, 40],
        [34, 31],
        [20, 43],
        [39, 42],
      ],
      1.8,
      "#7a9a4a",
    ),
  "sun-dried-tomatoes": jar(
    "#d9a93a",
    [
      [24, 24],
      [40, 32],
      [26, 42],
    ]
      .map(([x, y]) => ell(x, y, 13, 9, "#a8261c", 25))
      .join(""),
    "#8a8f96",
  ),
  "coconut-cream": can(
    "#e8ddd0",
    circ(32, 32, 22, "#7a4a2a") + circ(32, 32, 15, "#ffffff"),
  ),
  "pomegranate-molasses": bottle(
    "#5e1430",
    circ(32, 36, 19, "#c4284a") + path("M24 20l3-10l5 7l5-7l3 10z", "#c4284a"),
    "#e0b14a",
  ),
  nori:
    rect(14, 8, 36, 48, 3, "#1f3d2e") +
    line("M19 18l10-5M21 34l20-14M24 50l22-16", "#4f7a5e", 2),
  "candied-ginger": [
    [20, 40, 10],
    [42, 42, -15],
    [32, 23, 30],
  ]
    .map(
      ([x, y, a]) =>
        `<g transform="rotate(${a} ${x} ${y})">${rect(x - 10, y - 9, 20, 18, 4, "#e8b84a")}${dots(
          [
            [x - 5, y - 4],
            [x + 4, y - 2],
            [x - 1, y + 4],
            [x + 6, y + 5],
          ],
          1.4,
          "#ffffff",
        )}</g>`,
    )
    .join(""),
  saffron: bowl(
    "#f4ecd4",
    line(
      "M16 30q10-18 20-4M24 30q14-24 24-6M30 30q-2-16 10-20M20 26q10 0 14-10",
      "#d8301f",
      2.5,
    ),
  ),
  cotija:
    path("M8 44l12-22l36 6v18l-12 8z", "#f7f1dc") +
    line("M8 44l36 6v4M44 50l12-22", INK, 2) +
    dots(
      [
        [22, 34],
        [32, 40],
        [40, 33],
        [15, 52],
        [52, 54],
        [24, 56],
      ],
      3,
      "#e9e0c0",
    ),
};

// Database ingredient name -> sprite. Names not listed keep their emoji.
const names = {
  Beets: "beets",
  "Brussels sprouts": "brussels-sprouts",
  Cabbage: "cabbage",
  Cauliflower: "cauliflower",
  Zucchini: "zucchini",
  "Butternut squash": "butternut-squash",
  Leeks: "leeks",
  "Fennel bulb": "fennel",
  Fennel: "fennel",
  Artichokes: "artichokes",
  "Artichoke hearts": "artichoke-hearts",
  Asparagus: "asparagus",
  "Green beans": "green-beans",
  Okra: "okra",
  "Cremini mushrooms": "cremini-mushrooms",
  "Dried shiitake": "shiitake",
  "Fresh ginger": "fresh-ginger",
  Radishes: "radishes",
  "Baby bok choy": "baby-bok-choy",
  "Poblano peppers": "poblano-peppers",
  "Lacinato kale": "lacinato-kale",
  Durian: "durian",
  "Chicken breast": "chicken-breast",
  "Ground turkey": "ground-turkey",
  "Ground beef": "ground-beef",
  "Dried lentils": "dried-lentils",
  "Red lentils": "red-lentils",
  "Greek yogurt": "greek-yogurt",
  "Salmon fillet": "salmon",
  "Cod fillets": "cod",
  Shrimp: "shrimp",
  "Frozen shrimp": "frozen-shrimp",
  "Firm tofu": "firm-tofu",
  "Extra-firm tofu": "firm-tofu",
  Tempeh: "tempeh",
  "Italian sausage": "italian-sausage",
  Chorizo: "chorizo",
  "Pork shoulder": "pork-shoulder",
  "Pork belly": "pork-belly",
  "Pork chops": "pork-chop",
  "Pork tenderloin": "pork-tenderloin",
  "Lamb chops": "lamb-chops",
  Halloumi: "halloumi",
  "Sea scallops": "sea-scallops",
  Mussels: "mussels",
  "Duck breast": "duck-breast",
  Natto: "natto",
  "Rotisserie chicken": "rotisserie-chicken",
  "Canned tuna": "canned-tuna",
  "Canned black beans": "black-beans",
  "Black beans": "black-beans",
  "Black beans (dry)": "black-beans-dry",
  "Crushed tomatoes": "crushed-tomatoes",
  "Olive oil": "olive-oil",
  "Canned chickpeas": "chickpeas",
  Breadcrumbs: "breadcrumbs",
  "Maple syrup": "maple-syrup",
  "Coconut milk": "coconut-milk",
  Quinoa: "quinoa",
  "Egg noodles": "egg-noodles",
  Couscous: "couscous",
  "Chicken stock": "chicken-stock",
  Cornstarch: "cornstarch",
  "Peanut butter": "peanut-butter",
  Farro: "farro",
  "Rice noodles": "rice-noodles",
  "Sushi rice": "sushi-rice",
  Tahini: "tahini",
  "Squid ink pasta": "squid-ink-pasta",
  "Canned young jackfruit": "young-jackfruit",
  "Pearl barley": "barley",
  Polenta: "polenta",
  "Soy sauce": "soy-sauce",
  "Dijon mustard": "dijon-mustard",
  "Dried cranberries": "dried-cranberries",
  Peanuts: "peanuts",
  Marshmallows: "marshmallows",
  "Hot cheese puffs": "cheese-puffs",
  Sriracha: "sriracha",
  "Dill pickles": "pickles",
  Gochujang: "gochujang",
  Kimchi: "kimchi",
  "Anchovies in oil": "anchovies",
  "Fish sauce": "fish-sauce",
  "Hot honey": "hot-honey",
  "Pickled jalapenos": "pickled-jalapenos",
  "Potato chips": "potato-chips",
  "Chocolate chips": "chocolate-chips",
  "Tinned sardines": "sardines",
  Capers: "capers",
  Mochi: "mochi",
  Harissa: "harissa",
  "Miso paste": "miso",
  "Kalamata olives": "olives",
  "Truffle oil": "truffle-oil",
  "Preserved lemons": "preserved-lemons",
  "Yuzu kosho": "yuzu-kosho",
  "Black garlic": "black-garlic",
  "Fermented tofu": "fermented-tofu",
  "Shrimp paste": "shrimp-paste",
  Nutella: "nutella",
  "Instant ramen": "instant-ramen",
  "Canned pumpkin": "canned-pumpkin",
  "Cream cheese": "cream-cheese",
  "Goat cheese": "goat-cheese",
  "Sun-dried tomatoes": "sun-dried-tomatoes",
  "Coconut cream": "coconut-cream",
  "Pomegranate molasses": "pomegranate-molasses",
  "Nori sheets": "nori",
  "Candied ginger": "candied-ginger",
  Saffron: "saffron",
  "Cotija cheese": "cotija",
};

rmSync("public/sprites", { recursive: true, force: true });
mkdirSync("public/sprites", { recursive: true });
for (const [id, body] of Object.entries(art)) {
  writeFileSync(
    `public/sprites/${id}.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>\n`,
  );
}
const missing = Object.values(names).filter((id) => !(id in art));
if (missing.length) throw new Error(`No art for ${missing.join(", ")}`);
writeFileSync(
  "src/lib/spin/sprites.json",
  `${JSON.stringify(names, null, 2)}\n`,
);
console.log(
  Object.keys(art).length,
  "sprites,",
  Object.keys(names).length,
  "names",
);
