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
  if name in ['index.html','studio.css','workspace.js','qrcode.js','camera.webp']:route.fulfill(path=name)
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
   routes=['home','sunday','resources','help','mydashboard','workspace','academy']+p.evaluate('Object.keys(Workspace.pages)')
   for route in routes:
    if role=='anon' and route not in routes[:7] or role!='admin' and route in ['analytics','spotlight']:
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
 p.locator('.signalPath g').first.click()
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
 p.locator('#wsContent form textarea').first.fill('Test instructions')
 p.get_by_role('button',name='Upload',exact=True).click()
 p.wait_for_timeout(100)
 assert 'do not match' in p.locator('#wsContent').text_content()
 p.evaluate("go('directory')")
 p.locator('#wsContent input[type=search]').fill('Missing')
 assert 'No matching records' in p.locator('#wsContent').text_content()
 p.evaluate("go('mydashboard')")
 assert 'Welcome Back, Sample!' in p.locator('#page').text_content()
 p.evaluate("fixture('anon');go('inventory/2')")
 assert p.evaluate("key==='account'")
 p.evaluate("fixture('member');go('inventory/2')")
 qr=p.get_by_text('Passport QR code',exact=True)
 qr.focus()
 p.keyboard.press('Enter')
 p.locator('#wsContent img').wait_for()
 assert p.locator('#wsContent a[href$="#inventory/2"]').count()==1
 assert not p.get_by_text('New technical document',exact=True).count()
 p.evaluate("go('inventory/999')")
 p.get_by_text('No matching records.',exact=True).wait_for()
 p.evaluate("go('workspace')")
 assert p.locator('.departmentFilms a').count()==1
 p.evaluate("go('culture')")
 p.get_by_text('No approved content yet.',exact=True).wait_for()
 assert not p.locator('#wsContent form').count()
 p.evaluate("fixture('admin');go('culture')")
 p.get_by_text('New culture draft',exact=True).click()
 p.locator('#wsContent input').fill('Values')
 p.locator('#wsContent textarea').fill('Test only')
 p.get_by_text('Save draft',exact=True).click()
 p.get_by_text('Draft · Values',exact=True).click()
 p.get_by_text('Approve and publish',exact=True).click()
 p.get_by_text('Approved · Values',exact=True).wait_for()
 p.evaluate("fixture('leader');go('quality')")
 scope=p.locator('#wsContent')
 scope.get_by_text('New quality review',exact=True).click()
 scope.locator('input[type=text]').fill('Test copy')
 for select in scope.locator('select').all()[:7]:
  if select.locator('option[value=yes]').count():select.select_option('yes')
 scope.get_by_text('Save review',exact=True).click()
 scope.get_by_text('Approve',exact=True).click()
 scope.get_by_text('All checks passed · Leader approved',exact=True).wait_for()
 p.evaluate("go('projects')")
 scope.get_by_text('New project',exact=True).click()
 scope.locator('input[type=text]').fill('Test brief')
 scope.locator('textarea').fill('Revision test')
 scope.locator('select').nth(1).select_option('u')
 scope.locator('input[type=date]').fill('2099-01-01')
 scope.get_by_text('Assign project',exact=True).click()
 scope.get_by_text('Add revision',exact=True).click()
 scope.locator('textarea:visible').fill('Review copy')
 scope.get_by_text('Record revision',exact=True).click()
 assert p.evaluate("records.revisions[0].project_id===42")
 p.evaluate("go('handover')")
 scope.get_by_text('New handover',exact=True).click()
 scope.locator('select').last.select_option('u')
 scope.locator('textarea').first.fill('Handover test')
 scope.locator('textarea').last.fill('Open item')
 scope.get_by_text('Send handover',exact=True).click()
 scope.get_by_text('Acknowledge handover',exact=True).click()
 scope.get_by_text('Resolve issue',exact=True).click()
 scope.locator('textarea:visible').fill('Follow-up complete')
 scope.get_by_text('Mark resolved',exact=True).click()
 scope.get_by_text('Resolved · Follow-up complete',exact=True).wait_for()
 p.evaluate("fixture('member');go('brand')")
 assert not scope.locator('form').count()
 p.evaluate("""()=>{fixture('admin');mcClient.rpc=async()=>({data:[{department:'Photography',status:'Ready',issues:1,pending:0,approved:2,waiting:1,updater:'Private Name'}]});go('booth')}""")
 booth=p.locator('dialog.booth')
 booth.get_by_text('Ready',exact=True).wait_for()
 assert 'Private Name' not in booth.inner_text() and 'Sample' not in booth.inner_text()
 assert not booth.locator('button,form,[href="#account"]').count()
 for w in (320,768,1920):
  p.set_viewport_size(dict(width=w,height=900))
  assert booth.evaluate('x=>x.scrollWidth<=x.clientWidth'),w
 p.keyboard.press('Escape')
 p.wait_for_function("location.hash==='#sunday'")
 # Test the diagram with abstract labels, never with installed equipment.
 p.evaluate("""()=>{fixture('member')
 records.signals[0].nodes=[{name:'A',connection:'A → B'},{name:'B',connection:'A → B'},{name:'C'}]
 go('signals')}""")
 p.locator('.signalPath').wait_for()
 assert p.locator('.signalPath path').count()==1
 assert 'Connection unconfirmed' in p.locator('.signalPath').text_content()
 p.locator('.signalPath g').first.focus()
 p.keyboard.press('ArrowDown')
 assert p.locator('.signalInfo h4').text_content()=='B'
 p.evaluate("go('capacity')")
 p.get_by_text('ATEM/Camera department access required.',exact=True).wait_for()
 p.evaluate("fixture('admin');go('capacity')")
 p.locator('.estimate').wait_for()
 for field,value in zip(p.locator('#wsContent input').all(),['10','60','2','20','9']):
  field.fill(value)
 p.locator('.estimate').wait_for()
 assert '10.8 GB' in p.locator('.estimate').text_content()
 assert '50 whole minutes' in p.locator('.estimate').text_content()
 p.locator('#wsContent input').nth(2).fill('1.5')
 assert 'Estimated space' not in p.locator('.estimate').text_content()
 phases=p.evaluate("""()=>{const div=document.createElement('div')
 div.innerHTML=stationPhases(['Arrival','Go live','Complete shutdown','Service handoff'].map(label=>['',label,'']))
 return [...div.querySelectorAll('.guidePhase')].map(x=>x.querySelectorAll('.stationRow').length)}""")
 assert phases==[1,1,1,1]
 p.evaluate("""()=>{fixture('member')
 records.articles=[{id:'a1',title:'Test title',department:'Photography',category:'Camera Operations',solution:'Test answer',symptoms:'Test symptom',updated_at:'2026-01-01',screenshot_id:'f1'},
 {id:'a2',title:'Restricted',department:'Perfect Sound',solution:'Not visible'}]
 records.assets=[{department:'Photography',id:'f1',approved_at:'2026-01-01',name:'Test screenshot',path:'Photography/abc.png'}]
 mcClient.storage.from=()=>({download:async()=>({data:await (await fetch('/camera.webp')).blob()})})
 go('faq')}""")
 p.locator('#wsContent summary').first.click()
 assert 'Restricted' not in p.locator('#wsContent').text_content()
 assert p.locator('#wsContent a[href="#lesson-5-0"]').count()>=1
 p.get_by_text('Read the full answer',exact=True).click()
 p.locator('.reader nav a').nth(1).click()
 assert p.evaluate("document.activeElement.id==='articles/a1/solution'")
 p.locator('.reader summary').click()
 p.wait_for_function("document.querySelector('.reader img')?.naturalWidth>0")
 p.emulate_media(media='print')
 assert p.locator('.reader h2').is_visible() and not p.locator('main header').is_visible()
 assert not p.locator('.reader nav').is_visible()
 p.emulate_media(media='screen')
 p.evaluate("go('articles/a2')")
 p.get_by_text('Article unavailable for your departments.',exact=True).wait_for()
 # Navigation and legacy route regression checks, with no network writes.
 for role in ['member','leader','admin']:
  p.evaluate("role=>fixture(role)",role)
  for route in ['home','mydashboard','sunday','studio','resources','help','team','workspace','assets','brand','incidents','announcements','leadership','operationscenter']:
   p.evaluate('k=>go(k)',route)
   p.wait_for_timeout(55)
   assert p.locator('#side a').count()==(8 if role=='member' else 9)
   if role=='member' and route in ['leadership','operationscenter']:
    assert p.evaluate("key")==('account' if route=='leadership' else 'schedule')
    continue
   assert p.evaluate('key')==route
   assert not p.locator('#wsContent [role=alert]').count()
   links=p.evaluate("""()=>[...document.querySelectorAll('#page a[href^="#"]')].filter(a=>a.getClientRects().length&&!a.closest('.studio-crumb')).map(a=>a.hash)""")
   assert len(set(links))==len(links),(role,route,links)
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   if route=='leadership':
    assert p.locator('.memberAccess').count()==(1 if role=='admin' else 0)
    assert p.locator('#mcOps').get_by_text('Department Requests',exact=True).count()==1
   if route=='incidents':
    assert p.get_by_text('Submit Report',exact=True).count()==1
    assert not p.locator('#mcOps .memberAccess').count()
 p.evaluate("go('tech')")
 assert p.evaluate("key==='resources'")
 p.evaluate("mcMemberPreview=true;go('leadership')")
 assert not p.locator('#side a[href="#leadership"]').count()
 assert not p.locator('.memberAccess').count()
 p.evaluate("mcMemberPreview=false;fixture('member');go('sunday')")
 p.set_viewport_size(dict(width=360,height=800))
 toggle=p.locator('.sectionSwitch button')
 toggle.focus()
 p.keyboard.press('Enter')
 assert p.locator('.sectionNav').is_visible()
 p.keyboard.press('Tab')
 p.keyboard.press('Escape')
 assert not p.locator('.sectionNav').is_visible()
 assert toggle.evaluate('el=>el===document.activeElement')
 toggle.click()
 p.locator('.sectionNav a[href="#schedule"]').click()
 p.locator('#wsContent a[href="#planner"]').click()
 p.locator('#studioEntry').fill('Local planning test')
 p.get_by_text('Save locally',exact=True).click()
 p.evaluate("go('incidents')")
 p.locator('a[href="#incident"]').first.click()
 p.locator('#studioEntry').fill('Local incident test')
 p.get_by_text('Save locally',exact=True).click()
 p.evaluate("go('planner')")
 assert 'Local planning test' in p.locator('#studioEntries').inner_text()
 p.evaluate("go('incident')")
 assert 'Local incident test' in p.locator('#studioEntries').inner_text()
 assert not p.evaluate('records.incidents.length')
 print('errors',errors[:12])
 assert not errors
 p.wait_for_timeout(300);b.close()
