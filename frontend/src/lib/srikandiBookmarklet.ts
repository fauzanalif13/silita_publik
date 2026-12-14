// ============================================================================
// Bookmarklet "Sambungkan Srikandi ke SILITA".
//
// Srikandi memakai captcha + autentikator, jadi SILITA tidak login sendiri.
// Admin login seperti biasa di srikandi.arsip.go.id, lalu menekan bookmark ini.
// Skrip berjalan HANYA di tab Srikandi milik admin dan:
//   1. membaca parameter akun dari permintaan daftar Naskah Masuk yang sudah
//      dibuat halaman (user_id, group_role, organisasi_id, public_organisasi_id);
//   2. menangkap token sesi dari permintaan API Srikandi berikutnya (header
//      Authorization yang dipasang aplikasi Srikandi sendiri);
//   3. menampilkan "kode sambung" untuk disalin ke SILITA.
// Tidak ada data yang dikirim ke mana pun oleh skrip ini — admin yang menyalin
// & menempelkannya. Penyadap dipasang sementara dan dilepas setelah selesai
// (atau setelah 3 menit).
// ============================================================================

const SOURCE = `(function(){
var H=location.hostname;
if(!/(^|\\.)srikandi\\.arsip\\.go\\.id$/.test(H)){alert('Buka srikandi.arsip.go.id (sudah login), lalu klik bookmark ini lagi.');return;}
if(window.__sltsk){window.__sltsk.el.style.display='block';return;}
var K=['user_id','group_role','organisasi_id','public_organisasi_id'],tok=null,q=null,done=false;
function takeQ(u){try{if(!/\\/naskah-dinas\\/naskah-masuk\\?/.test(u))return;var s=new URL(u,location.href).searchParams,o={};K.forEach(function(k){var v=s.get(k);if(v&&v!=='null')o[k]=v;});if(o.user_id&&o.organisasi_id)q=o;}catch(e){}}
performance.getEntriesByType('resource').forEach(function(e){takeQ(e.name);});
var P=XMLHttpRequest.prototype,oo=P.open,os=P.setRequestHeader;
P.open=function(m,u){takeQ(String(u));return oo.apply(this,arguments);};
P.setRequestHeader=function(k,v){if(/^authorization$/i.test(k)&&/^Bearer\\s+\\S{20,}/.test(String(v)))tok=String(v).replace(/^Bearer\\s+/,'');return os.apply(this,arguments);};
function restore(){P.open=oo;P.setRequestHeader=os;}
var el=document.createElement('div');
el.style.cssText='position:fixed;z-index:2147483647;right:16px;bottom:16px;width:min(420px,calc(100vw - 32px));background:#fff;color:#1f2937;border:1px solid #d1d5db;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.25);font:14px/1.5 system-ui,sans-serif;padding:16px';
document.body.appendChild(el);window.__sltsk={el:el};
function esc(s){return String(s).replace(/[&<>]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;'}[c];});}
function b64(s){return btoa(unescape(encodeURIComponent(s))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');}
function close(){restore();el.remove();delete window.__sltsk;}
function render(){
 if(tok&&q&&!done){done=true;restore();
  var code='SLTSK1.'+b64(JSON.stringify({v:1,t:tok,q:q}));
  el.innerHTML='<b style="font-size:15px">Kode sambung SILITA siap</b><p style="margin:6px 0 8px;color:#4b5563">Salin kode ini, lalu tempel di SILITA \\u203a Asisten Notifikasi \\u203a Srikandi. <b>Jangan bagikan ke orang lain</b>: kode ini setara akses ke akun Srikandi Anda.</p><textarea readonly style="width:100%;height:84px;font:12px monospace;border:1px solid #d1d5db;border-radius:8px;padding:6px;box-sizing:border-box">'+esc(code)+'</textarea><div style="display:flex;gap:8px;margin-top:8px"><button id="sltsk-c" style="flex:1;padding:9px;border:0;border-radius:9px;background:#0f766e;color:#fff;font-weight:600;cursor:pointer">Salin kode</button><button id="sltsk-x" style="padding:9px 14px;border:1px solid #d1d5db;border-radius:9px;background:#fff;cursor:pointer">Tutup</button></div>';
  var ta=el.querySelector('textarea');
  el.querySelector('#sltsk-c').onclick=function(){var b=this;function ok(){b.textContent='Tersalin \\u2713';}if(navigator.clipboard){navigator.clipboard.writeText(code).then(ok,function(){ta.select();document.execCommand('copy');ok();});}else{ta.select();document.execCommand('copy');ok();}};
  el.querySelector('#sltsk-x').onclick=close;return;}
 if(done)return;
 el.innerHTML='<b style="font-size:15px">Menyambungkan ke SILITA\\u2026</b><ol style="margin:8px 0 0 18px;padding:0">'+
  '<li>'+(q?'\\u2713 Data akun terbaca':'Buka menu <b>Naskah Masuk \\u203a Naskah Dinas Masuk</b>')+'</li>'+
  '<li>'+(tok?'\\u2713 Sesi login terbaca':'Klik menu tersebut (atau muat ulang daftarnya) agar sesi terbaca')+'</li></ol>'+
  '<button id="sltsk-x" style="margin-top:10px;padding:7px 12px;border:1px solid #d1d5db;border-radius:9px;background:#fff;cursor:pointer">Batal</button>';
 el.querySelector('#sltsk-x').onclick=close;}
render();var iv=setInterval(function(){render();if(done)clearInterval(iv);},600);
setTimeout(function(){if(!done){clearInterval(iv);restore();el.innerHTML='Waktu habis. Klik bookmark lagi, lalu buka menu Naskah Masuk.';setTimeout(close,6000);}},180000);
})();`;

/** Isi href bookmark (javascript:…). */
export const SRIKANDI_BOOKMARKLET = `javascript:${encodeURIComponent(SOURCE)}`;

/** Versi untuk ditempel di Console (bila peramban memblokir bookmarklet). */
export const SRIKANDI_CONSOLE_SNIPPET = SOURCE;
