import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { queryPage, queryPerPage } from '@24f/shared';
import { ZodPipe } from '../../common/zod.pipe';
import { AllowStatus, CurrentUser, JwtAuthGuard } from '../auth/auth.module';
import { requireIdemKey } from '../employer/employer-common';
import { PrismaService } from '../../common/prisma.service';
import { withIdempotency } from '../withdrawals/idempotency';
import { JobsService } from './jobs.service';
import { jobWriteSchema, type JobWrite } from './job-rules';

const listQuery = z.object({
  tab: z.enum(['running', 'paused', 'completed', 'drafts']).optional().default('running'),
  q: z.string().trim().max(80).optional(),
  page: queryPage,
  per_page: queryPerPage(10),
});
const quoteBody = z.object({ reward_usd: z.string().optional(), slots_total: z.number().int().optional(), boost_days: z.number().int().min(0).max(30).optional() });
const publishBody = z.object({ posting_rules_accepted: z.boolean().optional(), expected_total_reserved_usd: z.string().optional(), expected_boost_fee_usd: z.string().optional() });
const promoteBody = z.object({ kind: z.enum(['top', 'pin', 'combo']), expected_price_usd: z.string().max(20).optional() });
const resumeBody = z.object({ expected_reserve_usd: z.string().optional() });
const closeBody = z.object({ dry_run: z.boolean().optional() });
const slotsBody = z.object({ add_slots: z.number().int(), expected_amount_usd: z.string().optional() });
const marketQuery = z.object({ category: z.string().optional(), time_per_task: z.string().optional() });

/** Employer jobs (Doc 06 §5.8). */
@Controller('employer')
@UseGuards(JwtAuthGuard)
export class JobsController {
  constructor(
    private readonly jobs: JobsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('jobs')
  list(@CurrentUser('id') uid: string, @Query(new ZodPipe(listQuery)) q: z.infer<typeof listQuery>) {
    return this.jobs.list(uid, q);
  }

  @Post('jobs')
  @HttpCode(201)
  create(@CurrentUser('id') uid: string, @Body(new ZodPipe(jobWriteSchema)) body: JobWrite) {
    return this.jobs.create(uid, body);
  }

  @Get('job-categories')
  categories() {
    return this.jobs.categories();
  }

  /** Post-a-job settings: minimum spend, schedule limit, promotion prices. */
  @Get('job-options')
  options() {
    return this.jobs.options();
  }

  @Get('market-rates')
  market(@Query(new ZodPipe(marketQuery)) q: z.infer<typeof marketQuery>) {
    return this.jobs.marketRates(q);
  }

  @Get('jobs/:publicId')
  get(@CurrentUser('id') uid: string, @Param('publicId') id: string) {
    return this.jobs.get(uid, id);
  }

  @Patch('jobs/:publicId')
  update(@CurrentUser('id') uid: string, @Param('publicId') id: string, @Body(new ZodPipe(jobWriteSchema)) body: JobWrite) {
    return this.jobs.update(uid, id, body);
  }

  @Delete('jobs/:publicId')
  remove(@CurrentUser('id') uid: string, @Param('publicId') id: string) {
    return this.jobs.remove(uid, id);
  }

  @Post('jobs/:publicId/quote')
  @HttpCode(200)
  quote(@CurrentUser('id') uid: string, @Param('publicId') id: string, @Body(new ZodPipe(quoteBody)) body: z.infer<typeof quoteBody>) {
    return this.jobs.quote(uid, id, body);
  }

  @Post('jobs/:publicId/publish')
  @HttpCode(200)
  publish(
    @CurrentUser('id') uid: string,
    @Param('publicId') id: string,
    @Headers('idempotency-key') key: string | undefined,
    @Body(new ZodPipe(publishBody)) body: z.infer<typeof publishBody>,
  ) {
    requireIdemKey(key);
    return this.jobs.publish(uid, id, body);
  }

  @Post('jobs/:publicId/pause')
  @HttpCode(200)
  @AllowStatus('active', 'restricted')
  pause(@CurrentUser('id') uid: string, @Param('publicId') id: string) {
    return this.jobs.pause(uid, id);
  }

  @Post('jobs/:publicId/resume')
  @HttpCode(200)
  resume(@CurrentUser('id') uid: string, @Param('publicId') id: string, @Body(new ZodPipe(resumeBody)) body: z.infer<typeof resumeBody>) {
    return this.jobs.resume(uid, id, body);
  }

  /** Delete with a preview: `{ dry_run: true }` returns blockers and the refund, changing nothing. */
  @Post('jobs/:publicId/delete')
  @HttpCode(200)
  @AllowStatus('active', 'restricted')
  deleteJob(@CurrentUser('id') uid: string, @Param('publicId') id: string, @Body(new ZodPipe(closeBody)) body: z.infer<typeof closeBody>) {
    return this.jobs.remove(uid, id, body);
  }

  @Post('jobs/:publicId/close')
  @HttpCode(200)
  @AllowStatus('active', 'restricted')
  close(@CurrentUser('id') uid: string, @Param('publicId') id: string, @Body(new ZodPipe(closeBody)) body: z.infer<typeof closeBody>) {
    return this.jobs.close(uid, id, body);
  }

  @Post('jobs/:publicId/slots')
  @HttpCode(200)
  slots(
    @CurrentUser('id') uid: string,
    @Param('publicId') id: string,
    @Headers('idempotency-key') key: string | undefined,
    @Body(new ZodPipe(slotsBody)) body: z.infer<typeof slotsBody>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const k = requireIdemKey(key);
    // A retry with the same key gets the stored response instead of adding slots again.
    return withIdempotency(this.prisma, { userId: uid, key: k, method: 'POST', path: `/employer/jobs/${id}/slots`, body, res }, async () => ({
      status: 200,
      body: await this.jobs.addSlots(uid, id, body, k),
    }));
  }

  /** Top ($5), Pin ($10) or Combo ($8) from the available balance (CR-2026-11b). */
  @Post('jobs/:publicId/promote')
  @HttpCode(200)
  promote(
    @CurrentUser('id') uid: string,
    @Param('publicId') id: string,
    @Headers('idempotency-key') key: string | undefined,
    @Body(new ZodPipe(promoteBody)) body: z.infer<typeof promoteBody>,
  ) {
    return this.jobs.promote(uid, id, body, requireIdemKey(key));
  }

  @Post('jobs/:publicId/duplicate')
  @HttpCode(201)
  duplicate(@CurrentUser('id') uid: string, @Param('publicId') id: string) {
    return this.jobs.duplicate(uid, id);
  }

  @Get('jobs/:publicId/performance')
  performance(@CurrentUser('id') uid: string, @Param('publicId') id: string) {
    return this.jobs.performance(uid, id);
  }
}
