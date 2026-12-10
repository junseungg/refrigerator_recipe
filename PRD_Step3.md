# PRD Step 3 — 사용자 프로필 · 레시피 저장 (Supabase)

## 1. 개요
사용자가 계정(프로필)을 만들고, Step 2에서 추천받은 레시피를 저장·조회·삭제할 수 있게 한다. 이를 통해 일회성 도구에서 재방문 가치가 있는 서비스로 확장한다. **인증 정보와 레시피는 Supabase에 저장한다.**

- 선행 조건: Step 1(재료 인식), Step 2(레시피 생성) 완료
- 핵심 가치: "마음에 든 레시피를 나중에 다시 본다"
- Supabase 프로젝트: **Vibe Coding** (ref `kkqcjtkvtadggffomogw`, region `ap-south-1`, Postgres 17)

## 2. 목표 / 비목표
**목표**
- Supabase Auth 기반 가입/로그인과 프로필 관리
- 레시피 저장(북마크), 내 레시피 목록 조회·상세·삭제
- RLS로 사용자별 데이터 격리(타인의 데이터 접근 차단)

**비목표**
- 소셜 로그인, 레시피 공개 게시/댓글
- 결제/구독
- 냉장고 사진 원본 저장(개인정보 최소화. Supabase Storage 사용 안 함)

## 3. 사용자 스토리
- 사용자로서, 가입하고 로그인해 내 프로필을 갖고 싶다.
- 사용자로서, 추천받은 레시피를 한 번 눌러 저장하고 싶다.
- 사용자로서, 저장한 레시피를 목록에서 찾아 다시 보고 싶다.
- 사용자로서, 필요 없는 저장 레시피를 삭제하고 싶다.
- 사용자로서, 나의 알레르기·제외 재료를 프로필에 저장해 추천에 자동 반영하고 싶다.

## 4. 기술 전제
| 항목 | 내용 |
|---|---|
| 인증 | **Supabase Auth** (이메일+비밀번호). 비밀번호 해시·세션 토큰은 Supabase가 관리하며 앱 DB에 비밀번호를 저장하지 않음 |
| 데이터베이스 | **Supabase Postgres**. 접근은 `@supabase/supabase-js`(별도 ORM 없음) |
| 서버 연동 | Next.js + `@supabase/ssr`. 세션은 쿠키로 관리하고, 서버에서 `auth.getClaims()`로 사용자 확인 |
| 접근 제어 | RLS + 명시적 `GRANT`. 사용자 요청은 사용자 세션(publishable key)으로 DB에 접근해 RLS가 적용되게 함 |
| 관리자 작업 | secret key는 계정 삭제처럼 꼭 필요한 서버 작업에만 사용(RLS를 우회함) |
| 패키지 | 버전 고정 + lockfile 커밋 |

### 4.1 환경변수 (`.env`, 서버 전용)
| 이름 | 용도 | 상태 |
|---|---|---|
| `SUPABASE_URL` | 프로젝트 API URL | 설정됨 |
| `SUPABASE_SERVICE_ROLE_KEY` | secret key(`sb_secret_...`). 관리자 작업 전용 | 설정됨 |
| `SUPABASE_PUBLISHABLE_KEY` | 사용자 로그인·RLS 적용 요청용(`sb_publishable_...`) | **추가 필요** |

- 모든 Supabase 호출은 Next.js 서버를 거치므로 `NEXT_PUBLIC_` 접두사를 붙이지 않는다.
- secret key는 브라우저 코드·응답·로그에 절대 넣지 않는다. secret key는 브라우저 User-Agent 요청에서 거부되므로 서버에서만 호출한다.
- `.env.example`에는 변수 이름만 기록한다.

## 5. 화면 구성 (UI)
1. **헤더 프로필 영역**: 비로그인 시 "로그인/가입" 버튼, 로그인 시 아바타(이니셜)+드롭다운(내 프로필, 저장한 레시피, 로그아웃)
2. **로그인/가입 페이지(또는 모달)**: 이메일, 비밀번호, 닉네임(가입 시), 오류 문구, 가입 후 "인증 메일을 확인해 주세요" 안내
3. **레시피 카드의 저장 버튼**(Step 2의 예약 자리): 하트/북마크 토글. 비로그인 시 클릭하면 로그인 유도 후 복귀
4. **내 프로필 페이지**: 닉네임 수정, 알레르기/제외 재료 태그 편집, 기본 인원 수, 계정 삭제
5. **저장한 레시피 페이지**: 카드 그리드/목록, 검색(제목·재료), 정렬(최신순/이름순), 상세 보기, 삭제(확인 대화상자)

