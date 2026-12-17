import { getAuth } from '@/features/game/server/auth';

export const GET = (request, context) => getAuth().handler().GET(request, context);
export const POST = (request, context) => getAuth().handler().POST(request, context);
