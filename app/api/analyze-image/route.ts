import { AnalyzeError, recognizeIngredients } from "@/lib/openrouter";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_BODY_BYTES = Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 1024;
const REQUESTS_PER_MINUTE = 10;

// 로컬 전용 서버라 IP 를 구분하지 않고 전체 요청 수를 제한한다.
// (X-Forwarded-For 는 클라이언트가 마음대로 바꿀 수 있어 믿지 않는다.)
let recentHits: number[] = [];

function tooManyRequests(): boolean {
  const now = Date.now();
  recentHits = recentHits.filter((time) => now - time < 60_000);
  if (recentHits.length >= REQUESTS_PER_MINUTE) return true;
  recentHits.push(now);
  return false;
}

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/**
 * 다른 웹사이트가 내 API 키로 호출하지 못하게 한다.
 * 외부에 배포할 때는 LOCAL_HOSTS 에 서비스 도메인을 추가해야 한다.
 */
function isTrustedRequest(request: Request): boolean {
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

/** data URL 의 MIME 과 실제 파일 시그니처를 함께 확인한다. */
function isValidImage(value: unknown): value is string {
  if (typeof value !== "string" || value.length > MAX_BODY_BYTES) return false;
  const match = value.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) return false;
  const [, type, base64] = match;
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) return false;
  if (type === "jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "png") return bytes.subarray(1, 4).toString("ascii") === "PNG";
  return (
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  );
}

function errorResponse(code: string, message: string, status: number) {
  return Response.json({ error: { code, message } }, { status });
}

export async function POST(request: Request) {
  if (!isTrustedRequest(request)) {
    return errorResponse("FORBIDDEN", "허용되지 않은 요청이에요.", 403);
  }
  if (tooManyRequests()) {
    return errorResponse("RATE_LIMIT", "요청이 많아요. 잠시 후 다시 시도해 주세요.", 429);
  }

  const invalid = () =>
    errorResponse("INVALID_IMAGE", "JPEG, PNG, WebP 형식의 10MB 이하 이미지만 분석할 수 있어요.", 400);

  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return invalid();
  const body = await request.json().catch(() => null);
  if (!isValidImage(body?.image)) return invalid();

  try {
    // 이미지는 메모리에서만 처리하고 저장하지 않는다.
    return Response.json({ ingredients: await recognizeIngredients(body.image, request.signal) });
  } catch (error) {
    if (error instanceof AnalyzeError) {
      return errorResponse(error.code, error.message, error.status);
    }
    return errorResponse("UPSTREAM_ERROR", "알 수 없는 오류가 났어요.", 500);
  }
}
