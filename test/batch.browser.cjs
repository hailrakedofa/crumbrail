const a = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const html = path.resolve(process.argv[2] || path.join(__dirname,'../Crumbrail.html'));
const url = pathToFileURL(html).href;
let checks=0, scans=0, downloads=0, widths=0;
function same(actual,expected,why) { checks++; a.deepEqual(actual,expected,why); }
function ok(value,why) { checks++; a.ok(value,why); }
async function run() {
  const b=await chromium.launch({executablePath:process.env.CHROME||undefined,
    args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
  try {
    const ctx=await b.newContext({viewport:{width:1150,height:850},offline:true,
      acceptDownloads:true,reducedMotion:'reduce'});
    const requests=[],errors=[];
    const observe=p=>{
      p.on('request',q=>{if(/^https?:/.test(q.url()))requests.push(q.url());});
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
    };
    const p=await ctx.newPage();observe(p);await p.goto(url);
    const panel=p.locator('#split-panel'), summ=panel.locator('summary'), cap=p.getByLabel('Maximum servings per batch');
    const planCopy=p.getByRole('button',{name:'Copy batch plan',exact:true});
    const planSave=p.getByRole('button',{name:'Save batch plan .txt',exact:true});
    const fullSave=p.locator('#save');
    const download=async(button,page=p)=>{
      const [out]=await Promise.all([page.waitForEvent('download'),button.click()]);
      downloads++; return {name:out.suggestedFilename(),text:await fs.readFile(await out.path(),'utf8')};
    };
    const axe=async(page)=>{
      await page.addScriptTag({path:process.env.AXE_CORE||require.resolve('axe-core/axe.min.js')});
      const errors=await page.evaluate(async()=> (await window.axe.run(
        {runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(x=>[x.id,x.nodes.map(y=>y.target)]));
      same(errors,[],'accessibility scan');scans++;
    };
    same(await panel.evaluate(e=>e.open),false,'optional: normal recipe unchanged on entry');
    const before=await download(fullSave);
    ok(before.text.includes('½ tsp flaky salt (exact: 7/16 tsp)'),'whole recipe uses selected kitchen mode');
    await summ.focus();await p.keyboard.press('Enter');
    await cap.waitFor();same(await cap.inputValue(),'4','default capacity uses original recipe servings');
    await cap.fill('3');
    same(await p.locator('#split-summary').textContent(),'3 batches · 7 servings total');
    same(await panel.locator('h3').allTextContents(),['Batches 1–2','Batch 3','Recipe notes']);
    const groups=panel.locator('.split-group');
    same(await groups.count(),2);
    same(await groups.nth(0).locator('header p').textContent(),'3 servings each');
    same(await groups.nth(1).locator('header p').textContent(),'1 serving');
    const qty=async(i,name)=>groups.nth(i).getByRole('listitem').filter({hasText:name}).locator('strong').textContent();
    same(await qty(0,'rolled oats'),'135 g');
    same(await qty(1,'rolled oats'),'45 g');
    same(await qty(0,'flaky salt'),'3/16 tsp');
    same(await qty(1,'flaky salt'),'1/16 tsp');
    same(await panel.locator('#split-notes li').count(),1);
    const split=await download(planSave);
    same(split.name,'maple-oat-clusters-batches.txt');
    ok(split.text.includes('3/16 tsp flaky salt'));
    same(split.text.split('Stir the maple syrup in before spreading.').length,2);
    same((await download(fullSave)).text,before.text,'ordinary export remains byte identical');
    await p.locator('#exact').check({force:true});
    same((await download(planSave)).text,split.text,'changing rounded mode does not change exact batch allocations');
    await axe(p);
    if(process.env.CRUMBRAIL_SCREENSHOTS){
      await panel.screenshot({path:path.join(process.env.CRUMBRAIL_SCREENSHOTS,'batch-plan.png'),animations:'disabled'});
    }
    // The native clipboard can be unavailable on file origins. Verify both paths.
    await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(Error('denied'))}}));
    await planCopy.click();
    same(await p.getByRole('dialog').getByRole('heading').textContent(),'Copy your batch plan');
    same(await p.locator('#copy-field').inputValue(),split.text);
    ok(await p.locator('#copy-field').evaluate(e=>e.selectionEnd-e.selectionStart===e.value.length));
    await p.getByRole('button',{name:'Done',exact:true}).click();
    same(await p.evaluate(()=>document.activeElement.id),'copy-plan');
    let copied;await p.exposeFunction('recordBatchCopy',t=>{copied=t;});
    await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:t=>window.recordBatchCopy(t)}}));
    await planCopy.click();
    await p.getByRole('status').getByText('Batch plan copied.').waitFor();
    same(copied,split.text);
    for(const invalid of ['', '0', '1/0', '1001', '3 tubs']){
      await cap.fill(invalid);
      same(await cap.getAttribute('aria-invalid'),'true');
      same(await groups.count(),0);ok(await planSave.isDisabled());ok(await planCopy.isDisabled());
      ok(await fullSave.isEnabled(),'bad optional limit does not block ordinary recipe');
    }
    await axe(p);
    await cap.fill('3');
    await p.reload();
    await summ.click();
    // The native details toggle is dispatched in a later task than its open attribute change.
    // Wait for real rendered content, not a fixed delay, before reading a non-retrying count.
    await groups.first().waitFor();
    same(await cap.inputValue(),'3','limit reopens from local draft');
    same(await groups.count(),2);
    await p.getByRole('button',{name:'Corn salsa'}).click();same(await cap.inputValue(),'6','new example uses its own size');
    await p.getByRole('button',{name:'Undo last replacement'}).click();same(await cap.inputValue(),'3','undo restores previous size');
    await p.locator('#to').fill('3');same(await p.locator('#split-summary').textContent(),'One batch fits your limit: 3 servings.');
    same(await groups.count(),1);
    await p.locator('#ingredients').fill('a malformed ingredient');
    ok(await fullSave.isDisabled());ok(await planSave.isDisabled());same(await groups.count(),0);
    await p.getByRole('button',{name:'Maple oats'}).click();
    await p.locator('#to').fill('1000');await cap.fill('¼');
    same(await groups.count(),1);
    same(await groups.nth(0).locator('h3').textContent(),'Batches 1–4000');
    same(await groups.nth(0).locator('li').count(),5,'4000 repetitions compact to one ingredient list');
    await p.locator('#to').fill('4.01');await cap.fill('2');
    same(await groups.nth(1).locator('header p').textContent(),'0.01 serving','small remainders are not dropped');
    await p.locator('#to').fill('7');await cap.fill('3');
    await p.locator('#ingredients').fill('180 g '+ 'O'.repeat(155)+'\n⅓ verylongcustomunit | seed\n~ '+ 'N'.repeat(180));
    for(const width of [320,355,360,375,390,430,540,680,681,768,901,1024,1280,1536]){
      await p.setViewportSize({width,height:880});
      const m=await panel.evaluate(e=>{
        const view=document.documentElement.clientWidth;
        return [document.documentElement.scrollWidth<=view,
          [...e.querySelectorAll('strong, li, h3, button, input')].every(x=>x.scrollWidth<=x.clientWidth+1),
          [...e.querySelectorAll('input,button')].every(x=>x.getBoundingClientRect().right<=view+.5)];
      });
      same(m,[true,true,true],'long ingredient, exact amounts, controls fit '+width); widths++;
    }
    await p.setViewportSize({width:375,height:800});await axe(p);
    const initial=await p.evaluate(()=>{
      const x=JSON.parse(localStorage.getItem('crumbrail.recipe.v1'));delete x.batchCap;x.from='5';
      localStorage.setItem('crumbrail.recipe.v1',JSON.stringify(x));return x.title;
    });
    await p.reload();await summ.click();
    same(await cap.inputValue(),'5','existing v1 draft still opens with usable default');
    same(await p.locator('#name').inputValue(),initial);
    const mobile=await b.newContext({viewport:{width:360,height:740},hasTouch:true,isMobile:true,offline:true});
    const m=await mobile.newPage();observe(m);await m.goto(url);
    await m.locator('#split-panel summary').tap();
    await m.getByLabel('Maximum servings per batch').fill('2 ½');
    same(await m.locator('.split-group header p').allTextContents(),['2 ½ servings each','2 servings']);
    await axe(m);await mobile.close();
    same(requests,[],'no HTTP requests');same(errors,[],'no browser errors');
    console.log(JSON.stringify({chromium:b.version(),assertions:checks,widths,axeScans:scans,downloads,
      httpRequests:requests.length,browserErrors:errors.length,emulatedTouch:true}));
  }finally{await b.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
