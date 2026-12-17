/* XTASIS_QA_EMAIL=... XTASIS_QA_PASSWORD=... node scripts/verify-content.cjs [playwright-path] [base-url] */
const { chromium } = require(process.argv[2] || 'playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const base = process.argv[3] || 'http://localhost:3000';
const email = process.env.XTASIS_QA_EMAIL;
const password = process.env.XTASIS_QA_PASSWORD;
const marker = randomUUID().slice(0, 8);
const truth = '¿Qué detalle guardarías de esta noche? ' + marker;
const dare = 'Inventa un saludo para la mesa. ' + marker;
const catalog = base + '/api/catalog';

async function openEditor(page) {
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  await page.getByRole('button', { name: /Contenido del juego/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Contenido del juego' });
  const emailField = dialog.getByLabel('Correo', { exact: true });
  const sections = dialog.getByRole('combobox');
  await emailField.or(sections).waitFor();
  if (await emailField.isVisible()) {
    await emailField.fill(email);
    await dialog.getByLabel('Contraseña', { exact: true }).fill(password);
    await dialog.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
    await sections.waitFor();
    console.log('PASS: Neon Auth inició sesión desde el editor.');
  }
  return dialog;
}

async function add(dialog, section, value) {
  await dialog.getByRole('combobox').selectOption(section);
  await dialog.getByRole('button', { name: 'Agregar', exact: true }).click();
  await dialog.getByLabel('Texto', { exact: true }).fill(value);
  await dialog.getByRole('button', { name: 'Aplicar al borrador' }).click();
  await dialog.getByRole('button', { name: 'Guardar contenido' }).click();
  await dialog.getByText('Contenido guardado.', { exact: true }).waitFor();
}

async function hasCard(request, url, section, text) {
  const { contentConfig } = await (await request.get(url)).json();
  assert.ok(contentConfig?.[section]?.added?.some(card => card.text === text));
}

async function removeFixtures(request) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { contentConfig, contentRevision } = await (await request.get(catalog)).json();
    const { base, ...config } = contentConfig;
    void base;
    let changed = false;
    for (const [section, text] of [['truth1', truth], ['dare1', dare]]) {
      const added = config[section]?.added;
      if (!added?.some(card => card.text === text)) continue;
      config[section].added = added.filter(card => card.text !== text);
      changed = true;
    }
    if (!changed) return;
    const result = await request.put(catalog, { data: { config, revision: contentRevision } });
    if (result.ok()) return;
    assert.equal(result.status(), 409);
  }
  throw new Error('No se pudieron retirar las entradas de prueba.');
}

(async () => {
  assert.ok(email && password, 'Define XTASIS_QA_EMAIL y XTASIS_QA_PASSWORD para la cuenta de prueba.');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const host = await browser.newPage({ viewport: { width: 320, height: 580 }, reducedMotion: 'reduce' });
  const guest = await browser.newPage();
  try {
    host.setDefaultTimeout(20000);
    guest.setDefaultTimeout(20000);
    const peerRoom = await (await guest.request.post(base + '/api/game', { data: { mode: 'basta' } })).json();
    assert.ok(peerRoom.id);
    await host.goto(base + '/offline');
    const local = await openEditor(host);
    assert.equal(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await add(local, 'truth1', truth);
    await hasCard(guest.request, base + '/api/game/' + peerRoom.id, 'truth1', truth);
    await local.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await host.getByPlaceholder('Jugador 1', { exact: true }).fill('Alex');
    await host.getByPlaceholder('Jugador 2', { exact: true }).fill('Cris');
    await host.evaluate(() => { Math.random = () => 0.9999; });
    await host.getByRole('button', { name: 'Comenzar con 2' }).click();
    await host.getByRole('button', { name: 'Verdad', exact: true }).click();
    await host.locator('.playcard-truth').filter({ hasText: truth }).waitFor();
    console.log('PASS: una verdad personalizada se juega en pantalla compartida y llega a una sala de Basta existente.');

    const room = await (await host.request.post(base + '/api/game', { data: {} })).json();
    const api = base + '/api/game/' + room.id;
    await hasCard(guest.request, api, 'truth1', truth);
    await host.goto(base + '/lobby/' + room.id);
    await host.getByPlaceholder('Ej. Diablo24').fill('Alex');
    await host.getByRole('button', { name: /Tomar asiento/ }).click();
    await host.waitForFunction(() => !!sessionStorage.getItem('playerId'));
    const initial = await (await guest.request.get(api)).json();
    const hostId = initial.players.find(player => player.isHost).id;
    const rejected = await guest.request.post(api, { data: {
      action: 'configureContent', playerId: hostId, config: {}, revision: initial.contentRevision,
    } });
    assert.equal(rejected.status(), 403);

    const editor = await openEditor(host);
    await add(editor, 'dare1', dare);
    await hasCard(guest.request, base + '/api/game/' + peerRoom.id, 'dare1', dare);
    const stale = await host.request.post(api, { data: {
      action: 'configureContent', playerId: hostId, config: {}, revision: initial.contentRevision,
    } });
    assert.equal(stale.status(), 409);
    console.log('PASS: guardado del anfitrión, bloqueo del invitado y conflicto de revisión.');

    const [download] = await Promise.all([
      host.waitForEvent('download'),
      editor.getByRole('button', { name: 'Exportar catálogo guardado' }).click(),
    ]);
    assert.match(download.suggestedFilename(), /^xtasis-catalogo-\d+\.json$/);
    const path = await download.path();
    const backup = JSON.parse(require('node:fs').readFileSync(path, 'utf8'));
    assert.ok(backup.changes.dare1.added.some(card => card.text === dare));
    console.log('PASS: Neon Functions exportó el catálogo y Object Storage entregó el respaldo JSON.');
  } finally {
    try { await removeFixtures(host.request); }
    finally { await browser.close(); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
