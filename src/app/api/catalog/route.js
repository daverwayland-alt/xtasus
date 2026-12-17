import { getEditor } from '@/features/game/server/auth';
import { getCatalog, saveCatalog } from '@/features/game/server/catalog-store';

export async function GET() {
  return Response.json(await getCatalog(), { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request) {
  if (!(await getEditor())) {
    return Response.json({ error: 'Inicia sesión para guardar contenido compartido.' }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const result = await saveCatalog(body?.config, body?.revision);
  if (result.error) return Response.json({ error: result.error }, { status: result.status });
  return Response.json(result);
}
