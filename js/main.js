// Точка входа: связывает модули, кнопки и главный цикл отрисовки.
import { renderer, scene, camera, controls, stepView, resetView } from './scene.js';
import { S, G, uci } from './state.js';
import { settings } from './store.js';
import { applyTheme } from './theme.js';
import { syncPieces, stepAnims } from './pieces.js';
import { pulseHint } from './board.js';
import { initPointer } from './input.js';
import { initAR, startAR, endAR, replaceBoard, rescale, arFrame, arSupported, isAR } from './ar.js';
import * as game from './game.js';
import * as online from './online.js';
import { initMenu, showMenu, hideMenu, menuOpen } from './menu.js';
import { openReview, initReview } from './review.js';
import { hud } from './hud.js';
import { unlockAudio } from './sound.js';
import { lastRec, closeDialogs } from './ui/dialogs.js';
import { toast } from './ui/toast.js';
import { $ } from './ui/dom.js';

window.__boot = true;

applyTheme(settings.theme);
initPointer(game.onSquare, game.clearSel);
initAR({
  onSquare: game.onSquare,
  onChange: hud,
  onUnsupported: () => $('#arInfo').classList.add('on'),
  toast,
});
initMenu({ getHistoryLen: () => G.game.history().length });
initReview();

// ---- кнопки игрового экрана ----
$('#bMenu').onclick = () => showMenu('home');
$('#bAR').onclick = startAR;
$('#bExitAR').onclick = endAR;
$('#bPlace').onclick = replaceBoard;
$('#bSmaller').onclick = () => rescale(0.85);
$('#bBigger').onclick = () => rescale(1.18);
$('#bArInfoOk').onclick = () => $('#arInfo').classList.remove('on');
$('#bHint').onclick = game.hint;
$('#bUndo').onclick = game.undo;
$('#bFlip').onclick = game.flip;
$('#bResign').onclick = game.resignOrNew;
const reviewCurrent = () => openReview(G.game.history({ verbose: true }).map(uci), { mode: S.mode, my: S.my, level: S.level });
$('#bAnalyse').onclick = reviewCurrent;
$('#bResReview').onclick = () => (lastRec && lastRec.m.length ? openReview(lastRec.m, lastRec) : reviewCurrent());
$('#bResAgain').onclick = game.rematch;
$('#bResClose').onclick = closeDialogs;

// ---- главный цикл ----
renderer.setAnimationLoop((t, frame) => {
  arFrame(frame);
  if (!isAR()) controls.update();
  stepView();
  stepAnims(performance.now());
  pulseHint(S.review ? null : S.hint, t);
  game.tick();
  renderer.render(scene, camera);
});

// часы не идут, пока вкладка свёрнута (кроме игры по сети)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) game.pauseClock(true);
  else if (!menuOpen()) game.pauseClock(false);
});
addEventListener('pointerdown', unlockAudio, { once: true });

// ---- старт ----
syncPieces(G.game);
game.orient(true);
resetView();
game.repaint();
hud();
$('#loadMsg').hidden = true;
showMenu('home');
arSupported().then(ok => { if (!ok) $('#bAR').title = 'AR на этом устройстве недоступен'; });

const hm = /^#room-([A-Z0-9]{4,6})$/i.exec(location.hash);
if (hm) online.joinRoom(hm[1]);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// для отладки из консоли
window.__chess = { S, G, game, hideMenu };
