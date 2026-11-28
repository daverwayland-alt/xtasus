import GameClient from '@/features/game/screens/RoomGame';

/**
 * GamePage — Resuelve el código de ruta y monta la pantalla de una partida sincronizada.
 * @param {object} props Propiedades de la vista.
 * @param {Promise<{id: string}>} props.params Parámetros asíncronos del segmento de Next.js.
 * @returns {Promise<import('react').ReactNode>} Vista React que se renderiza.
 */
export default async function GamePage({ params }) {
    const { id } = await params;
    return <GameClient gameId={id.toUpperCase()} />;
}
