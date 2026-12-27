# 배포 가이드 (Supabase 연결 · GitHub Pages)

> 이 저장소는 **공개 저장소**입니다. 아래 과정에서 나오는 `service_role` 키, `sb_secret_` 키, DB 비밀번호, 관리자 비밀번호는
> 절대 파일에 적거나 커밋하거나 채팅에 붙여넣지 마세요. 저장소에 들어가는 값은 **Project URL** 과 **Publishable key** 두 개뿐입니다.

## 1. Supabase 프로젝트 만들기

1. https://supabase.com → **New project**
   - Region: **Northeast Asia (Seoul)**
   - Database Password: 길고 복잡하게, 본인만 아는 곳에 보관
2. **Authentication → Sign In / Providers → Email**
   - **Allow new users to sign up : 끄기** (공개 회원가입 차단 — 관리자 계정은 아래 4번에서만 만든다)
   - Confirm email: 켜 둔 상태 유지
3. **Authentication → URL Configuration**
   - Site URL : `https://wkdgh6581-stack.github.io/mongweb2/admin/`
   - Redirect URLs : `https://wkdgh6581-stack.github.io/mongweb2/admin/**`
     (로컬에서 시험할 때만 `http://localhost:8081/admin/**` 추가)
4. **Database → Extensions** 에서 `pg_cron` 켜기 (보유기간이 지난 문의 자동 삭제용, 선택)

## 2. DB 만들기 (마이그레이션 적용)

`supabase/migrations/` 의 파일을 **번호 순서대로** 적용합니다. 두 번 실행해도 안전하게 만들어져 있습니다.

**방법 A — SQL Editor (가장 간단)**
1. Dashboard → **SQL Editor → New query**
2. `20261227000001_base_admin.sql` 내용을 붙여넣고 **Run** → 성공 확인
3. 0002 → 0003 → 0004 → 0005 → 0006 순서로 반복

**방법 B — Supabase CLI**
```powershell
npx supabase login
npx supabase link --project-ref <프로젝트 ref>
npx supabase db push
```

### 적용 후 보안 테스트
SQL Editor 에 `supabase/tests/security_tests.sql` 전체를 붙여넣고 실행합니다.
마지막에 `ALL SECURITY TESTS PASSED` 가 나오면 통과입니다. 테스트는 끝에 ROLLBACK 하므로 데이터가 남지 않습니다.
하나라도 `FAIL` 이 나오면 **운영 배포를 멈추고** 원인을 먼저 고칩니다.

> Supabase 없이 미리 확인하려면 `supabase/tests/local/README.md` (PGlite 로컬 테스트) 참고.

## 3. 첫 관리자(최고 관리자) 만들기

관리자는 홈페이지나 관리자 화면에서 만들 수 없습니다. Dashboard 에서만 만듭니다.

1. **Authentication → Users → Add user → Create new user**
   - 이메일·비밀번호 입력, **Auto Confirm User** 체크
2. 만든 사용자의 **User UID** 를 복사
3. SQL Editor 에서 실행 (UID 와 이름만 바꿔서):
   ```sql
   insert into public.admin_users (user_id, role, display_name)
   values ('여기에-User-UID', 'owner', '대표');
   ```
4. 일반 관리자를 더 두려면 같은 방법으로 사용자를 만들고 `role` 을 `'admin'` 으로 넣습니다.
5. 관리자 해제: `update public.admin_users set is_active = false where user_id = '...';`
   (권한 변경은 모두 작업 기록 `admin_logs` 에 남습니다)

## 4. 홈페이지에 연결

1. Dashboard → **Project Settings → API Keys** 에서
   - **Project URL** (`https://xxxx.supabase.co`)
   - **Publishable key** (`sb_publishable_...`, 없으면 `anon` `public` 키)
2. `assets/js/supabase-config.js` 에 두 값을 넣고 커밋·푸시
   ```js
   window.MONGWEB_SUPABASE = { url: 'https://xxxx.supabase.co', publishableKey: 'sb_publishable_...' };
   ```
3. 커밋 전 비밀키가 섞이지 않았는지 확인:
   ```powershell
   git diff --cached | Select-String -Pattern "service_role|sb_secret_|eyJ"
   ```
   아무것도 나오지 않아야 합니다. (`anon` 키를 쓰는 경우 `eyJ` 로 시작하므로 그 한 줄만 나오는지 확인)

## 5. GitHub Pages 배포

- `main` 브랜치에 푸시하면 1~2분 뒤 https://wkdgh6581-stack.github.io/mongweb2/ 에 반영됩니다.
- 관리자 화면 : https://wkdgh6581-stack.github.io/mongweb2/admin/
- CSS·JS 를 고치면 HTML 의 `?v=` 번호를 올려 방문자 브라우저 캐시를 갱신합니다.

## 6. 배포 전 확인 목록

- [ ] 보안 테스트 `ALL SECURITY TESTS PASSED`
- [ ] 공개 회원가입 꺼짐
- [ ] 관리자 로그인 → 대시보드 표시
- [ ] 관리자가 아닌 계정으로 로그인 시 「관리자 권한이 없습니다」
- [ ] 문의 양식 3곳(제작 문의·무료 진단·무료 제안)에서 시험 접수 → 관리자 화면에 표시
- [ ] 개인정보처리방침 초안을 운영 정책에 맞게 확정 (`privacy.html` 의 「초안」 상자 제거)
- [ ] 시험 접수한 문의 정리 (SQL Editor: `delete from public.inquiries where ...` — 운영 데이터 삭제는 신중히)

## 7. 되돌리기

- 홈페이지 파일: 작업 전 상태가 git 태그 `backup/before-admin` 에 있습니다.
- `supabase-config.js` 의 값을 비우면 문의 양식은 「준비 중」 안내로, 관리자 화면은 설정 안내로 돌아갑니다(홈페이지 본문은 영향 없음).
