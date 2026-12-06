import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body = await req.json() as { appId?: string };
    if (!body.appId || !/^[0-9a-f-]{36}$/i.test(body.appId)) {
      return new Response(JSON.stringify({ error: 'Invalid app request.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const requestClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: userResult } = await requestClient.auth.getUser();
    const userId = userResult.user?.id ?? null;

    const { data: storagePath, error: recordError } = await adminClient.rpc('record_download_secure', {
      p_app_id: body.appId,
      p_user_id: userId,
    });
    if (recordError || typeof storagePath !== 'string') {
      return new Response(JSON.stringify({ error: 'This app is not available for download.' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: signedFile, error: signedError } = await adminClient.storage.from('apks').createSignedUrl(storagePath, 300, {
      download: true,
    });
    if (signedError || !signedFile?.signedUrl) {
      return new Response(JSON.stringify({ error: 'The APK file is temporarily unavailable.' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ url: signedFile.signedUrl }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('download-apk failed', error);
    return new Response(JSON.stringify({ error: 'The download could not be started.' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
