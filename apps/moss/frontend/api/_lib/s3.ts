import crypto from "node:crypto";

// S3 requests signed with AWS Signature Version 4, for the functions in api/. Vercel does not serve files whose
// path starts with an underscore, so this folder is not an endpoint.

export type S3Config = {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
};

// Reads the config from the named environment variables, or returns null if any is unset.
export function s3ConfigFromEnv(names: S3Config): S3Config | null {
  const config = {
    bucket: process.env[names.bucket] || "",
    region: process.env[names.region] || "",
    accessKeyId: process.env[names.accessKeyId] || "",
    secretAccessKey: process.env[names.secretAccessKey] || "",
  };
  return Object.values(config).every(Boolean) ? config : null;
}

function sha256Hex(payload: string): string {
  return crypto.createHash("sha256").update(payload, "utf8").digest("hex");
}

function hmac(key: crypto.BinaryLike, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

// Sends a signed request for an object, or for the bucket itself when key is "" (e.g. to list it).
export async function s3Fetch(
  config: S3Config,
  method: "GET" | "PUT",
  key: string,
  options: { query?: Record<string, string>; body?: string; contentType?: string } = {}
): Promise<Response> {
  const { query = {}, body = "", contentType } = options;
  const host = `s3.${config.region}.amazonaws.com`;
  const encodedKey = key
    .split("/")
    .map((seg) => encodeRfc3986(seg))
    .join("/");
  const path = `/${encodeRfc3986(config.bucket)}${key ? `/${encodedKey}` : ""}`;
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${encodeRfc3986(k)}=${encodeRfc3986(query[k])}`)
    .join("&");

  const amzDate = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body);
  const headers: Record<string, string> = { host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate };
  if (contentType) headers["content-type"] = contentType;
  const signedHeaderNames = Object.keys(headers).sort();
  const canonicalHeaders = signedHeaderNames.map((name) => `${name}:${headers[name]}`).join("\n") + "\n";
  const signedHeaders = signedHeaderNames.join(";");
  const canonicalRequest = [method, path, canonicalQuery, canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256Hex(canonicalRequest)].join("\n");
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${config.secretAccessKey}`, dateStamp), config.region), "s3"), "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  return fetch(`https://${host}${path}${canonicalQuery ? `?${canonicalQuery}` : ""}`, {
    method,
    headers: {
      ...headers,
      authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
    body: method === "PUT" ? body : undefined,
  });
}
