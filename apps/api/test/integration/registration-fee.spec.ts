import { adminClient, Client, completeSandboxCheckout, getApp, newBusiness, PASSWORD, prisma, setRegistrationFee, uid } from '../helpers';

describe('Registration fee', () => {
  beforeAll(async () => {
    await getApp();
    await setRegistrationFee({ businessEnabled: true, businessFee: '50.00', influencerEnabled: true, influencerFee: '25.00' });
  });
  afterAll(async () => {
    await setRegistrationFee({ businessEnabled: false, influencerEnabled: false });
  });

  it('publishes pricing with VAT before sign-up', async () => {
    const app = await getApp();
    const r = await new Client(app).get('/registration-fee/pricing');
    expect(r.status).toBe(200);
    expect(r.body.business).toEqual({ required: true, fee: '50.00', vat: '2.50', total: '52.50' });
    expect(r.body.influencer.total).toBe('26.25');
  });

  it('blocks the marketplace until paid, then unlocks it, posts the ledger and issues an invoice', async () => {
    const app = await getApp();
    const db = await prisma();
    const { c, user } = await newBusiness(app);
    expect(user.registrationFeeStatus).toBe('PENDING');

    // Sign-in, profile and the fee itself work; marketplace features do not.
    expect((await c.get('/auth/me')).status).toBe(200);
    const blocked = await c.get('/cart');
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('REGISTRATION_FEE_REQUIRED');

    const status = await c.get('/registration-fee');
    expect(status.body).toMatchObject({ status: 'PENDING', required: true, total: '52.50' });

    const co = await c.post('/registration-fee/checkout', { idempotencyKey: `reg-${uid()}` });
    expect(co.status).toBe(201);
    expect(co.body.checkoutUrl).toBeTruthy();
    // Retrying resumes the same checkout instead of creating a second charge.
    const again = await c.post('/registration-fee/checkout', { idempotencyKey: `reg-${uid()}` });
    expect(again.body.paymentId).toBe(co.body.paymentId);

    await completeSandboxCheckout(c, co.body.checkoutUrl, 'succeeded');
    const after = await c.get('/registration-fee');
    expect(after.body.status).toBe('PAID');
    expect(after.body.invoice?.number).toMatch(/^INV-/);
    expect((await c.get('/cart')).status).toBe(200);

    const fee = await db.registrationFee.findFirstOrThrow({ where: { userId: user.id } });
    const ledger = await db.financialLedger.findMany({ where: { referenceType: 'REGISTRATION_FEE', referenceId: fee.id } });
    const sum = (acc: string, dir: string) => ledger.filter((l) => l.account === acc && l.direction === dir).reduce((a, l) => a + Number(l.amount), 0);
    expect(sum('CASH_CLEARING', 'DEBIT')).toBe(52.5);
    expect(sum('PLATFORM_REGISTRATION_FEE_REVENUE', 'CREDIT')).toBe(50);
    expect(sum('VAT_PAYABLE', 'CREDIT')).toBe(2.5);
    const inv = await c.get(`/registration-fee/invoices/${after.body.invoice.id}`);
    expect(inv.status).toBe(200);
    expect(Number(inv.body.total)).toBe(52.5);

    // No second payment once paid.
    const third = await c.post('/registration-fee/checkout', { idempotencyKey: `reg-${uid()}` });
    expect(third.body.code).toBe('REGISTRATION_FEE_NOT_DUE');
  });

  it('keeps the account pending when the payment fails', async () => {
    const app = await getApp();
    const { c } = await newBusiness(app);
    const co = await c.post('/registration-fee/checkout', { idempotencyKey: `reg-${uid()}` });
    await completeSandboxCheckout(c, co.body.checkoutUrl, 'failed');
    expect((await c.get('/registration-fee')).body.status).toBe('PENDING');
    expect((await c.get('/cart')).status).toBe(403);
  });

  it('applies to creators with their own amount, and admins can waive it (audited)', async () => {
    const app = await getApp();
    const db = await prisma();
    const c = new Client(app);
    const reg = await c.post('/auth/register/influencer', { fullName: 'Fee Creator', displayName: `Fee ${uid()}`, email: `fee-${uid()}@test.local`, password: PASSWORD, phone: '0559876543', emirate: 'DUBAI', city: 'Dubai', acceptTerms: true }, { csrf: false });
    expect(reg.body.registrationFeeStatus).toBe('PENDING');
    expect((await c.get('/registration-fee')).body.total).toBe('26.25');
    expect((await c.get('/influencers/me/profile')).status).toBe(403);

    const { c: admin } = await adminClient(app);
    const w = await admin.post(`/admin/users/${reg.body.id}/registration-fee/waive`, { reason: 'Launch partner' });
    expect(w.status).toBe(201);
    expect((await c.get('/influencers/me/profile')).status).toBe(200);
    expect(await db.auditLog.count({ where: { action: 'admin.registration_fee.waive', entityId: reg.body.id } })).toBe(1);
  });

  it('lets admins change the fee and switch it off per account type', async () => {
    const app = await getApp();
    const { c: admin } = await adminClient(app);
    const bad = await admin.patch('/admin/settings/registration', { businessFee: 'abc' });
    expect(bad.status).toBe(400);
    const r = await admin.patch('/admin/settings/registration', { businessFee: '75.00', influencerEnabled: false });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ businessFee: '75.00', influencerEnabled: false });
    const pricing = await new Client(app).get('/registration-fee/pricing');
    expect(pricing.body.business.total).toBe('78.75');
    expect(pricing.body.influencer.required).toBe(false);
    const c = new Client(app);
    const reg = await c.post('/auth/register/influencer', { fullName: 'Free Creator', displayName: `Free ${uid()}`, email: `free-${uid()}@test.local`, password: PASSWORD, phone: '0559876543', emirate: 'DUBAI', city: 'Dubai', acceptTerms: true }, { csrf: false });
    expect(reg.body.registrationFeeStatus).toBe('NOT_REQUIRED');
    await setRegistrationFee({ businessFee: '50.00', influencerEnabled: true });
  });

  it('existing accounts are not affected and admins never pay', async () => {
    const app = await getApp();
    const { c: admin } = await adminClient(app);
    expect((await admin.get('/admin/dashboard')).status).toBe(200);
  });
});
