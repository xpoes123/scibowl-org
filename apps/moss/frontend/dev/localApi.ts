// Dev only (vite serve): runs the Vercel functions in api/ inside the Vite dev server, and answers their S3
// requests from a local folder instead of AWS, so snapshots and the live status page work locally without
// credentials and without touching the real buckets.

import type { IncomingMessage, ServerResponse } from "node:http";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Plugin } from "vite";

const S3_HOST_RE = /^s3\.[a-z0-9-]+\.amazonaws\.com$/;
const API_PATH_RE = /^\/api\/([a-z0-9-]+(?:\/[a-z0-9-]+)*)$/;

function xmlEscape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function listFiles(dir: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries.filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
}

// Replaces fetch in the dev server process: requests to s3.<region>.amazonaws.com read and write files under
// rootDir/<bucket>/<key>; everything else goes to the real fetch.
function installLocalS3(rootDir: string) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (!S3_HOST_RE.test(url.host)) return realFetch(input, init);

    const [bucket, ...keyParts] = url.pathname.slice(1).split("/").map(decodeURIComponent);
    const key = keyParts.join("/");
    const bucketDir = path.resolve(rootDir, bucket);
    const filePath = path.resolve(bucketDir, key);
    if (!filePath.startsWith(bucketDir)) return new Response("Bad key", { status: 400 });
    const method = (init?.method ?? "GET").toUpperCase();

    if (method === "PUT") {
      await mkdir(path.dirname(filePath), { recursive: true });
      await writeFile(filePath, String(init?.body ?? ""));
      return new Response("", { status: 200 });
    }
    if (method !== "GET") return new Response("Not supported locally", { status: 501 });

    if (!key) {
      const prefix = url.searchParams.get("prefix") ?? "";
      const keys = (await listFiles(bucketDir))
        .map((f) => path.relative(bucketDir, f).split(path.sep).join("/"))
        .filter((k) => k.startsWith(prefix))
        .sort();
      const contents = keys.map((k) => `<Contents><Key>${xmlEscape(k)}</Key></Contents>`).join("");
      return new Response(`<ListBucketResult>${contents}<IsTruncated>false</IsTruncated></ListBucketResult>`);
    }
    if (!existsSync(filePath)) return new Response("", { status: 404 });
    return new Response(await readFile(filePath));
  };
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return undefined;
  return String(req.headers["content-type"] ?? "").includes("application/json") ? JSON.parse(text) : text;
}

export function serveApiFunctions(mossRoot: string): Plugin {
  const s3Dir = path.resolve(mossRoot, ".moss-dev-s3");
  return {
    name: "moss-serve-api-functions",
    apply: "serve",
    configureServer(server) {
      installLocalS3(s3Dir);
      const placeholders: Record<string, string> = {
        MOSS_SNAPSHOTS_BUCKET: "snapshots",
        MOSS_PACKETS_BUCKET: "packets",
        AWS_REGION: "us-west-1",
        MOSS_PACKETS_AWS_REGION: "us-west-1",
        AWS_ACCESS_KEY_ID: "local",
        AWS_SECRET_ACCESS_KEY: "local",
        MOSS_PACKETS_AWS_ACCESS_KEY_ID: "local",
        MOSS_PACKETS_AWS_SECRET_ACCESS_KEY: "local",
      };
      for (const [name, value] of Object.entries(placeholders)) process.env[name] ??= value;

      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        const m = API_PATH_RE.exec(url.pathname);
        const file = m ? path.resolve(mossRoot, "api", `${m[1]}.ts`) : null;
        if (!file || !existsSync(file)) return next();
        try {
          const mod = await server.ssrLoadModule(file);
          const query = Object.fromEntries(url.searchParams.entries());
          Object.assign(req, { query, body: await readBody(req) });
          await mod.default(req, res);
        } catch (err) {
          server.config.logger.error(`[moss:api] ${url.pathname} failed: ${String(err)}`);
          res.statusCode = 500;
          res.end(JSON.stringify({ detail: "Local API error" }));
        }
      });
      server.config.logger.info(`[moss:api] Serving api/ locally; S3 is the folder ${path.relative(mossRoot, s3Dir)}/`);
    },
  };
}
