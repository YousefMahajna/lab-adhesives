/* Manual browser regression: node tests/lab-password.browser.cjs.
   All remote APIs, SDK sign-ins and inventory writes are mocked. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const Store=require('../firebase-shared.js'),Policy=require('./fixtures/access-policy.js');
const root=path.resolve(__dirname,'..'),URL_ROOT='https://yousefmahajna.github.io/lab-adhesives/';
const expected=crypto.createHash('sha256').update('adhesives-lab-password-v1\0lab').digest('hex');
const original={data:[{id:1,name:'Test adhesive',vendor:'Vendor',qty:'5',minQty:'10',nvpn:'19',freezer:'Ambient',expiry:'2030-01-01',comments:'',owner:'Retained',custom:'Preserved'}],comments:[],shipments:[]};
let shared=null,revision=0,writes=0,denied=false,errors=[],browser;
const policy={platforms:[{id:'adhesives'}],access:[Policy.ownerRow(),{name:'Michael',email:'michaelsk@nvidia.com',platform:'adhesives',level:'editor'}]};
async function context(){
 const c=await browser.newContext({viewport:{width:1440,height:960}});
 await c.route('https://www.gstatic.com/firebasejs/**',r=>{
  const src=r.request().url().endsWith('firebase-app.js')?
   'let apps=[];export function getApps(){return apps} export function initializeApp(c,name){const a={name};apps.push(a);return a}':
   `const map=new Map();export function getAuth(app){if(!map.has(app.name))map.set(app.name,{currentUser:null,authStateReady:async()=>{}});return map.get(app.name)}
   export const browserLocalPersistence='local',browserSessionPersistence='session';export async function setPersistence(){}
   export function onAuthStateChanged(a,fn){queueMicrotask(()=>fn(a.currentUser))}
   export async function signOut(a){a.currentUser=null} export async function reload(){}
   export async function signInWithEmailAndPassword(a,email,password){if(password!==${JSON.stringify(expected)})throw Object.assign(Error('wrong'),{code:'auth/invalid-credential'});a.currentUser={uid:'approved',email,emailVerified:false,getIdToken:async()=> 'mock-lab-token'};return {user:a.currentUser}}
   export async function createUserWithEmailAndPassword(){throw Error('Editors must not register')}
   export async function sendEmailVerification(){throw Error('Editors must not verify email')} export async function sendPasswordResetEmail(){throw Error('Editors must not reset another password')}`;
  return r.fulfill({contentType:'text/javascript',body:src});
 });
 await c.route('https://yousefmahajna.github.io/**',r=>{
  const url=new URL(r.request().url());
  if(url.pathname.startsWith('/interconnect-process-lab/'))return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'access-policy.js'))});
  const relative=url.pathname.replace('/lab-adhesives/','')||'index.html',file=path.join(root,relative);
  if(!fs.existsSync(file)||fs.statSync(file).isDirectory())return r.fulfill({status:404,body:''});
  return r.fulfill({contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.json')?'application/json':'text/html',body:fs.readFileSync(file)});
 });
 await c.route('https://api.github.com/**',r=>{assert.equal(r.request().method(),'GET');return r.fulfill({json:{encoding:'base64',content:Buffer.from(JSON.stringify(policy)).toString('base64')}});});
 await c.route('https://raw.githubusercontent.com/**',r=>r.fulfill({json:policy}));
 await c.route('https://lab-tracker-nvidia-default-rtdb.firebaseio.com/**',r=>{
  const req=r.request(),url=new URL(req.url());
  if(url.pathname==='/adhesiveAccessV1.json')return r.fulfill({json:{defaultLevel:'viewer',users:{}}});
  if(url.pathname==='/adhesiveLabLoginV1.json'){assert.equal(req.method(),'GET');return r.fulfill({json:{schema:1,uid:'approved',enabled:true}});}
  assert.equal(url.pathname,'/adhesivesSharedV1.json');
  if(req.method()==='GET')return r.fulfill({headers:{ETag:'"'+revision+'"','Access-Control-Expose-Headers':'ETag'},json:shared});
  assert.equal(url.searchParams.get('auth'),'mock-lab-token');writes++;
  if(denied)return r.fulfill({status:401,json:{error:'Denied'}});
  if(req.headers()['if-match']!=='"'+revision+'"')return r.fulfill({status:412,json:{}});
  shared=req.postDataJSON();revision++;return r.fulfill({headers:{ETag:'"'+revision+'"','Access-Control-Expose-Headers':'ETag'},json:shared});
 });
 c.on('page',p=>{p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));});return c;
}
async function loaded(p){await p.waitForFunction(()=>typeof _gistReady!=='undefined'&&_gistReady);}
async function login(p,name='Michael',password='lab'){
 await p.goto(URL_ROOT);await p.getByText(name,{exact:true}).click();await p.locator('#pwField').fill(password);await p.getByRole('button',{name:'Enter',exact:true}).click();
}
(async()=>{try{
 const init=Store.create({databaseUrl:'https://lab-tracker-nvidia-default-rtdb.firebaseio.com',getIdToken:async()=> 'mock',getUser:()=>({email:'ymahajna@nvidia.com',emailVerified:true,uid:'owner'}),getRole:()=> 'admin',fetch:async(url,o)=>{if(o.method==='PUT'){shared=JSON.parse(o.body);revision++;}return {ok:true,headers:{get:()=> '"'+revision+'"'},json:async()=>shared};}});
 await init.initialize({'adhesives_data.json':{content:JSON.stringify(original)}});
 browser=await chromium.launch({channel:'msedge',headless:true});
 const a=await context(),b=await context(),michael=await a.newPage(),yousef=await b.newPage();
 await login(michael);await loaded(michael);assert.equal(await michael.evaluate(()=>currentUser),'Michael');assert.equal(await michael.locator('#firebaseSignIn').count(),0);assert.equal(await michael.locator('#connectSaving').isVisible(),false);
 await michael.evaluate(()=>editRow(1));await michael.locator('#f_qty').fill('4');await michael.evaluate(()=>saveRow());await michael.waitForFunction(()=>!_hasUnpublishedChanges());assert.equal(JSON.parse(shared.inventoryJSON)[0].qty,'4');assert.equal(JSON.parse(shared.inventoryJSON)[0].custom,'Preserved');
 await login(yousef,'Yousef');await loaded(yousef);assert.equal(await yousef.evaluate(()=>currentUser),'Yousef');assert.equal(await yousef.evaluate(()=>data[0].qty),'4');
 denied=true;await michael.evaluate(()=>editRow(1));await michael.locator('#f_qty').fill('3');await michael.evaluate(()=>saveRow());await michael.waitForFunction(()=>!_savingBusy&&_hasUnpublishedChanges());assert.equal(JSON.parse(shared.inventoryJSON)[0].qty,'4');
 denied=false;await michael.locator('#publishChanges').click();await michael.waitForFunction(()=>!_hasUnpublishedChanges());assert.equal(JSON.parse(shared.inventoryJSON)[0].qty,'3');
 await michael.reload();await michael.getByText('Michael',{exact:true}).click();await michael.locator('#pwField').fill('lab');await michael.getByRole('button',{name:'Enter',exact:true}).click();await loaded(michael);assert.equal(await michael.evaluate(()=>currentUser),'Michael');
 const bad=await a.newPage();await login(bad,'Michael','wrong');assert.equal(await bad.locator('#pwErr').isVisible(),true);assert.equal(await bad.locator('#loginOverlay').count(),1);
 const viewer=await a.newPage();await viewer.goto(URL_ROOT);await viewer.locator('#uBtn0').click();await viewer.getByRole('button',{name:'Enter',exact:true}).click();await loaded(viewer);assert.equal(await viewer.evaluate(()=>currentRole),'viewer');assert.equal(await viewer.evaluate(()=>_cloud.canEdit()),false);
 const hub=await b.newPage();await hub.goto(URL_ROOT+'#ipl-entry=1&email=michaelsk%40nvidia.com');await hub.locator('#labPasswordDialog input').fill('lab');await hub.locator('#labPasswordDialog button[type=submit]').click();await loaded(hub);assert.equal(await hub.evaluate(()=>currentUser),'Michael');assert.equal(await hub.evaluate(()=>hubSelectedEmail),'michaelsk@nvidia.com');
 await hub.evaluate(()=>editRow(1));await hub.locator('#f_qty').fill('2');await hub.evaluate(()=>saveRow());await hub.waitForFunction(()=>!_hasUnpublishedChanges());assert.equal(JSON.parse(shared.inventoryJSON)[0].qty,'2');
 assert.deepEqual(errors,[]);console.log('PASS: fresh Michael/Yousef browsers, one-password edit/autosave, failed-save retry, reload, wrong password, Viewer isolation and hub edit. '+writes+' mocked writes; no live data changed.');
}finally{await browser?.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
