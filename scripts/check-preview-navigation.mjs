// Run against the local preview with Chrome installed. No collection records are written.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const chrome = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const profile = await mkdtemp(join(tmpdir(), 'pocketalbum-browser-'));
const child = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true });
let socket;
try {
  const port = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Chrome startup timed out')), 15000);
    child.stderr.on('data', chunk => {
      const match = String(chunk).match(/DevTools listening on ws:\/\/[^:]+:(\d+)/);
      if (match) { clearTimeout(timeout); resolve(Number(match[1])); }
    });
    child.on('error', reject);
    child.on('exit', code => { clearTimeout(timeout); reject(new Error('Chrome exited: ' + code)); });
  });
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  socket = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0;
  const pending = new Map();
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    const request = pending.get(message.id);
    if (request) {
      pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const next = ++id;
    pending.set(next, { resolve, reject });
    socket.send(JSON.stringify({ id: next, method, params }));
  });
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };
  const waitFor = async (expression, description) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await evaluate(expression)) return;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('Timed out waiting for ' + description + '\n' + await evaluate('document.body.innerText.slice(0, 1800)'));
  };
  const findButton = text => '[...document.querySelectorAll("button")].find(b => b.textContent.trim().replace(/\\s+/g," ") === ' + JSON.stringify(text) + ')';
  const click = async text => {
    const button = findButton(text);
    await waitFor('Boolean(' + button + ')', 'button ' + text);
    await evaluate('(' + button + ').click()');
  };
  const route = () => evaluate('history.state?.pocketAlbumRoute');
  const waitRoute = (page, category) => waitFor('history.state?.pocketAlbumRoute?.page === ' + JSON.stringify(page)
    + ' && history.state?.pocketAlbumRoute?.category === ' + JSON.stringify(category), page + ' ' + category);
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 639, height: 541, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: process.env.POCKETALBUM_URL || 'http://127.0.0.1:3000/' });
  await waitFor('Boolean(' + findButton('Commemoratives') + ')', 'collection categories');
  await click('Commemoratives');
  await waitRoute('catalog', 'commemoratives');
  await waitFor('Boolean(document.querySelector(".series-banner, .series-study"))', 'commemorative series');
  const names = () => evaluate('[...document.querySelectorAll(".series-banner .issue-title, .series-study .issue-title")].map(x => x.textContent.trim())');
  const before = await names();
  assert.ok(before.length > 0);
  const checkCategoryView = async (dark, hasToggle) => {
    await waitFor('Boolean(document.querySelector(".catalog-page"))', 'catalog panel');
    assert.equal(await evaluate('Boolean(document.querySelector("[aria-label=\\"Coin photo view\\"]"))'), hasToggle);
    assert.equal(await evaluate('getComputedStyle(document.querySelector(".catalog-page")).backgroundColor === "rgb(0, 0, 0)"'), dark);
  };
  await checkCategoryView(false, false);
  await evaluate('document.querySelector(".series-banner, .series-study").click()');
  await waitRoute('album', 'commemoratives');
  await waitFor('Boolean(document.body.innerText.includes("Official album") || document.body.innerText.includes("OFFICIAL ALBUM"))', 'dated album');
  await click('Commemoratives');
  await waitRoute('catalog', 'commemoratives');
  await waitFor('Boolean(' + findButton('Coins') + ')', 'category controls');
  await click('Coins');
  await waitRoute('catalog', 'coins');
  await checkCategoryView(false, true);
  await evaluate('document.querySelector("[aria-label=\\"Coin photo view\\"]").click()');
  await checkCategoryView(true, true);
  await click('Commemoratives');
  await waitRoute('catalog', 'commemoratives');
  await waitFor('Boolean(document.querySelector(".series-banner"))', 'commemorative banners');
  await checkCategoryView(true, false);
  assert.deepEqual(await names(), before, 'Commemorative banners must stay grouped and unchanged');
  await send('Page.reload');
  await waitFor('Boolean(document.querySelector(".series-banner"))', 'persisted commemorative banners');
  await checkCategoryView(true, false);
  assert.deepEqual(await names(), before);
  await click('Coins');
  await waitRoute('catalog', 'coins');
  await checkCategoryView(true, true);
  await waitFor('Boolean(document.querySelector(".series-banner, .series-study"))', 'coin series');
  await evaluate('document.querySelector(".series-banner, .series-study").click()');
  await waitRoute('album', 'coins');
  await waitFor('Boolean(document.querySelector("button[aria-label^=Add]"))', 'date slots');
  assert.equal((await route()).page, 'album');
  await evaluate('document.querySelector("button[aria-label^=Add]").click()');
  await waitRoute('add', 'coins');
  await waitFor('Boolean(' + findButton('Back to album') + ')', 'coin editor');
  await waitFor('[...document.querySelectorAll("img[alt^=Reference]")].filter(i => i.complete && i.naturalWidth > 0).length === 2',
    'loaded obverse and reverse reference photos');
  await click('Back to album');
  await waitRoute('album', 'coins');
  await click('Varieties + Errors');
  await waitFor('Boolean(document.querySelector("button[aria-label^=Add]"))', 'variety date slots');
  await evaluate('document.querySelector("button[aria-label^=Add]").click()');
  await waitFor('Boolean(document.querySelector("dialog.date-choice[open]"))', 'variety or error choice');
  await click('Error');
  await waitRoute('add', 'coins');
  await waitFor('Boolean(' + findButton('Back to album') + ')', 'error editor');
  await evaluate('history.back()');
  await waitRoute('album', 'coins');
  await evaluate('history.back()');
  await waitRoute('catalog', 'coins');
  await click('Colonials');
  await waitRoute('catalog', 'colonials');
  await checkCategoryView(true, false);
  await click('Add Colonials Piece');
  await waitFor('Boolean(document.querySelector("[aria-label=\\"Colonial piece editor\\"]"))', 'colonial editor');
  await evaluate('(() => { const s = document.querySelector("[aria-label=\\"Colonial piece editor\\"] select"); '
    + 's.value = "Other"; s.dispatchEvent(new Event("change", {bubbles:true})); })()');
  await waitFor('Boolean(document.querySelector("[aria-label=\\"Custom subcategory\\"]"))', 'custom subcategory');
  const bounds = await evaluate('(() => { const d = document.querySelector("[aria-label=\\"Colonial piece editor\\"]"); '
    + 'const r = d.getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; })()');
  assert.ok(bounds[0] >= 0 && bounds[1] <= bounds[2], 'Colonial dialog must fit the viewport');
  await evaluate('history.back()');
  await waitFor('!document.querySelector("[aria-label=\\"Colonial piece editor\\"]")', 'browser Back from colonial editor');
  await evaluate('history.forward()');
  await waitFor('Boolean(document.querySelector("[aria-label=\\"Colonial piece editor\\"]"))', 'browser Forward to colonial editor');
  await evaluate('document.querySelector("[aria-label=\\"Close colonial editor\\"]").click()');
  await waitFor('!document.querySelector("[aria-label=\\"Colonial piece editor\\"]")', 'closed colonial editor');
  await click('Bullion');
  await waitRoute('catalog', 'bullion');
  await checkCategoryView(true, false);
  await click('Add Bullion / Bar');
  await waitFor('history.state?.pocketAlbumRoute?.inventory?.type === "add"', 'bullion editor');
  await evaluate('history.back()');
  await waitFor('!history.state?.pocketAlbumRoute?.inventory', 'browser Back from bullion editor');
  await click('Coins');
  await waitRoute('catalog', 'coins');
  await checkCategoryView(true, true);
  await evaluate('document.querySelector("[aria-label=\\"Coin photo view\\"]").click()');
  await checkCategoryView(false, true);
  const wheat = '[...document.querySelectorAll(".series-banner, .series-study")].find(b => b.textContent.includes("Lincoln") && (b.textContent.includes("1909") || b.textContent.includes("Wheat")))';
  await waitFor('Boolean(' + wheat + ')', 'Lincoln Wheat Cent series');
  await evaluate('(' + wheat + ').click()');
  await waitRoute('album', 'coins');
  await waitFor('Boolean(document.querySelector(".special-slot"))', 'Lincoln dated slots');
  await click('Switch to Proof');
  await waitFor('[...document.querySelectorAll(".special-slot strong")].some(x => x.textContent.includes("Proof"))', 'proof date slots');
  assert.equal(await evaluate('(' + findButton('Change to Circulation') + ').getAttribute("aria-pressed")'), 'true');
  await click('Change to Circulation');
  await waitFor('[...document.querySelectorAll(".special-slot strong")].some(x => !x.textContent.includes("Proof"))', 'circulation date slots');
  const vdb = '[...document.querySelectorAll(".special-slot")].find(b => b.textContent.includes("1909 VDB"))';
  let checkedVdb = false;
  if (await evaluate('Boolean(' + vdb + ')')) {
    await evaluate('(' + vdb + ').click()');
    await waitFor('Boolean(document.querySelector("dialog[open]"))', 'coin or stack details');
    if (await evaluate('Boolean(document.querySelector(".stack-row"))')) {
      await evaluate('document.querySelector(".stack-row").click()');
    }
    await waitFor('Boolean(document.querySelector(".specimen-dialog[open]"))', 'individual coin details');
    await click('Edit');
    await waitFor('Boolean(' + findButton('Back to coin details') + ')', 'coin edit');
    await click('Back to coin details');
    await waitFor('Boolean(document.querySelector(".specimen-dialog[open]"))', 'return to same coin details');
    checkedVdb = true;
    await evaluate('document.querySelector("[aria-label=\\"Close details\\"]").click()');
    await waitFor('!document.querySelector(".specimen-dialog[open]")', 'close coin details');
    if (await evaluate('Boolean(document.querySelector(".coin-stack-dialog[open]"))')) {
      await evaluate('document.querySelector("[aria-label=\\"Close stack\\"]").click()');
    }
  }
  await evaluate('history.back()');
  await waitRoute('catalog', 'coins');
  await click('Chat');
  await waitFor('Boolean(document.querySelector(".chat-sidebar")) && !document.querySelector(".conversation")', 'conversation list on entry');
  const groupWithHost = '[...document.querySelectorAll(".chat-sidebar button")].find(b => b.textContent.includes("Host @"))';
  await waitFor('Boolean(' + groupWithHost + ')', 'group host label');
  const groupImageWidth = await evaluate('(' + groupWithHost + ').firstElementChild.getBoundingClientRect().width');
  assert.ok(groupImageWidth >= 70, 'Group image should be enlarged');
  await evaluate('[...document.querySelectorAll(".chat-sidebar button")].find(b => b.textContent.includes("Universal Chat")).click()');
  await waitFor('Boolean(document.querySelector("[aria-label=\\"Back to channels\\"]"))', 'chat back arrow');
  await waitFor('Boolean(document.querySelector(".conversation .chat-avatar"))', 'another collector in universal chat');
  await evaluate('document.querySelector(".conversation .chat-avatar").click()');
  await waitFor('Boolean(' + findButton('Return to Last Screen') + ')', 'collector profile');
  await click('Return to Last Screen');
  await waitFor('Boolean(document.querySelector(".conversation[aria-label=\\"Universal Chat\\"]"))', 'return to universal chat');
  await evaluate('document.querySelector("[aria-label=\\"Back to channels\\"]").click()');
  await waitFor('Boolean(document.querySelector(".chat-sidebar")) && !document.querySelector(".conversation")', 'return to conversation list');
  await evaluate('[...document.querySelectorAll(".chat-sidebar button")].find(b => b.textContent.includes("Universal Chat")).click()');
  await waitFor('Boolean(document.querySelector(".conversation"))', 'selected chat');
  await click('Chat');
  await waitFor('Boolean(document.querySelector(".chat-sidebar")) && !document.querySelector(".conversation")', 'bottom Chat resets to list');
  await evaluate('document.querySelector("[aria-label^=\\"Profile and friends\\"]").click()');
  await waitFor('Boolean(document.querySelector(".profile-sheet[open] .badge-case"))', 'profile badge case');
  assert.ok(await evaluate('document.querySelector(".badge-case").textContent.includes("First Coin")'));
  await evaluate('document.querySelector("[aria-label=\\"Close profile\\"]").click()');
  await send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 800, deviceScaleFactor: 1, mobile: false });
  await click('Chat');
  await waitFor('Boolean(document.querySelector(".chat-sidebar")) && !document.querySelector(".conversation")', 'desktop conversation list');
  const listWidths = await evaluate('(() => { const e = document.querySelector(".chat-sidebar").parentElement; '
    + 'return [e.getBoundingClientRect().width, e.parentElement.getBoundingClientRect().width]; })()');
  assert.ok(listWidths[0] >= listWidths[1] - 2, 'Conversation list should fill the chat panel');
  await evaluate('[...document.querySelectorAll(".chat-sidebar button")].find(b => b.textContent.includes("Universal Chat")).click()');
  await waitFor('Boolean(document.querySelector(".conversation"))', 'desktop selected chat');
  await evaluate('document.querySelector("[aria-label=\\"Back to channels\\"]").click()');
  await waitFor('!document.querySelector(".conversation")', 'desktop return to list');
  await click('Leaders');
  await click('Graded');
  await waitFor('Boolean(' + findButton('Graded') + ' && (' + findButton('Graded') + ').getAttribute("aria-pressed") === "true")'
    + ' && document.body.innerText.includes("Ranked by graded coin count")', 'graded leaderboard selection');
  const ownView = '[...document.querySelectorAll("button[aria-label^=View]")].find(b => b.closest(".rounded-2xl")?.textContent.includes("YOU"))';
  await waitFor('Boolean(' + ownView + ')', 'own leaderboard profile');
  await evaluate('(' + ownView + ').click()');
  await waitFor('Boolean(' + findButton('Return to Last Screen') + ')', 'return action on own collection');
  await click('Return to Last Screen');
  await waitFor('!(' + findButton('Return to Last Screen') + ') && (' + findButton('Graded') + ')?.getBoundingClientRect().width > 0'
    + ' && (' + findButton('Graded') + ').getAttribute("aria-pressed") === "true"', 'return to graded rankings');
  const otherView = '[...document.querySelectorAll("button[aria-label^=View]")].find(b => !b.closest(".rounded-2xl")?.textContent.includes("YOU"))';
  if (await evaluate('Boolean(' + otherView + ')')) {
    await evaluate('(' + otherView + ').click()');
    await waitFor('Boolean(' + findButton('Return to Last Screen') + ')', 'return action on another collection');
    await click('Return to Last Screen');
    await waitFor('!(' + findButton('Return to Last Screen') + ') && (' + findButton('Graded') + ')?.getAttribute("aria-pressed") === "true"', 'return from another collection');
  }
  await click('Coins');
  await waitFor('document.body.innerText.includes("Ranked by coin count")', 'coin count leaderboard selection');
  await click('Chat');
  await waitFor('Boolean(document.querySelector(".chat-sidebar"))', 'chat list for photo composer');
  await evaluate('[...document.querySelectorAll(".chat-sidebar button")].find(b => b.textContent.includes("Universal Chat")).click()');
  await waitFor('Boolean(document.querySelector("[title=\\"Attach Photo or Image URL\\"]"))', 'photo composer');
  await evaluate('document.querySelector("[title=\\"Attach Photo or Image URL\\"]").click()');
  await waitFor('Boolean(document.querySelector("input[type=url]"))', 'photo URL input');
  await evaluate('(() => { const e = document.querySelector("input[type=url]"); '
    + 'Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, location.origin + "/icon.svg"); '
    + 'e.dispatchEvent(new Event("input", {bubbles:true})); })()');
  await click('Use Image URL');
  await waitFor('Boolean(document.querySelector("input[placeholder^=\\"Add a message to your photo\\"]"))', 'photo caption field');
  assert.equal(await evaluate('document.activeElement.getAttribute("placeholder")'), 'Add a message to your photo…');
  await evaluate('document.querySelector("[title=\\"Remove photo\\"]").click()');
  console.log('Preview navigation passed at 639 × 541. Chat list, back arrow, badge display, categories, albums and editors verified.'
    + (checkedVdb ? ' 1909 VDB detail/edit navigation verified.' : ' 1909 VDB slot was not available on the first page.'));
} finally {
  socket?.close();
  child.kill();
  await new Promise(resolve => child.exitCode !== null ? resolve() : child.once('exit', resolve));
  await rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 }).catch(() => {});
}
