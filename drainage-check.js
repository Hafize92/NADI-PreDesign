/* MSMA 2 Chapter 14 lined open-drain hydraulic checking. */
(function(root){
 'use strict';
 const defaults={designer:'',layout:'',reaches:[],pointLevels:{},shape:'',lining:'',condition:'',qDesign:'',depth:'',base:'',sideSlope:'',gradient:'',manning:''};
 const drainTypes={'half-round':'Half Round','box-culvert':'Box Culvert','pipe-culvert':'Pipe Culvert'};
 const sectionDefaults={
  'half-round':{h1:'',fb:'',w1:'',w2:'',manning:''},
  'box-culvert':{d:'',w:'',manning:''},
  'pipe-culvert':{diameter:'',manning:''}
 };
 const linings={
  'concrete-smooth':{label:'Concrete · smooth finish',n:0.015,minX:0},
  'concrete-rough':{label:'Concrete · rough finish',n:0.018,minX:0},
  'brickwork':{label:'Brickwork',n:0.020,minX:0},
  'dressed-stone':{label:'Dressed stone in mortar',n:0.017,minX:1.5},
  'random-stone':{label:'Random stones in mortar / rubble masonry',n:0.035,minX:1.5},
  'rock-riprap':{label:'Rock riprap',n:0.030,minX:2}
 };
 const manningTable=`<table class="reference-data-table"><thead><tr><th>Drain / Pipe</th><th>Manning Roughness n</th></tr></thead><tbody><tr class="table-group"><td colspan="2">Grassed Drain</td></tr><tr><td class="table-indent">Short Grass Cover (&lt; 150 mm)</td><td>0.035</td></tr><tr><td class="table-indent">Tall Grass Cover (≥ 150 mm)</td><td>0.050</td></tr><tr class="table-group"><td colspan="2">Lined Drain</td></tr><tr><td>Concrete</td><td></td></tr><tr><td class="table-indent-2">Smooth Finish</td><td>0.015</td></tr><tr><td class="table-indent-2">Rough Finish</td><td>0.018</td></tr><tr><td>Stone Pitching</td><td></td></tr><tr><td class="table-indent-2">Dressed Stone in Mortar</td><td>0.017</td></tr><tr><td class="table-indent-2">Random Stones in Mortar or Rubble Masonry</td><td>0.035</td></tr><tr><td class="table-indent">Rock Riprap</td><td>0.030</td></tr><tr><td class="table-indent">Brickwork</td><td>0.020</td></tr><tr class="table-group"><td colspan="2">Pipe Material</td></tr><tr><td class="table-indent">Vitrified Clay</td><td>0.012</td></tr><tr><td class="table-indent">Spun Precast Concrete</td><td>0.013</td></tr><tr><td class="table-indent">Fibre Reinforced Cement</td><td>0.013</td></tr><tr><td class="table-indent">UPVC</td><td>0.011</td></tr></tbody></table>`;
 const freshDefaults=()=>({...defaults,reaches:[],pointLevels:{}});
 const blankReach=()=>({from:'',to:'',type:'',section:{}});
 let draft=freshDefaults();
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const f=(x,n=3)=>Number.isFinite(x)?x.toFixed(n):'—';
 const num=x=>x==null||x===''?NaN:Number(x);
 function sectionCapacity(type,s,slope){
  let area,perimeter
  if(type==='pipe-culvert'){
   const d=num(s.diameter)/1000
   area=Math.PI*d*d/4
   perimeter=Math.PI*d
  }else if(type==='box-culvert'){
   const b=num(s.w)/1000,h=num(s.d)/1000
   area=b*h
   perimeter=2*(b+h)
  }else{
   const r=num(s.w2)/2000,b=num(s.w1)/1000,h=(num(s.h1)-num(s.fb))/1000
   if(h>=0){
    area=Math.PI*r*r/2+b*h
    perimeter=Math.PI*r+(h>0?b-2*r+2*h:0)
   }else{
    const angle=2*Math.acos(-h/r)
    area=r*r*(angle-Math.sin(angle))/2
    perimeter=r*angle
   }
  }
  const radius=area/perimeter,qAllow=area*radius**(2/3)*Math.sqrt(slope)/num(s.manning)
  return {area,perimeter,radius,qAllow,slope}
 }
 function calculate(input){
  const errors=[],reaches=input.reaches||[],starts=new Set(),ends=new Set()
  if(!String(input.designer??'').trim())errors.push('Prepared by')
  if(!(input.layout==='single'?reaches.length===1:input.layout==='continuous'&&reaches.length>=2&&reaches.length<=8))errors.push('Drain arrangement')
  for(const [i,r] of reaches.entries()){
   const a=pointKey(r.from),b=pointKey(r.to),s=r.section||{},name='Reach '+(i+1)
   if(!a||!b||a===b)errors.push(name+' endpoints')
   if(starts.has(a))errors.push('Split flow at '+a+' requires separate allocation')
   starts.add(a);ends.add(b)
   if(!Object.hasOwn(sectionDefaults,r.type))errors.push(name+' drain type')
   else for(const k of [...Object.keys(sectionDefaults[r.type]),'length']){
    if(!(num(s[k])>0&&Number.isFinite(num(s[k]))))errors.push(name+' '+k)
   }
   if(r.type==='half-round'&&(num(s.w2)>num(s.w1)||num(s.fb)>=num(s.h1)+num(s.w2)/2))errors.push(name+' W2 ≤ W1 and FB below full depth')
   if(!Number.isFinite(num(s.inflow))||num(s.inflow)<0)errors.push(name+' local inflow')
   for(const k of ['startIL','endIL'])if(!Number.isFinite(num(s[k])))errors.push(name+' '+k)
   if(num(s.startIL)<=num(s.endIL))errors.push(name+' requires a positive invert fall')
   for(const [pt,k] of [[a,'startIL'],[b,'endIL']]){
    const gl=num(input.pointLevels?.[pt])
    if(!Number.isFinite(gl)||gl<num(s[k]))errors.push('Check GL at '+pt)
   }
  }
  if([...ends].filter(b=>!starts.has(b)).length!==1)errors.push('Connect all reaches to one outlet')
  if(errors.length)return {valid:false,errors}
  const rows=new Map(),pending=new Set(reaches)
  while(pending.size){
   const before=pending.size
   for(const r of pending){
    const upstream=reaches.filter(u=>pointKey(u.to)===pointKey(r.from))
    if(upstream.some(u=>!rows.has(u)))continue
    const s=r.section,qDesign=upstream.reduce((q,u)=>q+rows.get(u).qDesign,num(s.inflow))
    if(!(qDesign>0))errors.push('Provide flow at '+r.from)
    if(upstream.some(u=>num(u.section.endIL)<num(s.startIL)))errors.push('Check invert step at '+r.from)
    const g=sectionCapacity(r.type,s,(num(s.startIL)-num(s.endIL))/num(s.length))
    rows.set(r,{...g,qDesign,pass:Number.isFinite(g.qAllow)&&g.qAllow>=qDesign})
    pending.delete(r)
   }
   if(before===pending.size)return {valid:false,errors:['Remove the flow cycle']}
  }
  if(errors.length)return {valid:false,errors}
  const results=reaches.map(r=>rows.get(r))
  const critical=results.reduce((a,b)=>a.qDesign/a.qAllow>b.qDesign/b.qAllow?a:b)
  return {...critical,valid:true,errors,results,pass:results.every(x=>x.pass),critical:results.indexOf(critical)}
 }
 function getState(){return {...draft,reaches:draft.reaches.map(x=>({...x,section:{...(x.section||{})}})),pointLevels:{...draft.pointLevels}}}
 function restoreState(state){if(!state||typeof state!=='object')return false;draft=freshDefaults();for(const key of Object.keys(defaults))if(Object.prototype.hasOwnProperty.call(state,key))draft[key]=state[key];draft.reaches=Array.isArray(state.reaches)?state.reaches.slice(0,8).map(x=>({from:String(x?.from||''),to:String(x?.to||''),type:drainTypes[x?.type]?x.type:'',section:{...(x?.section||{})}})):[];draft.pointLevels=state.pointLevels&&typeof state.pointLevels==='object'?{...state.pointLevels}:{};if(draft.layout==='single')draft.reaches=[draft.reaches[0]||blankReach()];if(draft.layout==='continuous')while(draft.reaches.length<2)draft.reaches.push(blankReach());return true}
 const option=(value,label,current)=>`<option value="${value}" ${current===value?'selected':''}>${label}</option>`;
 const selectField=(name,label,options)=>`<label class="drain-field" for="dc-${name}"><span>${label}</span><select id="dc-${name}" name="${name}" required><option value="" disabled ${draft[name]?'':'selected'}>Select ${label.toLowerCase()}</option>${options}</select></label>`;
 const inputField=(name,label,unit,min='0')=>`<label class="drain-field" for="dc-${name}"><span>${label}${unit?` (${unit})`:''}</span><input id="dc-${name}" name="${name}" type="number" inputmode="decimal" step="any" min="${min}" value="${esc(draft[name])}" required></label>`;
 const pointKey=x=>String(x||'').trim().toUpperCase();
 function routeText(){return draft.reaches.map(reach=>`${String(reach.from||'').trim()||'—'}–${String(reach.to||'').trim()||'—'}`).join(' · ')}
 function sectionValue(reach,key){return esc(({...sectionDefaults[reach.type],...(reach.section||{})})[key]??'')}
 function sectionInput(reach,i,key,label,unit='mm'){return `<label class="drain-field"><span>${label}${unit?` (${unit})`:''}</span><input type="number" inputmode="decimal" ${key.endsWith("IL")?"":'min="0"'} step="any" data-reach-index="${i}" data-section-field="${key}" value="${sectionValue(reach,key)}" required></label>`}
 function sectionEditor(reach,i){
  if(!reach.type)return '<p class="dc-route-empty dc-section-prompt">Select a drain type to enter its dimensions.</p>';
  const manning=`${sectionInput(reach,i,'manning','Manning roughness, n','')}<button class="table-trigger dc-inline-table" type="button" data-reach-manning-table="${i}" aria-haspopup="dialog">View exact Manning table · MSMA 2.3</button>`;
  if(reach.type==='half-round'){const w2=num(({...sectionDefaults[reach.type],...(reach.section||{})}).w2);return `<div class="dc-section-editor"><div class="dc-section-fields">${sectionInput(reach,i,'h1','H1 above semicircle')}${sectionInput(reach,i,'fb','FB')}${sectionInput(reach,i,'w1','W1')}${sectionInput(reach,i,'w2','W2')}${manning}</div><p>H2 = W2 / 2: <b>${Number.isFinite(w2)?f(w2/2,1):'—'} mm</b></p></div>`}
  if(reach.type==='box-culvert')return `<div class="dc-section-editor"><div class="dc-section-fields">${sectionInput(reach,i,'d','D')}${sectionInput(reach,i,'w','W')}${manning}</div></div>`;
  return `<div class="dc-section-editor"><div class="dc-section-fields">${sectionInput(reach,i,'diameter','Diameter')}${manning}</div></div>`;
 }
 function reachList(){
  if(!draft.layout)return '<p class="dc-route-empty">Select Single or Continuous drain to define the route.</p>';
  const reaches=draft.reaches.map((reach,i)=>`<div class="dc-reach-editor"><div class="dc-reach-head"><span>Reach ${String(i+1).padStart(2,'0')}</span>${draft.layout==='continuous'&&draft.reaches.length>2?`<button type="button" data-remove-reach="${i}" aria-label="Remove reach ${i+1}">Remove</button>`:''}</div><div class="dc-reach-fields"><label class="drain-field"><span>From point</span><input type="text" data-reach-index="${i}" data-reach-field="from" value="${esc(reach.from)}" placeholder="e.g. A" required></label><label class="drain-field"><span>To point</span><input type="text" data-reach-index="${i}" data-reach-field="to" value="${esc(reach.to)}" placeholder="e.g. B" required></label><label class="drain-field"><span>Drain type</span><select data-reach-index="${i}" data-reach-field="type" required><option value="" disabled ${reach.type?'':'selected'}>Select drain type</option>${Object.entries(drainTypes).map(([key,label])=>option(key,label,reach.type)).join('')}</select></label></div><div class="dc-section-fields">${sectionInput(reach,i,'length','Length','m')}${sectionInput(reach,i,'startIL','Start invert','m')}${sectionInput(reach,i,'endIL','End invert','m')}${sectionInput(reach,i,'inflow','Local inflow only','m³/s')}</div>${sectionEditor(reach,i)}</div>`).join('');
  return `<div class="dc-reach-list">${reaches}</div>${draft.layout==='continuous'?`<div class="dc-route-actions"><button type="button" id="dc-add-reach" ${draft.reaches.length>=8?'disabled':''}>Add drain reach</button></div>`:''}`;
 }
 function pointCatalog(){const points=new Map();for(const reach of draft.reaches){for(const value of [reach.from,reach.to]){const label=String(value||'').trim(),key=pointKey(label);if(key&&!points.has(key))points.set(key,label)}}return points}
 function pointLevelFields(){const points=pointCatalog();if(!points.size)return '<p class="dc-route-empty">Enter the point names to add Ground Level values.</p>';return `<div class="dc-point-grid">${[...points].map(([key,label],i)=>`<label class="drain-field"><span>${esc(label)} · Ground Level, GL (m)</span><input type="number" inputmode="decimal" step="any" data-point-key="${esc(key)}" value="${esc(draft.pointLevels[key]??'')}" placeholder="Enter GL" required></label>`).join('')}</div>`}
 function planDiagram(id='screen'){
  const complete=draft.reaches.filter(reach=>pointKey(reach.from)&&pointKey(reach.to)),points=pointCatalog(),keys=[...points.keys()],incoming=new Map(keys.map(key=>[key,0]));for(const reach of complete)incoming.set(pointKey(reach.to),(incoming.get(pointKey(reach.to))||0)+1);const roots=keys.filter(key=>!incoming.get(key)),levels=new Map((roots.length?roots:[keys[0]]).filter(Boolean).map(key=>[key,0]));for(let pass=0;pass<keys.length;pass++)for(const reach of complete){const a=pointKey(reach.from),b=pointKey(reach.to);if(levels.has(a))levels.set(b,Math.max(levels.get(b)??0,levels.get(a)+1))}let fallback=Math.max(0,...levels.values());for(const key of keys)if(!levels.has(key))levels.set(key,++fallback);const maxLevel=Math.max(1,...levels.values()),groups=new Map();for(const key of keys){const level=levels.get(key);if(!groups.has(level))groups.set(level,[]);groups.get(level).push(key)}const coords=new Map();for(const [level,group] of groups)group.forEach((key,i)=>coords.set(key,{x:55+level*(540/maxLevel),y:group.length===1?100:45+i*(110/(group.length-1))}));const ready=Boolean(complete.length);
  const lines=ready?complete.map((reach,i)=>{const a=coords.get(pointKey(reach.from)),b=coords.get(pointKey(reach.to));if(!a||!b)return '';const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,label=drainTypes[reach.type]||'Select type',kind=reach.type||'unselected';return `<path class="dc-plan-line dc-plan-${kind}" d="M${a.x} ${a.y}L${b.x} ${b.y}" marker-end="url(#dc-plan-arrow-${id})"/><circle class="dc-plan-flow dc-flow-${kind}" r="4"><animateMotion dur="${reach.type==='pipe-culvert'?'1.4s':reach.type==='box-culvert'?'2.2s':'1.8s'}" repeatCount="indefinite" path="M${a.x} ${a.y}L${b.x} ${b.y}"/></circle><text x="${mx}" y="${my-13}" text-anchor="middle">${esc(label)}</text>`}).join(''):'';
  const nodes=ready?[...points].map(([key,label])=>{const p=coords.get(key),gl=draft.pointLevels[key];return `<circle cx="${p.x}" cy="${p.y}" r="12"/><text class="dc-point-label" x="${p.x}" y="${p.y+5}" text-anchor="middle">${esc(label)}</text><text class="dc-gl-label" x="${p.x}" y="${p.y+30}" text-anchor="middle">GL ${gl===''||gl===undefined?'—':esc(gl)} m</text>`}).join(''):`<text class="dc-plan-empty" x="325" y="105" text-anchor="middle">Enter From and To points to build the plan</text>`;
  return `<svg class="dc-plan" viewBox="0 0 650 210" role="img" aria-label="Drain plan view ${ready?esc(routeText()):'awaiting points'}"><defs><marker id="dc-plan-arrow-${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#2a6555"/></marker></defs><g class="dc-plan-labels">${lines}</g><g class="dc-plan-nodes">${nodes}</g>${ready?'<text class="dc-flow-label" x="325" y="196" text-anchor="middle">Flow direction · schematic plan</text>':''}</svg>`;
 }
 function typeIcon(reach){const s={...sectionDefaults[reach.type],...(reach.section||{})};if(reach.type==='half-round')return `<path class="dc-earth" d="M20 32H180V155H20Z"/><path class="dc-void" d="M42 48H158V80H146Q100 158 54 80H42Z"/><path class="dc-water" d="M42 66H158V80H146Q100 158 54 80H42Z"/><text x="100" y="61" text-anchor="middle">W1 ${esc(s.w1||'—')} mm</text><text x="100" y="126" text-anchor="middle">W2 ${esc(s.w2||'—')} mm</text><text x="166" y="68">FB ${esc(s.fb||'—')}</text>`;if(reach.type==='box-culvert')return `<path class="dc-earth" d="M20 25H180V155H20Z"/><rect class="dc-void" x="48" y="45" width="104" height="92"/><rect class="dc-water" x="48" y="73" width="104" height="64"/><text x="100" y="128" text-anchor="middle">W ${esc(s.w||'—')} mm</text><text x="39" y="94" transform="rotate(-90 39 94)" text-anchor="middle">D ${esc(s.d||'—')} mm</text>`;if(reach.type==='pipe-culvert')return `<path class="dc-earth" d="M20 20H180V160H20Z"/><circle class="dc-void" cx="100" cy="90" r="53"/><path class="dc-water" d="M47 99A53 53 0 0 0 153 99Z"/><text x="100" y="111" text-anchor="middle">Ø ${esc(s.diameter||'—')} mm</text>`;return '<path d="M45 55H155M60 135H140"/><text x="100" y="100" text-anchor="middle">Select type</text>'}
 function drainTypeSections(compact=false){if(!draft.reaches.length)return '<p class="dc-route-empty">Select a drain arrangement to show sections.</p>';return `<div class="dc-type-sections ${compact?'dc-type-compact':''}">${draft.reaches.map(reach=>`<article><div><b>${esc(String(reach.from||'').trim()||'—')} → ${esc(String(reach.to||'').trim()||'—')}</b><span>${esc(drainTypes[reach.type]||'Drain type required')}</span></div><svg viewBox="0 0 200 180" role="img" aria-label="${esc(drainTypes[reach.type]||'Unselected drain')} cross-section"><g class="dc-type-shape">${typeIcon(reach)}</g></svg></article>`).join('')}</div>`}

 const scopeNote='Manning uniform flow only · full barrel for culverts, H1 + H2 − FB for half round. Verify inlet/outlet control, headwater, tailwater, velocities and junction losses separately.'
 function resultHtml(r){
  if(!r.valid)return '<p>Complete reach dimensions, levels and flows.</p>'
  return r.results.map((x,i)=>`<p class="check-line ${x.pass?'':'check-fail'}"><b>${esc(draft.reaches[i].from)} → ${esc(draft.reaches[i].to)} · ${x.pass?'Capacity OK':'Insufficient'}${i===r.critical?' · Governing':''}</b><br>Qdesign ${f(x.qDesign,4)} / Qallow ${f(x.qAllow,4)} m³/s · S ${f(x.slope*100)}%</p>`).join('')+'<p>'+scopeNote+'</p>'
 }
 function sectionSummary(reach){const s={...sectionDefaults[reach.type],...(reach.section||{})};if(reach.type==='half-round')return `H1 ${s.h1||"—"} mm; FB ${s.fb||'—'} mm; W1 ${s.w1||'—'} mm; W2 ${s.w2||'—'} mm; H2 ${num(s.w2)>0?f(num(s.w2)/2,1):'—'} mm; n ${s.manning||'—'}`;if(reach.type==='box-culvert')return `D ${s.d||'—'} mm; W ${s.w||'—'} mm; n ${s.manning||'—'}`;if(reach.type==='pipe-culvert')return `diameter ${s.diameter||'—'} mm; n ${s.manning||'—'}`;return '—'}
 function report(r){
  const project=esc(document.querySelector('#project-name').value||'—'),date=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric'}).format(new Date()),val=(x,n=3)=>`<mark>${f(x,n)}</mark>`,pair=(label,value,unit='')=>`<div class="calc-pair"><span>${label}</span><span>${value} ${unit}</span></div>`,row=(ref,content,remark='')=>`<tr><td class="calc-ref">${ref}</td><td>${content}</td><td class="calc-remark">${remark}</td></tr>`;

  const rows=draft.reaches.map((a,i)=>{
   const x=r.results?.[i],s=a.section
   return row(esc(a.from)+' → '+esc(a.to)+'<br>'+esc(drainTypes[a.type]||'—'),esc(sectionSummary(a))+
    `<br>L ${f(num(s.length))} m · IL ${f(num(s.startIL))} → ${f(num(s.endIL))} m · S ${f(x?.slope*100)}%
    <br>Local Q ${f(num(s.inflow),4)} · Total Q ${f(x?.qDesign,4)} · Capacity ${f(x?.qAllow,4)} m³/s
    <br>A ${f(x?.area,5)} m² · P ${f(x?.perimeter)} m · R ${f(x?.radius)} m`,x?(x.pass?'OK':'INSUFFICIENT')+(i===r.critical?'<br>Governing':''):'Pending')
  }).join('')
  return `<article class="a4-sheet drainage-sheet"><div class="sheet-head"><h3>Drainage Note Sheet</h3><div>Project ${project}<br>${esc(draft.designer)} · ${date}</div></div><table class="calc-table"><colgroup><col style="width:18%"><col style="width:64%"><col style="width:18%"></colgroup><tbody>${row('Capacity','Q = A R<sup>2/3</sup> √S / n · Coincident peak flows<br>'+scopeNote,r.valid?r.pass?'CAPACITY OK':'REVIEW':'Pending')}${rows}${row('Plan',planDiagram('report'))}</tbody></table></article>`
 }
 function update(renderRoute=false,renderPoints=true){
  const r=calculate(draft),validation=document.querySelector('#dc-validation');validation.textContent=r.valid?'':`Complete or correct: ${r.errors.join(', ')}.`;
  if(renderRoute)document.querySelector('#dc-route').innerHTML=reachList();if(renderPoints)document.querySelector('#dc-points').innerHTML=pointLevelFields();
  document.querySelectorAll('#dc-form [required]').forEach(el=>el.setAttribute('aria-invalid',String(!el.checkValidity())));
  document.querySelector('#dc-print').disabled=!r.valid;document.querySelector('#dc-results').innerHTML=resultHtml(r);document.querySelector('#dc-plan').innerHTML=planDiagram();document.querySelector('#dc-type-sections').innerHTML=drainTypeSections();document.querySelector('#dc-report').innerHTML=report(r);
  if(renderRoute){const add=document.querySelector('#dc-add-reach');if(add)add.addEventListener('click',()=>{if(draft.reaches.length<8){draft.reaches.push(blankReach());update(true,true)}});document.querySelectorAll('[data-remove-reach]').forEach(button=>button.addEventListener('click',()=>{draft.reaches.splice(Number(button.dataset.removeReach),1);update(true,true)}));document.querySelectorAll('[data-reach-manning-table]').forEach(button=>button.addEventListener('click',()=>document.querySelector('#dc-manning-dialog').showModal()))}
  root.dispatchEvent(new CustomEvent('nadi:module-status',{detail:{key:'3/0',status:!r.valid?'incomplete':r.pass?'passed':'review'}}));
 }
 function mount(container){
  const liningOptions=Object.entries(linings).map(([key,v])=>option(key,v.label,draft.lining)).join('');
  container.innerHTML=`<a class="back" href="#module/3">← Back to Drainage System</a><div class="drain-toolbar"><div><h2>Drainage Check</h2><p>Define the drainage network, select each reach type, and run the preliminary hydraulic check.</p></div><button class="drain-button" id="dc-print" type="button">Print / Save PDF · A4</button></div><div class="drain-layout"><form id="dc-form" class="drain-form" novalidate><fieldset><legend>Sheet Information</legend><div class="drain-fields"><label class="drain-field"><span>Prepared by</span><input name="designer" type="text" value="${esc(draft.designer)}" placeholder="Name / initials" required></label></div></fieldset><fieldset><legend>Drain Arrangement</legend><div class="drain-fields">${selectField('layout','Single or Continuous drain',option('single','Single drain',draft.layout)+option('continuous','Continuous / junction network',draft.layout))}</div><div id="dc-route" class="dc-route"></div></fieldset><fieldset><legend>Point Ground Levels</legend><div id="dc-points"></div></fieldset><p>Enter 0 for no additional flow downstream. Inflows at junctions are summed at coincident peak.</p><button class="table-trigger" id="dc-manning-table" type="button" aria-haspopup="dialog">View Manning roughness table · MSMA 2.3</button><p id="dc-validation" role="status"></p></form><div class="drain-results"><section class="result-panel"><h2>Check Results</h2><div id="dc-results" aria-live="polite"></div></section><section class="result-panel"><h2>Plan View</h2><div id="dc-plan"></div></section><section class="result-panel"><h2>Drain Type Cross-Sections</h2><div id="dc-type-sections"></div></section></div></div><section class="calculation-preview"><div class="drain-toolbar"><div><h2>Note Sheet</h2><p>A4 · Drainage arrangement and design notes</p></div></div><div id="dc-report"></div></section><dialog id="dc-manning-dialog" class="reference-dialog value-dialog" aria-labelledby="dc-manning-title"><div class="reference-dialog-head"><div><h2 id="dc-manning-title">Manning’s Roughness, n</h2><p>MSMA 2nd Edition · Table 2.3 · p. 2-3</p></div><button type="button" id="dc-manning-close" aria-label="Close table">✕</button></div>${manningTable}</dialog>`;
  const form=container.querySelector('#dc-form');
  form.addEventListener('input',e=>{const reachIndex=e.target.dataset.reachIndex,reachField=e.target.dataset.reachField,sectionField=e.target.dataset.sectionField,levelKey=e.target.dataset.pointKey;if(reachIndex!==undefined&&sectionField){const reach=draft.reaches[Number(reachIndex)];reach.section={...sectionDefaults[reach.type],...(reach.section||{}),[sectionField]:e.target.value};update(false,false);return}if(reachIndex!==undefined&&reachField){const reach=draft.reaches[Number(reachIndex)];reach[reachField]=e.target.value;if(reachField==='type')reach.section={...reach.section,...sectionDefaults[e.target.value]};update(reachField==='type',reachField!=='type');return}if(levelKey){draft.pointLevels[levelKey]=e.target.value;update(false,false);return}if(!e.target.name)return;draft[e.target.name]=e.target.value;if(e.target.name==='layout'){if(e.target.value==='single')draft.reaches=[draft.reaches[0]||blankReach()];else while(draft.reaches.length<2)draft.reaches.push(blankReach())}update(e.target.name==='layout',true)});
  form.addEventListener('submit',e=>e.preventDefault());
  container.querySelector('#dc-print').addEventListener('click',()=>{if(calculate(draft).valid){document.body.classList.add('printing-drain');window.print()}});
  const dialog=container.querySelector('#dc-manning-dialog');container.querySelector('#dc-manning-table').addEventListener('click',()=>dialog.showModal());container.querySelector('#dc-manning-close').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});root.addEventListener('afterprint',()=>document.body.classList.remove('printing-drain'));
  update(true,true);
 }
 if(root.addEventListener)root.addEventListener('beforeprint',()=>{if(location.hash==='#module/3/0')document.body.classList.add('printing-drain')})
 root.DrainageCheck={mount,calculate,getState,restoreState,defaults,linings};
 if(typeof module!=='undefined'&&module.exports)module.exports={calculate,defaults,linings};
})(typeof window!=='undefined'?window:globalThis);
