// Run on a founder's machine in the existing connector directory.
import {readFile, writeFile, appendFile} from 'node:fs/promises';
import {createHash, randomBytes} from 'node:crypto';
const env = new URL('./private-access/connection.env', import.meta.url);
const settings = await readFile(env,'utf8');
const sales = /^N5_CLAUDE_TOKEN=(n5claude_[A-Za-z0-9_-]{43})\s*$/m.exec(settings)?.[1];
if (!sales) throw Error('Existing Sales connection required.');
const existing = /^N5_CREATOR_TOKEN=(n5creator_[A-Za-z0-9_-]{43})\s*$/m.exec(settings)?.[1];
if (!existing && /^N5_CREATOR_TOKEN=/m.test(settings)) throw Error('Check the existing Creator key locally.');
const key = existing || 'n5creator_'+randomBytes(32).toString('base64url');
if (!existing) await appendFile(env,'\nN5_CREATOR_TOKEN='+key+'\n');
const hash = value => createHash('sha256').update(value).digest('hex');
await writeFile(new URL('./private-access/activate-creator.sql',import.meta.url),`
-- The founder must own this particular Claude Desktop installation.
insert into claude_private.creator_access(connection_id,key_hash)
select c.id,'${hash(key)}' from claude_private.connections c
join public.sales_profiles s on s.id=c.sales_profile_id and s.active and s.role='founder_admin'
join auth.users u on u.id=s.auth_user_id and lower(u.email)=lower(s.email)
join public.member_operators o on o.email=lower(s.email) and o.active and o.role='founder_admin'
  and (o.auth_user_id is null or o.auth_user_id=u.id)
where c.token_hash='${hash(sales)}' and c.enabled and c.expires_at>now()
on conflict(connection_id) do update set key_hash=excluded.key_hash
returning connection_id;
`,{mode:0o600});
console.log('Hash-only activation file ready in private-access/activate-creator.sql. Keep connection.env on this computer.');
