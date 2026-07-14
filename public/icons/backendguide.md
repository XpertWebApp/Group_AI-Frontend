# Per-Room-Type Sell Prices + Calculation Panel — FE Handover

**Audience:** Frontend developer (Shamandeep)
**Author:** Backend (Neha)
**Date:** 2026-07-14
**Backend branch:** `milestone_5v3`
**Scope:** Replace the flat "one sell price for every room type" with per-type sell prices, and add a "Show calculation" panel on staff views. All staff-facing. **Customer-facing PDF is deliberately unchanged for now.**

---

## 1. Why this is being built

Client complaint (Group AI Tool Report):
> "Why are all room type prices the same?"

Root cause: today we take the highest mid-range net across all room types, apply markup once, and use that single sell price for every room type in the offer. A quadruple and a single room end up at the same customer price, which is wrong — the supplier charges different net rates for each room type.

The client wants two things:

1. **Separate sell prices per room type**, computed from that type's own supplier price.
2. **Visibility into the calculation** — staff should be able to open a small panel and see exactly how each sell price was derived (net → markup → ceil → psychology → sell).

The backend now returns per-type sell prices + a full calculation trail in every search response. This handover explains where those fields are and how to render them.

---

## 2. What the backend now returns

### 2.1 On the search results (Add Hotel page)

Every hotel in the search response has a `supplierSplit[]` array. Each entry in that array is one supplier fulfilling one room type. As of today, every entry now carries **three new fields**:

```json
{
  "supplierCode": "EANRP",
  "tid": "00000000000101784003972313",
  "rooms": 5,
  "roomType": "single",
  "pricePerRoomPerNight": 352.50,           // ← NET (unchanged, from supplier)
  "sellPricePerRoomPerNight": 371,          // ← NEW: sell price for THIS row
  "sellCalculation": {                       // ← NEW: full trail for the panel
    "buyingPrice": 352.50,
    "markupPercent": 5,
    "raw": 370.125,        // net × (1 + markup/100), pre-rounding
    "ceil": 371,           // Math.ceil(raw)
    "psychAdjustment": 0,  // -2 if ceil%10==0, -1 if ceil%5==0, else 0
    "sellPrice": 371       // ceil + psychAdjustment (final customer price)
  },
  "currency": "EUR"
}
```

**The full formula (single source of truth, applied identically on BE and FE):**

```
raw   = net × (1 + markupPercent / 100)
ceil  = Math.ceil(raw)
psych = ceil % 10 === 0 ? -2 : ceil % 5 === 0 ? -1 : 0
sell  = ceil + psych
```

Same formula that produced the old single-price value. Just applied per row instead of once for the whole hotel.

### 2.2 On the calculate-price endpoint (`POST /api/v1/requests/:id/hotel-search/calculate-price`)

Backwards-compatible extension. Old shape still works:

```json
// Old input — still supported
{ "buyingPrice": 100, "markupPercent": 5 }

// Old response — unchanged
{ "buyingPrice": 100, "sellPrice": 106, "markupPercent": 5 }
```

**New shape — pass an array of per-type net prices:**

```json
// Input
{
  "markupPercent": 5,     // optional; falls back to Settings if omitted
  "perType": [
    { "roomType": "single",             "buyingPrice": 352.50 },
    { "roomType": "twinBeds",           "buyingPrice": 294.00 },
    { "roomType": "quadruple",          "buyingPrice": 503.56 }
  ]
}

// Response
{
  "markupPercent": 5,
  "perType": [
    {
      "roomType": "single",
      "buyingPrice": 352.50,
      "markupPercent": 5,
      "raw": 370.125,
      "ceil": 371,
      "psychAdjustment": 0,
      "sellPrice": 371
    },
    {
      "roomType": "twinBeds",
      "buyingPrice": 294.00,
      "markupPercent": 5,
      "raw": 308.7,
      "ceil": 309,
      "psychAdjustment": 0,
      "sellPrice": 309
    },
    {
      "roomType": "quadruple",
      "buyingPrice": 503.56,
      "markupPercent": 5,
      "raw": 528.738,
      "ceil": 529,
      "psychAdjustment": 0,
      "sellPrice": 529
    }
  ]
}
```

**In practice you probably won't need to call this endpoint** — the search response already includes `sellPricePerRoomPerNight` and `sellCalculation` on every `supplierSplit[]` entry. This endpoint is only useful if:

- You want to preview a "what if we change the markup to X?" calculation (pass `markupPercent` explicitly with the same net prices)
- You want to re-compute after the staff manually overrode a net price somewhere

---

## 3. Where to render the new fields

Scope: **staff-facing only.** The customer-facing PDF and email are out of scope for this ticket.

### 3.1 Add Hotel search results

**Today's card layout:** shows a hotel name, image, star rating, description, meal plan chip, cancellation deadline, **one sell price**, one "Add to Offer" button.

**New card layout:** replace the single-sell display with a per-room-type breakdown table. Reuse the same NET / MARKUP / SELL columns you already have on the "Added Hotels" panel — apply them here too.

