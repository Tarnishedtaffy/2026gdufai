import type { FastifyInstance } from 'fastify';
import { DEFAULT_AUDIT_CONFIG } from '../../config/audit.ts';
import { buildMonthlyAudit } from './service.ts';

function firstValue(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === 'string') {
    return value[0];
  }
  return undefined;
}

/** 注册月度收支异常审计路由；鉴权由 app.ts 的全局 onRequest 钩子统一处理。 */
export async function registerAuditRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/audit/monthly', async (request, reply) => {
    const query = request.query as Record<string, unknown>;
    const result = buildMonthlyAudit(
      app.db,
      request.authUserId,
      firstValue(query.month),
      app.config.audit ?? DEFAULT_AUDIT_CONFIG
    );
    return reply.send(result);
  });
}
