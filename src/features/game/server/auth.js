import { createNeonAuth } from '@neon/auth/next/server';

let auth;

export function getAuth() {
  return auth ??= createNeonAuth({
    baseUrl: process.env.NEON_AUTH_BASE_URL,
    cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET },
  });
}

export async function getEditor() {
  const { data } = await getAuth().getSession();
  return data?.user ?? null;
}
