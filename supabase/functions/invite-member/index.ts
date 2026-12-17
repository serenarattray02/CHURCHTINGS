const origin = 'https://churchtings.vercel.app'
const headers = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
}
const reply = (status: number, message: string) => Response.json({message}, {status, headers})

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, {headers})
  if (req.method !== 'POST') return reply(405, 'POST required')
  const authorization = req.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return reply(401, 'Sign in again.')
  const url = Deno.env.get('SUPABASE_URL')!
  const client = {apikey: Deno.env.get('SUPABASE_ANON_KEY')!, authorization}
  try {
    const user = await fetch(url+'/auth/v1/user', {headers:client})
    if (!user.ok) return reply(401, 'Sign in again.')
    const {id} = await user.json()
    if (!id) return reply(401, 'Sign in again.')
    const profile = await fetch(url+'/rest/v1/mc_profiles?select=id&id=eq.'+encodeURIComponent(id)+'&role=eq.admin&suspended=eq.false', {headers:client})
    if (!profile.ok || (await profile.json())[0]?.id !== id) return reply(403, 'Administrator required.')
    const body = await req.json().catch(()=>null)
    const email = typeof body?.email === 'string' ? body.email.trim() : ''
    if (email.length>254 || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email)) return reply(400, 'Enter one valid email address.')
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const invite = await fetch(url+'/auth/v1/invite?redirect_to='+encodeURIComponent(origin+'/'), {
      method:'POST', headers:{apikey:key, authorization:'Bearer '+key, 'Content-Type':'application/json'},
      body:JSON.stringify({email})
    })
    if (invite.ok) return reply(200, 'Invitation sent. The recipient can set a password and request a department.')
    if (invite.status===429) return reply(429, 'Email limit reached. Try again later.')
    if (invite.status===422) return reply(422, 'Check the email and existing member list before retrying.')
    return reply(502, 'Invitation failed. Check the Supabase email settings.')
  } catch {
    return reply(502, 'Could not confirm delivery. Check the member list before retrying.')
  }
})
