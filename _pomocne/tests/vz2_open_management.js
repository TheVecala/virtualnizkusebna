module.exports = async function openManagement(card) {
    const trigger = card.locator('.recording-menu-toggle:visible, .recording-strip [aria-controls]:visible');
    await trigger.first().click();
    const manage = card.getByRole('button',{name:'Soubory a správa',exact:true});
    if (await manage.isVisible()) await manage.click();
};
