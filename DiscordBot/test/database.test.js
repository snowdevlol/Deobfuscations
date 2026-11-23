'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');

test('legacy preferences fall back to English and English persistence survives restart', () => {
  // Redirect only database IO in an isolated process, never touching real data.
  const script = `
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'language-test-'));
    const data = path.resolve('data');
    const map = p => typeof p === 'string' && (p === data || p.startsWith(data + path.sep)) ? path.join(tmp, path.relative(data,p)) : p;
    for (const method of ['existsSync','readFileSync','writeFileSync','mkdirSync','unlinkSync']) {
      const original = fs[method]; fs[method] = (p,...args) => original.call(fs,map(p),...args);
    }
    const rename = fs.renameSync; fs.renameSync = (a,b) => rename.call(fs,map(a),map(b));
    const assert = require('node:assert/strict');
    fs.writeFileSync(path.join(data,'user-languages.json'), JSON.stringify({a:'ar', b:'rs', c:'en'}));
    let db = require('./src/database');
    for (const user of ['a','b','c','missing']) assert.equal(db.getUserLanguage(user),'en');
    for (const lang of ['ar','rs','xx','']) assert.throws(() => db.setUserLanguage('test',lang),/Unsupported language/);
    assert.equal(db.setUserLanguage('test','en'),'en');
    assert.equal(db.getAllUsers().test,'en');
    delete require.cache[require.resolve('./src/database')]; db = require('./src/database');
    assert.equal(db.getUserLanguage('test'),'en');
    db.removeUserLanguage('test'); assert.equal(db.getAllUsers().test,undefined);
    fs.rmSync(tmp,{recursive:true,force:true});
  `;
  const result = spawnSync(process.execPath, ['-e',script], {cwd:require('node:path').resolve(__dirname,'..'), encoding:'utf8'});
  assert.equal(result.status, 0, result.stderr);
});
