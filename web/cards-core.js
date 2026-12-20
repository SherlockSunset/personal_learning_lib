export const CardCore=(()=>{
 const dayKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const ratings=['忘记','有点困难','记得','非常熟悉'];
 function rate(card,rating,intervals,now=new Date()){
  const last=card.history.at(-1),day=dayKey(now);
  if(card.fields.paused==='1'||card.fields.due>day||!ratings.includes(rating))return null;
  const retry=last?.day===day;
  if(retry&&last.rating!=='忘记')return null;
  const base=last?.level??-1;
  const level=rating==='忘记'?0:retry?base:Math.min(5,Math.max(0,base+[0,-1,1,2][ratings.indexOf(rating)]));
  const d=new Date(now);
  if(rating!=='忘记')d.setDate(d.getDate()+intervals[level]);
  return {at:now.toISOString(),day,rating,level,due:dayKey(d)};
 }
 return {rate,ratings};
})();
