import { z } from 'zod';

/** One-time registration fee settings (AED, VAT exclusive). Editable in Admin → Fees. */
export interface RegistrationFeeSettings {
  businessEnabled: boolean;
  businessFee: string;
  influencerEnabled: boolean;
  influencerFee: string;
}

export const DEFAULT_REGISTRATION_SETTINGS: RegistrationFeeSettings = {
  businessEnabled: true,
  businessFee: '50.00',
  influencerEnabled: true,
  influencerFee: '25.00',
};

const amount = z.string().regex(/^\d{1,6}(\.\d{1,2})?$/, 'validation.amount');

export const registrationSettingsSchema = z
  .object({ businessEnabled: z.boolean(), businessFee: amount, influencerEnabled: z.boolean(), influencerFee: amount })
  .partial()
  .strict();

/** The fee a new account of this type must pay, or null when no fee applies. */
export function registrationFeeFor(s: RegistrationFeeSettings, type: 'BUSINESS' | 'INFLUENCER' | 'ADMIN'): string | null {
  if (type === 'ADMIN') return null;
  const [enabled, fee] = type === 'BUSINESS' ? [s.businessEnabled, s.businessFee] : [s.influencerEnabled, s.influencerFee];
  return enabled && Number(fee) > 0 ? Number(fee).toFixed(2) : null;
}
