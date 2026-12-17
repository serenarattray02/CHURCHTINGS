import assert from 'node:assert/strict'
let handler,admin=false,mode='new',requests=0
const url='https://example.invalid'
const email='qa@example.invalid'
const origin='https://churchtings.vercel.app/'
globalThis.Deno={serve:f=>handler=f,env:{get:k=>k==='SUPABASE_URL'?url:k}}
globalThis.fetch=async(path,opts)=>{
 if(path.endsWith('/user'))return Response.json({id:'one'})
 if(path.includes('/mc_profiles'))return Response.json(admin?[{id:'one'}]:[])
 if(path.endsWith('/mc_member_directory'))return Response.json(mode==='new'?[]:[{id:'two',email,pending:mode!=='registered',suspended:mode==='suspended',role:'member'}])
 assert.equal(opts.headers.apikey,'SUPABASE_SERVICE_ROLE_KEY')
 if(path.endsWith('/admin/users/two'))return Response.json({email,invited_at:'today',last_sign_in_at:mode==='signed'?'today':null})
 assert.equal(JSON.parse(opts.body).email,email)
 requests++
 if(path.includes('/invite?'))return Response.json({},{status:mode==='limit'?429:200})
 assert(path.includes('/admin/generate_link?'))
 assert.equal(JSON.parse(opts.body).type,'invite')
 return Response.json({email,id:'two',email_otp:'exclude',verification_type:'invite',action_link:(mode==='bad'?'https://untrusted.invalid':url)+'/auth/v1/verify?type=invite&token=example&redirect_to='+encodeURIComponent(origin)})
}
await import('../supabase/functions/invite-member/index.ts')
const request=(method='email')=>handler(new Request(url,{method:'POST',headers:{authorization:'Bearer mock'},body:JSON.stringify({email,mode:method})}))
assert.equal((await request()).status,403)
admin=true
assert.equal((await request()).status,200)
mode='pending'
assert.equal((await request()).status,200)
const response=await request('link')
assert.equal(response.headers.get('cache-control'),'no-store')
assert.deepEqual(Object.keys(await response.json()),['link'])
for(mode of ['registered','suspended','signed'])assert.equal((await request('link')).status,409)
assert.equal(requests,3)
mode='limit'
assert.equal((await request()).status,429)
mode='bad'
assert.equal((await request('link')).status,502)
console.log('Invitation function checks passed')
