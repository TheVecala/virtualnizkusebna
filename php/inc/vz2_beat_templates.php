<?php
declare(strict_types=1);
require_once __DIR__.'/vz2_song_map.php';

function vz2_beat_template_access(): void {
    vz2_permission('edit_text');
    if (!vz2_song_map_writes_v3()) throw new Vz2Error('Šablony V2 nejsou v tomto prostředí povolené.', 403);
}

function vz2_beat_template_decode($body): stdClass {
    if (!is_string($body) || strlen($body) > 65536) throw new Vz2Error('Šablona může mít nejvýše 64 KiB.');
    $template = json_decode($body, false, 8, JSON_THROW_ON_ERROR);
    vz2_song_map_keys($template, ['version','rows']);
    if ($template->version !== 1 || !is_array($template->rows) || !$template->rows
        || vz2_song_map_key_count($body) !== 2 + 2 * count($template->rows)) {
        throw new Vz2Error('Neplatná verze nebo řádky šablony.');
    }
    foreach ($template->rows as $row) {
        vz2_song_map_keys($row, ['instrument','label']);
        vz2_song_map_instrument($row);
    }
    return $template;
}

function vz2_beat_template_info(array $row): array {
    return ['id'=>(int)$row['id'], 'name'=>$row['name'], 'revision'=>(int)$row['revision'],
        'can_update'=>auth_is_admin() || vz2_actor() === (int)$row['created_by']];
}

function vz2_beat_templates_read(mysqli $db, array $in): array {
    vz2_beat_template_access();
    if (!isset($in['id'])) {
        $rows = vz2_rows($db, 'SELECT id,name,revision,created_by FROM vz2_beat_templates ORDER BY name,id');
        return ['templates'=>array_map('vz2_beat_template_info', $rows)];
    }
    $row = vz2_one($db, 'SELECT * FROM vz2_beat_templates WHERE id=?', [vz2_id($in['id'])]);
    return ['template'=>vz2_beat_template_info($row) + ['rows'=>vz2_beat_template_decode($row['body'])->rows]];
}

function vz2_beat_template_write(array $in): array {
    return vz2_write(function(mysqli $db) use ($in): array {
        vz2_beat_template_access();
        $name = vz2_text($in['name'] ?? null);
        if (preg_match('/[\x00-\x1f\x7f]/', $name)) throw new Vz2Error('Neplatný název šablony.');
        $body = vz2_song_map_json(vz2_beat_template_decode($in['body'] ?? null));
        $actor = vz2_actor();
        $id = isset($in['id']) ? vz2_id($in['id']) : null;
        if ($id !== null) {
            $old = vz2_one($db, 'SELECT name,created_by,revision,body FROM vz2_beat_templates WHERE id=? FOR UPDATE', [$id]);
            vz2_permission('edit_text', (int)$old['created_by']);
            // Never replace an unsupported or damaged template via a stale client.
            vz2_beat_template_decode($old['body']);
            if ((int)$old['revision'] !== vz2_id($in['revision'] ?? null)) {
                throw new Vz2Error('Šablona se mezitím změnila. Zavřete a znovu otevřete nabídku Šablony.', 409);
            }
        } elseif (($in['revision'] ?? null) !== 0) {
            throw new Vz2Error('Nová šablona vyžaduje výchozí revizi 0.');
        }
        try {
            if ($id === null) {
                vz2_query($db, 'INSERT INTO vz2_beat_templates(name,body,created_by,updated_by,created_at,updated_at)
                    VALUES (?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())', [$name,$body,$actor,$actor]);
                $id = (int)$db->insert_id;
                $action = 'beat_template.created';
            } else {
                vz2_query($db, 'UPDATE vz2_beat_templates SET name=?,body=?,revision=revision+1,updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=?',
                    [$name,$body,$actor,$id]);
                $action = 'beat_template.updated';
            }
        } catch (mysqli_sql_exception $e) {
            if ($e->getCode() === 1062) throw new Vz2Error('Kapelní šablona s tímto názvem už existuje.', 409);
            throw $e;
        }
        vz2_log($db, $action, 'beat_template', $id, $name, 'Verze '.($in['revision'] + 1), changes:isset($old)?vz2_changes($old,['name'=>$name,'body'=>$body]):null);
        return vz2_beat_templates_read($db, ['id'=>$id]);
    });
}
