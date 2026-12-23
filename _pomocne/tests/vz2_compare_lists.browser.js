'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const schema = require('../../js/vz2-share-contract.json');
exports.share = '<script type="application/json" id="vz2-share-config">'+
    JSON.stringify({schema,dataset:'a'.repeat(64)})+'</script><script defer src="js/vz2-share.js"></script>';

// Render the actual page body and asset loops, without login or the database.
exports.page = (root,config) => {
    const template = fs.readFileSync(path.join(root,'nahravky.php'),'utf8').split('<!doctype html>')[1]
        .replace('<?php vz2_share_assets(); ?>',exports.share)
        .replace(/<\?php (?:require |\$standalonePage)[^?]+\?>/g,'');
    return require('node:child_process').execFileSync(process.env.PHP_BIN || 'php',[],{
        cwd:root, encoding:'utf8', input:"<?php function site_theme(){return 'dark';} $config=json_decode('"+
            JSON.stringify(config)+"',true); ?><!doctype html>"+template
    });
};
exports.prepare = (catalog,recording) => {
    catalog.collections[0].title='Sestup';
    catalog.collections[2].title='S128';
    catalog.collections[3].title='Labyrint s velmi dlouhým názvem skladby na dvě sloky';
    catalog.collections.push({...catalog.collections[2],id:5,title:'S125'});
    catalog.recordings.push(recording(15,5,'single',[15]),recording(16,3,'single',[16]),recording(17,1,'single',[17]));
    const take=catalog.recording_links[0];
    take.start_body='První pokus';
    catalog.recording_links.push(
        {...take,id:8,clip_recording_id:null,start_body:'Nanečisto',start_ms:9500,end_ms:15000},
        {...take,id:9,clip_recording_id:null,start_body:'Metličky a dlouhý popisek pro kontrolu zkrácení na úzkém panelu',start_ms:16000,end_ms:32000},
        // The second source comes last from the API, but its clip starts first in S128.
        {...take,id:13,source_recording_id:16,clip_recording_id:17,start_ms:0,end_ms:2500,start_body:'Úvod'},
        {...take,id:10,clip_recording_id:null,start_body:'Musíš 1',source_recording_id:15,rehearsal_collection_id:5},
        {...take,id:12,clip_recording_id:null,start_body:'Závěr',song_collection_id:4,start_ms:33000,end_ms:38000},
        {...take,id:11,clip_recording_id:null,start_body:'Volná improvizace',song_collection_id:null});
};
exports.run = async (page,url) => {
    const host=page.locator('#index-plays');
    const take=page.locator('[data-item="play:7"]');
    const badge=take.locator('button.vz2-plays-badge');
    const metrics=()=>take.evaluate(el=>['.vz2-plays-line','.vz2-plays-badge','.vz2-plays-label','.vz2-plays-technical','.device-audio-dot','.vz2-local-play'].map(selector=>{
        const target=el.querySelector(selector);
        const style=getComputedStyle(target);
        return [target.offsetLeft,target.offsetHeight,style.fontSize,style.color,style.borderColor];
    }));
    const ids=()=>host.locator('[data-item]').evaluateAll(rows=>rows.map(r=>r.dataset.item));
    const capture=async (locator,name)=>{
        await page.mouse.move(0,0);
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
        assert(await locator.evaluate(el=>[el,...el.querySelectorAll('.vz2-plays-line')].every(n=>n.scrollWidth<=n.clientWidth+1)),name);
        if (process.env.VZ2_SCREENSHOTS) await locator.screenshot({path:path.join(process.env.VZ2_SCREENSHOTS,name+'.png')});
    };
    for(const width of [1440,820,390]) {
        await page.setViewportSize({width,height:900});
        await page.goto(url);
        await page.evaluate(()=>Vz2Layout.revealRecording());
        await badge.waitFor();
        assert.deepEqual(await ids(),['play:13','play:7','play:8','play:9','play:10']);
        assert.deepEqual(await host.locator('.vz2-plays-badge').allTextContents(),['S128','S128','S128','S128','S125']);
        await capture(host.locator('.vz2-plays-groups'),'song-'+width);
        const expected=await metrics();
        const panelWidth=await host.evaluate(el=>el.clientWidth);
        assert.equal(await host.locator('.permission-locked:disabled').count(),1);
        if (width===1440) {
            const menu=take.locator('[aria-label="Akce nahrávky"]');
            await menu.click();
            await take.locator('[aria-label="Sdílet"]').click();
            await page.locator('#vz2-share-dialog').waitFor();
            await page.keyboard.press('Escape');
        }
        await badge.click();
        await page.locator('#recording-11').waitFor();
        assert.equal(await badge.textContent(),'Sestup');
        assert.deepEqual(await ids(),['play:7','play:8','play:9','play:13','play:12','play:11']);
        assert.equal(await host.locator('span[data-badge=neutral]').textContent(),'Nepřiřazeno');
        await capture(host.locator('.vz2-plays-groups'),'rehearsal-'+width);
        const long=host.locator('[data-item="play:12"]');
        assert(await long.locator('.vz2-plays-badge').evaluate(el=>el.scrollWidth>el.clientWidth));
        await long.locator('.vz2-plays-label').click();
        await long.locator('.vz2-plays-detail').waitFor();
        assert(await long.locator('.vz2-plays-badge').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        await long.locator('.vz2-plays-label').click();
        await badge.press('Enter');
        await page.locator('#song-files > summary').waitFor();
        assert.equal(await badge.textContent(),'S128');
        await page.goto('http://index.test/nahravky.php');
        await page.getByRole('button',{name:'Sestup',exact:true}).click();
        await take.waitFor();
        await capture(take.locator('..'),'recordings-'+width);
        await page.locator('#recordings-list').evaluate((el,w)=>el.style.width=w+'px',panelWidth);
        assert.deepEqual(await metrics(),expected);
        await take.locator('.vz2-plays-main').click();
        await take.locator('.vz2-plays-detail').waitFor();
        await take.locator('.vz2-local-play').click();
        await page.waitForFunction(()=>document.querySelector('#recordings-header audio')?.readyState>=2);
    }
    await page.goto(url);
    await page.evaluate(()=>Vz2Layout.revealRecording());
    await badge.waitFor();
    await take.locator('[aria-label="Akce nahrávky"]').click();
    await take.locator('[aria-label="Podržet v zařízení"]').click();
    await take.locator('[data-device-source=offline]').first().waitFor();
    await badge.click();
    await page.locator('#recording-11').waitFor();
    await take.locator('[data-device-source=offline]').first().waitFor();
    console.log('PASS 26G: flat order, reciprocal navigation, unassigned song, standalone detail and audio, responsive lists');
};
