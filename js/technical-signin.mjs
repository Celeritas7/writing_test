// Dedicated callback: the unrelated Learning Hub client never consumes this URL.
import { TECHNICAL_REF, TECHNICAL_ORIGIN } from './technical-access.mjs';
const key='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVsZ3JmdW1id2pvdmJqemppZW1zIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjczNzIyNjcsImV4cCI6MjA4Mjk0ODI2N30.ix5Vh4Y3GXNbQbzVtTD_WSko0L3cr5q_eCnTuDEMh7M';
const client=window.supabase.createClient(TECHNICAL_ORIGIN,key,{auth:{persistSession:true,
  autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce',storageKey:`sb-${TECHNICAL_REF}-auth-token`}});
const status=document.getElementById('status'),signin=document.getElementById('signin');
async function check(){
  status.textContent='Checking Japanese session…';
  try{
    const {data,error}=await client.auth.getUser();
    if(error||!data.user||data.user.is_anonymous||!data.user.email_confirmed_at)throw Error();
    status.textContent='Japanese account verified. Return to writing and choose Verify Japanese session. Server access still depends on approved permissions.';
  }catch{status.textContent='No verified Japanese session. Use Continue with Google to sign in.';}
}
signin.onclick=async()=>{
  signin.disabled=true;
  try{
    const redirect=new URL('technical-signin.html',location.href);
    if(!['https:','http:'].includes(redirect.protocol)||
       (redirect.protocol==='http:'&&!['localhost','127.0.0.1'].includes(redirect.hostname)))throw Error();
    const {error}=await client.auth.signInWithOAuth({provider:'google',options:{
      redirectTo:redirect.href,queryParams:{prompt:'select_account'}}});
    if(error)throw error;
  }catch{status.textContent='Sign-in could not start. The approved callback must be configured before rollout.';signin.disabled=false;}
};
document.getElementById('check').onclick=check;
check();
