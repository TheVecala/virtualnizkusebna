    <div id="file-settings-controls" class="file-settings-controls">
        <label for="file-filter">Typ souboru</label>
        <select id="file-filter">
            <option value="all">Vše</option>
            <option value="audio">Nahrávky</option>
            <option value="text">Texty</option>
            <option value="image">Obrázky</option>
            <option value="pdf">PDF</option>
            <option value="other">Ostatní</option>
        </select>
        <label for="file-availability">Dostupnost</label>
        <select id="file-availability">
            <option value="all">Vše</option>
            <option value="offline">V zařízení</option>
            <option value="web">Pouze na webu</option>
        </select>
        <div class="file-folder-actions" role="group" aria-label="Složky">
            <button type="button" data-fold="expand">Rozbalit vše</button>
            <button type="button" data-fold="collapse">Sbalit vše</button>
            <button type="button" data-fold="subfolders">Sbalit podsložky</button>
        </div>
        <p id="file-count" aria-live="polite"></p>
    </div>
