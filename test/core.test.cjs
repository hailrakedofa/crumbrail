const test=require('node:test'), a=require('node:assert/strict'), c=require('../src/core.js');
const fs=require('node:fs');
const {f,number,recipe,scale,format,servings,label,plain}=c;
const line=s=>recipe(s).items[0];
test('Integer, decimal, leading dot and glued metric unit',()=>{
  const rows=recipe('180g oats\n.75 tsp salt\n0.32 L barley').items;
  a.deepEqual(rows.map(x=>x.amount),[f(180),f(3,4),f(8,25)]);
  a.equal(rows[0].unit.key,'g');
});
test('Mixed fractions and glyph fractions',()=>{
  for(const [s,n,d] of [['1 1/2',3,2],['1½',3,2],['1 ½',3,2],['⅝',5,8],['3⁄8',3,8],['⅐',1,7]]) a.deepEqual(c.amountPrefix(s).amount,f(n,d));
});
test('Preserves units explicitly specified with |',()=>{const x=line('2 cloves | garlic');a.equal(x.unitText,'cloves');a.equal(x.unit,undefined);a.equal(x.name,'garlic');});
test('Multiword aliases checked first',()=>a.equal(line('2 fluid ounces yogurt').unit.key,'fl oz'));
test('Optional notes and comments',()=>{
  const r=recipe('# header\r\n\n4 cups rice\r\n~ stir now');a.deepEqual(r.items.map(x=>x.line),[3,4]);a.equal(r.items[1].note,true);a.equal(r.errors.length,0);
});
test('Rejects malformed numbers, missing amounts, ambiguous ranges and multiple separators',()=>{
  const r=recipe(['Salt','1/0 cups oat','0 sugar','-1 milk','1-2 cups rice','1 to 2 cups rice','1 3/2 cups','1..2 teaspoons','2 cups | | beans','1/3/4 salt','1','1000001 g salt','1,3 tsp salt','~'].join('\n'));
  a.equal(r.items.length,0);a.equal(r.errors.length,14);
});
test('Supports 100 ingredients and explicitly rejects a 101st',()=>{
  const recipe100=Array(100).fill('1 tsp salt');
  a.equal(recipe(recipe100.join('\n')).items.length,100);
  a.equal(recipe([...recipe100,'1 tsp salt'].join('\n')).errors[0].line,0);
});
test('Character count, ingredient name and unit bounds',()=>{
  a.equal(recipe('x'.repeat(16001)).errors[0].line,0);
  a.equal(recipe('1 '+'x'.repeat(161)).errors.length,1);
  a.equal(recipe('1 '+'x'.repeat(25)+' | oats').errors.length,1);
});
test('Provide exact form without scientific notation',()=>{
  const nums=[f(3,2),f(15,16),f(7,16),f(21,16),f(1,10),f(0),f(1001,1000)];
  a.deepEqual(nums.map(format),['1 ½','15/16','7/16','1 5/16','⅒','0','1.001']);
});
test('Renders singular and plural cups appropriately',()=>{
  const x=line('2 cups corn');
  a.equal(label(x,f(1)), '1 cup');
  a.equal(label(x,f(1,2)), '½ cup');
});
test('Servings lower, upper and parser bounds',()=>{
  for(const value of ['.249999','1000.001','1001','0','0/4','1/0','three','2 eggs','1.0000001']) a.throws(()=>servings(value));
  a.deepEqual(servings('.25'),f(1,4));a.deepEqual(servings('1000'),f(1000));
});
test('Exact ± rounding is auditable in the pantry example',()=>{
  const fac=f(7,4), r=scale(line('¼ tsp flaky salt'),fac);
  a.deepEqual(r.exact,f(7,16));a.deepEqual(r.suggested,f(1,2));a.deepEqual(r.delta,f(1,16));a.ok(r.error>14&&r.error<15);
  const g=scale(line('45 g seeds'),fac);a.deepEqual(g.suggested,f(79));a.deepEqual(g.delta,f(1,4));
});
test('Unknown units and values below half a step stay exact',()=>{
  const x=scale(line('1 g salt'),f(1,4));a.equal(x.wasTooSmall,true);a.deepEqual(x.suggested,f(1,4));
  const y=scale(line('2 cloves | garlic'),f(2,3));a.deepEqual(y.suggested,f(4,3));a.deepEqual(y.delta,f(0));
});
test('Halfway goes up and permits a negative rounding delta',()=>{
  a.deepEqual(scale(line('1 g sugar'),f(3,2)).suggested,f(2));
  a.deepEqual(scale(line('1 g sugar'),f(13,10)).delta,f(-3,10));
});
test('Notes survive unchanged without measures or ratios',()=>{
  const old=line('~ try stirring gently');a.deepEqual(scale(old,f(21,4)),old);
});
test('Plain text output preserves exacts alongside adjusted amounts',()=>{
  const entry={title:'Maple oat clusters',from:f(4),to:f(7),rows:[scale(line('¼ tsp salt'),f(7,4)),line('~ stir')],mode:'measure'};
  a.match(plain(entry),/4 → 7 servings · Kitchen measures\n\n½ tsp salt \(exact: 7\/16 tsp\)\nstir\n$/);
  a.match(plain({...entry,mode:'exact'}),/Exact quantities\n\n7\/16 tsp salt\nstir\n$/);
});
test('Scale forward and reciprocal restores original quantity without floating point',()=>{
  let checked=0;
  for(let i=1;i<=31;i++) for(let j=1;j<=19;j++) for(let k=1;k<=11;k++){
    const initial=f(i,j), factor=f(k,i); const out=c.mul(c.mul(initial,factor),c.div(f(1),factor)); a.deepEqual(out,initial); checked++;
  }
  a.equal(checked,6479);
});
test('5,500 measure choices agree with an independent nearest-step oracle',()=>{
 const bases=[['g',1],['tsp',.125],['tbsp',.25],['oz',.1],['lb',.0625]];
 for(const [unit,step] of bases) for(let q=1;q<=1100;q++){
   const out=scale(line('1 '+unit+' oats'),f(q,100));
   const x=q/100, k=Math.floor(x/step+0.50000000001);
   a.ok(Math.abs(number(out.suggested)-(k?k*step:x))<1e-9);
 }
});
test('Built artifact is deterministic and has no external scripts or media',()=>{
 const h=fs.readFileSync(require('node:path').join(__dirname,'../Crumbrail.html'),'utf8');
 a.doesNotMatch(h,/__CORE__|__CSS__|__APP__|<script[^>]+src=|<link[\s>]|<iframe[\s>]/i);
 a.match(h,/Content-Security-Policy/);
});
