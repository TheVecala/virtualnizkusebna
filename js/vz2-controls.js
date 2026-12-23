// Context visibility belongs to the caller. A denied action stays in the layout.
window.Vz2Controls = {
    permit(button, allowed) {
        button.disabled = !allowed;
        button.classList.toggle('permission-locked', !allowed);
        return button;
    },
    locked(label, className = '') {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = className;
        button.textContent = label;
        return this.permit(button, false);
    }
};

// Keep the query when closing, including inside modal dialogs.
document.addEventListener('toggle', event => {
    const finder = event.target;
    if (finder.matches?.('details.search-disclosure[open]')) finder.querySelector('input')?.focus();
}, true);
document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const finder = event.target.closest?.('details.search-disclosure[open]');
    if (!finder) return;
    event.preventDefault();
    event.stopPropagation();
    finder.open = false;
    finder.querySelector('summary').focus();
}, true);
