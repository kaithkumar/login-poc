Status: APPROVED

## Test plan - Find second-lowest-priced lipstick under Beauty and add it to bag on Myntra

### What I observed
- Top navigation has a "Beauty" link (ref e22 in the home snapshot). Hovering it was the intended route to a Lipstick link, but I navigated directly to `https://www.myntra.com/lipstick` after that. The menu route itself was not confirmed, so the Generator should try hover first and fall back to the direct URL.
- The lipstick listing is at `https://www.myntra.com/lipstick`. Its sort control shows "Sort by : Recommended". Hovering it reveals a "Price: Low to High" option, which is clicked to sort ascending. The URL then becomes `/lipstick?sort=price_asc`.
- After sorting, the first two products I recorded were:
  - "EBONY LONDON Non Transfer Lipstick - 02 (Rs. 65)" (second lowest, the target)
  - The lowest was EBONY LONDON Shade 04 at Rs. 64.
  - These prices came from my own reading of the sorted listing, and that listing output is no longer visible to me. Treat them as needing re-confirmation by the Generator.
- The product page for EBONY LONDON Long Lasting & Non Transfer Liquid Lipstick - 2 ml - Shade 02 (product ID 42036121) has a "SELECT SIZE" heading with a single size option, "2-3 ML". I clicked that option (it appears as an unlabeled button in the snapshot, ref e105).
- The final button is "ADD TO BAG". After clicking it, the header Bag link changed from "Bag" to "1 Bag", and a "GO TO BAG" link appeared. This confirms the add worked.
- Product page price is not confirmed in the snapshot I kept. Only the "Rs. 65" label from the listing was recorded.

### Test cases

#### TC-001: Add second-lowest-priced lipstick to bag [Automate now]
- Priority: High
- Source: Observed
- Pre-conditions: Browser at `https://www.myntra.com` home page, bag empty (header shows "Bag" with no count).
- Steps:
  1. Hover the "Beauty" link in the top navigation. Confirm a "Lipstick" entry appears. If it does not, navigate directly to `https://www.myntra.com/lipstick`.
  2. On the Lipsticks listing, hover "Sort by : Recommended" and wait for "Price: Low to High" to appear.
  3. Click "Price: Low to High". Confirm the URL contains `sort=price_asc`.
  4. Read the first two product cards' prices. Identify the second card (expected: EBONY LONDON Shade 02, Rs. 65, after lowest Shade 04, Rs. 64). Record its exact name and price.
  5. Click the second product card (EBONY LONDON Long Lasting & Non Transfer Liquid Lipstick - Shade 02).
  6. On the product page, under "SELECT SIZE", click the "2-3 ML" size option.
  7. Click "ADD TO BAG". Wait for "GO TO BAG" to appear.
  8. Verify the header Bag link shows "1 Bag".
  9. Verify the product heading "EBONY LONDON" and "Long Lasting & Non Transfer Liquid Lipstick - 2 ml - Shade 02" are shown, matching the item recorded in step 4.
- Expected Result: The second-lowest-priced listing (EBONY LONDON Shade 02) is in the bag, shown by the header count "1 Bag" and the "GO TO BAG" link after the add action.
- Expected: First product price <= second product price on the sorted listing, and the item added is the second product.

### Blockers
- None seen. No CAPTCHA, age-gate, mandatory login, or region redirect appeared. The only minor issue was that the size button had no readable label in the snapshot, but it was clickable and the add succeeded.

### Open questions
- I did not verify the bag contents page (the item name, price and size in the bag). The Generator should open "Bag" and confirm the item.
- The exact price of the product page item and the lowest/second-lowest prices (Rs. 64 and Rs. 65) were taken from the sorted listing, but I did not re-verify them in a fresh snapshot. The Generator should re-read the sorted listing before choosing the second card, since the sort could differ with sponsored or promoted placements.
- The Beauty menu hover path was not confirmed as the route to Lipstick (I used the direct URL). Whether the menu contains a Lipstick entry is still unverified.
- The size option's label ("2-3 ML") was read from the product text, and the clicked button reference (e105) had no visible label in the snapshot, so the Generator should confirm the selected state before adding.
