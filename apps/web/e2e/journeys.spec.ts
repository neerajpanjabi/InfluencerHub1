import { expect, Page, test } from '@playwright/test';

const uid = () => Math.random().toString(36).slice(2, 8);
const PASSWORD = 'E2ePassword2026';

/** New accounts land on the registration fee page; pay it in the sandbox and continue. */
async function payRegistrationFee(page: Page, total: string) {
  await expect(page).toHaveURL(/\/complete-registration/);
  await expect(page.getByRole('heading', { name: 'Complete your registration' })).toBeVisible();
  await page.getByRole('button', { name: `Pay AED ${total}` }).click();
  await payInSandbox(page);
  await expect(page.getByRole('heading', { name: 'Payment received' })).toBeVisible();
  await expect(page.getByRole('button', { name: /View receipt INV-/ })).toBeVisible();
  await page.getByRole('button', { name: 'Continue to your dashboard' }).click();
}

async function payInSandbox(page: Page) {
  await expect(page.getByText('SANDBOX — no real money moves')).toBeVisible();
  await page.getByRole('button', { name: /Pay \(test card/ }).click();
}

test('business journey: register → paid contact → message → cart → checkout → paid order', async ({ page }) => {
  await page.goto('/en/register/business');
  await page.getByLabel('Business name').fill(`E2E Clinic ${uid()}`);
  await page.getByLabel('Contact person').fill('Test Person');
  await page.getByLabel('Email').fill(`e2e-biz-${uid()}@test.local`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel('Mobile number').fill('0501234567');
  await page.getByLabel('City').fill('Dubai');
  await page.getByLabel('Business category').selectOption({ label: 'Medical and Healthcare' });
  await page.getByLabel(/I agree/).check();
  await expect(page.getByText(/one-time registration fee of AED 52.50/)).toBeVisible();
  await page.getByRole('button', { name: 'Create account' }).click();
  await payRegistrationFee(page, '52.50');
  await expect(page).toHaveURL(/\/business\/onboarding/);
  await page.getByLabel('Product launch').check();
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await expect(page).toHaveURL(/\/en\/business$/);

  // Paid contact
  await page.goto('/en/creators/dr-layla-haddad');
  await page.getByRole('button', { name: 'Unlock contact' }).click();
  await payInSandbox(page);
  await expect(page).toHaveURL(/contact=success/);
  await page.getByRole('button', { name: 'Message creator' }).click();
  await expect(page).toHaveURL(/\/business\/messages\?c=/);
  await page.getByPlaceholder('Write a message…').fill('Hello Dr. Layla — we would love a Reel for our clinic launch.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('we would love a Reel')).toBeVisible();

  // Cart + checkout
  await page.goto('/en/creators/dr-layla-haddad');
  await page.getByRole('button', { name: 'Add to cart' }).first().click();
  await expect(page.getByText('Added to cart')).toBeVisible();
  await page.goto('/en/business/cart');
  await expect(page.getByText(/VAT \(5%\)/)).toBeVisible();
  await page.getByRole('button', { name: 'Proceed to secure payment' }).click();
  await payInSandbox(page);
  await expect(page).toHaveURL(/\/business\/orders\/.+payment=succeeded/);
  await expect(page.getByText('Paid', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Confirmed').first()).toBeVisible();
});

test('creator journey: register → profile → sandbox Instagram connect → rate card with suggestion', async ({ page }) => {
  await page.goto('/en/register/influencer');
  await page.getByLabel('Full legal name').fill('E2E Creator');
  await page.getByLabel('Public display name').fill(`E2E Creator ${uid()}`);
  await page.getByLabel('Email').fill(`e2e-inf-${uid()}@test.local`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel('Mobile number').fill('0559876543');
  await page.getByLabel('City').fill('Dubai');
  await page.getByLabel(/I agree/).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await payRegistrationFee(page, '26.25');
  await expect(page).toHaveURL(/\/influencer\/onboarding/);
  await page.getByLabel('Biography', { exact: true }).fill('Dubai food and lifestyle creator. E2E test profile.');
  await page.getByLabel(/Categories/).selectOption({ label: 'Restaurants and Food' });
  await page.getByRole('switch', { name: /Public profile/ }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/influencer\/accounts/);
  await expect(page.getByRole('heading', { name: 'Connect Instagram, TikTok or both' })).toBeVisible();

  await page.getByRole('button', { name: /Sandbox connect/ }).first().click();
  await expect(page.getByText('SANDBOX — simulated INSTAGRAM login')).toBeVisible();
  await page.getByLabel('Sandbox username').fill(`e2e.${uid()}`);
  await page.getByRole('button', { name: 'Allow access' }).click();
  await expect(page).toHaveURL(/connected=instagram/);
  await expect(page.getByText('API verified').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Connect Instagram, TikTok or both' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Preview what businesses see' })).toBeVisible();

  await page.goto('/en/influencer/rate-cards');
  await page.getByRole('button', { name: 'Add service' }).click();
  await expect(page.getByText(/Suggested range AED/)).toBeVisible();
  await page.getByRole('button', { name: 'Use suggestion' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Reel').first()).toBeVisible();
});

test('login asks for the account type first and checks it', async ({ page }) => {
  await page.goto('/en');
  await page.getByRole('link', { name: 'Log in' }).first().click();
  await expect(page).toHaveURL(/\/en\/login$/);
  await expect(page.getByRole('heading', { name: 'Log in to COLLABO' })).toBeVisible();

  await page.getByRole('link', { name: /Log in as a business/ }).click();
  await expect(page).toHaveURL(/\/en\/login\/business/);
  await expect(page.getByRole('heading', { name: 'Business log in' })).toBeVisible();
  // Creator sign-in options are not offered on the business page.
  await expect(page.getByText('Continue with Instagram')).toHaveCount(0);
  await page.getByLabel('Email').fill('dr-layla-haddad@demo.influencehub.local');
  await page.getByLabel('Password').fill('DemoPass2026!');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByText('This email belongs to an influencer account. Log in as an influencer instead.')).toBeVisible();

  await page.getByRole('link', { name: 'Not a business? Log in as an influencer' }).click();
  await expect(page.getByRole('heading', { name: 'Influencer log in' })).toBeVisible();
  await expect(page.getByText('Continue with Instagram')).toBeVisible();
  await page.getByLabel('Email').fill('dr-layla-haddad@demo.influencehub.local');
  await page.getByLabel('Password').fill('DemoPass2026!');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/en\/influencer$/);
});

test('portal links skip the chooser when the account type is known', async ({ page }) => {
  await page.goto('/en/business/orders');
  await expect(page).toHaveURL(/\/en\/login\/business\?next=/);
});
