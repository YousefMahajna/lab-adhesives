/* Shared password sessions and existing owner sessions use the same inventory. */
(function(root){
 'use strict';
 function create(gistId,fetcher){
  var active=false,started=false,authError=null;
  var legacy=root.AdhesiveGistConnection.create(gistId,fetcher);
  var ready=root.LabFirebaseAuth.ready().catch(function(error){authError=error;});
  function passwordSession(){return Boolean(root.LabPasswordAuth.user());}
  function user(){return root.LabPasswordAuth.user()||root.LabFirebaseAuth.user();}
  function level(){return passwordSession()?'editor':root.LabFirebaseAccess.level(user()?.email);}
  function authorized(){return passwordSession()||Boolean(user()?.emailVerified);}
  async function token(required){if(!required)return null;if(passwordSession())return root.LabPasswordAuth.getIdToken();await ready;return root.LabFirebaseAuth.getIdToken();}
  var shared=root.AdhesiveFirebaseShared.create({databaseUrl:root.LabFirebaseConfig.databaseURL,fetch:fetcher,getIdToken:token,getUser:user,getRole:level,isAuthorized:authorized});
  async function read(){
   try{var result=await shared.read();active=true;started=true;await root.LabFirebaseAccess.load();return result;}
   catch(error){if(error.code!=='NOT_INITIALIZED'||active)throw error;started=true;return legacy.read();}
  }
  return {read:read,patch:function(files){if(!active)throw Error('Shared autosave setup is not finished. Open Shared setup.');return shared.patch(files);},
   connect:async function(password){await root.LabPasswordAuth.signIn(password);return user();},
   disconnect:async function(){await root.LabPasswordAuth.signOut();await root.LabFirebaseAuth.signOut();},getLogin:()=>passwordSession()?'':user()?.email||'',
   isConnected:()=>Boolean(active&&authorized()&&level()!=='none'),canEdit:()=>Boolean(active&&authorized()&&['editor','manager','admin'].includes(level())),
   isPasswordSession:passwordSession,isActive:()=>active,isStarted:()=>started,getUser:user,getLevel:level};
 }
 root.AdhesiveSharedCloud={create:create};
})(globalThis);
