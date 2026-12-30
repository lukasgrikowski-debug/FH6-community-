// Handy-Benachrichtigungen in der Android-App. Der Hintergrunddienst steht in android/src/PushJob.java, der Server-Teil in 04_push.sql.
addText({de:{push:'Handy-Benachrichtigungen',push_i:'Bei Likes, Kommentaren, neuen Followern und Nachrichten, auch wenn die App zu ist. Das kann etwa 15 Minuten dauern.',push_on:'Einschalten',push_off:'Ausschalten',push_deny:'Android blockiert die Benachrichtigungen. Erlaube sie in den Handy-Einstellungen bei FH6 Community.',push_ok:'Benachrichtigungen sind an.',push_no:'Benachrichtigungen sind aus.'},
en:{push:'Phone notifications',push_i:'For likes, comments, new followers and messages, even when the app is closed. It can take about 15 minutes.',push_on:'Turn on',push_off:'Turn off',push_deny:'Android blocks the notifications. Allow them in your phone settings for FH6 Community.',push_ok:'Notifications are on.',push_no:'Notifications are off.'}});
const Push=(()=>{const A=window.FHPush;
if(!A)return{card:()=>'',stop:async()=>{}};
const on=()=>A.isOn(),inner=()=>`<b>${t('push')}</b><p style="font-size:13px;opacity:.75">${t('push_i')}</p><button data-a="push">${t(on()?'push_off':'push_on')}</button>`;
const draw=()=>{const e=$('push');if(e)e.innerHTML=inner()};
const sync=async()=>on()&&S.uid?Cloud.rpc('push_on',{secret:A.secret()}):{};
const stop=async()=>{const s=A.secret();A.off();draw();await Cloud.rpc('push_off',{secret:s})};
Actions.push=async()=>{if(on()){await stop();toast(t('push_no'))}else A.ask(SUPABASE_KEY,S.lang)};
// Antwort von Android auf die Frage nach der Erlaubnis
const answer=async(ok,quiet)=>{draw();if(!ok){if(!quiet)toast(t('push_deny'));return}const {error}=await sync();if(quiet)return;toast(error?Cloud.err(error):t('push_ok'))};
document.addEventListener('visibilitychange',()=>{if(document.hidden)sync()});
// Beim ersten Start mit Konto einmal fragen, danach nur noch über die Einstellungen.
let n=0;const first=setInterval(()=>{if(!S.uid||!$('gate').hidden||document.hidden)return;if(++n<3)return;clearInterval(first);if(on())sync();else if(!S.pushAsked){S.pushAsked=1;save();A.ask(SUPABASE_KEY,S.lang)}},2000);
return{card:()=>`<div class="g card" id="push">${inner()}</div>`,stop,answer}})();
