-- Read-only. No keys, names, member data or user IDs.
select left(c.token_hash,12) installation,
       c.created_at::date installed, c.expires_at, c.enabled, c.expires_at<=now() expired,
       s.active, s.auth_user_id is not null linked,
       coalesce(lower(u.email)=lower(s.email),false) identity_matches,
       (select max(a.created_at) from public.sales_audit_log a where a.details->>'connection_id'=c.id::text) last_success
from claude_private.connections c join public.sales_profiles s on s.id=c.sales_profile_id
left join auth.users u on u.id=s.auth_user_id order by c.created_at;
