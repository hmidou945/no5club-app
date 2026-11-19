import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const job = {
  id: '20000000-0000-4000-8000-000000000001',
  to_email: 'admin@example.test', subject: 'Original', body: 'Hello',
  status: 'draft', mailbox_revision: 'revision', mailbox_lease_until: 'lease',
  pending: false,
};
let mode = 'sent';
let finished;
let appended;
let opened;
class FakeImap {
  capabilities = new Set(['UIDPLUS']);
  on() {}
  async connect() {}
  async list() { return [{path:'Drafts',specialUse:'\\Drafts'},{path:'Sent',specialUse:'\\Sent'}]; }
  async mailboxOpen(path) { assert.ok(['Drafts','Sent'].includes(path)); opened = path; }
  async search(query) {
    if (query.header) return [];
    assert.equal(opened,'Sent');
    assert.equal(query.body,'[N5 reference ' + job.id + ']');
    return mode === 'new' ? [] : [42];
  }
  async fetchAll() {
    return [{
      uid:42,internalDate:new Date('2026-11-19T16:16:14Z'),
      envelope:{from:[{address:'contact@n5club.ae'}],
        to:[{address:mode === 'wrong-recipient' ? 'other@example.test' : job.to_email}]},
    }];
  }
  async append(path,message) { assert.equal(path,'Drafts'); appended=message; return {uid:43}; }
  async messageDelete() { throw Error('Unexpected deletion'); }
  close() {}
}
const helpers = {
  ApiError: class extends Error {},
  async supabase(path,init) {
    if (path.endsWith('claude_mailbox_claim')) return new Response(JSON.stringify(job));
    finished=JSON.parse(init.body);
    return new Response('true');
  },
};
const imports = {
  imapflow:{ImapFlow:FakeImap},
  nodemailer:{default:{createTransport:()=>({sendMail:async message=>{
    assert.ok(message.text.endsWith('[N5 reference ' + job.id + ']'));
    return {message:Buffer.from(message.text)};
  }})}},
  './supabase-server':helpers,
};
const source=ts.transpileModule(readFileSync('app/lib/claude-mailbox.ts','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
const mod={exports:{}};
runInNewContext(source,{
  require:name=>imports[name],module:mod,exports:mod.exports,Buffer,Response,
  process:{env:{CLAUDE_MAILBOX_ENABLED:'true',CLAUDE_MAILBOX_PASSWORD:'fixture'}},
  setTimeout,clearTimeout,
});
await mod.exports.syncClaudeMailbox(job.id);
assert.equal(finished.p_sent_at,'2026-11-19T16:16:14.000Z');
mode='wrong-recipient';
await mod.exports.syncClaudeMailbox(job.id);
assert.equal(finished.p_sent_at,null);
mode='new';
job.pending=true;
await mod.exports.syncClaudeMailbox(job.id);
assert.ok(appended);
console.log('PASS: sent detection with removed headers and changed subject, recipient isolation, preserved body reference, Drafts/Sent only.');
