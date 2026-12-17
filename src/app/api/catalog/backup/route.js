import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { functionBaseUrl } from '@neon/env';
import { getEditor } from '@/features/game/server/auth';

let storage;

export async function POST() {
  if (!(await getEditor())) return new Response(null, { status: 401 });

  try {
    const response = await fetch(functionBaseUrl('catalogbackup'), {
      headers: { Authorization: 'Bearer ' + process.env.XTASIS_BACKUP_SECRET },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('Catalog function HTTP ' + response.status);
    const snapshot = await response.json();
    if (!Number.isInteger(snapshot.revision)) throw new Error('Invalid catalog snapshot');

    storage ??= new S3Client({
      endpoint: process.env.AWS_ENDPOINT_URL_S3,
      region: process.env.AWS_REGION,
      forcePathStyle: true,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
    const key = { Bucket: 'uploads', Key: 'catalog/revision-' + snapshot.revision + '.json' };
    await storage.send(new PutObjectCommand({ ...key, Body: JSON.stringify(snapshot), ContentType: 'application/json' }));
    const { Body } = await storage.send(new GetObjectCommand(key));
    return new Response(Body.transformToWebStream(), {
      headers: {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json',
        'Content-Disposition': 'attachment; filename="xtasis-catalogo-' + snapshot.revision + '.json"',
      },
    });
  } catch (error) {
    console.error('Catalog backup failed', error.name, error.message);
    return Response.json({ error: 'No se pudo exportar el catálogo.' }, { status: 502 });
  }
}
