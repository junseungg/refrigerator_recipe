// 브라우저 전용: 업로드 파일 검사와 리사이즈
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_SIDE = 1280;

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) return "JPEG, PNG, WebP 이미지만 올릴 수 있어요.";
  if (file.size > MAX_FILE_BYTES) return "파일이 10MB를 넘어요. 더 작은 사진을 선택해 주세요.";
  return null;
}

/** 긴 변을 1280px 이하로 줄이고 JPEG data URL 로 변환한다. */
export async function resizeToJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas unavailable");
  context.fillStyle = "#fff"; // 투명 PNG 가 검게 변하지 않도록
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}
