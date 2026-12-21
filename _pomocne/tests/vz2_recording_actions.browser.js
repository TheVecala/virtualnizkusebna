'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const directory = process.env.VZ2_SCREENSHOTS;
async function capture(locator, name) {
    if (directory) await locator.screenshot({path:path.join(directory,name+'.png')});
}
async function size(page, list, width) {
    await list.evaluate((el,w)=>el.style.maxWidth=w+'px', width);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
}
const trigger = row => row.locator('.recording-strip [aria-controls]');
const popup = row => row.locator('.recording-pop');
async function menuShot(page,row,name) {
    const box = await popup(row).boundingBox();
    const screen = page.viewportSize();
    assert(box.x>=0 && box.y>=0 && box.x+box.width<=screen.width && box.y+box.height<=screen.height);
    if (!directory) return;
    const line = await row.boundingBox();
    const x = Math.max(0,Math.floor(Math.min(box.x,line.x))-8);
    const y = Math.max(0,Math.floor(Math.min(box.y,line.y))-8);
    const width = Math.min(screen.width-x,Math.ceil(Math.max(box.x+box.width,line.x+line.width))-x+8);
    const height = Math.min(screen.height-y,Math.ceil(Math.max(box.y+box.height,line.y+line.height))-y+8);
    await page.screenshot({path:path.join(directory,name+'.png'),clip:{x,y,width,height}});
}

exports.guest = async (page,row) => {
    const list = page.locator('#song-files');
    await row.waitFor();
    await size(page,list,265);
    await trigger(row).click();
    const denied = popup(row).getByRole('button',{name:'Přidat do playlistu'});
    assert(await denied.isDisabled());
    assert(await denied.evaluate(el=>getComputedStyle(el,'::after').position==='absolute'));
    await menuShot(page,row,'06-zamek');
    await page.keyboard.press('Escape');
    await list.evaluate(el=>el.style.removeProperty('max-width'));
};
exports.index = async (page,id) => {
    const list = page.locator('#index-plays');
    const row = list.locator('[data-item="play:'+id+'"]');
    const line = row.locator('.vz2-plays-line');
    const primary = ['Otevřít v Looperu','Přidat do playlistu','Sdílet'];
    const names = ['04-velmi-uzky','03-uzky','02-stredni','01-siroky'];
    for (const other of ['lyrics','tablature','discussion']) {
        const tab = page.locator('#desktop-panels [data-desktop-panel="'+other+'"]');
        if (await tab.getAttribute('aria-pressed')==='true') await tab.click();
    }
    let height;
    for (const [slots,width] of [[3,530],[2,390],[1,330],[0,268]]) {
        await size(page,list,width);
        const box = await line.boundingBox();
        height ??= box.height;
        assert.equal(box.height,height);
        const labels = controls=>controls.evaluateAll(nodes=>nodes.map(el=>el.getAttribute('aria-label')));
        const direct = await labels(line.locator('.recording-strip button'));
        assert.deepEqual(direct,[...primary.slice(0,slots),'Akce nahrávky'],JSON.stringify(box));
        await capture(list,names[slots]);
        if (slots===3) await capture(line,'07-looper');
        await trigger(row).click();
        assert.deepEqual(await line.boundingBox(),box);
        const menu = await labels(popup(row).locator('button'));
        assert.deepEqual(menu.slice(0,4-slots),[...primary.slice(slots),'Soubory a správa']);
        assert.equal(new Set([...direct,...menu]).size,direct.length+menu.length);
        assert.equal(await popup(row).locator('.separate').count(),slots===3?0:1);
        assert(await row.locator('.vz2-plays-detail').isHidden());
        if (slots===1) await menuShot(page,row,'05-nabidka');
        if (slots===0) break;
        if (slots===2) await page.mouse.click(2,2);
        else await page.keyboard.press('Escape');
        assert(await popup(row).isHidden());
    }
    await page.keyboard.press('Escape');
    await row.locator('.vz2-local-play').click();
    const audio = page.locator('#index-recordings-now audio');
    await page.waitForFunction(()=>document.querySelector('#index-recordings-now audio')?.paused === false);
    await row.locator('.vz2-local-play').click();
    await audio.evaluate(a=>{a.currentTime=2;});
    assert(await row.locator('.vz2-plays-detail').isHidden());
    await trigger(row).click();
    await popup(row).getByRole('button',{name:'Sdílet'}).click();
    assert(await popup(row).isHidden());
    const modal = page.locator('#vz2-share-dialog');
    await modal.getByText('Zahrání',{exact:true}).click();
    const input = modal.getByRole('textbox');
    assert.equal(new URL(await input.inputValue()).searchParams.get('target'),'play');
    await modal.getByText('Aktuální čas',{exact:true}).click();
    await modal.getByText('Kopírovat odkaz',{exact:true}).click();
    const link = new URL(await page.evaluate(()=>navigator.clipboard.readText()));
    assert.equal(link.searchParams.get('target'),'time');
    assert.equal(link.searchParams.get('play_id'),String(id));
    assert.equal(link.searchParams.get('time_ms'),'2000');
    assert.equal(link.searchParams.get('source'),'clip');
    await capture(modal,'08-sdileni');
    await page.keyboard.press('Escape');
    const main = row.locator('.vz2-plays-main');
    await main.click();
    assert(await row.locator('.vz2-plays-detail').isVisible());
    await main.click();
    await list.evaluate(el=>el.style.removeProperty('max-width'));
    await viewports(page,row);
};
async function viewports(page,row) {
    const line = row.locator('.vz2-plays-line');
    for (const [width,height] of [[768,1024],[1024,768],[390,844],[844,390],[1440,900]]) {
        await page.setViewportSize({width,height});
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
        await trigger(row).click();
        const box = await popup(row).boundingBox();
        assert(box && box.x>=0 && box.y>=0 && box.x+box.width<=width && box.y+box.height<=height,JSON.stringify({width,height,box}));
        assert(await line.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        await page.keyboard.press('Escape');
    }
};

exports.viewports = viewports;
