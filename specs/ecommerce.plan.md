Status: DRAFT - awaiting human approval

## Test plan - Sort men's T-shirts by Price: Low to High on https://www.myntra.com/men-tshirts

### What I observed
- The site has a main product grid listing men's T-shirts.
- A "Sort by" dropdown is present on the page, but the option "Price: Low to High" is not visible in the dropdown.
- The task requires sorting by "Price: Low to High" and identifying the first product card's name and price.
- The "Sort by" dropdown does not contain the exact option "Price: Low to High" as per the task description.

### Test cases

#### TC-001: Sort men's T-shirts by Price: Low to High and verify the first product card details [Automate now]
- Priority: High
- Source: Observed
- Pre-conditions: Browser at the site's men's T-shirts listing page.
- Steps:
  1. Locate and click on the "Sort by" dropdown.
  2. Attempt to select the "Price: Low to High" option from the dropdown.
  3. Verify that the main product grid refreshes and the first product card is displayed.
  4. Identify the displayed product name and current selling price from the first product card in the main results grid.
- Expected Result: The first product card in the main results grid displays the product name and current selling price after sorting by "Price: Low to High".

### Blockers
- The "Price: Low to High" option is not available in the "Sort by" dropdown, making it impossible to complete the task as described.

### Open questions
- Why is the "Price: Low to High" option not available in the "Sort by" dropdown?
