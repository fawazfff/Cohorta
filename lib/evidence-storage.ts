import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
  GetBucketCorsCommand,
  PutBucketCorsCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHash } from "node:crypto";

const BUCKET = process.env.COHORTA_EVIDENCE_BUCKET || "cohorta-evidence";
const EVIDENCE_ORIGINS = [
  "https://cohorta-git-main-fawaz-ibrahims-projects.vercel.app",
  "https://cohorta-fawaz-ibrahims-projects.vercel.app",
  "https://cohorta-brown.vercel.app",
];
let client: S3Client | undefined;
let corsSetup: Promise<void> | undefined;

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

/**
 * API-created Neon buckets do not necessarily have the browser CORS policy
 * that the Neon CLI applies. Set a narrow policy for the exact Cohorta origins
 * before returning a browser PUT URL. Credentials stay on the server.
 */
export async function ensureEvidenceBucketCors() {
  if (!corsSetup) {
    corsSetup = (async () => {
      const s3 = getEvidenceStorage();
      let configured = false;
      try {
        const current = await s3.send(new GetBucketCorsCommand({ Bucket: BUCKET }));
        configured = Boolean(current.CORSRules?.some(rule =>
          EVIDENCE_ORIGINS.every(origin => rule.AllowedOrigins?.includes(origin)) &&
          rule.AllowedMethods?.includes("PUT") &&
          rule.AllowedHeaders?.includes("*")
        ));
      } catch {
        // A bucket with no CORS document returns an error. The PUT below
        // either creates the policy or surfaces a real permission problem.
      }

      if (!configured) {
        await s3.send(new PutBucketCorsCommand({
          Bucket: BUCKET,
          CORSConfiguration: {
            CORSRules: [{
              AllowedOrigins: EVIDENCE_ORIGINS,
              AllowedMethods: ["GET", "HEAD", "PUT"],
              AllowedHeaders: ["*"],
              ExposeHeaders: ["ETag"],
              MaxAgeSeconds: 3600,
            }],
          },
        }));
      }
    })().catch(error => {
      corsSetup = undefined;
      throw error;
    });
  }

  await corsSetup;
}

export function safeEvidenceFilename(value: string) {
  const name = value.split(/[\\/]/).pop() ?? "evidence";
  return name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+/, "").slice(0, 100) || "evidence";
}

export async function createEvidenceUploadUrl(key: string, contentType: string, size: number) {
  return getSignedUrl(getEvidenceStorage(), new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    ContentType: contentType,
    ContentLength: size,
  }), { expiresIn: 600 });
}

export async function createEvidenceDownloadUrl(key: string) {
  return getSignedUrl(getEvidenceStorage(), new GetObjectCommand({ Bucket: BUCKET, Key: key, ResponseContentDisposition: "attachment", ResponseContentType: "application/octet-stream" }), { expiresIn: 300 });
}

function hasAscii(bytes: Uint8Array, offset: number, value: string) {
  return Array.from(value).every((character, index) => bytes[offset + index] === character.charCodeAt(0));
}

function matchesEvidenceSignature(bytes: Uint8Array, contentType: string) {
  switch (contentType) {
    case "image/jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/png":
      return bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte);
    case "image/webp":
      return bytes.length >= 12 && hasAscii(bytes, 0, "RIFF") && hasAscii(bytes, 8, "WEBP");
    case "video/mp4":
      return bytes.length >= 12 && hasAscii(bytes, 4, "ftyp");
    case "application/pdf":
      return bytes.length >= 5 && hasAscii(bytes, 0, "%PDF-");
    default:
      return false;
  }
}

export async function verifyEvidenceObject(key: string) {
  const storage = getEvidenceStorage();
  const metadata = await storage.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
  const size = Number(metadata.ContentLength ?? 0);
  const contentType = (metadata.ContentType ?? "").split(";")[0].trim().toLowerCase();
  if (size < 1) return { size, validType: false, contentType };

  // Only read the first 16 bytes. The actual file content, not the browser's
  // MIME declaration or filename extension, determines the accepted type.
  const sample = await storage.send(new GetObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Range: "bytes=0-15",
  }));
  const bytes = await sample.Body?.transformToByteArray();
  const validType = Boolean(bytes && matchesEvidenceSignature(bytes, contentType));
  let sha256: string | null = null;
  if (validType) {
    const full = await storage.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    const body = await full.Body?.transformToByteArray();
    if (body) sha256 = createHash("sha256").update(body).digest("hex");
  }
  return { size, validType, contentType, sha256 };
}

export async function deleteEvidenceObject(key: string) {
  await getEvidenceStorage().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}
