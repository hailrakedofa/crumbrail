(() => {
  'use strict';
  const $=id=>document.getElementById(id), core=Crumbrail;
  const box=$('ingredients'), storeKey='crumbrail.recipe.v1';
  const fields=[$('name'),$('from'),$('to'),box];
  const standard={...examples.oat,mode:'measure'};
  let state={...standard}, data=null, undo=null, statusTimer=0;
  function readSaved() {
    try {
      const x=JSON.parse(localStorage.getItem(storeKey));
      if (x && typeof x.title==='string' && x.title.length<=100 &&
        typeof x.from==='string'&& x.from.length<=13 && typeof x.to==='string'&&x.to.length<=13 &&
        typeof x.lines==='string'&&x.lines.length<=16000 && ['exact','measure'].includes(x.mode))
        return x;
    } catch { /* Private mode or file origins can disable storage. */ }
    return standard;
  }
  const saveDraft=()=>{ try{localStorage.setItem(storeKey,JSON.stringify(state));}catch{/* Local storage is optional. */} };
  const show=(message)=>{
    window.clearTimeout(statusTimer);
    $('status').textContent=message;
    statusTimer=window.setTimeout(()=>{$('status').textContent='';},7000);
  };
  const node=(tag,className,text)=>{
    const n=document.createElement(tag);
    if (className) n.className=className;
    if (text!==undefined) n.textContent=text;
    return n;
  };
  function setState(x) {
    state={...x};
    [$('name').value,$('from').value,$('to').value,box.value]=[x.title,x.from,x.to,x.lines];
    $(x.mode).checked=true;
    render();
  }
  function seek(line) {
    const lines=box.value.split('\n');
    const start=lines.slice(0,line-1).reduce((n,s)=>n+s.length+1,0);
    box.focus();box.setSelectionRange(start,start+(lines[line-1]||'').length);
  }
  function showErrors(errors) {
    const pane=$('errors');
    pane.hidden=!errors.length;box.setAttribute('aria-invalid',String(!!errors.length));
    box.setAttribute('aria-describedby',errors.length?'input-help errors':'input-help');
    pane.replaceChildren();
    if (!errors.length) return;
    pane.append(node('strong','',errors.length===1?'One line needs a change.':errors.length+' lines need a change.'));
    for (const er of errors.slice(0,8)) {
      if (!er.line) { pane.append(node('div','',er.message));continue; }
      const b=node('button','', 'Line '+er.line+': '+er.message);b.type='button';
      b.addEventListener('click',()=>seek(er.line));
      const w=node('div');w.append(b);pane.append(w);
    }
    if (errors.length>8) pane.append(node('div','','More lines will be shown as you correct these.'));
  }
  function validPortion(id) {
    let result=null;
    try {result=core.servings(state[id]);} catch { /* Render the field error below. */ }
    $(id).setAttribute('aria-invalid',String(!result));
    $(id+'-error').textContent=result?'':(state[id].trim()?'Use a number from ¼ to 1,000.':'Enter a serving count.');
    return result;
  }
  function rail(r,showsRound) {
    const a=core.number(r.amount), x=core.number(r.exact), y=core.number(r.suggested);
    const high=Math.max(a,x,showsRound?y:0)*1.1;
    const n=node('div','rail');n.setAttribute('aria-hidden','true');
    const pos=v=>Math.max(2,Math.min(98,100*v/high));
    const mark=(k,v)=>{const e=node('i',k);e.style.left=pos(v)+'%';n.append(e);};
    mark('original',a); mark('exact',x);
    if(showsRound){
      if(r.delta.n!==0n){
        const whisk=node('i','whisker');
        whisk.style.left=Math.min(pos(x),pos(y))+'%';
        whisk.style.width=Math.abs(pos(x)-pos(y))+'%';
        n.append(whisk);
      }
      mark('rounded'+(Math.abs(pos(x)-pos(y))<2?' coincide':''),y);
    }
    return n;
  }
  function lineItem(r,rounded) {
    if (r.note) {
      const t=node('div','noteline');t.append(node('b','','Note'),node('span','',r.name));return t;
    }
    const t=node('div','ingredient');
    const food=node('span','food',r.name);
    const right=node('div','measure');
    right.append(node('strong','',core.label(r,rounded?r.suggested:r.exact)));
    if (rounded && r.delta.n!==0n) {
      const sign=r.error>0?'+':'−';
      const p=Math.abs(r.error);
      const printed=p<0.1?'<0.1':p.toFixed(1).replace(/\.0$/,'');
      right.append(node('span','small'+(p>=5?' warn':''),'Exact '+core.label(r,r.exact)+' · '+sign+printed+'%'));
    } else if(rounded&&r.wasTooSmall){
      right.append(node('span','small','Exact · below step'));
    } else {
      right.append(node('span','small','Was '+core.label(r,r.amount)));
    }
    t.append(food,rail(r,rounded),right);return t;
  }
  function render() {
    const rounded=state.mode==='measure';
    $('mode-info').textContent=rounded?'Practical amounts in the same units. Any change of at least 5% is highlighted.':'Exact fractions for every ingredient. No kitchen rounding.';
    const from=validPortion('from'),to=validPortion('to'), result=core.recipe(state.lines);
    const out=$('output'), summary=$('batch-summary');
    out.replaceChildren(); summary.replaceChildren(); showErrors(result.errors);
    const hasNumber=result.items.some(r=>!r.note);
    data=from&&to&&hasNumber&&!result.errors.length?{...state,from,to,rows:result.items.map(r=>core.scale(r,core.div(to,from)))}:null;
    $('copy').disabled=!data;$('save').disabled=!data;
    $('scale-key').hidden=!data;$('scale-key').querySelector('.round-mark').parentElement.hidden=!rounded;
    $('ratio').textContent=from&&to?core.format(core.div(to,from))+'×':'—';
    $('round-count').textContent='';
    if (!data) {
      out.append(node('p','empty',result.errors.length?'Fix the marked lines to see and export your complete batch.':!from||!to?'Enter both serving counts to calculate your batch.':'Add at least one quantified ingredient or load an example.'));
      return;
    }
    summary.append(node('span','batch-name',state.title.trim()||'Untitled recipe'),node('span','summary-badge',core.format(from)+' → '+core.format(to)+' SERVINGS'));
    if (rounded) {
      const count=data.rows.filter(r=>!r.note&&r.delta.n!==0n).length;
      $('round-count').textContent=count?count+' adjusted':'No rounding needed';
    }
    const fragment=document.createDocumentFragment();
    for(const r of data.rows) fragment.append(lineItem(r,rounded));
    out.append(fragment);
  }
  function edits() {
    state={title:$('name').value,from:$('from').value,to:$('to').value,lines:box.value,mode:$('measure').checked?'measure':'exact'};
    saveDraft();render();
  }
  fields.forEach(e=>e.addEventListener('input',edits));
  document.querySelectorAll('[name=mode]').forEach(e=>e.addEventListener('change',edits));
  function replace(next,msg){
    undo={...state}; $('undo').hidden=false;
    setState(next);saveDraft();show(msg);
  }
  document.querySelectorAll('[data-sample]').forEach(b=>b.addEventListener('click',()=>{
    replace({...examples[b.dataset.sample],mode:state.mode},'Example loaded.');
  }));
  $('reset').addEventListener('click',()=>replace({title:'',lines:'',from:'1',to:'1',mode:state.mode},'Recipe cleared.'));
  $('undo').addEventListener('click',()=>{
    if(!undo)return; setState(undo);undo=null;$('undo').hidden=true;saveDraft();show('Previous recipe restored.');
  });
  document.querySelectorAll('[data-pick]').forEach(b=>b.addEventListener('click',()=>{
    let orig;try {orig=core.servings($('from').value);}catch{$('from').focus();return;}
    const factor={half:core.f(1,2),double:core.f(2),triple:core.f(3)}[b.dataset.pick];
    const a=core.mul(orig,factor), str=core.format(a);
    try {core.servings(str);}catch{show('That shortcut would exceed the serving range.');return;}
    $('to').value=str;edits();
  }));
  $('copy').addEventListener('click',async ()=>{
    if(!data)return;
    const value=core.plain(data);
    try {await navigator.clipboard.writeText(value);show('Recipe copied.');}
    catch { $('copy-field').value=value; $('copy-dialog').showModal(); $('copy-field').focus(); $('copy-field').select(); }
  });
  $('copy-dialog').addEventListener('close',()=>$('copy').focus());
  $('save').addEventListener('click',()=>{
    if(!data)return;
    const file=(data.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,72)||'scaled-recipe')+'.txt';
    const url=URL.createObjectURL(new Blob([core.plain(data)],{type:'text/plain;charset=utf-8'}));
    const a=node('a');a.href=url;a.download=file;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),3000);show('Recipe text prepared for download.');
  });
  setState(readSaved());
})();
