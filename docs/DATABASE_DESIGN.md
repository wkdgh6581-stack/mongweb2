# 데이터베이스 설계 (Supabase PostgreSQL)

작성: 2026-12-27 · 상태: **설계안 (적용 전 승인 필요)**

실제 SQL은 `supabase/migrations/` 에 순번 파일로 관리한다. 운영 DB에는 마이그레이션 파일로만 변경을 적용한다.

## 1. 원칙

- 모든 테이블 `public` 스키마, **RLS 활성화 필수** (비활성 상태 배포 금지).
- 모든 테이블에 `id`(uuid 또는 bigint identity), `created_at`, `updated_at`(트리거로 자동 갱신).
- 관리자 판별은 `public.is_admin()` 함수 하나로 통일. 이 함수는 `auth.uid()`(서명된 JWT에서 Supabase가 추출)로 `admin_users` 를 조회한다. 클라이언트가 보낸 값은 쓰지 않는다.
- 공개 페이지가 읽는 데이터는 **공개 상태(`is_published = true`)인 행만**, 그리고 공개용 컬럼만 노출한다.
- 삭제는 기본적으로 **소프트 삭제**(`deleted_at`) → 관리자 화면에서 복구 가능. 실제 삭제는 보유기간 정리 작업만 수행.
- 문자열 컬럼에는 `CHECK (char_length(...) <= N)` 길이 제한.

## 2. 관계도

```
auth.users ──1:1── admin_users (role: owner | admin)
                       │
                       ├── admin_logs (actor_id → auth.users)
                       └── inquiry_events (actor_id)
inquiries ──1:N── inquiry_events (상태 변경·메모 이력)
categories ──1:N── portfolios ──1:N── portfolio_images
site_settings (key-value, 회사 정보 등)
banners · company_contents · company_history · services · notices
```

## 3. 테이블

### admin_users (관리자 프로필·권한)
| 컬럼 | 타입 | 제약 |
|---|---|---|
| user_id | uuid PK | → auth.users(id) ON DELETE CASCADE |
| role | text | `owner` 또는 `admin` |
| display_name | text | ≤ 50 |
| is_active | boolean | default true |
| created_at / updated_at | timestamptz | |

- API로 INSERT/UPDATE/DELETE **불가** (정책 없음). 관리자 등록·권한 변경은 Supabase Dashboard SQL 편집기에서만 한다.
- 조회: 본인 행 또는 owner.

### inquiries (고객 문의) — 개인정보
| 컬럼 | 타입 | 제약 |
|---|---|---|
| id | uuid PK | |
| source | text | `inquiry` / `diagnosis` / `free_proposal` |
| inquiry_type | text | 문의 유형 (폼의 라디오 값) |
| name | text | 1~50 |
| phone | text | ≤ 20, 숫자·하이픈 형식 |
| email | text | ≤ 254, 이메일 형식 |
| company | text | ≤ 100 |
| subject | text | ≤ 150 |
| message | text | ≤ 5000 |
| extra | jsonb | 폼별 추가 항목(업종, 현재 주소, 목표 체크 등) — 허용 키만 저장 |
| privacy_agreed_at | timestamptz | NOT NULL (동의 없으면 저장 불가) |
| status | text | `new` / `checked` / `in_progress` / `done` (기본 `new`) |
| admin_memo | text | ≤ 5000 |
| ip_hash | text | IP 원문 대신 솔트 해시 (속도 제한·중복 판단용) |
| content_hash | text | 중복 문의 판단 |
| retention_until | date | 접수일 + 보유기간 (기본 3년, 운영정책 확정 필요) |
| created_at / updated_at / deleted_at | timestamptz | |

- 인덱스: `(status, created_at desc)`, `(created_at)`, `(source)`, `(content_hash, created_at)`, `(ip_hash, created_at)`
- `phone` 또는 `email` 중 하나는 필수 (CHECK).
- **공개 사용자 권한: 없음.** 접수는 테이블 직접 INSERT 가 아니라 `submit_inquiry()` 함수(또는 Edge Function)로만.
- 관리자: SELECT, UPDATE(status·admin_memo만 — 함수 `update_inquiry_status()` 경유). DELETE 정책 없음.

### inquiry_events (문의 처리 이력)
id · inquiry_id(FK) · actor_id · event(`status_changed`/`memo_updated`/`exported`) · from_status · to_status · created_at
- 트리거로 자동 기록, 관리자 SELECT만.

