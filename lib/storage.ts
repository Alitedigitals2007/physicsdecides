import { PutObjectCommand, GetObjectCommand, DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const ENDPOINT = process.env.S3_ENDPOINT || '';
const BUCKET = process.env.S3_BUCKET || 'electionary';
const REGION = process.env.S3_REGION || 'us-east-1';
const ACCESS_KEY = process.env.S3_ACCESS_KEY_ID || '';
const SECRET_KEY = process.env.S3_SECRET_ACCESS_KEY || '';

const client = new S3Client({
  endpoint: ENDPOINT || undefined,
  region: REGION,
  credentials: { accessKeyId: ACCESS_KEY, secretAccessKey: SECRET_KEY },
  forcePathStyle: !!ENDPOINT,
});

export interface FileUploadResult {
  key: string;
  url: string;
  contentType: string;
  size: number;
}

export async function uploadFile(params: {
  key: string;
  body: Buffer | Uint8Array | string;
  contentType: string;
}): Promise<FileUploadResult> {
  await client.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: params.key,
    Body: params.body,
    ContentType: params.contentType,
  }));
  const url = `${ENDPOINT || `https://${BUCKET}.s3.${REGION}.amazonaws.com`}/${params.key}`;
  return { key: params.key, url, contentType: params.contentType, size: Buffer.byteLength(params.body) };
}

export async function getFileUrl(key: string, expiresIn = 3600): Promise<string> {
  const command = new GetObjectCommand({ Bucket: BUCKET, Key: key });
  return getSignedUrl(client, command, { expiresIn });
}

export async function deleteFile(key: string): Promise<void> {
  await client.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}

export function validateFileUpload(file: { mimetype: string; size: number; originalname: string }): { ok: boolean; error?: string } {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  const maxSize = 10 * 1024 * 1024; // 10 MB
  if (!allowedTypes.includes(file.mimetype)) {
    return { ok: false, error: 'File type not allowed' };
  }
  if (file.size > maxSize) {
    return { ok: false, error: 'File too large (max 10 MB)' };
  }
  return { ok: true };
}
