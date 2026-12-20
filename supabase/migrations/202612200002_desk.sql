-- Extend the existing owner-scoped record namespace without changing policies.
begin;
alter table zhixu_private.study_records drop constraint study_records_k_check;
alter table zhixu_private.study_records add constraint study_records_k_check
 check (k = 'zhixu-courses-v1' or k ~ '^zhixu-(summary|quiz|reading|annotations|desk)-v1:[a-z0-9_-]{1,150}$');
commit;
