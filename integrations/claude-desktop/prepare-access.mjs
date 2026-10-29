// Run on the associate's Windows PC. Secrets remain in a local private folder.
import { randomBytes, createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const profileId = process.argv[2];
if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(profileId || ''))
  throw new Error('Usage: node prepare-access.mjs SALES_PROFILE_UUID');
const directory = fileURLToPath(new URL('./private-access/',import.meta.url));
await mkdir(directory,{recursive:true,mode:0o700});
const token = `n5claude_${randomBytes(32).toString('base64url')}`;
const hash = createHash('sha256').update(token).digest('hex');
await writeFile(path.join(directory,'connection.env'),`N5_CLAUDE_TOKEN=${token}\n`,{flag:'wx',mode:0o600});
await writeFile(path.join(directory,'claude-config.json'),JSON.stringify({mcpServers:{'n5club-sales':{
  command:process.execPath,args:[`--env-file=${path.join(directory,'connection.env')}`,fileURLToPath(new URL('./server.mjs',import.meta.url))],
}}},null,2),{flag:'wx',mode:0o600});
await writeFile(path.join(directory,'activation.sql'),`-- Share this hash-only file with the N5 administrator after review. No token here.\ninsert into claude_private.connections(token_hash,sales_profile_id,enabled,expires_at)\nselect '${hash}',id,true,now()+interval '30 days' from public.sales_profiles\nwhere id='${profileId}' and active and auth_user_id is not null;\n`,{flag:'wx',mode:0o600});
console.error('Private files created in private-access. Share ONLY activation.sql. Merge claude-config.json into Claude Desktop settings; never share connection.env.');
