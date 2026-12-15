import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map(value => value.trim()).filter(Boolean);

export const corsHeadersFor = (origin: string | null) => {
  const originHeader = origin && allowedOrigins.includes(origin) ? origin : (allowedOrigins[0] ?? '');
  return {
    'Access-Control-Allow-Origin': originHeader,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-honeypot, x-reminder-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
};

export const json = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), { status, headers: corsHeadersFor(origin) });

export const options = (request: Request) => {
  if (request.method !== 'OPTIONS') return null;
  return new Response('ok', { headers: corsHeadersFor(request.headers.get('origin')) });
};
export const adminClient = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
export const publicClient = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
export const clean = (value: unknown, max: number) => String(value ?? '').replace(/[<>]/g, '').trim().slice(0, max);
export const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export const tokenHash = async (token: string) => {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
};
export const randomToken = () => `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll('-', '');
