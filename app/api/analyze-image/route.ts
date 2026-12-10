import { createRateLimiter, errorResponse, isTrustedRequest } from "@/lib/api-guard";
import { ApiError, recognizeIngredients } from "@/lib/openrouter";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_BODY_BYTES = Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 1024;

const tooManyRequests = createRateLimiter(10);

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
    if (error instanceof ApiError) {
      return errorResponse(error.code, error.message, error.status);
    }
    return errorResponse("UPSTREAM_ERROR", "알 수 없는 오류가 났어요.", 500);
  }
}
