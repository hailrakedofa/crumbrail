const test = require('node:test');
const a = require('node:assert/strict');
const c = require('../src/core.js');
const {f, servings: s} = c;
const plan = (from, to, capacity, ingredients = '180 g oats\n¼ tsp salt\n~ Stir gently.') => {
  const parsed = c.recipe(ingredients);
  a.deepEqual(parsed.errors, []);
  return c.batchPlan(s(from), s(to), s(capacity), parsed.items);
};

test('two full bowls and one last bowl, measured from the source recipe', () => {
  const p = plan('4', '7', '3');
  a.equal(p.count, 3);
  a.deepEqual(p.groups.map(g => [g.count, g.start, g.servings]), [[2, 1, f(3)], [1, 3, f(1)]]);
  a.deepEqual(p.groups.map(g => g.items.map(x=>x.quantity)), [[f(135), f(3,16)], [f(45), f(1,16)]]);
  a.deepEqual(p.notes, ['Stir gently.']);
  a.equal(p.groups[0].items[1].display, '3/16 tsp'); // NOT a rounded 1/4 tsp
});

test('one full, one partial, and exact multiples do not create a phantom run', () => {
  for (const [to, capacity, expected] of [
    ['1', '10', [[1, f(1)]]], ['3', '3', [[1, f(3)]]],
    ['6', '3', [[2, f(3)]]], ['4', '3', [[1, f(3)], [1, f(1)]]],
    ['7 ½', '2 ½', [[3, f(5,2)]]], ['2', '⅔', [[3, f(2,3)]]],
    ['4.01','2',[[2,f(2)],[1,f(1,100)]]], // a remainder need not be an allowed *input* serving count
  ]) {
    const p=plan('4',to,capacity);
    a.deepEqual(p.groups.map(g=>[g.count,g.servings]),expected);
  }
});

test('fractional capacities, 4000 batches compacted, malformed limits rejected', () => {
  const p=plan('1','1000','¼','1 pod | vanilla');
  a.equal(p.count,4000); a.equal(p.groups.length,1);
  a.equal(p.groups[0].items[0].display,'¼ pod');
  for(const value of ['0','-1','0.249','1..5','1/0','1001','3 cups',''])
    a.throws(()=>plan('1','4',value));
  for(const invalid of [f(0),f(-1),f(1,5),f(1001)]) {
    a.throws(()=>c.batchPlan(f(1),f(4),invalid,[]),RangeError);
    a.throws(()=>c.batchPlan(f(1),invalid,f(4),[]),RangeError);
    a.throws(()=>c.batchPlan(invalid,f(1),f(4),[]),RangeError);
  }
});

test('each plan preserves exact weighted ingredient totals for 2,208 independently counted rational scenarios', () => {
  let n=0;
  for (let target=2;target<=49;target++) {
    for(let capacity=2;capacity<=47;capacity++) {
      const denominator=7, from=f(5,3), to=f(target,denominator), cap=f(capacity,denominator);
      const input=c.recipe('3/7 kg flour\n2 pods | vanilla').items;
      const p=c.batchPlan(from,to,cap,input);
      // Reference implementation: remove capacity-sized servings repeatedly using integer seventh-units.
      let remaining=target; const reference=[];
      while(remaining){const take=Math.min(remaining,capacity);reference.push(take);remaining-=take;}
      const expanded=p.groups.flatMap(g=>Array(g.count).fill(Number(g.servings.n*7n/g.servings.d)));
      a.deepEqual(expanded,reference);
      a.equal(p.count,reference.length); a.ok(p.groups.length<=2);
      for(let i=0;i<input.length;i++){
        let sum=f(0);
        for(const g of p.groups){const q=g.items[i].quantity;sum=f(sum.n*q.d+q.n*BigInt(g.count)*sum.d,sum.d*q.d);}
        const amt=input[i].amount;
        a.equal(sum.n*amt.d*to.d*from.n, amt.n*to.n*from.d*sum.d);
      }
      n++;
    }
  }
  a.equal(n,2208);
});

test('text, notes, repeated names, custom units, and a single-serving label', () => {
  const p=plan('4','7','3','180 g oats\n1 cup milk\n~ Before mixing.\n2 pods | vanilla\n1 tsp oats\n~ After mixing.');
  const out=c.batchText('Sunday oats',p);
  a.match(out,/Sunday oats\n7 servings total · Up to 3 servings per batch · 3 batches/);
  a.match(out,/Batches 1–2 · 3 servings each\n135 g oats\n¾ cup milk\n1 ½ pods vanilla\n¾ tsp oats/);
  a.match(out,/Batch 3 · 1 serving\n45 g oats\n¼ cup milk\n½ pods vanilla\n¼ tsp oats/);
  a.match(out,/\nRecipe notes\nBefore mixing\.\nAfter mixing\.\n$/);
  a.equal(out.split('Before mixing.').length,2);
  const single=c.batchText(' ',plan('1','1','1','1 cup oats'));
  a.match(single,/Batch plan\n1 serving total · Up to 1 serving per batch · 1 batch/);
  a.match(single,/Batch 1 · 1 serving\n1 cup oats/);
  a.doesNotMatch(single,/Recipe notes/);
});

test('individual group text stays bounded for the maximum batch count',()=>{
  const p=plan('1','1000','¼',Array.from({length:100},(_,i)=>'1 g ingredient '+i).join('\n'));
  const result=c.batchText('Long list',p);
  a.equal(p.groups.length,1); a.match(result,/Batches 1–4000 · ¼ serving each/);
  a.equal(p.groups[0].items.length,100); a.ok(result.length<4000);
});
