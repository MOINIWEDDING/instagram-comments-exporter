import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Sesión de la cuenta de Instagram conectada. El token se guarda cifrado (AES-256-GCM) en una
// cookie httpOnly: nunca llega al navegador en claro ni se guarda en el servidor.

export const SESSION_COOKIE = "ig_account";
export const STATE_COOKIE = "ig_oauth_state";

export interface IgSession {
  token: string;
  /** Id de la cuenta de Instagram conectada. */
  userId: string;
  username: string;
  /** Cómo se conectó (sesiones viejas sin este campo son "instagram"). */
  provider?: "instagram" | "facebook";
  /** Momento (ms) en que se obtuvo o renovó el token de larga duración. */
  issuedAt: number;
}

function key(): Buffer {
  const secret = process.env.SESSION_SECRET || process.env.INSTAGRAM_APP_SECRET;
  if (!secret) throw new Error("Falta SESSION_SECRET (o INSTAGRAM_APP_SECRET) para cifrar la sesión.");
  return createHash("sha256").update(secret).digest();
}

export function canSeal(): boolean {
  return Boolean(process.env.SESSION_SECRET || process.env.INSTAGRAM_APP_SECRET);
}

function seal(value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

function open<T>(value: string | undefined): T | null {
  if (!value) return null;
  try {
    const raw = Buffer.from(value, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const json = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

export function sealSession(session: IgSession): string {
  return seal(session);
}

export function openSession(value: string | undefined): IgSession | null {
  const parsed = open<IgSession>(value);
  return parsed?.token && parsed.userId ? parsed : null;
}

// Sesión de Instagram para leer comentarios por enlace, pegada desde la app. Tiene prioridad sobre
// IG_SESSIONID de las variables de entorno y vive solo en el navegador de quien la pegó.
export const SCRAPER_COOKIE = "ig_scraper_session";

export interface ScraperSession {
  sessionId: string;
  dsUserId?: string;
  csrfToken?: string;
  username?: string;
  savedAt: number;
}

export function sealScraperSession(session: ScraperSession): string {
  return seal(session);
}

export function openScraperSession(value: string | undefined): ScraperSession | null {
  if (!value || !canSeal()) return null;
  const parsed = open<ScraperSession>(value);
  return parsed?.sessionId ? parsed : null;
}

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  // Los tokens de larga duración de Instagram valen 60 días.
  maxAge: 60 * 24 * 60 * 60,
};
