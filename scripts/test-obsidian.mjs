import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {exportObsidian} from './export-obsidian.mjs';

const destination = await fs.mkdtemp(path.join(os.tmpdir(),'zhixu-obsidian-'));
try {
  const report = await exportObsidian({destination});
  assert.ok(report.notes > 0 && report.quizzes > 0 && report.images > 0);
  let questions = 0;
  async function inspect(dir) {
    for (const entry of await fs.readdir(dir,{withFileTypes:true})) {
      const file = path.join(dir,entry.name);
      if (entry.isDirectory()) { await inspect(file); continue; }
      if (!entry.name.endsWith('.md')) continue;
      const text = await fs.readFile(file,'utf8');
      questions += (text.match(/\^question-/g) || []).length;
      for (const match of text.matchAll(/\]\(([^)]+)\)/g)) {
        const target = match[1];
        if (/^https?:\/\//.test(target)) continue;
        const [relative,anchor] = target.split('#');
        const resolved = path.resolve(path.dirname(file),decodeURIComponent(relative));
        assert.ok(resolved.startsWith(destination+path.sep),target);
        await fs.access(resolved);
        if (anchor?.startsWith('^')) assert.ok((await fs.readFile(resolved,'utf8')).includes(anchor),target);
      }
    }
  }
  await inspect(destination);
  assert.equal(questions,report.questions);
  const article = path.join(destination,'文章/工程实践/note-system-design-guide.md');
  const original = await fs.readFile(article,'utf8');
  assert.ok(original.includes('https://mp.weixin.qq.com/'));
  assert.ok(original.includes('```') || original.includes('系统设计'));
  const personal = path.join(destination,'学习记录/note-system-design-guide.md');
  await fs.writeFile(personal,'我的个人总结，不可覆盖。','utf8');
  await exportObsidian({destination});
  assert.equal(await fs.readFile(personal,'utf8'),'我的个人总结，不可覆盖。');
  assert.equal(await fs.readFile(article,'utf8'),original);
  await fs.writeFile(article,'已有的手写文章','utf8');
  await assert.rejects(exportObsidian({destination}),/拒绝覆盖/);
  assert.equal(await fs.readFile(article,'utf8'),'已有的手写文章');
  console.log('Obsidian 导出检查通过：本地链接、图片、题目与回读锚点有效；重复导出保留个人记录并拒绝覆盖手写文章。');
} finally {
  // 只清理本测试创建的临时目录。
  if (path.dirname(destination) === path.resolve(os.tmpdir()) && path.basename(destination).startsWith('zhixu-obsidian-')) await fs.rm(destination,{recursive:true,force:true});
}
