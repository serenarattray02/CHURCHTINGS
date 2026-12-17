"""Run from repository root. No network traffic or production credentials."""
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page(service_workers='block')
 p.set_default_timeout(2000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:errors.append(m.text[:200]) if m.type=='error' else None)
 def serve(route):
  name=urlparse(route.request.url).path.lstrip('/') or 'index.html'
  if name in ['index.html','studio.css','workspace.js','camera.webp']:route.fulfill(path=name)
  else:route.fulfill(body='')
 p.route('**/*',serve)
 p.goto('https://localhost/')
 p.wait_for_timeout(120)
 p.evaluate("""()=>{
 window.fixture=role=>{
 const user={id:'u',role,department:'Photography',display_name:'Sample Person',additional_departments:[]};
 mcShared=role==='anon'?null:user;
 const lib=[{content_key:'library-4',department:'Photography',payload:{courses:{5:{name:'QA',units:[['Unit','Description','Answer','Exercise']]}},stations:{},issues:{}}}];
 installLibrary(mcShared?lib:[]);
 const data=window.records={profiles:[user],department_content:lib,leadership_scope:[{department:'Photography'}],announcements:[{body:'Test',featured:true,created_at:'2026-01-01'}],equipment:[{id:2,name:'QA',department:'Photography',status:'Operational'}],signals:[{department:'Photography',title:'QA',nodes:[{name:'Test',purpose:'QA'}]}],roster:[{service_date:'2099-01-01',department:'Photography',user_id:'u',attendance:'Present',response:'Confirmed'}]};
 mcClient={from(table){let result=data[table.slice(3)]??=[];const q={then(ok){ok({data:result})},upsert(body){return this.insert(body)},insert(body){result.push({...body,id:42,created_at:'2026-01-01',updated_at:'2026-01-01'});return q},update(body){Object.assign(result[0],body);return q},select(){return q},single(){return Promise.resolve({data:result[0]})},range(){return q},order(k){if(table==='mc_training'&&k==='id')throw Error('No training id');return q},limit(){return q},eq(){return q}};return q},rpc:async()=>({data:[user]}),storage:{from:()=>({download:async()=>({error:true}),upload:async()=>({data:{}})})},channel:()=>({on:()=>({subscribe:()=>1})}),removeChannel:()=>{}}
 };
 window.go=k=>{history.replaceState(null,'','#'+k);render()}
 }""")
 for width in (360,768,1440):
  p.set_viewport_size(dict(width=width,height=900))
  for role in ('anon','member','leader','admin'):
   p.evaluate('role=>fixture(role)',role)
   routes=['home','sunday','resources','help','mydashboard']+p.evaluate('Object.keys(Workspace.pages)')
   for route in routes:
    if role=='anon' and route not in routes[:5] or role!='admin' and route in ['analytics','spotlight']:
     assert not p.evaluate('k=>mcRouteAllowed(k)',route)
     continue
    p.evaluate('k=>go(k)',route)
    p.wait_for_timeout(20)
    result=p.evaluate("""()=>[document.documentElement.scrollWidth-innerWidth,document.querySelector('#wsContent [role=alert]')?.textContent,document.querySelectorAll('#wsContent button:not([aria-label]):empty').length]""")
    if result!=[0,None,0]:errors.append([width,role,route,result])
   if role=='admin':
    p.evaluate("go('analytics')")
    with p.expect_download() as dl:p.get_by_text('Export CSV',exact=True).click()
    assert 'media-report' in dl.value.suggested_filename
  print(width,'checked')
 for role in ['member','leader']:
  p.evaluate("role=>{fixture(role);go('home')}",role)
  assert p.locator('.weekly a').count()==3
  assert 'Training' in p.locator('.weekly').text_content()
  assert 'Department Spotlight' in p.locator('.weekly').text_content()
  p.locator('.weekly a[href="#schedule"]').click()
  p.locator('#wsContent form select').first.select_option('Event')
  p.locator('#wsContent form input[type=text]').fill('QA gathering')
  p.locator('#wsContent form button').click()
  p.wait_for_timeout(100)
  assert p.evaluate("records.availability[0].event_name==='QA gathering'")
  p.locator('#wsContent form button').click()
  p.wait_for_timeout(100)
  assert p.evaluate("records.availability[1].event_name==='Sunday Service'")
 p.evaluate("fixture('member');go('suggestions')")
 p.locator('#wsContent textarea').fill('Test')
 p.locator('#wsContent form button').click()
 assert p.evaluate("records.suggestions.length===1")
 p.evaluate("go('analytics')")
 assert p.evaluate("key==='account'")
 p.evaluate("fixture('admin');go('signals')")
 p.locator('#wsContent button').first.click()
 assert 'QA' in p.locator('#wsContent').text_content()
 for route,table in [('inventory','equipment'),('articles','articles'),('debrief','debriefs'),('spotlight','spotlights'),('assets','assets')]:
  p.evaluate('k=>go(k)',route)
  f=p.locator('#wsContent form').first
  f.wait_for(state='attached')
  f.evaluate("""f=>{if(f.closest('details'))f.closest('details').open=true}""")
  for x in f.locator('input,textarea').all():
   typ=x.get_attribute('type')
   if typ=='date':x.fill('2026-01-01')
   elif typ=='checkbox':x.check()
   elif typ=='file':x.set_input_files('icon-192.png')
   else:x.fill('Example')
  count=p.evaluate("t=>records[t]?.length||0",table)
  f.locator('button').click()
  p.wait_for_timeout(120)
  assert p.evaluate("t=>records[t]?.length",table)==count+1,(route,p.locator('#wsContent').text_content()[:180])
  print(route,'form submitted')
 p.evaluate("go('sunday')")
 p.locator('#wsContent select').first.select_option('Ready')
 assert p.evaluate("records.readiness[0].status==='Ready'")
 p.evaluate("go('assets')")
 p.locator('#wsContent details summary').first.click()
 p.locator('#wsContent form input[type=text]').first.fill('Invalid')
 p.locator('#wsContent input[type=file]').set_input_files({'name':'bad.png','mimeType':'image/png','buffer':b'Not an image'})
 p.locator('#wsContent form button').click()
 p.wait_for_timeout(100)
 assert 'do not match' in p.locator('#wsContent').text_content()
 p.evaluate("go('directory')")
 p.locator('#wsContent input[type=search]').fill('Missing')
 assert 'No matching records' in p.locator('#wsContent').text_content()
 p.evaluate("go('mydashboard')")
 assert 'Welcome Back, Sample!' in p.locator('#page').text_content()
 print('errors',errors[:12])
 assert not errors
 p.wait_for_timeout(300);b.close()
