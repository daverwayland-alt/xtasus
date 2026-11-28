import LobbyClient from '@/features/game/screens/Lobby';

/**
 * LobbyPage — Resuelve el código de ruta y monta el vestíbulo de la sala.
 * @param {object} props Propiedades de la vista.
 * @param {Promise<{id: string}>} props.params Parámetros asíncronos del segmento de Next.js.
 * @returns {Promise<import('react').ReactNode>} Vista React que se renderiza.
 */
export default async function LobbyPage({ params }) {
    const { id } = await params;
    return <LobbyClient gameId={id.toUpperCase()} />;
}