### site_settings (회사 정보 등 단일 값)
| key (PK, text) | value (jsonb) | updated_by | updated_at |
- 예: `company` = {companyName, ceo, address, bizNo, tel, email}, `privacy_retention_years` 등.
- 공개 SELECT 허용 키를 `is_public` 컬럼으로 구분.

### banners (메인 화면)
id · slot(`main_hero`) · label · title · subtitle · image_path · btn1_text · btn1_url · btn2_text · btn2_url · is_published · sort_order · timestamps
- URL 컬럼: `https://`, 사이트 내부 상대경로(`*.html`)만 허용 (CHECK, `javascript:` 차단).

### company_contents (회사소개 본문 블록)
id · section(`intro`/`vision` 등, UNIQUE) · title · body(plain text) · image_path · is_published · timestamps

### company_history (연혁)
id · year_label · title · description · sort_order · is_published · timestamps

### services
id · slug(UNIQUE, 영소문자·하이픈) · title · summary · description · image_path · page_url · sort_order · is_published · timestamps · deleted_at

### categories (포트폴리오 분류)
id · name(UNIQUE) · slug(UNIQUE) · sort_order

### portfolios
id · title · slug(UNIQUE) · category_id(FK) · client_name · summary · description · thumbnail_path · project_date · sort_order · is_published · timestamps · deleted_at

### portfolio_images
id · portfolio_id(FK ON DELETE CASCADE) · image_path · alt · sort_order

### notices
id · title(≤150) · body(plain text ≤ 20000) · image_path · is_pinned · is_published · published_at · timestamps · deleted_at
- 인덱스: `(is_published, is_pinned desc, published_at desc)`

### admin_logs (관리자 작업 이력)
id(bigint identity) · actor_id · action(`login`/`logout`/`create`/`update`/`delete`/`status_change`/`export`/`role_change`) · target_table · target_id · summary(jsonb, 바뀐 컬럼 이름만 — 값·개인정보 미저장) · created_at
- **INSERT는 트리거와 `log_admin_event()` 함수만.** UPDATE/DELETE 정책 없음 → 관리자도 수정·삭제 불가.
- SELECT: owner 전체, admin은 본인 기록.

## 4. 주요 함수 (SECURITY DEFINER, `search_path` 고정)

| 함수 | 호출자 | 역할 |
|---|---|---|
| `is_admin()` / `is_owner()` | RLS 정책 | `auth.uid()` 로 `admin_users` 활성 관리자 확인 |
| `submit_inquiry(payload jsonb)` | 공개(anon) | 길이·형식 검증, honeypot, IP·내용 기준 속도 제한·중복 차단, 허용 키만 저장 |
| `update_inquiry_status(id, status, memo)` | 관리자 | 상태·메모 변경 + 이력 기록 |
| `log_admin_event(action, ...)` | 관리자 | 로그인/로그아웃/CSV 내보내기 기록 |
| `purge_expired_inquiries()` | pg_cron(일 1회) | 보유기간 지난 문의 삭제 |

## 5. RLS 요약

| 테이블 | 공개(anon) | 로그인했지만 관리자 아님 | 관리자 |
|---|---|---|---|
| inquiries, inquiry_events | 접근 불가 | 접근 불가 | 조회·상태변경(함수 경유) |
| admin_users | 불가 | 불가 | 본인 조회 (owner 전체) |
| admin_logs | 불가 | 불가 | 조회만 |
| banners, company_*, services, portfolios, portfolio_images, notices, categories | 공개 행만 조회 | 공개 행만 조회 | 전체 CRUD |
| site_settings | `is_public` 행만 | 동일 | 전체 |

## 6. Storage

| 버킷 | 공개 | 쓰기 | 제한 |
|---|---|---|---|
| `site-media` | 읽기 공개 | 관리자만 (storage RLS + `is_admin()`) | 5MB, `image/jpeg, image/png, image/webp` (버킷 설정) |
| `private-files` | 비공개 | 관리자만 | 필요 시 사용 (문의 첨부 등), 서명 URL로만 열람 |

파일명은 업로드 시 `uuid.확장자` 로 새로 만들고, 경로는 `banners/`, `portfolios/` 등 고정 접두어만 허용한다.
