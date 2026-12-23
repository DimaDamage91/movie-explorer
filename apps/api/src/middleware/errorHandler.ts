import type { NextFunction, Request, Response } from 'express';

export function errorHandler(
  _error: unknown,
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  void next;
  if (!response.headersSent) {
    response.status(500).json({ error: 'Internal server error' });
  }
}
