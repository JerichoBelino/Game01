import Phaser from 'phaser';
import { sfx } from './audio/sfx';
import type { ClassId } from '@wildbond/shared';
import './styles/theme.css';
import { api, ApiError } from './api';
import { portraitSvg } from './art/portrait';
import { clear, h, svg } from './dom';
import { store } from './store';
import { BattleScene } from './scenes/battle';
import { WorldOverlay, WorldScene } from './scenes/world';
import { closeDrawer, closeModal, initPanels, modal, toggleDrawer, watchDrawer, type DrawerKind } from './ui/panels';
import { authScreen, createScreen } from './ui/screens';
import { DuelPanel } from './ui/duel';
import { net } from './net';
import { ChatBox } from './ui/chat';
import { socialHooks } from './ui/social';
import { dailyReady, openDaily } from './ui/daily';
import { hallHooks, worldBossHere } from './ui/hall';
import { farmHooks } from './ui/farm';
import { FarmScene } from './scenes/farm';
import { forgetPatchSeen, openPatchNotes, patchNotesOnLogin } from './ui/patchNotes';
import { EventBanner, watchAchievements } from './ui/live';
import { MiniMap } from './ui/minimap';
import { TargetFrame } from './ui/inspect';
import { PartyHud } from './ui/party';
import { QuickBar } from './ui/quickbar';
import { openSettingsModal } from './ui/settings';
import { refreshDrawer } from './ui/panels';
import { icon } from './ui/icons';

const root = document.getElementById('app')!;
let game: Phaser.Game | null = null;

async function boot() {
  root.append(h('div', { class: 'boot' }, 'Loading Wildbond…'));
  try {
    store.data = await api.data();
  } catch (e) {
    clear(root);
    root.append(h('div', { class: 'boot' }, e instanceof ApiError ? e.message : 'Could not load the game.'));
    return;
  }
  for (;;) {
    const { user } = await api.me();
    if (!user) { await authScreen(root); forgetPatchSeen(); continue; }
    try {
      const { character } = await api.character();
      store.setChar(character);
      break;
    } catch (e) {
      if (e instanceof ApiError && e.code === 'no_character') { await createScreen(root); continue; }
      if (e instanceof ApiError && e.status === 401) { await authScreen(root); forgetPatchSeen(); continue; }
      throw e;
    }
  }
  await startGame();
}

const NAV: [DrawerKind, string, string][] = [['character', 'Character', 'C'], ['pets', 'Creatures', 'P'], ['formation', 'Formation', 'F'], ['bag', 'Bag', 'B'], ['dex', 'Bondex', 'X'], ['quests', 'Quests', 'J'], ['summon', 'Summon', 'U'], ['social', 'Social', 'O'], ['hall', 'Challenges', 'K'], ['awards', 'Awards', 'H'], ['map', 'Map', 'M']];