## 6. 기능 요구사항
### FR-1 계정 (Supabase Auth)
- 가입(`signUp`): 이메일 형식 검증, 비밀번호 8자 이상(영문+숫자 포함, Supabase Auth 설정에도 동일 적용), 닉네임 2~20자.
- **이메일 인증 사용**(현재 프로젝트 설정: 자동 확인 꺼짐). 인증 링크를 처리하는 콜백 경로를 두고, 미인증 계정은 로그인 불가 안내.
- 로그인(`signInWithPassword`)/로그아웃(`signOut`). 세션 만료 시 자동 갱신(미들웨어).
- 오류 메시지는 계정 존재 여부를 드러내지 않는다. 로그인 시도 제한은 Supabase Auth의 rate limit을 사용.
- 계정 삭제: 확인 → 로그아웃(세션 해제) → 서버에서 `auth.admin.deleteUser`. 프로필·저장 레시피는 FK `on delete cascade`로 삭제(되돌릴 수 없음 고지).

### FR-2 프로필
- 최초 로그인 시 `profiles` 행이 없으면 생성.
- 편집 항목: 닉네임, 알레르기/제외 재료(태그, 최대 20개), 기본 인원 수.
- 저장된 제외 재료·인원 수는 Step 2 요청의 `options` 기본값으로 자동 주입(화면에서 일시 변경 가능).
- 권한 판단에 `user_metadata`를 사용하지 않는다(사용자가 수정 가능).

### FR-3 레시피 저장
- Step 2의 레시피 객체(제목, 요약, 인분, 시간, 난이도, 재료, 단계, 팁)를 그대로 스냅샷으로 저장.
- 저장 당시 사용한 입력 재료 목록도 함께 저장(`source_ingredients`).
- 중복 방지: 동일 사용자 + 동일 제목 + 동일 재료 구성은 "이미 저장됨"으로 처리(토글 해제=삭제).
- 사용자당 저장 상한 200개(서버에서 확인, 초과 시 안내).

### FR-4 조회·관리
- 목록: 페이지네이션(페이지당 20개), 최신순 기본.
- 검색: 제목/재료명 부분 일치.
- 상세: Step 2 카드와 동일한 레이아웃 재사용.
- 삭제: 확인 대화상자 후 삭제.

### FR-5 비로그인 사용자
- Step 1~2 기능은 로그인 없이 계속 사용 가능.
- 저장 시도 시에만 로그인 유도. 로그인 후 방금 보던 레시피를 이어서 저장.

## 7. 데이터 모델
기존 `public.todos` 테이블(5행)은 이 앱과 무관하므로 **변경·삭제하지 않는다.** 아래 테이블을 마이그레이션으로 새로 만든다.

```sql
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 2 and 20),
  default_servings int not null default 2 check (default_servings between 1 and 6),
  excluded_ingredients text[] not null default '{}'
    check (cardinality(excluded_ingredients) <= 20),
  created_at timestamptz not null default now()
);

create table public.saved_recipes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  summary text,
  servings int,
  time_minutes int,
  difficulty text,
  ingredients jsonb not null,
  steps jsonb not null,
  tips text,
  source_ingredients jsonb not null default '[]',
  ingredients_hash text not null,
  created_at timestamptz not null default now(),
  unique (user_id, title, ingredients_hash)
);

create index saved_recipes_user_created_idx
  on public.saved_recipes (user_id, created_at desc);
```

### 7.1 권한과 RLS
```sql
alter table public.profiles enable row level security;
alter table public.saved_recipes enable row level security;

-- 새 테이블은 GRANT가 있어야 Data API로 접근할 수 있다. anon에는 주지 않는다.
revoke all on public.profiles, public.saved_recipes from anon;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.saved_recipes to authenticated;
grant select, insert, update, delete on public.profiles, public.saved_recipes to service_role;

create policy "profiles_select_own" on public.profiles for select
  to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles for insert
  to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles for update
  to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "recipes_select_own" on public.saved_recipes for select
  to authenticated using ((select auth.uid()) = user_id);
create policy "recipes_insert_own" on public.saved_recipes for insert
  to authenticated with check ((select auth.uid()) = user_id);
create policy "recipes_delete_own" on public.saved_recipes for delete
  to authenticated using ((select auth.uid()) = user_id);
```
- 적용 후 Supabase advisors(보안·성능)를 실행해 경고를 해결한다.

