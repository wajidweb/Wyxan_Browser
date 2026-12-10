export function appConfig() {
  const port = Number(process.env.PORT ?? '3001');

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  return {
    port,
    mongodbUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017',
    mongodbDb: process.env.MONGODB_DB ?? 'small_web',
  };
}
