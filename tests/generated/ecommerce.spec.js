const { expect, test } = require('@playwright/test');
const { EcommercePage } = require('../../pages/generated/EcommercePage');;

test.describe('E-commerce: LipstickunderBeautysortedbypricelowtohighaddthesecondlowestpriceditemtobag', () => {

  test('TC-001: LipstickunderBeautysortedbypricelowtohighaddthesecondlowestpriceditemtobag', async ({ page }) => {
    const ep = new EcommercePage(page);

    for (const { id, description } of ep.steps) {
      await test.step(`${id}: ${description}`, async () => {
        await ep.runStep(id);
      });
    }
  });
});
