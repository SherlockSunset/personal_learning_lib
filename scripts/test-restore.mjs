import assert from 'node:assert/strict';
import {LearningCore} from '../web/learning-core.js';
import {AnnotationCore} from '../web/annotations-core.js';
import {QuizCore} from '../web/quiz-core.js';
import {createRestore} from '../web/restore.js';
import {RecordsCore} from '../web/records-core.js';
import fs from 'node:fs/promises';
const quiz=JSON.parse(await fs.readFile('content/quizzes/note-agent-data-loop.json'));
const R=createRestore({LearningCore,AnnotationCore,QuizCore},{[quiz.noteId]:quiz});
const db=new Map(),storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)};
const now=new Date().toISOString();
const course={id:'test',title:'学习',url:'',summary:'x',watched:'',created:now,updated:now};
const draft=QuizCore.makeDraft(quiz);
for(const q of quiz.questions)draft.responses[q.id]=q.type==='short_answer'?{text:'测试'}:{value:q.answer};
const attempt=QuizCore.submit(quiz,draft);
const records=[
 ['summary',{text:'中文\n<script>',updated:now}],
 ['quiz',{schemaVersion:1,draft,attempts:[attempt]}],
 ['annotations',{version:1,items:[{id:'a',section:'x',mode:'points',block:1,start:0,quote:'x',note:'y',prefix:'',suffix:'',created:now,updated:now}]}],
 ['reading',{version:1,reads:[now],reviews:[]}]
].map(([kind,record])=>({key:'zhixu-'+kind+'-v1:'+quiz.noteId,record}));
records.push({key:'zhixu-courses-v1',record:[course],warning:'temporary'});
const backup=RecordsCore.collect(()=>({length:0}),records,[]);
const plan=()=>R.preview(backup,storage,[]);
assert.equal(plan().rows.length,5);
assert.equal(R.commit(plan().rows,storage),5);
assert.equal(R.commit(plan().rows,storage),0);
for(const {key,record} of records)assert.deepEqual(JSON.parse(db.get(key)),record);
assert.equal(R.preview([{...course,url:'javascript:x'}],storage,[]).issues.length,1);
assert.equal(R.preview([{...course,id:'y'}],storage,[]).rows[0].status,'合并');
const invalid=structuredClone(records[1].record);invalid.attempts[0].version='<img>';
assert.throws(()=>R.validate(records[1].key,invalid));
assert.throws(()=>R.preview({},storage,[]));
db.clear();
assert.throws(()=>R.commit(plan().rows,{...storage,setItem(k,v){if(db.size===3)throw Error();db.set(k,v);}}),/回退/);
assert.equal(db.size,0);
const stale=plan();db.set(records[0].key,JSON.stringify({text:'changed',updated:now}));
assert.throws(()=>R.commit(stale.rows,storage),/变化/);
assert.equal(plan().rows[0].status,'冲突');
backup.storage.localStorage.push({key:records[0].key,value:db.get(records[0].key)},{key:'foreign',value:'{}'});
assert.equal(plan().rows[0].choices.length,2);assert.equal(plan().issues.length,1);
assert.equal(plan().rows[0].next,null);
console.log('Passed: import all record types, duplicates, preview conflicts, invalid fields, concurrent changes and rollback.');
