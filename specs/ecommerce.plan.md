Status: APPROVED

## Test plan - Add the lowest-priced lipstick to the bag on Myntra on https://www.myntra.com

### What I observed
- Top navigation contains the links Men, Women, Kids, Home, Beauty, Genz, Studio. Beauty is a hover-opened mega-menu with a "Lipstick" link (`/lipstick`) under the Makeup group.
- The "Lipstick" link in the header menu opened the listing at `/lipstick`.
- The sort control is hover-only, labelled "Sort by : Recommended". Hovering it reveals "Price: Low to High". Clicking it changed the URL to `https://www.myntra.com/lipstick?sort=price_asc`.
- After sorting, the first card was "EBONY LONDON Long Lasting & Non Transfer Liquid Lipstick - 2 ml - Shade 04" (card text "Non Transfer Lipstick - 04"), product ID 42035445, at Rs. 64 (was Rs. 99, 35% OFF). The second card was Shade 02 at Rs. 65, as the spec noted. Prices are time-sensitive, so re-read them on each run.
- Clicking the first card opened the product page in a new tab (tab 1). Its URL is `/lipstick/ebony+london/.../42035445/buy`, and its heading reads "EBONY LONDON" / "Long Lasting & Non Transfer Liquid Lipstick - 2 ml - Shade 04".
- The "SELECT SIZE" section has one size button, "2-3 ML". Its snapshot ref is unnamed, but `find` for "2-3 ML" locates it. I clicked it, and it was active before the add.
- "ADD TO BAG" is a `generic` element, not a `button`. After clicking it, the "GO TO BAG" link appeared (`/checkout/cart` link), and the header link changed from "Bag" to "1 Bag".
- No CAPTCHA, age-gate, forced login or region redirect appeared.

### Test cases

#### TC-001: Add the cheapest lipstick to the bag [Automate now]
- Priority: High
- Source: Spec + Observed
- Pre-conditions: Fresh, signed-out browser at `https://www.myntra.com` with an empty bag. Run headed (headless Chromium gave `ERR_HTTP2_PROTOCOL_ERROR`).
- Steps:
  1. Navigate to `https://www.myntra.com`.
  2. Hover the top-nav link "Beauty". Wait about 2 seconds for the mega-menu.
  3. Use `browser_find` with text "Lipstick". Click the "Lipstick" link inside the header mega-menu under "Makeup", not the footer "Lipstick |" link.
  4. Verify the page is at `/lipstick` and its title contains "Lipstick".
  5. Hover the "Sort by : Recommended" control (a `generic` element, not a `<select>`). Wait for "Price: Low to High" to appear.
  6. Click "Price: Low to High".
  7. Verify the URL contains `sort=price_asc`.
  8. Record the name and price of the first product card (e.g. "EBONY LONDON ... Shade 04", Rs. 64) and the second card's price (e.g. Rs. 65). Verify first price <= second price.
  9. Click the first product card. The product page opens in a new tab; switch to it.
  10. Verify the product heading matches the first card's name ("EBONY LONDON" / "Long Lasting & Non Transfer Liquid Lipstick - 2 ml - Shade 04").
  11. Under "SELECT SIZE", click the first available size button "2-3 ML" (locate with `browser_find` text "2-3 ML"; do not click the "SELECT SIZE" heading). It is usually preselected, so the click is harmless.
  12. Click "ADD TO BAG" (a `generic` element). Set wait for "GO TO BAG".
  13. Verify "Added to bag" or "GO TO BAG" is visible on the product page.
  14. Verify the header bag link reads "1 Bag" (it was "Bag" before the add).
  15. Stop. Do not open the bag, check out or enter any personal or payment details.
- Expected Result: The header bag link reads "1 Bag", and the "GO TO BAG" link and "Added to bag" confirmation are visible on the product page. The URL after sorting contains `sort=price_asc`, and the added product is the first product of the sorted listing.

### Blockers
None seen.

### Open questions
- The fallback path (opening `https://www.myntra.com/lipstick` directly if the Beauty hover fails) was not needed, since the hover opened the menu. The test should record that the fallback was not used.
- I did not confirm sponsored or promoted cards at the top of the sorted listing. The first card I used was the first card in the sorted order.
- The "Added to bag" text was not separately confirmed in the snapshot. "GO TO BAG" and "1 Bag" were confirmed.
