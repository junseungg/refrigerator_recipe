// 서버 전용: 가입·로그인 입력 검사와 오류 문구
import { errorResponse, createRateLimiter } from "./api-guard";

export const tooManyAuthRequests = createRateLimiter(10);

export function parseCredentials(body: Record<string, unknown> | null) {
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return null;
  if (!password || password.length > 72) return null;
  return { email, password };
}

export function isStrongPassword(password: string): boolean {
  return password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
}

const MESSAGES: Record<string, [string, number]> = {
  over_email_send_rate_limit: ["인증 메일 발송 한도를 넘었어요. 잠시 후 다시 시도해 주세요.", 429],
  over_request_rate_limit: ["요청이 많아요. 잠시 후 다시 시도해 주세요.", 429],
  email_address_not_authorized: ["이 주소로는 인증 메일을 보낼 수 없어요. (Supabase 기본 메일 제한)", 400],
  email_address_invalid: ["사용할 수 없는 이메일 주소예요.", 400],
  weak_password: ["비밀번호가 너무 약해요. 다른 비밀번호를 써 주세요.", 400],
};

export function authError(code: string | undefined, fallback: string, status = 400) {
  const [message, mapped] = MESSAGES[code ?? ""] ?? [fallback, status];
  console.info("[auth] failed:", code ?? "unknown");
  return errorResponse("AUTH_ERROR", message, mapped);
}
