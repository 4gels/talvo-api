import { MongoClient, Db } from 'mongodb';

type MongoCache = {
  client: MongoClient | null;
  promise: Promise<MongoClient> | null;
};

declare global {
  // eslint-disable-next-line no-var
  var __talvoMongo: MongoCache | undefined;
}

const cached: MongoCache =
  global.__talvoMongo ?? (global.__talvoMongo = { client: null, promise: null });

export async function getDb(): Promise<Db> {
  // ✅ بنقرأ الـ env وقت التشغيل (مش وقت الـ import) عشان ترتيب dotenv
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not set in environment variables');
  }
  const dbName = process.env.MONGODB_DB || 'talvo';

  if (cached.client) {
    return cached.client.db(dbName);
  }

  if (!cached.promise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 5,               // ✅ خفيف على Serverless
      minPoolSize: 0,
      serverSelectionTimeoutMS: 8000,
      retryWrites: true,
    });
    cached.promise = client.connect().catch((err) => {
      // ✅ لو الاتصال فشل، نفضي الـ promise عشان المحاولة الجاية تعيد الاتصال
      cached.promise = null;
      throw err;
    });
  }

  cached.client = await cached.promise;
  return cached.client.db(dbName);
}