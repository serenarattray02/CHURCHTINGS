// Data is requested with the current member session. All writes are subject to RLS.
const Workspace=(()=>{
const pages={
 quality:['Media Quality Control Center','sunday'],handover:['Production Handover','sunday'],
 booth:['Media Booth Display','sunday'],projects:['Creative Media Project Studio','team'],brand:['Media Brand Library','resources'],
 culture:['Ministry Culture','team'],
 schedule:['My Service Schedule','sunday'],
 inventory:['Equipment Inventory','sunday'],debrief:['Service Debriefs','sunday'],
 assets:['Media Asset Library','resources'],directory:['Team Directory','team'],
 analytics:['Administrator Analytics','sunday'],suggestions:['Suggestions','team'],
 spotlight:['Manage Spotlight','team'],signals:['Equipment Signal Flow Explorer','resources'],faq:['Department FAQs','help'],capacity:['ATEM Storage Calculator','resources'],articles:['Knowledge Base','help']
}
const admin=()=>mcShared?.role==='admin'&&!mcMemberPreview
const manager=()=>admin()||mcShared?.role==='leader'
const allowed=k=>!!mcShared&&(!['analytics','spotlight'].includes(k)||admin())
const names={admin:'Administrator',leader:'Team Leader',member:'Member'}
const node=(p,t,s,c)=>{const x=document.createElement(t);if(s!=null)x.textContent=s;if(c)x.className=c;p.append(x);return x}
const para=(p,s)=>node(p,'p',s)
const row=p=>node(p,'div',null,'row')
function card(p,h){const x=node(p,'section',null,'panel unit');node(x,'h3',h);return x}
function jump(p,k,label){const a=node(p,'a',label||pages[k]?.[0]||index[k]?.name,'btn');a.href='#'+k;return a}
function menu(keys){return '<nav class="wsLinks" aria-label="Workspace">'+keys.filter(allowed).map(k=>link(k,pages[k][0])).join('')+'</nav>'}
function field(p,label,type='text',value='',required=false){
 const l=node(p,'label',label,'wsField')
 const f=node(l,Array.isArray(type)?'select':type==='textarea'?'textarea':'input')
 if(Array.isArray(type))for(const opt of type)f.add(new Option(...(Array.isArray(opt)?opt:[opt,opt])))
 else if(type!=='textarea')f.type=type
 f.required=required
 if(value!==''&&value!=null)f.value=value
 return f
}
function details(p,label,open=false){const d=node(p,'details');node(d,'summary',label);d.open=open;return d}
function form(p,label,spec,save,values={}){
 const f=node(p,'form',null,'wsFields'),inputs={}
 for(const [key,name,type,required] of spec)inputs[key]=field(f,name,type,values[key],required)
 const button=node(f,'button',label,'primary'),state=node(f,'span');state.role='status'
 f.onsubmit=async e=>{
  e.preventDefault();button.disabled=true
  try{
   const body={}
   for(const [k,v] of Object.entries(inputs)){
    const value=v.type==='file'?v.files[0]:v.type==='checkbox'?v.checked:v.value.trim()
    if(v.required&&!value)throw Error('Complete the required fields.')
    body[k]=value||null
   }
   await save(body);if(f.isConnected)render(false)
  }catch(e){state.textContent=e.message}finally{button.disabled=false}
 }
 return inputs
}
async function check(req){const {data,error}=await req;if(error)throw error;return data}
const db=t=>mcClient.from('mc_'+t)
async function read(t,columns='*'){
 const rows=[]
 for(let offset=0;;offset+=500){
  let q=db(t).select(columns)
  if(t==='readiness')q=q.order('service_date').order('service_type').order('department')
  else if(t==='training')q=q.order('user_id').order('lesson_id')
  else q=q.order(t==='department_content'?'content_key':'id')
  const part=await check(q.range(offset,offset+499))
  rows.push(...part);if(part.length<500)return rows
 }
}
async function write(t,body,id){return check((id?db(t).update(body).eq('id',id):db(t).insert(body)).select('id').single())}
async function remove(t,id){await check(db(t).delete().eq('id',id).select('id').single())}
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date())
function sunday(){const d=new Date(today()+'T00:00Z');d.setUTCDate(d.getUTCDate()+(7-d.getUTCDay())%7);return d.toISOString().slice(0,10)}
function nextService(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date(clock(Date.now()).next))}
const departments=m=>[m.department,...(m.additional_departments||[])].filter(Boolean)
const active=m=>!m.removed_at&&!m.suspended
const person=m=>m?.display_name||'Team member'
const uniq=a=>[...new Set(a)]
const newest=(rows,key='created_at')=>rows.sort((a,b)=>String(b[key]).localeCompare(String(a[key])))
const empty=(p,rows,msg='No records yet.')=>{if(!rows.length)para(p,msg)}
function browse(p,items,filters,draw){
 const bar=row(p),search=field(bar,'Search','search')
 const controls=filters.map(([name,key,options])=>[key,field(bar,name,[['All',''],...options])])
 const list=node(p,'div')
 function run(){
  list.replaceChildren()
  const a=items.filter(r=>controls.every(([k,f])=>!f.value||[].concat(r[k]).includes(f.value))&&Object.values(r).join(' ').toLowerCase().includes(search.value.toLowerCase()))
  empty(list,a,'No matching records.');for(const r of a)draw(list,r)
 }
 bar.oninput=run;run()
}
const statuses=['Operational','Needs Inspection','Under Maintenance','Out of Service']
const serviceTypes=['The eXperience Service','Ready@20','Special programs']
const categories=['FreeShow','Projection and Displays','ATEM and Livestream','Camera Operations','PTZ Controllers','Audio and Sound','Lighting','Networking','Equipment Maintenance']
const brandTypes=['Logos','Typography References','Templates','Graphics','Branding Guidelines','Presentation Templates','Social Media Templates','Service Graphics','Event Graphics','Announcement Slides','Lower Thirds','Scripture Graphics']
const assetTypes=['Logos','Typography References','Templates','Graphics','Service Graphics','Announcement Slides','Lower Thirds','Scripture Graphics','Event Graphics','Social Media Templates','Photography','Video Resources','Branding Guidelines','Presentation Templates','Production Documents']
async function context(){
 const id=mcShared.id
 const manage=admin()?mcDepartments:manager()?(await check(db('leadership_scope').select('department').eq('user_id',id))).map(x=>x.department):[]
 return {id,manage,view:uniq([...mcDepartments.filter(mcAllowed),...manage])}
}
const deptFilter=view=>['Department','department',view]
const deptField=ds=>['department','Department',ds,true]
const text=(k,l,req=false)=>[k,l,'textarea',req]
function facts(p,r,spec){for(const [key,label] of spec)if(r[key]){const line=para(p,'');node(line,'strong',label+' · ');line.append(String(r[key]))}}
function publications(p,rows,canEdit,asset){
 const fields=[['title','Title','text',true],text('body',asset?'Technical instructions':'Ministry culture and team values',true)]
 function draft(parent,values={}){
  const target=asset?{equipment_id:asset.id,department:asset.department}:{}
  form(parent,'Save draft',fields,b=>write('publications',{...target,...b}),values)
 }
 const published=newest(rows.filter(x=>x.approved_at),'approved_at')
 const current=asset?published:published.slice(0,1)
 empty(p,current,'No approved content yet.')
 for(const doc of current){
  const section=card(p,doc.title)
  node(section,'p',doc.body,'preserveLines')
 }
 if(!canEdit)return
 draft(details(p,asset?'New technical document':'New culture draft'))
 for(const doc of newest(rows)){
  const box=details(p,(doc.approved_at?'Approved':'Draft')+' · '+doc.title)
  node(box,'p',doc.body,'preserveLines')
  draft(details(box,'Edit as new draft'),doc)
  const buttons=row(box)
  mcAction(buttons,doc.approved_at?'Unpublish':'Approve and publish',async()=>{
   await write('publications',{approved_at:doc.approved_at?null:new Date().toISOString()},doc.id)
   render(false)
  })
  if(!doc.approved_at)mcAction(buttons,'Discard draft',async()=>{
   if(confirm('Discard this draft?')){await remove('publications',doc.id);render(false)}
  })
 }
}
async function culture(p){
 const docs=(await read('publications')).filter(d=>d.equipment_id==null)
 publications(p,docs,admin())
 jump(p,'academy','Continue to training')
}
function preventive(p,r,plans,runs,people,id,lead){
 const tasks=plans.filter(x=>x.equipment_id===r.id)
 if(!lead&&!tasks.length)return
 const box=details(p,'Preventive maintenance · '+tasks.filter(t=>!t.paused&&t.due<=today()).length+' due')
 const members=people.filter(m=>active(m)&&departments(m).includes(r.department))
 const spec=[['operator_id','Operator',[['Choose operator',''],...members.map(m=>[person(m),m.id])],true],['interval_days','Repeat every (days)','number',true],['due','Next due','date',true]]
 function editor(parent,t){
  const f=form(parent,t?'Update schedule':'Schedule task',t?spec:[['task','Task','text',true],...spec],
   b=>write('plans',t?b:{...b,equipment_id:r.id,department:r.department},t?.id),t)
  f.interval_days.min=1;f.interval_days.max=3650
 }
 if(lead)editor(details(box,'New recurring task'))
 for(const t of tasks.sort((a,b)=>a.due.localeCompare(b.due))){
  const panel=card(box,t.task)
  para(panel,(t.paused?'Paused':'Due '+t.due)+' · Every '+t.interval_days+' days · '+(t.operator_id===id?'You':person(members.find(m=>m.id===t.operator_id))))
  if(lead){
   editor(details(panel,'Edit schedule'),t)
   mcAction(panel,t.paused?'Resume':'Pause',async()=>{await write('plans',{paused:!t.paused},t.id);render(false)})
  }
  if(!t.paused&&t.operator_id===id&&t.due<=today())
   form(panel,'Record completion',[text('work','Work performed and issues found',true)],b=>write('runs',{...b,plan_id:t.id,scheduled:t.due}))
  for(const run of newest(runs.filter(a=>a.plan_id===t.id),'completed_at')){
   const entry=details(panel,new Date(run.completed_at).toLocaleDateString()+' · '+(run.reviewed_at?'Reviewed':'Awaiting review'))
   para(entry,(run.operator_id===id?'You':person(people.find(m=>m.id===run.operator_id)))+' · '+run.work)
   if(run.reviewed_at)para(entry,'Follow-up · '+run.follow_up+' · '+new Date(run.reviewed_at).toLocaleDateString())
   if(lead)form(entry,'Save leader review',[text('follow_up','Follow-up action or reason none is needed',true)],b=>write('runs',b,run.id),run)
  }
 }
}
function passport(box,r){
 const url=location.origin+location.pathname+'#inventory/'+r.id
 const link=node(box,'a','Asset ID · MC-'+r.id,'btn')
 link.href=url
 const code=details(box,'Passport QR code')
 code.ontoggle=()=>{
  if(!code.open||code.querySelector('img'))return
  const qr=qrcode(0,'M')
  qr.addData(url);qr.make()
  code.insertAdjacentHTML('beforeend',qr.createImgTag(5,20,'Scan to open this passport after sign-in'))
 }
}
async function inventory(p,{id,manage,view}){
 const target=location.hash.match(/^#inventory\/(\d+)$/)?.[1]
 const [docs,plans,runs,people]=await Promise.all([read('publications'),read('plans'),read('runs'),manage.length?read('profiles'):[]])
 if(target)jump(p,'inventory','All equipment')
 const items=(await read('equipment')).filter(x=>view.includes(x.department)&&(!target||String(x.id)===target)),history=manage.length?await read('maintenance'):[]
 const spec=[['name','Equipment name','text',true],deptField(manage),['category','Category'],['manufacturer','Manufacturer'],['model','Model'],['serial_number','Serial number'],['location','Location'],['condition','Condition'],['status','Operational status',statuses],['last_inspection','Last inspection','date'],['next_maintenance','Next maintenance','date'],text('notes','Technical notes')]
 if(manage.length)form(details(p,'Register equipment'),'Register',spec,b=>write('equipment',{...b,notes:b.notes||''}))
 browse(p,items,[deptFilter(view),['Status','status',statuses]],(list,r)=>{
  const box=details(list,[r.name,r.department,r.status].join(' · '),!!target)
  passport(box,r)
  publications(details(box,'Technical documentation'),docs.filter(d=>d.equipment_id===r.id),manage.includes(r.department),r)
  preventive(box,r,plans,runs,people,id,manage.includes(r.department))
  facts(box,r,spec.slice(2))
  if(manage.includes(r.department)){
   form(details(box,'Edit equipment'),'Save equipment',spec,b=>write('equipment',{...b,notes:b.notes||'',updated_at:new Date().toISOString()},r.id),r)
   const h=details(box,'Maintenance history')
   for(const a of newest(history.filter(x=>x.equipment_id===r.id),'work_date')){const entry=details(h,a.work_date+' · '+a.work);form(entry,'Update record',[['work_date','Date','date',true],text('work','Work performed',true)],b=>write('maintenance',b,a.id),a)}
   form(h,'Record maintenance',[['work_date','Date','date',true],text('work','Work performed',true)],b=>write('maintenance',{...b,equipment_id:r.id}),{work_date:today()})
  }
  form(details(box,'Report issue'),'Submit issue',[text('body','What happened?',true)],b=>write('incidents',{department:r.department,body:r.name+' · '+b.body}))
 })
}
async function debrief(p,{manage,view}){
 const entries=newest((await read('debriefs')).filter(x=>view.includes(x.department)&&(!mcMemberPreview||[x.author,x.assigned_to].includes(mcShared.id))),'service_date')
 const people=manage.length?(await read('profiles')).filter(active):[]
 const spec=[['service_date','Service date','date',true],['service_type','Service',serviceTypes],deptField(view),text('wins','What went well'),text('challenges','Challenges experienced'),text('issues','Technical issues'),text('solutions','Solutions implemented'),text('lessons','Lessons learned'),text('improvements','Recommended improvements'),text('actions','Follow-up actions')]
 const save=(b,id)=>{if(!spec.slice(3).some(([k])=>b[k]))throw Error('Add feedback before submitting.');return write('debriefs',b,id)}
 if(view.length)form(details(p,'Submit service feedback'),'Submit feedback',spec,b=>save(b),{service_date:today()})
 const d=field(p,'Filter by service date','date'),history=node(p,'div')
 function draw(){
  history.replaceChildren()
  browse(history,entries.filter(x=>!d.value||x.service_date===d.value),[deptFilter(view)],(list,r)=>{
   const box=details(list,[r.service_date,r.department,r.service_type,r.status].join(' · '))
   facts(box,r,spec.slice(3))
   if(r.assigned_to)para(box,'Assigned to '+(r.assigned_to===mcShared.id?'you':person(people.find(m=>m.id===r.assigned_to))))
   if(manage.includes(r.department)){
    const options=[['Unassigned',''],...people.filter(m=>departments(m).includes(r.department)).map(m=>[person(m),m.id])]
    form(details(box,'Review and assign'),'Save review',[...spec.filter(([k])=>k!=='department'),['assigned_to','Assigned person',options],['status','Completion',['Open','In Progress','Completed']]],b=>save(b,r.id),r)
   }
  })
 }
 d.onchange=draw;draw()
}
async function suggestions(p,{id}){
 const options=['Website Improvements','Training Improvements','Equipment','Sunday Operations','Department Processes','General Feedback']
 const states=['Submitted','Under Review','Approved','In Progress','Completed','Declined']
 form(p,'Submit suggestion',[['category','Category',options],text('body','Suggestion',true)],b=>write('suggestions',b))
 const items=newest((await read('suggestions')).filter(r=>admin()||r.author===id))
 browse(p,items,[['Status','status',states]],(list,r)=>{
  const c=card(list,r.category+' · '+r.status);para(c,r.created_at.slice(0,10));para(c,r.body)
  if(admin())form(c,'Save status',[['status','Status',states]],b=>write('suggestions',b,r.id),r)
 })
}
const articleFields=[text('symptoms','Symptoms'),text('diagnosis','Diagnostic steps'),text('solution','Recommended solution',true),text('fallback','Emergency fallback'),['equipment','Related equipment'],text('escalation','Escalation guidance')]
const articleKey=r=>r.route||r.id
async function libraryArticles(view){
 const items=(await read('articles')).filter(x=>view.includes(x.department))
 fixes.forEach(([title,solution],i)=>{
  if(!mcRouteAllowed('fix-'+i))return
  const cat=categoriesMap(i,title)
  items.push({title,solution,fallback:backups[i],symptoms:aliases[i],category:cat,department:cat===categories[5]?'Perfect Sound':categories.indexOf(cat)<2?'Project Projection':'ATEM/Camera',route:'fix-'+i,escalation:'Confirm changes with the department lead before changing live connections.'})
 })
 return items.filter(r=>view.includes(r.department))
}
function articleEditor(parent,manage,images,r){
 const spec=[deptField(ordered(manage)),['category','Category',categories],['title','Title','text',true],...articleFields,['screenshot_id','Approved screenshot',[]]]
 const f=form(parent,r?'Save article':'Publish article',spec,b=>write('articles',b,r?.id),r)
 function options(){
  f.screenshot_id.replaceChildren(new Option('No screenshot',''))
  for(const a of images.filter(a=>a.department===f.department.value))
   f.screenshot_id.add(new Option(a.name,a.id,false,r?.screenshot_id===a.id))
 }
 f.department.onchange=options
 options()
}
function focusHeading(el){
 el.focus({preventScroll:true})
 el.scrollIntoView({block:'start'})
}
function readingPage(p,r,images,manage){
 const doc=node(p,'article',null,'reader')
 const base='articles/'+articleKey(r)
 const title=node(doc,'h2',r.title)
 title.tabIndex=-1
 para(doc,[r.department,r.category,r.updated_at?.slice(0,10)].filter(Boolean).join(' · '))
 const toc=node(doc,'nav',null,'wsLinks')
 toc.setAttribute('aria-label','Table of contents')
 const content=node(doc,'div')
 function heading(key,label){
  const h=node(content,'h3',label)
  h.id=base+'/'+key;h.tabIndex=-1
  const a=jump(toc,h.id,label)
  a.onclick=e=>{
   if(e.ctrlKey||e.metaKey||e.shiftKey)return
   e.preventDefault();e.stopPropagation()
   history.replaceState(null,'',a.hash);focusHeading(h)
  }
 }
 for(const [key,label] of articleFields)if(r[key]){
  heading(key,label)
  node(content,'p',String(r[key]),'preserveLines')
 }
 const shot=images.find(x=>x.department===r.department&&x.id===r.screenshot_id)
 if(shot){
  heading('image','Screenshot')
  const frame=details(content,'Expand screenshot · '+shot.name)
  frame.ontoggle=async()=>{
   if(!frame.open||frame.dataset.loaded)return
   frame.dataset.loaded='true'
   try{
    await preview(frame,'mc-assets',shot.path,shot.name)
    if(!frame.querySelector('img'))throw Error()
   }catch{para(frame,'Screenshot unavailable. Reopen the article to retry.')}
  }
 }
 const bar=row(doc)
 mcAction(bar,'Print article',()=>window.print())
 if(r.route)jump(bar,r.route,'Open troubleshooting guide')
 if(!r.route&&manage.includes(r.department))articleEditor(details(p,'Edit article'),manage,images,r)
 const section=location.hash.slice(1)
 focusHeading(section.startsWith(base+'/')&&document.getElementById(section)||title)
}
async function articles(p,{manage,view}){
 const [items,assets]=await Promise.all([libraryArticles(view),read('assets')])
 const images=assets.filter(a=>a.approved_at&&view.includes(a.department)&&/\.(png|jpg|webp)$/i.test(a.path))
 const target=location.hash.split('/')[1]
 if(target){
  jump(p,'articles','All articles')
  const item=items.find(r=>articleKey(r)===target)
  if(!item)return para(p,'Article unavailable for your departments.')
  return readingPage(p,item,images,manage)
 }
 jump(p,'help','Existing troubleshooting guides')
 jump(p,'faq')
 if(mcAllowed('Project Projection'))jump(p,'freeshow')
 if(manage.length)articleEditor(details(p,'Add article'),manage,images)
 browse(p,items,[deptFilter(ordered(view)),['Category','category',categories]],(list,r)=>{
  const c=details(list,r.title+' · '+r.category)
  jump(c,'articles/'+articleKey(r),'Reading mode')
  facts(c,r,articleFields)
  if(r.route)jump(c,r.route,'Open guide')
  else{
   para(c,'Updated '+r.updated_at.slice(0,10))
   if(manage.includes(r.department))articleEditor(details(c,'Edit article'),manage,images,r)
  }
 })
}
async function faq(p,{view}){
 const items=await libraryArticles(view)
 empty(p,view,'No approved departments yet.')
 for(const d of ordered(view)){
  const box=card(p,d)
  const questions=items.filter(r=>r.department===d)
  for(const r of questions){
   const q=details(box,'How do I troubleshoot “'+r.title+'”?')
   para(q,r.fallback||r.solution)
   jump(q,'articles/'+articleKey(r),'Read the full answer')
   if(r.route)jump(q,r.route,'Troubleshooting guide')
  }
  const training=details(box,'Where can I practice '+d+' skills?')
  tracks.forEach((t,i)=>{
   if(courseDepartments[i]!==d||!mcRouteAllowed('track-'+i))return
   if(t.units.length){
    const first=details(box,'What should I practice first in '+t.name+'?')
    para(first,t.units[0][1])
    jump(first,'lesson-'+i+'-0',t.units[0][0])
   }
   jump(training,'track-'+i,t.name)
   t.units.forEach(([name],j)=>jump(training,'lesson-'+i+'-'+j,name))
  })
  if(!training.querySelector('a'))para(training,'No department lessons published yet.')
  const stationsForTeam=stationKeys.filter(k=>stationDepartments[k]===d&&mcRouteAllowed(k))
  if(stationsForTeam.length){
   const q=details(box,'What should I do before and after service?')
   for(const k of stationsForTeam)jump(q,k,stations[k].name)
  }
  if(d==='ATEM/Camera')jump(box,'capacity','How much recording space will I need?')
  if(!questions.length)para(box,'No troubleshooting articles published yet.')
 }
}
function categoriesMap(i,title){
 if(/PTZ/i.test(title))return categories[4]
 return categories[[1,2,3,2,5,0,0,0,3,3,2,2,1][i]]
}
function drawPath(box,nodes){
 const svg=(parent,tag,attrs)=>{
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v)
  parent.append(el);return el
 }
 const diagram=svg(box,'svg',{viewBox:'0 0 320 '+nodes.length*100,role:'group','aria-label':'Signal path in documented order',class:'signalPath'})
 const info=node(box,'section',null,'signalInfo')
 info.setAttribute('aria-live','polite')
 const controls=[]
 function show(i){
  controls.forEach((el,j)=>el.setAttribute('aria-pressed',String(i===j)))
  info.replaceChildren()
  node(info,'h4',nodes[i].name)
  facts(info,nodes[i],[['purpose','Purpose'],['connection','Connection'],['setup','Setup'],['problem','Common problem'],['diagnosis','Troubleshooting'],['fallback','Fallback']])
 }
 nodes.forEach((n,i)=>{
  const top=i*100+4,prev=nodes[i-1]
  if(prev){
   // Both source records must explicitly describe this directed edge.
   const matches=x=>{
    const chain=(x.connection||'').split('→').map(s=>s.trim())
    return chain.some((v,j)=>v===prev.name&&chain[j+1]===n.name)
   }
   if(matches(prev)&&matches(n))svg(diagram,'path',{d:'M160 '+(top-36)+' v30 m-7 -8 l7 8 7 -8',stroke:'#ffabad','stroke-width':3,fill:'none'})
   else svg(diagram,'text',{x:160,y:top-14,'text-anchor':'middle',fill:'#ffd6ba'}).textContent='Connection unconfirmed'
  }
  const g=svg(diagram,'g',{tabindex:0,role:'button','aria-label':(i+1)+' · '+n.name,transform:'translate(6 '+top+')'})
  controls.push(g)
  svg(g,'rect',{width:308,height:64,rx:10})
  const label=svg(g,'text',{x:154,y:38,'text-anchor':'middle',fill:'white'})
  label.textContent=(i+1)+'   '+n.name
  if(label.textContent.length>28){label.setAttribute('textLength','276');label.setAttribute('lengthAdjust','spacingAndGlyphs')}
  g.onclick=()=>show(i)
  g.onkeydown=e=>{
   if(['Enter',' '].includes(e.key)){e.preventDefault();show(i)}
   if(['ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault()
    const next=(i+(e.key==='ArrowDown'?1:-1)+nodes.length)%nodes.length
    controls[next].focus();show(next)
   }
  }
 })
 show(0)
}
async function signals(p,{view}){
 para(p,'Arrows show connections documented at both ends in the department library. Confirm physical labels with your lead. This view does not monitor equipment.')
 jump(p,'articles','Technical articles')
 const [signals,items]=await Promise.all([read('signals'),libraryArticles(view)])
 const paths=signals.filter(r=>view.includes(r.department)&&Array.isArray(r.nodes)&&r.nodes.length).sort((a,b)=>a.department.localeCompare(b.department))
 empty(p,paths,'No documented signal paths for your departments.')
 for(const r of paths){
  const c=card(p,r.title)
  para(c,r.department)
  drawPath(node(c,'div',null,'signalLayout'),r.nodes)
  const docs=details(c,'Department documentation')
  for(const item of items.filter(x=>x.department===r.department))jump(docs,'articles/'+articleKey(item),item.title)
  for(const k of stationKeys.filter(k=>stationDepartments[k]===r.department&&mcRouteAllowed(k)))jump(docs,k,stations[k].name)
  if(!docs.querySelector('a'))para(docs,'No linked guides available.')
  if(r.department==='ATEM/Camera')jump(c,'capacity')
 }
}
function capacity(p,{view}){
 if(!view.includes('ATEM/Camera'))return para(p,'ATEM/Camera department access required.')
 const c=card(p,'Recording capacity estimate')
 para(c,'Enter your own recording settings. Count every recorded stream, including program if recorded separately. Use the average bitrate per stream.')
 const inputs=row(c)
 function numeric(label,min,max,step='any'){
  const f=field(inputs,label,'number','',true)
  Object.assign(f,{min,max,step});return f
 }
 const rate=numeric('Bitrate per feed · Mb/s',0.001,1000000)
 const duration=numeric('Recording duration · minutes',0.01,1000000)
 const count=numeric('Recorded feeds',1,1000,1)
 const allowance=numeric('Extra storage allowance · %',0,1000)
 const disk=numeric('Available space · GB (optional)',0,1e12)
 disk.required=false
 const out=node(c,'output',null,'estimate')
 out.setAttribute('aria-live','polite')
 const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:3})
 const gb=n=>n>0&&n<0.001?'<0.001':fmt(n)
 function calculate(){
  if(![rate,duration,count,allowance,disk].every(f=>f.validity.valid)){
   out.textContent='Enter positive bitrate, minutes and whole feeds. Use 0 or more for extra space and allowance.';return
  }
  const mbps=rate.valueAsNumber*count.valueAsNumber
  const perMinute=mbps*60/8000*(1+allowance.valueAsNumber/100)
  const total=perMinute*duration.valueAsNumber
  const minutes=Number((disk.valueAsNumber/perMinute).toPrecision(14))
  out.textContent='Estimated space · '+gb(total)+' GB with allowance\nCombined recording rate · '+gb(mbps/8)+' MB/s'
  if(disk.value!=='')out.textContent+='\nEstimated capacity · '+fmt(Math.floor(minutes))+' whole minutes · '+(duration.valueAsNumber<=minutes?'Fits estimate':'Short by '+gb(total-disk.valueAsNumber)+' GB')
 }
 inputs.oninput=calculate;calculate()
 para(c,'Decimal GB = Mb/s × feeds × seconds ÷ 8,000, plus the selected percentage. Variable bitrate, audio and file overhead can change actual usage.')
 para(c,'This estimate cannot verify ISO support, simultaneous feed limits, codec settings or sustained drive write speed. Check your model and approved media specifications before recording.')
 jump(c,'signals')
}
let urls=[],channel,interval,epoch=0
function cleanup(){
 epoch++;clearInterval(interval)
 if(channel){mcClient.removeChannel(channel);channel=null}
 urls.forEach(url=>URL.revokeObjectURL(url));urls=[]
}
function localURL(blob){const url=URL.createObjectURL(blob);urls.push(url);return url}
async function preview(p,bucket,path,alt,video=false){
 const generation=epoch
 const {data,error}=await mcClient.storage.from(bucket).download(path)
 if(error||!p.isConnected||generation!==epoch)return
 const image=node(p,video?'video':'img');image.alt=alt;image.controls=true;image.src=localURL(data)
}
async function directory(p,{id,manage}){
 const members=(await read('profiles','id,display_name,role,department,additional_departments,removed_at,suspended')).filter(m=>!m.removed_at&&(admin()||m.id===id||active(m)&&departments(m).some(d=>manage.includes(d)))).map(m=>({...m,departments:departments(m)}))
 if(!manager())para(p,'Your profile is visible here. Other profiles are restricted to authorized leadership.')
 browse(p,members,[['Department','departments',mcDepartments],['Role','role',Object.entries(names).map(([k,v])=>[v,k])]],(list,m)=>{
  const c=card(list,person(m));c.classList.add('wsPerson')
  preview(c,'mc-avatars',m.id+'/avatar',person(m))
  para(c,[names[m.role],m.department||'Unassigned',...(m.additional_departments||[])].join(' · '))
 })
}
const mime={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','video/mp4':'mp4','application/pdf':'pdf','application/vnd.openxmlformats-officedocument.presentationml.presentation':'pptx'}
async function upload(file,bucket,folder=''){
 const ext=mime[file.type],portrait=bucket==='mc-spotlight'
 const limit=portrait?5:50
 if(!ext||portrait&&!file.type.startsWith('image/')||!file.size||file.size>limit*1024*1024)throw Error('Choose an allowed file up to '+limit+' MB.')
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer())
 const signature={png:[137,80,78,71],jpg:[255,216,255],webp:[87,69,66,80],pdf:[37,80,68,70],mp4:[102,116,121,112],pptx:[80,75,3,4]}[ext]
 if(!signature.every((v,i)=>bytes[i+({webp:8,mp4:4}[ext]||0)]===v))throw Error('The file contents do not match the selected type.')
 const path=folder+crypto.randomUUID()+'.'+ext
 await check(mcClient.storage.from(bucket).upload(path,file,{cacheControl:'0',upsert:false}))
 return path
}
async function withFile(table,bucket,b,folder){
 const file=b.file;delete b.file
 const path=file?await upload(file,bucket,folder):null
 try{await write(table,{...b,[table==='assets'?'path':'photo']:path})}
 catch(e){if(path)await mcClient.storage.from(bucket).remove([path]);throw e}
}
function erase(p,table,bucket,r){
 mcAction(p,'Remove',async()=>{
  if(!confirm('Remove this entry and its file?'))return
  await remove(table,r.id)
  const path=r.path||r.photo
  if(path)await check(mcClient.storage.from(bucket).remove([path]))
  render(false)
 })
}
async function assets(p,{manage,view},brandOnly=false){
 const types=brandOnly?brandTypes:assetTypes
 jump(p,brandOnly?'assets':'brand')
 if(manage.length)para(p,'Uploads remain private to leadership until approved. Editing usage instructions withdraws approval.')
 if(manage.length){
  const f=form(details(p,'Upload asset'),'Upload',[deptField(ordered(manage)),['name','Asset name','text',true],['category','Category',types],['version','Version'],text('description','Usage instructions',true),['file','Image, MP4, PDF or PPTX up to 50 MB','file',true]],b=>withFile('assets','mc-assets',b,b.department.replace('/','_')+'/'))
  f.file.accept=Object.keys(mime).join(',')
 }
 const files=(await read('assets')).filter(r=>view.includes(r.department)&&(manage.includes(r.department)||r.approved_at)&&(!brandOnly||brandTypes.includes(r.category)))
 browse(p,newest(files),[deptFilter(ordered(view)),['Category','category',types]],(list,r)=>assetCard(list,r,manage))
}
function assetCard(list,r,manage){
  const c=card(list,r.name);para(c,[r.department,r.category,r.version,r.created_at.slice(0,10)].filter(Boolean).join(' · '));if(r.description)para(c,r.description)
  const ext=r.path.split('.').pop(),bar=row(c)
  if(['png','jpg','webp','mp4'].includes(ext))mcAction(bar,'Preview',()=>{if(!c.querySelector('img,video'))return preview(c,'mc-assets',r.path,r.name,ext==='mp4')})
  mcAction(bar,'Download',async()=>{
   const file=await check(mcClient.storage.from('mc-assets').download(r.path))
   if(!c.isConnected)return
   const a=document.createElement('a');a.download=r.name+'.'+ext;a.href=localURL(file);a.click()
  })
  para(c,r.approved_at?'Approved':'Awaiting approval')
  if(manage.includes(r.department)){
   form(details(c,'Edit usage instructions'),'Save instructions',[text('description','Usage instructions',true)],b=>write('assets',b,r.id),r)
   release(bar,'assets',r)
   erase(bar,'assets','mc-assets',r)
  }
}
async function spotlight(p){
 const f=form(p,'Publish recognition',[['name','Member name','text',true],deptField(mcDepartments),['achievement','Contribution','text',true],['recognition_date','Recognition date','date',true],text('description','Short description'),['file','Approved photo up to 5 MB','file'],['consent','I have permission to publish this name, contribution and any photo on the public homepage.','checkbox',true]],b=>withFile('spotlights','mc-spotlight',b,''),{recognition_date:today()})
 f.file.accept='image/jpeg,image/png,image/webp'
 for(const r of await read('spotlights'))erase(card(p,r.name+' · '+r.achievement),'spotlights','mc-spotlight',r)
}
async function home(p){
 const spot=card(p,'Media Team Spotlight')
 const news=card(p,'Featured Announcements')
 if(!mcClient){para(spot,'Connect to view team recognition.');para(news,'Connect to view announcements.');return}
 const records=await check(db('spotlights').select('name,department,achievement,recognition_date,description,photo').eq('consent',true).order('recognition_date',{ascending:false}).limit(3))
 empty(spot,records,'No recognitions published yet.')
 for(const r of records){
  if(r.photo)preview(spot,'mc-spotlight',r.photo,r.name)
  node(spot,'h4',r.name+' · '+r.department);para(spot,r.achievement+' · '+r.recognition_date);if(r.description)para(spot,r.description)
 }
 if(!mcShared){jump(news,'account','Sign in for team announcements');return}
 const newsItems=await check(db('announcements').select('body').eq('featured',true).order('created_at',{ascending:false}).limit(3))
 empty(news,newsItems,'No featured announcements.');newsItems.forEach(a=>para(news,a.body))
}
const readiness=['Not Started','Preparing','Ready','Technical Issue','Service In Progress','Completed']
async function command(p,ctx){
 const {view,manage,id}=ctx
 const [roster,gear,incidents,people]=await Promise.all(['roster','equipment','incidents','profiles'].map(t=>read(t)))
 const bar=row(p),day=field(bar,'Service date · New York','date',sunday())
 const board=node(p,'div',null,'wsGrid'),assign=card(board,'Assignments & Attendance'),ready=card(board,'Department Readiness')
 const issues=card(board,'Technical Issues'),equipment=card(board,'Equipment Readiness')
 const byDept=x=>view.includes(x.department)
 const open=incidents.filter(a=>byDept(a)&&!a.resolved&&(!mcMemberPreview||a.user_id===id))
 empty(issues,open,'No open reports visible.');open.forEach(a=>para(issues,a.department+' · '+a.body))
 const items=gear.filter(byDept);empty(equipment,items);items.forEach(a=>para(equipment,a.name+' · '+a.status))
 jump(equipment,'inventory','Inventory & issue reporting')
 jump(issues,'articles','Emergency fallbacks');jump(issues,'help','Troubleshooting')
 const service=$('service')
 let sequence=0
 async function refresh(){
  if(!day.value||!p.isConnected)return
  const token=++sequence
  const data=await check(db('readiness').select('*').eq('service_date',day.value).eq('service_type',service.value))
  if(token!==sequence||!p.isConnected)return
  ready.replaceChildren();node(ready,'h3','Department Readiness')
  const ds=mcDepartments.slice(0,4).filter(d=>view.includes(d))
  empty(ready,ds,'No production department assigned.')
  for(const department of ds){
   const r=data.find(a=>a.department===department),line=node(ready,'div',null,'wsLine')
   node(line,'strong',department)
   if(manage.includes(department)){
    const select=field(line,'Status',readiness,r?.status)
    select.onchange=async()=>{
     select.disabled=true
     try{await check(db('readiness').upsert({department,service_type:service.value,service_date:day.value,status:select.value},{onConflict:'service_date,service_type,department'}))}
     catch(e){alert(e.message)}finally{safeRefresh()}
    }
   }else para(line,r?.status||readiness[0])
   if(r)node(line,'small',(r.updater||'Team lead')+' · '+new Date(r.updated_at).toLocaleString())
  }
 }
 const safeRefresh=()=>refresh().catch(e=>{ready.textContent=e.message})
 function draw(){
  assign.replaceChildren();node(assign,'h3','Assignments & Attendance')
  const jobs=roster.filter(a=>a.service_date===day.value&&(a.user_id===id||manage.includes(a.department)))
  empty(assign,jobs,'No assignments for this date.')
  for(const a of jobs){
   const line=node(assign,'div',null,'wsLine')
   para(line,[a.event_name,a.department,person(people.find(m=>m.id===a.user_id)),a.response,a.attendance,a.checked_in_at?'Checked in':null].filter(Boolean).join(' · '))
   const bar=row(line)
   const save=async req=>{await check(req);Object.assign(a,(await check(db('roster').select('*').eq('id',a.id).single())));draw()}
   if(a.user_id===id)for(const answer of ['Confirmed','Unavailable'])mcAction(bar,answer,()=>save(mcClient.rpc('mc_respond_roster',{assignment_id:a.id,answer})))
   if(manage.includes(a.department)){
    const att=field(bar,'Attendance',['Not Recorded','Present','Late','Absent'],a.attendance)
    mcAction(bar,'Save',()=>save(db('roster').update({attendance:att.value}).eq('id',a.id)))
   }
  }
  jump(assign,'operationscenter','Manage roster');safeRefresh()
 }
 day.onchange=draw;service.addEventListener('change',safeRefresh);draw()
 channel=mcClient.channel('service-'+epoch).on('postgres_changes',{event:'*',schema:'public',table:'mc_readiness'},safeRefresh).subscribe()
 interval=setInterval(()=>{if(!document.hidden&&!ready.contains(document.activeElement))safeRefresh()},60000)
}
function trainingProgress(person,lessons,libraries,department){
 const assigned=department?[department]:person.role==='admin'?mcDepartments:departments(person)
 const ids=new Set()
 for(const r of libraries)if(assigned.includes(r.department))
  for(const [i,t] of Object.entries(r.payload.courses||{}))t.units.forEach((_,j)=>ids.add('lesson-'+i+'-'+j))
 const done=lessons.filter(x=>x.user_id===person.id&&ids.has(x.lesson_id)).length
 return [done,ids.size]
}
const percent=(n,total)=>total?Math.round(n*100/total)+'%':'No data'
function metrics(p,data){
 const g=node(p,'div',null,'wsStats')
 for(const [label,value] of Object.entries(data)){const x=node(g,'div');node(x,'small',label);node(x,'strong',value)}
}
function attendance(rows){const known=rows.filter(r=>['Present','Late','Absent'].includes(r.attendance));return percent(known.filter(x=>x.attendance!=='Absent').length,known.length)}
async function dashboard(p,{id,manage,view}){
 const [roster,news,gear,incidents,tasks]=await Promise.all(['roster','announcements','equipment','incidents','debriefs'].map(t=>read(t)))
 const jobs=roster.filter(a=>a.service_date>=today()).sort((a,b)=>a.service_date.localeCompare(b.service_date))
 const grid=node(p,'div',null,'wsGrid')
 const next=card(grid,'Next Sunday Service');para(next,nextService()+' · 9:15 AM arrival · 10:30 AM ET service')
 const personal=jobs.filter(a=>a.user_id===id)
 empty(next,personal,'No upcoming assignments.')
 for(const r of personal)para(next,[r.service_date,r.event_name,r.department,r.response].join(' · '))
 jump(next,'schedule');jump(next,'sunday','Sunday Operations')
 const learn=card(grid,'Continue Learning')
 const ids=Object.keys(index).filter(k=>k.startsWith('lesson-')&&mcRouteAllowed(k)),done=ids.filter(k=>mcSharedDone.includes(k))
 const last=get('last',''),resume=ids.includes(last)&&!done.includes(last)?last:ids.find(k=>!done.includes(k))
 if(mcSyncError)para(learn,mcSyncError)
 else if(ids.length){para(learn,percent(done.length,ids.length)+' · '+done.length+' of '+ids.length+' approved lessons');const progress=node(learn,'progress');progress.max=ids.length;progress.value=done.length;progress.setAttribute('aria-label','Lesson completion')}
 else para(learn,'No approved lessons yet.')
 jump(learn,resume||'academy')
 const todo=card(grid,'My Responsibilities'),assigned=tasks.filter(x=>view.includes(x.department)&&x.assigned_to===id&&x.status!=='Completed')
 empty(todo,assigned,'No open follow-up actions.')
 assigned.forEach(t=>para(todo,t.department+' · '+(t.actions||t.status)))
 jump(todo,'debrief')
 const updates=card(grid,'Recent Announcements');empty(updates,news)
 newest(news).slice(0,4).forEach(x=>para(updates,x.body))
 const inv=card(grid,'Equipment Readiness'),items=gear.filter(x=>view.includes(x.department));empty(inv,items)
 items.forEach(x=>para(inv,[x.department,x.name,x.status].join(' · ')));jump(inv,'inventory')
 if(!manager())return
 const [people,requests,ready]=await Promise.all(['profiles','department_requests','readiness'].map(t=>read(t)))
 const scoped=r=>manage.includes(r.department),members=people.filter(m=>!m.removed_at&&(admin()||departments(m).some(d=>manage.includes(d))))
 const h=card(p,admin()?'Administrator Overview':'Leadership Overview')
 const stats={'Members':members.length,'Pending requests':requests.filter(r=>scoped(r)&&r.status==='Pending').length,'Upcoming assignments':jobs.filter(scoped).length,'Attendance':attendance(roster.filter(scoped)),'Equipment needing attention':gear.filter(r=>scoped(r)&&r.status!=='Operational').length,'Open incidents':incidents.filter(r=>scoped(r)&&!r.resolved).length}
 if(admin()){
  const learners=new Set((await read('training')).map(x=>x.user_id))
  Object.assign(stats,{'Active':members.filter(active).length,'Suspended':members.filter(m=>m.suspended).length,'Training participants':members.filter(m=>learners.has(m.id)).length})
 }
 metrics(h,stats)
 for(const d of manage){
  const r=ready.find(x=>x.department===d&&x.service_date===sunday()&&x.service_type===serviceTypes[0])
  para(h,d+' · '+members.filter(m=>departments(m).includes(d)).length+' members'+(mcDepartments.slice(0,4).includes(d)?' · '+(r?.status||'Not Started'):''))
 }
 jobs.filter(scoped).slice(0,8).forEach(x=>para(h,x.service_date+' · '+person(members.find(m=>m.id===x.user_id))+' · '+x.department+' · '+x.response))
 incidents.filter(x=>scoped(x)&&!x.resolved).forEach(x=>para(h,x.department+' · '+x.body))
 jump(h,'operationscenter','Manage operations')
}
function csv(rows){
 const safe=v=>{let s=String(v);if(/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
 const a=document.createElement('a')
 a.href=localURL(new Blob([rows.map(r=>r.map(safe).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 a.download='media-report-'+today()+'.csv';a.click()
}
async function analytics(p){
 if(!admin())return
 const [profiles,roster,gear,incidents,requests,ready,training,library]=await Promise.all(['profiles','roster','equipment','incidents','department_requests','readiness','training','department_content'].map(t=>read(t,t==='department_content'?'content_key,department,payload':'*').catch(e=>{throw e})))
 const filters=row(p),from=field(filters,'From','date'),to=field(filters,'Through','date'),dept=field(filters,'Department',[['All',''],...mcDepartments])
 const chart=field(filters,'Trend',['Attendance','Confirmation','Incidents','Readiness','Training'])
 const body=node(p,'div')
 function run(){
  body.replaceChildren()
  if(from.value&&to.value&&from.value>to.value){para(body,'Choose an end date after the start.');return}
  const d=dept.value,scope=r=>!d||r.department===d
  const dateOf=x=>x.service_date||new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date(x.created_at||x.completed_at))
  const range=x=>(!from.value||dateOf(x)>=from.value)&&(!to.value||dateOf(x)<=to.value)
  const members=profiles.filter(m=>!m.removed_at&&(!d||departments(m).includes(d)))
  const jobs=roster.filter(x=>scope(x)&&range(x)),items=gear.filter(scope),reports=incidents.filter(x=>scope(x)&&range(x)),req=requests.filter(x=>scope(x)&&range(x)),checks=ready.filter(x=>scope(x)&&range(x))
  const lessons=training.filter(x=>members.some(m=>m.id===x.user_id)&&(!d||library.some(r=>r.department===d&&r.payload.courses?.[x.lesson_id.split('-')[1]])))
  const sums=members.map(m=>trainingProgress(m,lessons,library,d)).reduce(([a,b],[x,y])=>[a+x,b+y],[0,0])
  const confirmed=a=>percent(a.filter(x=>x.response==='Confirmed').length,a.length)
  const readinessRate=a=>percent(a.filter(x=>['Ready','Service In Progress','Completed'].includes(x.status)).length,a.length)
  const data={'Registered members':members.length,'Active members':members.filter(active).length,'Attendance':attendance(jobs),'Confirmed assignments':confirmed(jobs),'Training completion':percent(...sums),'Operational equipment':percent(items.filter(r=>r.status==='Operational').length,items.length),'Technical incidents':reports.length,'Requests':req.length,'Pending':req.filter(x=>x.status==='Pending').length,'Approved':req.filter(x=>x.status==='Approved').length,'Declined':req.filter(x=>x.status==='Declined').length,'Ready or served':readinessRate(checks)}
  metrics(body,data)
  para(body,'Membership, equipment and training completion are current snapshots. Date filters apply to service records, requests, incidents and lesson activity. Attendance includes late arrivals and excludes unrecorded entries.')
  const rows=[['Department',d||'All'],['From',from.value],['Through',to.value],...Object.entries(data)]
  const dist=card(body,'Department Distribution & Engagement')
  for(const name of d?[d]:mcDepartments){
   const n=members.filter(x=>departments(x).includes(name)).length,events=jobs.filter(x=>x.department===name)
   const line=row(dist);node(line,'strong',name);const meter=node(line,'meter');meter.max=members.length||1;meter.value=n;meter.setAttribute('aria-label',name+' members')
   para(line,n+' members · '+events.length+' assignments · '+confirmed(events)+' confirmed')
   rows.push([name,n,'Assignments',events.length,'Confirmed',confirmed(events)])
  }
  const [list,calc]=({Attendance:[jobs,attendance],Confirmation:[jobs,confirmed],Incidents:[reports,a=>a.length],Readiness:[checks,readinessRate],Training:[lessons.filter(range),a=>a.length]})[chart.value]
  const trend=card(body,chart.value+' by Month');empty(trend,list,'No records for these filters.')
  const months=uniq(list.map(x=>dateOf(x).slice(0,7))).sort()
  const points=months.map(m=>[m,calc(list.filter(x=>dateOf(x).startsWith(m)))])
  const max=['Training','Incidents'].includes(chart.value)?Math.max(1,...points.map(x=>x[1])):100
  for(const [m,value] of points){
   const line=row(trend);node(line,'strong',m);const bar=node(line,'progress');bar.max=max;bar.value=parseFloat(value)||0;bar.setAttribute('aria-label',m+' '+chart.value);node(line,'span',value);rows.push([chart.value,m,value])
  }
  mcAction(body,'Export CSV',()=>csv(rows))
 }
 filters.oninput=run;run()
}
async function schedulePage(p,{id,view,manage}){
 const [plans,roster,profiles]=await Promise.all([read('availability'),read('roster'),manage.length?read('profiles'):[]])
 const upcoming=a=>a.service_date>=today()
 const byDate=(a,b)=>a.service_date.localeCompare(b.service_date)
 const own=a=>a.user_id===id&&view.includes(a.department)
 const summary=a=>[a.service_date,a.event_name,a.department].join(' · ')
 const localTime=value=>new Date(value).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})+' ET'
 async function save(req){await check(req);if(p.isConnected)render(false)}
 const mine=card(p,'My Service Roster')
 para(mine,'Confirm your assignments here. Check in on the day you serve, using New York time. Your lead records official attendance.')
 const jobs=roster.filter(own).sort(byDate)
 const upcomingJobs=jobs.filter(upcoming)
 empty(mine,upcomingJobs,'No upcoming assignments. Share your availability below.')
 function assignment(box,a){
  const line=node(box,'div',null,'wsLine')
  node(line,'strong',summary(a))
  para(line,[a.response,a.checked_in_at?'Checked in at '+localTime(a.checked_in_at):null,'Attendance · '+a.attendance].filter(Boolean).join(' · '))
  if(!upcoming(a)||a.checked_in_at)return
  const buttons=row(line)
  for(const answer of ['Confirmed','Unavailable'])if(a.response!==answer)
   mcAction(buttons,answer==='Confirmed'?'Confirm assignment':'Unavailable',()=>save(mcClient.rpc('mc_respond_roster',{assignment_id:a.id,answer})))
  if(a.service_date===today()&&a.response==='Confirmed')mcAction(buttons,'Check in',()=>save(mcClient.rpc('mc_check_in',{assignment_id:a.id})))
 }
 upcomingJobs.forEach(a=>assignment(mine,a))
 const past=jobs.filter(a=>!upcoming(a)).reverse()
 if(past.length){const history=details(mine,'Attendance history');past.forEach(a=>assignment(history,a))}
 const plan=card(p,'My Availability')
 if(!view.length){jump(plan,'account','Request a department');return}
 para(plan,'Choose a Sunday or enter an event name. Availability is shared with your leadership team. Assigned dates appear in your roster above.')
 const fields=form(plan,'Save availability',[
  ['kind','Schedule',['Sunday Service','Event']],['service_date','Date','date',true],
  ['event_name','Event name'],deptField(view),['availability','Availability',['Available','Unavailable']]
 ],async b=>{
  if(b.kind==='Sunday Service'){
   if(new Date(b.service_date+'T12:00Z').getUTCDay()!==0)throw Error('Choose a Sunday or switch to Event.')
   b.event_name='Sunday Service'
  }else if(!b.event_name||b.event_name.toLowerCase()==='sunday service')throw Error('Enter an event name.')
  delete b.kind
  const same=a=>own(a)&&a.service_date===b.service_date&&a.department===b.department&&a.event_name.toLowerCase()===b.event_name.toLowerCase()
  if(jobs.some(same))throw Error('This is already assigned. Respond in My Service Roster above.')
  const existing=plans.find(same)
  if(existing)return write('availability',{availability:b.availability},existing.id)
  return write('availability',b)
 },{service_date:sunday()})
 fields.service_date.min=today();fields.event_name.maxLength=100
 fields.kind.onchange=()=>{
  fields.event_name.parentElement.hidden=fields.kind.value!=='Event'
  fields.event_name.required=fields.kind.value==='Event'
 }
 fields.kind.onchange()
 const assigned=a=>roster.some(j=>j.user_id===a.user_id&&j.department===a.department&&j.service_date===a.service_date&&j.event_name===a.event_name)
 const pending=plans.filter(a=>upcoming(a)&&!assigned(a)).sort(byDate)
 for(const a of pending.filter(own)){
  const line=node(plan,'div',null,'wsLine')
  para(line,summary(a)+' · '+a.availability)
  const buttons=row(line),other=a.availability==='Available'?'Unavailable':'Available'
  mcAction(buttons,'Mark '+other.toLowerCase(),async()=>{await write('availability',{availability:other},a.id);render(false)})
  mcAction(buttons,'Withdraw',async()=>{await remove('availability',a.id);render(false)})
 }
 if(manage.length){
  const service=card(p,'Upcoming team assignments')
  const assignments=roster.filter(a=>upcoming(a)&&manage.includes(a.department)).sort(byDate)
  empty(service,assignments,'No upcoming team assignments.')
  for(const job of assignments)para(service,summary(job)+' · '+person(profiles.find(m=>m.id===job.user_id))+' · '+job.response)
  const team=card(p,'Team Availability')
  const entries=pending.filter(a=>manage.includes(a.department))
  empty(team,entries,'No outstanding availability submissions.')
  for(const a of entries){
   const member=profiles.find(m=>m.id===a.user_id)
   const line=node(team,'div',null,'wsLine')
   node(line,'strong',person(member)+' · '+a.availability);para(line,summary(a))
   if(a.availability==='Available'&&member&&active(member)&&departments(member).includes(a.department))
    mcAction(line,'Assign to roster',()=>save(db('roster').insert({user_id:a.user_id,service_date:a.service_date,event_name:a.event_name,department:a.department})))
  }
  jump(team,'operationscenter','Manage roster & attendance')
 }
}
const ordered=ds=>[...ds].sort((a,b)=>a.localeCompare(b))
const serviceFields=[['service_date','Service date · New York','date',true],['service_type','Service',serviceTypes,true]]
const serviceLabel=r=>[r.service_date,r.service_type,r.department].join(' · ')
const approved=()=>new Date().toISOString()
function change(p,label,table,r,body){
 mcAction(p,label,async()=>{await write(table,body,r.id);if(p.isConnected)render(false)})
}
function release(bar,table,r){
 change(bar,r.approved_at?'Withdraw approval':'Approve',table,r,{approved_at:r.approved_at?null:approved()})
}
async function quality(p,{manage,view}){
 const checks={spelling:'Spelling',scripture:'Scripture accuracy',resolution:'Display resolution',readability:'Readability',audio:'Audio playback'}
 const fields=Object.entries(checks).map(([k,label])=>[k,label,[['Needs review','no'],['Passed','yes']],true])
 fields.push(text('notes','Corrections and review notes'))
 para(p,'Review each item for its service. A leader can approve after all five checks pass. Editing the review clears approval.')
 function editor(parent,r){
  const spec=r?fields:[deptField(ordered(manage)),...serviceFields,['content','Content and version','text',true],...fields]
  const values=r?{...r}:{service_date:sunday()}
  for(const k in checks)values[k]=r?.[k]?'yes':'no'
  form(parent,'Save review',spec,b=>{
   for(const k in checks)b[k]=b[k]==='yes'
   return write('quality',b,r?.id)
  },values)
 }
 if(manage.length)editor(details(p,'New quality review'))
 const records=(await read('quality')).filter(r=>view.includes(r.department)&&(r.approved_at||manage.includes(r.department)))
 browse(p,newest(records,'service_date'),[deptFilter(ordered(view)),['Service','service_type',serviceTypes]],(list,r)=>{
  const c=card(list,r.content)
  para(c,serviceLabel(r))
  const missing=Object.keys(checks).filter(k=>!r[k]).map(k=>checks[k])
  node(c,'strong',missing.length?'Needs review · '+missing.join(', '):r.approved_at?'All checks passed · Leader approved':'All checks passed · Awaiting approval')
  if(r.notes)para(c,r.notes)
  if(manage.includes(r.department)){
   editor(details(c,'Edit review'),r)
   if(!missing.length)release(row(c),'quality',r)
  }
 })
}
function operatorOptions(people,d){
 return [['Choose a member',''],...people.filter(m=>active(m)&&departments(m).includes(d)).map(m=>[person(m),m.id])]
}
function bindOperator(inputs,people,key){
 inputs.department.onchange=()=>inputs[key].replaceChildren(...operatorOptions(people,inputs.department.value).map(pair=>new Option(...pair)))
 inputs.department.onchange()
}
async function projects(p,{manage,view,id}){
 const creative=['Graphic Design','Photography','Social Media']
 const leads=creative.filter(d=>manage.includes(d))
 if(!creative.some(d=>view.includes(d)))return para(p,'Creative department access required.')
 const [jobs,people,files,notes]=await Promise.all([read('projects'),leads.length?read('profiles'):[],read('assets'),read('revisions')])
 const spec=d=>[text('brief','Creative brief',true),['assignee','Assigned creative',operatorOptions(people,d),true],['deadline','Deadline · New York','date',true]]
 if(leads.length){
  const f=form(details(p,'New project'),'Assign project',[deptField(leads),['title','Project title','text',true],...spec(leads[0])],b=>write('projects',b))
  bindOperator(f,people,'assignee')
 }
 jump(p,'assets','Media Asset Library')
 const visible=jobs.filter(r=>view.includes(r.department)&&(leads.includes(r.department)||r.assignee===id))
 empty(p,visible,'No projects assigned.')
 for(const r of visible.sort((a,b)=>a.deadline.localeCompare(b.deadline))){
  const lead=leads.includes(r.department),c=card(p,r.title)
  para(c,[r.department,r.assignee===id?'Assigned to you':person(people.find(m=>m.id===r.assignee)),'Due '+r.deadline,r.approved_at?'Approved':'In progress'].join(' · '))
  node(c,'p',r.brief,'preserveLines')
  const choices=files.filter(a=>a.department===r.department&&a.approved_at)
  if(r.deliverable){
   const file=choices.find(a=>a.id===r.deliverable)
   if(file)assetCard(c,file,[])
   if(lead)change(c,'Reopen project','projects',r,{deliverable:null})
  }else{
   if(lead){
    form(details(c,'Edit assignment'),'Save assignment',spec(r.department),b=>write('projects',b,r.id),r)
    if(choices.length)form(details(c,'Final deliverable'),'Approve deliverable',[['deliverable','Approved department asset',[['Select file',''],...choices.map(a=>[[a.name,a.version].filter(Boolean).join(' · '),a.id])],true]],b=>write('projects',b,r.id))
    else para(c,'Upload and approve a file in the asset library to finish this project.')
   }
   form(details(c,'Add revision'),'Record revision',[text('body','Version, changes or feedback',true)],b=>write('revisions',{...b,project_id:r.id}))
  }
  const history=details(c,'Revision history')
  const entries=newest(notes.filter(n=>n.project_id===r.id))
  empty(history,entries)
  for(const n of entries)para(history,new Date(n.created_at).toLocaleString()+' · '+(n.author===id?'You':'Team')+' · '+n.body)
 }
}
async function handover(p,{manage,view,id}){
 const [rows,people]=await Promise.all([read('handovers'),manage.length?read('profiles'):[]])
 if(manage.length){
  const spec=[deptField(ordered(manage)),...serviceFields,['incoming_date','Incoming date','date',true],['incoming_service','Incoming service',serviceTypes,true],['incoming','Incoming operator',[],true],text('summary','Handover notes',true),text('issue','Unresolved issue, if any')]
  const f=form(details(p,'New handover'),'Send handover',spec,b=>write('handovers',b),{service_date:sunday(),incoming_date:sunday(),incoming_service:serviceTypes[1]})
  bindOperator(f,people,'incoming')
 }
 const items=newest(rows.filter(r=>view.includes(r.department)&&(manage.includes(r.department)||r.incoming===id)),'incoming_date')
 for(const [label,open] of [['Unresolved issues',true],['Other handovers',false]]){
  node(p,'h2',label)
  const subset=items.filter(r=>!!(r.issue&&!r.resolution)===open)
  empty(p,subset)
  for(const r of subset){
   const c=card(p,serviceLabel(r))
   para(c,'To '+r.incoming_date+' · '+r.incoming_service+' · '+(r.incoming===id?'You':person(people.find(m=>m.id===r.incoming))))
   node(c,'p',r.summary,'preserveLines')
   para(c,r.acknowledged_at?'Acknowledged · '+new Date(r.acknowledged_at).toLocaleString():'Awaiting acknowledgment')
   if(!r.acknowledged_at&&r.incoming===id)change(c,'Acknowledge handover','handovers',r,{acknowledged_at:approved()})
   if(r.issue)node(c,'strong',r.issue)
   if(r.resolution)para(c,'Resolved · '+r.resolution)
   if(open&&manage.includes(r.department))form(details(c,'Resolve issue'),'Mark resolved',[text('resolution','Resolution',true)],b=>write('handovers',b,r.id))
  }
 }
}
async function booth(p){
 const dialog=node(p,'dialog',null,'booth')
 dialog.setAttribute('aria-label','Media booth display')
 dialog.oncancel=e=>{e.preventDefault();location.hash='sunday'}
 dialog.showModal()
 node(dialog,'h1','Media Central · Booth')
 const controls=row(dialog)
 const date=field(controls,'Service date · New York','date',today(),true)
 const service=field(controls,'Service',serviceTypes)
 jump(controls,'sunday','Exit display')
 const status=para(dialog,'')
 status.role='status'
 const board=node(dialog,'div',null,'boothGrid')
 let sequence=0
 async function refresh(){
  const token=++sequence
  if(!date.value){board.replaceChildren();status.textContent='Select a service date.';return}
  try{
   const rows=await check(mcClient.rpc('mc_booth',{day_ny:date.value,service:service.value}))
   if(token!==sequence||!dialog.isConnected)return
   board.replaceChildren()
   for(const r of rows){
    if(!mcDepartments.includes(r.department))continue
    const c=card(board,r.department)
    const state=readiness.includes(r.status)?r.status:'No update'
    node(c,'strong',state,'boothState')
    c.classList.toggle('attention',!!(+r.issues||+r.pending||state==='Technical Issue'))
    para(c,'Quality · '+Number(r.approved)+' approved · '+Number(r.pending)+' pending')
    para(c,'Handover · '+Number(r.issues)+' open issues · '+Number(r.waiting)+' awaiting receipt')
   }
   status.textContent=board.childElementCount?'Updated '+new Date().toLocaleTimeString()+' · Refreshes every 30 seconds':'No authorized departments.'
  }catch{if(token===sequence){board.replaceChildren();status.textContent='Display unavailable. Checking again in 30 seconds.'}}
 }
 controls.onchange=()=>{board.replaceChildren();refresh()}
 interval=setInterval(refresh,30000)
 await refresh()
}
const handlers={faq,capacity,quality,handover,booth,projects,brand:(p,ctx)=>assets(p,ctx,true),culture,schedule:schedulePage,directory,inventory,articles,signals,assets,debrief,spotlight,suggestions,analytics}
async function mount(k){
 const p=document.getElementById('wsContent')
 if(!p||!mcClient)return
 const gen=epoch
 try{
  if(k==='home')return await home(p)
  if(!mcShared||!['mydashboard','sunday'].includes(k)&&!Object.hasOwn(handlers,k))return
  if(k==='booth')return await booth(p)
  const ctx=await context()
  if(gen!==epoch||!p.isConnected)return
  const view=Object.hasOwn(handlers,k)?handlers[k]:null;const load=view||(k==='sunday'?command:k==='mydashboard'?dashboard:null)
  if(load)await load(p,ctx)
 }catch(e){if(p.isConnected){const error=para(p,'Unable to load this section. '+e.message);error.role='alert'}}
}
async function onboarding(parent){
 const panel=details(parent,'Ministry culture and team values')
 try{
  const docs=await check(db('publications').select('title,body').is('equipment_id',null).not('approved_at','is',null).order('approved_at',{ascending:false}).limit(1))
  if(!docs.length){panel.remove();return}
  node(panel,'strong',docs[0].title)
  node(panel,'p',docs[0].body,'preserveLines')
 }catch{panel.remove()}
}
return {onboarding,pages,menu,allowed,mount,cleanup,admin,root:'<div id="wsContent"></div>'}
})()
