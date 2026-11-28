/* ═══════════════════════════════════════════════════════════
   CONTENIDO v3.1 — reto obligatorio, castigos y modos nuevos
   ═══════════════════════════════════════════════════════════ */

/* Cada QUESTIONS_FOR_FORCED_DARE verdades jugadas en la mesa, el siguiente turno es un reto obligatorio. */
export const QUESTIONS_FOR_FORCED_DARE = 3;

/*
  Cartas complemento del reto obligatorio: el jugador elige 1 de 3.
  `effect` mecánico (lo aplica el servidor / el modo offline):
    shot      → +N tragos al contador al elegirla
    extra     → si cumple, encadena otro reto en el mismo turno
    reward    → si cumple, gana un cóctel
    risk      → si cumple +1 vida, si falla pierde 1 vida extra
    share     → reparte N tragos (lo cumplen en la mesa)
    (sin effect) → solo modifica cómo se hace el reto
*/
export const TWISTS = [
  { id: 'tw_shot', emoji: '🥃', title: '+1 shot', text: 'Antes del reto te tomas un shot.', effect: 'shot', n: 1, tone: 'hot' },
  { id: 'tw_double_shot', emoji: '🔥', title: '+2 shots', text: 'Dos shots seguidos, luego el reto.', effect: 'shot', n: 2, tone: 'hot' },
  { id: 'tw_extra', emoji: '➕', title: '+1 reto más', text: 'Si lo cumples, te cae otro reto en el mismo turno.', effect: 'extra', tone: 'hot' },
  { id: 'tw_strip', emoji: '👕', title: '1 prenda menos', text: 'Te quitas una prenda antes de empezar.', tone: 'hot' },
  { id: 'tw_blind', emoji: '🙈', title: 'A ciegas', text: 'Haces el reto con los ojos vendados o cerrados.', tone: 'mid' },
  { id: 'tw_nohands', emoji: '🙌', title: 'Sin manos', text: 'Nada de usar las manos durante el reto.', tone: 'mid' },
  { id: 'tw_fast', emoji: '⏱️', title: 'Contrarreloj', text: 'Tienes 20 segundos o cuenta como fallado.', tone: 'mid' },
  { id: 'tw_accomplice', emoji: '🤝', title: 'Con cómplice', text: 'La mesa elige a alguien que lo hace contigo.', tone: 'mid' },
  { id: 'tw_whisper', emoji: '🤫', title: 'Al oído', text: 'Antes del reto le dices algo sucio al oído a quien elijas.', tone: 'mid' },
  { id: 'tw_share', emoji: '🍻', title: 'Reparte 3', text: 'Si lo cumples repartes 3 tragos como quieras.', effect: 'share', n: 3, tone: 'good' },
  { id: 'tw_reward', emoji: '🍸', title: 'Cóctel premio', text: 'Si lo cumples, la barra te regala un cóctel.', effect: 'reward', tone: 'good' },
  { id: 'tw_risk', emoji: '🎲', title: 'Todo o nada', text: 'Cumples: +1 vida. Fallas: pierdes 1 vida extra.', effect: 'risk', tone: 'good' },
];

/* ── Ruleta de castigo (al decir "no me atrevo") ── */
export const PUNISHMENTS = [
  { id: 'pu_2', emoji: '🥃', text: '2 tragos', drinks: 2 },
  { id: 'pu_3', emoji: '🔥', text: '3 tragos', drinks: 3 },
  { id: 'pu_shot', emoji: '💀', text: 'Shot de fondo', drinks: 1 },
  { id: 'pu_strip', emoji: '👕', text: 'Una prenda menos' },
  { id: 'pu_hand', emoji: '🫦', text: 'Bebes de la mano de quien elija la mesa', drinks: 1 },
  { id: 'pu_lap', emoji: '🪑', text: 'Una ronda sentado en las piernas de alguien' },
  { id: 'pu_slave', emoji: '⛓️', text: 'Eres el mesero de la mesa 2 rondas' },
  { id: 'pu_phone', emoji: '📱', text: 'La mesa lee tu último chat en voz alta' },
  { id: 'pu_dance', emoji: '💃', text: 'Baile sensual de 20 segundos' },
  { id: 'pu_ice', emoji: '🧊', text: 'Hielo por dentro de la ropa' },
  { id: 'pu_mute', emoji: '🤐', text: 'No puedes hablar hasta tu próximo turno' },
  { id: 'pu_free', emoji: '😇', text: '¡Te salvaste! Nada' },
];

