import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs'; import path from 'node:path';
const dir = path.resolve(process.argv[2] || '../..');
const db = new PGlite({ extensions: { pgcrypto } });
const run = async (label, sql) => {
  try { const r = await db.exec(sql); const last = r.filter(x=>x.rows?.length).pop(); console.log('OK  ', label, last?.rows?.length ? JSON.stringify(last.rows) : ''); }
  catch (e) { console.log('FAIL', label, '\n     ', e.message, e.where ? '\n      where: '+e.where : ''); process.exitCode = 1; return false; }
  return true;
};
db.onNotification?.(()=>{});
await run('stub', fs.readFileSync(new URL('./stub.sql', import.meta.url),'utf8'));
for (const f of fs.readdirSync(path.join(dir,'migrations')).sort()) {
  if (!await run(f, fs.readFileSync(path.join(dir,'migrations',f),'utf8'))) break;
}
// 두 번 적용해도 안전한지(재실행 안전성)
for (const f of fs.readdirSync(path.join(dir,'migrations')).sort()) {
  if (!await run('re-run '+f, fs.readFileSync(path.join(dir,'migrations',f),'utf8'))) break;
}
await run('security_tests', fs.readFileSync(path.join(dir,'tests','security_tests.sql'),'utf8'));
