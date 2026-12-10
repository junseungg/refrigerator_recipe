// API 라우트 공통 보호 장치 (서버 전용)

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/**
 * 다른 웹사이트가 이 서버를 호출하지 못하게 한다.
 * 외부에 배포할 때는 LOCAL_HOSTS 에 서비스 도메인을 추가해야 한다.
 */
export function isTrustedRequest(request: Request): boolean {
  const host = request.headers.get("host") ?? "";
  // DNS rebinding 대비: 로컬 주소로 들어온 요청만 허용
  if (!LOCAL_HOSTS.includes(host.replace(/:\d+$/, ""))) return false;

  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;

  const origin = request.headers.get("origin");
  if (origin && origin !== `http://${host}` && origin !== `https://${host}`) return false;

  // 본문이 있는 요청은 JSON 만 받는다. 교차 출처에서는 preflight 없이 보낼 수 없다.
  if (request.method !== "POST" && request.method !== "PATCH") return true;
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  return type === "application/json";
}

/**
 * 로컬 전용 서버라 IP 를 구분하지 않고 전체 요청 수를 제한한다.
 * (X-Forwarded-For 는 클라이언트가 마음대로 바꿀 수 있어 믿지 않는다.)
 */
export function createRateLimiter(requestsPerMinute: number): () => boolean {
  let recentHits: number[] = [];
  return () => {
    const now = Date.now();
    recentHits = recentHits.filter((time) => now - time < 60_000);
    if (recentHits.length >= requestsPerMinute) return true;
    recentHits.push(now);
    return false;
  };
}

export function errorResponse(code: string, message: string, status: number) {
  return Response.json({ error: { code, message } }, { status });
}

export const forbidden = () => errorResponse("FORBIDDEN", "허용되지 않은 요청이에요.", 403);
export const unauthorized = () => errorResponse("UNAUTHORIZED", "로그인이 필요해요.", 401);
export const badRequest = (message: string) => errorResponse("INVALID_INPUT", message, 400);

/** 크기를 제한해 JSON 객체를 읽는다. 읽을 수 없으면 null. */
export async function readJson(request: Request, maxBytes = 50 * 1024): Promise<Record<string, unknown> | null> {
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  const raw = await request.text();
  if (raw.length > maxBytes) return null;
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}
