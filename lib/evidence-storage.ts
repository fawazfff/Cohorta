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

const BUCKET = process.env.COHORTA_EVIDENCE_BUCKET || "cohorta-evidence";
const EVIDENCE_ORIGINS = [
  "https://cohorta-git-main-fawaz-ibrahims-projects.vercel.app",
  "https://cohorta-6nxxs7h5x-fawaz-ibrahims-projects.vercel.app",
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
