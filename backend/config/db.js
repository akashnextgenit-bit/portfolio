import dns from 'node:dns';
import mongoose from 'mongoose';
import { env, mongoSummary } from './env.js';

// Fix Node.js DNS resolution issue on Windows
dns.setServers(['8.8.8.8', '8.8.4.4']);

const options = {
  serverSelectionTimeoutMS: 15000,
  connectTimeoutMS: 15000,
  socketTimeoutMS: 45000,
  maxPoolSize: 10,
  minPoolSize: 0,
  retryWrites: true
};

function directUri() {
  if (!env.mongoDirectSeeds || !env.mongoReplicaSet) return null;

  const source = new URL(env.mongoUri);

  return `mongodb://${source.username}:${source.password}@${env.mongoDirectSeeds}${source.pathname}?authSource=admin&replicaSet=${encodeURIComponent(env.mongoReplicaSet)}&tls=true&retryWrites=true&w=majority`;
}

export async function connectDatabase() {
  mongoose.set('strictQuery', true);

  const summary = mongoSummary();

  try {
    await mongoose.connect(env.mongoUri, options);

    console.info('✓ MongoDB Connected (SRV)');

    return { method: 'srv', ...summary };

  } catch (error) {
    const fallback = directUri();

    const dnsFailure =
      ['ECONNREFUSED', 'ETIMEOUT', 'ENOTFOUND'].includes(error?.code) ||
      /querySrv/i.test(error?.message || '');

    if (!fallback || !dnsFailure) {
      throw error;
    }

    console.warn('SRV lookup failed. Trying direct replica-set connection.');

    await mongoose.connect(fallback, options);

    console.info('✓ MongoDB Connected (Direct)');

    return { method: 'direct', ...summary };
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}