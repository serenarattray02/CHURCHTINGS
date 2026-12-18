const origin = 'https://churchtings.vercel.app'
const newOrigin = 'https://mediacentralny.vercel.app'
Deno.serve(async (req: Request) => {
  const headers = {
    'Access-Control-Allow-Origin': req.headers.get('origin') === newOrigin ? newOrigin : origin,
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store'
  }
  const reply = (status: number, message: string) => Response.json({message}, {status, headers})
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
    const mode = body.mode ?? 'email'
    if (mode !== 'email' && mode !== 'link') return reply(400, 'Unknown invitation method.')
    // Look up status under the caller's own administrator session.
    const directory = await fetch(url+'/rest/v1/rpc/mc_member_directory', {
      method:'POST', headers:{...client,'Content-Type':'application/json'}, body:'{}'
    })
    if (!directory.ok) return reply(403, 'Cannot verify member status. Refresh and try again.')
    const member = (await directory.json()).find((m:{email?:string})=>m.email?.toLowerCase()===email.toLowerCase())
    if (member && (!member.pending || member.suspended || member.removed_at || member.role !== 'member'))
      return reply(409, 'Only active, unregistered members can receive invitations. Registered members can use password reset.')
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const server = {apikey:key, authorization:'Bearer '+key, 'Content-Type':'application/json'}
    if (member) {
      const account = await fetch(url+'/auth/v1/admin/users/'+member.id, {headers:server})
      if (!account.ok) return reply(409, 'Unable to verify this pending invitation.')
      const pending = await account.json()
      if (!pending.invited_at || pending.last_sign_in_at || pending.email_confirmed_at || pending.email?.toLowerCase()!==email.toLowerCase())
        return reply(409, 'This account is not eligible for a registration link.')
    }
    const manual = mode==='link'
    const target = origin+'/'
    const endpoint = manual ? '/admin/generate_link' : '/invite'
    const invite = await fetch(url+'/auth/v1'+endpoint+'?redirect_to='+encodeURIComponent(target), {
      method:'POST', headers:server,
      body:JSON.stringify(manual ? {type:'invite',email,redirect_to:target} : {email})
    })
    if (invite.ok && !manual) return reply(200, 'Supabase accepted the email request. Registration is pending. If it does not arrive, check spam or create a private link.')
    if (invite.ok) {
      const result = await invite.json()
      if (result.verification_type!=='invite' || result.email?.toLowerCase()!==email.toLowerCase() ||
          (member && result.id!==member.id) || result.email_confirmed_at || result.last_sign_in_at ||
          !result.action_link) return reply(409,'No eligible invitation. Refresh the member list.')
      const link = new URL(result.action_link)
      if (link.origin!==new URL(url).origin || link.pathname!=='/auth/v1/verify' ||
          link.searchParams.get('type')!=='invite' || !link.searchParams.get('token') ||
          link.searchParams.get('redirect_to')!==target)
        return reply(502,'Check the Media Central redirect URL in Supabase Auth settings.')
      return Response.json({link:link.href},{headers})
    }
    if (invite.status===429) return reply(429, 'Email limit reached. Wait before retrying or create a private link.')
    if (invite.status===422 || invite.status===409) return reply(409, 'Check the address and registration status before retrying.')
    return reply(502,manual?'Could not create the private link.':'Email request failed. Check the mail provider or create a private link.')
  } catch {
    return reply(502, 'Could not confirm the invitation. Refresh the member list before retrying.')
  }
})
