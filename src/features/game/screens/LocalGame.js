'use client';

/* Los efectos sincronizan con temporizadores (relámpago, votación) y el storage del navegador;
   resetear estado local al arrancar/parar un temporizador es intencional. */
/* eslint-disable react-hooks/set-state-in-effect */

import { useState, useCallback, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import {
  LuArrowLeft, LuLayers, LuSparkles, LuScrollText, LuBeer, LuZap, LuCheck, LuSkipForward, LuPlus, LuX, LuHeart, LuSettings2,
} from 'react-icons/lu';

import { getRandomCard } from '@/features/game/engine/draw-card';
import { getRandomTools, drawTool, buildToastText } from '@/features/game/engine/abilities';
import { TOOLS_AT_START, DARE_STREAK_GOAL } from '@/features/game/content/abilities';
import { awardDareStreak, resetDareStreak } from '@/features/game/engine/rewards';
import { LEVEL_THEME, AVATARS } from '@/features/game/content/modes';
import { MAX_LIVES, VOTE_DURATION_MS, nextTruthStreak } from '@/features/game/engine/rules';
import { QUESTIONS_FOR_FORCED_DARE, HAPPY_HOUR_MS, BOND_TURNS } from '@/features/game/content/special-modes';
import { initPlayerLives, loseLife, gainLife, getAlivePlayers, getWinnerId } from '@/features/game/engine/lives';
import { bump } from '@/features/game/engine/party';
import { feel, speak, stopSpeaking } from '@/shared/browser/feedback';
import { useWakeLock } from '@/shared/browser/useWakeLock';

import { Btn } from '@/shared/ui/Btn';
import { Avatar, Pips } from '@/features/game/components/players/Avatar';
import { contentPool } from '@/features/game/content/configuration';
import { useCatalog } from '@/features/game/client/useCatalog';
import { SettingsSheet } from '@/shared/ui/SettingsSheet';
import { TurnWheel } from '@/features/game/components/table/TurnWheel';
import { CardStage } from '@/features/game/components/table/CardStage';
import { DrawActions } from '@/features/game/components/table/DrawActions';
import { PlayerDock } from '@/features/game/components/table/PlayerDock';
import {
  VoteOverlay, DuelOverlay, ReturnOverlay, LevelUpOverlay, ChaosOverlay, WaterOverlay, TargetPicker, ToolToast,
} from '@/features/game/components/overlays/Overlays';
import { ToolsSheet, RulesSheet, DrinksSheet } from '@/features/game/components/panels/Sheets';
import { Sheet } from '@/shared/ui/Drawer';
import { Recap } from '@/features/game/components/recap/Recap';
import { TableIdentity, DesktopTable, SetupIntro } from '@/features/game/components/table/DesktopTable';
import { PlayerSymbol } from '@/features/game/components/players/PlayerSymbol';
import { CocktailCinematic, TwistPicker, TwistBadge, PunishWheel, BondOverlay, HeatMeter } from '@/features/game/components/overlays/GameEvents';

const LIGHTNING_SECS = 30;
const GOLDEN_CHANCE = 0.15;

const NO_PLAYER = { id: '', name: '', avatar: '' };
/**
 * pick — Selecciona un elemento aleatorio de la colección.
 * @param {Array} a Colección de origen.
 * @returns {*} Elemento seleccionado o undefined si la colección está vacía.
 */
const pick = a => a[Math.floor(Math.random() * a.length)];
/**
 * shuffle — Devuelve la colección en orden aleatorio según el algoritmo local.
 * @param {Array} a Colección de origen.
 * @returns {Array} Colección en el orden aleatorio obtenido.
 */
const shuffle = a => [...a].sort(() => Math.random() - 0.5);
let pidSeq = 1;
/**
 * makePlayer — Crea la identidad de un jugador para una partida local.
 * @param {string} name Nombre visible o clave de efecto.
 * @param {string} avatar Identificador del símbolo escogido.
 * @returns {object} Registro local de identidad, nombre y avatar.
 */
const makePlayer = (name, avatar) => ({ id: `p${pidSeq++}`, name: name.trim(), avatar });

/**
 * drawOfflineCard — Adapta el estado local al selector de cartas compartido.
 * @param {number} level Nivel de intensidad de la carta o vista.
 * @param {string} type Tipo de carta o subtipo solicitado por la operación.
 * @param {object[]} players Participantes de la mesa.
 * @param {object} current Participante que está jugando.
 * @param {Array<number|string>} playedIds Historial local de identificadores de carta.
 * @param {object} [contentConfig] Configuración del catálogo.
 * @returns {object} Carta resuelta para el jugador y nivel de la partida local.
 */
function drawOfflineCard(level, type, players, current, playedIds, contentConfig) {
  return getRandomCard(level, type, players.map(p => p.name), current.name, playedIds, [], contentConfig);
}

/**
 * OfflinePage — Gestiona preparación, turnos y minijuegos en una sola pantalla.
 *
 * Sin parámetros.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
export default function OfflinePage() {
  const catalog = useCatalog();
  const contentConfig = catalog?.contentConfig;
  const router = useRouter();
  useWakeLock(true);

  const [phase, setPhase] = useState('setup');
  const [slots, setSlots] = useState([
    { id: 's1', name: '', avatar: AVATARS[0] },
    { id: 's2', name: '', avatar: AVATARS[1] },
  ]);
  const [startLevel, setStartLevel] = useState(1);
  const [secretMode, setSecretMode] = useState(false);

  /* ── Estado de la partida ── */
  const [players, setPlayers] = useState([]);
  const [level, setLevel] = useState(1);
  const [turnIdx, setTurnIdx] = useState(0);
  const [card, setCard] = useState(null);
  const [playedIds, setPlayedIds] = useState([]);
  const [lives, setLives] = useState({});
  const [revanchaUsed, setRevanchaUsed] = useState({});
  const [turnCount, setTurnCount] = useState(0);
  const [voteState, setVoteState] = useState(null);
  const [duelState, setDuelState] = useState(null);
  const [revanchaState, setRevanchaState] = useState(null);
  const [winnerId, setWinnerId] = useState(null);
  const [effects, setEffects] = useState({});
  const [stats, setStats] = useState({ cardsPlayed: 0, skips: 0, votesFailed: 0, perPlayer: {} });
  const [tools, setTools] = useState({});
  const [dareStreak, setDareStreak] = useState({});
  const [goldenLeft, setGoldenLeft] = useState(2);
  const [golden, setGolden] = useState({});
  const [lightning, setLightning] = useState(false);
  const [rules, setRules] = useState([]);
  const [drinks, setDrinks] = useState({});
  const [chaos, setChaos] = useState(null);
  const [water, setWater] = useState(null);
  const [prompt, setPrompt] = useState(null); // { kind: 'mlt' | 'nhie', text }
  const [bomb, setBomb] = useState(null);
  /* v3.1 */
  const [questionCount, setQuestionCount] = useState(0);
  const [forcedPending, setForcedPending] = useState(false);
  const [twistChoice, setTwistChoice] = useState(null);
  const [punish, setPunish] = useState(null);
  const [bonds, setBonds] = useState([]);
  const [bondAnnounce, setBondAnnounce] = useState(null);
  const [happyHour, setHappyHour] = useState(null);
  const [cinematic, setCinematic] = useState(null);

  /* ── UI ── */
  const [spinning, setSpinning] = useState(false);
  const [levelUpData, setLevelUpData] = useState(null);
  const [toolToast, setToolToast] = useState(null);
  const [toolTargeting, setToolTargeting] = useState(null);
  const [voteTimeLeft, setVoteTimeLeft] = useState(0);
  const [lightningTimer, setLightningTimer] = useState(LIGHTNING_SECS);
  const [shake, setShake] = useState(false);
  const [sheet, setSheet] = useState(null);
  const voteHandledRef = useRef(null);
  const lightningHandledRef = useRef(false);

  useEffect(() => {
    setSecretMode(localStorage.getItem('xtasis_secret') === 'true');
    const requestedLevel = Number(new URLSearchParams(window.location.search).get('level'));
    if ([1, 2, 3].includes(requestedLevel)) setStartLevel(requestedLevel);
    return () => stopSpeaking();
  }, []);

  /* ── Setup ── */
  /**
   * updateSlot — Actualiza el nombre o símbolo de una posición en la preparación local.
   * @param {number} i Índice de la posición durante la preparación local.
   * @param {string} field Campo de la posición que se modifica.
   * @param {*} value Dato recibido o nuevo valor.
   * @returns {void} Sin valor de retorno.
   */
  const updateSlot = (i, field, value) => setSlots(s => s.map((x, j) => (j === i ? { ...x, [field]: value } : x)));
  /**
   * addSlot — Añade una posición de jugador hasta el límite de la mesa.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  const addSlot = () => slots.length < 8 && setSlots(s => [...s, { id: `s${Date.now()}`, name: '', avatar: AVATARS[s.length % AVATARS.length] }]);
  /**
   * removeSlot — Elimina una posición cuando todavía quedan al menos dos.
   * @param {number} i Índice de la posición durante la preparación local.
   * @returns {void} Sin valor de retorno.
   */
  const removeSlot = i => slots.length > 2 && setSlots(s => s.filter((_, j) => j !== i));
  /**
   * cycleAvatar — Selecciona el siguiente símbolo disponible para esa posición.
   * @param {number} i Índice de la posición durante la preparación local.
   * @returns {void} Sin valor de retorno.
   */
  const cycleAvatar = i => {
    feel('tick', 'tick');
    const cur = AVATARS.indexOf(slots[i].avatar);
    updateSlot(i, 'avatar', AVATARS[(cur + 1) % AVATARS.length]);
  };

  /**
   * startGame — Crea el estado local de partida con los jugadores registrados.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  const startGame = () => {
    const valid = slots.filter(s => s.name.trim());
    if (valid.length < 2) return;
    const gp = valid.map(s => makePlayer(s.name, s.avatar));
    const lvl = secretMode ? 3 : startLevel;
    const t = {};
    gp.forEach(p => (t[p.id] = getRandomTools(TOOLS_AT_START, contentConfig)));

    setPlayers(gp);
    setLevel(lvl);
    setTurnIdx(Math.floor(Math.random() * gp.length));
    setCard(null);
    setPlayedIds([]);
    setLives(initPlayerLives(gp));
    setRevanchaUsed({});
    setTurnCount(0);
    setVoteState(null);
    setDuelState(null);
    setRevanchaState(null);
    setWinnerId(null);
    setEffects({});
    setStats({ cardsPlayed: 0, skips: 0, votesFailed: 0, perPlayer: {} });
    setTools(t);
    setDareStreak({});
    setGoldenLeft(2);
    setGolden({});
    setLightning(false);
    setRules([]);
    setDrinks({});
    setChaos(null);
    setWater(null);
    setPrompt(null);
    setBomb(null);
    setQuestionCount(0);
    setForcedPending(false);
    setTwistChoice(null);
    setPunish(null);
    setBonds([]);
    setBondAnnounce(null);
    setHappyHour(null);
    setCinematic(null);
    feel('levelup', 'heavy');
    setPhase('playing');
  };

  /* Placeholder: el compilador de React lee `cur.id` al renderizar, incluso en el setup sin jugadores */
  const cur = players[turnIdx] ?? NO_PLAYER;
  const curId = cur.id;

  /**
   * doShake — Dispara una señal visual y háptica breve de fallo.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  const doShake = () => {
    setShake(true);
    feel('fail', 'fail');
    setTimeout(() => setShake(false), 500);
  };
  /**
   * bumpStat — Incrementa una estadística local del participante.
   * @param {string} pid Identificador del participante que origina la acción.
   * @param {string} key Clave de la opción o estadística que cambia.
   * @returns {void} Sin valor de retorno.
   */
  const bumpStat = (pid, key) => setStats(s => bump(s, pid, key));
  /**
   * isHappy — Comprueba la vigencia de la hora feliz local.
   *
   * Sin parámetros.
   * @returns {boolean} Resultado de la comprobación.
   */
  const isHappy = useCallback(() => !!happyHour && Date.now() < happyHour.endsAt, [happyHour]);
  const forcedForCur = forcedPending || !!effects[curId]?.forcedDare;

  /* Suma tragos al contador; el alma gemela bebe lo mismo. */
  /**
   * addDrinks — Actualiza el contador y propaga el incremento a un participante vinculado.
   * @param {string} pid Identificador del participante que origina la acción.
   * @param {number} [n] Cantidad que se agrega al contador.
   * @returns {object} Parche con contadores y estadísticas actualizados.
   */
  const addDrinks = useCallback((pid, n = 1) => {
    if (!pid || n <= 0) return;
    const hits = [[pid, n]];
    bonds.filter(b => b.until > turnCount).forEach(b => {
      if (b.a === pid) hits.push([b.b, n]);
      else if (b.b === pid) hits.push([b.a, n]);
    });
    setDrinks(prev => {
      const d = { ...prev };
      hits.forEach(([id, k]) => (d[id] = (d[id] || 0) + k));
      return d;
    });
    setStats(st => hits.reduce((acc, [id, k]) => bump(acc, id, 'drinks', k), st));
  }, [bonds, turnCount]);
  /**
   * giveTool — Entrega un comodín al inventario local del participante.
   * @param {string} pid Identificador del participante que origina la acción.
   * @param {object} [tool] Comodín con identidad, efecto y reglas de uso.
   * @returns {void} Sin valor de retorno.
   */
  const giveTool = useCallback((pid, tool = drawTool(contentConfig)) => {
    setTools(prev => ({ ...prev, [pid]: [...(prev[pid] || []), tool] }));
  }, [contentConfig]);

  /* ── Mundo visual ── */
  useEffect(() => {
    if (phase !== 'playing') return;
    document.body.dataset.gameLevel = String(level);
    document.body.classList.toggle('secret-active', secretMode);
    return () => {
      delete document.body.dataset.gameLevel;
      document.body.classList.remove('secret-active');
    };
  }, [phase, level, secretMode]);

  useEffect(() => {
    if (phase === 'setup') {
      document.body.dataset.gameLevel = String(secretMode ? 3 : startLevel);
      return () => delete document.body.dataset.gameLevel;
    }
  }, [phase, startLevel, secretMode]);

  /* Narrador */
  useEffect(() => {
    if (card) speak(card.text);
  }, [card?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Relámpago ── */
  const lightningActive = lightning && !!card;
  useEffect(() => {
    if (!lightningActive) {
      setLightningTimer(LIGHTNING_SECS);
      lightningHandledRef.current = false;
      return;
    }
    setLightningTimer(LIGHTNING_SECS);
    lightningHandledRef.current = false;
    const iv = setInterval(() => setLightningTimer(t => Math.max(0, t - 1)), 1000);
    return () => clearInterval(iv);
  }, [lightningActive, card?.id]);

  /* ── Votación ── */
  useEffect(() => {
    if (!voteState) {
      setVoteTimeLeft(0);
      return;
    }
    /**
     * tick — Actualiza la cuenta atrás a partir del reloj actual.
     *
     * Sin parámetros.
     * @returns {void} Sin valor de retorno.
     */
    const tick = () => setVoteTimeLeft(Math.max(0, Math.ceil((voteState.expiresAt - Date.now()) / 1000)));
    tick();
    const iv = setInterval(tick, 250);
    return () => clearInterval(iv);
  }, [voteState]);

  /* ══════ Motor ══════ */
  /**
   * afterTurn — Registra el cambio de turno local y prepara eventos periódicos.
   * @param {number} tc Número de turno recién finalizado.
   * @returns {void} Sin valor de retorno.
   */
  const afterTurn = useCallback(tc => {
    setTurnCount(tc);
    if (tc % 11 === 0) setWater({ startedAt: Date.now(), line: pick(contentPool(contentConfig, 'water')), acks: {} });
    else if (tc % 7 === 0) setChaos({ ...pick(contentPool(contentConfig, 'chaos')), key: Date.now() });
    else if (tc % 16 === 0) setHappyHour({ startedAt: Date.now(), endsAt: Date.now() + HAPPY_HOUR_MS, key: Date.now() });
    else if (tc % 9 === 0) {
      const al = getAlivePlayers(players, lives);
      if (al.length >= 3) {
        const [a, b] = shuffle(al);
        const bond = { a: a.id, b: b.id, until: tc + BOND_TURNS, key: Date.now() };
        setBonds(prev => [...prev.filter(x => x.until > tc), bond]);
        setBondAnnounce(bond);
      }
    }
  }, [players, lives, contentConfig]);

  /**
   * advanceTurn — Elige un participante con vidas y cierra la carta actual.
   * @param {object[]} aliveList Participantes con vidas autorizados para el sorteo.
   * @returns {void} Sin valor de retorno.
   */
  const advanceTurn = useCallback(
    aliveList => {
      const list = aliveList || getAlivePlayers(players, lives);
      if (!list.length) return;
      const pool = list.filter(p => p.id !== curId);
      const next = pick(pool.length ? pool : list);
      const idx = players.findIndex(p => p.id === next.id);
      if (idx < 0) return;
      setCard(null);
      setTurnIdx(idx);
    },
    [players, lives, curId],
  );

  /**
   * checkElimination — Evalúa la caída de un participante y prepara su regreso o eliminación.
   * @param {string} pid Identificador del participante que origina la acción.
   * @param {Object<string, number>} newLives Mapa de vidas posterior a la acción.
   * @returns {boolean} True si se abre una opción de regreso.
   */
  const checkElimination = useCallback(
    (pid, newLives) => {
      if ((newLives[pid] ?? 0) > 0) return false;
      if (!revanchaUsed[pid] && getAlivePlayers(players, newLives).length >= 1) {
        setRevanchaUsed(prev => ({ ...prev, [pid]: true }));
        setRevanchaState({ playerId: pid, phase: 'offer' });
        return true;
      }
      const w = getWinnerId(players, newLives);
      if (w) setWinnerId(w);
      return false;
    },
    [players, revanchaUsed],
  );

  /**
   * resolveVote — Cierra una votación local, aplica recompensas o castigos y decide cómo sigue el turno.
   * @param {Object<string, string>} votes Votos que se han registrado.
   * @param {(string|null)} targetId Identificador del destinatario cuando corresponde.
   * @param {Object<string, number>} baseLives Mapa de vidas anterior a la resolución.
   * @returns {void} Sin valor de retorno.
   */
  const resolveVote = useCallback(
    (votes, targetId, baseLives) => {
      const no = Object.values(votes).filter(v => v === 'no').length;
      const yes = Object.values(votes).filter(v => v === 'yes').length;
      let updated = { ...baseLives };
      let pendingRevancha = false;
      const passed = no <= yes;
      if (no > yes) {
        updated = loseLife(updated, targetId, 1);
        setStats(s => ({ ...s, votesFailed: s.votesFailed + 1 }));
        setDareStreak(prev => resetDareStreak(prev, targetId));
        pendingRevancha = checkElimination(targetId, updated);
      } else if (card?.type === 'dare') {
        const won = awardDareStreak(dareStreak, tools, targetId, contentConfig);
        setDareStreak(won.streaks);
        if (won.reward) {
          setTools(won.tools);
          const name = players.find(p => p.id === targetId)?.name || '';
          setToolToast({ text: `${name} cumplió ${DARE_STREAK_GOAL} retos seguidos y ganó ${won.reward.name}`, emoji: won.reward.emoji });
          setTimeout(() => setToolToast(null), 4000);
        }
      }
      /* Hora feliz: reto cumplido = cóctel gratis */
      if (passed && card?.type === 'dare' && isHappy()) {
        const gift = drawTool(contentConfig);
        giveTool(targetId, gift);
        setToolToast({ text: `Hora feliz: ${players.find(p => p.id === targetId)?.name || ''} ganó ${gift.name}`, emoji: gift.emoji });
        setTimeout(() => setToolToast(null), 3500);
      }
      /* Carta complemento del reto obligatorio */
      const tw = card?.twist;
      if (tw?.effect === 'reward' && passed) giveTool(targetId);
      if (tw?.effect === 'risk') {
        updated = { ...updated, [targetId]: passed ? Math.min(MAX_LIVES, (updated[targetId] ?? 0) + 1) : Math.max(0, (updated[targetId] ?? 0) - 1) };
        if (!pendingRevancha && (updated[targetId] ?? 0) <= 0) pendingRevancha = checkElimination(targetId, updated);
      }
      setLives(updated);
      setVoteState(null);
      setCard(null);
      const tc = turnCount + 1;
      afterTurn(tc);
      if (getWinnerId(players, updated) || pendingRevancha) return;
      const alive = getAlivePlayers(players, updated);
      if (tw?.effect === 'extra' && passed) {
        const next = drawOfflineCard(level, 'dare', players, cur, playedIds, contentConfig);
        setPlayedIds(prev => [...prev, next.id]);
        setCard({ ...next, chained: true });
        return;
      }
      advanceTurn(alive);
    },
    [players, turnCount, level, playedIds, card, cur, dareStreak, tools, isHappy, afterTurn, checkElimination, advanceTurn, contentConfig, giveTool],
  );

  useEffect(() => {
    if (!voteState || voteTimeLeft > 0) {
      if (!voteState) voteHandledRef.current = null;
      return;
    }
    const key = `${voteState.targetId}-${voteState.startedAt}`;
    if (voteHandledRef.current === key) return;
    voteHandledRef.current = key;
    resolveVote({ ...voteState.votes, offline: 'yes' }, voteState.targetId, lives);
  }, [voteState, voteTimeLeft, lives, resolveVote]);

  /**
   * handleDraw — Extrae una carta local y registra historial, racha y estadísticas.
   * @param {string} type Tipo de carta o subtipo solicitado por la operación.
   * @returns {void} Sin valor de retorno.
   */
  const handleDraw = useCallback(
    type => {
      if (card || spinning || !cur.id || forcedForCur || twistChoice) return;
      feel('pop', 'medium');

      let c;
      if (goldenLeft > 0 && !golden[cur.id] && Math.random() < GOLDEN_CHANCE) {
        c = { id: `golden_${Date.now()}`, type: 'golden', level, text: '✨ ¡Carta dorada! Úsala ahora para cancelar un reto sin perder vida… o guárdala para pedir un deseo al final.' };
        setGoldenLeft(n => n - 1);
        setGolden(prev => ({ ...prev, [cur.id]: 'held' }));
      } else {
        c = drawOfflineCard(level, type, players, cur, playedIds, contentConfig);
      }
      setCard(c);
      setPlayedIds(prev => [...prev, c.id]);

      const streak = nextTruthStreak(questionCount, c.type);
      setQuestionCount(streak >= QUESTIONS_FOR_FORCED_DARE ? 0 : streak);
      if (streak >= QUESTIONS_FOR_FORCED_DARE) setForcedPending(true);
      if (c.type === 'truth') bumpStat(cur.id, 'truths');
      else if (c.type === 'dare') bumpStat(cur.id, 'dares');
    },
    [card, spinning, cur, goldenLeft, golden, level, players, playedIds, questionCount, forcedForCur, twistChoice, contentConfig],
  );

  /* Reto obligatorio: tras 3 preguntas (o un Sex on the Beach) se baraja solo */
  const offlineBlocking = !!(voteState || duelState || revanchaState || chaos || water || prompt || bomb || punish || bondAnnounce);
  useEffect(() => {
    if (phase !== 'playing' || !forcedForCur || card || twistChoice || spinning || offlineBlocking || !curId) return undefined;
    const t = setTimeout(() => {
      const bySex = !!effects[curId]?.forcedDare;
      if (bySex) setEffects(prev => ({ ...prev, [curId]: { ...prev[curId], forcedDare: false } }));
      setForcedPending(false);
      setTwistChoice({ pid: curId, card: drawOfflineCard(level, 'dare', players, cur, playedIds, contentConfig), options: shuffle(contentPool(contentConfig, 'twists')).slice(0, 3), startedAt: Date.now(), reason: forcedPending ? 'questions' : 'cocktail' });
    }, 700);
    return () => clearTimeout(t);
  }, [phase, forcedForCur, card, twistChoice, spinning, offlineBlocking, curId, contentConfig]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * handlePickTwist — Aplica el complemento elegido y convierte el reto en la carta activa.
   * @param {string} twistId Identificador de la carta complemento.
   * @returns {(boolean|undefined)} True si se aplicó el complemento o undefined si no había elección pendiente.
   */
  const handlePickTwist = twistId => {
    const tc = twistChoice;
    if (!tc) return;
    const tw = tc.options.find(o => o.id === twistId) || tc.options[0];
    setTwistChoice(null);
    setQuestionCount(0);
    setCard({ ...tc.card, forced: true, twist: tw });
    setPlayedIds(prev => [...prev, tc.card.id]);
    bumpStat(tc.pid, 'dares');
    if (tw.effect === 'shot') addDrinks(tc.pid, tw.n || 1);
    return true;
  };

  /**
   * handleComplete — Registra el intento de completar la carta e inicia su resolución.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  const handleComplete = useCallback(() => {
    if (!card || !cur.id) return;
    feel('success', 'success');
    const alive = getAlivePlayers(players, lives).filter(p => p.id !== cur.id);
    setStats(s => ({ ...s, cardsPlayed: s.cardsPlayed + 1 }));
    if (!alive.length) {
      setCard(null);
      advanceTurn();
      return;
    }
    setVoteState({ targetId: cur.id, cardId: card.id, votes: {}, startedAt: Date.now(), expiresAt: Date.now() + VOTE_DURATION_MS });
  }, [card, cur, players, lives, advanceTurn]);

  /**
   * handleVote — Registra el voto y resuelve la evaluación local.
   * @param {string} vote Opción de voto elegida.
   * @returns {void} Sin valor de retorno.
   */
  const handleVote = useCallback(
    vote => {
      if (!voteState) return;
      resolveVote({ ...voteState.votes, offline: vote }, voteState.targetId, lives);
    },
    [voteState, lives, resolveVote],
  );

  /**
   * handleDuelVote — Aplica el resultado de un duelo en la partida local.
   * @param {string} winner Participante declarado ganador o su nombre visible.
   * @returns {void} Sin valor de retorno.
   */
  const handleDuelVote = useCallback(
    winner => {
      if (!duelState) return;
      const loser = winner === duelState.player1Id ? duelState.player2Id : duelState.player1Id;
      const updated = loseLife(lives, loser, 1);
      setLives(updated);
      doShake();
      const pending = checkElimination(loser, updated);
      setDuelState(null);
      if (!getWinnerId(players, updated) && !pending) advanceTurn(getAlivePlayers(players, updated));
    },
    [duelState, lives, players, checkElimination, advanceTurn],
  );

  /**
   * handleReturnChoice — Acepta o rechaza la opción local de regreso.
   * @param {boolean} accept Indica si el jugador acepta regresar.
   * @returns {void} Sin valor de retorno.
   */
  const handleReturnChoice = useCallback(
    accept => {
      if (!revanchaState) return;
      const pid = revanchaState.playerId;
      const name = players.find(p => p.id === pid)?.name || '';
      const updated = { ...lives };
      if (accept) {
        updated[pid] = MAX_LIVES;
        setLives(updated);
        setToolToast({ text: `${name} volvió al juego con ${MAX_LIVES} vidas`, emoji: 'heart' });
      } else {
        const w = getWinnerId(players, updated);
        if (w) setWinnerId(w);
        setToolToast({ text: `${name} se queda fuera de la partida`, emoji: 'moon' });
      }
      setTimeout(() => setToolToast(null), 3500);
      setRevanchaState(null);
      if (!getWinnerId(players, updated)) advanceTurn(getAlivePlayers(players, updated));
    },
    [revanchaState, lives, players, advanceTurn],
  );

  /**
   * handleSkip — Pasa la carta activa y aplica sus consecuencias en la partida.
   *
   * Sin parámetros.
   * @returns {void} Sin valor de retorno.
   */
  const handleSkip = useCallback(() => {
    if (!cur.id) return;
    const fx = effects[cur.id] || {};
    let updated = lives;
    let pending = false;
    if (fx.immuneTurns > 0) {
      setEffects(prev => ({ ...prev, [cur.id]: { ...fx, immuneTurns: fx.immuneTurns - 1 } }));
    } else if (fx.freePass) {
      setEffects(prev => {
        const n = { ...prev[cur.id] };
        delete n.freePass;
        return { ...prev, [cur.id]: n };
      });
    } else {
      updated = loseLife(lives, cur.id, (fx.doublePenalty ? 2 : 1) + (card?.twist?.effect === 'risk' ? 1 : 0));
      setLives(updated);
      doShake();
      if (fx.doublePenalty) {
        setEffects(prev => {
          const n = { ...prev[cur.id] };
          delete n.doublePenalty;
          return { ...prev, [cur.id]: n };
        });
      }
      pending = checkElimination(cur.id, updated);
      setStats(s => ({ ...s, skips: s.skips + 1 }));
      bumpStat(cur.id, 'skips');
    }
    setDareStreak(prev => resetDareStreak(prev, cur.id));
    setCard(null);
    afterTurn(turnCount + 1);
    /* Ruleta del castigo para quien se rajó */
    if (!getWinnerId(players, updated) && !pending && (updated[cur.id] ?? 0) > 0) {
      const options = shuffle(contentPool(contentConfig, 'punishments')).slice(0, 8);
      const resultIdx = Math.floor(Math.random() * options.length);
      const extraDrinks = (options[resultIdx].drinks || 0) + (isHappy() ? 1 : 0);
      addDrinks(cur.id, extraDrinks);
      setPunish({ loserId: cur.id, options, resultIdx, extraDrinks, key: Date.now() });
    }
    if (!getWinnerId(players, updated) && !pending) advanceTurn(getAlivePlayers(players, updated));
  }, [cur, card, effects, lives, players, turnCount, isHappy, addDrinks, afterTurn, checkElimination, advanceTurn, contentConfig]);

  /* Relámpago: al expirar el tiempo cuenta como "no me atrevo" */
  useEffect(() => {
    if (!lightningActive || lightningTimer > 0 || lightningHandledRef.current) return;
    lightningHandledRef.current = true;
    handleSkip();
  }, [lightningTimer]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * handleGolden — Usa o reserva una carta dorada de la partida.
   * @param {boolean} useNow Indica si la carta dorada se aplica inmediatamente.
   * @returns {void} Sin valor de retorno.
   */
  const handleGolden = useCallback(
    useNow => {
      if (useNow) setGolden(prev => ({ ...prev, [cur.id]: 'used' }));
      setCard(null);
      advanceTurn();
    },
    [cur, advanceTurn],
  );

  /**
   * changeLevel — Actualiza la intensidad de la partida local y muestra el aviso correspondiente.
   * @param {number} lvl Nuevo nivel de intensidad.
   * @returns {void} Sin valor de retorno.
   */
  const changeLevel = lvl => {
    if (lvl === level) return;
    const t = LEVEL_THEME[lvl];
    setLevelUpData({ level: lvl, ...t });
    confetti({ particleCount: 150, spread: 100, origin: { y: 0.5 }, colors: [t.color, '#ffe3e8', '#ff2d6f'] });
    setTimeout(() => setLevelUpData(null), 2800);
    setLevel(lvl);
    setCard(null);
  };

  /**
   * handleUseTool — Aplica o solicita el efecto de un comodín para el participante indicado.
   * @param {object} tool Comodín con identidad, efecto y reglas de uso.
   * @param {(string|null)} [targetId] Identificador del destinatario cuando corresponde.
   * @returns {void} Sin valor de retorno.
   */
  const handleUseTool = useCallback(
    (tool, targetId = null) => {
      setToolTargeting(null);
      setSheet(null);
      setTools(prev => ({ ...prev, [cur.id]: (prev[cur.id] || []).filter(t => t.id !== tool.id) }));

      /**
       * fxSet — Incorpora el cambio de efecto al mapa local del participante.
       * @param {string} pid Identificador del participante que origina la acción.
       * @param {object} patch Campos del efecto por integrar.
       * @returns {void} Sin valor de retorno.
       */
      const fxSet = (pid, patch) => setEffects(prev => ({ ...prev, [pid]: { ...(prev[pid] || {}), ...patch } }));
      switch (tool.effect) {
        case 'steal_tool': {
          const list = tools[targetId] || [];
          if (list.length) {
            const stolen = pick(list);
            setTools(prev => ({
              ...prev,
              [targetId]: (prev[targetId] || []).filter(t => t.id !== stolen.id),
              [cur.id]: [...(prev[cur.id] || []).filter(t => t.id !== tool.id), stolen],
            }));
          }
          break;
        }
        case 'revive':
          setLives(prev => ({ ...prev, [targetId]: MAX_LIVES }));
          setEffects(prev => ({ ...prev, [targetId]: {} }));
          break;
        case 'amnesia': setPlayedIds([]); break;
        case 'gift_tool': setTools(prev => ({ ...prev, [targetId]: [...(prev[targetId] || []), drawTool(contentConfig)] })); break;
        case 'swap_turn': {
          const i = players.findIndex(p => p.id === targetId);
          if (i >= 0) { setCard(null); setTurnIdx(i); }
          break;
        }
        case 'gain_life': setLives(prev => gainLife(prev, cur.id, 1)); break;
        case 'heal_life': setLives(prev => gainLife(prev, targetId, 1)); break;
        case 'curse_life': {
          const after = loseLife(lives, targetId, 1);
          setLives(after);
          doShake();
          checkElimination(targetId, after);
          break;
        }
        case 'free_pass': fxSet(cur.id, { freePass: true }); break;
        case 'double_penalty': fxSet(targetId, { doublePenalty: true }); break;
        case 'life_shield': fxSet(cur.id, { immuneTurns: 2 }); break;
        case 'force_duel':
          setDuelState({ player1Id: cur.id, player2Id: targetId, card: drawOfflineCard(level, 'dare', players, cur, playedIds, contentConfig), votes: {}, phase: 'active' });
          setCard(null);
          break;
        /* ── v3.1 ── */
        case 'drink_all':
          getAlivePlayers(players, lives).filter(p => p.id !== cur.id).forEach(p => addDrinks(p.id, 1));
          break;
        case 'shot_target': addDrinks(targetId, 2); break;
        case 'heal_all':
          setLives(prev => Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, v > 0 ? Math.min(MAX_LIVES, v + 1) : v])));
          break;
        case 'steal_life': {
          if ((lives[targetId] ?? 0) <= 0) break;
          const after = gainLife(loseLife(lives, targetId, 1), cur.id, 1);
          setLives(after);
          doShake();
          checkElimination(targetId, after);
          break;
        }
        case 'kamikaze': {
          const after = loseLife(loseLife(lives, targetId, 1), cur.id, 1);
          setLives(after);
          doShake();
          if (!checkElimination(targetId, after)) checkElimination(cur.id, after);
          break;
        }
        case 'shuffle_tools': {
          const pool = shuffle(Object.values({ ...tools, [cur.id]: (tools[cur.id] || []).filter(t => t.id !== tool.id) }).flat());
          const holders = getAlivePlayers(players, lives);
          const out = Object.fromEntries(players.map(p => [p.id, []]));
          pool.forEach((t, i) => out[holders[i % holders.length].id].push(t));
          setTools(out);
          break;
        }
        case 'force_dare_target': fxSet(targetId, { forcedDare: true }); break;
        case 'start_bomb':
          if (!bomb) setBomb({ category: pick(contentPool(contentConfig, 'bomb')), startedAt: Date.now(), explodesAt: Date.now() + 14000 + Math.random() * 18000, passes: 0, phase: 'live' });
          break;
        case 'chaos_now': setChaos({ ...pick(contentPool(contentConfig, 'chaos')), key: Date.now() }); break;
        case 'happy_hour': setHappyHour({ startedAt: Date.now(), endsAt: Date.now() + HAPPY_HOUR_MS, key: Date.now() }); break;
        case 'bond': {
          const bond = { a: cur.id, b: targetId, until: turnCount + BOND_TURNS, key: Date.now() };
          setBonds(prev => [...prev.filter(x => x.until > turnCount && x.a !== cur.id && x.b !== cur.id), bond]);
          break;
        }
        default: break;
      }
      /* Cinemática grande del cóctel */
      setCinematic({
        usedBy: cur.id, targetId: targetId || null, toolName: tool.name, toolEmoji: tool.emoji, effect: tool.effect,
        toastText: buildToastText(tool, cur.name, players.find(p => p.id === targetId)?.name || ''), timestamp: Date.now(),
      });
      bumpStat(cur.id, 'cocktails');
      feel('pop', 'medium');
    },
    [cur, players, tools, lives, level, playedIds, bomb, turnCount, addDrinks, checkElimination, contentConfig],
  );

  const anyFallen = players.some(p => (lives[p.id] ?? 1) <= 0);
  /**
   * startToolUse — Comprueba si un comodín puede usarse o necesita destinatario.
   * @param {object} tool Comodín con identidad, efecto y reglas de uso.
   * @returns {void} Sin valor de retorno.
   */
  const startToolUse = tool => {
    if (tool.effect === 'revive' && !anyFallen) {
      setToolToast({ text: 'Nadie ha caído todavía — guarda esta carta', emoji: tool.emoji });
      setTimeout(() => setToolToast(null), 3000);
      return;
    }
    return tool.requiresTarget ? (setSheet(null), setToolTargeting(tool)) : handleUseTool(tool);
  };

  /* ═════════ SETUP ═════════ */
  if (phase === 'setup') {
    const validCount = slots.filter(s => s.name.trim()).length;
    return (
      <main className="local-setup min-h-dvh flex flex-col">
        <div className="setup-layout"><SetupIntro />
        <div className="setup-form flex-1 w-full max-w-md mx-auto px-4 py-5 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Btn variant="ghost" size="sm" icon aria-label="Volver" onClick={() => router.push('/')}>
              <LuArrowLeft size={16} />
            </Btn>
            <div>
              <h2 className="font-display text-lg font-semibold leading-none">Preparar partida</h2>
            </div>
            <Btn variant="ghost" size="sm" icon className="ml-auto" aria-label="Ajustes" onClick={() => setSheet('settings')}>
              <LuSettings2 size={16} />
            </Btn>
          </div>

          <section className="panel p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-extrabold uppercase">Jugadores</h2>
              <span className="chip chip-on">{validCount}/8</span>
            </div>
            <div className="flex flex-col gap-2.5">
              <AnimatePresence initial={false}>
                {slots.map((s, i) => (
                  <motion.div key={s.id} layout initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="flex items-center gap-2">
                    <motion.button type="button" whileTap={{ scale: 0.85, rotate: -10 }} onClick={() => cycleAvatar(i)} className="avatar avatar-md" style={{ cursor: 'pointer' }} aria-label="Cambiar avatar">
                      <PlayerSymbol symbol={s.avatar} />
                    </motion.button>
                    <input className="input" style={{ fontSize: '0.95rem' }} placeholder={`Jugador ${i + 1}`} maxLength={15} value={s.name} onChange={e => updateSlot(i, 'name', e.target.value)} />
                    {slots.length > 2 && (
                      <Btn variant="ghost" size="sm" icon aria-label="Quitar" onClick={() => removeSlot(i)}>
                        <LuX size={14} />
                      </Btn>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            {slots.length < 8 && (
              <Btn variant="ghost" size="sm" full className="mt-3" onClick={addSlot}>
                <LuPlus size={14} /> Agregar jugador
              </Btn>
            )}
          </section>

          <section className="panel p-4">
            <p className="eyebrow mb-3">Nivel inicial</p>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map(n => {
                const t = LEVEL_THEME[n];
                const active = (secretMode ? 3 : startLevel) === n;
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={secretMode}
                    onClick={() => { feel('click'); setStartLevel(n); }}
                    className="tile flex flex-col items-center text-center"
                    style={{ borderColor: active ? t.color : undefined, background: active ? `${t.color}1f` : undefined }}>
                    <span className="text-2xl mb-1"><PlayerSymbol symbol={t.emoji} /></span>
                    <span className="font-display text-[0.65rem] font-extrabold uppercase" style={{ color: active ? t.color : 'var(--muted)' }}>{t.label}</span>
                  </button>
                );
              })}
            </div>
            {secretMode && <p className="text-xs text-center mt-3 font-bold" style={{ color: 'var(--pink)' }}>✦ Modo oscuro: nivel máximo</p>}
          </section>

          {!catalog && <p role="status">Cargando catálogo compartido…</p>}
          <Btn variant="acid" size="xl" full onClick={startGame} disabled={validCount < 2 || !catalog}>
            {validCount < 2 ? 'Mínimo 2 jugadores' : `Comenzar con ${validCount}`}
          </Btn>
        </div></div>
        <SettingsSheet open={sheet === 'settings'} onOpenChange={o => !o && setSheet(null)} />
      </main>
    );
  }

  /* ═════════ JUEGO ═════════ */
  if (winnerId) {
    return (
      <Recap
        winnerId={winnerId}
        players={players}
        stats={stats}
        drinks={drinks}
        gameId="OFFLINE"
        onClose={() => { setPhase('setup'); setWinnerId(null); }}
      />
    );
  }

  const theme = LEVEL_THEME[level];
  const isGolden = card?.type === 'golden';
  const myLives = lives[curId] ?? MAX_LIVES;
  const myTools = tools[curId] || [];
  const alive = getAlivePlayers(players, lives);
  const modal = offlineBlocking || !!twistChoice;

  return (
    <main className={`table-game min-h-dvh flex flex-col ${shake ? 'shake' : ''}`}>
      <TableIdentity />
      <header className="hud">
        <Btn variant="ghost" size="sm" icon aria-label="Salir" onClick={() => { setPhase('setup'); }}>
          <LuArrowLeft size={16} />
        </Btn>
        <div className="flex gap-1 p-1 rounded-2xl" style={{ background: 'rgba(0,0,0,.4)', border: '1px solid var(--line)' }} role="group" aria-label="Nivel">
          {[1, 2, 3].map(n => {
            const th = LEVEL_THEME[n];
            const active = level === n;
            return (
              <button key={n} type="button" aria-pressed={active} aria-label={`Nivel ${n}`} onClick={() => { feel('click'); changeLevel(n); }}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-sm font-black"
                style={{ background: active ? th.color : 'transparent', color: active ? '#1a0a00' : 'var(--muted)', boxShadow: active ? `0 0 16px ${th.color}88` : 'none', border: 0, cursor: 'pointer', transform: active ? 'scale(1.08)' : 'scale(1)', transition: 'all .2s var(--ease-snap)' }}>
                {active ? <PlayerSymbol symbol={th.emoji} size={22} /> : n}
              </button>
            );
          })}
        </div>
        <div className="flex-1 min-w-0 text-center">
          <p className="font-display text-[0.62rem] font-extrabold uppercase truncate" style={{ color: 'var(--accent)' }}>{theme.label}</p>
          <p className="font-mono text-[0.58rem]" style={{ color: 'var(--subtle)' }}>turno {turnCount} · mesa compartida</p>
        </div>
        <Pips lives={myLives} />
        <Btn variant="ghost" size="sm" icon aria-label="Ajustes" onClick={() => setSheet('settings')}>
          <LuHeart size={16} />
        </Btn>
      </header>

      <div className="table-tools px-3 pt-2.5">
        <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
          <Chip icon={<LuLayers size={14} />} label="Comodines" count={myTools.length} onClick={() => setSheet('tools')} />
          <Chip icon={<LuSparkles size={14} />} label="Modos" hot onClick={() => setSheet('party')} />
          <Chip icon={<LuScrollText size={14} />} label="Leyes" count={rules.length} onClick={() => setSheet('rules')} />
          <Chip icon={<LuBeer size={14} />} label="Tragos" onClick={() => setSheet('drinks')} />
          <Chip icon={<LuZap size={14} />} label="Relámpago" on={lightning} onClick={() => setLightning(v => !v)} />
        </div>
        <DesktopTable player={cur} round={turnCount} onDraw={handleDraw} canDraw={!card && !spinning && !modal && !sheet && !forcedForCur} />
      </div>

      <section className="table-stage flex-1 w-full max-w-md mx-auto px-4 py-4 flex flex-col gap-4 justify-center">
        <HeatMeter showHeat={false} happyHour={happyHour} bonds={bonds} players={players} turn={turnCount} />
        {rules.length > 0 && (
          <button type="button" onClick={() => setSheet('rules')} className="banner text-left" style={{ cursor: 'pointer', color: 'var(--paper)' }}>
            <span className="text-lg">📜</span>
            <span className="flex-1 min-w-0 truncate text-[0.78rem]"><b style={{ color: 'var(--accent)' }}>Ley vigente:</b> {rules[rules.length - 1].text}</span>
            {rules.length > 1 && <span className="chip chip-on">+{rules.length - 1}</span>}
          </button>
        )}

        <div style={{ display: card ? 'none' : 'block' }}>
          <div className="text-center mb-4">
            <p className="eyebrow mb-2">{spinning ? 'Sorteando turno…' : 'Es el turno de'}</p>
            <AnimatePresence mode="wait">
              <motion.h2 key={spinning ? 'spin' : curId} initial={{ opacity: 0, y: 14, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -14 }} transition={{ type: 'spring', stiffness: 360, damping: 22 }}
                className="font-display font-black uppercase leading-none whitespace-nowrap" style={{ fontSize: 'clamp(1.8rem, 9vw, 2.7rem)', textShadow: '0 0 34px var(--accent-glow)' }}>
                {spinning ? '· · ·' : cur?.name}
              </motion.h2>
            </AnimatePresence>
          </div>

          <TurnWheel players={players} lives={lives} targetId={curId} active={spinning} initialSpin={turnCount === 0} onSpinChange={setSpinning} />

          {!spinning && !modal && !sheet && !forcedForCur && (
            <DrawActions onDraw={handleDraw} />
          )}
        </div>

        <AnimatePresence mode="wait">
          {card && (
            <motion.div key={card.id} className="flex flex-col gap-4" exit={{ opacity: 0 }}>
              {lightning && (
                <div className="timer-bar" aria-hidden="true">
                  <i style={{ width: `${(lightningTimer / LIGHTNING_SECS) * 100}%`, background: lightningTimer <= 10 ? 'var(--pink)' : 'var(--gold)' }} />
                </div>
              )}
              <p className="text-center eyebrow">Turno de <b style={{ color: 'var(--accent)' }}>{cur?.name}</b></p>
              <TwistBadge card={card} />
              <CardStage card={card} lives={myLives} level={level} />
              {isGolden ? (
                <div className="grid grid-cols-2 gap-3">
                  <Btn variant="acid" onClick={() => handleGolden(true)}>✨ Usar ya</Btn>
                  <Btn variant="ghost" onClick={() => handleGolden(false)}>🌟 Guardar</Btn>
                </div>
              ) : (
                !voteState && (
                  <div className="flex gap-3">
                    <Btn variant="outline" className="btn-pink flex-1" onClick={handleSkip}><LuSkipForward size={15} /> No me atrevo</Btn>
                    <Btn variant="acid" className="flex-1" onClick={handleComplete}><LuCheck size={16} /> Cumplí</Btn>
                  </div>
                )
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <PlayerDock players={players} lives={lives} activeId={curId} myId="" golden={Object.fromEntries(Object.entries(golden).map(([k, v]) => [k, { status: v }]))} drinks={drinks} />

      {/* Capas */}
      <AnimatePresence>
        {toolToast && <ToolToast key="toast" toast={toolToast} />}
        {cinematic && <CocktailCinematic key={`cine-${cinematic.timestamp}`} fx={cinematic} players={players} onDone={() => setCinematic(null)} />}
        {twistChoice && <TwistPicker key="twist" choice={twistChoice} players={players} myId={twistChoice.pid} onPick={handlePickTwist} />}
        {punish && !revanchaState && <PunishWheel key="punish" punish={punish} players={players} myId={punish.loserId} isHost onDone={() => setPunish(null)} />}
        {bondAnnounce && !punish && <BondOverlay key="bond" bond={bondAnnounce} players={players} onDismiss={() => setBondAnnounce(null)} />}
        {levelUpData && <LevelUpOverlay key="lvl" data={levelUpData} />}
        {toolTargeting && <TargetPicker key="target" tool={toolTargeting} players={players} myId={curId} lives={lives} onPick={id => handleUseTool(toolTargeting, id)} onCancel={() => setToolTargeting(null)} />}
        {voteState && <VoteOverlay key="vote" voteState={voteState} players={players} myId="offline" onVote={handleVote} timeLeft={voteTimeLeft} />}
        {duelState && <DuelOverlay key="duel" duelState={duelState} players={players} myId="offline" onVote={handleDuelVote} />}
        {revanchaState && (
          <ReturnOverlay key="rev" state={revanchaState} players={players} myId="offline" onChoice={handleReturnChoice} />
        )}
        {prompt && <PromptOverlay key="prompt" prompt={prompt} onNext={() => setPrompt(p => ({ ...p, text: pick(contentPool(contentConfig, p.kind)) }))} onClose={() => setPrompt(null)} />}
        {bomb && (
          <LocalBomb key="bomb" bomb={bomb} players={alive} onPass={() => setBomb(b => ({ ...b, passes: b.passes + 1 }))}
            onExplode={() => setBomb(b => (b.phase === 'live' ? { ...b, phase: 'pick' } : b))}
            onLoser={id => {
              const updated = loseLife(lives, id, 1);
              setLives(updated);
              bumpStat(id, 'bombs');
              setBomb(b => ({ ...b, phase: 'boom', loserId: id }));
              const pending = checkElimination(id, updated);
              if (pending) setBomb(null);
            }}
            onClose={() => setBomb(null)} />
        )}
        {chaos && !prompt && !bomb && <ChaosOverlay key="chaos" chaos={chaos} onDismiss={() => setChaos(null)} />}
        {water && !chaos && !prompt && !bomb && <WaterOverlay key="water" water={water} myId="offline" alivePlayers={[]} onAck={() => setWater(null)} />}
      </AnimatePresence>

      {/* Sheets */}
      <ToolsSheet open={sheet === 'tools'} onOpenChange={o => !o && setSheet(null)} tools={myTools} streak={dareStreak[curId] || 0} anyFallen={anyFallen} onUse={startToolUse} />
      <RulesSheet open={sheet === 'rules'} onOpenChange={o => !o && setSheet(null)} rules={rules} players={players} isHost
        onAdd={text => setRules(r => [...r, { id: String(Date.now()), text, by: curId }].slice(-5))}
        onRemove={id => setRules(r => r.filter(x => x.id !== id))} />
      <DrinksSheet open={sheet === 'drinks'} onOpenChange={o => !o && setSheet(null)} players={players} drinks={drinks}
        onDrink={(id, d) => { if (d > 0) addDrinks(id, 1); else setDrinks(prev => ({ ...prev, [id]: Math.max(0, (prev[id] || 0) - 1) })); }} />
      <SettingsSheet open={sheet === 'settings'} onOpenChange={o => !o && setSheet(null)} />
      <Sheet open={sheet === 'party'} onOpenChange={o => !o && setSheet(null)} title="Modos sorpresa" subtitle="Para toda la mesa, con un solo celular">
        <div className="bento">
          {[
            { k: 'mlt', e: '🎯', t: 'Quién es más probable', s: 'Todos señalan a la cuenta de 3', cls: 'span-3' },
            { k: 'nhie', e: '🙋', t: 'Yo nunca', s: 'Quien sí lo hizo, bebe', cls: 'span-3' },
            { k: 'bomb', e: '💣', t: 'Papa caliente', s: 'Pasen el celular antes de que explote', cls: 'span-6' },
            { k: 'chaos', e: '🌪️', t: 'Lanzar caos', s: 'Evento sorpresa', cls: 'span-3' },
            { k: 'rules', e: '📜', t: 'Nueva ley', s: 'Dicta una regla', cls: 'span-3' },
          ].map(m => (
            <button key={m.k} className={`tile tile-glow ${m.cls}`} onClick={() => {
              feel('pop', 'medium');
              setSheet(null);
              if (m.k === 'mlt') setPrompt({ kind: 'mlt', text: pick(contentPool(contentConfig, 'mlt')) });
              if (m.k === 'nhie') setPrompt({ kind: 'nhie', text: pick(contentPool(contentConfig, 'nhie')) });
              if (m.k === 'bomb') setBomb({ category: pick(contentPool(contentConfig, 'bomb')), startedAt: Date.now(), explodesAt: Date.now() + 14000 + Math.random() * 18000, passes: 0, phase: 'live' });
              if (m.k === 'chaos') setChaos({ ...pick(contentPool(contentConfig, 'chaos')), key: Date.now() });
              if (m.k === 'rules') setTimeout(() => setSheet('rules'), 250);
            }}>
              <span className="tile-emoji">{m.e}</span>
              <p className="tile-title">{m.t}</p>
              <p className="tile-sub">{m.s}</p>
            </button>
          ))}
        </div>
      </Sheet>
    </main>
  );
}

/* ── chip de acción ── */
/**
 * Chip — Renderiza un acceso de la mesa local con sus indicadores.
 * @param {object} props Propiedades de la vista.
 * @param {import('react').ReactNode} props.icon Icono o símbolo decorativo del control.
 * @param {string} props.label Etiqueta visible del control.
 * @param {number} props.count Cantidad de elementos o valor del contador.
 * @param {boolean} props.on Indica que la opción está activada.
 * @param {boolean} props.hot Indica énfasis de la opción.
 * @param {Function} props.onClick Controlador de activación del botón.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
function Chip({ icon, label, count, on, hot, onClick }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.92 }} onClick={() => { feel('click'); onClick(); }}
      className={`chip shrink-0 ${on ? 'chip-on' : ''}`} style={{ cursor: 'pointer', padding: '0.5rem 0.85rem', borderColor: hot ? 'var(--accent)' : undefined }}>
      {icon} {label}
      {count > 0 && <span className="rounded-full px-1.5 text-[0.6rem] font-black" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}>{count}</span>}
    </motion.button>
  );
}

/* ── "Quién es más probable" / "Yo nunca" en un solo celular ── */
/**
 * PromptOverlay — Presenta una pregunta de minijuego en modo compartido.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.prompt Pregunta activa y fase de resolución local.
 * @param {Function} props.onNext Avanza a la siguiente etapa.
 * @param {Function} props.onClose Solicita el cierre de la vista.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
function PromptOverlay({ prompt, onNext, onClose }) {
  const mlt = prompt.kind === 'mlt';
  return (
    <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="sheet text-center" initial={{ scale: 0.85, y: 30 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 24 }} style={{ borderColor: mlt ? 'var(--acid)' : 'var(--cyan)' }}>
        <span className={`sticker ${mlt ? '' : 'sticker-cyan'}`}>{mlt ? '🎯 ¿Quién es más probable?' : '🙋 Yo nunca'}</span>
        <AnimatePresence mode="wait">
          <motion.h3 key={prompt.text} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }}
            className="font-display text-lg font-black uppercase leading-snug my-5 text-balance">
            {mlt ? `…de ${prompt.text}` : <>Yo nunca… <span className="rainbow-text">{prompt.text}</span></>}
          </motion.h3>
        </AnimatePresence>
        <p className="text-sm font-semibold mb-5" style={{ color: 'var(--muted)' }}>
          {mlt ? 'A la cuenta de 3, todos señalan. El más señalado bebe' : 'Quien sí lo ha hecho, bebe'}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Btn variant="ghost" onClick={onNext}>Otra</Btn>
          <Btn variant={mlt ? 'acid' : 'cyan'} onClick={onClose}>Listo</Btn>
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ── Papa caliente local ── */
/**
 * LocalBomb — Muestra el temporizador y traspaso de la bomba en modo local.
 * @param {object} props Propiedades de la vista.
 * @param {object} props.bomb Estado del minijuego de la bomba.
 * @param {object[]} props.players Participantes de la mesa.
 * @param {Function} props.onPass Pasa el turno, la pregunta o la bomba según el modo.
 * @param {Function} props.onExplode Aplica la expiración de la bomba local.
 * @param {Function} props.onLoser Aplica la consecuencia al jugador que perdió.
 * @param {Function} props.onClose Solicita el cierre de la vista.
 * @returns {import('react').ReactNode} Vista React que se renderiza.
 */
function LocalBomb({ bomb, players, onPass, onExplode, onLoser, onClose }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (bomb.phase !== 'live') return;
    const iv = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(iv);
  }, [bomb.phase]);

  const urgency = Math.min(1, Math.max(0, (now - bomb.startedAt) / (bomb.explodesAt - bomb.startedAt)));
  const tickMs = Math.round(900 - urgency * 720);

  useEffect(() => {
    if (bomb.phase === 'live' && now >= bomb.explodesAt) {
      feel('boom', 'boom');
      onExplode();
    }
  }, [now, bomb, onExplode]);

  useEffect(() => {
    if (bomb.phase !== 'live') return;
    const iv = setInterval(() => feel('bomb', 'tick'), tickMs);
    return () => clearInterval(iv);
  }, [bomb.phase, tickMs]);

  const loser = players.find(p => p.id === bomb.loserId);
  return (
    <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="sheet text-center" initial={{ scale: 0.85, y: 30 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0 }}
        style={{ borderColor: 'var(--orange)', boxShadow: '0 0 70px rgba(255,122,26,.35)' }}>
        <span className="sticker sticker-orange">💣 Papa caliente</span>
        {bomb.phase === 'live' && (
          <>
            <motion.div animate={{ scale: [1, 1.1 + urgency * 0.12, 1], rotate: urgency > 0.6 ? [-4, 4, -4] : 0 }}
              transition={{ duration: Math.max(0.2, tickMs / 1000), repeat: Infinity }} className="text-8xl my-5"
              style={{ filter: `drop-shadow(0 0 ${14 + urgency * 40}px rgba(255,100,26,.9))` }}>💣</motion.div>
            <p className="eyebrow mb-1">Categoría</p>
            <h3 className="font-display text-xl font-black uppercase mb-4 rainbow-text">{bomb.category}</h3>
            <p className="text-sm font-semibold mb-4" style={{ color: 'var(--muted)' }}>Di una palabra y pasa el celular al de al lado. ¡Sin repetir!</p>
            <Btn variant="orange" size="xl" full onClick={() => { feel('pop', 'medium'); onPass(); }}>¡Ya la pasé! ({bomb.passes})</Btn>
          </>
        )}
        {bomb.phase === 'pick' && (
          <>
            <div className="text-7xl my-4">💥</div>
            <h3 className="font-display text-lg font-black uppercase mb-4">¿Quién la tenía?</h3>
            <div className="grid grid-cols-3 gap-2.5">
              {players.map(p => (
                <motion.button key={p.id} whileTap={{ scale: 0.85 }} className="panel-2 flex flex-col items-center gap-1.5 py-3" style={{ cursor: 'pointer', color: 'var(--paper)' }} onClick={() => onLoser(p.id)}>
                  <Avatar player={p} size="md" />
                  <span className="text-[0.7rem] font-bold truncate max-w-full px-1">{p.name}</span>
                </motion.button>
              ))}
            </div>
          </>
        )}
        {bomb.phase === 'boom' && (
          <>
            <motion.div initial={{ scale: 0.2 }} animate={{ scale: [0.2, 1.5, 1.15] }} className="text-8xl my-4">💥</motion.div>
            <div className="flex items-center justify-center gap-2.5 mb-4">
              <Avatar player={loser} size="lg" active />
              <span className="font-bold text-left">{loser?.name}<br /><span style={{ color: 'var(--pink)' }}>pierde una vida</span></span>
            </div>
            <Btn variant="orange" size="xl" full onClick={onClose}>Seguir jugando</Btn>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
