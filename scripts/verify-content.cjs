/* node scripts/verify-content.cjs [path-to-playwright] [base-url] */
const { chromium } = require(process.argv[2] || 'playwright');
const assert = require('node:assert/strict');

const base = process.argv[3] || 'http://localhost:3000';
const localTruth = '¿Qué detalle guardarías de esta noche?';
const roomTruth = '¿Qué canción pondrías al volver a casa?';

/**
 * openEditor — Abre el catálogo desde Ajustes.
 * @param {import('playwright').Page} page Pantalla de la sesión.
 * @returns {Promise<import('playwright').Locator>} Diálogo de contenido.
 */
async function openEditor(page) {
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  await page.getByRole('button', { name: /Contenido del juego/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Contenido del juego' });
  await dialog.getByRole('combobox').waitFor();
  return dialog;
}

/**
 * addTruth — Guarda una verdad nueva en el nivel inicial.
 * @param {import('playwright').Locator} dialog Diálogo abierto.
 * @param {string} text Texto de la verdad de prueba.
 * @returns {Promise<void>}
 */
async function addTruth(dialog, text) {
  await dialog.getByRole('button', { name: 'Agregar', exact: true }).click();
  await dialog.getByLabel('Texto', { exact: true }).fill(text);
  await dialog.getByRole('button', { name: 'Aplicar al borrador' }).click();
  await dialog.getByRole('button', { name: 'Guardar contenido' }).click();
  await dialog.getByText('Contenido guardado.', { exact: true }).waitFor();
}

/**
 * join — Registra un participante en el vestíbulo.
 * @param {import('playwright').Page} page Pantalla de la sesión.
 * @param {string} name Alias del participante.
 * @returns {Promise<void>}
 */
async function join(page, name) {
  await page.getByPlaceholder('Ej. Diablo24').fill(name);
  await page.getByRole('button', { name: /Tomar asiento/ }).click();
  await page.waitForFunction(() => !!sessionStorage.getItem('playerId'));
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const errors = [];
    const host = await browser.newPage({ viewport: { width: 320, height: 500 }, reducedMotion: 'reduce' });
    const guest = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    for (const page of [host, guest]) {
      page.setDefaultTimeout(20000);
      page.on('pageerror', error => errors.push(error.message));
    }

    await host.goto(base + '/offline');
    const localEditor = await openEditor(host);
    assert.equal(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await addTruth(localEditor, localTruth);
    await localEditor.getByRole('combobox').selectOption('abilities');
    await localEditor.getByRole('list', { name: 'Comodines' }).getByRole('button').first().click();
    await localEditor.getByLabel('Nombre', { exact: true }).fill('Comodín de prueba');
    await localEditor.getByLabel('Disponible en el juego').uncheck();
    await localEditor.getByRole('button', { name: 'Aplicar al borrador' }).click();
    await localEditor.getByRole('button', { name: 'Guardar contenido' }).click();
    await localEditor.getByText('Contenido guardado.', { exact: true }).waitFor();
    await host.reload();
    const reopened = await openEditor(host);
    await reopened.getByRole('combobox').selectOption('abilities');
    await reopened.getByLabel('Buscar en esta sección').fill('comodin de prueba');
    await reopened.getByRole('button', { name: /Comodín de prueba.*Desactivada/ }).waitFor();
    await reopened.getByRole('button', { name: 'Restaurar sección' }).click();
    await reopened.getByRole('button', { name: 'Guardar contenido' }).click();
    await reopened.getByText('Contenido guardado.', { exact: true }).waitFor();
    await reopened.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await host.getByPlaceholder('Jugador 1', { exact: true }).fill('Alex');
    await host.getByPlaceholder('Jugador 2', { exact: true }).fill('Cris');
    await host.evaluate(() => { Math.random = () => 0.9999; });
    await host.getByRole('button', { name: 'Comenzar con 2' }).click();
    await host.getByRole('button', { name: 'Verdad', exact: true }).click();
    await host.locator('.playcard-truth').filter({ hasText: localTruth }).waitFor();
    console.log('PASS: editor a 320 px, búsqueda, edición, desactivación, restauración y carta propia tras recargar');

    await host.goto(base);
    await host.getByRole('button', { name: 'Crear sala', exact: true }).click();
    await host.waitForURL(/\/lobby\//);
    const lobby = host.url();
    const roomId = new URL(lobby).pathname.split('/').at(-1);
    const api = base + '/api/game/' + roomId;
    await join(host, 'Alex');
    await guest.goto(lobby);
    await join(guest, 'Cris');
    const initial = await (await guest.request.get(api)).json();
    assert.equal(initial.contentConfig.truth1.added[0].text, localTruth);
    const hostId = initial.players.find(player => player.isHost).id;
    const unauthorized = await guest.request.post(api, { data: { action: 'configureContent', playerId: hostId, config: {}, revision: 0 } });
    assert.equal(unauthorized.status(), 403);
    const roomEditor = await openEditor(host);
    await addTruth(roomEditor, roomTruth);
    const changed = await (await guest.request.get(api)).json();
    assert.equal(changed.contentRevision, 1);
    assert.equal(changed.contentConfig.truth1.added.at(-1).text, roomTruth);
    const stale = await host.request.post(api, { data: { action: 'configureContent', playerId: hostId, config: {}, revision: 0 } });
    assert.equal(stale.status(), 409);
    await roomEditor.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await guest.getByRole('button', { name: 'Ajustes', exact: true }).click();
    await guest.getByText('El anfitrión configura el contenido de esta sala.').waitFor();
    await guest.getByRole('button', { name: 'Cerrar', exact: true }).click();

    await host.getByRole('button', { name: 'Comenzar la noche' }).click();
    await host.waitForURL(/\/game\//);
    await guest.waitForURL(/\/game\//);
    await host.getByRole('button', { name: /Sortear primer turno/ }).click();
    for (const page of [host, guest]) await page.evaluate(() => { Math.random = () => 0.9999; });
    const playing = await (await host.request.get(api)).json();
    const current = playing.currentTurnPlayerId === hostId ? host : guest;
    await current.getByRole('button', { name: 'Verdad', exact: true }).click();
    await Promise.all([host, guest].map(page => page.locator('.playcard-truth').filter({ hasText: roomTruth }).waitFor()));
    assert.deepEqual(errors, []);
    console.log('PASS: catálogo inicial, guardado por anfitrión, permiso de invitado, revisiones y carta sincronizada');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
