-- =====================================================================
-- 0006 기본 설정값 · 보유기간 자동 삭제
-- 회사 정보는 지금 mongweb-config.js 와 같이 비어 있는 상태로 시작한다.
-- (값이 비어 있으면 화면은 지금처럼 「확인 필요」를 표시한다)
-- =====================================================================

insert into public.site_settings (key, value, is_public) values
  ('company', jsonb_build_object(
      'companyName', '', 'ceo', '', 'address', '', 'bizNo', '', 'tel', '', 'email', ''), true),
  ('privacy', jsonb_build_object('retention_years', 3), true),
  ('portfolio', jsonb_build_object('enabled', false), true)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 매일 03:30(KST) 보유기간이 지난 문의 삭제
-- pg_cron 은 Supabase Dashboard → Database → Extensions 에서 켤 수 있다.
-- 켜져 있지 않으면 이 블록은 건너뛰고 안내만 남긴다(나머지 마이그레이션은 정상 적용).
-- ---------------------------------------------------------------------
do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron 을 켤 수 없습니다. Dashboard 에서 켠 뒤 이 파일의 cron.schedule 부분을 다시 실행하세요.';
    return;
  end;

  perform cron.unschedule(jobid) from cron.job where jobname = 'purge-expired-inquiries';
  perform cron.schedule('purge-expired-inquiries', '30 18 * * *',
                        'select public.purge_expired_inquiries()');
end;
$$;