```
─────────────────────────────────────────────────────────
Hotel Name             ⭐⭐⭐⭐        Add to Offer
Address, city                        Free Cancellation until DD.MM.YYYY

Room type                Rooms   Net €   Markup   Sell €
──────────────────────  ─────   ─────   ──────   ──────
Single Room                1    352.50   5.00%     371
Twin Room                  1    294.00   5.00%     309
Quadruple Room             1    503.56   5.00%     529
Standard Double Room       1    294.00   5.00%     309
──────────────────────  ─────   ─────   ──────   ──────

[▸ Show calculation]
─────────────────────────────────────────────────────────
```

Each row uses the corresponding `supplierSplit[]` entry's numbers.

### 3.2 Added Hotels panel on the proposal page

You already show a NET / MARKUP / SELL table there. Two changes:

- **When staff adds a hotel to the offer**, the payload you `POST /api/v1/proposals/:id/hotels` should now populate each room type's `rooms.<type>.sell` field with the **corresponding `sellPricePerRoomPerNight`** from the search result — not the hotel-level single sell. Structure stays identical, the values just become per-type.
- **Reload the table** to show the per-type sell (which is what the DB now has). The existing table layout should work with no visual changes because the columns already exist.

### 3.3 The "Show calculation" panel (client's explicit request)

A collapsible panel below the per-type table on each hotel card. Opens on click, shows the full math per row.

```
[▾ Hide calculation]

  ┌─ How this was calculated ───────────────────────────────┐
  │                                                         │
  │  Formula:  Net × (1 + Markup%) → round up → psychology  │
  │                                                         │
  │  Room type          Net       ×(1+5%)     ≈ Ceil        │
  │                                                         │
  │  Single         €352.50   →  €370.13   →  €371          │
  │                                                         │
  │  Twin Beds      €294.00   →  €308.70   →  €309          │
  │                                                         │
  │  Quadruple      €503.56   →  €528.74   →  €529          │
  │                                                         │
  │  Standard       €294.00   →  €308.70   →  €309          │
  │                                                         │
  │  Note: psychology rounds €200 → €198, €195 → €194.      │
  │  When neither triggers, sell = ceil.                    │
  │                                                         │
  └─────────────────────────────────────────────────────────┘
```

**Every value comes from `sellCalculation` on the same row:**

- `Net` column ← `sellCalculation.buyingPrice`
- `×(1+X%)` column ← `sellCalculation.raw` (with `sellCalculation.markupPercent`)
- `Ceil` column ← `sellCalculation.ceil`
- Final sell ← `sellCalculation.sellPrice` (with `psychAdjustment` shown if non-zero: e.g. `→ €199 (- €1 psychology)`)

**Optional refinement:** if the psychology adjustment fires (i.e. `psychAdjustment !== 0`), show a small note next to the row: `€200 → €198 (round-number adjustment)`.

**Default state:** collapsed (`▸ Show calculation`). Open on click. Do NOT persist to localStorage — every page load should default to collapsed, matching the same rule from the earlier margin-toggle handover (avoids leaking the calculation if staff share screen with a customer).

---

## 4. Copy notes

Staff-facing English:

- `Show calculation` / `Hide calculation`
- `How this was calculated`
- `Room type` / `Rooms` / `Net €` / `Markup` / `Sell €`
- `Formula: Net × (1 + Markup%) → round up → psychology`
- Row psychology note: `€200 → €198 (round-number adjustment)`
- Note about the psychology rule: `Psychology rounds €200 → €198, €195 → €194. When neither triggers, sell = ceil.`

Staff-facing German (please native-check):

- `Berechnung anzeigen` / `Berechnung ausblenden`
- `So wurde dies berechnet`
- `Zimmertyp` / `Zimmer` / `Netto €` / `Marge` / `Verkauf €`
- `Formel: Netto × (1 + Marge%) → aufrunden → Psychologie`
- `€200 → €198 (Rundungsanpassung)`
- `Die Psychologie rundet €200 → €198, €195 → €194 ab. Wenn keine dieser Regeln greift, gilt Verkauf = aufgerundeter Wert.`

---

## 5. Edge cases

