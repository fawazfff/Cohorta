import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const BUCKET = process.env.COHORTA_EVIDENCE_BUCKET || "cohorta-evidence";
let client: S3Client | undefined;

export function getEvidenceStorage() {
  if (!client) {
    const { AWS_ENDPOINT_URL_S3, AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY } = process.env;
    if (!AWS_ENDPOINT_URL_S3 || !AWS_REGION || !AWS_ACCESS_KEY_ID || !AWS_SECRET_ACCESS_KEY) {
      throw new Error("Evidence storage is not configured.");
    }
    client = new S3Client({
      region: AWS_REGION,
      endpoint: AWS_ENDPOINT_URL_S3,
      forcePathStyle: true,
      credentials: { accessKeyId: AWS_ACCESS_KEY_ID, secretAccessKey: AWS_SECRET_ACCESS_KEY },
      requestChecksumCalculation: "WHEN_REQUIRED",
    });
  }
  return client;
}

export const evidenceBucket = BUCKET;

export function safeEvidenceFilename(value: string) {
  const name = value.split(/[\\/]/).pop() ?? "evidence";
  return name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+/, "").slice(0, 100) || "evidence";
}

export async function createEvidenceUploadUrl(key: string, contentType: string) {
  return getSignedUrl(getEvidenceStorage(), new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }), { expiresIn: 600 });
}

export async function createEvidenceDownloadUrl(key: string) {
  return getSignedUrl(getEvidenceStorage(), new GetObjectCommand({ Bucket: BUCKET, Key: key, ResponseContentDisposition: "attachment", ResponseContentType: "application/octet-stream" }), { expiresIn: 300 });
}

export async function verifyEvidenceObject(key: string) {
  const result = await getEvidenceStorage().send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
  return Number(result.ContentLength ?? 0);
}

export async function deleteEvidenceObject(key: string) {
  await getEvidenceStorage().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}
