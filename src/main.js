import {createClient} from '@supabase/supabase-js';
import {Capacitor} from '@capacitor/core';
import {App as NativeApp} from '@capacitor/app';
import {Preferences} from '@capacitor/preferences';
import {PushNotifications} from '@capacitor/push-notifications';
import {SUPABASE_URL,SUPABASE_ANON_KEY} from './config.js';
const $=s=>document.querySelector(s), app=$('#app');
const nativeAuthStorage={
 async getItem(key){const {value}=await Preferences.get({key});return value;},
 async setItem(key,value){await Preferences.set({key,value});},
 async removeItem(key){await Preferences.remove({key});}
};
const db=createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,...(Capacitor.isNativePlatform()?{storage:nativeAuthStorage}:{})}});
const FCM_ENABLED=import.meta.env.VITE_FCM_ENABLED==='true';
const COURIER_EMAIL_REDIRECT='https://ventasrodrigomaldonado-ux.github.io/BARRIO-FOOD-REPARTO/';
// Keep the first screen and Realtime available before optional native push registration.
const S={session:null,role:'',member:null,courier:null,timer:null,boardTimer:null,proposalTimer:null,realtime:null,realtimeStatus:'',realtimeRetryTimer:null,realtimeAttempts:0,chatServiceId:null,chatReturnView:null,chatLogo:'',pushToken:null,view:'home'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mx=v=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0}).format(Number(v||0));
function notice(t,bad=false){const n=$('#notice');if(n){n.textContent=t;n.classList.toggle('bad',bad);}}
function login(){
app.innerHTML=`<main class="login"><section class="login-card"><img src="./icons/icon-512.png" alt="Barrio Food"><p class="eyebrow">PLATAFORMA DE ENTREGAS</p><h1>Barrio Food Reparto</h1><p>Acceso para restaurantes y repartidores.</p>
<form id="login-form"><label>Correo electrónico<input name="email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" required></label><label>Contraseña<span class="password-wrap"><input id="login-password" name="password" type="text" autocomplete="current-password" required></span></label><button id="login-submit" class="primary">Iniciar sesión</button><p id="error" class="error" role="alert"></p><button id="show-register" class="secondary" type="button">Registrarme como repartidor</button></form>
<form id="register-form" class="form" style="display:none"><h2>Registro de repartidor</h2><p class="muted">Tus datos crearán tu ficha y se actualizarán automáticamente en el directorio.</p><label>Nombre completo<input name="full_name" autocomplete="name" maxlength="120" required></label><label>Teléfono<input name="phone" type="tel" autocomplete="tel" maxlength="25" required></label><label class="wide">Domicilio completo<input name="private_address" autocomplete="street-address" maxlength="240" required></label><label class="wide">Correo electrónico<input name="email" type="email" autocomplete="email" autocapitalize="none" required></label><label>Contraseña<span class="password-wrap"><input id="register-password" name="password" type="text" autocomplete="new-password" minlength="8" required></span></label><label>Confirmar contraseña<span class="password-wrap"><input id="register-password-confirm" name="password_confirm" type="text" autocomplete="new-password" minlength="8" required></span></label><button id="register-submit" class="primary wide">Crear mi registro</button><p id="register-error" class="error wide" role="alert"></p><button id="back-login" class="secondary wide" type="button">Ya tengo cuenta · Iniciar sesión</button></form></section></main>`;
const password=$('#login-password'),submit=$('#login-submit');
$('#show-register').onclick=()=>{$('#login-form').style.display='none';$('#register-form').style.display='grid';};
$('#back-login').onclick=()=>{$('#register-form').style.display='none';$('#login-form').style.display='grid';};
$('#login-form').onsubmit=async e=>{e.preventDefault();if(!Capacitor.isNativePlatform()&&'Notification' in window&&Notification.permission==='default'){try{await Notification.requestPermission();}catch{}}const f=new FormData(e.currentTarget);const email=String(f.get('email')||'').trim().toLowerCase();const passwordValue=String(f.get('password')||'');const error=$('#error');error.textContent='';submit.disabled=true;submit.textContent='Verificando…';try{const {data,error:authError}=await db.auth.signInWithPassword({email,password:passwordValue});if(authError)throw authError;await identify(data.session);}catch(x){error.textContent=x.message==='Invalid login credentials'?'Correo o contraseña no coinciden. Verifica el correo utilizado o restablece la contraseña.':x.message;}finally{if($('#login-submit')){submit.disabled=false;submit.textContent='Iniciar sesión';}}};
$('#register-form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const full_name=String(f.get('full_name')||'').trim();const phone=String(f.get('phone')||'').trim();const private_address=String(f.get('private_address')||'').trim();const email=String(f.get('email')||'').trim().toLowerCase();const passwordValue=String(f.get('password')||'');const confirm=String(f.get('password_confirm')||'');const error=$('#register-error'),button=$('#register-submit');error.textContent='';if(full_name.length<3||phone.length<8||private_address.length<8){error.textContent='Completa nombre, teléfono y domicilio correctamente.';return;}if(passwordValue.length<8||passwordValue!==confirm){error.textContent='La contraseña debe tener al menos 8 caracteres y coincidir en ambos campos.';return;}button.disabled=true;button.textContent='Guardando registro…';try{const {data,error:authError}=await db.auth.signUp({email,password:passwordValue,options:{emailRedirectTo:COURIER_EMAIL_REDIRECT,data:{account_type:'courier',full_name,phone,private_address}}});if(authError)throw authError;if(data.session){const {error:profileError}=await db.from('bfd_couriers').upsert({auth_user_id:data.user.id,full_name,phone,email,private_address,availability_status:'unavailable'},{onConflict:'auth_user_id'});if(profileError)throw profileError;await identify(data.session);}else{error.classList.remove('bad');error.textContent='Cuenta creada. Confirma tu correo y después inicia sesión; tus datos se guardarán automáticamente en tu ficha.';$('#register-form').reset();}}catch(x){error.textContent=x.message||'No se pudo completar el registro.';}finally{button.disabled=false;button.textContent='Crear mi registro';}};
}

function publicLanding(){
app.innerHTML=`<main class="login"><section class="login-card public-request-card">
<img src="./icons/icon-512.png" alt="Barrio Food Reparto">
<p class="eyebrow">SERVICIO DE REPARTO</p>
<h1>Solicita un repartidor</h1>
<p>Entra sin contraseña. Déjanos tus datos para localizarte y publicar tu solicitud.</p>
<form id="public-request-form" class="form">
<label>Nombre completo<input name="customer_name" autocomplete="name" maxlength="100" required placeholder="Tu nombre"></label>
<label>Teléfono de contacto<input name="customer_phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" required placeholder="10 dígitos con lada"></label>
<label class="wide">Dirección de entrega<input name="destination" autocomplete="street-address" maxlength="240" required placeholder="Calle, número, colonia y referencias"></label>
<label class="wide">Zona o colonia<input name="zone" maxlength="120" placeholder="Ej. Versalles, Centro, Las Juntas"></label>
<label class="wide">Indicaciones adicionales<textarea name="details" maxlength="1000" placeholder="Referencias, acceso o qué necesitas transportar"></textarea></label>
<label>Pago sugerido (MXN)<input name="amount" type="number" min="0" max="5000" step="1" value="60" required></label>
<button id="public-request-submit" class="primary wide">Enviar solicitud</button>
<p id="public-request-error" class="error wide" role="alert"></p>
</form>
<p class="muted">Tus datos se usan para gestionar esta solicitud y coordinar el servicio.</p>
<button id="courier-login-link" class="secondary wide" type="button">Acceso para repartidores y restaurantes</button>
</section></main>`;
$('#courier-login-link').onclick=login;
$('#public-request-form').onsubmit=submitPublicRequest;
}
async function submitPublicRequest(e){
e.preventDefault();
const form=e.currentTarget;
const values=new FormData(form);
const button=$('#public-request-submit');
const error=$('#public-request-error');
const payload={
p_customer_name:String(values.get('customer_name')||'').trim(),
p_customer_phone:String(values.get('customer_phone')||'').trim(),
p_destination:String(values.get('destination')||'').trim(),
p_zone:String(values.get('zone')||'').trim(),
p_details:String(values.get('details')||'').trim(),
p_offered_amount:Number(values.get('amount')||60)
};
error.textContent='';
button.disabled=true;
button.textContent='Enviando solicitud…';
try{
const {data,error:requestError}=await db.rpc('bfd_create_public_delivery_request',payload);
if(requestError)throw requestError;
const result=Array.isArray(data)?data[0]:data;
if(!result?.folio)throw new Error('No se recibió la confirmación del servicio.');
app.innerHTML=`<main class="login"><section class="login-card public-request-card">
<img src="./icons/icon-512.png" alt="Barrio Food Reparto">
<p class="eyebrow">SOLICITUD RECIBIDA</p>
<h1>¡Listo! Estamos buscando repartidor.</h1>
<p>Guarda este folio para identificar tu solicitud:</p>
<h2 class="public-folio">${esc(result.folio)}</h2>
<p>Un repartidor podrá revisar el servicio y enviar una propuesta. Mantén disponible tu teléfono.</p>
<button id="new-public-request" class="primary wide">Solicitar otro servicio</button>
</section></main>`;
$('#new-public-request').onclick=publicLanding;
}catch(errorValue){
error.textContent=errorValue?.message||'No se pudo enviar la solicitud. Intenta de nuevo.';
button.disabled=false;
button.textContent='Enviar solicitud';
}
}

function startCourierHeartbeat(){
clearInterval(S.timer);
const pulse=async()=>{
if(!S.session||S.role!=='courier'||document.visibilityState==='hidden')return;
const {error}=await db.rpc('bfd_courier_heartbeat');
if(error)console.warn('Courier heartbeat temporal:',error.message);
};
S.timer=setInterval(pulse,25000);
}
async function resumeCourierSession(){
if(!S.session||S.role!=='courier')return;
const {error}=await db.rpc('bfd_courier_start_shift');
if(error){notice('No se pudo reactivar el turno: '+error.message,true);return;}
startCourierHeartbeat();
connectRealtime(true);
if(S.view==='home')void board($('#board'));
}
function startCourierBoardRefresh(){
clearInterval(S.boardTimer);
S.boardTimer=setInterval(()=>{
if(S.session&&S.role==='courier'&&S.view==='home'&&document.visibilityState==='visible')void board($('#board'));
},8000);
}
async function identify(session){S.session=session;const uid=session.user.id;const [m,c]=await Promise.all([db.from('bfd_restaurant_members').select('id,restaurant_id,branch_id,member_role,bfd_restaurants(name,slug,bfd_branches(public_menu_url,is_main,is_active))').eq('user_id',uid).eq('is_active',true).limit(1),db.from('bfd_couriers').select('id,full_name,availability_status').eq('auth_user_id',uid).limit(1)]);if(m.error)throw m.error;if(c.error)throw c.error;S.member=m.data?.[0]||null;S.courier=c.data?.[0]||null;if(!S.member&&!S.courier&&session.user.user_metadata?.account_type==='courier'){const meta=session.user.user_metadata||{};const full_name=String(meta.full_name||'').trim(),phone=String(meta.phone||'').trim(),private_address=String(meta.private_address||'').trim();if(full_name&&phone&&private_address){const {error:saveError}=await db.from('bfd_couriers').upsert({auth_user_id:uid,full_name,phone,email:session.user.email||null,private_address,availability_status:'unavailable'},{onConflict:'auth_user_id'});if(saveError)throw saveError;const {data:profile,error:readError}=await db.from('bfd_couriers').select('id,full_name,availability_status').eq('auth_user_id',uid).single();if(readError)throw readError;S.courier=profile;}}if(S.member)S.role='restaurant';else if(S.courier)S.role='courier';else throw Error('Tu cuenta no tiene un perfil autorizado. Completa el registro de repartidor desde esta pantalla.');if(S.role==='courier'){const {error}=await db.rpc('bfd_courier_start_shift');if(error)throw error;startCourierHeartbeat();startCourierBoardRefresh();}connectRealtime();render();void setupPush().catch(error=>{console.error('setupPush:',error);notice('La aplicación funciona, pero no se pudieron activar las notificaciones: '+(error?.message||'Error'),true);});}
async function setupPush(){
if(!Capacitor.isNativePlatform()){
if('Notification' in window&&Notification.permission==='default'){
try{await Notification.requestPermission();}catch{}
}
return;
}
if(!FCM_ENABLED){
notice('La aplicación está activa. Las notificaciones push nativas se habilitarán al configurar Firebase.');
return;
}
try{
let permission=await PushNotifications.checkPermissions();
if(permission.receive!=='granted')permission=await PushNotifications.requestPermissions();
if(permission.receive!=='granted'){notice('Activa los permisos de notificación para recibir avisos.');return;}
await PushNotifications.addListener('registration',async token=>{
S.pushToken=token.value;
const {error}=await db.rpc('bfd_register_notification_token',{p_token:token.value,p_platform:'android'});
if(error)notice('No se pudo registrar el dispositivo para notificaciones: '+error.message,true);
else notice('Notificaciones activadas en este dispositivo.');
});
await PushNotifications.addListener('registrationError',error=>notice('Error al registrar notificaciones: '+(error?.error||'Firebase no está configurado.'),true));
await PushNotifications.addListener('pushNotificationReceived',notification=>{
notice(notification.title||'Tienes una nueva notificación.');
const eventType=notification.data?.event_type;
if(eventType==='service_published'&&S.role==='courier'){S.view='home';load();}
else if(S.role==='restaurant'&&['proposal_sent','proposal_accepted','proposal_rejected'].includes(eventType)){S.view='services';load();}
else if(S.role==='courier'&&['proposal_accepted','proposal_rejected','delivery_assigned','delivery_completed'].includes(eventType)){S.view='services';load();}
const serviceId=notification.data?.service_id;
if(serviceId&&S.chatServiceId===serviceId)void refreshChatMessages(serviceId);
});
await PushNotifications.addListener('pushNotificationActionPerformed',action=>{
const data=action.notification?.data||{};
const serviceId=data.service_id;
if(data.event_type==='service_published'&&S.role==='courier'){S.view='home';load();return;}
if(S.role==='restaurant'&&['proposal_sent','proposal_accepted','proposal_rejected'].includes(data.event_type)){S.view='services';load();return;}
if(S.role==='courier'&&['proposal_accepted','proposal_rejected','delivery_assigned','delivery_completed'].includes(data.event_type)){S.view='services';load();return;}
if(serviceId){S.view='services';load();if(data.event_type==='chat_message')openChat(serviceId);}
});
await PushNotifications.register();
}catch(error){
notice('No se pudieron activar las notificaciones push. Falta completar la configuración de Firebase: '+(error?.message||''),true);
}
}
async function sendPush(event_type,service_id=null,proposal_id=null){
for(let attempt=0;attempt<3;attempt++){
try{
const {data,error}=await db.functions.invoke('bfd-send-push',{body:{event_type,service_id,proposal_id}});
if(error)throw error;
if(data?.error)throw new Error(data.error);
if(data?.failed>0)notice('Aviso: '+data.sent+' notificación(es) enviadas y '+data.failed+' fallidas.',true);
if(data?.sent===0&&data?.reason==='No hay destinatarios activos')notice('Servicio publicado. No hay cuentas de repartidor registradas para recibir avisos.',true);
return data;
}catch(error){
const retryable=error?.name==='FunctionsFetchError'||/Failed to send a request to the Edge Function/i.test(error?.message||'');
if(retryable&&attempt<2){await new Promise(resolve=>setTimeout(resolve,600*(attempt+1)));continue;}
console.warn('Push dispatch:',error);
notice('La operación quedó guardada, pero el servicio de notificaciones no respondió: '+(error?.message||'Error de conexión'),true);
return null;
}
}
return null;
}
function browserNotice(title,body){
if(!Capacitor.isNativePlatform()&&'Notification' in window&&Notification.permission==='granted'){
try{new Notification(title,{body,icon:'./icons/icon-192.png'});}catch{}
}
}
function scheduleRealtimeReconnect(){
if(!S.session||S.realtimeRetryTimer)return;
const delay=Math.min(30000,1000*Math.pow(2,Math.min(S.realtimeAttempts,5)));
S.realtimeAttempts+=1;
S.realtimeRetryTimer=window.setTimeout(()=>{
S.realtimeRetryTimer=null;
S.realtimeStatus='';
void connectRealtime();
},delay);
}
function appendChatMessage(message){
const list=$('#chat-messages');
if(!list||!message)return;
const messageId=message.id?String(message.id):'';
if(messageId&&list.querySelector('[data-message-id="'+CSS.escape(messageId)+'"]'))return;
if(message.sender_user_id===S.session?.user?.id){const pending=[...list.querySelectorAll('.chat-line')].some(node=>node.dataset.messageId?.startsWith('local-')&&node.textContent.includes(String(message.body||'')));if(pending)return;}
const wasNearBottom=list.scrollHeight-list.scrollTop-list.clientHeight<90;
const restaurantMessage=S.role==='courier'?message.sender_user_id!==S.session.user.id:message.sender_user_id===S.session.user.id;
const line=document.createElement('div');
line.className='chat-line'+(restaurantMessage?' restaurant-line':'');
if(messageId)line.dataset.messageId=messageId;
if(restaurantMessage){
const avatar=document.createElement('img');
avatar.className='message-avatar';
avatar.src=S.chatLogo||'./icons/icon-192.png';
avatar.alt='Logo del restaurante';
avatar.onerror=()=>{avatar.onerror=null;avatar.src='./icons/icon-192.png';};
line.append(avatar);
}
const bubble=document.createElement('p');
bubble.className='chat-message';
bubble.textContent=String(message.body||'');
const time=document.createElement('small');
time.textContent=new Date(message.created_at||Date.now()).toLocaleString('es-MX');
bubble.append(time);
line.append(bubble);
list.append(line);
if(wasNearBottom)list.scrollTop=list.scrollHeight;
}
async function refreshChatMessages(serviceId){
if(S.chatServiceId!==serviceId)return;
const {data,error}=await db.from('bfd_delivery_messages').select('id,sender_user_id,body,message_type,created_at').eq('service_id',serviceId).order('created_at');
if(error){notice('No se pudieron actualizar los mensajes: '+error.message,true);return;}
if(S.chatServiceId!==serviceId)return;
const list=$('#chat-messages');
if(!list)return;
const wasNearBottom=list.scrollHeight-list.scrollTop-list.clientHeight<90;
list.replaceChildren();
(data||[]).forEach(appendChatMessage);
if(wasNearBottom)list.scrollTop=list.scrollHeight;
}
function connectRealtime(force=false){
if(!S.session)return;
if(S.realtimeRetryTimer){clearTimeout(S.realtimeRetryTimer);S.realtimeRetryTimer=null;}
if(!force&&(S.realtimeStatus==='SUBSCRIBED'||S.realtimeStatus==='CONNECTING'))return;
if(S.realtime){
const previous=S.realtime;
S.realtime=null;
void db.removeChannel(previous);
}
S.realtimeStatus='CONNECTING';
const channel=db.channel('bfd-reparto-'+S.session.user.id);
S.realtime=channel;
channel
.on('postgres_changes',{event:'*',schema:'public',table:'bfd_delivery_proposals'},payload=>{
const row=payload.new||payload.old||{};
if(S.role==='restaurant'&&S.member){
notice('Nueva actividad en las propuestas de tus servicios.');
browserNotice('Nueva propuesta de repartidor','Revisa las propuestas de tu servicio.');
const host=row.service_id?$('#props-'+CSS.escape(row.service_id)):null;
if(S.view==='services'&&host)void proposals(row.service_id);else if(S.view==='services')void load();
}else if(S.role==='courier'&&row.courier_user_id===S.session.user.id&&row.status&&row.status!=='pending'){
notice(row.status==='accepted'?'¡El restaurante aceptó tu propuesta!':'El restaurante respondió a tu propuesta.');
browserNotice('Actualización de propuesta',row.status==='accepted'?'Tu propuesta fue aceptada.':'El restaurante respondió a tu propuesta.');
if(S.view==='services'||S.view==='history')load();
}
})
.on('postgres_changes',{event:'*',schema:'public',table:'bfd_delivery_services'},payload=>{
const row=payload.new||payload.old||{};
if(S.role==='restaurant'&&S.member&&row.restaurant_id===S.member.restaurant_id){
if(S.view==='services'||S.view==='history')load();
}
if(S.role==='courier'&&row.courier_id===S.courier?.id&&row.status==='assigned'){
notice('¡Tienes un servicio asignado!');
browserNotice('Nuevo reparto asignado','Tienes un servicio nuevo.');
if(S.view==='services'||S.view==='history')load();
}
if(S.role==='courier'&&row.status==='published'&&(S.view==='home'||S.view==='services'))board(S.view==='home'?$('#board'):$('#panel'));
})
.on('postgres_changes',{event:'INSERT',schema:'public',table:'bfd_delivery_messages'},payload=>{
const row=payload.new||{};
if(row.sender_user_id!==S.session.user.id&&(S.role==='restaurant'||S.role==='courier')){
notice('Nuevo mensaje en el servicio.');
browserNotice('Nuevo mensaje de reparto','Tienes un mensaje nuevo.');
if(row.service_id===S.chatServiceId)appendChatMessage(row);
}
})
.subscribe(status=>{
if(S.realtime!==channel)return;
S.realtimeStatus=status;
if(status==='SUBSCRIBED'){
S.realtimeAttempts=0;
notice('Conexión en vivo activa.');
}
if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){
S.realtime=null;
S.realtimeStatus='';
notice('Conexión en vivo interrumpida. Reconectando automáticamente…',true);
void db.removeChannel(channel);
scheduleRealtimeReconnect();
}
});
}
function frame(body){
const restaurant=S.role==='restaurant';
const active=(key)=>S.view===key?'active':'';
const restaurantBranches=S.member?.bfd_restaurants?.bfd_branches||[];
const publicMenuUrl=restaurantBranches.find(branch=>branch.is_main&&branch.is_active&&branch.public_menu_url)?.public_menu_url||restaurantBranches.find(branch=>branch.is_active&&branch.public_menu_url)?.public_menu_url||'';
const sidebar=restaurant?`<aside class="restaurant-sidebar"><a class="sidebar-brand" href="${esc(publicMenuUrl||'#menu-publico-no-configurado')}" ${publicMenuUrl?'target="_blank" rel="noopener"':'aria-disabled="true"'}><img src="./icons/icon-512.png" alt="Barrio Food"><span>BARRIO FOOD<small>REPARTO · RESTAURANTE</small></span></a><nav class="side-links">${publicMenuUrl?`<a class="side-link" href="${esc(publicMenuUrl)}" target="_blank" rel="noopener"><span>⌂</span><b>Menú Público</b></a>`:'<button class="side-link" type="button" data-menu-missing><span>⌂</span><b>Menú Público</b></button>'}<button class="side-link" data-tab="couriers"><span>♙</span><b>Repartidores registrados</b></button></nav><div class="sidebar-foot">Tu negocio más cerca de tu comunidad.</div></aside>`:'';
const actions=restaurant?'<nav class="action-tabs"><button class="'+active('home')+'" data-tab="home"><span>＋</span>Nuevo servicio</button><button class="'+active('services')+'" data-tab="services"><span>✓</span>Aceptar repartidor</button><button class="'+active('chats')+'" data-tab="chats"><span>▤</span>Chats</button><button class="'+active('ratings')+'" data-tab="ratings"><span>★</span>Calificar repartidor</button><button class="'+active('clock')+'" data-tab="clock"><span>◷</span>Fecha y hora</button></nav>':'<nav class="tabs"><button data-tab="home">Resumen</button><button data-tab="services">Servicios disponibles</button><button data-tab="history">Historial</button></nav>';
app.innerHTML=`<div class="${restaurant?'restaurant-shell':''}">${sidebar}<div class="app-main"><header class="top"><a class="brand"><img src="./icons/icon-192.png" alt=""><b>BARRIO FOOD <small>REPARTO</small></b></a><div class="top-user"><span class="online-dot"></span><span>${esc(restaurant?S.member.bfd_restaurants?.name:S.courier.full_name)}</span><button id="logout" class="secondary">Cerrar sesión</button></div></header><main class="page"><div class="page-heading"><div><p class="eyebrow">CENTRO DE OPERACIONES</p><h1>${restaurant?'BARRIO REPARTO – RESTAURANTE':'Panel del repartidor'}</h1><p class="muted">${restaurant?'Gestiona tus entregas, repartidores y conversaciones desde un solo lugar.':'Envía tu tiempo y tarifa. Tú decides qué servicio cotizar.'}</p></div><div class="live-clock" id="header-clock"></div></div>${actions}<section id="panel">${body}</section><div id="notice"></div></main></div></div>`;
$('#logout').onclick=logout;
document.querySelectorAll('[data-tab]').forEach(button=>button.onclick=()=>{S.view=button.dataset.tab;syncNavigation();load();});
$('#panel')?.addEventListener('click',event=>{if(event.target.closest('[data-menu-missing]'))notice('El menú público de este restaurante todavía no tiene una dirección configurada.',true);});
syncNavigation();
const clock=$('#header-clock');
if(clock){const updateClock=()=>{const now=new Date();clock.innerHTML='<b>'+now.toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'})+'</b><small>'+now.toLocaleDateString('es-MX',{weekday:'short',day:'2-digit',month:'short',year:'numeric'})+'</small>';};updateClock();}
}
function syncNavigation(){
document.querySelectorAll('.action-tabs [data-tab]').forEach(button=>button.classList.toggle('active',button.dataset.tab===S.view));
document.querySelectorAll('.side-links [data-tab]').forEach(button=>button.classList.toggle('active',button.dataset.tab===S.view));
}
function render(){frame('');load();}
async function load(){
syncNavigation();
clearInterval(S.proposalTimer);S.proposalTimer=null;
const p=$('#panel');if(!p)return;p.innerHTML='<p class="muted">Cargando…</p>';
if(S.view==='history'){await history(p);return;}
if(S.role==='courier'&&S.view==='services'){await courierAssigned(p);return;}
if(S.role==='restaurant'){
if(S.view==='home')p.innerHTML=`<section class="panel welcome-panel"><div><span class="section-kicker">NUEVA SOLICITUD</span><h2>Solicita un repartidor</h2><p class="muted">Publica los datos de la entrega para recibir propuestas de repartidores disponibles.</p></div><form id="publish" class="form"><label>Dirección de entrega<input name="destination" required maxlength="240" placeholder="Calle, número, colonia y referencias"></label><label>Zona o colonia<input name="zone" required maxlength="120" placeholder="Colonia o zona"></label><label>Pedido listo en (minutos)<input name="ready" type="number" min="0" max="240" value="10"></label><label>Pago sugerido (MXN)<input name="amount" type="number" min="1" step=".5" required placeholder="Ej. 65"></label><label class="wide">Indicaciones para el repartidor<textarea name="details" maxlength="1000" placeholder="Referencias, acceso o instrucciones especiales"></textarea></label><button class="primary">Publicar nuevo servicio</button></form></section><section class="panel compact-panel"><h2>Actividad reciente</h2><p class="muted">Consulta las propuestas y el estado de tus entregas en las pestañas superiores.</p><button class="secondary" data-tab="services">Ver solicitudes y repartidores</button></section>`;
else if(S.view==='services')await restaurantServices(p);
else if(S.view==='chats')await restaurantChats(p);
else if(S.view==='ratings')await restaurantRatings(p);
else if(S.view==='clock')p.innerHTML=`<section class="panel clock-panel"><span class="section-kicker">FECHA Y HORA LOCAL</span><div class="clock-face" id="restaurant-clock"></div><p class="muted">La hora se muestra según el dispositivo desde el que estás usando Barrio Reparto.</p></section>`;
else if(S.view==='couriers')await registeredCouriers(p);
else if(S.view==='business')p.innerHTML=`<section class="panel"><span class="section-kicker">MI NEGOCIO</span><h2>Administración de tu negocio</h2><p class="muted">Desde aquí podrás regresar a la operación de reparto. La conexión directa al panel administrativo central se integrará cuando confirmemos su dirección de acceso, sin enviarte a una ruta incorrecta.</p><a class="primary link-button" href="https://ventas-javier-maldonado.github.io/BARRIO-FOOD-DIGITAL/" target="_blank" rel="noopener">Volver al menú público</a></section>`;
$('#publish')?.addEventListener('submit',publish);
const rc=$('#restaurant-clock');if(rc){const tick=()=>{const n=new Date();rc.innerHTML='<strong>'+n.toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit',second:'2-digit'})+'</strong><span>'+n.toLocaleDateString('es-MX',{weekday:'long',day:'2-digit',month:'long',year:'numeric'})+'</span>';};tick();clearInterval(S.clockTimer);S.clockTimer=setInterval(tick,1000);}
return;
}
if(S.view==='home')p.innerHTML='<section class="panel"><h2>Tu sesión está activa</h2><p class="muted">Mientras mantengas conexión, recibirás servicios nuevos. Si no puedes tomar uno, simplemente ignóralo.</p><button id="board-refresh" class="secondary">Actualizar servicios</button><div id="board"></div></section>';
$('#board-refresh')?.addEventListener('click',()=>board($('#board')));await board(S.view==='home'?$('#board'):p);
}
async function publish(e){e.preventDefault();const f=new FormData(e.currentTarget);const payload={restaurant_id:S.member.restaurant_id,branch_id:S.member.branch_id,requested_by:S.session.user.id,destination:String(f.get('destination')).trim(),zone:String(f.get('zone')).trim(),details:String(f.get('details')||'').trim()||null,ready_in_minutes:Number(f.get('ready')||0),offered_amount:Number(f.get('amount')),status:'published'};const {data,error}=await db.from('bfd_delivery_services').insert(payload).select('id').single();if(error){notice(error.message,true);return;}notice('Solicitud publicada.');if(data?.id)sendPush('service_published',data.id);S.view='services';load();}
async function board(p){if(!p)return;const {data,error}=await db.rpc('bfd_courier_service_board');if(error){p.innerHTML='<p class="error">'+esc(error.message)+'</p>';return;}p.innerHTML=data?.length?data.map(s=>`<article class="card"><div class="restaurant-identity"><img src="${esc(s.restaurant_logo_url||'./icons/icon-192.png')}" alt="Logo de ${esc(s.restaurant_name||'restaurante')}" onerror="this.onerror=null;this.src='./icons/icon-192.png'"><div><b>${esc(s.restaurant_name||'Restaurante')}</b><small>${esc(s.folio)}</small></div><span class="pill">Nuevo</span></div><h3>${esc(s.destination||s.zone||'Servicio solicitado')}</h3><p>Zona: ${esc(s.zone||'Por confirmar')}</p><p>Pago sugerido <b>${mx(s.offered_amount)}</b> · Pedido listo en <b>${s.ready_in_minutes} min</b></p>${s.restaurant_name==='Servicio particular'?'<button class="primary" data-public-accept="'+esc(s.service_id)+'">Aceptar y tomar este servicio</button>':`<form class="proposal" data-id="${esc(s.service_id)}"><label>Tiempo para llegar (min)<input name="eta" type="number" min="1" max="240" value="20" required></label><label>Tu tarifa (MXN)<input name="amount" type="number" min="1" step=".5" value="${Number(s.offered_amount)||60}" required></label><label class="wide">Mensaje<input name="note" maxlength="300" placeholder="Puedo recogerlo cuando esté listo"></label><button class="primary">Enviar propuesta</button></form>`}</article>`).join(''):'<div class="empty">No hay servicios nuevos por el momento.</div>';p.querySelectorAll('.proposal').forEach(f=>f.onsubmit=sendProposal);p.querySelectorAll('[data-public-accept]').forEach(b=>b.onclick=()=>acceptPublicService(b.dataset.publicAccept));}
async function acceptPublicService(id){
if(!confirm('¿Deseas aceptar este servicio? Al confirmarlo verás los datos de contacto del cliente.'))return;
const {error}=await db.rpc('bfd_accept_delivery',{p_service_id:id});
if(error){notice(error.message,true);return;}
notice('Servicio asignado. Ya puedes consultar los datos del cliente.');
S.view='services';
await load();
}
async function sendProposal(e){
e.preventDefault();
const form=e.currentTarget;
const button=form.querySelector('button[type="submit"],button:not([type])');
if(button){button.disabled=true;button.textContent='Enviando propuesta…';}
const values=new FormData(form);
const serviceId=form.dataset.id;
try{
const {data,error}=await db.rpc('bfd_submit_delivery_proposal',{
p_service_id:serviceId,
p_eta_minutes:Number(values.get('eta')),
p_proposed_amount:Number(values.get('amount')),
p_note:String(values.get('note')||'')
});
if(error)throw error;
if(!data?.id)throw new Error('Supabase no confirmó el registro de la propuesta. Intenta actualizar los servicios.');
notice('¡Propuesta enviada! El restaurante ya puede verla y elegirte.');
browserNotice('Propuesta enviada','Tu propuesta fue enviada al restaurante.');
sendPush('proposal_sent',serviceId,data.id);
await board($('#board'));
}catch(error){
notice('No se pudo enviar la propuesta: '+(error?.message||'Error inesperado'),true);
if(button){button.disabled=false;button.textContent='Enviar propuesta';}
console.error('bfd_submit_delivery_proposal:',error);
}
}
async function restaurantServices(p){const {data,error}=await db.from('bfd_delivery_services').select('id,folio,destination,zone,details,offered_amount,ready_in_minutes,status,created_at').eq('restaurant_id',S.member.restaurant_id).order('created_at',{ascending:false});if(error){p.innerHTML='<p class="error">'+esc(error.message)+'</p>';return;}p.innerHTML=data?.length?data.map(s=>`<article class="card"><div class="row"><b>${esc(s.folio)}</b><span class="pill">${esc(s.status)}</span></div><h3>${esc(s.destination)}</h3><p class="muted">${esc(s.zone||'')} · ${mx(s.offered_amount)} · Listo en ${s.ready_in_minutes||0} min</p><div id="props-${esc(s.id)}">Cargando propuestas…</div>${s.status==="assigned"?'<button class="secondary" data-chat="'+esc(s.id)+'">Abrir chat privado</button>':""}</article>`).join(''):'<div class="empty">Todavía no publicas servicios.</div>';for(const s of data||[])await proposals(s.id);clearInterval(S.proposalTimer);S.proposalTimer=setInterval(()=>{for(const s of data||[])proposals(s.id);},2500);p.querySelectorAll('[data-chat]').forEach(b=>b.onclick=()=>openChat(b.dataset.chat));}
async function restaurantChats(p){
const {data,error}=await db.from('bfd_delivery_services').select('id,folio,destination,zone,status,created_at,courier_id').eq('restaurant_id',S.member.restaurant_id).in('status',['assigned','picked_up','in_transit']).order('created_at',{ascending:false});
if(error){p.innerHTML='<p class="error">'+esc(error.message)+'</p>';return;}
p.innerHTML='<section class="panel"><h2>Conversaciones de entregas activas</h2><p class="muted">Cada pedido conserva su propio chat para que no se mezclen los mensajes.</p>'+(data?.length?data.map(s=>'<article class="chat-service-row"><div><b>'+esc(s.folio)+'</b><strong>'+esc(s.destination||s.zone||'Entrega')+'</strong><small>Estado: '+esc(s.status)+'</small></div><button class="primary small" data-chat="'+esc(s.id)+'">Abrir conversación</button></article>').join(''):'<div class="empty">No tienes entregas activas con repartidor asignado.</div>')+'</section>';
p.querySelectorAll('[data-chat]').forEach(b=>b.onclick=()=>openChat(b.dataset.chat));
}
async function registeredCouriers(p){
const {data,error}=await db.from('bfd_courier_directory').select('id,full_name,availability_status,last_seen_at,created_at').order('full_name',{ascending:true});
if(error){p.innerHTML='<section class="panel"><h2>Repartidores registrados</h2><p class="error">'+esc(error.message)+'</p><p class="muted">La política de acceso actual no permite consultar el directorio desde esta cuenta. No se modificaron permisos ni datos privados.</p></section>';return;}
p.innerHTML='<section class="panel"><h2>Repartidores registrados</h2><p class="muted">Directorio de repartidores con información básica y disponibilidad.</p>'+(data?.length?data.map(c=>'<article class="courier-directory-row"><div class="courier-avatar">♙</div><div><b>'+esc(c.full_name||'Repartidor')+'</b><small>Registrado el '+new Date(c.created_at).toLocaleDateString('es-MX')+'</small></div><span class="pill">'+esc(c.availability_status||'Sin estado')+'</span></article>').join(''):'<div class="empty">Todavía no hay repartidores registrados visibles.</div>')+'</section>';
}
async function restaurantRatings(p){
const {data,error}=await db.from('bfd_delivery_services').select('id,folio,destination,status,created_at,courier_id').eq('restaurant_id',S.member.restaurant_id).eq('status','delivered').order('completed_at',{ascending:false}).limit(50);
if(error){p.innerHTML='<section class="panel"><h2>Calificar repartidor</h2><p class="error">'+esc(error.message)+'</p></section>';return;}
p.innerHTML='<section class="panel"><h2>Calificar repartidor</h2><p class="muted">Aquí aparecerán las entregas finalizadas para evaluar la atención del repartidor.</p>'+(data?.length?data.map(s=>'<article class="chat-service-row"><div><b>'+esc(s.folio)+'</b><strong>'+esc(s.destination||'Entrega completada')+'</strong><small>Entrega finalizada</small></div><span class="pill">Calificación pendiente</span></article>').join(''):'<div class="empty">Cuando completes una entrega, podrás calificar al repartidor desde aquí.</div>')+'<p class="rating-note">El registro de calificaciones todavía no está habilitado en la base de datos; esta pantalla no guardará evaluaciones hasta conectar ese módulo.</p></section>';
}
async function proposals(id){const h=$('#props-'+CSS.escape(id));const {data,error}=await db.from('bfd_delivery_proposals').select('id,courier_name,courier_id,bfd_couriers(full_name),eta_minutes,proposed_amount,note,status').eq('service_id',id).order('created_at');if(error){h.textContent=error.message;return;}h.innerHTML=data?.length?'<h4>Propuestas</h4>'+data.map(x=>`<div class="row proposal-row"><span><b>${mx(x.proposed_amount)}</b><small>${esc(x.bfd_couriers?.full_name||x.courier_name||'Repartidor')} · Llega en ${x.eta_minutes} min · ${esc(x.note||'')}</small></span><span>${esc(x.status)}</span>${x.status==='pending'?'<button class="primary small" data-choose="'+esc(x.id)+'">Elegir</button>':''}</div>`).join(''):'<p class="muted">Aún no hay propuestas.</p>';h.querySelectorAll('[data-choose]').forEach(b=>b.onclick=()=>choose(b.dataset.choose));}
async function choose(id){if(!confirm('¿Asignar el servicio a este repartidor? Las demás propuestas se cerrarán.'))return;const {data:chosen}=await db.from('bfd_delivery_proposals').select('service_id').eq('id',id).maybeSingle();const {data:others}=await db.from('bfd_delivery_proposals').select('id').eq('service_id',chosen?.service_id||'').eq('status','pending').neq('id',id);const {error}=await db.rpc('bfd_select_delivery_proposal',{p_proposal_id:id});if(error){notice(error.message,true);return;}notice('Servicio asignado.');if(chosen?.service_id){sendPush('proposal_accepted',chosen.service_id,id);for(const item of others||[])sendPush('proposal_rejected',chosen.service_id,item.id);}load();}
async function history(p){let q=db.from('bfd_delivery_services').select('folio,destination,zone,status,offered_amount,created_at').order('created_at',{ascending:false}).limit(50);q=S.role==='restaurant'?q.eq('restaurant_id',S.member.restaurant_id):q.eq('courier_id',S.courier.id);const {data,error}=await q;if(error){p.textContent=error.message;return;}p.innerHTML=data?.length?data.map(x=>`<article class="card"><b>${esc(x.folio)}</b><h3>${esc(x.destination||x.zone)}</h3><p>${esc(x.status)} · ${mx(x.offered_amount)}</p></article>`).join(''):'<div class="empty">Aún no hay movimientos en el historial.</div>';}
async function courierAssigned(p){const {data,error}=await db.from('bfd_delivery_services').select('id,folio,destination,zone,details,customer_name,customer_phone,offered_amount,status,created_at').eq('courier_id',S.courier.id).in('status',['assigned','picked_up','in_transit']).order('created_at',{ascending:false});if(error){p.innerHTML='<p class="error">'+esc(error.message)+'</p>';return;}p.innerHTML=data?.length?data.map(s=>`<article class="card"><div class="row"><b>${esc(s.folio)}</b><span class="pill">${esc(s.status)}</span></div><h3>${esc(s.destination)}</h3><p>${esc(s.zone||'')} · ${mx(s.offered_amount)}</p>${s.customer_name?'<p>Cliente: '+esc(s.customer_name)+'</p><p>Teléfono: '+esc(s.customer_phone||'No disponible')+'</p>':''}<p>${esc(s.details||'')}</p><div class="row"><button class="secondary" data-chat="${esc(s.id)}">Abrir chat privado</button><button class="primary" data-finish="${esc(s.id)}">Confirmar entrega</button></div></article>`).join(''):'<div class="empty">No tienes entregas asignadas.</div>';p.querySelectorAll('[data-chat]').forEach(b=>b.onclick=()=>openChat(b.dataset.chat));p.querySelectorAll('[data-finish]').forEach(b=>b.onclick=()=>finishDelivery(b.dataset.finish));}
async function finishDelivery(id){if(!confirm('¿Confirmas que la entrega fue completada?'))return;const {error}=await db.rpc('bfd_complete_delivery',{p_service_id:id,p_notes:'Entrega confirmada desde Barrio Food Reparto'});if(error){notice(error.message,true);return;}notice('Entrega registrada.');sendPush('delivery_completed',id);load();}
async function openChat(id){
if(S.chatServiceId!==id)S.chatReturnView=S.view;
S.chatServiceId=id;
const [{data,error},{data:identityData,error:identityError},{data:courierData,error:courierError}]=await Promise.all([
db.from('bfd_delivery_messages').select('id,sender_user_id,body,message_type,created_at').eq('service_id',id).order('created_at'),
db.rpc('bfd_delivery_service_identity',{p_service_id:id}),
S.role==='restaurant'?db.from('bfd_delivery_proposals').select('courier_name,courier_id,bfd_couriers(full_name)').eq('service_id',id).eq('status','accepted').maybeSingle():Promise.resolve({data:null,error:null})
]);
if(error||identityError||courierError){notice((error||identityError||courierError).message,true);return;}
const identity=identityData?.[0]||{};
const logo=identity.restaurant_logo_url||'./icons/icon-192.png';
S.chatLogo=logo;
const restaurantName=identity.restaurant_name||'Restaurante';
const courierName=courierData?.bfd_couriers?.full_name||courierData?.courier_name||'Repartidor asignado';
const p=$('#panel');
p.innerHTML=`<section class="panel">
<div class="chat-restaurant">
<img src="${esc(logo)}" alt="Logo de ${esc(restaurantName)}" onerror="this.onerror=null;this.src='./icons/icon-192.png'">
<div><b>${esc(S.role==='restaurant'?courierName:restaurantName)}</b><small>${S.role==='restaurant'?'Repartidor asignado a este servicio':'Restaurante asociado a este servicio'}</small></div>
<button class="secondary" id="back-chat">Volver</button>
</div>
<div id="chat-messages">${(data||[]).map(m=>{
const restaurantMessage=S.role==='courier'?m.sender_user_id!==S.session.user.id:m.sender_user_id===S.session.user.id;
return `<div class="chat-line ${restaurantMessage?'restaurant-line':''}" data-message-id="${esc(m.id)}">${restaurantMessage?`<img class="message-avatar" src="${esc(logo)}" alt="Logo del restaurante" onerror="this.onerror=null;this.src='./icons/icon-192.png'">`:''}<p class="chat-message">${esc(m.body)}<small>${new Date(m.created_at).toLocaleString('es-MX')}</small></p></div>`;
}).join('')}</div>
<form id="chat-form" class="chat-form"><input name="body" maxlength="2000" placeholder="Escribe un mensaje…" required><button class="primary">Enviar</button></form>
</section>`;
$('#back-chat').onclick=()=>{S.chatServiceId=null;S.view=S.chatReturnView||'services';S.chatReturnView=null;load();};
$('#chat-form').onsubmit=async e=>{
e.preventDefault();
const form=e.currentTarget;
const input=form.elements.namedItem('body');
const button=form.querySelector('button[type="submit"]')||form.querySelector('button');
const body=String(input?.value||'').trim();
if(!body)return;
if(button)button.disabled=true;
try{
const {error}=await db.from('bfd_delivery_messages').insert({service_id:id,sender_user_id:S.session.user.id,body});
if(error)throw error;
appendChatMessage({id:'local-'+Date.now(),sender_user_id:S.session.user.id,body,created_at:new Date().toISOString()});
input.value='';
input.focus();
void sendPush('chat_message',id);
}catch(error){
notice('No se pudo enviar el mensaje: '+(error?.message||'Error inesperado'),true);
}finally{
if(button)button.disabled=false;
}
};
}
async function logout(){clearInterval(S.timer);clearInterval(S.boardTimer);clearInterval(S.proposalTimer);if(S.realtimeRetryTimer){clearTimeout(S.realtimeRetryTimer);S.realtimeRetryTimer=null;}if(S.realtime)await db.removeChannel(S.realtime);S.realtime=null;S.realtimeStatus='';S.realtimeAttempts=0;S.chatServiceId=null;S.chatReturnView=null;S.chatLogo='';if(S.pushToken){await db.rpc('bfd_unregister_notification_token',{p_token:S.pushToken});S.pushToken=null;}if(Capacitor.isNativePlatform()&&FCM_ENABLED)await PushNotifications.removeAllListeners();if(S.role==='courier')await db.rpc('bfd_courier_end_shift');await db.auth.signOut();S.session=null;S.role='';S.member=null;S.courier=null;login();}
function handleAndroidBack(){
if(!S.session){void NativeApp.minimizeApp();return;}
if(S.chatServiceId){S.chatServiceId=null;S.view=S.chatReturnView||'services';S.chatReturnView=null;void load();return;}
if(S.view!=='home'){S.view='home';void load();return;}
void NativeApp.minimizeApp();
}
if(Capacitor.isNativePlatform())NativeApp.addListener('backButton',handleAndroidBack).catch(error=>console.warn('Android back handler:',error));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&S.session){if(S.role==='courier')void resumeCourierSession();else connectRealtime(true);load();}});
if(Capacitor.isNativePlatform())NativeApp.addListener('appStateChange',({isActive})=>{if(isActive&&S.session){if(S.role==='courier')void resumeCourierSession();else connectRealtime(true);void load();}}).catch(error=>console.warn('App state listener:',error));
window.addEventListener('online',()=>{if(S.session){if(S.role==='courier')void resumeCourierSession();else connectRealtime(true);load();}});
async function boot(){if(!SUPABASE_URL||!SUPABASE_ANON_KEY){login();$('#error').textContent='Falta configurar Supabase.';return;}const {data:{session},error}=await db.auth.getSession();if(error)throw error;if(!session){publicLanding();return;}await identify(session);}
boot().catch(e=>{login();$('#error').textContent=e.message;});
