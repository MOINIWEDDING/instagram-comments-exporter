import { NextRequest, NextResponse } from "next/server";
import { checkSession, parseSessionInput } from "@/lib/instagram";
import {
  canSeal,
  openScraperSession,
  sealScraperSession,
  SCRAPER_COOKIE,
  SESSION_COOKIE_OPTIONS,
} from "@/lib/ig-session";

export const dynamic = "force-dynamic";

// Sesión de Instagram para leer comentarios por enlace, pegada desde la app (se guarda cifrada en
// una cookie httpOnly de este navegador). Sin ella se usa IG_SESSIONID de las variables de entorno.

const COOKIE_OPTIONS = { ...SESSION_COOKIE_OPTIONS, maxAge: 90 * 24 * 60 * 60 };

export async function GET(req: NextRequest) {
  const saved = openScraperSession(req.cookies.get(SCRAPER_COOKIE)?.value);
  return NextResponse.json({
    canSave: canSeal(),
    source: saved ? "browser" : process.env.IG_SESSIONID ? "server" : "none",
    username: saved?.username ?? null,
    savedAt: saved?.savedAt ?? null,
  });
}

export async function POST(req: NextRequest) {
  if (!canSeal()) {
    return NextResponse.json(
      { error: "Para guardar la sesión desde la app hay que definir SESSION_SECRET en las variables de entorno." },
      { status: 400 }
    );
  }
  let body: { raw?: unknown; sessionId?: unknown; dsUserId?: unknown; csrfToken?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido, se esperaba JSON." }, { status: 400 });
  }
  const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 4000) : undefined);
  const cookies = parseSessionInput({
    raw: str(body.raw),
    sessionId: str(body.sessionId),
    dsUserId: str(body.dsUserId),
    csrfToken: str(body.csrfToken),
  });
  if (!cookies.sessionId) {
    return NextResponse.json({ error: "Pegá el valor de la cookie sessionid (o la cookie completa)." }, { status: 400 });
  }

  // Se comprueba con Instagram antes de guardar; si Instagram no responde, se guarda igual con aviso.
  const check = await checkSession(cookies);
  if (check.status === "invalid") {
    const reason = /verific/i.test(check.reason)
      ? "Instagram pide verificar esa cuenta: abrí Instagram, completá la verificación y copiá la cookie de nuevo."
      : "La cookie está vencida o la sesión se cerró: iniciá sesión en instagram.com y copiá una cookie sessionid nueva.";
    return NextResponse.json({ error: `Instagram no acepta esta sesión. ${reason}` }, { status: 400 });
  }

  const username = check.status === "valid" ? (check.username ?? undefined) : undefined;
  const res = NextResponse.json({
    ok: true,
    verified: check.status === "valid",
    username: username ?? null,
    warning: check.status === "unknown" ? `Se guardó, pero no se pudo comprobar con Instagram: ${check.reason}` : null,
  });
  res.cookies.set(SCRAPER_COOKIE, sealScraperSession({ ...cookies, sessionId: cookies.sessionId, username, savedAt: Date.now() }), COOKIE_OPTIONS);
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SCRAPER_COOKIE);
  return res;
}
