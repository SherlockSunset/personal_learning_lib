import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {root, loadNotes, getImagePaths, categories} from './content.mjs';
import {loadQuizzes} from './quizzes.mjs';

const marker = '<!-- 知序自动导出：修改内容请编辑 content/notes；个人记录请写入 学习记录。 -->';
const label = s => String(s).replace(/[\[\]\\]/g, '\\$&').replace(/\n/g, ' ');
const urlPath = s => s.split('/').map(encodeURIComponent).join('/');
const link = (text, target) => `[${label(text)}](${/^https?:\/\//i.test(target) ? target.replace(/\(/g,'%28').replace(/\)/g,'%29') : urlPath(target)})`;
const articlePath = n => `文章/${n.category}/${n.id}.md`;
const sectionId = (p, i, group) => `${group}-${p.id || i + 1}`;
const properties = obj => '---\n' + Object.entries(obj).map(([k,v]) => `${k}: ${JSON.stringify(v)}`).join('\n') + '\n---\n\n';

function renderImage(im, prefix) {
  return `![${label(im.alt || '补充配图')}](${urlPath(prefix + im.src)})\n\n${im.caption || '补充配图'}${im.source ? '｜' + link('图片来源', im.source) : ''}`;
}

function renderSection(p, i, group, seen) {
  const images = (p.illustrations || []).filter(im => {
    if (seen.has(im.src)) return false;
    seen.add(im.src); return true;
  });
  let count = 0;
  const inserted = new Set();
  // 与内容校验器一致：代码块不计入文字段落。
  const parts = p.body.split(/(```[\s\S]*?```)/g).flatMap(part => {
    if (part.startsWith('```')) return [part];
    return part.split(/\n\s*\n/).filter(s => s.trim()).flatMap(paragraph => {
      count++;
      const attached = images.filter(im => im.afterParagraph === count);
      attached.forEach(im => inserted.add(im));
      return [paragraph.trim(), ...attached.map(im => renderImage(im, '../../'))];
    });
  });
  parts.push(...images.filter(im => !inserted.has(im)).map(im => renderImage(im, '../../')));
  return `### ${p.title}\n\n${parts.join('\n\n')}\n\n^${sectionId(p, i, group)}`;
}

function renderArticle(n, quiz) {
  const source = n.source ? link(n.sourceTitle || '原文', n.source) : `来源：${n.sourceTitle || (n.sample ? '入门示例（无公开原文链接）' : n.title)}`;
  let text = properties({id:n.id, title:n.title, aliases:[n.title], category:n.category, tags:n.tags.map(t => t.replace(/\s+/g, '-')), source:n.source || '', sourceTitle:n.sourceTitle || '', created:n.created, updated:n.updated, sample:!!n.sample});
  text += `${marker}\n\n# ${n.title}\n\n${source}\n\n${n.sample ? '> 入门示例，非用户导入文章。\n\n' : ''}`;
  text += link('我的总结与学习记录', `../../学习记录/${n.id}.md`) + (quiz ? ' · ' + link('阅读后自测', `../../自测/${n.id}.md`) : '') + '\n\n';
  text += `## 内容概览\n\n${n.summary}\n\n`;
  for (const [group, title, items] of [['point','知识提要',n.points], ['detail','详细讲解',n.explanations || []]]) {
    if (!items.length) continue;
    const seen = new Set();
    text += `## ${title}\n\n` + items.map((p,i) => renderSection(p,i,group,seen)).join('\n\n') + '\n\n';
  }
  const used = new Set([...n.points,...(n.explanations || [])].flatMap(p => (p.illustrations || []).map(im => im.src)));
  const extra = n.images.filter(src => !used.has(src));
  if (extra.length) text += '## 补充配图\n\n' + extra.map(src => renderImage({src}, '../../')).join('\n\n') + '\n\n';
  if (n.references?.length) text += '## 参考资料\n\n' + n.references.map(r => '- ' + link(r.title,r.url)).join('\n') + '\n\n';
  return text + '---\n\n' + source + '\n';
}

