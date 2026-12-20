// Server-only: MongoDB Atlas connection for the tourism dashboard.
// The connection string comes from MONGO_URI / MONGODB_URI in the environment, or from the
// Python project's git-ignored `.env` (one folder up, or in this folder), so both halves of
// the project share one secret and nothing is committed.
import dns from "node:dns";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MongoClient, type Db } from "mongodb";

const URI_KEYS = ["MONGO_URI", "MONGODB_URI"];
export const DB_NAME = "tourism_analytics";

function readEnvFile(path: string): string | undefined {
  if (!existsSync(path)) return undefined;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const [key, ...rest] = line.trim().split("=");
    const value = rest.join("=").trim().replace(/^["']|["']$/g, "");
    if (key && URI_KEYS.includes(key.trim()) && value) return value;
  }
  return undefined;
}

function mongoUri(): string {
  const fromEnv = URI_KEYS.map((k) => process.env[k]).find(Boolean);
  const uri =
    fromEnv ?? readEnvFile(resolve(process.cwd(), ".env")) ?? readEnvFile(resolve(process.cwd(), "..", ".env"));
  if (!uri) {
    throw new Error(
      "MONGO_URI introuvable : renseignez-le dans l'environnement ou dans le fichier .env du projet.",
    );
  }
  return uri;
}

// One client per server process; survives Vite hot reloads in development.
const globalForMongo = globalThis as unknown as { __tourismMongo?: Promise<MongoClient> | undefined };

// mongodb+srv:// needs a DNS SRV lookup. On some Windows setups Node only sees 127.0.0.1 as
// its DNS server, where nothing answers (querySrv ECONNREFUSED) although the OS resolves fine.
// Only in that case, fall back to public resolvers.
function fixLoopbackDns() {
  const servers = dns.getServers();
  if (servers.length && servers.every((s) => s.startsWith("127.") || s === "::1")) {
    dns.setServers(["1.1.1.1", "8.8.8.8"]);
  }
}

export async function getDb(): Promise<Db> {
  if (!globalForMongo.__tourismMongo) fixLoopbackDns();
  globalForMongo.__tourismMongo ??= new MongoClient(mongoUri(), { serverSelectionTimeoutMS: 15000 })
    .connect()
    .catch((error) => {
      globalForMongo.__tourismMongo = undefined;
      throw error;
    });
  return (await globalForMongo.__tourismMongo).db(DB_NAME);
}
