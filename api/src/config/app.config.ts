export function appConfig() {
  const port = Number(process.env.PORT ?? '3001');

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  const mongodbUri = process.env.MONGODB_URI?.trim();
  if (!mongodbUri) {
    throw new Error('Set MONGODB_URI in api/.env to your MongoDB Atlas connection string.');
  }

  return {
    port,
    mongodbUri,
    mongodbDb: process.env.MONGODB_DB?.trim() || 'Wyxan_Browser',
  };
}
