(function (root) {
    'use strict';
    // The caller supplies the actual text layout constraint (one or more lines).
    function trackLabels(names, fits) {
        const parts = names.map(name => Array.from((name.replace(/\.(wav|mp3|flac|ogg|opus|aac|m4a|aiff?)$/i, '') || name).normalize()));
        let common = 0;
        while (common < (parts[0]?.length || 0) && parts.every(p => p[common] === parts[0][common])) common++;
        // Keep the entire last token when channels share a number or a word stem.
        const prefix = parts[0]?.slice(0, common).join('') || '';
        const boundary = prefix.match(/^.*[\s_-]/u)?.[0];
        if (boundary) common = Array.from(boundary).length;
        function longest(limit, build, accepts) {
            let lo = 0, hi = limit;
            while (lo < hi) {
                const mid = Math.ceil((lo + hi) / 2);
                if (accepts(build(mid))) lo = mid;
                else hi = mid - 1;
            }
            return build(lo);
        }
        const labels = parts.map((p, i) => {
            const full = p.join('');
            const accepts = text => fits(text, i);
            if (accepts(full)) return full;
            const suffix = p.slice(common).join('');
            if (common && suffix && accepts(suffix)) {
                const build = n => n ? p.slice(0, n).join('') + '…' + suffix : suffix;
                return longest(common - 1, build, accepts);
            }
            const tail = n => p.slice(p.length - n).join('');
            const shortened = longest(p.length - 1, n => '…' + tail(n), accepts);
            return shortened === '…' ? tail(1) : shortened;
        });
        // Identical endings (or duplicate display names) still need distinct controls.
        const seen = new Set(), duplicates = new Set();
        for (const label of labels) {
            if (seen.has(label)) duplicates.add(label);
            seen.add(label);
        }
        return labels.map((label, i) => {
            if (!duplicates.has(label)) return label;
            const tag = ' #' + (i + 1);
            if (fits(label + tag, i)) return label + tag;
            const p = parts[i];
            return longest(p.length, n => '…' + p.slice(p.length - n).join('') + tag, text => fits(text, i));
        });
    }
    if (typeof module !== 'undefined') module.exports = trackLabels;
    else root.Vz2TrackLabels = trackLabels;
})(globalThis);