## 8. 서버 API 명세
| 메서드 | 경로 | 설명 |
|---|---|---|
| POST | `/api/auth/signup` | 가입 (Supabase Auth) |
| POST | `/api/auth/login` | 로그인 |
| POST | `/api/auth/logout` | 로그아웃 |
| GET | `/auth/confirm` | 이메일 인증 콜백 |
| GET/PATCH | `/api/profile` | 프로필 조회/수정 |
| DELETE | `/api/profile` | 계정 삭제 |
| GET | `/api/recipes?q=&page=` | 내 저장 레시피 목록 |
| POST | `/api/recipes` | 레시피 저장 |
| GET | `/api/recipes/:id` | 상세 |
| DELETE | `/api/recipes/:id` | 삭제 |

- 모든 `/api/recipes*`, `/api/profile`은 인증 필수(미인증 401).
- 타인의 리소스 접근은 404로 응답(RLS로 0행 반환 → 404).
- `user_id`는 클라이언트 입력을 받지 않고 세션에서 결정.
- 입력 검증(서버): 필드 타입·길이, JSON 크기 제한(50KB).

## 9. 비기능 요구사항
- **보안**: RLS 필수, secret key 서버 전용, 세션 쿠키 보호, CSRF 대응(SameSite + Origin 확인), XSS 방지(모델 출력은 신뢰하지 않고 이스케이프 렌더링).
- **개인정보**: 수집 항목 최소화(이메일, 닉네임, 선택적 제외 재료). 이미지는 저장하지 않음. 개인정보 처리 안내 문구 제공.
- **키 보안**: `OPENROUTER_API_KEY`는 계속 서버 전용(Step 1과 동일).
- **성능**: 목록 조회 응답 1초 이내(저장 200개 기준, 리전 지연 포함).
- **스키마 관리**: Supabase 마이그레이션 파일로 버전 관리.

## 10. 수용 기준
1. 신규 사용자가 가입 → 이메일 인증 → 로그인 → 로그아웃을 정상 수행한다.
2. 로그인 상태에서 저장 버튼으로 레시피가 `saved_recipes`에 저장되고 "저장한 레시피"에 나타난다.
3. 새로고침·재로그인 후에도 저장 레시피가 유지된다.
4. 같은 레시피를 중복 저장하지 않으며, 저장 상태가 토글로 표시된다.
5. 사용자 A는 API와 Data API 어느 쪽으로도 사용자 B의 프로필·레시피를 읽거나 지울 수 없다.
6. publishable key만으로 비로그인 상태에서 두 테이블을 조회하면 거부된다.
7. 비로그인 상태에서 Step 1~2는 정상 동작하고, 저장 시도 시 로그인 유도 후 복귀한다.
8. 프로필의 제외 재료가 다음 추천 요청에 자동 반영된다.
9. 계정 삭제 시 Auth 사용자, 프로필, 저장 레시피가 모두 삭제된다.
10. 브라우저에서 secret key가 노출되지 않는다.

## 11. 접속 테스트 결과 (2026-12-10)
`.env`의 `SUPABASE_URL`과 secret key를 사용한 읽기 전용 요청 결과.

| 대상 | 결과 |
|---|---|
| 프로젝트 상태(Vibe Coding) | `ACTIVE_HEALTHY`, `.env` URL과 ref 일치 |
| `GET /rest/v1/` (Data API) | 200, 노출 테이블 1개(`todos`) |
| `GET /auth/v1/health` | 200 |
| `GET /auth/v1/settings` | 200, 이메일 로그인 켜짐, 가입 허용, 자동 확인 꺼짐 |
| `GET /storage/v1/bucket` | 200, 버킷 0개 |

- 확인하지 않은 것: 데이터 쓰기, 가입·로그인 흐름, 인증 메일 발송, publishable key 접속(아직 `.env`에 없음).

## 12. 리스크와 대응
| 리스크 | 대응 |
|---|---|
| secret key 유출(RLS 우회 가능) | 서버 전용, 사용처 최소화, 유출 시 즉시 교체 |
| RLS·GRANT 누락 | 마이그레이션에 함께 작성, 수용 기준 5·6 테스트, advisors 실행 |
| 기본 인증 메일의 발송 한도 | 운영 전 사용자 지정 SMTP 설정 |
| 리전(`ap-south-1`)에 따른 지연 | 요청 수 최소화, 필요 시 가까운 리전 검토 |
| 무료 플랜 프로젝트 일시정지 | 접속 오류 안내, 대시보드에서 상태 확인 |
| 모델 출력의 악성 스크립트 | 이스케이프 렌더링, `dangerouslySetInnerHTML` 금지 |

## 13. 미결정 사항
- 배포 호스팅 환경(인증 리디렉션 URL 등록에 필요)
- 비밀번호 재설정 기능을 이번 단계에 포함할지
- 레시피 폴더/태그 분류 기능(후속 개선 후보)
