update public.member_privacy_settings set server_access_only=true where id;
do $test$
declare member_uuid uuid:=gen_random_uuid(); n integer; consumed boolean; claimed jsonb;
begin
  begin
    insert into public.creator_applications(id,first_name,last_name,email,date_of_birth,consent_privacy,age_confirmed_18,privacy_policy_version)
    values(member_uuid,'Privacy','Migration fixture','fixture@example.test','1995-01-01',false,true,'1.0');
    raise exception 'TEST FAILURE: missing privacy consent accepted';
  exception when check_violation then null; end;
  insert into public.creator_applications(id,first_name,last_name,email,date_of_birth,consent_privacy,consent_contact,age_confirmed_18,privacy_policy_version,profile_photo_path)
  values(member_uuid,'Privacy','Migration fixture','fixture@example.test','1995-01-01',true,false,true,'1.0','profile-photos/privacy-migration-fixture.png');
  select count(*) into n from public.member_consent_records where member_id=member_uuid and consent_contact=false and consented_at is not null;
  if n<>1 then raise exception 'TEST FAILURE: contact opt-out or consent timestamp'; end if;
  update public.creator_applications set consent_contact=true where id=member_uuid;
  insert into public.member_contact_lists(member_id,form,channel) values(member_uuid,'creator','email');
  update public.creator_applications set consent_contact=false where id=member_uuid;
  select count(*) into n from public.member_contact_lists where member_id=member_uuid;
  if n<>0 then raise exception 'TEST FAILURE: withdrawn member remains on contact list'; end if;
  select count(*) into n from public.member_privacy_tasks where member_id=member_uuid and status='pending';
  if n<>1 then raise exception 'TEST FAILURE: external WhatsApp removal task missing'; end if;
  insert into public.member_privacy_tokens(token_hash,member_id,form,purpose,expires_at)
  values('migration-fixture-token',member_uuid,'creator','review',now()+interval '1 day');
  select public.member_apply_privacy_choice('migration-fixture-token','confirm','1.0',false,true) into consumed;
  if not consumed then raise exception 'TEST FAILURE: member confirmation'; end if;
  select public.member_claim_retention_delete('creator',member_uuid) into claimed;
  if claimed is not null then raise exception 'TEST FAILURE: active member selected for deletion'; end if;
  update public.creator_applications set last_member_activity_at=now()-interval '26 months',retention_reminded_at=now()-interval '40 days' where id=member_uuid;
  select public.member_claim_retention_delete('creator',member_uuid) into claimed;
  if claimed is null then raise exception 'TEST FAILURE: eligible member not claimed'; end if;
  delete from public.creator_applications where id=member_uuid;
  select count(*) into n from public.member_consent_records where member_id=member_uuid;
  if n<>0 then raise exception 'TEST FAILURE: deleted profile keeps consent records'; end if;
  select count(*) into n from public.member_file_deletions where object_path='profile-photos/privacy-migration-fixture.png';
  if n<>1 then raise exception 'TEST FAILURE: uploaded-file deletion was not queued'; end if;
  perform count(*) from public.member_orphan_uploads();
end $test$;
