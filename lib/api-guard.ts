// API 라우트 공통 보호 장치 (서버 전용)

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/**
 * 다른 웹사이트가 내 API 키로 호출하지 못하게 한다.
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

  // application/json 은 교차 출처에서 preflight 없이 보낼 수 없다.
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
