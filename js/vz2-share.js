(function (root) {
    'use strict';
    const config = JSON.parse(document.getElementById('vz2-share-config')?.textContent || '{}');
    const invalid = () => Error('Odkaz není platný nebo odkazuje na jiné prostředí.');
    const unavailable = () => Error('Odkazovaný cíl už není dostupný v této podobě.');
    const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
    const fileFields = ['recording_id','file_id','sha256','source'];
    const hosts = new Map();
    const base = new URL('./', location.href);
    const pageName = location.pathname.split('/').pop() || 'index.php';
    const hasVersion = () => /(?:^|&)(?:share_v|target)=/.test(location.search.slice(1)) ||
        ['share_v','target'].some(key => new URLSearchParams(location.search).has(key));
    let pending, revoked = false, consumed = null;

    function targetBase(local) {
        if (local || !config.base) return base;
        try {
            const candidate = new URL(config.base);
            if (/^https?:$/.test(candidate.protocol) && !candidate.username && !candidate.password &&
                !candidate.search && !candidate.hash) {
                if (!candidate.pathname.endsWith('/')) candidate.pathname += '/';
                return candidate;
            }
        } catch { /* Invalid optional configuration uses the current installation. */ }
        return base;
    }
    function parse(input = location.href) {
        const url = new URL(input, base);
        const page = url.pathname.split('/').pop() || 'index.php';
        if (![base,targetBase(false)].some(install => url.origin === install.origin &&
            (url.pathname === install.pathname + page || page === 'index.php' && url.pathname === install.pathname))
            || url.username || url.password) throw invalid();
        if (url.search.length > 4097 || /%(?![\da-f]{2})/i.test(url.search)) throw invalid();
        const fields = Object.create(null);
        for (const [key, value] of url.searchParams) {
            if (!/^[a-z0-9_]+$/.test(key) || /[\x00-\x1f\x7f]/.test(value) ||
                own(fields,key) && fields[key] !== value) throw invalid();
            fields[key] = value;
        }
        if (!own(fields,'share_v') && !own(fields,'target')) return null;
        return validate(page, fields);
    }
    function validate(page, fields) {
        if (!config.schema || !own(config.schema,page) || !own(config.schema[page],fields.target) ||
            fields.share_v !== '1' || fields.dataset && fields.dataset !== config.dataset ||
            fields.dataset === '') throw invalid();
        const rule = config.schema[page][fields.target];
        const allowed = new Set(['share_v','target','dataset']);
        if (page === 'index.php') {
            allowed.add('v');
            if (own(fields,'v') && fields.v !== '2') throw invalid();
        }
        const target = fields.target;
        const result = {...fields, page};
        for (const field of rule.split(' ')) {
            const name = field.replace(/^\?/, '');
            allowed.add(name);
            if (!own(fields, name)) {
                if (field === name) throw invalid();
                continue;
            }
            const value = fields[name];
            if (name.endsWith('_ms')) {
                if (!/^(?:0|[1-9]\d*)$/.test(value) || !Number.isSafeInteger(Number(value))) throw invalid();
                result[name] = Number(value);
            }
            if (name !== 'segment_id' && name.endsWith('_id')) {
                if (!/^[1-9]\d{0,9}$/.test(value) || Number(value) > 4294967295) throw invalid();
                result[name] = Number(value);
            }
            if (['sha256','manifest_sha256'].includes(name) && !/^[0-9a-f]{64}$/.test(value)) throw invalid();
        }
        if (Object.keys(fields).some(key => !allowed.has(key))) throw invalid();
        const source = result.source;
        if (source !== undefined && (!['recording','original','clip'].includes(source) ||
            (result.play_id !== undefined) !== (source !== 'recording'))) throw invalid();
        if (result.view !== undefined) {
            const views = target === 'mixer' ? ['mixer'] : ['loop','range','timestamp'].includes(target)
                ? ['looper'] : page === 'index.php' ? ['audio','looper'] : ['audio'];
            if (!views.includes(result.view)) throw invalid();
        }
        if (result.listen !== undefined && (result.listen !== '1' || result.view !== undefined && result.view !== 'looper')) throw invalid();
        if (result.kind !== undefined && result.kind !== target) throw invalid();
        if (result.workspace !== undefined && result.workspace !== ({cell:'history', segments:'segments'}[target] || 'playlists')) throw invalid();
        if (result.start_ms !== undefined && result.start_ms >= result.end_ms) throw invalid();
        if (target === 'segments' && (!/^(recording|t[1-9]\d{0,9})$/.test(result.segment_id) ||
            (result.file_id === undefined) !== (result.sha256 === undefined) ||
            result.time_ms !== undefined && result.file_id === undefined)) throw invalid();
        if (target === 'playlist_item' && (fileFields.some(key => own(fields,key) !== own(fields,'item_time_ms')) ||
            own(fields,'play_id') && !own(fields,'item_time_ms'))) throw invalid();
        return Object.freeze(result);
    }
    function encode(value, local = false) {
        const {page = pageName, ...fields} = value;
        const destination = targetBase(local);
        const url = new URL(page, destination);
        const params = page === 'index.php' ? {v:'2'} : {};
        Object.assign(params, {share_v:'1', dataset:config.dataset}, fields);
        url.search = new URLSearchParams(Object.entries(params).filter(([,v]) => v !== undefined && v !== null));
        const checked = parse(url.href);
        if (!checked || checked.page !== page) throw invalid();
        return url.href;
    }

    function physical(recordingId, file, source = 'recording', playId) {
        return {recording_id:recordingId, file_id:file?.id, sha256:file?.sha256, source, play_id:playId};
    }
    function timeOptions(medium, position, start = 0, label = 'Celá nahrávka') {
        const target = {target:'time',...medium};
        return [
            {label,target:{...target,time_ms:start}},
            {label:'Aktuální čas',target:{...target,time_ms:position}}
        ];
    }
    function matches(link, recordingId, file, source, playId) {
        return !!file?.url && Number(recordingId) === link.recording_id && Number(file.id) === link.file_id &&
            file.sha256 === link.sha256 && (source === undefined || source === link.source &&
                (playId == null ? undefined : Number(playId)) === link.play_id);
    }
    async function read(endpoint, signal) {
        const response = await fetch(endpoint, {signal,cache:'no-store',credentials:'same-origin'});
        const data = await response.json().catch(() => null);
        signal.throwIfAborted();
        root.Vz2PlaySource?.checkSession(response.ok ? data : null,response.status);
        if (!response.ok || !data?.ok) throw Object.assign(unavailable(),{status:response.status});
        return data;
    }
    async function resolvePlay(link, context, signal, alternative, prior = null) {
        const id = link.play_id ? 'play:' + link.play_id : 'recording:' + link.recording_id;
        let data;
        try {
            data = await read('php/ajax/vz2_plays.php?' + new URLSearchParams({context,id}),signal);
        } catch (error) {
            if ([403,404].includes(error.status) && prior?.id === id && prior.file?.url) {
                const old = root.Vz2PlaySource.snapshot(prior,context);
                root.Vz2PlaySource.invalidate(old);
            }
            if (error.status === 404 && link.play_id && context === 'recordings' && alternative) {
                try {
                    const whole = await read('php/ajax/vz2_plays.php?' + new URLSearchParams({
                        context,id:'recording:'+link.recording_id
                    }),signal);
                    const candidate = root.Vz2PlaysModel.action(whole,whole.item,'play');
                    if (candidate?.rule.source === 'recording' && candidate.source.available && candidate.file?.url) {
                        throw Object.assign(unavailable(),{fallback:alternative(
                            physical(candidate.source.recording_id,candidate.file),0
                        ),warning:'Zahrání už není dostupné. Můžete otevřít celou nahrávku.'});
                    }
                } catch (failure) {
                    if (failure.fallback || signal.aborted) throw failure;
                }
            }
            if (!(error instanceof TypeError) || prior?.id !== id ||
                !matches(link,prior.source.recording_id,prior.file,prior.rule.source,prior.item.play_id)) throw error;
            await root.Vz2PlaySource.resolve(root.Vz2PlaySource.snapshot(prior,context),signal);
            return prior;
        }
        if (data.version !== 1 || data.context !== context || data.item?.id !== id) throw unavailable();
        const model = root.Vz2PlaysModel;
        const choices = ['play','open_original'].map(name => model.action(data,data.item,name))
            .filter(choice => choice?.source?.available && choice.file?.url);
        const exact = choices.find(({source,file,rule,item}) => matches(link,source.recording_id,file,rule.source,item.play_id));
        if (exact) return exact;
        const candidate = choices[0];
        if (!candidate || !alternative) throw unavailable();
        // An identical physical version shares a time axis. Other versions need
        // an authoritative edit map, which current catalogue responses do not contain.
        const candidateFields = physical(candidate.source.recording_id,candidate.file,candidate.rule.source,candidate.item.play_id);
        if (matches(link,candidate.source.recording_id,candidate.file)) return {...candidate, alternative:true};
        const target = alternative(candidateFields,candidate.source.start_ms ?? 0);
        throw Object.assign(unavailable(), {fallback:target,
            warning:'Původní čas nelze přesně obnovit. Můžete otevřít dostupný zdroj od jeho začátku.'});
    }
    function manifestText(files) {
        return files.map((file,index) => ({id:Number(file.fileId ?? file.id), hash:file.sha256,
            size:Number(file.byteSize ?? file.byte_size), order:Number(file.order ?? file.sort_order ?? index)}))
            .sort((a,b) => a.order - b.order || a.id - b.id)
            .map(file => file.id + ':' + file.hash + ':' + file.size).join('\n');
    }
    async function manifest(files) {
        if (!files?.length) throw unavailable();
        const bytes = new TextEncoder().encode(manifestText(files));
        const digest = await crypto.subtle.digest('SHA-256',bytes);
        return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
    }
    function resolve(link, signal) {
        const host = hosts.get(link.target);
        if (!host || typeof host.resolve !== 'function') throw invalid();
        return host.resolve(link, signal);
    }
    function cancel() {
        pending?.abort();
        pending = null;
    }
    async function apply(link, {force = false} = {}) {
        if (!link || revoked) return false;
        const entry = String(location.href);
        if (!force && consumed === entry) return false;
        consumed = entry;
        cancel();
        const controller = pending = new AbortController();
        const live = () => pending === controller && !controller.signal.aborted && !revoked && entry === location.href;
        try {
            const plan = await resolve(link, controller.signal);
            if (!live()) return false;
            return await hosts.get(link.target).apply(link, plan, {signal:controller.signal, live});
        } catch (error) {
            if (live()) report(error.message || unavailable().message, error.fallback, error.warning);
            return false;
        } finally {
            if (pending === controller) pending = null;
        }
    }
    function applyLocation(revisit = false) {
        if (revisit) consumed = null;
        if (!hasVersion()) return;
        try { void apply(parse()); }
        catch (error) { report(error.message); }
    }

    function element(tag,text) {
        const node = document.createElement(tag);
        node.textContent = text;
        return node;
    }
    function button(label, action) {
        const node = element('button',label);
        node.type = 'button';
        node.onclick = action;
        return node;
    }
    function dialog(title) {
        document.querySelector('#vz2-share-dialog')?.close();
        const node = element('dialog','');
        node.id = 'vz2-share-dialog';
        node.setAttribute('aria-label',title);
        node.style.maxWidth = 'min(92vw, 32rem)';
        const heading = element('h2',title);
        const controls = element('div','');
        controls.className = 'toolbar';
        node.append(heading,controls,button('Zavřít',() => node.close()));
        node.addEventListener('close',() => node.remove(),{once:true});
        document.body.append(node);
        return {node, controls};
    }
    function report(message, fallback, warning) {
        const {node,controls} = dialog('Sdílený odkaz');
        controls.append(element('p',message));
        if (fallback) {
            controls.append(element('p',warning),button('Otevřít dostupný cíl',() => {
                node.close();
                try { location.assign(encode(fallback,true)); }
                catch (error) { report(error.message); }
            }));
        }
        node.showModal();
    }
    function present(options) {
        const choices = options.filter(choice => choice?.target);
        if (!choices.length) return report('Nejdříve vyberte dostupný cíl.');
        const {node,controls} = dialog('Sdílet');
        const input = element('input','');
        input.readOnly = true;
        input.setAttribute('aria-label','Odkaz');
        input.style.width = '100%';
        const status = element('p','');
        status.setAttribute('role','status');
        const actions = element('div','');
        actions.className = 'toolbar';
        actions.hidden = true;
        actions.append(button('Kopírovat odkaz',async () => {
            try {
                await navigator.clipboard.writeText(input.value);
                status.textContent = 'Odkaz zkopírován.';
            } catch {
                input.select();
                status.textContent = 'Zkopírujte označený odkaz.';
            }
        }));
        if (navigator.share) actions.append(button('Sdílet v systému',async () => {
            try { await navigator.share({url:input.value}); }
            catch (error) { if (error.name !== 'AbortError') input.select(); }
        }));
        function choose(choice) {
            try { input.value = encode(choice.target); actions.hidden = false; input.select(); status.textContent = ''; }
            catch (error) { input.value = ''; actions.hidden = true; status.textContent = error.message; }
        }
        if (choices.length > 1) {
            for (const choice of choices) controls.append(button(choice.label,() => choose(choice)));
        }
        actions.prepend(input);
        node.insertBefore(actions,node.lastChild);
        node.insertBefore(status,node.lastChild);
        node.showModal();
        if (choices.length === 1) choose(choices[0]);
    }

    root.Vz2Share = {encode,parse,resolve,apply,present,physical,timeOptions,matches,read,resolvePlay,
        manifest,manifestText,hasVersion,applyLocation,cancel,report,unavailable,
        presentRecording(target, position) {
            present([
                {label:target.play_id ? 'Zahrání' : 'Nahrávka',
                    target:{...target,target:target.play_id ? 'play' : 'recording'}},
                {label:'Aktuální čas',target:{...target,target:'time',time_ms:position}}
            ]);
        },
        get available() { return !!config.schema; },
        register(targets,host) { for (const target of targets) hosts.set(target,host); },
        button(action) {
            const node = button('',action);
            node.className = 'vz2-share-button';
            node.title = 'Sdílet';
            node.setAttribute('aria-label','Sdílet');
            node.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="M9 10.5l6-4m-6 7l6 4"/></svg>';
            return node;
        }
    };
    addEventListener('pagehide',cancel);
    document.addEventListener('vz2:session-revoked',() => {
        revoked = true;
        cancel();
        document.querySelector('#vz2-share-dialog')?.close();
    });
    if (pageName !== 'index.php') {
        document.addEventListener('DOMContentLoaded',applyLocation,{once:true});
        addEventListener('popstate',() => { consumed = null; cancel(); applyLocation(); });
    }
})(window);
