const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),vm=require('node:vm');
const Auth=require('../lab-password-auth.js'),rules=require('../firebase-database-rules.json').rules;
function fixture({enabled=true,password='lab',uid='shared-editor',approved='shared-editor',exists=true}={}){
 const auth={currentUser:null,authStateReady:async()=>{}},calls=[];
 let grant={schema:1,uid:approved,enabled};
 const expected=crypto.createHash('sha256').update('adhesives-lab-password-v1\0'+password).digest('hex');
 const make=()=>auth.currentUser={email:Auth.email,uid,emailVerified:false,getIdToken:async()=> 'shared-token'};
 const sdk={browserSessionPersistence:'session',getAuth:()=>auth,setPersistence:async()=>{},
  signInWithEmailAndPassword:async(a,email,value)=>{calls.push('signIn');if(!exists||email!==Auth.email||value!==expected)throw Object.assign(Error('invalid'),{code:'auth/invalid-credential'});return {user:make()};},
  createUserWithEmailAndPassword:async()=>{calls.push('create');exists=true;return {user:make()};},
  signOut:async()=>{auth.currentUser=null;calls.push('signOut');}};
 const fetch=async(url,o)=>{calls.push({url,method:o.method||'GET'});if(o.method==='PUT')grant=JSON.parse(o.body);return {ok:true,json:async()=>grant};};
 const client=Auth.create({config:{databaseURL:'https://lab-tracker-nvidia-default-rtdb.firebaseio.com'},fetch,crypto:crypto.webcrypto,loadSDK:async()=>[{getApps:()=>[],initializeApp:(c,name)=>({name})},sdk]});
 return {client,calls,auth,get grant(){return grant;}};
}
test('fresh browser accepts the single lab password without personal email or verification',async()=>{
 const {client,calls}=fixture();assert.equal(client.user(),null);await client.signIn('lab');assert.equal(client.user().uid,'shared-editor');assert.equal(client.user().emailVerified,false);assert.equal(await client.getIdToken(),'shared-token');assert.equal(calls.includes('create'),false);
});
test('wrong password never unlocks saving or creates an account',async()=>{
 const {client,calls}=fixture();await assert.rejects(client.signIn('wrong'),/Incorrect lab password/);assert.equal(client.user(),null);assert.equal(calls.includes('create'),false);await assert.rejects(client.getIdToken(),/lab password/);
});
test('unapproved, disabled or mismatched principal cannot unlock',async()=>{
 for(const options of [{enabled:false},{approved:null},{approved:'someone-else'}]){const {client}=fixture(options);await assert.rejects(client.signIn('lab'));assert.equal(client.user(),null);}
});
test('restored technical session alone does not unlock a Viewer page',async()=>{
 const {client,auth}=fixture();await client.ready();auth.currentUser={uid:'shared-editor',email:Auth.email};assert.equal(client.user(),null);
});
test('owner activation writes only the login grant and can be retried',async()=>{
 const f=fixture({exists:false,enabled:false});await assert.rejects(f.client.activate('lab',null),/owner/);await f.client.activate('lab','owner-token');assert.equal(f.grant.uid,'shared-editor');assert.equal(f.grant.enabled,true);
 assert.ok(f.calls.filter(c=>c.method==='PUT').every(c=>new URL(c.url).pathname==='/adhesiveLabLoginV1.json'));
 await f.client.activate('lab','owner-token');assert.equal(f.calls.filter(c=>c==='create').length,1);
});
function snapshot(value){return {val:()=>value??null,exists:()=>value!=null,child(path){return snapshot(path.split('/').reduce((v,k)=>v?.[k],value));}};}
function permits({uid='approved',provider='password',enabled=true,initial=false,email=Auth.email}={}){
 const ctx=vm.createContext({auth:{uid,token:{email,email_verified:false,firebase:{sign_in_provider:provider}}},root:snapshot({adhesiveLabLoginV1:{uid:'approved',enabled}}),data:snapshot(initial?null:{schema:2}),newData:snapshot({schema:2})});vm.runInContext('String.prototype.matches=function(r){return r.test(this)}',ctx);return vm.runInContext(rules.adhesivesSharedV1['.write'],ctx);
}
test('server grants shared editor writes only to the enabled, approved password UID',()=>{
 assert.equal(permits(),true);for(const options of [{uid:'other'},{provider:'anonymous'},{provider:'custom'},{enabled:false},{initial:true},{email:'someone@nvidia.com'}])assert.equal(permits(options),false);
});
test('shared editor cannot change permissions, login grant, or initialize inventory',()=>{
 for(const predicate of [rules.adhesiveAccessV1['.write'],rules.adhesiveLabLoginV1['.write']]){
  const ctx=vm.createContext({auth:{uid:'approved',token:{email:Auth.email,email_verified:false,firebase:{sign_in_provider:'password'}}},newData:snapshot({schema:1})});vm.runInContext('String.prototype.matches=function(r){return r.test(this)}',ctx);assert.equal(vm.runInContext(predicate,ctx),false);
 }
 assert.equal(permits({initial:true}),false);assert.equal(rules['.write'],false);
});
