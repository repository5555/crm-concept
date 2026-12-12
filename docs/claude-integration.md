# Plugging Claude into the "Ask" box

The demo ships with a rule-based interpreter (`src/nlq/rules.js`) that turns
sentences like *"Milwaukee buyers who never bought a compressor"* into a
**segment spec** — a small JSON object documented at the top of
`src/nlq/segment.js`. Evaluation, chips, naming, the map overlay and CSV export
all work from that spec, so swapping in a language model only means producing
the same JSON.

## How the switch works

1. `src/config.js` → set `AI.enabled = true` (and `AI.endpoint` if not `/api/interpret`).
2. `src/nlq/index.js` → `interpret(text)` POSTs `{ text, vocabulary }` to the
   endpoint and expects `{ spec }` back. Anything invalid is cleaned by
   `normalizeSpec()`; any error falls back to the rule parser, so the demo
   never breaks.
3. The live preview while typing keeps using the instant rule parser; the AI
   result is used when the list is actually created.

The API key must stay on a server — never in the browser.

## Example server endpoint (Node, Anthropic TypeScript SDK)

```bash
npm install @anthropic-ai/sdk zod
ant auth login   # or set ANTHROPIC_API_KEY
```

```ts
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

const client = new Anthropic();

// Mirrors the spec in src/nlq/segment.js. All fields optional → nullable.
const Spec = z.object({
  brands: z.array(z.string()).nullable(),
  categories: z.array(z.string()).nullable(),
  productTerms: z.array(z.string()).nullable(),
  matchAll: z.boolean().nullable(),
  minQty: z.number().nullable(),
  since: z.string().nullable(),            // YYYY-MM-DD
  until: z.string().nullable(),
  excludeBrands: z.array(z.string()).nullable(),
  excludeCategories: z.array(z.string()).nullable(),
  excludeProductTerms: z.array(z.string()).nullable(),
  excludeSince: z.string().nullable(),
  industries: z.array(z.string()).nullable(),
  cities: z.array(z.string()).nullable(),
  tiers: z.array(z.enum(["A", "B", "C"])).nullable(),
  owners: z.array(z.string()).nullable(),
  statuses: z.array(z.enum(["active", "cooling", "lapsed"])).nullable(),
  maxMiles: z.number().nullable(),
  minMiles: z.number().nullable(),
  minSpend: z.number().nullable(),
  maxSpend: z.number().nullable(),
  inactiveDays: z.number().nullable(),
  sortBy: z.enum(["spend", "distance", "recent", "name"]).nullable(),
  limit: z.number().nullable(),
});

export async function interpret(text: string, vocabulary: Record<string, unknown>) {
  const response = await client.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 2000,
    output_config: { effort: "low", format: zodOutputFormat(Spec) },
    system:
      "You convert a hardware store CRM user's request into a customer segment filter. " +
      "Use only values from the vocabulary for brands, categories, industries, cities and owners. " +
      "Dates are YYYY-MM-DD relative to vocabulary.today. Leave a field null when the request does not mention it.",
    messages: [
      { role: "user", content: `Vocabulary: ${JSON.stringify(vocabulary)}\n\nRequest: ${text}` },
    ],
  });
  if (response.stop_reason === "refusal") return null; // UI falls back to the rule parser
  return response.parsed_output; // null fields are dropped by normalizeSpec() in the browser
}
```

Wire `interpret()` to `POST /api/interpret` in whatever server you use and
return `{ spec }`. Notes:

- `claude-opus-5-5` is the current default model; effort `low` keeps this
  short extraction fast and cheap.
- For production traffic, consider the server-side refusal fallback
  (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"` on
  `client.beta.messages`), so a declined request is retried on another model.
- The vocabulary list keeps the model on real values (actual brands, towns
  and reps in the data), so its output evaluates cleanly.
