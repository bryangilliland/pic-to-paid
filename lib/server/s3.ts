import "server-only";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const s3Configured = () => Boolean(process.env.BUCKET_NAME);
const s3 = () => new S3Client({ region: process.env.BUCKET_REGION });

export async function presignUpload(key: string, contentType: string) {
  return getSignedUrl(s3(), new PutObjectCommand({ Bucket: process.env.BUCKET_NAME, Key: key, ContentType: contentType }), { expiresIn: 300 });
}
export async function presignView(key: string) {
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: process.env.BUCKET_NAME, Key: key }), { expiresIn: 600 });
}
export async function readObject(key: string): Promise<{ bytes: Uint8Array; contentType: string }> {
  const out = await s3().send(new GetObjectCommand({ Bucket: process.env.BUCKET_NAME, Key: key }));
  return { bytes: await out.Body!.transformToByteArray(), contentType: out.ContentType || "image/jpeg" };
}
