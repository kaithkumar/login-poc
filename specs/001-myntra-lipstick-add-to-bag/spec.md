# Feature Specification: Add the cheapest lipstick to the bag on Myntra

**Feature Branch**: `001-myntra-lipstick-add-to-bag`
**Created**: 2026-12-12
**Status**: Draft
**Site**: https://www.myntra.com
**Input**: "Visit www.myntra.com, hover over the Beauty option, click Lipstick, sort by price low to high, click the first product and click Add to bag."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Add the lowest-priced lipstick to the bag (Priority: P1)

A shopper opens Myntra, reaches the Lipstick listing through the Beauty menu, sorts it by price (lowest first), opens the first product and adds it to the bag.

**Why this priority**: It is the single end-to-end flow this POC automates. Everything else is out of scope.

**Independent Test**: Run the flow from a fresh, signed-out browser session. It passes if the header bag count goes from empty to `1` and the "Added to bag" confirmation shows.

**Acceptance Scenarios**:

1. **Given** the shopper is on the Myntra home page, **When** they hover the "Beauty" link in the top navigation, **Then** a mega-menu opens that contains a "Lipstick" link (under the "Makeup" group).
2. **Given** the Beauty menu is open, **When** they click "Lipstick", **Then** the Lipsticks listing opens at `/lipstick` and its title contains "Lipstick".
3. **Given** the Lipsticks listing is shown, **When** they hover the "Sort by : Recommended" control, **Then** the sort options appear, including "Price: Low to High".
4. **Given** the sort options are visible, **When** they click "Price: Low to High", **Then** the URL contains `sort=price_asc` and the listing is re-ordered, lowest price first.
5. **Given** the listing is sorted by price ascending, **When** they click the first product card, **Then** that product's detail page opens (it opens in a **new tab**) and shows the same product name as the card.
6. **Given** the product page shows a "SELECT SIZE" section, **When** they pick the first available size, **Then** that size is selected.
7. **Given** a size is selected, **When** they click "ADD TO BAG", **Then** an "Added to bag" message and a "GO TO BAG" link appear, and the header bag link changes from "Bag" to "1 Bag".

### Edge Cases

- If "ADD TO BAG" is clicked before a size is chosen, the page asks the shopper to select a size and nothing is added. The size step (scenario 6) must come before the add step.
- If the Beauty hover does not open the menu, the flow may fall back to opening `https://www.myntra.com/lipstick` directly. The test should record that the fallback was used.
- Sponsored or promoted products can sit at the top of a sorted listing, so "first product" means the first product card shown after sorting, not a fixed product.
- A CAPTCHA, age-gate or forced login stops the flow. Report BLOCKED and do not continue.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The flow MUST start at `https://www.myntra.com` with an empty bag and no signed-in user.
- **FR-002**: The flow MUST reach the Lipsticks listing through the Beauty menu (hover "Beauty", click "Lipstick").
- **FR-003**: The flow MUST sort the listing with "Price: Low to High" (hover "Sort by", then click the option) before choosing a product.
- **FR-004**: The flow MUST open the first product card in the sorted listing, and record its name and price before clicking.
- **FR-005**: The flow MUST select the first available size when the product page requires one, as its own step before adding.
- **FR-006**: The flow MUST click "ADD TO BAG" and confirm success using text that appears only after a successful add ("Added to bag" or "GO TO BAG"), never a label that is always on the page.
- **FR-007**: The flow MUST NOT enter login, personal or payment details, and MUST stop once the item is in the bag (no checkout).

### Key Entities

- **Product card**: A listing entry with a name, a discounted price (e.g. "Rs. 64") and an original price (e.g. "Rs. 99").
- **Bag**: The cart, shown in the header as "Bag" (empty) or "N Bag" (N items), linking to `/checkout/cart`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After the final step the header bag link reads "1 Bag".
- **SC-002**: The "Added to bag" message and a "GO TO BAG" link are visible on the product page.
- **SC-003**: The URL after sorting contains `sort=price_asc`.
- **SC-004**: The first product's price on the sorted listing is less than or equal to the second product's price.
- **SC-005**: The product added to the bag is the same product that was first on the sorted listing.

## Site Observations *(from a live run on 2026-12-12)*

These were confirmed with Playwright MCP tools. They are hints for the planner and generator, not requirements. Element refs such as `e22` change on every page load, so they are left out on purpose.

- **Headed browser required**: headless Chromium got `ERR_HTTP2_PROTOCOL_ERROR` on the home page. Run without `HEADLESS=1`.
- **Beauty menu**: top-nav link "Beauty". After hovering, wait about 2 seconds. The "Lipstick" link (`/lipstick`, under "Makeup") exists in the page but is left out of the compacted snapshot, so locate it with `browser_find` using the text "Lipstick". Two "Lipstick" links match: the menu link and a footer link "Lipstick |". Use the one inside the header navigation.
- **Sort control**: a `generic` element with the text "Sort by : Recommended", not a `<select>`. It is hover-only. After hovering, "Price: High to Low" and "Price: Low to High" appear. Click "Price: Low to High". The URL becomes `/lipstick?sort=price_asc`.
- **First product (at the time of the run)**: "EBONY LONDON Long Lasting & Non Transfer Liquid Lipstick - 2 ml - Shade 04" (card text "Non Transfer Lipstick - 04"), Rs. 64, was Rs. 99 (35% OFF), product ID 42035445. The second was Shade 02 at Rs. 65. These change over time, so read them at run time.
- **New tab**: clicking a product card opens the product page in a new tab, and the tools switch to it.
- **Size**: the "SELECT SIZE" section has one button, "2-3 ML". Its accessible name in Playwright is its text ("2-3 ML"), so `getByRole('button', { name: /2-3 ML/ })` finds it (an unnamed-button locator such as `name: /^$/` matches nothing). The MCP snapshot prints it as an unnamed `button` with a child paragraph, which is misleading. When there is only one size it is already selected by default (class `size-buttons-size-button-selected`), so clicking it is harmless. Do not click the heading.
- **Add to bag**: "ADD TO BAG" is a clickable `generic` element, not a `button`. After the click, "Added to bag" appears, the header link becomes "1 Bag", and a "GO TO BAG" link appears. Wait for "GO TO BAG".

## Out of Scope

- Opening the bag page, changing quantity, removing items, checkout or payment.
- Verifying the price on the bag page.
- Any category other than Beauty > Lipstick.
