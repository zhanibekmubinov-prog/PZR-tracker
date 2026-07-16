import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';

/**
 * Централизованная обработка ошибок.
 * Полные детали (стек) пишутся в лог на сервере; клиенту отдаётся
 * безопасное сообщение без раскрытия внутренней информации.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const isHttp = exception instanceof HttpException;
    const status = isHttp ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const clientMessage = isHttp
      ? (exception.getResponse() as any)?.message || exception.message
      : 'Внутренняя ошибка сервера';

    // Лог на сервере (без отдачи стека клиенту)
    const detail = exception instanceof Error ? exception.stack || exception.message : String(exception);
    if (status >= 500) this.logger.error(`${req.method} ${req.url} -> ${status}: ${detail}`);
    else this.logger.warn(`${req.method} ${req.url} -> ${status}: ${clientMessage}`);

    res.status(status).json({
      statusCode: status,
      message: clientMessage,
      path: req.url,
      timestamp: new Date().toISOString(),
    });
  }
}