| Case | What to do |
|---|---|
| A search response returns a `supplierSplit[]` entry WITHOUT `sellPricePerRoomPerNight` or `sellCalculation` | Legacy cached row. Fall back to the hotel-level `sellingPricePerRoomPerNight` for display, and skip the calculation panel for that row. Show a small ⚠ icon: "Legacy pricing — refresh search for per-type breakdown." |
| Two `supplierSplit[]` entries share the same `roomType` but different suppliers | Rare — should not happen with the current allocator, but defensive: pick the ENTRY WITH THE MOST ROOMS as the representative for that type. The calculation panel can either show both or the primary — your call. |
| Staff changes the markup on Settings and hits Search again | The new `supplierSplit[]` entries will already carry the new markup baked into `sellCalculation.markupPercent` and `sellPrice`. No FE recomputation needed. |
| A hotel row shows `psychAdjustment: -2` or `-1` | Show the adjustment in the panel: `€200 - €2 = €198 (rounded off round number)`. Optional but recommended for full transparency. |
| Multiple hotels on the same offer have different markups (they shouldn't, today) | The panel shows the markup% per row anyway — no special handling needed. |

---

## 6. Add-to-Offer payload change

When staff clicks "Add to Offer" on a search-result hotel, your existing `POST /api/v1/proposals/:id/hotels` call sends a `rooms` JSON object. Today every room type in that object has the same `sell` value.

**Change:** populate each `rooms.<type>.sell` with the corresponding `sellPricePerRoomPerNight` from the matching `supplierSplit[]` entry. The `net` field should mirror `pricePerRoomPerNight` from the same entry. The `qty` and `nights` fields stay as before.

Example, for a hotel whose search response has the supplierSplit shown in §2.1:

```json
// The new POST body's `rooms` field:
{
  "single":              { "net": 352.50, "sell": 371, "qty": 1, "nights": 3 },
  "twinBeds":            { "net": 294.00, "sell": 309, "qty": 1, "nights": 3 },
  "quadruple":           { "net": 503.56, "sell": 529, "qty": 1, "nights": 3 },
  "standardDoubleBeds":  { "net": 294.00, "sell": 309, "qty": 1, "nights": 3 }
}
```

**The `totalPrice` field on the POST body** must equal the sum of `sell × qty × nights` across all types. So for the above:

```
totalPrice = 371*1*3 + 309*1*3 + 529*1*3 + 309*1*3
           = 1113 + 927 + 1587 + 927
           = 4554
```

Send `4554` as `totalPrice`. Do NOT re-derive it from any hotel-level single sell price.

Note: as of the FE update, the customer-facing PDF automatically renders per-type prices — `proposals.service.ts` already reads `data.sell` per room row when building the PDF. Nothing to change on the PDF side.

---

## 7. Verification

After your changes ship, verify by:

1. Trigger a hotel search in an area where hotels have visibly different room-type net prices (e.g. Rome, Milan). Confirm the per-type table on each hotel card shows different sell prices per row.
2. Click "Show calculation" on one hotel. Confirm the panel shows a value for `Net` (matches API `buyingPrice`), a `×(1+markup%)` value that matches API `raw`, a `Ceil` value matching API `ceil`, and a final sell matching API `sellPrice`.
3. Click "Add to Offer" on the same hotel. Open the proposal on the Added Hotels panel. Confirm the NET / MARKUP / SELL columns show the same per-type numbers you saw on the search card.
4. Download the offer PDF. Confirm each room type shows its own sell price in the ROOM TYPE table (they should no longer all be the same).
5. Go to Settings, change the default markup from 5% to 10%. Re-search the same request. Confirm the per-type sell prices go up proportionally on the next search's cards.
6. Confirm that the total on the Grand Total bar (bottom of the offer) equals the sum of the per-type rows (this was already verified once in an earlier bug fix — should still hold).
7. Language switch to German — confirm all panel copy is in German.

---

## 8. Estimated FE work

- Redesign the search-result card to show the per-type NET/MARKUP/SELL table: ~2h
- Update the Added Hotels panel to accept per-type sell (mostly data-plumbing; visual should be the same): ~1h
- Build the collapsible "Show calculation" panel component: ~2h
- Update the "Add to Offer" POST payload to write per-type sell prices: ~1h
- German copy: ~30min
- QA + edge cases: ~1.5h

**Total: ~8 hours, ~1 working day.**

---

## 9. Out of scope

- **Customer-facing PDF changes.** Once the FE ships per-type sell prices in the "Add to Offer" payload, the PDF automatically picks them up — no PDF code changes. But we're not adding the "Show calculation" panel to the customer PDF (per the client's implicit ask — the panel is a staff-only debugging aid, not a customer-facing feature).
- **Per-supplier markup overrides.** Today we apply the same global markup% to every row. If Oliver wants supplier-specific markups later (e.g. 10% on HotelBeds, 15% on EANRP), that's a Settings + calculation change; not part of this ticket.
- **Manual sell-price override per room type by staff.** The existing "Adjust Pricing" flow can override a hotel's total. Per-row manual override is a separate ticket.
- **Historical proposals with flat sell prices.** Existing proposal_hotels rows with `sell` identical across all types stay as they are. If staff wants to refresh, they can re-add the hotel from a fresh search.

---

## 10. Anything to ask back?

If the design system already has a "collapsible calculation reveal" component pattern (like an accordion or a details/summary block), use that rather than my sketch. The functional requirement is:

- **Every visible sell price is reachable via a click for its full derivation** (net → markup → ceil → psychology → sell).
- **The default state is collapsed** — never persist open state to localStorage.
- **All copy has both EN and DE.**
- **The customer PDF is untouched** by the panel (staff-only).
