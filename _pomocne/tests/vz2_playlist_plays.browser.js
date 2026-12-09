'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
module.exports=async({base,clients,check,playlist,phase})=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,args:['--autoplay-policy=no-user-gesture-required']});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const [name,...value]=clients.alice.cookie.split('=');await context.addCookies([{name,value:value.join('='),url:base}]);
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'playlisty.php?playlist_id='+playlist.id);
  await page.waitForFunction(()=>document.querySelector('#pl-title').textContent==='Úseky a výstřižky');
  if (await page.locator('#pl-queue-toggle').getAttribute('aria-expanded')==='false') await page.click('#pl-queue-toggle');
  if(phase==='deleted'){
   assert.equal(await page.locator('#pl-queue button:disabled').count(),playlist.items.length);
   assert.equal(await page.locator('#pl-queue .is-unavailable').count(),playlist.items.length);
   assert.match(await page.locator('#pl-queue').innerText(),/Smazáno/);
   await page.click('#pl-play');
   await page.waitForFunction(()=>document.querySelector('#pl-player-status').textContent==='Žádná další dostupná nahrávka.');
  }else{
   await page.waitForFunction(()=>document.querySelector('#pl-audio-host audio')?.readyState>=1);
   const expected=phase==='segment'?4:3;
   assert.equal(Number(await page.locator('#pl-seek').getAttribute('max')),expected);
   assert.equal(await page.locator('#pl-duration').textContent(),'0:0'+expected);
   assert.equal(await page.locator('#pl-time').textContent(),'0:00');
   assert.match(await page.locator('#pl-now-source').textContent(),phase==='segment'?/Úsek/:/Výstřižek/);
   const offset=phase==='segment'?2:0;
   await page.locator('#pl-seek').fill('1');await page.locator('#pl-seek').dispatchEvent('input');
   await page.waitForFunction(offset=>Math.abs(document.querySelector('#pl-audio-host audio').currentTime-offset-1)<.05,offset);
   await page.click('#pl-back');
   await page.waitForFunction(offset=>Math.abs(document.querySelector('#pl-audio-host audio').currentTime-offset)<.05,offset);
   await page.click('#pl-play');
   await page.waitForFunction(()=>document.querySelector('#pl-audio-host audio')?.paused === false);
   await page.evaluate(end=>{document.querySelector('#pl-audio-host audio').currentTime=end-.1;},offset+expected);
   await page.waitForFunction(()=>document.querySelector('#pl-position').textContent.startsWith('2 Z '));
   await page.waitForFunction(()=>document.querySelector('#pl-audio-host audio')?.paused === false);
   assert.match(await page.locator('#pl-now-source').textContent(),/Samostatný soubor/);
   // The interval ends before the 12-second source file ends; transport is relative.
   if(phase==='segment'){
    await page.click('#pl-play');await page.click('#pl-menu-open');await page.getByRole('button',{name:'Upravit playlist: Úseky a výstřižky',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#pl-editor').open && document.querySelector('#pl-editor-status').textContent==='');
    assert.match(await page.locator('#pl-draft').innerText(),/Úsek/);
    assert.equal(await page.locator('#pl-sources details[open]').count(),0);
    assert.equal(await page.locator('#pl-search').isVisible(),false);
    await page.locator('#pl-sources summary').filter({hasText:'Zkouška s úseky'}).click();
    assert(await page.locator('#pl-sources').getByRole('button',{name:/Přidáno: Píseň s úsekem · První pokus/}).isDisabled());
    await page.click('#pl-search-toggle');await page.fill('#pl-search','Druhy pokus');
    await page.getByRole('button',{name:/Přidat: Píseň s úsekem · Druhý pokus/}).click();
    await page.click('#pl-save');await page.waitForFunction(()=>!document.querySelector('#pl-editor').open);
    await page.reload();await page.waitForFunction(()=>document.querySelector('#pl-title').textContent==='Úseky a výstřižky');
    if (await page.locator('#pl-queue-toggle').getAttribute('aria-expanded')==='false') await page.click('#pl-queue-toggle');assert.equal(await page.locator('#pl-queue button').count(),3);
    assert.match(await page.locator('#pl-queue').innerText(),/Druhý pokus/);
   }
  }
  const fs=require('node:fs'),path=require('node:path');const out=path.resolve(__dirname,'../artifacts/playlist-plays');fs.mkdirSync(out,{recursive:true});
  await page.screenshot({path:path.join(out,phase+'.png'),fullPage:true});
  assert.deepEqual(errors,[]);check(true,'playlist browser: '+phase+' variant, relative transport and queue behavior');
 }finally{await browser.close();}
};
