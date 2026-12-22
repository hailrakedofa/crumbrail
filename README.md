# Crumbrail

Crumbrail is an **offline recipe scaling calculator** for home cooks and batch preppers. Paste an ingredient list, change the number of servings, and compare exact quantities with practical kitchen measures. The measurement rails show where the recipe started, where the math lands, and how far a suggested measurement moves it.

![Crumbrail showing a 4-to-7 serving recipe, with every rounded ingredient compared to its exact value](assets/preview.webp)

**Try the example:** 180 g of oats becomes **315 g** at 7 servings. A ¼ tsp baseline for salt becomes exactly **7/16 tsp**; if you switch to Kitchen measures, the suggested **½ tsp** is flagged as **+14.3%**. You can keep the exact number or use your kitchen judgment. A copied or downloaded Kitchen measures recipe retains the exact amount next to every adjusted quantity.

## Quick start

1. Open [Crumbrail.html](Crumbrail.html) on GitHub and click **Download raw file** (the download icon). Open the downloaded file in a modern browser. No install, server, login, or network access is needed.
2. Try the preloaded batch or paste one ingredient per line. Type the original and target servings.
3. Compare **Exact** and **Kitchen measures**, then **Copy recipe** or **Save .txt**.
4. If your bowl, pan or mixer cannot hold the full recipe, open **Split into cooking batches** and enter the maximum servings it can hold. **Copy batch plan** or **Save batch plan .txt** gives you a separate prep sheet; the normal recipe export stays unchanged.

[See the mobile layout](assets/preview-mobile.webp).

### What to paste

```text
180 g rolled oats
1½ cups milk
1 1/2 tsp seasoning
2 cloves | garlic
~ Stir in the garlic at the end.
```

The optional `|` separates a custom unit from an ingredient name. Use `~` for notes and `#` for comments. Values can be decimal, fractional, or mixed (for example, `1½` and `1 1/2`). Use single amounts, not a range like “1–2.” A malformed line is highlighted and blocks exporting a partial recipe. Crumbrail accepts up to 100 ingredient/note lines and serving counts from ¼ to 1,000.

## When the recipe won't fit in one pan

Suppose you need the seven-serving maple oats example, but your pan fits **three servings**. Enter **3** for the maximum. Prepare these quantities **for each batch**, not once for the whole group:

| Ingredient | Batches 1 and 2 (3 servings each) | Batch 3 (1 serving) | Whole recipe |
| --- | ---: | ---: | ---: |
| Rolled oats | 135 g each | 45 g | 315 g |
| Flaky salt | 3/16 tsp each | 1/16 tsp | 7/16 tsp |

The plan uses the original ingredient quantities, not rounded kitchen measurements, so its batches add up to the exact target. It groups identical full batches, lists a smaller final batch only when needed, and keeps recipe notes once at the end. Fractional serving limits such as `2 ½` work. Use a capacity you already know in servings; Crumbrail does not estimate pan volume, safe fill levels, or cook times.

## The measurement rails

Read each row from left to right as original, exact, and kitchen markers on a scale **specific to that ingredient**. The bold amount is the active result. In Kitchen measures, the rail highlights any difference and lists its size in percent; changes of at least 5% are emphasized.

- Exact arithmetic uses reduced fractions, not rounded floating-point quantities.
- Kitchen mode rounds in the same unit: ⅛ tsp and cup, ¼ tbsp, 1 g and mL, 0.01 kg and L, 0.1 oz, ⅛ fl oz, 1/16 lb, and half a piece. At an exact halfway tie, it rounds up.
- Unknown units stay exact. If a usable measurement would round to zero, the app preserves the exact amount instead.
- The tool does not infer unit conversions, volume-to-weight conversions, pan sizes, cook times, ingredient substitutions, or food safety.
- There are no uploads or telemetry. The draft is saved only on the device when browser local storage is available. For a long-term copy, save the text output.

## Build and verify

The runnable file is committed and deterministic. A recent Node.js version is needed only for development:

```sh
npm run build
npm test
```

For the browser suite, install development dependencies, install Playwright Chromium, and run it:

```sh
npm install
npx playwright install chromium
npm run test:browser
```

Tests cover exact fraction arithmetic, rounding decisions, validation, offline browser interactions, both export modes, clipboard denial fallback, keyboard focus, accessibility scans, and emulated touch. Set `CHROME` to run against another Chromium executable. The validated scenarios do not constitute physical-device or cross-browser testing.

> Crumbrail scales recipes without hiding the kitchen math. Change the servings and see exactly how far each practical measure moves the result.
