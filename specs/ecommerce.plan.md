Status: APPROVED

## Test plan - Add second lowest priced men's t-shirt to bag on Myntra

### What I observed
- Myntra uses a hover mega-menu. Hovering "Men" in the top nav reveals a "T-Shirts" link, which opens `/men-tshirts`.
- The listing has a "Sort by : Recommended" control. Hovering it reveals "Price: Low to High", and selecting it changes the URL to `/men-tshirts?sort=price_asc`.
- Sorted ascending, the first products I noted were:
  1. LOCOMOTIVE, Rs. 94 (first)
  2. KETCH Men Black Printed Slim Fit T-shirt, Rs. 129 (second, product ID 20151686)
  3. Mast & Harbour, Rs. 134 (third)
- Clicking the KETCH product opened its page in a new tab. The page shows "Selling Price Rs. 129" and a "SELECT SIZE" heading with buttons for S, M (1 left), L and XL. The "ADD TO BAG" button sits below the size row.
- Clicking S and then ADD TO BAG showed "Please select a size", and the size selection did not register. Selecting M and then clicking ADD TO BAG succeeded. The button then changed to "GO TO BAG", and the header bag link changed to "1 Bag".
- Exact labels used: "Men", "T-Shirts", "Sort by : Recommended", "Price: Low to High", "ADD TO BAG", "GO TO BAG", "1 Bag".

### Test cases

#### TC-001: Add second lowest priced men's t-shirt to bag [Automate now]
- Priority: High
- Source: Observed
- Pre-conditions: Browser at https://www.myntra.com home page. Bag is empty (header shows "Bag" with no count, or no items).
- Steps:
  1. Hover the "Men" link in the top navigation and wait for "T-Shirts" to appear.
  2. Click "T-Shirts". The page navigates to `/men-tshirts`.
  3. Hover "Sort by : Recommended" and wait for "Price: Low to High" to appear.
  4. Click "Price: Low to High". Wait for the URL to contain `sort=price_asc`.
  5. Read the first two product cards' prices. Click the second product, "KETCH Men Black Printed Slim Fit T-shirt" (Rs. 129), which is the second lowest priced item. The product opens in a new tab.
  6. Verify the product page heading "KETCH" and "Men Black Printed Slim Fit T-shirt" are shown, with the price Rs. 129.
  7. Click the size "M" button under "SELECT SIZE". Do not use S, since it fails with "Please select a size" in testing.
  8. Click "ADD TO BAG". Wait for "GO TO BAG" to appear.
  9. Verify the header bag link shows "1 Bag" and the button now reads "GO TO BAG".
- Expected Result: The KETCH t-shirt (Rs. 129, the second lowest priced on the sorted listing) is added to the bag. The "GO TO BAG" button appears and the bag count shows 1.
- Expected: First product price (Rs. 94) <= second product price (Rs. 129) on the sorted listing, and the added item's price matches the second card.

### Blockers
- Size S did not register on the first attempt. Using size M worked. This is a required-option quirk, not a blocker.
- No CAPTCHA, login wall, age gate or region redirect was seen.

### Open questions
- The product cards in the sorted listing were read during research, and the Rs. 94 and Rs. 129 values come from that read. The Generator should confirm the second card's price in the live listing before clicking, since promotional prices may change.
- The sort is applied through a hover menu. If sorting does not persist across the navigation to the product page, the second item must be identified again on the listing before clicking.
- Whether "lowest priced" should count only the first page of results was not checked. This plan assumes the first page of the price-ascending sort.
