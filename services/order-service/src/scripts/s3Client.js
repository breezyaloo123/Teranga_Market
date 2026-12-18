const path = require('path');
const dotenv = require('dotenv');
const { S3Client } = require('@aws-sdk/client-s3');

dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

/**
 * Construit un client S3 pointant vers RustFS en validant les identifiants.
 */
function createRustfsClient() {
  const accessKeyId = process.env.RUSTFS_ACCESS_KEY || (process.env.NODE_ENV === 'production' ? '' : 'admin');
  const secretAccessKey = process.env.RUSTFS_SECRET_KEY || (process.env.NODE_ENV === 'production' ? '' : 'password123');

  if (!accessKeyId || !secretAccessKey) {
    throw new Error('RUSTFS_ACCESS_KEY et RUSTFS_SECRET_KEY sont requis en production.');
  }

  return new S3Client({
    endpoint: process.env.RUSTFS_ENDPOINT || 'http://localhost:9000',
    region: 'us-east-1',
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
  });
}

module.exports = { createRustfsClient };
