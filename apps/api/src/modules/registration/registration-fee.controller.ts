import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { AllowUnpaidRegistration, AuthUser, CurrentUser, Public, ReqMeta, RequirePermissions, UserTypes } from '../../common/decorators';
import { zbody } from '../../common/pipes/zod.pipe';
import type { AuditContext } from '../../common/services/audit.service';
import { RegistrationFeeService } from './registration-fee.service';

@ApiTags('registration-fee')
@AllowUnpaidRegistration()
@Controller('registration-fee')
export class RegistrationFeeController {
  constructor(private readonly svc: RegistrationFeeService) {}

  @Public()
  @Get('pricing')
  pricing() {
    return this.svc.pricing();
  }

  @UserTypes('BUSINESS', 'INFLUENCER')
  @Get()
  status(@CurrentUser() u: AuthUser) {
    return this.svc.status(u.id);
  }

  @UserTypes('BUSINESS', 'INFLUENCER')
  @Get('invoices/:id')
  invoice(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.svc.invoice(u.id, id);
  }

  @UserTypes('BUSINESS', 'INFLUENCER')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('checkout')
  checkout(@CurrentUser() u: AuthUser, @Body(zbody(z.object({ idempotencyKey: z.string().min(8).max(100), locale: z.enum(['en', 'ar']).optional() }))) b: { idempotencyKey: string; locale?: 'en' | 'ar' }) {
    return this.svc.checkout(u.id, b.idempotencyKey, b.locale ?? u.locale);
  }
}

@ApiTags('admin')
@Controller('admin/users')
export class AdminRegistrationFeeController {
  constructor(private readonly svc: RegistrationFeeService) {}

  @RequirePermissions('users.manage')
  @Post(':id/registration-fee/waive')
  waive(@ReqMeta() m: AuditContext, @Param('id') id: string, @Body(zbody(z.object({ reason: z.string().trim().min(3).max(300) }))) b: { reason: string }) {
    return this.svc.waive(m, id, b.reason);
  }

  @RequirePermissions('users.manage')
  @Post(':id/registration-fee/require')
  require(@ReqMeta() m: AuditContext, @Param('id') id: string) {
    return this.svc.require(m, id);
  }
}
