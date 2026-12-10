import { z } from "zod";

// Enums für Kleidungsstücke:
export const Layer = z.enum(["outer", "top", "bottom", "full_body", "shoes"]);
export const Category = z.enum([
  "jacket",
  "blazer",
  "coat",
  "t_shirt",
  "shirt",
  "blouse",
  "polo",
  "tank_top",
  "sweater",
  "hoodie",
  "cardigan",
  "jeans",
  "trousers",
  "shorts",
  "skirt",
  "leggings",
  "sweatpants",
  "dress",
  "jumpsuit",
  "sneakers",
  "boots",
  "sandals",
  "heels",
  "dress_shoes",
  "other",
]);
export const Color = z.enum([
  "black",
  "white",
  "grey",
  "beige",
  "brown",
  "red",
  "pink",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
  "gold",
  "silver",
  "petrol",
  "turquoise",
  "olive",
  "multicolor",
]);
export const Season = z.enum([
  "spring",
  "summer",
  "autumn",
  "winter",
  "transitional_season",
]);
export const Material = z.enum([
  "cotton",
  "linen",
  "wool",
  "cashmere",
  "silk",
  "denim",
  "leather",
  "faux_leather",
  "suede",
  "polyester",
  "viscose",
  "nylon",
  "other",
]);

// Constraint garments_category_layer_check ('other' passt zu jedem Layer)
export const CATEGORIES_BY_LAYER: Record<
  z.infer<typeof Layer>,
  z.infer<typeof Category>[]
> = {
  outer: ["jacket", "blazer", "coat"],
  top: [
    "t_shirt",
    "shirt",
    "blouse",
    "polo",
    "tank_top",
    "sweater",
    "hoodie",
    "cardigan",
  ],
  bottom: ["jeans", "trousers", "shorts", "skirt", "leggings", "sweatpants"],
  full_body: ["dress", "jumpsuit"],
  shoes: ["sneakers", "boots", "sandals", "heels", "dress_shoes"],
};
const layerMatches = (
  layer: z.infer<typeof Layer>,
  category: z.infer<typeof Category>,
) => category === "other" || CATEGORIES_BY_LAYER[layer].includes(category);

/** KI-Vorschlag für eine Zeile in public.garments (ohne id, user_id, image_path, size_label, created_at). */
export const ClothingItem = z
  .object({
    layer: Layer,
    category: Category.describe(
      "muss zum layer passen: outer=jacket|blazer|coat, top=t_shirt|shirt|blouse|polo|tank_top|sweater|hoodie|cardigan, " +
        "bottom=jeans|trousers|shorts|skirt|leggings|sweatpants, full_body=dress|jumpsuit, shoes=sneakers|boots|sandals|heels|dress_shoes; sonst other",
    ),
    name: z
      .string()
      .max(100)
      .describe('kurzer Anzeigename, Deutsch, z. B. "Schwarze Bomberjacke"'),
    colors: z
      .array(Color)
      .min(1)
      .describe("Hauptfarbe zuerst, dann weitere sichtbare Farben"),
    seasons: z.array(Season).min(1),
    material: Material.nullable().describe("null, wenn nicht sicher erkennbar"),
    brand: z
      .string()
      .max(100)
      .nullable()
      .describe("nur wenn Logo/Label klar lesbar, sonst null"),
    notes: z
      .string()
      .max(1000)
      .nullable()
      .describe("optionale Details (Schnitt, Print), Deutsch"),
    // nur für die Auswertung, nicht in der DB:
    confidence: z
      .number()
      .min(0)
      .max(1)
      .describe("Sicherheit der Gesamterkennung"),
  })
  .refine((garment) => layerMatches(garment.layer, garment.category), {
    message: "category passt nicht zum layer (garments_category_layer_check)",
  });
export type ClothingItem = z.infer<typeof ClothingItem>;

/** Filter für einen Outfit-Slot. Nur garments.category, colors, seasons. */
const SlotFilter = (layer: z.infer<typeof Layer>) =>
  z.object({
    categories: z
      .array(Category)
      .min(1)
      .describe(`nur aus: ${CATEGORIES_BY_LAYER[layer].join("|")}`),
    colors: z
      .array(Color)
      .optional()
      .describe("mindestens eine dieser Farben; weglassen = egal"),
    seasons: z.array(Season).optional().describe("weglassen = egal"),
  });
export type SlotFilter = z.infer<ReturnType<typeof SlotFilter>>;

/** Outfit-Vorschlag: ein Filter pro Slot. Entweder top+bottom oder full_body. */
export const Outfit = z
  .object({
    title: z
      .string()
      .max(80)
      .describe(
        'kurzer Titel, Deutsch, z. B. "Runde deinen Look mit Jacke und Sneakern ab."',
      ),
    outer: SlotFilter("outer").nullable(),
    top: SlotFilter("top").nullable(),
    bottom: SlotFilter("bottom").nullable(),
    full_body: SlotFilter("full_body")
      .nullable()
      .describe("nur statt top+bottom"),
    shoes: SlotFilter("shoes"),
  })
  .refine(
    (outfit) =>
      outfit.full_body
        ? !outfit.top && !outfit.bottom
        : outfit.top && outfit.bottom,
    {
      message: "entweder full_body oder top+bottom",
    },
  )
  .refine(
    (outfit) =>
      (["outer", "top", "bottom", "full_body", "shoes"] as const).every(
        (slot) =>
          (outfit[slot]?.categories ?? []).every((category) =>
            layerMatches(slot, category),
          ),
      ),
    { message: "category passt nicht zum Slot" },
  );
export type Outfit = z.infer<typeof Outfit>;

/** Kategorien, die bei gender=masculine nicht vorgeschlagen werden. */
export const FEMININE_ONLY: z.infer<typeof Category>[] = [
  "skirt",
  "dress",
  "blouse",
  "heels",
];

/** User-Preferences aus dem UI. Keine DB-Spalten, nur Kontext für das Modell. */
export const Preferences = z.object({
  gender: z.enum(["masculine", "feminine", "all"]).default("all"),
  fit: z
    .enum(["oversized", "regular", "slim_fit", "relaxed"])
    .default("regular"),
});
export type Preferences = z.infer<typeof Preferences>;

/** Chat-Antwort: Text + Outfit. outfit=null nur bei der (einzigen) Rückfrage. */
export const ChatReply = z.object({
  reply: z.string().max(600).describe("Antwort an den User, Deutsch, kurz"),
  outfit: Outfit.nullable().describe(
    "Outfit-Vorschlag; null nur wenn du eine Rückfrage stellst",
  ),
});
export const ChatReplyFinal = z.object({
  reply: z
    .string()
    .max(600)
    .describe("kurzer Vorschlag an den User, Deutsch, keine Frage"),
  outfit: Outfit,
});
export type ChatReply = z.infer<typeof ChatReply>;

/** Ergebnis des Themen-Checks vor jedem Chat-Turn. */
export const TopicCheck = z.object({ onTopic: z.boolean() });
