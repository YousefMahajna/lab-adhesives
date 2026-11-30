/* One lab password signs in a shared, inventory-only Firebase principal.
   Its UID must be approved once by the owner; it never receives admin access. */
(function(root){
 'use strict';
 const EMAIL='adhesives-lab@lab-tracker-nvidia.firebaseapp.com';
 function create(options){
  let readyPromise,auth,sdk,unlocked=false,grant=null;
  const fetcher=options.fetch||root.fetch.bind(root);
  const endpoint=options.config.databaseURL+'/adhesiveLabLoginV1.json';
  async function ready(){
   if(!readyPromise)readyPromise=(async()=>{
    const modules=await (options.loadSDK?options.loadSDK():Promise.all([import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js')]));
    sdk=modules[1];const name='adhesives-lab-password',app=modules[0].getApps().find(a=>a.name===name)||modules[0].initializeApp(options.config,name);
    auth=sdk.getAuth(app);await sdk.setPersistence(auth,sdk.browserSessionPersistence);await auth.authStateReady();return auth;
   })().catch(error=>{readyPromise=null;throw error;});return readyPromise;
  }
  async function credential(password){
   // Firebase requires a longer credential. This deterministic encoding keeps
   // the user's single password unchanged; it adds no password entropy.
   const bytes=new TextEncoder().encode('adhesives-lab-password-v1\0'+String(password));
   const digest=await (options.crypto||root.crypto).subtle.digest('SHA-256',bytes);
   return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  }
  async function loadGrant(){
   const response=await fetcher(endpoint,{cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw Error('Lab login setup could not be checked. Ask Yousef to publish the updated database rules.');
   grant=await response.json();return grant;
  }
  function matches(user){return Boolean(user&&user.email===EMAIL&&grant?.enabled===true&&grant.uid===user.uid);}
  function user(){return unlocked&&matches(auth?.currentUser)?auth.currentUser:null;}
  async function signIn(password){
   unlocked=false;await ready();await loadGrant();
   if(!grant?.enabled||!grant.uid)throw Error('The single lab login needs one-time activation by Yousef in Shared setup. No additional user account is needed.');
   try{await sdk.signInWithEmailAndPassword(auth,EMAIL,await credential(password));}
   catch(error){if(['auth/invalid-credential','auth/wrong-password','auth/user-not-found','auth/invalid-login-credentials'].includes(error.code))throw Error('Incorrect lab password.');throw error;}
   if(!matches(auth.currentUser)){await sdk.signOut(auth);throw Error('Lab login configuration does not match the approved shared account. Ask Yousef to activate it again.');}
   unlocked=true;return user();
  }
  async function activate(password,ownerToken){
   if(!ownerToken)throw Error('The owner must be signed in before activating the lab login.');
   await ready();const value=await credential(password);let result;
   try{result=await sdk.signInWithEmailAndPassword(auth,EMAIL,value);}
   catch(error){
    if(!['auth/invalid-credential','auth/wrong-password','auth/user-not-found','auth/invalid-login-credentials'].includes(error.code))throw error;
    try{result=await sdk.createUserWithEmailAndPassword(auth,EMAIL,value);}
    catch(createError){if(createError.code==='auth/email-already-in-use')throw Error('The shared lab account already exists with a different password. No permissions were changed.');throw createError;}
   }
   const next={schema:1,uid:result.user.uid,enabled:true,updatedAt:new Date().toISOString()};
   const response=await fetcher(endpoint+'?auth='+encodeURIComponent(ownerToken),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(next),signal:AbortSignal.timeout(20000)});
   if(!response.ok)throw Error('Lab login is not activated. Publish the updated database rules, then retry Activate lab login. Existing inventory has not been changed.');
   grant=await response.json();unlocked=matches(auth.currentUser);return user();
  }
  async function getIdToken(){const current=user();if(!current)throw Error('Enter the lab password before saving.');return current.getIdToken();}
  async function signOut(){unlocked=false;await ready();await sdk.signOut(auth);}
  return {ready,signIn,activate,user,getIdToken,signOut};
 }
 const api={create,email:EMAIL};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else{root.AdhesiveLabPasswordAuth=api;root.LabPasswordAuth=create({config:root.LabFirebaseConfig});}
})(globalThis);
