import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} was not found`));
}

export function errorHandler(error, _req, res, _next) {
  let statusCode = error.statusCode || 500;
  let message = error.message || 'Internal server error';
  let details = error.details || null;

  if (error.code === '23505') {
    statusCode = 409;
    const field = error.detail?.match(/\(([^)]+)\)/)?.[1] || 'value';
    message = `A record with this ${field.replace(/_/g, ' ')} already exists`;
  } else if (error.code === '23503') {
    statusCode = 409;
    message = 'This record is linked to other data and cannot be changed or removed';
  } else if (error.code === '23514' || error.code === '22P02') {
    statusCode = 400;
    message = 'One or more values are invalid';
  } else if (error.code === 'LIMIT_FILE_SIZE') {
    statusCode = 400;
    message = `File is too large. Maximum size is ${env.maxUploadMb} MB`;
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body contains invalid JSON';
  }

  if (statusCode >= 500) {
    console.error(error);
  }

  res.status(statusCode).json({
    success: false,
    message,
    details,
    ...(env.nodeEnv === 'development' && statusCode >= 500 ? { stack: error.stack } : {}),
  });
}