async function startGame() {
  clear(root);
  const stage = h('div', { class: 'stage' });
  const hud = h('header', { class: 'hud' });
  root.append(h('div', { class: 'game' }, stage, hud));
  initPanels(stage);

  const navBtns = new Map<DrawerKind, HTMLButtonElement>();
  const dockBtn = (name: string, label: string, key: string | null, onclick: () => void) =>
    h('button', { class: 'dk', title: key ? `${label} (${key})` : label, 'aria-label': label, onclick },
      h('span', { class: 'dk-orb' }, icon(name)), h('span', { class: 'dk-label' }, label), key ? h('kbd', {}, key) : '');
  // sound on/off, remembered on this device
  // sound and log out: two small icons at the end of the gold/gems bar, out of the dock's way
  const sysBtn = (name: string, label: string, onclick: () => void) => {
    const b = h('button', { class: 'sys-btn', title: label, 'aria-label': label, onclick }, icon(name)) as HTMLButtonElement;
    return b;
  };
  const syncSoundBtn = () => {
    const muted = sfx.muted;
    soundBtn.replaceChildren(icon(muted ? 'muted' : 'sound'));
    soundBtn.setAttribute('aria-pressed', String(!muted));
    soundBtn.title = muted ? 'Sound is off' : 'Sound is on';
    soundBtn.setAttribute('aria-label', soundBtn.title);
  };
  const soundBtn = sysBtn(sfx.muted ? 'muted' : 'sound', sfx.muted ? 'Sound is off' : 'Sound is on', () => {
    sfx.toggle();
  });
  sfx.onChange(syncSoundBtn);
  syncSoundBtn();
  const settingsBtn = h('button', { class: 'sys-btn', title: 'Audio & Game Settings', 'aria-label': 'Settings', onclick: () => openSettingsModal() }, '⚙') as HTMLButtonElement;
  const sys = h('div', { class: 'sys' }, settingsBtn, soundBtn,
    sysBtn('logout', 'Log out', () => modal('Log out?', [h('p', { style: 'margin:0' }, 'Leave the game and return to the title screen?')],
      [['Stay', 'ghost', closeModal], ['Log out', 'primary', () => { closeModal(); void logout(); }]])));
  const nav = h('nav', { class: 'dock', 'aria-label': 'Panels' }, ...NAV.map(([k, label, key]) => {
    const b = dockBtn(k, label, key, () => toggleDrawer(k)) as HTMLButtonElement;
    b.setAttribute('aria-pressed', 'false');
    navBtns.set(k, b);
    return b;
  }), dockBtn('daily', 'Daily', null, () => openDaily()), dockBtn('news', 'News', null, () => openPatchNotes()));
  // a dot on Daily while today's login reward is waiting; the calendar pops up once on arrival
  const dailyBtn = nav.querySelector('[aria-label="Daily"] .dk-orb')!;
  const dailyBadge = h('span', { class: 'badge', hidden: true }, '!');
  dailyBtn.append(dailyBadge);
  const syncDaily = () => { dailyBadge.hidden = !dailyReady(); };
  syncDaily();
  store.onChange(syncDaily);
  setInterval(syncDaily, 60_000);
  // a glowing dot on Challenges while the world boss is here
  const hallBadge = h('span', { class: 'badge live', hidden: true }, '!');
  nav.querySelector('[aria-label="Challenges"] .dk-orb')!.append(hallBadge);
  const syncHall = () => { hallBadge.hidden = !worldBossHere(); hallBadge.title = 'The world boss is here!'; };
  syncHall();
  setInterval(syncHall, 30_000);
  // on arrival: the patch notes first, then today's login reward
  setTimeout(() => { if (!document.querySelector('.modal-bg')) patchNotesOnLogin(() => { if (dailyReady()) setTimeout(() => { if (!document.querySelector('.modal-bg')) openDaily(); }, 300); }); }, 1500);
  watchDrawer((k) => navBtns.forEach((b, key) => b.setAttribute('aria-pressed', String(key === k))));
  // a dot on Social when a friend request or trade is waiting for an answer
  const socialBadge = h('span', { class: 'badge', hidden: true });
  navBtns.get('social')!.querySelector('.dk-orb')!.append(socialBadge);
  net.on('social', () => { const n = net.pending(); socialBadge.hidden = !n; socialBadge.textContent = String(n); });

  const pct = (a: number, b: number) => `${Math.max(0, Math.min(100, (a / Math.max(1, b)) * 100))}%`;
  const meter = (kind: string, cur: number, max: number, text: string) =>
    h('div', { class: `pm ${kind}` }, h('i', { style: `width:${pct(cur, max)}` }), h('span', {}, text));
  const coin = (name: string, title: string, v: number | string) => h('span', { title }, icon(name), String(v));
  const renderHud = () => {
    const c = store.char!;
    const keep = nav;
    clear(hud);
    hud.append(
      h('div', { class: 'plate' },
        h('div', { class: 'pf', 'aria-hidden': 'true' }, svg(portraitSvg(c.appearance, c.classId as ClassId, 72)), h('b', { class: 'lv' }, String(c.level))),
        h('div', { class: 'who' },
          h('div', { class: 'nm' }, h('b', {}, c.name), h('small', {}, c.className)),
          meter('hp', c.hp, c.stats.hp, `${c.hp} / ${c.stats.hp}`),
          meter('mp', c.mp, c.stats.mp, `${c.mp} / ${c.stats.mp}`),
          h('div', { class: 'pm xp', title: `XP ${c.xp}/${c.xpToNext || '—'}` }, h('i', { style: `width:${pct(c.xp, c.xpToNext || 1)}` })))),
      h('div', { class: 'res' },
        coin('gold', 'Gold', c.wallet.gold ?? 0),
        coin('gems', 'Gems', c.wallet.gems ?? 0),
        coin('seal', 'Bond Seals', c.counts.bond_seal ?? 0),
        coin('potion', 'Healing Draughts', c.counts.potion ?? 0),
        coin('team', 'Team ready', `${c.team.filter((p) => p.hp > 0).length}/${c.team.length}`), sys),
      keep);
  };
  renderHud();
  store.onChange(renderHud);

  document.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('.modal-bg')) return;
    const hit = NAV.find(([, , key]) => key.toLowerCase() === e.key.toLowerCase());
    if (hit) { e.preventDefault(); toggleDrawer(hit[0]); }
  });

  const overlay = new WorldOverlay(stage);
  const chat = new ChatBox(stage);
  socialHooks.whisper = (name) => { closeDrawer(); chat.whisper(name); };
  socialHooks.fight = (b) => { closeDrawer(); (game?.scene.getScene('world') as WorldScene | undefined)?.startBattle(b); };
  hallHooks.fight = socialHooks.fight;
  farmHooks.enter = () => { closeDrawer(); (game?.scene.getScene('world') as WorldScene | undefined)?.enterFarm(); };
  net.connect();
  new EventBanner(stage);
  watchAchievements(refreshDrawer);
  // duels: the Duel Grounds panel and challenge pop-ups; a started duel opens the battle scene
  const duels = new DuelPanel(stage, (b) => (game?.scene.getScene('world') as WorldScene | undefined)?.startBattle(b));
  const mini = new MiniMap(stage, () => toggleDrawer('map'));
  const targetFrame = new TargetFrame(stage);
  new PartyHud(stage, (b) => (game?.scene.getScene('world') as WorldScene | undefined)?.startBattle(b));
  new QuickBar(stage);
  overlay.onSelectPlayer = (p) => {
    if (p) targetFrame.select(p);
    else targetFrame.clear();
    (game?.scene.getScene('world') as WorldScene | undefined)?.setSelectedPlayer(targetFrame.currentId);
  };
  overlay.onMapReady = (iso, map) => mini.setMap(iso, map);
  overlay.onHeroPos = (wx, wy) => mini.setHero(wx, wy);
  overlay.onMoved = () => { duels.refresh(); if (store.char) mini.setArea(store.char.area); };
  game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: stage,
    backgroundColor: '#1a0f08',
    scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
    render: { antialias: true, roundPixels: true },
    callbacks: {
      postBoot: (g) => {
        g.scene.add('battle', BattleScene, false);
        g.scene.add('farm', FarmScene, false);
        g.scene.add('world', WorldScene, true, { overlay });
        g.scene.bringToTop('battle');
        // resume a battle that was in progress (reload, second tab)
        api.activeBattle().then(({ battle }) => {
          if (!battle) return;
          const w = g.scene.getScene('world') as WorldScene;
          const go = () => w.startBattle(battle);
          if (w.sys.settings.status >= Phaser.Scenes.RUNNING) setTimeout(go, 300); else w.events.once(Phaser.Scenes.Events.CREATE, () => setTimeout(go, 300));
        }).catch(() => {});
      },
    },
  });
}

async function logout() {
  forgetPatchSeen();
  net.disconnect();
  await api.logout().catch(() => {});
  closeDrawer();
  game?.destroy(true);
  game = null;
  store.char = null;
  location.reload();
}

boot().catch((e) => {
  clear(root);
  root.append(h('div', { class: 'boot' }, `Something broke: ${e instanceof Error ? e.message : e}`));
});