function renderQuiz(n, quiz) {
  const back = `../${articlePath(n)}`;
  let text = properties({noteId:n.id, version:quiz.version}) + marker + `\n\n# ${n.title}｜阅读后自测\n\n${link('返回文章', back)} · ${link('记录作答与复盘', `../学习记录/${n.id}.md`)}\n\n题目来自本项目配套题库。本页供手动作答和核对，不自动评分或计算掌握状态；答案默认折叠，可点击展开。\n\n`;
  text += quiz.questions.map((q,i) => {
    let answer = q.type === 'short_answer' ? q.referenceAnswer : q.type === 'true_false' ? (q.answer ? '正确' : '错误') : `${q.answer}：${q.options.find(o => o.id === q.answer).text}`;
    if (q.options) answer += '\n\n' + q.options.map(o => `- ${o.id}：${o.explanation}`).join('\n');
    if (q.rubric) answer += '\n\n评分要点：\n' + q.rubric.map(r => `- ${r.text}（${r.points} 分）`).join('\n');
    const sections = n.explanations?.length ? n.explanations : n.points;
    const group = n.explanations?.length ? 'detail' : 'point';
    const reviews = q.reviewSectionIds.map(id => {
      const index = sections.findIndex(p => p.id === id);
      return `[${label(sections[index].title)}](${urlPath(back)}#^${sectionId(sections[index],index,group)})`;
    });
    return `## ${i + 1}. ${q.level} · ${{true_false:'判断题', single_choice:'单选题', short_answer:'简答题'}[q.type]}\n\n${q.prompt}\n\n${q.options ? q.options.map(o => `- ${o.id}. ${o.text}`).join('\n') + '\n\n' : ''}> [!question]- 展开答案与解析\n${(answer + '\n\n解析：' + q.explanation).split('\n').map(line => '> ' + line).join('\n')}\n\n回读：${reviews.join(' · ')}\n\n^question-${q.id}`;
  }).join('\n\n');
  return text + '\n';
}

export async function exportObsidian({base=root, destination=path.join(root,'outputs/obsidian')}={}) {
  const notes = await loadNotes(base);
  const quizzes = await loadQuizzes(notes,base);
  const files = new Map();
  const images = new Set();
  for (const n of notes) {
    const quiz = quizzes.find(q => q.noteId === n.id);
    files.set(articlePath(n), renderArticle(n,quiz));
    if (quiz) files.set(`自测/${n.id}.md`,renderQuiz(n,quiz));
    getImagePaths(n).forEach(src => images.add(src));
  }
  let index = `${marker}\n\n# 知序学习库\n\n文章与自测由 JSON 自动生成，重复导出会更新。请将自己的总结、作答和复盘写在“学习记录”中，该目录的已有文件不会被覆盖。\n\n`;
  for (const category of categories) index += `## ${category}\n\n` + notes.filter(n => n.category === category).map(n => `- ${link(n.title,articlePath(n))}${n.sample ? '（入门示例）' : ''}`).join('\n') + '\n\n';
  index += '## 使用说明\n\n在 Obsidian 中将本目录打开为仓库。每篇文章包含知识提要、详细讲解、来源与本地配图；题库使用可折叠答案和章节回读链接。\n\n网页的个人总结、划线、作答历史保存在浏览器中，本导出不包含这些记录；请先在网页导出学习记录备份。此处的手写记录也不会同步回网页。\n\n文章删除或分类变化后，旧导出文件会保留，避免误删手写内容；可核对首页后手动整理。\n';
  files.set('首页.md',index);
  // 先检查所有目标，拒绝覆盖非本工具生成的 Markdown。
  for (const relative of files.keys()) {
    try {
      const old = await fs.readFile(path.join(destination,relative),'utf8');
      if (!old.includes(marker)) throw Error(`拒绝覆盖非自动导出文件：${relative}`);
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  for (const [relative,text] of files) {
    const target = path.join(destination,relative);
    await fs.mkdir(path.dirname(target),{recursive:true});
    await fs.writeFile(target,text,'utf8');
  }
  for (const src of images) {
    const target = path.join(destination,src);
    await fs.mkdir(path.dirname(target),{recursive:true});
    await fs.copyFile(path.join(base,'content',src),target);
  }
  for (const n of notes) {
    const target = path.join(destination,'学习记录',n.id+'.md');
    await fs.mkdir(path.dirname(target),{recursive:true});
    try {
      await fs.writeFile(target,`# ${n.title}｜我的学习记录\n\n${link('返回文章','../'+articlePath(n))}\n\n## 我的总结\n\n## 待解决的问题\n\n## 作答与复盘\n\n`,{encoding:'utf8',flag:'wx'});
    } catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  return {notes:notes.length, quizzes:quizzes.length, questions:quizzes.reduce((sum,q)=>sum+q.questions.length,0), images:images.size, destination};
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { console.log('Obsidian 导出完成：',await exportObsidian()); }
  catch (e) { console.error('Obsidian 导出失败：'+e.message); process.exitCode=1; }
}