/* ── Botella giratoria: reto para la pareja que sale ── */
export const BOTTLE_DARES = [
  '{a} y {b} se dan un beso de 5 segundos donde {a} quiera.',
  '{a} le da un masaje de hombros a {b} durante una ronda.',
  '{a} le susurra a {b} lo que le haría esta noche.',
  '{a} y {b} beben cruzando los brazos.',
  '{b} se sienta en las piernas de {a} hasta el próximo turno.',
  '{a} le quita una prenda a {b} con los dientes.',
  '{a} y {b} se miran a los ojos 30 segundos sin reírse. Quien se ría, bebe.',
  '{a} le hace un body shot a {b}.',
  '{b} elige una parte del cuerpo de {a} para besar.',
  '{a} y {b} intercambian una prenda.',
  '{a} le da de beber a {b} en la boca.',
  '{a} le dice a {b} tres cosas que le prenden de su cuerpo.',
];

/* ── Paranoia: la pregunta solo la ve quien responde ── */
export const PARANOIA_QUESTIONS = [
  '¿Con quién de la mesa te irías a la cama esta noche?',
  '¿Quién de la mesa crees que es el peor besando?',
  '¿Quién crees que tiene el secreto más sucio?',
  '¿A quién de la mesa le has visto el paquete?',
  '¿Quién de aquí crees que sigue enamorado de su ex?',
  '¿Con quién harías un trío… y con quién más?',
  '¿Quién crees que finge en la cama?',
  '¿Quién te parece el más guapo de la mesa?',
  '¿Quién crees que ha mandado más nudes?',
  '¿A quién besarías ahora mismo si nadie viera?',
  '¿Quién de la mesa crees que es el más pervertido?',
  '¿Quién crees que la tiene más grande?',
  '¿De quién de aquí te has imaginado algo sucio?',
  '¿Quién crees que menos aguanta?',
  '¿Quién te ha mirado con más ganas esta noche?',
];

/* ── Silla caliente: preguntas de respaldo si nadie escribe ── */
export const HOTSEAT_SEEDS = [
  '¿Cuál ha sido tu cogida más rara?',
  '¿Qué es lo más atrevido que has hecho en público?',
  '¿Quién de esta mesa te parece más atractivo?',
  '¿Qué fantasía nunca le has contado a nadie?',
  '¿Cuál es tu peor experiencia en una app de citas?',
  '¿Qué es lo que más te prende?',
  '¿Has tenido algo con alguien de esta mesa?',
  '¿Cuál es tu posición favorita y por qué?',
];

/* ── El Impostor: todos ven la palabra menos uno ── */
export const IMPOSTOR_WORDS = [
  { cat: 'Coctel', word: 'Margarita' },
  { cat: 'Coctel', word: 'Piña colada' },
  { cat: 'Lugar para coger', word: 'Baño de antro' },
  { cat: 'Lugar para coger', word: 'Asiento trasero del coche' },
  { cat: 'Lugar para coger', word: 'Playa de noche' },
  { cat: 'Posición', word: 'Perrito' },
  { cat: 'Posición', word: 'Vaquera' },
  { cat: 'Juguete', word: 'Esposas' },
  { cat: 'Juguete', word: 'Venda en los ojos' },
  { cat: 'App', word: 'Grindr' },
  { cat: 'App', word: 'Tinder' },
  { cat: 'Prenda', word: 'Tanga' },
  { cat: 'Prenda', word: 'Jockstrap' },
  { cat: 'Bebida', word: 'Tequila' },
  { cat: 'Bebida', word: 'Mezcal' },
  { cat: 'Fetiche', word: 'Pies' },
  { cat: 'Fetiche', word: 'Uniformes' },
  { cat: 'Lugar', word: 'Sauna' },
  { cat: 'Lugar', word: 'Cuarto oscuro' },
  { cat: 'Comida sexy', word: 'Fresas con crema' },
];

/* ── Reto de clímax (cuando el termómetro de la fiesta llega a 100) ── */
export const CLIMAX_DARES = [
  'Todos se quitan una prenda. Quien se niegue, bebe 3.',
  'Ronda de body shots: cada quien al de su derecha.',
  'Beso en cadena: cada quien besa al de su izquierda donde quiera.',
  'Todos al centro: brindis de fondo y gritan el nombre del más caliente.',
  'Un minuto de baile sensual todos juntos. El que pare, bebe.',
  'Todos señalan al más deseado de la mesa: él reparte 5 tragos.',
];

export const HAPPY_HOUR_MS = 150000;
export const HEAT_MAX = 100;
export const BOND_TURNS = 6;
export const REFLEX_TIMEOUT_MS = 5000;
export const AUCTION_MS = 20000;
export const AUCTION_EXTEND_MS = 5000;
