import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { calculateVat, fromMinor, registrationFeeFor, toMinor } from '@influencehub/shared';
import { PrismaService } from '../../common/services/prisma.service';
import { SettingsService } from '../../common/services/settings.service';
import { AuditService, AuditContext } from '../../common/services/audit.service';
import { env } from '../../config/env';
import { PaymentsService } from '../payments/payments.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class RegistrationFeeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly payments: PaymentsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private async quote(type: 'BUSINESS' | 'INFLUENCER') {
    const fee = registrationFeeFor(await this.settings.registration(), type);
    if (!fee) return { required: false as const, fee: null, vat: null, total: null };
    const net = toMinor(fee);
    const vat = calculateVat(net, 'STANDARD', await this.settings.vat());
    return { required: true as const, fee: fromMinor(net), vat: fromMinor(vat), total: fromMinor(net + vat) };
  }

  /** Public: shown on the sign-up pages so the fee is known before registering. */
  async pricing() {
    return { currency: 'AED', business: await this.quote('BUSINESS'), influencer: await this.quote('INFLUENCER') };
  }

  async status(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { type: true, registrationFeeStatus: true } });
    if (user.type === 'ADMIN') throw new ForbiddenException();
    const fees = await this.prisma.registrationFee.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { id: true, amount: true, vatAmount: true, totalAmount: true, status: true, paidAt: true, createdAt: true },
    });
    const invoice = await this.prisma.invoice.findFirst({ where: { registrationFeeId: { in: fees.map((f) => f.id) } }, select: { id: true, number: true } });
    return { status: user.registrationFeeStatus, userType: user.type, currency: 'AED', ...(await this.quote(user.type)), history: fees, invoice };
  }

  /** Starts (or resumes) a hosted checkout for the caller's registration fee. */
  async checkout(userId: string, idempotencyKey: string, locale: 'en' | 'ar') {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { businessProfile: true, influencerProfile: true } });
    if (user.type === 'ADMIN') throw new ForbiddenException();
    if (user.registrationFeeStatus !== 'PENDING') throw new BadRequestException({ code: 'REGISTRATION_FEE_NOT_DUE' });
    const q = await this.quote(user.type);
    if (!q.required) {
      // The fee was switched off after this account registered: nothing to pay.
      await this.prisma.user.update({ where: { id: userId }, data: { registrationFeeStatus: 'NOT_REQUIRED' } });
      return { status: 'NOT_REQUIRED' as const };
    }
    const success = `/${locale}/complete-registration?paid=1`;
    const cancel = `/${locale}/complete-registration?cancelled=1`;
    const label = locale === 'ar' ? 'رسوم التسجيل في InfluenceHub' : 'InfluenceHub registration fee';
    const pending = await this.prisma.registrationFee.findFirst({
      where: { userId, status: { in: ['CREATED', 'PENDING'] }, totalAmount: q.total, createdAt: { gt: new Date(Date.now() - 30 * 60_000) } },
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (pending?.payments[0]) return { status: 'PAYMENT_REQUIRED' as const, ...(await this.payments.startCheckout(pending.payments[0], label, success, cancel, user.email)) };

    const { fee, payment } = await this.prisma.$transaction(async (tx) => {
      const fee = await tx.registrationFee.create({
        data: { userId, userType: user.type as 'BUSINESS' | 'INFLUENCER', amount: q.fee, vatAmount: q.vat, totalAmount: q.total, status: 'PENDING', idempotencyKey: `${userId}:${idempotencyKey}` },
      });
      const payment = await tx.payment.create({ data: { purpose: 'REGISTRATION', registrationFeeId: fee.id, provider: env().PAYMENT_PROVIDER, amount: fee.totalAmount, idempotencyKey: `registration-${fee.id}` } });
      return { fee, payment };
    });
    await this.audit.log({ actorId: userId }, 'registration_fee.checkout', 'RegistrationFee', fee.id, undefined, { total: fee.totalAmount.toString() });
    return { status: 'PAYMENT_REQUIRED' as const, ...(await this.payments.startCheckout(payment, label, success, cancel, user.email)) };
  }

  /** Registration invoice, visible to the paying user (business or creator). */
  async invoice(userId: string, invoiceId: string) {
    const inv = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!inv?.registrationFeeId || !(await this.prisma.registrationFee.findFirst({ where: { id: inv.registrationFeeId, userId } }))) throw new NotFoundException();
    return inv;
  }

  /** Admin: let an account in without paying (e.g. partners, promotions). */
  async waive(ctx: AuditContext, userId: string, reason: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.type === 'ADMIN') throw new NotFoundException();
    if (user.registrationFeeStatus !== 'PENDING') throw new BadRequestException({ code: 'REGISTRATION_FEE_NOT_DUE' });
    await this.prisma.user.update({ where: { id: userId }, data: { registrationFeeStatus: 'WAIVED' } });
    await this.audit.log(ctx, 'admin.registration_fee.waive', 'User', userId, { registrationFeeStatus: 'PENDING' }, { registrationFeeStatus: 'WAIVED', reason });
    await this.notifications.notify(userId, 'REGISTRATION_FEE_WAIVED', {}, user.type === 'BUSINESS' ? '/business' : '/influencer');
    return { ok: true };
  }

  /** Admin: require the fee again from an account that has not paid (e.g. a waiver given by mistake). */
  async require(ctx: AuditContext, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.type === 'ADMIN') throw new NotFoundException();
    if (user.registrationFeeStatus === 'PAID' || user.registrationFeeStatus === 'PENDING') throw new BadRequestException({ code: 'REGISTRATION_FEE_NOT_DUE' });
    await this.prisma.user.update({ where: { id: userId }, data: { registrationFeeStatus: 'PENDING' } });
    await this.audit.log(ctx, 'admin.registration_fee.require', 'User', userId, { registrationFeeStatus: user.registrationFeeStatus }, { registrationFeeStatus: 'PENDING' });
    return { ok: true };
  }
}
