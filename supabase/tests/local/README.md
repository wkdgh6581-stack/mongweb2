# 로컬 DB 테스트 (Supabase 없이)

PGlite(Node 에서 도는 PostgreSQL)에 Supabase 흉내(`stub.sql`: anon/authenticated 역할, auth.uid(), storage 테이블)를 만든 뒤
`../../migrations/*.sql` 을 순서대로 두 번 적용하고(재실행 안전성), `../security_tests.sql` 을 실행한다.

```powershell
cd supabase/tests/local
npm install
npm test
```

끝에 `ALL SECURITY TESTS PASSED` 가 나오면 통과. 실제 Supabase 에서는 `security_tests.sql` 을 SQL Editor 에 붙여넣어 한 번 더 확인한다.
