/* Crumbrail uses reduced fractions until it has to draw a marker. */
const Crumbrail = (() => {
  'use strict';
  const MAX_LINES = 100, MAX_TEXT = 16000, MAX_AMOUNT = 1000000n;
  const vulgars = {'¼':'1/4','½':'1/2','¾':'3/4','⅐':'1/7','⅑':'1/9','⅒':'1/10','⅓':'1/3','⅔':'2/3','⅕':'1/5','⅖':'2/5','⅗':'3/5','⅘':'4/5','⅙':'1/6','⅚':'5/6','⅛':'1/8','⅜':'3/8','⅝':'5/8','⅞':'7/8'};
  const glyphs = Object.fromEntries(Object.entries(vulgars).map(([a,b])=>[b,a]));
  const gcd = (a,b) => { a = a < 0n ? -a : a; while (b) [a,b]=[b,a%b]; return a || 1n; };
  function f(n,d=1n) {
    n=BigInt(n); d=BigInt(d);
    if (d===0n) throw Error('A fraction cannot have a zero denominator.');
    if (d<0n) { n=-n;d=-d; }
    const g=gcd(n,d); return {n:n/g,d:d/g};
  }
  const mul=(a,b)=>f(a.n*b.n,a.d*b.d), div=(a,b)=>f(a.n*b.d,a.d*b.n);
  const sub=(a,b)=>f(a.n*b.d-b.n*a.d,a.d*b.d), number=a=>Number(a.n)/Number(a.d);
  const cmp=(a,b)=>a.n*b.d < b.n*a.d ? -1 : a.n*b.d > b.n*a.d ? 1 : 0;
  const aliases = new Map();
  function unit(key, step, names, singular=key, plural=key) {
    const value={key,step,singular,plural};
    names.split(',').forEach(name=>aliases.set(name,value));
  }
  unit('tsp',f(1,8),'teaspoon,teaspoons,tsp,tsp.','tsp');
  unit('tbsp',f(1,4),'tablespoon,tablespoons,tbsp,tbsp.','tbsp');
  unit('cup',f(1,8),'cup,cups','cup','cups');
  unit('ml',f(1),'milliliter,milliliters,millilitre,millilitres,ml','mL');
  unit('l',f(1,100),'liter,liters,litre,litres,l','L');
  unit('g',f(1),'gram,grams,g','g');
  unit('kg',f(1,100),'kilogram,kilograms,kg','kg');
  unit('oz',f(1,10),'ounce,ounces,oz,oz.','oz');
  unit('fl oz',f(1,8),'fl oz,fluid ounce,fluid ounces,fl. oz.','fl oz');
  unit('lb',f(1,16),'pound,pounds,lb,lbs,lb.','lb');
  unit('each',f(1,2),'each,pc,pcs,piece,pieces','piece','pieces');
  const unitNames=[...aliases.keys()].sort((a,b)=>b.length-a.length);
  function normalize(input) {
    return input.replace(/⁄/g,'/').replace(/[¼-¾⅐-⅞]/g,(v,i,s)=>vulgars[v] ? (/\d/.test(s[i-1]||'')?' ':'')+vulgars[v] : v);
  }
  function amountPrefix(input) {
    const s=normalize(input).trimStart();
    const mix=s.match(/^(\d{1,7})[ \t]+(\d{1,7})\s*\/\s*(\d{1,7})(?=$|[^\d./])/);
    const frac=s.match(/^(\d{1,7})\s*\/\s*(\d{1,7})(?=$|[^\d./])/);
    const dec=s.match(/^(?:\d{1,7}(?:\.\d{1,6})?|\.\d{1,6})(?=$|[^\d./])/);
    const token=mix||frac||dec;
    if (!token) throw Error('Start with a quantity such as 120, 1/2 or 1½.');
    let amount;
    if (mix) { const [,a,b,c]=mix.map(x=>/^\d+$/.test(x)?BigInt(x):x); if (!c||b>=c) throw Error('A mixed fraction needs a proper fraction after the whole number.'); amount=f(a*c+b,c); }
    else if (frac) amount=f(frac[1],frac[2]);
    else { const [a,b='']=dec[0].split('.'); amount=f(BigInt((a||'0')+b),10n**BigInt(b.length)); }
    if (cmp(amount,f(0))<=0 || cmp(amount,f(MAX_AMOUNT))>0) throw Error('Use a positive quantity no larger than 1,000,000.');
    return {amount,rest:s.slice(token[0].length).trim()};
  }
  function servings(input) {
    const a=amountPrefix(input);
    if (a.rest||cmp(a.amount,f(1,4))<0||cmp(a.amount,f(1000))>0) throw Error('Use a number from ¼ to 1,000.');
    return a.amount;
  }
  function row(line) {
    if (line.startsWith('~')) {
      const name=line.slice(1).trim();
      if (!name) throw Error('Add the note after ~.');
      if (name.length>220) throw Error('Keep each line under 220 characters.');
      return {name, note:true};
    }
    const {amount,rest}=amountPrefix(line);
    if (!rest || /^(?:[-–—]|to\s+|\d|\/|,\d)/i.test(rest)) throw Error('Use one quantity followed by the ingredient, not a range.');
    let name, unitText='';
    if (rest.includes('|')) {
      const parts=rest.split('|');
      if (parts.length!==2) throw Error('Use just one | between the unit and the ingredient.');
      [unitText,name]=parts.map(x=>x.trim());
    } else {
      const low=rest.toLowerCase();
      const match=unitNames.find(key=>low.startsWith(key+' '));
      unitText=match?rest.slice(0,match.length):'';
      name=(match?rest.slice(match.length):rest).trim();
    }
    if (!name || name.length>160 || unitText.length>24) throw Error('Add an ingredient name and use a short unit.');
    return {name,unitText,unit:aliases.get(unitText.toLowerCase()),amount};
  }
  function recipe(input) {
    if (input.length>MAX_TEXT) return {items:[],errors:[{line:0,message:'The recipe is larger than 16,000 characters.'}]};
    const lines=input.split(/\r\n?|\n/), items=[], errors=[];
    for (const [i,source] of lines.entries()) {
      const line=source.trim();
      if (!line || line.startsWith('#')) continue;
      if (items.length+errors.length===MAX_LINES) {
        errors.push({line:0,message:'Use 100 ingredient or note lines at most.'}); break;
      }
      try { items.push({...row(line),line:i+1}); }
      catch(error) { errors.push({line:i+1,message:error.message}); }
    }
    return {items,errors};
  }
  const round=(a,step) => {
    const x=div(a,step);
    return mul(f((2n*x.n+x.d)/(2n*x.d)),step);
  };
  function scale(item,factor) {
    if (item.note) return item;
    const exact=mul(item.amount,factor);
    const candidate=item.unit?round(exact,item.unit.step):exact;
    const wasTooSmall=candidate.n===0n;
    const suggested=wasTooSmall?exact:candidate;
    const delta=sub(suggested,exact);
    return {...item,exact,suggested,delta,error:number(div(delta,exact))*100,wasTooSmall};
  }
  function format(a) {
    if (a.d===1n) return String(a.n);
    const sign=a.n<0n?'−':'', n=a.n<0n?-a.n:a.n;
    const whole=n/a.d,remainder=n%a.d, str=remainder+'/'+a.d;
    const glyph=glyphs[str];
    if (glyph) return sign+(whole?whole+' ':'')+glyph;
    if ((1000n % a.d) === 0n) return sign+String(number(f(n,a.d)));
    return sign+(whole?whole+' ':'')+str;
  }
  function label(item,amount) {
    const unit=item.unit?(cmp(amount,f(1))<=0?item.unit.singular:item.unit.plural):item.unitText;
    return format(amount)+(unit?' '+unit:'');
  }
  function plain({title,from,to,rows,mode}) {
    const isRounded=mode==='measure';
    return [
      title.trim()||'Scaled recipe',
      format(from)+' → '+format(to)+' servings · '+(isRounded?'Kitchen measures':'Exact quantities'),
      '',
      ...rows.map(r=>r.note?r.name:label(r,isRounded?r.suggested:r.exact)+' '+r.name+
        (isRounded&&r.delta.n!==0n?' (exact: '+label(r,r.exact)+')':'')),
    ].join('\n')+'\n';
  }
  // Group repeated full batches instead of expanding up to 4,000 copies.
  // Always scale from the original rational amount, never a rounded total.
  function batchPlan(from, to, capacity, rows) {
    for (const count of [from,to,capacity]) {
      if (cmp(count,f(1,4)) < 0 || cmp(count,f(1000)) > 0) throw RangeError('Use a serving count from ¼ to 1,000.');
    }
    const ratio = div(to, capacity);
    const full = Number(ratio.n / ratio.d);
    const remainder = sub(to, mul(capacity, f(full)));
    const groups = [];
    const ingredients = rows.filter(r => !r.note);
    function addGroup(count, start, size) {
      const factor = div(size, from);
      const items = ingredients.map(r => {
        const quantity = mul(r.amount, factor);
        return {name: r.name, quantity, display: label(r, quantity)};
      });
      groups.push({count, start, servings: size, items});
    }
    if (full) addGroup(full, 1, capacity);
    if (remainder.n) addGroup(1, full + 1, remainder);
    return {total: to, capacity, count: full + (remainder.n ? 1 : 0), groups,
      notes: rows.filter(r => r.note).map(r => r.name)};
  }
  const servingsLabel = a => format(a) + (cmp(a, f(1)) <= 0 ? ' serving' : ' servings');
  function groupLabel(g) {
    return g.count === 1 ? 'Batch ' + g.start : 'Batches ' + g.start + '–' + (g.start + g.count - 1);
  }
  function groupSize(g) { return servingsLabel(g.servings) + (g.count > 1 ? ' each' : ''); }
  function batchText(title, plan) {
    const lines = [title.trim() || 'Batch plan',
      servingsLabel(plan.total) + ' total · Up to ' + servingsLabel(plan.capacity) +
      ' per batch · ' + plan.count + (plan.count === 1 ? ' batch' : ' batches'),
      'Exact quantities for each batch.'];
    for (const g of plan.groups) {
      lines.push('', groupLabel(g) + ' · ' + groupSize(g));
      for (const item of g.items) lines.push(item.display + ' ' + item.name);
    }
    if (plan.notes.length) lines.push('', 'Recipe notes', ...plan.notes);
    return lines.join('\n') + '\n';
  }
  return {f,mul,div,cmp,number,label,format,servings,amountPrefix,recipe,scale,plain,
    batchPlan,batchText,servingsLabel,groupLabel,groupSize};
})();
if (typeof module==='object' && module.exports) module.exports=Crumbrail;
