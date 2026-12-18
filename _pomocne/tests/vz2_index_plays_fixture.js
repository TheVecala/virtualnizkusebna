'use strict';
// Synthetic read responses for the static browser fixture. No real catalogue or PHP endpoint.
module.exports = function plays(url, catalog, config) {
    const items = {}, files = {}, groups = { song:[], rehearsal:[] };
    const byId = new Map(catalog.recordings.map(r => [r.id, r]));
    const title = id => catalog.collections.find(c => c.id === id)?.title;
    function source(r, start_ms = 0, end_ms = null) {
        if (!r) return null;
        if (r.kind === 'multitrack') return {recording_id:r.id,file_id:null,available:false,state:'multitrack',start_ms,end_ms};
        const f = r.files[0];
        if (f) files[f.id] = { display_name:f.original_name, ...f };
        return { recording_id:r.id, file_id:f?.id, start_ms, end_ms, duration_ms:r.duration_ms,
            state:f?.state || 'no_file', available:!!f?.url && f.state === 'available' && r.lifecycle === 'active' };
    }
    function add(id, kind, song_id, rehearsal_id, label, sources) {
        if (!Object.values(sources).some(s => s && s.state !== 'multitrack')) return;
        const key = ['clip','original','recording'].find(k => sources[k]?.available);
        const shown = key || Object.keys(sources).find(k => sources[k]);
        if (!shown) return;
        const action = { allowed:!!key, source:key || null };
        const {start_ms = null, end_ms = null} = sources.original || {};
        items[id] = { id, kind, label, song_id, rehearsal_id, play_id:kind === 'play' ? Number(id.split(':')[1]) : null,
            song_title:title(song_id), rehearsal_title:title(rehearsal_id), range:{start_ms,end_ms,completeness:start_ms == null ? 'none' : end_ms == null ? 'open' : 'complete'}, sources,
            technical:{ source:shown, file_name:files[sources[shown].file_id]?.display_name }, available:!!key,
            has_detail:true, unavailable_reasons:key ? [] : [sources[shown].state],
            actions:{ play:action, open_original:{allowed:!!sources.original?.available,source:'original'},
                detail:{allowed:true,source:null}, keep_offline:action, download:action } };
        for (const mode of Object.keys(groups)) {
            if (mode === 'song' && kind === 'rehearsal_recording') continue;
            const collection_id = items[id][mode + '_id'];
            let group = groups[mode].find(g => g.collection_id === collection_id);
            if (!group) {
                group = {id:mode + ':' + collection_id, collection_id, title:title(collection_id)
                    ?? (mode === 'song' ? 'Bez přiřazené skladby' : 'Bez přiřazené zkoušky'), item_ids:[]};
                groups[mode].push(group);
            }
            group.item_ids.push(id);
        }
    }
    const clips = new Set(catalog.recording_links.map(link => link.clip_recording_id));
    for (const r of catalog.recordings) {
        if (clips.has(r.id) || r.kind !== 'single') continue;
        const song = catalog.collections.find(c => c.id === r.collection_id).kind === 'song';
        add('recording:' + r.id, song ? 'recording' : 'rehearsal_recording', song ? r.collection_id : null,
            song ? null : r.collection_id, r.title, {recording:source(r)});
    }
    for (const link of catalog.recording_links) add('play:' + link.id, 'play', link.song_collection_id,
        link.rehearsal_collection_id, link.start_body, {original:source(byId.get(link.source_recording_id),link.start_ms,link.end_ms),
            clip:source(byId.get(link.clip_recording_id))});
    const id = url.searchParams.get('id');
    return {ok:true, version:1, userId:config.userId, context:url.searchParams.get('context') || 'recordings', files,
        ...id ? {item:items[id],detail:{recordings:[],notes:[]}} :
            {items, groups, songs:catalog.collections.filter(c => c.kind === 'song')}};
};
