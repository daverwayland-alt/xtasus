/* node scripts/verify-night.cjs [path-to-playwright-package]
   Requires Chrome and the app running on localhost:3000. */
const { chromium } = require(process.argv[2] || 'playwright');
const assert = require('node:assert/strict');

const baseUrl = process.env.XTASIS_QA_URL || 'http://localhost:3000';
const sequence = ['Verdad', 'Verdad', 'Reto', 'Verdad', 'Verdad', 'Verdad'];
/**
 * forcedDialog — Localiza el diálogo de reto obligatorio por su nombre accesible.
 * @param {import('playwright').Page} page Pantalla de un participante.
 * @returns {import('playwright').Locator} Selector del diálogo.
 */
const forcedDialog = page => page.getByRole('dialog', { name: 'Reto obligatorio' });
/**
 * drawButton — Localiza el botón para extraer el tipo de carta solicitado.
 * @param {import('playwright').Page} page Pantalla de un participante.
 * @param {string} type Verdad o reto.
 * @returns {import('playwright').Locator} Selector del control de extracción.
 */
const drawButton = (page, type) => page.getByRole('button', { name: type, exact: true });
/**
 * voteYes — Aprueba la carta en la votación activa.
 * @param {import('playwright').Page} page Pantalla desde la cual se emite el voto.
 * @returns {Promise<void>} Finaliza al pulsar el botón de aprobación.
 */
const voteYes = page => page.getByRole('button', { name: /👍 Sí/ }).click();

/**
 * assertNoOverflow — Comprueba que la página cabe en el ancho disponible.
 * @param {import('playwright').Page} page Pantalla que se va a inspeccionar.
 * @returns {Promise<void>} Finaliza si no hay desbordamiento o falla con las medidas.
 */
async function assertNoOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (overflow > 0) {
    const elements = await page.evaluate(() => [...document.querySelectorAll('body *')]
      .filter(element => element.getBoundingClientRect().right > innerWidth + 1)
      .slice(0, 12).map(element => [element.tagName, element.className, element.getBoundingClientRect().right]));
    assert.fail(JSON.stringify({ overflow, elements }));
  }
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const errors = [];
    /**
     * openPage — Inicia una pantalla aislada para un participante de prueba.
     * @param {number} width Ancho del área visible en píxeles.
     * @param {number} height Alto del área visible en píxeles.
     * @returns {Promise<import('playwright').Page>} Página configurada para verificar el juego.
     */
    async function openPage(width, height) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => errors.push(error.message));
      return page;
    }

    const local = await openPage(320, 500);
    await local.goto(baseUrl + '/lounge');
    await local.waitForURL(baseUrl + '/');
    await local.getByRole('heading', { name: 'Verdad o reto' }).waitFor();
    assert.match(await local.locator('meta[name="robots"]').getAttribute('content'), /noindex/);
    await assertNoOverflow(local);
    await local.getByRole('link', { name: 'Jugar en esta pantalla' }).click();
    await local.getByPlaceholder('Jugador 1', { exact: true }).pressSequentially('Alex');
    await local.getByPlaceholder('Jugador 2', { exact: true }).pressSequentially('Cris');
    await local.evaluate(() => { Math.random = () => 0.72; });
    await local.getByRole('button', { name: 'Comenzar con 2' }).click();

    for (const type of sequence) {
      await drawButton(local, type).click();
      await local.getByRole('button', { name: /Cumplí/ }).click();
      await voteYes(local);
    }

    const localDialog = forcedDialog(local);
    await localDialog.waitFor();
    assert.equal(await localDialog.count(), 1);
    assert.match(await localDialog.innerText(), /Tres verdades seguidas/);
    await assertNoOverflow(local);
    await local.keyboard.press('Escape');
    assert.equal(await localDialog.isVisible(), true);
    await localDialog.getByRole('button').first().click();
    await localDialog.waitFor({ state: 'hidden' });
    await local.locator('.playcard-dare').waitFor();
    console.log('PASS: racha reiniciada por reto y un solo modal en pantalla compartida a 320px');

    const host = await openPage(1440, 900);
    const guest = await openPage(390, 844);
    await host.goto(baseUrl);
    await assertNoOverflow(host);
    await host.getByRole('button', { name: 'Crear sala' }).click();
    await host.waitForURL(/\/lobby\//);
    const roomId = new URL(host.url()).pathname.split('/').at(-1);
    await host.getByPlaceholder('Ej. Diablo24').fill('Alex');
    await host.getByRole('button', { name: /Tomar asiento/ }).click();
    await guest.goto(baseUrl);
    await guest.getByRole('button', { name: 'Tengo un código' }).click();
    await guest.getByLabel('Código de sala').fill(roomId.toLowerCase());
    await guest.getByRole('button', { name: 'Entrar', exact: true }).click();
    await guest.waitForURL(/\/lobby\//);
    await guest.getByPlaceholder('Ej. Diablo24').fill('Cris');
    await guest.getByRole('button', { name: /Tomar asiento/ }).click();
    await host.getByRole('button', { name: 'Comenzar la noche' }).click();
    await host.waitForURL(/\/game\//);
    await guest.waitForURL(/\/game\//);
    await host.getByRole('button', { name: /Sortear primer turno/ }).click();
    for (const participant of [host, guest]) await participant.evaluate(() => { Math.random = () => 0.72; });
    /**
     * room — Consulta la instantánea de la sala bajo prueba.
     *
     * Sin parámetros.
     * @returns {Promise<object>} Estado serializado de la sala activa.
     */
    const room = async () => (await host.request.get(baseUrl + '/api/game/' + roomId)).json();
    const hostId = await host.evaluate(() => sessionStorage.getItem('playerId'));
    /**
     * currentPages — Ordena las pantallas de acuerdo con el participante en turno.
     *
     * Sin parámetros.
     * @returns {Promise<import('playwright').Page[]>} Pantalla activa seguida de la que observa.
     */
    const currentPages = async () => (await room()).currentTurnPlayerId === hostId ? [host, guest] : [guest, host];

    for (const [index, type] of sequence.entries()) {
      const [active] = await currentPages();
      await drawButton(active, type).click();
      await active.getByRole('button', { name: /Cumplí/ }).click();
      await active.waitForFunction(async ({ roomId, index }) => {
        const response = await fetch('/api/game/' + roomId, { cache: 'no-store' });
        const state = await response.json();
        return state.turnCount >= index + 1 && !state.voteState && !state.currentCard;
      }, { roomId, index }, { polling: 200 });
      const expectedCount = [1, 2, 0, 1, 2, 0][index];
      const state = await room();
      assert.equal(state.questionCount, expectedCount);
    }

    const [active, waiting] = await currentPages();
    const activeDialog = forcedDialog(active);
    const waitingDialog = forcedDialog(waiting);
    await activeDialog.waitFor();
    await waitingDialog.waitFor();
    assert.equal(await activeDialog.count(), 1);
    assert.equal(await waitingDialog.count(), 1);
    assert.equal(await waitingDialog.getByRole('button').first().isDisabled(), true);
    await activeDialog.getByRole('button').first().click();
    await activeDialog.waitFor({ state: 'hidden' });
    await waitingDialog.waitFor({ state: 'hidden' });
    await active.locator('.playcard-dare').waitFor();
    await waiting.locator('.playcard-dare').waitFor();
    assert.equal((await room()).forcedDarePending, false);
    assert.deepEqual(errors, []);
    console.log('PASS: invitación por código, una sola selección y reto sincronizado entre dos dispositivos');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
