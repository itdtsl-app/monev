/* ---------- Skema form per modul ---------- */
var SCHEMA = {
  Tugas: {
    label: 'Tugas', cols: ['Tanggal','Judul','Kategori','Prioritas','Status'],
    fields: [
      {k:'Tanggal',t:'date',def:'today'},{k:'Judul',t:'text',req:1},
      {k:'Kategori',t:'sel',o:['Jaringan','Server','Wi-Fi','Akun/Email','Perangkat','Website/Aplikasi','Lainnya']},
      {k:'Pemohon',t:'text'},{k:'Prioritas',t:'sel',o:['Rendah','Sedang','Tinggi'],def:'Sedang'},
      {k:'Status',t:'sel',o:['Baru','Dikerjakan','Menunggu','Selesai'],def:'Baru'},
      {k:'Mulai',t:'date'},{k:'Selesai',t:'date'},{k:'Catatan',t:'area'},
      {k:'JenisKegiatan',t:'sel',l:'Jenis kegiatan (Kegiatan Harian)',o:function(){return (S.keg||[]).map(function(k){return k.nama})},h:'Wajib diisi saat Status = Selesai. Tugas yang selesai otomatis masuk ke Kegiatan Harian. Pilihan terisi otomatis dari Kategori dan bisa diganti.'},
      {k:'DurasiMenit',t:'num',l:'Durasi pengerjaan (menit)',h:'Wajib diisi saat Status = Selesai.'}
    ]},
  Aset: {
    label: 'Aset IT', cols: ['Nama','Tipe','Lokasi','TahunBeli','Status','Penempatan'],
    fields: [
      {k:'Nama',t:'text',req:1},{k:'Tipe',t:'sel',o:['Switch','Access Point UNIFI ', 'Access Point Cisco  ','Router','CCTV','Server','PC/Laptop','NVR ','Lainnya']},
      {k:'Lokasi',t:'text'},{k:'Penempatan',t:'sel',o:['Terpasang','Cadangan'],def:'Terpasang'},{k:'NVR',t:'nvr',l:'Terhubung ke NVR (khusus CCTV)'},{k:'SerialNo',t:'text'},{k:'IP',t:'text'},
      {k:'TglBeli',t:'date'},{k:'GaransiSampai',t:'date'},
      {k:'Status',t:'sel',o:['Aktif','Rusak','Diperbaiki','Nonaktif'],def:'Aktif'},{k:'Catatan',t:'area'}
    ]},
  Maintenance: {
    label: 'Maintenance', cols: ['Kegiatan','Aset','Berikutnya','PIC'],
    fields: [
      {k:'Kegiatan',t:'text',req:1},{k:'Aset',t:'text'},
      {k:'IntervalHari',t:'num',req:1,def:'30'},{k:'TerakhirDilakukan',t:'date',def:'today'},
      {k:'DurasiMenit',t:'num',l:'Durasi pengerjaan (menit)',h:'Wajib diisi bila “TerakhirDilakukan” diisi atau diubah. Kegiatan ini otomatis dicatat ke Kegiatan Harian.'},
      {k:'PIC',t:'text'},{k:'Catatan',t:'area'}
    ]},
  Insiden: {
    label: 'Insiden', cols: ['Mulai','Sistem','Dampak','Status','DowntimeMenit'],
    fields: [
      {k:'Mulai',t:'dt',req:1},{k:'Selesai',t:'dt'},{k:'Sistem',t:'text',req:1},
      {k:'Dampak',t:'sel',o:['Rendah','Sedang','Tinggi'],def:'Sedang'},
      {k:'Penyebab',t:'area'},{k:'Solusi',t:'area'},
      {k:'Status',t:'sel',o:['Terbuka','Ditangani','Selesai'],def:'Terbuka'}
    ]},
  Kegiatan: {
    label: 'Kegiatan Harian', cols: ['Tanggal','Kegiatan','Detail','DurasiMenit','Bukti'], fields: []},
  Speedtest: {
    label: 'Speedtest', cols: ['Waktu','Area','AreaLantai','AreaDetail','Koneksi','TipeWifi','Download','Upload','Bukti'], fields: []}};
var TABS = ['Dashboard','Tugas','Kegiatan','Laporan','Aset','Maintenance','Insiden','Speedtest','SpeedLap','Topologi','Denah'];
var LINKS = {
  Topologi:'https://app.diagrams.net/#G1WCTIGjrQNuGgTWMTAsiVbR_zuCKFg7k_#%7B%22pageId%22%3A%227ssc8jMp5H2HVM2P3Owa%22%7D',
  Denah:'https://ugm.id/wifisipil'
};
var LABELS = {Laporan:'Laporan Kegiatan',SpeedLap:'Ringkasan Speedtest'};
var HDR = {NVRNama:'NVR',DurasiMenit:'Durasi',TahunBeli:'Tahun Beli',AreaLantai:'Lantai',AreaDetail:'Area detail',TipeWifi:'Tipe WiFi',Download:'Download (Mbps)',Upload:'Upload (Mbps)'};
var GUEST={username:'',nama:'Tamu',peran:'tamu'};
var S = {keg:[],fMonth:'',fJenis:'',fPlace:'',fYear:'',fArea:'',fKon:'',lap:null,spd:null,sk:'',sd:1,fTipe:'',aSort:'tipe',token:'',user:GUEST, tab:'Dashboard', month:'', data:{}, charts:[], q:'', fStatus:''};

/* Token sesi admin selalu dikirim sebagai argumen pertama; server yang memvalidasi. */
function apiRaw(fn){
  var args = [S.token||''].concat(Array.prototype.slice.call(arguments,1));
  return fetch(APP_CONFIG.API_URL,{
    method:'POST',
    headers:{'Content-Type':'text/plain;charset=utf-8'},   // JANGAN diubah ke application/json (memicu preflight CORS yang ditolak Apps Script)
    body:JSON.stringify({fn:fn,args:args})
  }).then(function(r){
    return r.text().then(function(t){
      var j;
      try{j=JSON.parse(t)}catch(e){throw new Error('Server tidak mengembalikan JSON (HTTP '+r.status+'). Cek URL /exec dan akses deployment.')}
      if(!j.ok)throw new Error(j.error||'Terjadi kesalahan di server.');
      return j.data;
    });
  }).catch(function(e){
    if(e&&e.name==='TypeError')e=new Error('Tidak dapat terhubung ke server. Periksa koneksi internet.');
    if(S.token&&e&&e.message&&e.message.indexOf('Sesi admin berakhir')>=0)expireSession();
    throw e;
  });
}
/* ---------- Cache klien & prefetch (agar pindah menu terasa instan) ---------- */
var CACHE = {}, INFLIGHT = {}, GEN = 0;
var CACHE_FNS = {listRecords:1,getDashboard:1,getKegiatanReport:1,getSpeedtestReport:1};   // hanya pemanggilan baca
var WRITE_FNS = {saveRecord:1,deleteRecord:1,markMaintenanceDone:1,importAssets:1,importKegiatan:1,importSpeedtest:1,uploadBukti:1,deleteBukti:1,login:1,logout:1,changePassword:1};
var FRESH_MS = 30000, MAX_MS = 300000;   // <30 dtk: pakai cache saja; 30 dtk-5 mnt: pakai cache + segarkan diam-diam; >5 mnt: ambil ulang
function ckey(fn, rest){ return GEN + '|' + fn + '|' + JSON.stringify(rest) + '|' + (S.token||''); }
function clearCache(){ CACHE = {}; GEN++; }
function fetchCached(fn, rest, k){
  if(INFLIGHT[k]) return INFLIGHT[k];
  var g = GEN;
  var p = apiRaw.apply(null, [fn].concat(rest)).then(function(d){
    var j = JSON.stringify(d === undefined ? null : d);
    if(g === GEN) CACHE[k] = {t: Date.now(), j: j};
    delete INFLIGHT[k]; return j;
  }, function(e){ delete INFLIGHT[k]; throw e; });
  INFLIGHT[k] = p; return p;
}
function api(fn){
  var rest = Array.prototype.slice.call(arguments, 1);
  if(WRITE_FNS[fn]) return apiRaw.apply(null, arguments).then(function(r){ clearCache(); return r; });
  if(!CACHE_FNS[fn]) return apiRaw.apply(null, arguments);
  var k = ckey(fn, rest), c = CACHE[k], age = c ? Date.now() - c.t : 0;
  if(c && age < MAX_MS){
    if(age > FRESH_MS) fetchCached(fn, rest, k).catch(function(){});
    return Promise.resolve(JSON.parse(c.j));
  }
  return fetchCached(fn, rest, k).then(function(j){ return JSON.parse(j); });
}
// Satu permintaan untuk semua daftar data (hemat 5 kali bolak-balik ke Apps Script).
function prefetchAll(){
  var names = ['Tugas','Aset','Maintenance','Insiden','Kegiatan','Speedtest'];
  setTimeout(function(){
    var g = GEN, tk = S.token || '';
    apiRaw('listMany', names).then(function(m){
      if(g !== GEN || tk !== (S.token || '') || !m) return;
      names.forEach(function(n){ if(m[n]) CACHE[ckey('listRecords', [n])] = {t: Date.now(), j: JSON.stringify(m[n])}; });
    }).catch(function(){});   // router lama tanpa listMany: abaikan saja
  }, 400);
}
function loadTok(){try{return sessionStorage.getItem('monevTok')||''}catch(e){return ''}}
function saveTok(t){try{t?sessionStorage.setItem('monevTok',t):sessionStorage.removeItem('monevTok')}catch(e){}}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function $(id){return document.getElementById(id)}
function toast(m){var t=$('toast');t.textContent=m;t.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(function(){t.style.display='none'},3200)}
function fail(e){toast('Gagal: '+(e&&e.message?e.message:e))}
function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
function isAdmin(){return S.user && S.user.peran==='admin'}
function isStaff(){return S.user && (S.user.peran==='admin'||S.user.peran==='petugas')}
function canEdit(name){return isAdmin()||(S.user&&S.user.peran==='petugas'&&name==='Tugas')}
function css(v){return getComputedStyle(document.documentElement).getPropertyValue(v).trim()}

/* ---------- Init ---------- */
S.token=loadTok();
api('getInit').then(function(r){
  S.user=r.user;S.month=r.month;S.keg=r.kegiatan||[];$('appName').textContent=r.appName;
  if(!isStaff()){S.token='';saveTok('')}
  renderAuth();
  $('nav').innerHTML=TABS.map(function(t){
    if(LINKS[t])return '<a href="'+LINKS[t]+'" target="_blank" rel="noopener noreferrer" title="Buka di tab baru">'+t+' ↗</a>';
    return '<button data-t="'+t+'">'+(LABELS[t]||(SCHEMA[t]?SCHEMA[t].label:t))+'</button>'}).join('');
  $('nav').onclick=function(e){var b=e.target.closest('button');if(b)go(b.dataset.t)};
  go('Dashboard');
  prefetchAll();
}).catch(fail);

/* ---------- Login admin / mode tamu ---------- */
function renderAuth(){
  $('who').textContent=isAdmin()?S.user.nama+' · admin':isStaff()?S.user.nama+' · petugas (hanya Tugas)':'Mode tamu · hanya lihat';
  $('auth').innerHTML=isStaff()
    ?'<button class="btn ghost sm" id="pw">Ubah password</button><button class="btn ghost sm" id="lo">Keluar</button>'
    :'<button class="btn sm" id="li">Login</button>';
  if($('li'))$('li').onclick=openLogin;
  if($('pw'))$('pw').onclick=openPw;
  if($('lo'))$('lo').onclick=doLogout;
}
function expireSession(){
  S.token='';saveTok('');S.user=GUEST;renderAuth();closeForm();
  toast('Sesi admin berakhir. Silakan login kembali.');go(S.tab);
}
function openLogin(){
  $('box').innerHTML='<h2>Login</h2><form id="lf">'+
    '<div class="f"><label>Username</label><input name="u" autocomplete="username" required></div>'+
    '<div class="f"><label>Password</label><input name="p" type="password" autocomplete="current-password" required></div>'+
    '<div id="lerr"></div>'+
    '<div class="acts"><button type="button" class="btn ghost" id="cl">Batal</button><button type="submit" class="btn">Masuk</button></div></form>';
  $('modal').classList.add('on');$('cl').onclick=closeForm;
  $('lf').elements.u.focus();
  $('lf').onsubmit=function(e){
    e.preventDefault();
    var f=$('lf').elements,b=$('lf').querySelector('[type=submit]');
    b.disabled=true;b.textContent='Memeriksa…';$('lerr').innerHTML='';
    api('login',f.u.value,f.p.value).then(function(r){
      S.token=r.token;saveTok(r.token);S.user=r.user;
      closeForm();renderAuth();toast('Selamat datang, '+r.user.nama);go(S.tab);prefetchAll();
    }).catch(function(err){
      b.disabled=false;b.textContent='Masuk';
      $('lerr').innerHTML='<div class="alert bad">'+esc(err&&err.message?err.message:err)+'</div>';
    });
  };
}
function doLogout(){
  api('logout').catch(function(){}).then(function(){
    S.token='';saveTok('');S.user=GUEST;renderAuth();closeForm();toast('Anda telah keluar');go(S.tab);
  });
}
function openPw(){
  $('box').innerHTML='<h2>Ubah Password</h2><form id="pf">'+
    '<div class="f"><label>Password lama</label><input name="o" type="password" autocomplete="current-password" required></div>'+
    '<div class="f"><label>Password baru (min. 8 karakter)</label><input name="n" type="password" autocomplete="new-password" minlength="8" required></div>'+
    '<div class="f"><label>Ulangi password baru</label><input name="n2" type="password" autocomplete="new-password" required></div>'+
    '<div id="perr"></div>'+
    '<div class="acts"><button type="button" class="btn ghost" id="cl">Batal</button><button type="submit" class="btn">Simpan</button></div></form>';
  $('modal').classList.add('on');$('cl').onclick=closeForm;
  $('pf').onsubmit=function(e){
    e.preventDefault();
    var f=$('pf').elements;
    if(f.n.value!==f.n2.value){$('perr').innerHTML='<div class="alert bad">Ulangan password tidak sama.</div>';return}
    var b=$('pf').querySelector('[type=submit]');b.disabled=true;
    api('changePassword',f.o.value,f.n.value).then(function(){closeForm();toast('Password diubah')})
      .catch(function(err){b.disabled=false;$('perr').innerHTML='<div class="alert bad">'+esc(err&&err.message?err.message:err)+'</div>'});
  };
}

function go(t){
  S.tab=t;S.q='';S.fStatus='';S.fTipe='';S.sk='';S.sd=1;S.fMonth=t==='Kegiatan'?S.month:'';S.fJenis='';S.fPlace='';S.fYear='';S.fArea='';S.fKon='';
  Array.prototype.forEach.call($('nav').children,function(b){b.classList.toggle('on',b.dataset.t===t)});
  t==='Dashboard'?renderDash():t==='Laporan'?renderLap():t==='SpeedLap'?renderSpd():renderList(t);
}
function refresh(name){
  if(name==='Aset'&&$('nvq')){api('listRecords','Aset').then(function(rows){S.data.Aset=rows;drawNvr()}).catch(fail);return}   // tetap di tampilan CCTV per NVR
  renderList(name)
}
function killCharts(){S.charts.forEach(function(c){c.destroy()});S.charts=[]}

/* ---------- Dashboard ---------- */
function renderDash(){
  killCharts();
  $('main').innerHTML='<div class="empty">Memuat dashboard…</div>';
  api('getDashboard',S.month).then(function(d){
    var t=d.tugas,i=d.insiden;
    var h='<div class="bar"><input type="month" id="mon" value="'+esc(S.month)+'"><button class="btn" id="pdf">Ekspor PDF</button></div>';
    h+='<div class="grid">'+
      kpi(t.total,'Tugas masuk')+kpi(t.selesai+' ('+t.rate+'%)','Tugas selesai')+
      kpi(t.avgDays==null?'-':t.avgDays+' hr','Rata-rata penyelesaian')+kpi(t.terbuka,'Tugas belum selesai (semua)')+
      kpi(i.total,'Insiden')+kpi(i.downtime+' mnt','Total downtime')+kpi(d.aset.total,'Total aset')+'</div>';
    h+='<div class="two"><div class="card"><h3>Tren 6 bulan: tugas</h3><canvas id="c1"></canvas></div>'+
       '<div class="card"><h3>Tren 6 bulan: insiden &amp; downtime</h3><canvas id="c2"></canvas></div></div>';
    h+='<div class="two"><div class="card"><h3>Tugas per kategori</h3><canvas id="c3"></canvas></div>'+
       '<div class="card"><h3>Tugas per status</h3><canvas id="c4"></canvas></div></div>';
    h+='<div class="card"><div class="bar" style="margin-bottom:8px"><h3 style="margin:0;flex:2">Perangkat per tipe &amp; status</h3>'+
       '<select id="asort" style="flex:1"><option value="tipe">Urut: Tipe (A–Z)</option><option value="desc">Urut: Jumlah terbanyak</option><option value="asc">Urut: Jumlah tersedikit</option></select></div>'+
       '<div id="aempty"></div><canvas id="c5"></canvas><div class="tw" id="atbl" style="margin-top:10px"></div></div>';
    h+='<div id="kegdash"><div class="empty">Memuat rekap kegiatan…</div></div>';
    $('main').innerHTML=h;
    $('mon').onchange=function(){if(this.value){S.month=this.value;renderDash()}};
    $('pdf').onclick=exportPdf;
    drawCharts(d);
    loadKegDash(S.month);
    S.asetMx=d.aset.perTipeStatus||{};
    $('asort').value=S.aSort;
    $('asort').onchange=function(){S.aSort=this.value;drawAset()};
    drawAset();
  }).catch(fail);
}
/* ---------- Rekap kegiatan di dashboard ---------- */
function loadKegDash(month){
  api('getKegiatanReport',month,'').then(function(d){
    if(S.tab!=='Dashboard'||S.month!==month||!$('kegdash'))return;
    drawKegDash(d);
  }).catch(function(e){if($('kegdash'))$('kegdash').innerHTML='<div class="card"><div class="empty">Rekap kegiatan gagal dimuat: '+esc(e&&e.message?e.message:e)+'</div></div>'});
}
function heatHtml(d){
  var h='<div class="hm">'+DOWN.map(function(x){return '<div class="hd">'+x+'</div>'}).join('');
  var day=1-d.firstDow,total=d.nMinggu*7;
  for(var i=0;i<total;i++,day++){
    if(day<1||day>d.dim){h+='<div style="background:none"></div>';continue}
    var m=d.hari[day-1],r=d.maxHari?m/d.maxHari:0,lv=!m?0:r<=.25?1:r<=.5?2:r<=.75?3:4;
    var bg=['var(--bg)','rgba(47,109,181,.2)','rgba(47,109,181,.42)','rgba(47,109,181,.7)','rgba(31,95,168,.95)'][lv];
    h+='<div style="background:'+bg+';color:'+(lv>=3?'#fff':'var(--ink)')+'" title="'+esc(d.hariN[day-1]+' kegiatan')+'"><b>'+day+'</b>'+(m?jam(m):'&nbsp;')+'</div>';
  }
  return h+'</div>';
}
function drawKegDash(d){
  var pm=d.month.split('-'),periode=BLN[Number(pm[1])-1]+' '+pm[0];
  var h='<div class="bar" style="margin:4px 0 8px"><h3 style="margin:0;flex:1;font-size:15px">Rekapitulasi kegiatan harian · '+esc(periode)+'</h3><button class="btn ghost" id="kgo">Laporan lengkap →</button></div>';
  if(!d.n){
    $('kegdash').innerHTML=h+'<div class="card"><div class="empty">Belum ada kegiatan tercatat pada '+esc(periode)+'.</div></div>';
    $('kgo').onclick=function(){S.lap={month:S.month,who:''};go('Laporan')};return;
  }
  var pctHK=d.hariKerja?Math.round(d.hariKerjaTercatat/d.hariKerja*100):0;
  var delta=d.deltaPct==null?'-':(d.deltaPct>=0?'+':'')+d.deltaPct+'%';
  var top=d.perJenis[0];
  h+='<div class="grid">'+kpi(d.n,'Kegiatan tercatat')+kpi(jam(d.menit),'Total durasi')+kpi(d.hariAktif+' hari','Hari aktif')+
    kpi(pctHK+'%','Hari kerja terisi ('+d.hariKerjaTercatat+'/'+d.hariKerja+')')+kpi(fmtMin(d.rataPerHariAktif),'Rata-rata / hari aktif')+kpi(delta,'Durasi vs bulan lalu')+'</div>';
  h+='<div class="alert" style="margin:0 0 10px">Porsi waktu terbesar: <b>'+esc(top.singkat)+'</b> — '+jam(top.menit)+' ('+String(top.pct).replace('.',',')+'%)'+(d.hariTersibuk?' · Hari tersibuk: <b>'+tglId(d.hariTersibuk.tanggal)+'</b> ('+esc(fmtMin(d.hariTersibuk.menit))+')':'')+'</div>';
  var nJ=Math.min(8,d.perJenis.length);
  h+='<div class="two"><div class="card"><h3>Waktu per jenis kegiatan (jam)'+(d.perJenis.length>8?' · 8 teratas':'')+'</h3><div class="cv" style="height:'+(nJ*30+40)+'px"><canvas id="kd1"></canvas></div></div>'+
     '<div class="card"><h3>Komposisi waktu</h3><canvas id="kd2"></canvas></div></div>';
  h+='<div class="two"><div class="card"><h3>Intensitas harian</h3>'+heatHtml(d)+'<div class="hint">Warna makin pekat = durasi makin panjang.</div></div>'+
     '<div class="card"><h3>Tren 6 bulan</h3><canvas id="kd3"></canvas></div></div>';
  $('kegdash').innerHTML=h;
  $('kgo').onclick=function(){S.lap={month:S.month,who:''};go('Laporan')};
  var ink=css('--mute'),line=css('--line'),c1=css('--pri2'),c2=css('--ok'),c3=css('--warn'),c4=css('--bad');
  var jm=function(m){return Math.round(m/6)/10};
  var tp=d.perJenis.slice(0,8);
  S.charts.push(new Chart($('kd1'),{type:'bar',data:{labels:tp.map(function(o){return o.singkat}),datasets:[{label:'Jam',data:tp.map(function(o){return jm(o.menit)}),backgroundColor:c1,borderRadius:4}]},
    options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{beginAtZero:true,ticks:{color:ink},grid:{color:line}},y:{ticks:{color:ink},grid:{display:false}}}}}));
  var pal=[c1,c2,c3,c4,'#8e6bbf','#3aa6b9','#e67e22','#999'],sl=d.perJenis.slice(0,7),rest=d.perJenis.slice(7).reduce(function(a,o){return a+o.menit},0);
  var dl=sl.map(function(o){return o.singkat}),dv=sl.map(function(o){return jm(o.menit)});
  if(rest){dl.push('Lainnya');dv.push(jm(rest))}
  S.charts.push(new Chart($('kd2'),{type:'doughnut',data:{labels:dl,datasets:[{data:dv,backgroundColor:pal,borderWidth:0}]},options:{responsive:true,plugins:{legend:{position:'right',labels:{color:ink,boxWidth:12}}}}}));
  S.charts.push(new Chart($('kd3'),{data:{labels:d.trend.labels,datasets:[
    {type:'bar',label:'Durasi (jam)',data:d.trend.menit.map(jm),backgroundColor:d.trend.labels.map(function(l){return l===d.month?c1:'rgba(47,109,181,.4)'}),borderRadius:4,yAxisID:'y'},
    {type:'line',label:'Jumlah kegiatan',data:d.trend.n,borderColor:c3,backgroundColor:c3,yAxisID:'y1'}]},
    options:{responsive:true,plugins:{legend:{labels:{color:ink}}},scales:{x:{ticks:{color:ink},grid:{color:line}},y:{beginAtZero:true,ticks:{color:ink},grid:{color:line}},y1:{position:'right',beginAtZero:true,ticks:{color:ink,precision:0},grid:{drawOnChartArea:false}}}}}));
}

function kpi(v,l){return '<div class="kpi"><b>'+esc(v)+'</b><span>'+esc(l)+'</span></div>'}
function drawCharts(d){
  var ink=css('--mute'),line=css('--line'),c1=css('--pri2'),c2=css('--ok'),c3=css('--warn'),c4=css('--bad');
  var base={responsive:true,plugins:{legend:{labels:{color:ink}}},scales:{x:{ticks:{color:ink},grid:{color:line}},y:{ticks:{color:ink},grid:{color:line},beginAtZero:true}}};
  var tr=d.trend;
  S.charts.push(new Chart($('c1'),{type:'bar',data:{labels:tr.labels,datasets:[{label:'Masuk',data:tr.masuk,backgroundColor:c1},{label:'Selesai',data:tr.selesai,backgroundColor:c2}]},options:base}));
  S.charts.push(new Chart($('c2'),{data:{labels:tr.labels,datasets:[
    {type:'bar',label:'Insiden',data:tr.insiden,backgroundColor:c4,yAxisID:'y'},
    {type:'line',label:'Downtime (mnt)',data:tr.downtime,borderColor:c3,backgroundColor:c3,yAxisID:'y1'}]},
    options:{responsive:true,plugins:base.plugins,scales:{x:base.scales.x,y:base.scales.y,y1:{position:'right',beginAtZero:true,ticks:{color:ink},grid:{drawOnChartArea:false}}}}}));
  var pal=[c1,c2,c3,c4,'#8e6bbf','#3aa6b9','#999'];
  function donut(id,obj){
    var k=Object.keys(obj);
    S.charts.push(new Chart($(id),{type:'doughnut',data:{labels:k.length?k:['Belum ada data'],datasets:[{data:k.length?k.map(function(x){return obj[x]}):[1],backgroundColor:k.length?pal:[line],borderWidth:0}]},options:{responsive:true,plugins:{legend:{position:'right',labels:{color:ink}}}}}));
  }
  donut('c3',d.tugas.perKategori);donut('c4',d.tugas.perStatus);
}
var ASTAT_COL={Aktif:'--ok',Rusak:'--bad',Diperbaiki:'--warn',Nonaktif:'--mute'};
function drawAset(){
  if(S.asetChart){S.asetChart.destroy();S.charts=S.charts.filter(function(c){return c!==S.asetChart});S.asetChart=null}
  var mx=S.asetMx||{},types=Object.keys(mx);
  var tot=function(t){return Object.keys(mx[t]).reduce(function(a,s){return a+mx[t][s]},0)};
  types.sort(function(a,b){
    if(S.aSort==='desc')return tot(b)-tot(a)||a.localeCompare(b);
    if(S.aSort==='asc')return tot(a)-tot(b)||a.localeCompare(b);
    return a.localeCompare(b);
  });
  $('aempty').innerHTML=types.length?'':'<div class="empty">Belum ada data aset.</div>';
  $('c5').style.display=types.length?'':'none';
  if(!types.length){$('atbl').innerHTML='';return}
  var sts=['Aktif','Rusak','Diperbaiki','Nonaktif'];
  types.forEach(function(t){Object.keys(mx[t]).forEach(function(s){if(sts.indexOf(s)<0)sts.push(s)})});
  sts=sts.filter(function(s){return types.some(function(t){return mx[t][s]})});
  var colr=function(s){return css(ASTAT_COL[s]||'--pri2')},ink=css('--mute'),line=css('--line');
  S.asetChart=new Chart($('c5'),{type:'bar',data:{labels:types,datasets:sts.map(function(s){
    return {label:s,data:types.map(function(t){return mx[t][s]||0}),backgroundColor:colr(s)}})},
    options:{responsive:true,plugins:{legend:{labels:{color:ink}}},
      scales:{x:{stacked:true,ticks:{color:ink},grid:{color:line}},y:{stacked:true,beginAtZero:true,ticks:{color:ink,precision:0},grid:{color:line}}}}});
  S.charts.push(S.asetChart);
  var th='<table><tr><th>Tipe</th>'+sts.map(function(s){return '<th style="text-align:right">'+esc(s)+'</th>'}).join('')+'<th style="text-align:right">Total</th></tr>';
  types.forEach(function(t){th+='<tr><td>'+esc(t)+'</td>'+sts.map(function(s){return '<td style="text-align:right">'+(mx[t][s]||0)+'</td>'}).join('')+'<td style="text-align:right"><b>'+tot(t)+'</b></td></tr>'});
  $('atbl').innerHTML=th+'</table>';
}
function exportPdf(){
  var b=$('pdf');b.disabled=true;b.textContent='Membuat PDF…';
  api('exportPdf',S.month).then(function(r){
    var a=document.createElement('a');a.href='data:application/pdf;base64,'+r.b64;a.download=r.name;
    document.body.appendChild(a);a.click();a.remove();toast('PDF diunduh');
  }).catch(fail).then(function(){b.disabled=false;b.textContent='Ekspor PDF'});
}

/* ---------- Daftar modul ---------- */
function renderList(name){
  killCharts();
  var sc=SCHEMA[name];
  $('main').innerHTML='<div class="empty">Memuat…</div>';
  api('listRecords',name).then(function(rows){
    S.data[name]=rows;drawList(name);
  }).catch(fail);
}
function drawList(name){
  var sc=SCHEMA[name],rows=(S.data[name]||[]).slice();
  var nvm={};if(name==='Aset')nvrList().forEach(function(n){nvm[String(n.ID)]=n.Nama});
  if(name==='Aset')rows=rows.map(function(r){var o={};for(var k in r)o[k]=r[k];o.NVRNama=nvrIdsOf(r).map(function(i){return nvm[i]}).filter(Boolean).join(', ');o.TahunBeli=/^\d{4}/.test(r.TglBeli||'')?String(r.TglBeli).slice(0,4):'';return o});
  var stF=sc.fields.filter(function(f){return f.k==='Status'})[0];
  var q=S.q.toLowerCase();
  rows=rows.filter(function(r){
    if(S.fStatus&&r.Status!==S.fStatus)return false;
    if(name==='Speedtest'){if(S.fMonth&&String(r.Waktu).slice(0,7)!==S.fMonth)return false;if(S.fArea&&r.Area!==S.fArea)return false;if(S.fKon&&r.Koneksi!==S.fKon)return false}
    if(name==='Kegiatan'){if(S.fMonth&&String(r.Tanggal).slice(0,7)!==S.fMonth)return false;if(S.fJenis&&r.Kegiatan!==S.fJenis)return false}
    if(name==='Aset'&&S.fYear&&(S.fYear==='__none'?!!r.TahunBeli:r.TahunBeli!==S.fYear))return false;
    if(name==='Aset'&&S.fPlace&&(S.fPlace==='__none'?!!r.Penempatan:r.Penempatan!==S.fPlace))return false;
    if(name==='Aset'&&S.fTipe&&(S.fTipe==='__none'?!!r.Tipe:r.Tipe!==S.fTipe))return false;
    return !q||Object.keys(r).some(function(k){return String(r[k]).toLowerCase().indexOf(q)>=0});
  });
  var cols=sc.cols.slice();
  if(name==='Aset'&&isAdmin())cols.splice(3,0,'IP');   // kolom IP hanya untuk admin
  if(name==='Aset'&&isTipe(S.fTipe,'cctv'))cols.splice(isAdmin()?4:3,0,'NVRNama');   // saat memfilter CCTV, tampilkan NVR-nya
  var sortKey=name==='Maintenance'?'Berikutnya':(name==='Aset'?'Nama':sc.cols[0]);
  if(S.sk){
    rows.sort(function(a,b){
      var x=String(a[S.sk]==null?'':a[S.sk]),y=String(b[S.sk]==null?'':b[S.sk]);
      if(!x&&!y)return 0;if(!x)return 1;if(!y)return -1;   // data kosong selalu di bawah
      return S.sd*x.localeCompare(y,'id',{numeric:true,sensitivity:'base'});
    });
  }else rows.sort(function(a,b){var x=String(a[sortKey]||''),y=String(b[sortKey]||'');return name==='Tugas'||name==='Insiden'||name==='Kegiatan'||name==='Speedtest'?y.localeCompare(x):x.localeCompare(y)});
  var h='<div class="bar"><input id="q" placeholder="Cari…" value="'+esc(S.q)+'">';
  if(name==='Aset'){
    var tp={};(S.data.Aset||[]).forEach(function(r){if(r.Tipe)tp[r.Tipe]=1});
    h+='<select id="ft"><option value="">Semua tipe</option>'+Object.keys(tp).sort().map(function(o){return '<option value="'+esc(o)+'"'+(S.fTipe===o?' selected':'')+'>'+esc(o)+'</option>'}).join('')+
       '<option value="__none"'+(S.fTipe==='__none'?' selected':'')+'>(tanpa tipe)</option></select>'+
       '<select id="fp"><option value="">Semua penempatan</option><option'+(S.fPlace==='Terpasang'?' selected':'')+'>Terpasang</option><option'+(S.fPlace==='Cadangan'?' selected':'')+'>Cadangan</option><option value="__none"'+(S.fPlace==='__none'?' selected':'')+'>(belum diisi)</option></select>';
    var yr={};(S.data.Aset||[]).forEach(function(r){if(/^\d{4}/.test(r.TglBeli||''))yr[String(r.TglBeli).slice(0,4)]=1});
    h+='<select id="fy"><option value="">Semua tahun beli</option>'+Object.keys(yr).sort().reverse().map(function(y){return '<option'+(S.fYear===y?' selected':'')+'>'+y+'</option>'}).join('')+'<option value="__none"'+(S.fYear==='__none'?' selected':'')+'>(tanpa tahun)</option></select>';
  }
  if(stF)h+='<select id="fs"><option value="">Semua status</option>'+stF.o.map(function(o){return '<option'+(S.fStatus===o?' selected':'')+'>'+esc(o)+'</option>'}).join('')+'</select>';
  if(name==='Speedtest'){var ar={};(S.data.Speedtest||[]).forEach(function(r){if(r.Area)ar[r.Area]=1});h+='<input type="month" id="fm" value="'+esc(S.fMonth)+'" title="Filter bulan"><select id="fa"><option value="">Semua area</option>'+Object.keys(ar).sort().map(function(o){return '<option'+(S.fArea===o?' selected':'')+'>'+esc(o)+'</option>'}).join('')+'</select><select id="fk"><option value="">Semua koneksi</option><option'+(S.fKon==='WIFI'?' selected':'')+'>WIFI</option><option'+(S.fKon==='KABEL'?' selected':'')+'>KABEL</option></select>'}
  if(name==='Kegiatan')h+='<input type="month" id="fm" value="'+esc(S.fMonth)+'" title="Filter bulan"><select id="fj"><option value="">Semua jenis kegiatan</option>'+(S.keg||[]).map(function(k){return '<option value="'+esc(k.nama)+'"'+(S.fJenis===k.nama?' selected':'')+'>'+esc(k.singkat)+'</option>'}).join('')+'</select>';
  if(name==='Aset')h+='<button class="btn ghost" id="nvrv">CCTV per NVR</button>';
  if(isAdmin()&&name==='Aset')h+='<button class="btn ghost" id="imp">Impor Excel</button>';
  if(isAdmin()&&name==='Kegiatan')h+='<button class="btn ghost" id="kimp">Impor Excel</button>';
  if(name==='Speedtest')h+=(isAdmin()?'<button class="btn ghost" id="simp">Impor Excel</button>':'')+'<button class="btn ghost" id="sexp">Ekspor Excel</button>';
  if(canEdit(name))h+='<button class="btn" id="add">+ Tambah</button>';
  h+='</div>';
  if(name==='Aset'){var np=rows.filter(function(r){return r.Penempatan==='Terpasang'}).length,nc=rows.filter(function(r){return r.Penempatan==='Cadangan'}).length;h+='<p class="who" style="margin:0 0 8px"><b>'+rows.length+'</b> aset · <b>'+np+'</b> terpasang · <b>'+nc+'</b> cadangan'+(rows.length-np-nc?' · '+(rows.length-np-nc)+' belum diisi':'')+'</p>'}
  if(name==='Speedtest'){var dn=rows.map(function(r){return Number(r.Download)||0}),up=rows.map(function(r){return Number(r.Upload)||0}),av=function(a){return a.length?Math.round(a.reduce(function(x,y){return x+y},0)/a.length*100)/100:0};h+='<p class="who" style="margin:0 0 8px"><b>'+rows.length+'</b> pengujian'+(rows.length?' · rata-rata download <b>'+fnum(av(dn))+'</b> Mbps · upload <b>'+fnum(av(up))+'</b> Mbps · download terendah <b>'+fnum(Math.min.apply(null,dn))+'</b> Mbps':'')+'</p>'}
  if(name==='Kegiatan'){var tm=rows.reduce(function(a,r){return a+(Number(r.DurasiMenit)||0)},0);h+='<p class="who" style="margin:0 0 8px"><b>'+rows.length+'</b> kegiatan · total durasi <b>'+esc(fmtMin(tm))+'</b></p>'}
  h+='<div class="card tw">';
  if(!rows.length)h+='<div class="empty">Belum ada data.</div>';
  else{
    h+='<table><tr>'+cols.map(function(c){return '<th data-k="'+esc(c)+'" style="cursor:pointer;user-select:none" title="Klik untuk mengurutkan">'+esc(HDR[c]||c)+(S.sk===c?(S.sd>0?' ▲':' ▼'):' <span style="opacity:.35">↕</span>')+'</th>'}).join('')+(name==='Maintenance'&&isAdmin()?'<th></th>':'')+'</tr>';
    rows.forEach(function(r){
      h+='<tr class="row" data-id="'+esc(r.ID)+'">'+cols.map(function(c){return '<td>'+cell(name,c,r)+'</td>'}).join('');
      if(name==='Maintenance'&&isAdmin())h+='<td><button class="btn sm" data-done="'+esc(r.ID)+'">Selesai hari ini</button></td>';
      h+='</tr>';
    });
    h+='</table>';
  }
  $('main').innerHTML=h+'</div>';
  $('q').oninput=function(){S.q=this.value;var p=this.selectionStart;drawList(name);var n=$('q');n.focus();n.setSelectionRange(p,p)};
  if($('ft'))$('ft').onchange=function(){S.fTipe=this.value;drawList(name)};
  if($('fp'))$('fp').onchange=function(){S.fPlace=this.value;drawList(name)};
  if($('fy'))$('fy').onchange=function(){S.fYear=this.value;drawList(name)};
  Array.prototype.forEach.call(document.querySelectorAll('th[data-k]'),function(th){
    th.onclick=function(){
      var k=th.dataset.k;
      if(S.sk===k){if(S.sd>0)S.sd=-1;else{S.sk='';S.sd=1}}else{S.sk=k;S.sd=1}   // naik → turun → default
      drawList(name);
    };
  });
  if($('fs'))$('fs').onchange=function(){S.fStatus=this.value;drawList(name)};
  if($('fm'))$('fm').onchange=function(){S.fMonth=this.value;drawList(name)};
  if($('fj'))$('fj').onchange=function(){S.fJenis=this.value;drawList(name)};
  if($('fa'))$('fa').onchange=function(){S.fArea=this.value;drawList(name)};
  if($('fk'))$('fk').onchange=function(){S.fKon=this.value;drawList(name)};
  if($('add'))$('add').onclick=function(){openForm(name,null)};
  if($('imp'))$('imp').onclick=openImport;
  if($('nvrv'))$('nvrv').onclick=function(){NVRQ='';drawNvr()};
  if($('kimp'))$('kimp').onclick=openKegImport;
  if($('simp'))$('simp').onclick=openSpeedImport;
  if($('sexp'))$('sexp').onclick=function(){exportSpeed(rows)};
  Array.prototype.forEach.call(document.querySelectorAll('tr.row'),function(tr){
    tr.onclick=function(e){
      var d=e.target.closest('[data-done]');
      if(d){e.stopPropagation();openMntDone(d.dataset.done);return}
      openForm(name,tr.dataset.id);
    };
  });
}
function cell(name,c,r){
  var v=r[c];if(v==null||v==='')return '-';
  if(name==='Speedtest'){
    if(c==='Bukti'){var sb=parseBukti(v).length;return sb?'📎 '+sb:'-'}
    if(c==='Download'||c==='Upload')return esc(fnum(v));
    if(c==='Koneksi')return '<span class="tag '+(v==='KABEL'?'t-ok':'t-warn')+'">'+esc(v)+'</span>';
  }
  if(name==='Kegiatan'){
    if(c==='Bukti'){var nb=parseBukti(v).length;return nb?'📎 '+nb:'-'}
    if(c==='DurasiMenit')return esc(fmtMin(v));
    if(c==='Kegiatan')return '<span class="clip" title="'+esc(v)+'">'+esc(kegShort(v))+'</span>';
    if(c==='Detail')return '<span class="clip" title="'+esc(v)+'">'+esc(v)+'</span>';
  }
  if(c==='Penempatan')return '<span class="tag '+(v==='Terpasang'?'t-ok':'t-warn')+'">'+esc(v)+'</span>';
  if(c==='Status'||c==='Prioritas'||c==='Dampak'){
    var cls=/Selesai|Aktif/.test(v)?'t-ok':/Tinggi|Rusak|Terbuka/.test(v)?'t-bad':/Sedang|Menunggu|Dikerjakan|Ditangani|Diperbaiki/.test(v)?'t-warn':'';
    return '<span class="tag '+cls+'">'+esc(v)+'</span>';
  }
  if(c==='Berikutnya'||c==='GaransiSampai'){
    var days=Math.round((new Date(v)-new Date(today()))/864e5);
    var cls2=days<0?'t-bad':days<=7?'t-warn':'';
    return esc(v)+' <span class="tag '+cls2+'">'+(days<0?'lewat '+(-days)+' hr':days+' hr')+'</span>';
  }
  if(c==='DowntimeMenit')return esc(v)+' mnt';
  return esc(v);
}

/* ---------- Impor aset dari Excel ---------- */
var TEMPLATE_B64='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2xHdeZ52OByW2/0ZlmCLYZ6GhFrt+fUDUjQrd3bmTYUiKABXPbv2XnhZXCBrv+uv//TNd//+/R8+fPj42f/+6suvv/+bX/3h48dv/8tvfvP97/7w4av33//VN99++PqT/Os33331/uOnn373b7/5/tvvPrz//Y+HvvryNy+ePXvzm6/ef/H1r/72r3/8tX/47m//+ps/fvzyi68//MN3n33/x6++ev/df/y3D19+86e/+dXzX/3nL/zjF//2h48//MJv/vavv33/bx9+++Hj//j2H7779LPf/Pwov//iqw9ff//FN19/9t2Hf/2bX/3X5//lvz9/9uzHIz9+zD9/8eFP37cff/bDi/mXb7759x9+Ur//m189+9UPD/71h8/+47fffvnFj5/us4/ffPt3H/71o3z48stPD/niV5+9/93HL/7Xh3/49GF/86t/+ebjx2+++sE/PdGP7z9++qV//e6b/+/D1z9+zg9ffvj0sZ+ezrf/xwf/+UF+etAfXuX/+9NT/tXPr+iHJ9V//J/P3H+M9lNU//L++w/yzZf/84vff/zD3/zq3a8++/2Hf33/xy8//uM3f8oPP8X1+ofH+903X37/418/+9OfP/bFpw/+3R+///Rsfjr86Rl89cXXf/7/9//7p5jbgedvjgMvfjrwYhx48eI48PKnAy/ngWfHgVc/HXj1lz6l1z8deD0PvDoOvPnpwJu/9DO8/enA23ng5XHg3U8H3o0DL6+n9PlPBz7/S1/D82f/+Tv3bH6OK9jnP/9m//mi+/NV8uMlpu8/vv/bv/7umz999t2PH//DpfTi50/988X16e+W3/3wET9ewD/m+OlXv/j6h7+Tf/vxu0/6xacH/Pi3f//+q/d//ZuPnz7FDz//ze9+OvXf/nzq7XHqn7749sNySvjU333z7++//2I5p3zutx++++L9l3//zXLS+GT9w3LGf+G1/duXn77AbU8z+GC8/+79p69wv33/1bfvt+P5C6/y05eoP36/nCs+J5+uh4/vv14O/j988B8+fP3h01Pdz/53Pvv3//yPj4d+8+mC/PmqfPHzxffix0d5d73kP33x8Xd/+Ozv3n/98f0Xn734LD78/o9f/9tnv/3i2y++3C7Kv+TRtsuSz/3jH9//8Ek/fPe/Pnz32d99/KsX2xX6C5/673/92//562ef/nm2XaN89vmzv3r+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WO024njT4rhbKZiAKZiBOViAJVjtNuJ42+K4WymYgCmYgTlYgCVY7TbieNfiuFspmIApmIE5WIAlWO024vi8xXG3UjABUzADc7AAS7Da7TGOtu30AradwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7PcbRtp1ewLYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3xzjattML2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO32GEfbdnoB205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq90e42jbTi9g2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtdtjHG3b6QVsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdnuMo207vYBtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbo9xtG2nF7DtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7Da7TGOtu30AradwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7PcTxsm07vYRtJzABUzADc7AAS7DabcTxvMVxt1IwAVMwA3OwAEuw2m3E8aLFcbdSMAFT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jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO32GEfbdnoN205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq90e42jbTq9h2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtdtjHG3b6TVsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdnuMo207vYZtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbiOO1kph2wlMwBTMwBwswBKsdhtxtFYK205gAqZgBuZgAZZgtduIo7VS2HYCEzAFMzAHC7AEq91GHK2VwrYTmIApmIE5WIAlWO024mitFLadwARMwQzMwQIswWq3EUdrpbDtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJmIIZmIMFWILVbo9xtG2n17DtBCZgCmZgDhZgCVa7jThaK4VtJzABUzADc7AAS7DabcTRWilsO4EJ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';
var IMP_COLS=['Nama','Tipe','Lokasi','SerialNo','IP','TglBeli','GaransiSampai','Status','Catatan','Penempatan','NVR'];
var IMP={rows:[],pv:null};

function downloadTemplate(){
  var bin=atob(TEMPLATE_B64),u=new Uint8Array(bin.length);
  for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  var url=URL.createObjectURL(new Blob([u],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  var a=document.createElement('a');a.href=url;a.download='Template-Impor-Aset.xlsx';
  document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},2000);
}
function p2(n){return ('0'+n).slice(-2)}
function isDate(v){return Object.prototype.toString.call(v)==='[object Date]'}
// Ubah nilai sel Excel (tanggal, angka serial, teks dd/mm/yyyy) ke yyyy-mm-dd
function normDate(v){
  if(v==null||v==='')return '';
  if(isDate(v)){
    var d=new Date(v.getTime()+12*3600*1000); // toleransi selisih zona waktu SheetJS
    return d.getUTCFullYear()+'-'+p2(d.getUTCMonth()+1)+'-'+p2(d.getUTCDate());
  }
  if(typeof v==='number'){
    var c=XLSX.SSF.parse_date_code(v);
    return c?c.y+'-'+p2(c.m)+'-'+p2(c.d):String(v);
  }
  var t=String(v).trim(),m;
  if((m=/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/.exec(t)))return m[1]+'-'+p2(m[2])+'-'+p2(m[3]);
  if((m=/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/.exec(t)))return m[3]+'-'+p2(m[2])+'-'+p2(m[1]);
  return t;
}
function cellText(v){
  if(v==null)return '';
  if(isDate(v))return normDate(v);
  return String(v).trim();
}
function parseWorkbook(buf){
  var wb=XLSX.read(buf,{type:'array',cellDates:true});
  var ws=wb.Sheets['Aset']||wb.Sheets[wb.SheetNames.filter(function(n){return n!=='Petunjuk'&&n!=='Daftar'})[0]]||wb.Sheets[wb.SheetNames[0]];
  var arr=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true,blankrows:false});
  if(!arr.length)throw new Error('File kosong.');
  var head=arr[0].map(function(h){return String(h).trim().toLowerCase().replace(/\s+/g,'').replace('*','')});
  var idx={};
  IMP_COLS.forEach(function(c){idx[c]=head.indexOf(c.toLowerCase())});
  if(idx.Nama<0)throw new Error('Kolom "Nama" tidak ditemukan. Gunakan template yang disediakan (baris 1 harus berisi nama kolom).');
  var out=[];
  for(var i=1;i<arr.length;i++){
    var r=arr[i],o={_baris:i+1},any=false;
    IMP_COLS.forEach(function(c){
      var v=idx[c]>=0?r[idx[c]]:'';
      o[c]=(c==='TglBeli'||c==='GaransiSampai')?normDate(v):cellText(v);
      if(o[c]!=='')any=true;
    });
    if(any)out.push(o);
  }
  return out;
}
function openImport(){
  IMP={rows:[],pv:null};
  var h='<h2>Impor Aset dari Excel</h2>'+
    '<p class="who" style="margin-top:0">1. Unduh template, isi datanya, simpan sebagai .xlsx.<br>2. Pilih file di bawah. Anda bisa memeriksa hasilnya dulu sebelum disimpan.</p>'+
    '<div class="bar"><button type="button" class="btn ghost" id="tpl">Unduh template</button></div>'+
    '<div class="f"><label>File Excel (.xlsx / .xls / .csv), maks. 1000 baris</label><input type="file" id="fil" accept=".xlsx,.xls,.csv"></div>'+
    '<div id="impres"></div><div class="acts"><button type="button" class="btn ghost" id="cl">Tutup</button><button type="button" class="btn" id="go" disabled>Impor</button></div>';
  $('box').innerHTML=h;$('modal').classList.add('on');
  $('cl').onclick=closeForm;$('tpl').onclick=downloadTemplate;
  $('fil').onchange=function(){
    var f=this.files[0];if(!f)return;
    $('impres').innerHTML='<div class="empty">Membaca file…</div>';$('go').disabled=true;
    var rd=new FileReader();
    rd.onload=function(){
      try{
        var rows=parseWorkbook(new Uint8Array(rd.result));
        if(!rows.length)throw new Error('Tidak ada baris data. Isi mulai baris 2.');
        if(rows.length>1000)throw new Error('Terlalu banyak baris ('+rows.length+'). Maksimal 1000 per impor, pecah file Anda.');
        IMP.rows=rows;
        api('importAssets',rows,true).then(showImpPreview).catch(function(e){$('impres').innerHTML='<div class="alert bad">'+esc(e&&e.message?e.message:e)+'</div>'});
      }catch(e){$('impres').innerHTML='<div class="alert bad">'+esc(e.message)+'</div>'}
    };
    rd.onerror=function(){$('impres').innerHTML='<div class="alert bad">File tidak dapat dibaca.</div>'};
    rd.readAsArrayBuffer(f);
  };
  $('go').onclick=function(){
    var b=this;b.disabled=true;b.textContent='Menyimpan…';
    api('importAssets',IMP.rows,false).then(function(r){
      closeForm();
      toast(r.ditambah+' aset ditambahkan'+(r.dilewati.length?', '+r.dilewati.length+' dilewati':''));
      renderList('Aset');
    }).catch(function(e){b.disabled=false;b.textContent='Impor';fail(e)});
  };
}
function showImpPreview(r){
  var h='<div class="alert" style="border-color:var(--ok)"><b>'+r.siap+'</b> baris siap diimpor'+(r.dilewati.length?', <b>'+r.dilewati.length+'</b> akan dilewati.':'.')+'</div>';
  if(r.dilewati.length){
    h+='<div class="tw" style="max-height:200px;overflow:auto"><table><tr><th>Baris</th><th>Nama</th><th>Alasan</th></tr>'+
      r.dilewati.slice(0,200).map(function(x){return '<tr><td>'+esc(x.baris)+'</td><td>'+esc(x.nama)+'</td><td style="white-space:normal">'+esc(x.alasan)+'</td></tr>'}).join('')+'</table></div>';
    if(r.dilewati.length>200)h+='<p class="who">…dan '+(r.dilewati.length-200)+' lainnya.</p>';
  }
  $('impres').innerHTML=h;
  var g=$('go');g.disabled=!r.siap;g.textContent=r.siap?'Impor '+r.siap+' aset':'Tidak ada yang bisa diimpor';
}

/* ---------- Maintenance selesai -> Kegiatan Harian ---------- */
function openMntDone(id){
  var rec=(S.data.Maintenance||[]).filter(function(r){return String(r.ID)===String(id)})[0]||{};
  $('box').innerHTML='<h2>Catat maintenance selesai</h2><p class="who" style="margin-top:0"><b>'+esc(rec.Kegiatan||'')+'</b>'+(rec.Aset?' — '+esc(rec.Aset):'')+'<br>Tanggal hari ini. Otomatis tercatat di Kegiatan Harian sebagai <i>Monitoring dan Maintenance Jaringan dan penunjangnya</i>.</p>'+
    '<form id="frm"><div class="f"><label>Durasi pengerjaan (menit) *</label><input name="d" type="number" min="1" max="1440" step="1" required value="'+esc(rec.DurasiMenit||'')+'"><div class="hint" id="durh"></div>'+
    '<div class="chips" id="durc">'+[15,30,60,90,120,240].map(function(m){return '<button type="button" data-m="'+m+'">'+fmtMin(m)+'</button>'}).join('')+'</div></div>'+
    '<div class="f"><label>Keterangan tambahan (opsional)</label><textarea name="c" rows="2" maxlength="500" placeholder="Contoh: ganti kabel patch, cek kelistrikan rak"></textarea></div>'+
    '<div id="ferr"></div><div class="acts"><button type="button" class="btn ghost" id="cl">Batal</button><button type="submit" class="btn">Simpan</button></div></form>';
  $('modal').classList.add('on');$('cl').onclick=closeForm;
  var du=$('frm').elements.d;
  function dh(){var v=Number(du.value);$('durh').textContent=v>0?'= '+fmtMin(v):''}
  du.oninput=dh;dh();
  $('durc').onclick=function(e){var b=e.target.closest('button');if(b){du.value=b.dataset.m;dh()}};
  $('frm').onsubmit=function(e){
    e.preventDefault();
    var btn=$('frm').querySelector('[type=submit]');btn.disabled=true;btn.textContent='Menyimpan…';
    api('markMaintenanceDone',id,du.value,$('frm').elements.c.value).then(function(){
      closeForm();toast('Dicatat selesai dan masuk Kegiatan Harian');renderList('Maintenance');
    }).catch(function(er){btn.disabled=false;btn.textContent='Simpan';fail(er)});
  };
}

/* ---------- CCTV <-> NVR ---------- */
function isTipe(v,t){return String(v||'').trim().toLowerCase()===t}
function nvrIdsOf(rec){return String(rec&&rec.NVR||'').split(',').map(function(x){return x.trim()}).filter(Boolean)}
function nvrList(){return (S.data.Aset||[]).filter(function(a){return isTipe(a.Tipe,'nvr')}).sort(function(a,b){return String(a.Nama).localeCompare(String(b.Nama),'id',{numeric:true})})}
function nvrFieldHtml(rec,ro,f){
  var sel=nvrIdsOf(rec),list=nvrList(),show=isTipe(rec.Tipe,'cctv');
  var h='<div class="f" id="nvrf" style="display:'+(show?'block':'none')+'"><label>'+esc(f.l||'Terhubung ke NVR')+'</label>';
  if(!list.length)h+='<div class="hint">Belum ada aset bertipe NVR. Tambahkan aset NVR terlebih dahulu.</div>';
  else h+='<div id="nvrbox" style="max-height:190px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px 8px">'+list.map(function(a){
    return '<label style="display:flex;align-items:center;gap:8px;padding:4px 0;cursor:pointer;font-size:13px;color:var(--ink)"><input type="checkbox" class="nvrcb" value="'+esc(a.ID)+'"'+(sel.indexOf(String(a.ID))>=0?' checked':'')+(ro?' disabled':'')+' style="width:auto;margin:0"> <span>'+esc(a.Nama)+(a.Lokasi?' <small style="color:var(--mute)">— '+esc(a.Lokasi)+'</small>':'')+'</span></label>';
  }).join('')+'</div><div class="hint">Boleh memilih lebih dari satu NVR.</div>';
  return h+'</div>';
}
function nvrCctvHtml(nvrId){
  var cc=(S.data.Aset||[]).filter(function(a){return isTipe(a.Tipe,'cctv')&&nvrIdsOf(a).indexOf(String(nvrId))>=0}).sort(function(a,b){return String(a.Nama).localeCompare(String(b.Nama),'id',{numeric:true})});
  return '<div class="f"><label>CCTV terhubung ke NVR ini ('+cc.length+')</label>'+(cc.length?'<div style="max-height:190px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px 8px;font-size:13px">'+cc.map(function(a){return '<div style="padding:3px 0">'+esc(a.Nama)+(a.Lokasi?' <small style="color:var(--mute)">— '+esc(a.Lokasi)+'</small>':'')+(a.Status&&a.Status!=='Aktif'?' <span class="tag t-bad">'+esc(a.Status)+'</span>':'')+'</div>'}).join('')+'</div>':'<div class="hint">Belum ada CCTV yang ditautkan. Pilih NVR pada form masing-masing CCTV.</div>')+'</div>';
}
function nvrMap(){
  var nv=nvrList(),byId={};nv.forEach(function(n){byId[String(n.ID)]={nvr:n,cctv:[]}});
  var cctv=(S.data.Aset||[]).filter(function(a){return isTipe(a.Tipe,'cctv')}).sort(function(a,b){return String(a.Nama).localeCompare(String(b.Nama),'id',{numeric:true})});
  var none=[],multi=0,linked=0;
  cctv.forEach(function(c){
    var ids=nvrIdsOf(c).filter(function(i){return byId[i]});
    if(!ids.length)none.push(c);else{linked++;if(ids.length>1)multi++;ids.forEach(function(i){byId[i].cctv.push(c)})}
  });
  return {nvr:nv,byId:byId,cctv:cctv,none:none,linked:linked,multi:multi};
}
function nvrNames(rec){var m={};nvrList().forEach(function(n){m[String(n.ID)]=n.Nama});return nvrIdsOf(rec).map(function(i){return m[i]}).filter(Boolean).join(', ')}
var NVRQ='';
function drawNvr(){
  if(S.tab!=='Aset')return;
  var m=nvrMap(),q=NVRQ.toLowerCase();
  var match=function(c){return !q||String(c.Nama).toLowerCase().indexOf(q)>=0||String(c.Lokasi||'').toLowerCase().indexOf(q)>=0};
  var h='<div class="bar"><button class="btn ghost" id="nvback">← Daftar aset</button><input id="nvq" placeholder="Cari CCTV / lokasi…" value="'+esc(NVRQ)+'"><button class="btn ghost" id="nvall">Buka semua</button><button class="btn ghost" id="nvnone">Tutup semua</button><button class="btn" id="nvxl">Ekspor Excel</button></div>';
  h+='<div class="grid">'+kpi(m.nvr.length,'NVR')+kpi(m.cctv.length,'CCTV')+kpi(m.linked,'CCTV sudah ditautkan ke NVR')+kpi(m.none.length,'CCTV belum ada NVR')+kpi(m.multi,'CCTV di lebih dari 1 NVR')+'</div>';
  if(!m.nvr.length)h+='<div class="card"><div class="empty">Belum ada aset bertipe NVR.</div></div>';
  var open=m.cctv.length<=40?' open':'';
  m.nvr.forEach(function(n){
    var e=m.byId[String(n.ID)],list=e.cctv.filter(match);
    if(q&&!list.length&&String(n.Nama).toLowerCase().indexOf(q)<0)return;
    var rusak=e.cctv.filter(function(c){return c.Status&&c.Status!=='Aktif'}).length;
    h+='<details class="card nvd"'+(q?' open':open)+'><summary style="cursor:pointer;display:flex;align-items:center;gap:10px;flex-wrap:wrap"><b style="font-size:15px">'+esc(n.Nama)+'</b>'+
      '<span class="who">'+esc(n.Lokasi||'')+(isAdmin()&&n.IP?' · '+esc(n.IP):'')+'</span><span style="flex:1"></span>'+
      (rusak?'<span class="tag t-bad">'+rusak+' bermasalah</span>':'')+'<span class="tag t-ok">'+e.cctv.length+' CCTV</span>'+(n.Status&&n.Status!=='Aktif'?'<span class="tag t-warn">NVR '+esc(n.Status)+'</span>':'')+'</summary>'+
      '<div style="margin-top:8px">'+(list.length?list.map(function(c){return nvrRow(c,n.ID,m)}).join(''):'<div class="empty" style="padding:8px">'+(e.cctv.length?'Tidak ada CCTV yang cocok dengan pencarian.':'Belum ada CCTV yang ditautkan.')+'</div>')+'</div></details>';
  });
  var nn=m.none.filter(match);
  if(nn.length||(!q&&m.cctv.length))h+='<details class="card nvd"'+(q||nn.length<=15?' open':'')+'><summary style="cursor:pointer;display:flex;align-items:center;gap:10px"><b style="font-size:15px">CCTV belum ditautkan ke NVR</b><span style="flex:1"></span><span class="tag t-warn">'+m.none.length+' CCTV</span></summary><div style="margin-top:8px">'+
    (nn.length?nn.map(function(c){return nvrRow(c,'',m)}).join(''):'<div class="empty" style="padding:8px">Semua CCTV sudah memiliki NVR.</div>')+'</div></details>';
  $('main').innerHTML=h;
  $('nvback').onclick=function(){renderList('Aset')};
  $('nvq').oninput=function(){NVRQ=this.value;var p=this.selectionStart;drawNvr();var i=$('nvq');i.focus();try{i.setSelectionRange(p,p)}catch(e){}};
  $('nvall').onclick=function(){Array.prototype.forEach.call(document.querySelectorAll('details.nvd'),function(d){d.open=true})};
  $('nvnone').onclick=function(){Array.prototype.forEach.call(document.querySelectorAll('details.nvd'),function(d){d.open=false})};
  $('nvxl').onclick=function(){exportNvr(m)};
  Array.prototype.forEach.call(document.querySelectorAll('[data-aid]'),function(el){el.onclick=function(){openForm('Aset',el.dataset.aid)}});
}
function nvrRow(c,curNvr,m){
  var others=nvrIdsOf(c).filter(function(i){return i!==String(curNvr)&&m.byId[i]}).map(function(i){return m.byId[i].nvr.Nama});
  return '<div class="fl" data-aid="'+esc(c.ID)+'" style="cursor:pointer"><span class="n">'+esc(c.Nama)+(c.Lokasi?' <small>— '+esc(c.Lokasi)+'</small>':'')+(others.length?' <small style="color:var(--warn)">· juga di: '+esc(others.join(', '))+'</small>':'')+'</span>'+
    (c.Penempatan==='Cadangan'?'<span class="tag t-warn">Cadangan</span>':'')+'<span class="tag '+(c.Status==='Aktif'?'t-ok':'t-bad')+'">'+esc(c.Status||'-')+'</span></div>';
}
function exportNvr(m){
  var rows=[['NVR','Lokasi NVR','CCTV','Lokasi CCTV','Status CCTV','Penempatan']];
  m.nvr.forEach(function(n){m.byId[String(n.ID)].cctv.forEach(function(c){rows.push([n.Nama,n.Lokasi||'',c.Nama,c.Lokasi||'',c.Status||'',c.Penempatan||''])})});
  m.none.forEach(function(c){rows.push(['(belum ada NVR)','',c.Nama,c.Lokasi||'',c.Status||'',c.Penempatan||''])});
  if(rows.length<2){toast('Tidak ada data untuk diekspor');return}
  var ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=[22,22,26,26,12,12].map(function(w){return {wch:w}});
  var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'CCTV per NVR');
  saveBlob(new Blob([XLSX.write(wb,{bookType:'xlsx',type:'array'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'CCTV-per-NVR-'+today()+'.xlsx');
  toast((rows.length-1)+' baris diekspor');
}

/* ---------- Kegiatan harian ---------- */
function fmtMin(m){m=Math.round(Number(m)||0);var h=Math.floor(m/60),r=m%60;if(!h)return r+' mnt';return r?h+' j '+r+' mnt':h+' j'}
function jam(m){return (Math.round((Number(m)||0)/6)/10).toString().replace('.',',')+' j'}
function parseBukti(s){try{var a=JSON.parse(s||'[]');return Array.isArray(a)?a:[]}catch(e){return []}}
function kegShort(n){var k=(S.keg||[]).filter(function(x){return x.nama===n})[0];return k?k.singkat:n}
var BK_EXT=/\.(jpe?g|png|webp|gif|pdf|docx?|xlsx?|pptx?|txt)$/i,BK_MAX=8*1024*1024,BK_FILES=5;
var KF={ent:'Kegiatan',id:'',files:[],existing:[]};
function fsize(b){return b>=1048576?(b/1048576).toFixed(1)+' MB':Math.max(1,Math.round(b/1024))+' KB'}

function openKegForm(id){
  var rec=id?((S.data.Kegiatan||[]).filter(function(r){return String(r.ID)===String(id)})[0]||{}):{};
  var ro=!isAdmin(),dis=ro?' disabled':'';
  KF={ent:'Kegiatan',id:id||'',files:[],existing:parseBukti(rec.Bukti)};
  var opts=[''].concat((S.keg||[]).map(function(k){return k.nama}));
  if(rec.Kegiatan&&opts.indexOf(rec.Kegiatan)<0)opts.push(rec.Kegiatan);
  var h='<h2>'+(id?(ro?'Detail kegiatan':'Ubah kegiatan'):'Input kegiatan harian')+'</h2>'+(rec.Sumber?'<div class="hint" style="margin:-4px 0 10px">Dibuat otomatis dari menu Maintenance.</div>':'')+'<form id="frm">'+
    '<div class="f"><label>Tanggal *</label><input name="Tanggal" type="date" required value="'+esc(rec.Tanggal||today())+'"'+dis+'></div>'+
    '<div class="f"><label>Jenis kegiatan *</label><select name="Kegiatan" required'+dis+'>'+opts.map(function(o){return '<option value="'+esc(o)+'"'+(o===(rec.Kegiatan||'')?' selected':'')+'>'+esc(o||'— Pilih kegiatan —')+'</option>'}).join('')+'</select></div>'+
    '<div class="f"><label>Detail kegiatan / lokasi *</label><textarea name="Detail" rows="3" maxlength="1000" required placeholder="Contoh: Ganti access point lantai 2, Gedung Pusat"'+dis+'>'+esc(rec.Detail||'')+'</textarea></div>'+
    '<div class="f"><label>Durasi kegiatan (menit) *</label><input name="DurasiMenit" type="number" min="1" max="1440" step="1" required value="'+esc(rec.DurasiMenit||'')+'"'+dis+'>'+
    '<div class="hint" id="durh"></div>'+(ro?'':'<div class="chips" id="durc">'+[15,30,60,90,120,240,480].map(function(m){return '<button type="button" data-m="'+m+'">'+fmtMin(m)+'</button>'}).join('')+'</div>')+'</div>';
  if(ro&&KF.existing.length)h+='<div class="f"><label>Bukti kegiatan</label><div id="exf"></div></div>';
  if(!ro){
    h+='<div class="f"><label>Bukti kegiatan (opsional) — foto atau dokumen</label><div id="exf"></div><div id="nwf"></div>'+
      '<input type="file" id="fil" multiple accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt">'+
      '<div class="hint">Maks. '+BK_FILES+' berkas per kegiatan, 8 MB per berkas. Foto dikecilkan otomatis. Format: JPG, PNG, WEBP, GIF, PDF, Word, Excel, PowerPoint, TXT.</div></div>';
  }
  h+='<div id="ferr"></div><div class="acts">';
  if(id&&!ro&&isAdmin())h+='<button type="button" class="btn danger" id="del">Hapus</button>';
  h+='<button type="button" class="btn ghost" id="cl">'+(ro?'Tutup':'Batal')+'</button>';
  if(!ro)h+='<button type="submit" class="btn">Simpan</button>';
  h+='</div></form>';
  $('box').innerHTML=h;$('modal').classList.add('on');
  $('cl').onclick=closeForm;
  var du=$('frm').elements.DurasiMenit;
  function dh(){var v=Number(du.value);$('durh').textContent=v>0?'= '+fmtMin(v):''}
  du.oninput=dh;dh();
  if($('durc'))$('durc').onclick=function(e){var b=e.target.closest('button');if(b){du.value=b.dataset.m;dh()}};
  if(ro&&KF.existing.length)drawKF();
  if(!ro){
    drawKF();
    bindKfFiles();
  }
  if($('del'))$('del').onclick=function(){
    if(!confirm('Hapus kegiatan ini beserta berkas buktinya?'))return;
    api('deleteRecord','Kegiatan',id).then(function(){closeForm();toast('Dihapus');refresh('Kegiatan')}).catch(fail);
  };
  $('frm').onsubmit=function(e){
    e.preventDefault();
    var el=$('frm').elements,o={ID:id||'',Tanggal:el.Tanggal.value,Kegiatan:el.Kegiatan.value,Detail:el.Detail.value,DurasiMenit:el.DurasiMenit.value};
    if(!o.Kegiatan){$('ferr').innerHTML='<div class="alert bad">Pilih jenis kegiatan.</div>';return}
    var btn=$('frm').querySelector('[type=submit]');btn.disabled=true;btn.textContent='Menyimpan…';$('ferr').innerHTML='';
    api('saveRecord','Kegiatan',o).then(function(newId){
      var rid=id||newId,files=KF.files.slice(),errs=[],i=0;
      function next(){
        if(i>=files.length)return Promise.resolve();
        var f=files[i++];btn.textContent='Mengunggah '+i+'/'+files.length+'…';
        return prepFile(f).then(function(p){return api('uploadBukti',rid,p.name,p.b64,KF.ent)})
          .catch(function(er){errs.push(f.name+': '+(er&&er.message?er.message:er))}).then(next);
      }
      return next().then(function(){
        closeForm();refresh('Kegiatan');
        if(errs.length)toast('Tersimpan, tetapi ada berkas gagal: '+errs.join('; '));else toast('Tersimpan');
      });
    }).catch(function(er){btn.disabled=false;btn.textContent='Simpan';fail(er)});
  };
}
function drawKF(){
  var ex=KF.existing.map(function(f){
    return '<div class="fl"><span class="n" title="'+esc(f.n)+'">'+(/^image\//.test(f.m)?'🖼️ ':'📄 ')+esc(f.n)+'</span><small>'+fsize(f.s||0)+'</small>'+
      '<button type="button" class="btn ghost sm" data-v="'+esc(f.id)+'">Lihat</button>'+(isAdmin()?'<button type="button" class="btn ghost sm" data-d="'+esc(f.id)+'">Hapus</button>':'')+'</div>';
  }).join('');
  var nw=KF.files.map(function(f,i){
    return '<div class="fl"><span class="n" title="'+esc(f.name)+'">'+(/\.(jpe?g|png|webp|gif)$/i.test(f.name)?'🖼️ ':'📄 ')+esc(f.name)+' <small>(baru)</small></span><small>'+fsize(f.size)+'</small>'+
      '<button type="button" class="btn ghost sm" data-x="'+i+'">✕</button></div>';
  }).join('');
  $('exf').innerHTML=ex;if($('nwf'))$('nwf').innerHTML=nw;
  Array.prototype.forEach.call($('exf').querySelectorAll('[data-v]'),function(b){b.onclick=function(){viewBukti(KF.id,b.dataset.v,b)}});
  Array.prototype.forEach.call($('exf').querySelectorAll('[data-d]'),function(b){b.onclick=function(){
    if(!confirm('Hapus berkas bukti ini?'))return;
    b.disabled=true;
    api('deleteBukti',KF.id,b.dataset.d,KF.ent).then(function(rest){KF.existing=rest;drawKF();refresh(KF.ent)}).catch(function(er){b.disabled=false;fail(er)});
  }});
  if($('nwf'))Array.prototype.forEach.call($('nwf').querySelectorAll('[data-x]'),function(b){b.onclick=function(){KF.files.splice(Number(b.dataset.x),1);drawKF()}});
}
function prepFile(f){
  return new Promise(function(ok,err){
    function raw(){
      if(f.size>BK_MAX){err(new Error('ukuran melebihi 8 MB'));return}
      var rd=new FileReader();
      rd.onload=function(){ok({name:f.name,b64:String(rd.result).split(',')[1]})};
      rd.onerror=function(){err(new Error('gagal membaca berkas'))};
      rd.readAsDataURL(f);
    }
    if(!/\.(jpe?g|png|webp)$/i.test(f.name)){raw();return}
    var url=URL.createObjectURL(f),img=new Image();
    img.onload=function(){
      var mx=1600,w=img.naturalWidth,h=img.naturalHeight,sc=Math.min(1,mx/Math.max(w,h));
      var c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*sc));c.height=Math.max(1,Math.round(h*sc));
      var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
      URL.revokeObjectURL(url);
      ok({name:f.name.replace(/\.[^.]+$/,'')+'.jpg',b64:c.toDataURL('image/jpeg',0.82).split(',')[1]});
    };
    img.onerror=function(){URL.revokeObjectURL(url);raw()};
    img.src=url;
  });
}
function b64Blob(b64,mime){var bin=atob(b64),u=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new Blob([u],{type:mime})}
function saveBlob(blob,name){
  var url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;
  document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},3000);
}
function viewBukti(rid,fid,btn){
  if(btn){btn.disabled=true;btn.textContent='…'}
  api('getBukti',rid,fid,KF.ent).then(function(r){
    var blob=b64Blob(r.b64,r.mime);
    if(/^image\//.test(r.mime)){
      var url=URL.createObjectURL(blob),d=document.createElement('div');d.className='lb';
      d.innerHTML='<img alt="">'+'<div><button class="btn" id="lbd">Unduh</button> <button class="btn ghost" id="lbc" style="color:#fff;border-color:#fff">Tutup</button></div>';
      d.querySelector('img').src=url;document.body.appendChild(d);
      var close=function(){URL.revokeObjectURL(url);d.remove()};
      d.querySelector('#lbc').onclick=close;d.onclick=function(e){if(e.target===d)close()};
      d.querySelector('#lbd').onclick=function(){saveBlob(blob,r.name)};
    }else saveBlob(blob,r.name);
  }).catch(fail).then(function(){if(btn){btn.disabled=false;btn.textContent='Lihat'}});
}
function dlB64(r){saveBlob(b64Blob(r.b64,'application/pdf'),r.name)}

/* ---------- Impor kegiatan dari Excel ---------- */
var KTPL_B64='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LTW3pQZbam5LDbbU3JYabKm5LTXYUnNbarCl5rbUYEvNbanBlprbUoMtNbelBltqbksNttTclhpsqbktNdhSc1tqsKXmttRgS81tqcGWmttSgy01t6UGW2puSw221NyWGmypuS012FJbsc42F9pesdI2l9pesdY2F9tesdo2l9tesd42F9xes+I2l9z2qlx0e8Wq21x2e8W621x4e8XK21x6222pwZaa21KDLTW3pQZbam5LDbbU3JYabKm5LTXYUnNbarCl5rbUYEvNbanBlprbUoMtNbelBltqbksNttTclhpsqbktNdhSc1tqsKXmttRgS81tqcGWmttSgy01t6UGW2puSw221NyWGmypuS012FJzW2qwpea21GBLzW2pwZaa21KDLTW3pQZbam5LDbbU3JYabKm5LTXYUnNbarCl5rbUYEvNbanBlprbUoMtNbelBltqbksNttTclhpsqbktNdhSc1tqsKXmttRgS81tqcOWuttShy11t6UOW+puSx221N2WOmypuy112FJ3W+qwpe621GFL3W2pw5a621KHLXW3pQ5b6m5LHbbU3ZY6bKm7LXXYUndb6rCl7rbUYUvdbanDlrrbUoctdbelDlvqbksdttTdljpsqbstddhSd1vqsKXuttRhS91tqcOWuttShy11t6UOW+puSx221N2WOmypuy112FJ3W+qwpe621GFL3W2pw5a621KHLXW3pQ5b6m5LHbbU3ZY6bKm7LXXYUndb6rCl7rbUYUvdbanDlrrbUoctdbelDlvqbksdttTdljpsqbstddhSd1vqsKXuttRhS91tqcOWuttShy11t6UOW+puSx221N2WOmypuy112FJ3W+qwpe621GFL3W2pw5a621KHLXW3pQ5b6m5LHbbUV1zXjRd2W3FlN17abcW13XhxtxVXd+Pl3VZc340XeFtxhTde4m3NNd54kTevysu8rbjOGy/0tuJKb7zUm9tShy11t6UOW+puSx221N2WOmypuy112FJ3W+qwpe621GFL3W2pw5a621KHLXW3pQ5b6m5LHbbU3ZY6bKm7LXXYUndb6rCl7rbUYUvdbanDlrrbUoctdbelDlvqbksdttTdljpsqbstddhSd1vqsKXuttRhS91tqcOWuttShy11t6UOW+puSx221N2WOmypuy112FJ3W+qwpe62NGBLw21pwJaG29KALQ23pQFbGm5LA7Y03JYGbGm4LQ3Y0nBbGrCl4bY0YEvDbWnAlobb0oAtDbelAVsabksDtjTclgZsabgtDdjScFsasKXhtjRgS8NtacCWhtvSgC0Nt6UBWxpuSwO2NNyWBmxpuC0N2NJwWxqwpeG2NGBLw21pwJaG29KALQ23pQFbGm5LA7Y03JYGbGm4LQ3Y0nBbGrCl4bY0YEvDbWnAlobb0oAtDbelAVsabksDtjTclgZsabgtDdjScFsasKXhtjRgS8NtacCWhtvSgC0Nt6UBWxpuSwO2NNyWBmxpuC0N2NJwWxqwpeG2NGBLw21pwJaG29KALQ23pQFbGm5LA7Y03JYGbGm4LQ3Y0nBbGrCl4bY0YEvDbWnAlobb0oAtDbelAVsabksDtjTclgZsabgtDdjScFsasKXhtjRgS8NtacCWhtvSgC0Nt6UBWxpuSwO2NNyWBmxpuC0N2NJwWxqwpeG2NGBLw21pwJaG29KALQ23pQFbGm5LA7Y03JYGbGm4LQ3Y0nBbGrCl4bY0YEvDbWnAlobb0oAtDbelAVsabksDtjTclgZsabgtDdjScFsasKXhtjRgS8NtacCWhtvSgC0Nt6UBWxpuSwO2NNyWBmxpuC0N2NJwWxqwpeG2NGBLw21pwJaG29KALQ23pQFbGm5LAVsKt6WALYXbUsCWwm0pYEvhthSwpXBbCthSuC0FbCnclgK2FG5LAVsKt6WALYXbUsCWwm0pYEvhthSwpXBbCthSuC0FbCnclgK2FG5LAVsKt6WALYXbUsCWwm0pYEvhthSwpXBbCthSuC0FbCnclgK2FG5LAVsKt6WALYXbUsCWwm0pYEvhthSwpXBbCthSuC0FbCnclgK2FG5LAVsKt6WALYXbUsCWwm0pYEvhthSwpXBbCthSuC0FbCnclgK2FG5LAVsKt6WALYXbUsCWwm0pYEvhthSwpXBbCthSuC0FbCnclgK2FG5LAVsKt6WALYXbUsCWwm0pYEvhthSwpXBbCthSuC0FbCnclgK2FG5LAVsKt6WALYXbUsCWwm0pYEvhthSwpXBbCthSuC0FbCnclgK2FG5LAVsKt6WALYXbUsCWwm0pYEvhthSwpXBbCthSuC0FbCnclgK2FG5LAVsKt6WALYXbUsCWwm0pYEvhthSwpXBbCthSuC0FbCnclgK2FG5LAVsKt6WALYXbUsCWwm0pYEvhthSwpXBbCthSuC0FbCnclgK2FG5LAVsKt6WALYXbUsCWwm0pYEvhthSwpXBbCthSuC0FbCnclgK2FG5LAVsKt6WALYXbUsCWwm0pYEvhtjRhS9NtacKWptvShC1Nt6UJW5puSxO2NN2WJmxpui1N2NJ0W5qwpem2NGFL021pwpam29KELU23pQlbmm5LE7Y03ZYmbGm6LU3Y0nRbmrCl6bY0YUvTbWnClqbb0oQtTbelCVuabksTtjTdliZsabotTdjSdFuasKXptjRhS9NtacKWptvShC1Nt6UJW5puSxO2NN2WJmxpui1N2NJ0W5qwpem2NGFL021pwpam29KELU23pQlbmm5LE7Y03ZYmbGm6LU3Y0nRbmrCl6bY0YUvTbWnClqbb0oQtTbelCVuabksTtjTdliZsabotTdjSdFuasKXptjRhS9NtacKWptvShC1Nt6UJW5puSxO2NN2WJmxpui1N2NJ0W5qwpem2NGFL021pwpam29KELU23pQlbmm5LE7Y03ZYmbGm6LU3Y0nRbmrCl6bY0YUvTbWnClqbb0oQtTbelCVuabksTtjTdliZsabotTdjSdFuasKXptjRhS9NtacKWptvShC1Nt6UJW5puSxO2NN2WJmxpui1N2NJ0W5qwpem2NGFL021pwpam29KELU23pQlbmm5LE7Y03ZYmbGm6LU3Y0nRbmrCl6bY0YUvTbWnClqbb0oQtTbelCVuabksTtjTdliZsabotTdjSdFuasKXptjRhS9NtacKWptvShC1Nt6UJW5puS2kDXHq64Tsk7vDzZa8ePux2p7fb0/bNq3fnj3/c3uzPf+4Pdw8X3x8+3p13eIz404cuHv503L1/ffl1/vLr52f/cPj09ni4f3v4dPf6cvP5jl/f3X88/W738LC93r3c+R/H4+H4cud51+3NzeHT1zfbux+ebu4eH/92f7o5P/qb3fX+/IXvnu99ffnN/mb/4eJ/d3f7h4sfnh+8eLc97s8f3p+2xy/OR/jj/XnPm/3D6fyy3x+Otx9vtunN67dPj//bL776Rf7y/CHNV1cvD766+unh/dzhvs1fvv1XHu7bj8ftw/7lYH/9sL+4PR/q6SJdPGxv77f7i1Tr5uUYP3043OwuLw73u+P29LjDd7vTp93ujsedeJjPn+U3j0/z8kBeffxf5S+/+lce/7fbu+vr7c1P3oDT5/sufjz/efHnx5f07xe3+4cvLvIm91+m9MtNfnlDzq/2J+/H9XF3vuf47YftT96T0lvu/zT/39zx8ObV/fnl/257vN6fvy1udu/P3xWbLx5/Pjjurz+83Dgd7p+O6bvD6XS4ffr0w277bnd83OD8+PvD4fTXG1fnr/LpcPzh6dvvzf8DUEsDBBQAAAAIAOdiZV0nvD1DrQQAAAkPAAAYAAAAeGwvd29ya3NoZWV0cy9zaGVldDIueG1slVdtc9o4EP4rGj7ctDNMjWnTJD1ghiTXa5JyxwRoPi9YGMWy5NNLKP/+VrKx4cbypR/AlqV99OxqtY802kuV6R2lhvzMudDj3s6Y4ksU6c2O5qA/yIIK7NlKlYPBpkojXSgKiTfKeTQcDD5HOTDRm4z8t7majKQ1nAk6V0TbPAd1uKFc7se9uHf88MTSnXEfosmogJQuqFkVc4WtqEZJWE6FZlIQRbfj3jT+chNfOwM/4geje33yTpwraykz17hPxr2BY0Q53RgHAfh4pbeUc4eEPP6pQHv1nM7w9P2I/tU7j86sQdNbyZ9ZYnbj3lWPJHQLlpsnuf9GK4cuHN5Gcu3/yb4cG8eDHtlYbWReWSOFnInyCT+rSJxYDK8CBsPKYOiJlzN5mndgYDJSck+UG41o7sX7Ou597BFkx4RbloVR2MvQzkweacrQTpB3AnIgnIo0g+L9KDII7oZEmwrophvoL2eumTM359YRUqp5DWtewwDQjIqD1VYQDRoUMstwgHoBUtAU9sCIgZ0V+D3BHyZICi82AyEOQDJaQAIE/dEg2lwIzbl4nJNlCdvB/WPNPRSEGc3XFgxZacuR3R19ZRtKIjKn6IiLDHkBhTFqZxdCrdBqkA6Kn2qKn0IUpWBGOhI+gDPcuYai38jzoeLmO3DfW/GCE2Jg28i+Af83yIvfT2foIH5RE78Ix9Yta1qHkDhcJajpk0zmhcVGnzzff73vewdub5c/2oiH8O+FNsBBszcF+nPN93M4j8HRZGSaWOQTkaWSds2p3klpXHweOnIhhPofjA6GlzXDy//JVp8HuJFskYCh5E5mFveVy4DEZhaJfodCup24YNrQ3I+vc+Vuufje5kBo0iN6hdnhwFXtwFXQAQ6Z2/ykXDyyoOrVZcGMpQpXsn+W3mVnG9cQfpvFGcXrmuJ1OAtS1D4O5JmuNXPhDQQshBC2O6MSD5qKP+hYcBDGkiXLyVRT01rmQ9btRuckTmQn7iBBFcvKGpNgjWiKDocDuNKeSYE1z7jNWNV0HJqmWJ9R+2xh3YnAAWReGN4luG/LtOQWFLFYgcqu96TsyrF2iC2AyU4m0WU2M+EPN5q1BiPkxfyUelnoHmvSXRFqBDAOqRHWnzX4ADW6caxwWEYqVVlp31pMn+ZP00Ur+V+YoItyo3txh/AVVGkGRVYrc77FUHDmVxE7MdbW97nC0SdoTSH3r98Oa8WSVg/C81FfQu88WtSGcO5DI4xxSLkepVQJE46uT/XFH0ukCarAUtIn98tWgm8D62LWKF8ckqYlVZytXaV24mRsCpqslos+WU3d34ys/pzhc3nz2MoxBFtDvbDOQhw3YheH1e5YiktMjoWXHJxcKzyCv0LVSNhx70tOd2TO3BZqV8DgVEs/QbvpOe9GAuOwBoqUZda4wHIwbOeVekExM8FtL7y4AB44UEhEwlR7jQhhN4hlgaiwuhg3mheHROkBLwVsizF0qUUzwTAW7hScQCCObwfqYtZIXRxSqr857BSkrcfFXzQq545O7jXukjgDlTKByUW3iDX4cImZrcp7V9kwsvAXpbU0eHHyrzu8q1LlBmD/Fk9Nx4a7PdW338m/UEsDBBQAAAAIAOdiZV1d1nk85QMAALcIAAAYAAAAeGwvd29ya3NoZWV0cy9zaGVldDMueG1sjVZtb+I4EP4ro3xqpW1egL5xgMS2e7tsRQ9127vPAzaJm9jO+WXZSv3xN04gsNoFHRIktmfmeebVjDbalLbg3MEPWSk7jgrn6mGS2FXBJdpY11zRyVobiY6WJk9sbTiyRklWSS9NrxKJQkWTUbO3MJOR9q4Sii8MWC8lmrePvNKbcZRFu40nkRcubCSTUY05/8bdS70wtEo6K0xIrqzQCgxfj6NpNpxm/aDQSPwt+MYevENwZal1GRYzNo7SwIhXfOWCCaTHd37HqypYIh7/bo1GHWZQPHzfWf+zcZ6cWaLld7r6RzBXjKObCBhfo6/ck9584VuHLoO9la5s8wubVjbL0ghW3jott9pEQQrVPvHHNhJJq9ig3qPDycjoDZhwSubCS0N9HA0iIDChQpS/OUOngvTcZPHp+eXx68sDzOaLv57g4dPn2fR5+ghfpk+z6eMocYQRJJMVfcl2B9DrAHq/mP5FuN8J94/wyGKYWQGMfIAaGUJbY9EDzwXtKXLaVygookZY6MXwFVWOCvwSC1AoEUpdaQlsJ5LFJ8gPOj7H4kIIz4SQYzWEtpbhjT4XUl4wBmdS2Bh6ae/qIssu0t45EEcPjCVSJkHuFPhlB355BLwfw87vIdSiEgUFxlB0jK6Z3ig4Y7h2aCAEijzexuq+2YzOY3gMAbFC5SXxfvV5kHLcCImniF11xK6OEBvEcM8dCgqKNygo/uWWJyRQ6RKt+AAbfBXLD1SkJcUoS9MUSjRYEv4p8OsO/PoI+CWBE6oVc66EGwIG92BJZeEgA4uypvrIBoN0m57bFLxyvqTDV5TQT0EGxfNTLG46FjdHWFzFMN971tZazQ0IWWsTw8dm4424BUYYjixtMN5Ua1Pe7aFnVLghf1iGA1HxDTpxitttx+32CLdrwvelE3C21k4nTJeeXD4HJxiWIErvCKgh+gc4lNQ6AbtBhpfQSE3ndSmljJUo3ClOWbqfM+kRVjf7aoZorikF2lBpUgeHB23OFCEp7mg8BpEFl5xKnmqGVjuhOI4jKIWiJhA5Lj3pk2uvyMQpdgdTMPs9u3CLDW2NKz6O6Jqy3Hzn0QTgJ6aB1pxuLMcVqhXfMw8HdN95IqJy9YbRtvWqJvUhmGtKbLt01Dh114eNKiWJBksoD4HkMSXjZKz3Izf7HzM32w/d7NjUvdPK6aKt4iEcDDR4h3lwlpwUMGW+afBno/2y4rbQ2v2UwHe44yVMF+SooukAPfjMWUjRwlsqrXdqxd/5lRxcW+FKn6PJhbJUkGtim8bXNB9Ne0u2C6fr5v5bakeRa14L+mfBTRCg8zUR2y3C5dj9V5n8B1BLAwQUAAAACADnYmVdq2u7ddICAACjDAAADQAAAHhsL3N0eWxlcy54bWzdV99vmzAQ/lcQ7xtJaFGYAKlDijRpmyq1D3t1YkMs+QcDUyX76+fDFEjqq7pp28OIWnz3+fvuzj47bdaZs2APR8ZMcJJCdXl4NKb5EEXd4cgk6d7rhimLVLqVxFizraOuaRmhHZCkiDarVRJJwlVYZKqXO2m64KB7ZfJwPbkC9/pErTO5CQMnV2rK8vBsn3dSvqM0jIosGjWKrNJqlroJncMKEsmCJyLysCSC71sOrIpILs7OvQHHQQvdBsbWwCAP6+l+OHjtLChv1JFc6XaI7SK43/tx+qzW1vs8XK12w/PqfBSYkogX04YXFMyFmAqOQ+cosoYYw1q1s8bAGZwvoGAcP54bW3HdkvN6cxu+mdBpwSmErMtlretdfHfral1QJ9HhZTPf65ay9mLfnavIBKuMpbe8PsLb6CYC0Bgt7YByUmtFhsKeGePAyh6YEA/QoN+qC+1TteinFXSTmoY2oXHoZJwB+ks1p72Qvf0t2aDhT9p87G01arC/99qw+5ZV/DTYp2qKj6mvZ/XNlTppGnG+E7xWkrna3xywyMgzL3hireEHaLuDNZlr9VN1ldJ4Lv9FyZu/qh7/EfVobJBFF1704OQN4ELKw69wo4lZItj3XBiuRuvIKWXqRStaeUP29ga+0LfzKatIL8zjBObhPP7CKO9lOs26h7LGWfP4Mxy5dTLdXzYWV5SdGC1H0x7yi9PuHiBcI/Od9xLBOA7zI4BhcbAMMI5jYXH+p3q2aD0Ow3LbepEtytmiHMfyIeXwweL4Oal9/JWmaRwnCbaiZenNoMTWLUngx6+G5QYMLA5E+rW1xncb75DX+wDb09c6BKsU70SsUnytAfGvGzDS1L/bWBxgYLuA9Q7E98eBnvJz4hh2FcsNO8E4kqYYAr3o79EkQVYngY9/f7BTEsdp6kcA82cQxxgCpxFHsAwgBwyJ3d+/V99H0fP3VDT/W1L8BFBLAwQUAAAACADnYmVdl4q7HMAAAAATAgAACwAAAF9yZWxzLy5yZWxznZK5bsMwDEB/xdCeMAfQIYgzZfEWBPkBVqIP2BIFikWdv6/apXGQCxl5PTwS3B5pQO04pLaLqRj9EFJpWtW4AUi2JY9pzpFCrtQsHjWH0kBE22NDsFosPkAuGWa3vWQWp3OkV4hc152lPdsvT0FvgK86THFCaUhLMw7wzdJ/MvfzDDVF5UojlVsaeNPl/nbgSdGhIlgWmkXJ06IdpX8dx/aQ0+mvYyK0elvo+XFoVAqO3GMljHFitP41gskP7H4AUEsDBBQAAAAIAOdiZV3Dw1xdWAEAAD8DAAAPAAAAeGwvd29ya2Jvb2sueG1stZLdTsMwDIVfpcoD0K6DSUzrbpiACQQTQ9ynrbua5ady3A329KSpKiohTdzsKvFx5Hw+9uJoaZ9bu4++tDIuEzVzM49jV9SgpbuyDRifqSxpyT6kXewaAlm6GoC1itMkmcVaohHLxVBrQ/E4sAwFozVe7IQPhKP7zXdhdECHOSrk70yEuwIRaTSo8QRlJhIRudoeHy3hyRqWaluQVSoTkz7xAcRY/JG3HeS7zF1QWOZv0oNkYpb4ghWS4/Ai1Jee8QD+cR+1bO9RMdBKMjyQbRs0u66M7yIetRF8GM7exDn9x0ZbVVjAyhatBsO9jwSqAzSuxsaJyEgNmXiCHUqWpmvJ/7Eu+/bYc43Mojn6BK3LQHg5mpWsWNKIJT3Dkl6WZQPcms92P6KZnqGZhtkNAyuhQgPli6/kvO6Xp9hQ1B3B4fT6ZnLrl6RV6s5rr+bZynKY/7C7yx9QSwMEFAAAAAgA52JlXbts6uy6AAAAGgMAABoAAAB4bC9fcmVscy93b3JrYm9vay54bWwucmVsc8WTOQ6DMBBFr4J8AIYlSREBVRraiAtYMCxiseWZKHD7ECjAUoo0iMr6Y/n9V4yjJ3aSGzVQ3Whyxr4bKBY1s74DUF5jL8lVGof5plSmlzxHU4GWeSsrhMDzbmD2DJFEe6aTTRr/IaqybHJ8qPzV48A/wPBWpqUakYWTSVMhxwLGbhsTLIfvzmThpEUsTFr4As4WCiyh4Hyh0BIKDxQinjqkzWbNVv3lwHqe3+LWvsR1aC/J9esA1ldIPlBLAwQUAAAACADnYmVdpvxKWyMBAADfBAAAEwAAAFtDb250ZW50X1R5cGVzXS54bWzNlM9OwzAMxl+l6nVqMobEAa27AFfYgRcIjbtGzT/F3ujeHrfdJoFGxTQkuDRqbH8/x5+S5es+Amadsx7LvCGK91Ji1YBTKEIEz5E6JKeIf9NGRlW1agNyMZ/fySp4Ak8F9Rr5avkItdpayp463kYTfJknsJhnD2NizypzFaM1lSKOy53XXyjFgSC4csjBxkSccUIuzxL6yPeAQ93LDlIyGrK1SvSsHGfJzkqkvQUU0xJnegx1bSrQodo6LhEYEyiNDQA5K0bR2TSZeMIwfm+u5g8yU0DOXKcQkR1LcDnuaElfXUQWgkRm+ognIktffT7o3dagf8jm8b6H1A5+oByW62f82eOT/oV9LP5JH7d/2MdbCO1vX7l+FU4Zf+TL4V1bfQBQSwECFAMUAAAACADnYmVdRsdNSJUAAADNAAAAEAAAAAAAAAAAAAAAgAEAAAAAZG9jUHJvcHMvYXBwLnhtbFBLAQIUAxQAAAAIAOdiZV0WSk0b7gAAACsCAAARAAAAAAAAAAAAAACAAcMAAABkb2NQcm9wcy9jb3JlLnhtbFBLAQIUAxQAAAAIAOdiZV2ZXJwjEAYAAJwnAAATAAAAAAAAAAAAAACAAeABAAB4bC90aGVtZS90aGVtZTEueG1sUEsBAhQDFAAAAAgA52JlXfgR0IzgFwAA2L0AABgAAAAAAAAAAAAAAICBIQgAAHhsL3dvcmtzaGVldHMvc2hlZXQxLnhtbFBLAQIUAxQAAAAIAOdiZV0nvD1DrQQAAAkPAAAYAAAAAAAAAAAAAACAgTcgAAB4bC93b3Jrc2hlZXRzL3NoZWV0Mi54bWxQSwECFAMUAAAACADnYmVdXdZ5POUDAAC3CAAAGAAAAAAAAAAAAAAAgIEaJQAAeGwvd29ya3NoZWV0cy9zaGVldDMueG1sUEsBAhQDFAAAAAgA52JlXatru3XSAgAAowwAAA0AAAAAAAAAAAAAAIABNSkAAHhsL3N0eWxlcy54bWxQSwECFAMUAAAACADnYmVdl4q7HMAAAAATAgAACwAAAAAAAAAAAAAAgAEyLAAAX3JlbHMvLnJlbHNQSwECFAMUAAAACADnYmVdw8NcXVgBAAA/AwAADwAAAAAAAAAAAAAAgAEbLQAAeGwvd29ya2Jvb2sueG1sUEsBAhQDFAAAAAgA52JlXbts6uy6AAAAGgMAABoAAAAAAAAAAAAAAIABoC4AAHhsL19yZWxzL3dvcmtib29rLnhtbC5yZWxzUEsBAhQDFAAAAAgA52JlXab8SlsjAQAA3wQAABMAAAAAAAAAAAAAAIABki8AAFtDb250ZW50X1R5cGVzXS54bWxQSwUGAAAAAAsACwDKAgAA5jAAAAAA';
var KIMP_ALIAS={Tanggal:['tanggal','tgl'],Kegiatan:['kegiatan','jeniskegiatan'],Detail:['detail','detailkegiatan','detailkegiatan/lokasi','lokasi','uraian'],DurasiMenit:['durasimenit','durasi','durasikegiatan(menit)','durasi(menit)','menit']};
var KIMP={rows:[]};
function downloadKegTemplate(){saveBlob(b64Blob(KTPL_B64,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),'Template-Impor-Kegiatan.xlsx')}
function parseKegWorkbook(buf){
  var wb=XLSX.read(buf,{type:'array',cellDates:true});
  var ws=wb.Sheets['Kegiatan']||wb.Sheets[wb.SheetNames.filter(function(n){return n!=='Petunjuk'&&n!=='Daftar'})[0]]||wb.Sheets[wb.SheetNames[0]];
  var arr=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true,blankrows:false});
  if(!arr.length)throw new Error('File kosong.');
  var head=arr[0].map(function(h){return String(h).trim().toLowerCase().replace(/\s+/g,'').replace('*','')});
  var idx={};
  Object.keys(KIMP_ALIAS).forEach(function(c){idx[c]=-1;KIMP_ALIAS[c].some(function(a){var i=head.indexOf(a);if(i>=0){idx[c]=i;return true}})});
  var miss=Object.keys(idx).filter(function(c){return idx[c]<0});
  if(miss.length)throw new Error('Kolom tidak ditemukan: '+miss.join(', ')+'. Gunakan template yang disediakan (baris 1 berisi nama kolom).');
  var out=[];
  for(var i=1;i<arr.length;i++){
    var r=arr[i],o={_baris:i+1},any=false;
    Object.keys(idx).forEach(function(c){
      var v=r[idx[c]];
      o[c]=c==='Tanggal'?normDate(v):cellText(v);
      if(o[c]!=='')any=true;
    });
    if(any)out.push(o);
  }
  return out;
}
/* ---------- Impor & ekspor Excel: Kegiatan & Speedtest ---------- */
var SPD_TPL_B64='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';
function downloadSpeedTemplate(){saveBlob(b64Blob(SPD_TPL_B64,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),'Template-Impor-Speedtest.xlsx')}
var SPD_ALIAS={Timestamp:['timestamp','capwaktu'],Tanggal:['tanggal','tgl','date'],Jam:['jam','waktu','time'],Area:['area'],AreaHidro:['areahidro','hidro'],TipeWifi:['tipewifi','typewifi','tipekoneksiwifi','typekoneksiwifi','ssid','jaringanwifi'],AreaLantai:['arealantai','lantai'],AreaDetail:['areadetail','detail','ruang'],Koneksi:['koneksi'],Download:['download','downloadspeed','downloadspeed(mbps)','download(mbps)'],Upload:['upload','uploadspeed','uploadspeed(mbps)','upload(mbps)'],Ping:['latency','latency(ms)','ping','ping(ms)'],Catatan:['catatan','keterangan']};
function xlDT(v){   // -> {d:'yyyy-mm-dd',t:'HH:MM'} (bagian yang tidak ada = '')
  var o={d:'',t:''},m;
  if(v==null||v==='')return o;
  if(typeof v==='number'){var c=XLSX.SSF.parse_date_code(v);if(c){if(v>=1)o.d=c.y+'-'+p2(c.m)+'-'+p2(c.d);if(v%1>0||v<1)o.t=p2(c.H)+':'+p2(c.M)}return o}
  var t=String(v).trim();
  if((m=/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[ T]+(\d{1,2})[:.](\d{2}))?/.exec(t))){o.d=m[1]+'-'+p2(m[2])+'-'+p2(m[3]);if(m[4]!=null)o.t=p2(m[4])+':'+m[5];return o}
  if((m=/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})(?:[ T]+(\d{1,2})[:.](\d{2}))?/.exec(t))){o.d=m[3]+'-'+p2(m[2])+'-'+p2(m[1]);if(m[4]!=null)o.t=p2(m[4])+':'+m[5];return o}
  if((m=/^(\d{1,2})[:.](\d{2})/.exec(t))){o.t=p2(m[1])+':'+m[2];return o}
  o.d=t;return o;
}
function numClean(v){
  if(v==null||v==='')return '';
  if(typeof v==='number')return String(v);
  var s=String(v).replace(/[^\d.,-]/g,'');
  if(s.indexOf(',')>=0&&s.indexOf('.')>=0)s=s.replace(/\./g,'').replace(',','.');else s=s.replace(',','.');
  return s;
}
function parseSpeedWorkbook(buf){
  var wb=XLSX.read(buf,{type:'array'});   // tanpa cellDates: tanggal/jam dibaca sebagai angka serial agar akurat
  var ws=wb.Sheets['Speedtest']||wb.Sheets[wb.SheetNames.filter(function(n){return n!=='Petunjuk'&&n!=='Daftar'})[0]]||wb.Sheets[wb.SheetNames[0]];
  var arr=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true,blankrows:false});
  if(!arr.length)throw new Error('File kosong.');
  var head=arr[0].map(function(h){return String(h).trim().toLowerCase().replace(/[\s_*]+/g,'')});
  var idx={};
  Object.keys(SPD_ALIAS).forEach(function(c){idx[c]=-1;SPD_ALIAS[c].some(function(a){var i=head.indexOf(a);if(i>=0){idx[c]=i;return true}})});
  var need=['Area','AreaDetail','Koneksi','Download','Upload'],miss=need.filter(function(c){return idx[c]<0});
  if(idx.Timestamp<0&&idx.Tanggal<0)miss.unshift('Tanggal (atau Timestamp)');
  if(miss.length)throw new Error('Kolom tidak ditemukan: '+miss.join(', ')+'. Gunakan template yang disediakan (baris 1 berisi nama kolom).');
  var out=[];
  for(var i=1;i<arr.length;i++){
    var r=arr[i],g=function(c){return idx[c]<0?'':r[idx[c]]},o={_baris:i+1};
    var ts=xlDT(g('Timestamp')),dd=xlDT(g('Tanggal')),jj=xlDT(g('Jam'));
    var d=dd.d||ts.d,t=jj.t||dd.t||ts.t||'00:00';
    ['Area','AreaHidro','AreaLantai','AreaDetail','Koneksi','TipeWifi','Catatan'].forEach(function(c){o[c]=cellText(g(c))});
    o.Download=numClean(g('Download'));o.Upload=numClean(g('Upload'));o.Ping=numClean(g('Ping'));
    o.Waktu=d?d+' '+t:'';
    var any=o.Area||o.AreaDetail||o.Koneksi||o.Download||o.Upload||o.Waktu;
    if(any)out.push(o);
  }
  return out;
}
function exportSpeed(rows){
  if(!rows.length){toast('Tidak ada data untuk diekspor');return}
  var head=['Tanggal','Jam','Area','AreaLantai','AreaDetail','Koneksi','TipeWifi','Download','Upload','Latency','Catatan','Bukti (berkas)','Pencatat'];
  var data=[head].concat(rows.map(function(r){var w=String(r.Waktu||'').split(' ');
    return [w[0]||'',w[1]||'',r.Area||'',r.AreaLantai||'',r.AreaDetail||'',r.Koneksi||'',r.TipeWifi||'',r.Download===''||r.Download==null?'':Number(r.Download),r.Upload===''||r.Upload==null?'':Number(r.Upload),r.Ping===''||r.Ping==null?'':Number(r.Ping),r.Catatan||'',parseBukti(r.Bukti).length,r.Pencatat||'']}));
  var ws=XLSX.utils.aoa_to_sheet(data);
  ws['!cols']=[13,8,30,14,28,10,14,11,11,10,36,13,16].map(function(w){return {wch:w}});
  var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Speedtest');
  var out=XLSX.write(wb,{bookType:'xlsx',type:'array'});
  saveBlob(new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'Speedtest-'+today()+'.xlsx');
  toast(rows.length+' baris diekspor');
}
var KEG_IMP={title:'Impor Kegiatan dari Excel',hint:'1. Unduh template, isi datanya (jenis kegiatan lewat dropdown), simpan sebagai .xlsx.<br>2. Pilih file di bawah. Hasil diperiksa dulu sebelum disimpan. Bukti ditambahkan terpisah lewat Ubah.',tpl:downloadKegTemplate,parse:parseKegWorkbook,fn:'importKegiatan',tab:'Kegiatan',unit:'kegiatan'};
var SPD_IMP={title:'Impor Speedtest dari Excel',hint:'1. Unduh template dan isi datanya, atau pakai langsung file Form_Responses / hasil Ekspor Excel.<br>2. Pilih file di bawah. Hasil diperiksa dulu sebelum disimpan. Bukti ditambahkan terpisah lewat Ubah.',tpl:downloadSpeedTemplate,parse:parseSpeedWorkbook,fn:'importSpeedtest',tab:'Speedtest',unit:'pengujian'};
function openKegImport(){openRowImport(KEG_IMP)}
function openSpeedImport(){openRowImport(SPD_IMP)}
function openRowImport(cfg){
  var st={rows:[]};
  $('box').innerHTML='<h2>'+cfg.title+'</h2><p class="who" style="margin-top:0">'+cfg.hint+'</p>'+
    '<div class="bar"><button type="button" class="btn ghost" id="ktpl">Unduh template</button></div>'+
    '<div class="f"><label>File Excel (.xlsx / .xls / .csv), maks. 1000 baris</label><input type="file" id="kfil" accept=".xlsx,.xls,.csv"></div>'+
    '<div id="kres"></div><div class="acts"><button type="button" class="btn ghost" id="cl">Tutup</button><button type="button" class="btn" id="kgo" disabled>Impor</button></div>';
  $('modal').classList.add('on');$('cl').onclick=closeForm;$('ktpl').onclick=cfg.tpl;
  $('kfil').onchange=function(){
    var f=this.files[0];if(!f)return;
    $('kres').innerHTML='<div class="empty">Membaca file…</div>';$('kgo').disabled=true;
    var rd=new FileReader();
    rd.onload=function(){
      try{
        var rows=cfg.parse(new Uint8Array(rd.result));
        if(!rows.length)throw new Error('Tidak ada baris data. Isi mulai baris 2.');
        if(rows.length>1000)throw new Error('Terlalu banyak baris ('+rows.length+'). Maksimal 1000 per impor.');
        st.rows=rows;
        api(cfg.fn,rows,true).then(function(r){showRowPreview(r,cfg.unit)}).catch(function(e){$('kres').innerHTML='<div class="alert bad">'+esc(e&&e.message?e.message:e)+'</div>'});
      }catch(e){$('kres').innerHTML='<div class="alert bad">'+esc(e.message)+'</div>'}
    };
    rd.onerror=function(){$('kres').innerHTML='<div class="alert bad">File tidak dapat dibaca.</div>'};
    rd.readAsArrayBuffer(f);
  };
  $('kgo').onclick=function(){
    var b=this;b.disabled=true;b.textContent='Menyimpan…';
    api(cfg.fn,st.rows,false).then(function(r){
      closeForm();toast(r.ditambah+' '+cfg.unit+' ditambahkan'+(r.dilewati.length?', '+r.dilewati.length+' dilewati':''));renderList(cfg.tab);
    }).catch(function(e){b.disabled=false;b.textContent='Impor';fail(e)});
  };
}
function showRowPreview(r,unit){
  var h='<div class="alert" style="border-color:var(--ok)"><b>'+r.siap+'</b> baris siap diimpor'+(r.dilewati.length?', <b>'+r.dilewati.length+'</b> akan dilewati.':'.')+'</div>';
  if(r.dilewati.length){
    h+='<div class="tw" style="max-height:200px;overflow:auto"><table><tr><th>Baris</th><th>Data</th><th>Alasan</th></tr>'+
      r.dilewati.slice(0,200).map(function(x){return '<tr><td>'+esc(x.baris)+'</td><td>'+esc(x.nama)+'</td><td style="white-space:normal">'+esc(x.alasan)+'</td></tr>'}).join('')+'</table></div>';
    if(r.dilewati.length>200)h+='<p class="who">…dan '+(r.dilewati.length-200)+' lainnya.</p>';
  }
  $('kres').innerHTML=h;
  var g=$('kgo');g.disabled=!r.siap;g.textContent=r.siap?'Impor '+r.siap+' '+unit:'Tidak ada yang bisa diimpor';
}

function bindKfFiles(){
    $('fil').onchange=function(){
      var list=Array.prototype.slice.call(this.files),msg=[];
      list.forEach(function(f){
        if(!BK_EXT.test(f.name))return msg.push(f.name+': jenis berkas tidak diizinkan');
        if(f.size>BK_MAX*1.5)return msg.push(f.name+': terlalu besar ('+fsize(f.size)+')');
        if(KF.existing.length+KF.files.length>=BK_FILES)return msg.push(f.name+': melebihi batas '+BK_FILES+' berkas');
        if(KF.files.some(function(x){return x.name===f.name&&x.size===f.size}))return;
        KF.files.push(f);
      });
      this.value='';drawKF();
      $('ferr').innerHTML=msg.length?'<div class="alert bad">'+msg.map(esc).join('<br>')+'</div>':'';
    };
}
/* ---------- Speedtest ---------- */
function nowHM(){var d=new Date(),p=function(n){return ('0'+n).slice(-2)};return p(d.getHours())+':'+p(d.getMinutes())}
function fnum(v){return String(v).replace('.',',')}
function uploadKfFiles(rid,btn){
  var files=KF.files.slice(),errs=[],i=0;
  function next(){
    if(i>=files.length)return Promise.resolve(errs);
    var f=files[i++];btn.textContent='Mengunggah '+i+'/'+files.length+'…';
    return prepFile(f).then(function(p){return api('uploadBukti',rid,p.name,p.b64,KF.ent)})
      .catch(function(er){errs.push(f.name+': '+(er&&er.message?er.message:er))}).then(next);
  }
  return next();
}
function dlist(id,vals){return '<datalist id="'+id+'">'+vals.map(function(v){return '<option value="'+esc(v)+'">'}).join('')+'</datalist>'}
var WIFI_TIPE=['UGM-Hotspot','UGM-Secure','UGM-Guest','Eduroam'];
function openSpeedForm(id){
  var rec=id?((S.data.Speedtest||[]).filter(function(r){return String(r.ID)===String(id)})[0]||{}):{};
  var ro=!canEdit('Speedtest'),dis=ro?' disabled':'';
  KF={ent:'Speedtest',id:id||'',files:[],existing:parseBukti(rec.Bukti)};
  var uniq=function(k,extra){var o={};(extra||[]).forEach(function(x){o[x]=1});(S.data.Speedtest||[]).forEach(function(r){if(r[k])o[r[k]]=1});return Object.keys(o).sort()};
  var w=String(rec.Waktu||'').split(' ');
  var inp=function(k,label,req,list,ph){return '<div class="f"><label>'+label+(req?' *':'')+'</label><input name="'+k+'" list="dl_'+k+'" maxlength="150"'+(req?' required':'')+' value="'+esc(rec[k]||'')+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+dis+' autocomplete="off">'+dlist('dl_'+k,list)+'</div>'};
  var num=function(k,label,req){return '<div class="f" style="flex:1;min-width:110px"><label>'+label+(req?' *':'')+'</label><input name="'+k+'" type="number" min="0" step="0.01" inputmode="decimal"'+(req?' required':'')+' value="'+esc(rec[k]||'')+'"'+dis+'></div>'};
  var h='<h2>'+(id?(ro?'Detail speedtest':'Ubah speedtest'):'Input hasil speedtest')+'</h2><form id="frm">'+
    '<div style="display:flex;gap:8px"><div class="f" style="flex:1"><label>Tanggal *</label><input name="Tanggal" type="date" required value="'+esc(w[0]||today())+'"'+dis+'></div>'+
    '<div class="f" style="flex:1"><label>Jam *</label><input name="Jam" type="time" required value="'+esc(w[1]||nowHM())+'"'+dis+'></div></div>'+
    inp('Area','Area',true,uniq('Area',['GEDUNG UTAMA']),'Contoh: GEDUNG UTAMA')+
    inp('AreaLantai','Area lantai',false,uniq('AreaLantai',['Lantai 1','Lantai 2','Lantai 3','Lantai 4']),'Contoh: Lantai 2')+
    inp('AreaDetail','Area detail',true,uniq('AreaDetail'),'Contoh: Ruang Server')+
    '<div class="f"><label>Koneksi *</label><select name="Koneksi" required'+dis+'><option value="">— Pilih —</option>'+['WIFI','KABEL'].map(function(o){return '<option'+(o===rec.Koneksi?' selected':'')+'>'+o+'</option>'}).join('')+'</select></div>'+
    '<div class="f" id="twrap" style="display:'+(rec.Koneksi==='WIFI'?'block':'none')+'"><label>Type koneksi WiFi *</label><select name="TipeWifi"'+dis+'><option value="">— Pilih jaringan WiFi —</option>'+WIFI_TIPE.map(function(o){return '<option'+(o===rec.TipeWifi?' selected':'')+'>'+o+'</option>'}).join('')+'</select></div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap">'+num('Download','Download (Mbps)',true)+num('Upload','Upload (Mbps)',true)+num('Ping','Latency (ms)',false)+'</div>'+
    '<div class="f"><label>Catatan</label><textarea name="Catatan" rows="2" maxlength="500"'+dis+'>'+esc(rec.Catatan||'')+'</textarea></div>';
  if(ro&&KF.existing.length)h+='<div class="f"><label>Bukti</label><div id="exf"></div></div>';
  if(!ro)h+='<div class="f"><label>Bukti (opsional) — screenshot hasil speedtest atau dokumen</label><div id="exf"></div><div id="nwf"></div>'+
    '<input type="file" id="fil" multiple accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt">'+
    '<div class="hint">Maks. '+BK_FILES+' berkas, 8 MB per berkas. Foto dikecilkan otomatis.</div></div>';
  h+='<div id="ferr"></div><div class="acts">';
  if(id&&!ro)h+='<button type="button" class="btn danger" id="del">Hapus</button>';
  h+='<button type="button" class="btn ghost" id="cl">'+(ro?'Tutup':'Batal')+'</button>';
  if(!ro)h+='<button type="submit" class="btn">Simpan</button>';
  h+='</div></form>';
  $('box').innerHTML=h;$('modal').classList.add('on');$('cl').onclick=closeForm;
  $('frm').elements.Koneksi.onchange=function(){$('twrap').style.display=this.value==='WIFI'?'block':'none'};
  if(ro&&KF.existing.length)drawKF();
  if(!ro){drawKF();bindKfFiles()}
  if($('del'))$('del').onclick=function(){
    if(!confirm('Hapus data speedtest ini beserta berkas buktinya?'))return;
    api('deleteRecord','Speedtest',id).then(function(){closeForm();toast('Dihapus');refresh('Speedtest')}).catch(fail);
  };
  $('frm').onsubmit=function(e){
    e.preventDefault();
    var el=$('frm').elements,o={ID:id||'',Waktu:el.Tanggal.value+' '+el.Jam.value};
    ['Area','AreaLantai','AreaDetail','Koneksi','Download','Upload','Ping','Catatan'].forEach(function(k){o[k]=el[k].value});
    o.TipeWifi=o.Koneksi==='WIFI'?el.TipeWifi.value:'';
    if(o.Koneksi==='WIFI'&&!o.TipeWifi){$('ferr').innerHTML='<div class="alert bad">Pilih type koneksi WiFi (UGM-Hotspot, UGM-Secure, UGM-Guest, atau Eduroam).</div>';return}
    var btn=$('frm').querySelector('[type=submit]');btn.disabled=true;btn.textContent='Menyimpan…';$('ferr').innerHTML='';
    api('saveRecord','Speedtest',o).then(function(newId){
      var rid=id||newId;
      return uploadKfFiles(rid,btn).then(function(errs){
        closeForm();refresh('Speedtest');
        toast(errs.length?'Tersimpan, tetapi ada berkas gagal: '+errs.join('; '):'Tersimpan');
      });
    }).catch(function(er){btn.disabled=false;btn.textContent='Simpan';fail(er)});
  };
}

/* ---------- Ringkasan speedtest ---------- */
function renderSpd(){
  killCharts();
  S.spd=S.spd||{month:'__auto',area:'',kon:''};
  $('main').innerHTML='<div class="empty">Memuat ringkasan…</div>';
  api('getSpeedtestReport',S.spd.month,S.spd.area,S.spd.kon).then(drawSpd).catch(fail);
}
function bandCss(c,a){return c}
function drawSpd(d){
  if(S.tab!=='SpeedLap')return;
  killCharts();
  S.spd.month=d.month;
  var periode=d.month?(function(){var p=d.month.split('-');return BLN[Number(p[1])-1]+' '+p[0]})():'Semua periode';
  var f=function(x){return String(Math.round((Number(x)||0)*100)/100).replace('.',',')};
  var h='<div class="bar"><select id="sm"><option value="">Semua periode</option>'+d.bulan.map(function(m){var p=m.split('-');return '<option value="'+m+'"'+(m===d.month?' selected':'')+'>'+BLN[Number(p[1])-1]+' '+p[0]+'</option>'}).join('')+'</select>'+
    '<select id="sa"><option value="">Semua area</option>'+d.areas.map(function(a){return '<option'+(a===d.area?' selected':'')+'>'+esc(a)+'</option>'}).join('')+'</select>'+
    '<select id="sk"><option value="">Semua koneksi</option><option'+(d.kon==='WIFI'?' selected':'')+'>WIFI</option><option'+(d.kon==='KABEL'?' selected':'')+'>KABEL</option></select>'+
    '<button class="btn" id="spdf">Ekspor PDF</button></div>';
  if(!d.n){$('main').innerHTML=h+'<div class="card"><div class="empty">Belum ada hasil speedtest pada periode / filter ini.</div></div>';bindSpd();return}
  var bi=0;for(var i=0;i<d.bands.length;i++){if(d.dl.med>=[100,50,20,0][i]){bi=i;break}}
  var bm=d.bands[bi];
  var delta=d.deltaPct==null?'-':(d.deltaPct>=0?'+':'')+d.deltaPct+'%';
  h+='<div class="card" style="background:linear-gradient(135deg,var(--pri),#2f6db5);color:#fff;border:0"><div style="font-size:12px;opacity:.85;letter-spacing:.06em">RINGKASAN HASIL SPEEDTEST JARINGAN</div>'+
    '<div style="font-size:20px;font-weight:700;margin:2px 0">'+esc(periode)+'</div><div style="font-size:13px;opacity:.9">'+esc(d.area||'Semua area')+' · '+esc(d.kon||'Semua koneksi')+' · '+d.n+' pengujian di '+d.areaCount+' area / '+d.ruangCount+' ruang</div></div>';
  h+='<div class="grid">'+kpi(f(d.dl.avg),'Rata-rata download (Mbps)')+
    '<div class="kpi"><b style="color:'+bm.c+'">'+f(d.dl.med)+'</b><span>Median download · '+esc(bm.k)+'</span></div>'+
    kpi(f(d.ul.avg),'Rata-rata upload (Mbps)')+kpi(f(d.dl.max),'Download tertinggi')+kpi(f(d.dl.min),'Download terendah')+
    kpi(d.ping.n?f(d.ping.avg)+' ms':'-','Rata-rata latency')+
    '<div class="kpi"><b style="color:'+(d.bands[3].n?'var(--bad)':'var(--ok)')+'">'+d.bands[3].n+'</b><span>Pengujian lemah (&lt;20 Mbps)</span></div>'+kpi(delta,'Download vs bulan lalu')+'</div>';
  var ins=[];
  var w=d.perKon.filter(function(x){return x.k==='WIFI'})[0],k=d.perKon.filter(function(x){return x.k==='KABEL'})[0];
  ins.push('Rata-rata download <b>'+f(d.dl.avg)+' Mbps</b> (median '+f(d.dl.med)+'), upload <b>'+f(d.ul.avg)+' Mbps</b> (median '+f(d.ul.med)+'). Median lebih mewakili kondisi umum karena koneksi kabel sangat cepat memengaruhi rata-rata.');
  if(w&&k&&w.dlMed>0)ins.push('KABEL (median '+f(k.dlMed)+' Mbps) sekitar <b>'+f(Math.round(k.dlMed/w.dlMed*10)/10)+'x</b> lebih cepat dari WIFI (median '+f(w.dlMed)+' Mbps).');
  var wn=(d.perWifi||[]).filter(function(x){return x.k!=='(belum diisi)'});
  if(wn.length>1)ins.push('Jaringan WiFi tercepat: <b>'+esc(wn[0].k)+'</b> (median '+f(wn[0].dlMed)+' Mbps); terendah: <b>'+esc(wn[wn.length-1].k)+'</b> (median '+f(wn[wn.length-1].dlMed)+' Mbps).');
  var lem=d.bands[3];
  ins.push(lem.n?'<b>'+lem.n+'</b> pengujian ('+f(lem.pct)+'%) berkategori <b>Lemah</b> dan perlu ditindaklanjuti — lihat daftar “Perlu perhatian”.':'Tidak ada pengujian berkategori Lemah.');
  if(d.perArea.length>1){var a0=d.perArea[0],z0=d.perArea[d.perArea.length-1];ins.push('Median download tertinggi: <b>'+esc(a0.area)+'</b> ('+f(a0.dlMed)+' Mbps); terendah: <b>'+esc(z0.area)+'</b> ('+f(z0.dlMed)+' Mbps).')}
  if(d.deltaPct!=null)ins.push('Dibanding bulan sebelumnya, rata-rata download '+(d.deltaPct>=0?'naik ':'turun ')+Math.abs(d.deltaPct)+'%.');
  h+='<div class="card"><h3>Ringkasan</h3><ul class="ins" style="margin:0;padding-left:18px">'+ins.map(function(x){return '<li>'+x+'</li>'}).join('')+'</ul></div>';
  h+='<div class="two"><div class="card"><h3>Distribusi kualitas (download)</h3><canvas id="sp1"></canvas>'+
    '<div class="chips" style="margin-top:10px">'+d.bands.map(function(b){return '<span style="font-size:12px"><span style="color:'+b.c+'">■</span> <b>'+esc(b.k)+'</b> '+esc(b.ket)+' · '+b.n+'</span>'}).join('')+'</div></div>'+
    '<div class="card"><h3>WIFI vs KABEL (median, Mbps)</h3><canvas id="sp2"></canvas></div></div>';
  if(d.perWifi&&d.perWifi.length)h+='<div class="card"><h3>Per jaringan WiFi (median, Mbps)</h3><div class="cv" style="height:'+(d.perWifi.length*44+60)+'px"><canvas id="sp5"></canvas></div></div>';
  h+='<div class="card"><h3>Kecepatan per area (median, Mbps)</h3><div class="cv" style="height:'+(d.perArea.length*44+60)+'px"><canvas id="sp3"></canvas></div></div>';
  if(d.matrix.cols.length){
    h+='<div class="card tw"><h3>Peta kecepatan area × lantai (rata-rata download, Mbps)</h3><table><tr><th>Area</th>'+d.matrix.cols.map(function(c){return '<th style="text-align:center">'+esc(c==='-'?'Tanpa lantai':c)+'</th>'}).join('')+'</tr>'+
      d.matrix.rows.map(function(r){return '<tr><td>'+esc(r.area)+'</td>'+r.cells.map(function(c){return c?'<td style="text-align:center;background:'+c.c+';color:#fff;font-weight:600" title="'+c.n+' pengujian">'+f(c.avg)+'</td>':'<td style="text-align:center;color:var(--mute)">-</td>'}).join('')+'</tr>'}).join('')+'</table>'+
      '<div class="hint">Warna mengikuti kategori kualitas. Arahkan kursor ke sel untuk melihat jumlah pengujian.</div></div>';
  }
  h+='<div class="card"><h3>Tren bulanan</h3><canvas id="sp4"></canvas></div>';
  var rk=function(list){return list.map(function(t){return '<div class="fl"><span style="width:8px;height:34px;border-radius:4px;background:'+t.bandC+';flex:none"></span><span class="n" style="white-space:normal"><b>'+esc(t.AreaDetail)+'</b><br><small>'+esc(t.Area)+(t.AreaLantai?', '+esc(t.AreaLantai):'')+' · '+esc(t.Koneksi)+' · '+esc(t.Waktu)+'</small></span><span style="text-align:right"><b style="color:'+t.bandC+'">'+f(t.Download)+'</b><br><small>UL '+f(t.Upload)+'</small></span></div>'}).join('')};
  h+='<div class="two"><div class="card"><h3>5 pengujian tercepat</h3>'+rk(d.terbaik)+'</div><div class="card"><h3>Perlu perhatian (download terendah)</h3>'+rk(d.terendah.slice(0,5))+'</div></div>';
  h+='<div class="card tw"><h3>Rekapitulasi per area</h3><table><tr><th>Area</th><th style="text-align:right">Uji</th><th style="text-align:right">DL median</th><th style="text-align:right">DL rata-rata</th><th style="text-align:right">UL median</th><th>Kategori</th><th style="text-align:right">Lemah</th></tr>'+
    d.perArea.map(function(a){return '<tr><td>'+esc(a.area)+'</td><td style="text-align:right">'+a.n+'</td><td style="text-align:right"><b>'+f(a.dlMed)+'</b></td><td style="text-align:right">'+f(a.dlAvg)+'</td><td style="text-align:right">'+f(a.ulMed)+'</td><td style="color:'+a.bandC+'"><b>'+esc(d.bands[a.band].k)+'</b></td><td style="text-align:right">'+a.lemah+'</td></tr>'}).join('')+'</table></div>';
  $('main').innerHTML=h;bindSpd();
  var ink=css('--mute'),line=css('--line'),c1=css('--pri2'),c2=css('--ok');
  S.charts.push(new Chart($('sp1'),{type:'doughnut',data:{labels:d.bands.map(function(b){return b.k}),datasets:[{data:d.bands.map(function(b){return b.n}),backgroundColor:d.bands.map(function(b){return b.c}),borderWidth:0}]},options:{responsive:true,cutout:'62%',plugins:{legend:{display:false}}}}));
  S.charts.push(new Chart($('sp2'),{type:'bar',data:{labels:d.perKon.map(function(x){return x.k+' ('+x.n+')'}),datasets:[{label:'Download',data:d.perKon.map(function(x){return x.dlMed}),backgroundColor:c1,borderRadius:4},{label:'Upload',data:d.perKon.map(function(x){return x.ulMed}),backgroundColor:c2,borderRadius:4}]},options:{responsive:true,plugins:{legend:{labels:{color:ink}}},scales:{x:{ticks:{color:ink},grid:{color:line}},y:{beginAtZero:true,ticks:{color:ink},grid:{color:line}}}}}));
  if($('sp5'))S.charts.push(new Chart($('sp5'),{type:'bar',data:{labels:d.perWifi.map(function(x){return x.k+' ('+x.n+(x.latAvg!=null?' · '+f(x.latAvg)+' ms':'')+')'}),datasets:[{label:'Download',data:d.perWifi.map(function(x){return x.dlMed}),backgroundColor:c1,borderRadius:4},{label:'Upload',data:d.perWifi.map(function(x){return x.ulMed}),backgroundColor:c2,borderRadius:4}]},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:ink}}},scales:{x:{beginAtZero:true,ticks:{color:ink},grid:{color:line}},y:{ticks:{color:ink},grid:{display:false}}}}}));
  S.charts.push(new Chart($('sp3'),{type:'bar',data:{labels:d.perArea.map(function(a){return a.area+' ('+a.n+')'}),datasets:[{label:'Download',data:d.perArea.map(function(a){return a.dlMed}),backgroundColor:d.perArea.map(function(a){return a.bandC}),borderRadius:4},{label:'Upload',data:d.perArea.map(function(a){return a.ulMed}),backgroundColor:'rgba(154,166,184,.7)',borderRadius:4}]},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:ink}}},scales:{x:{beginAtZero:true,ticks:{color:ink},grid:{color:line}},y:{ticks:{color:ink},grid:{display:false}}}}}));
  S.charts.push(new Chart($('sp4'),{data:{labels:d.trend.labels,datasets:[
    {type:'bar',label:'Jumlah pengujian',data:d.trend.n,backgroundColor:'rgba(47,109,181,.35)',borderRadius:4,yAxisID:'y1'},
    {type:'line',label:'Rata-rata download',data:d.trend.dlAvg,borderColor:c1,backgroundColor:c1,spanGaps:true,yAxisID:'y'},
    {type:'line',label:'Rata-rata upload',data:d.trend.ulAvg,borderColor:c2,backgroundColor:c2,spanGaps:true,yAxisID:'y'}]},
    options:{responsive:true,plugins:{legend:{labels:{color:ink}}},scales:{x:{ticks:{color:ink},grid:{color:line}},y:{beginAtZero:true,title:{display:true,text:'Mbps',color:ink},ticks:{color:ink},grid:{color:line}},y1:{position:'right',beginAtZero:true,ticks:{color:ink,precision:0},grid:{drawOnChartArea:false}}}}}));
}
function bindSpd(){
  var ch=function(id,key){$(id).onchange=function(){S.spd[key]=this.value;renderSpd()}};
  ch('sm','month');ch('sa','area');ch('sk','kon');
  $('spdf').onclick=function(){
    var b=this;b.disabled=true;b.textContent='Membuat PDF…';
    api('exportSpeedtestPdf',S.spd.month,S.spd.area,S.spd.kon).then(function(r){dlB64(r);toast('PDF diunduh')}).catch(fail).then(function(){b.disabled=false;b.textContent='Ekspor PDF'});
  };
}

/* ---------- Laporan kegiatan bulanan ---------- */
function renderLap(){
  killCharts();
  S.lap=S.lap||{month:S.month,who:''};
  $('main').innerHTML='<div class="empty">Memuat laporan…</div>';
  api('getKegiatanReport',S.lap.month,S.lap.who).then(drawLap).catch(fail);
}
var DOWN=['Sen','Sel','Rab','Kam','Jum','Sab','Min'],BLN=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
function tglId(s){var p=String(s||'').split('-');return p.length===3?p[2]+'/'+p[1]+'/'+p[0]:s}
function drawLap(d){
  if(S.tab!=='Laporan')return;
  killCharts();
  var pm=d.month.split('-'),periode=BLN[Number(pm[1])-1]+' '+pm[0];
  var h='<div class="bar"><input type="month" id="lm" value="'+esc(d.month)+'"><select id="lw"><option value="">Semua pegawai</option>'+
    d.pencatat.map(function(n){return '<option'+(n===d.who?' selected':'')+'>'+esc(n)+'</option>'}).join('')+'</select><button class="btn" id="lpdf">Ekspor PDF</button></div>';
  if(!d.n){
    $('main').innerHTML=h+'<div class="card"><div class="empty">Belum ada kegiatan tercatat untuk '+esc(periode)+'.</div></div>';bindLap();return;
  }
  var pctHK=d.hariKerja?Math.round(d.hariKerjaTercatat/d.hariKerja*100):0,pctBk=Math.round(d.denganBukti/d.n*100);
  var delta=d.deltaPct==null?'-':(d.deltaPct>=0?'+':'')+d.deltaPct+'%';
  h+='<div class="card" style="background:var(--pri);color:#fff;border:0"><div style="font-size:12px;opacity:.8;letter-spacing:.06em">LAPORAN BULANAN KEGIATAN HARIAN</div><div style="font-size:20px;font-weight:700;margin:2px 0">'+esc(d.who||'Pengelola Sistem & Jaringan')+'</div><div style="font-size:13px;opacity:.9">Periode '+esc(periode)+' · Departemen Teknik Sipil dan Lingkungan FT UGM</div></div>';
  h+='<div class="grid">'+kpi(d.n,'Total kegiatan')+kpi(jam(d.menit),'Total durasi')+kpi(d.hariAktif+' hari','Hari aktif')+
    kpi(pctHK+'%','Hari kerja terisi ('+d.hariKerjaTercatat+'/'+d.hariKerja+')')+kpi(fmtMin(d.rataPerHariAktif),'Rata-rata / hari aktif')+
    kpi(d.denganBukti+'/'+d.n,'Kegiatan berbukti ('+pctBk+'%)')+kpi(delta,'Durasi vs bulan lalu')+'</div>';
  var top=d.perJenis[0],ins=[];
  ins.push('Total <b>'+d.n+'</b> kegiatan selama <b>'+esc(fmtMin(d.menit))+'</b> pada <b>'+d.hariAktif+'</b> hari aktif; '+d.hariKerjaTercatat+' dari '+d.hariKerja+' hari kerja ('+pctHK+'%) terisi. <span class="who">(Libur nasional belum diperhitungkan.)</span>');
  ins.push('Porsi waktu terbesar: <b>'+esc(top.singkat)+'</b> — '+jam(top.menit)+' ('+String(top.pct).replace('.',',')+'%). '+d.perJenis.length+' dari '+d.jenisTotal+' jenis kegiatan tercakup.');
  if(d.hariTersibuk)ins.push('Hari tersibuk: <b>'+tglId(d.hariTersibuk.tanggal)+'</b> ('+esc(fmtMin(d.hariTersibuk.menit))+').');
  if(d.deltaPct!=null)ins.push('Dibanding bulan lalu, total durasi '+(d.deltaPct>=0?'naik ':'turun ')+Math.abs(d.deltaPct)+'% ('+jam(d.prevMenit)+' → '+jam(d.menit)+').');
  h+='<div class="card"><h3>Ringkasan</h3><ul class="ins" style="margin:0;padding-left:18px">'+ins.map(function(x){return '<li>'+x+'</li>'}).join('')+'</ul></div>';
  var nJ=d.perJenis.length;
  h+='<div class="two"><div class="card"><h3>Waktu per jenis kegiatan (jam)</h3><div class="cv" style="height:'+(nJ*30+50)+'px"><canvas id="k1"></canvas></div></div>'+
     '<div class="card"><h3>Komposisi waktu</h3><canvas id="k2"></canvas></div></div>';
  h+='<div class="card"><h3>Intensitas harian (kalender)</h3><div class="hm">'+DOWN.map(function(x){return '<div class="hd">'+x+'</div>'}).join('');
  var day=1-d.firstDow,total=d.nMinggu*7;
  for(var i=0;i<total;i++,day++){
    if(day<1||day>d.dim){h+='<div style="background:none"></div>';continue}
    var m=d.hari[day-1],r=d.maxHari?m/d.maxHari:0,lv=!m?0:r<=.25?1:r<=.5?2:r<=.75?3:4;
    var bg=['var(--bg)','rgba(47,109,181,.2)','rgba(47,109,181,.42)','rgba(47,109,181,.7)','rgba(31,95,168,.95)'][lv];
    h+='<div style="background:'+bg+';color:'+(lv>=3?'#fff':'var(--ink)')+'" title="'+esc(d.hariN[day-1]+' kegiatan')+'"><b>'+day+'</b>'+(m?jam(m):'&nbsp;')+'</div>';
  }
  h+='</div><div class="hint">Warna makin pekat = durasi makin panjang.</div></div>';
  h+='<div class="two"><div class="card"><h3>Beban per minggu (jam)</h3><canvas id="k3"></canvas></div><div class="card"><h3>Pola per hari dalam seminggu (jam)</h3><canvas id="k4"></canvas></div></div>';
  h+='<div class="card"><h3>Tren 6 bulan</h3><canvas id="k5"></canvas></div>';
  h+='<div class="card tw"><h3>Rekapitulasi per jenis kegiatan</h3><table><tr><th>Jenis kegiatan</th><th style="text-align:right">Jumlah</th><th style="text-align:right">Total durasi</th><th style="text-align:right">%</th><th style="text-align:right">Rata-rata</th></tr>'+
    d.perJenis.map(function(o){return '<tr><td style="white-space:normal">'+esc(o.nama)+'</td><td style="text-align:right">'+o.n+'</td><td style="text-align:right">'+esc(fmtMin(o.menit))+'</td><td style="text-align:right">'+String(o.pct).replace('.',',')+'%</td><td style="text-align:right">'+esc(fmtMin(o.avg))+'</td></tr>'}).join('')+
    '<tr><td><b>TOTAL</b></td><td style="text-align:right"><b>'+d.n+'</b></td><td style="text-align:right"><b>'+esc(fmtMin(d.menit))+'</b></td><td style="text-align:right"><b>100%</b></td><td style="text-align:right"><b>'+esc(fmtMin(d.rataPerKegiatan))+'</b></td></tr></table></div>';
  h+='<div class="card tw"><h3>Rincian logbook</h3><table><tr><th>No</th><th>Tanggal</th><th>Kegiatan</th><th>Detail / lokasi</th><th style="text-align:right">Durasi</th><th>Bukti</th></tr>'+
    d.rows.map(function(r,i){return '<tr><td>'+(i+1)+'</td><td>'+tglId(r.Tanggal)+'</td><td>'+esc(r.Singkat)+'</td><td style="white-space:normal;min-width:220px">'+esc(r.Detail)+'</td><td style="text-align:right">'+esc(fmtMin(r.DurasiMenit))+'</td><td>'+(r.nBukti?'📎 '+r.nBukti:'-')+'</td></tr>'}).join('')+'</table></div>';
  $('main').innerHTML=h;bindLap();
  var ink=css('--mute'),line=css('--line'),c1=css('--pri2'),c2=css('--ok'),c3=css('--warn'),c4=css('--bad');
  var jm=function(m){return Math.round(m/6)/10};
  var xy={x:{ticks:{color:ink},grid:{color:line}},y:{beginAtZero:true,ticks:{color:ink},grid:{color:line}}};
  S.charts.push(new Chart($('k1'),{type:'bar',data:{labels:d.perJenis.map(function(o){return o.singkat}),datasets:[{label:'Jam',data:d.perJenis.map(function(o){return jm(o.menit)}),backgroundColor:c1,borderRadius:4}]},
    options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{beginAtZero:true,ticks:{color:ink},grid:{color:line}},y:{ticks:{color:ink},grid:{display:false}}}}}));
  var pal=[c1,c2,c3,c4,'#8e6bbf','#3aa6b9','#e67e22','#999'],sl=d.perJenis.slice(0,7),rest=d.perJenis.slice(7).reduce(function(a,o){return a+o.menit},0);
  var dl=sl.map(function(o){return o.singkat}),dv=sl.map(function(o){return jm(o.menit)});
  if(rest){dl.push('Lainnya');dv.push(jm(rest))}
  S.charts.push(new Chart($('k2'),{type:'doughnut',data:{labels:dl,datasets:[{data:dv,backgroundColor:pal,borderWidth:0}]},options:{responsive:true,plugins:{legend:{position:'right',labels:{color:ink,boxWidth:12}}}}}));
  S.charts.push(new Chart($('k3'),{type:'bar',data:{labels:d.minggu.map(function(w){return w.label+' ('+w.dari+'-'+w.sampai+')'}),datasets:[{label:'Jam',data:d.minggu.map(function(w){return jm(w.menit)}),backgroundColor:c1,borderRadius:4}]},options:{responsive:true,plugins:{legend:{display:false}},scales:xy}}));
  S.charts.push(new Chart($('k4'),{type:'bar',data:{labels:DOWN,datasets:[{label:'Jam',data:d.dow.map(function(w){return jm(w.menit)}),backgroundColor:d.dow.map(function(w,i){return i>=5?c3:c2}),borderRadius:4}]},options:{responsive:true,plugins:{legend:{display:false}},scales:xy}}));
  S.charts.push(new Chart($('k5'),{data:{labels:d.trend.labels,datasets:[
    {type:'bar',label:'Durasi (jam)',data:d.trend.menit.map(jm),backgroundColor:d.trend.labels.map(function(l){return l===d.month?c1:'rgba(47,109,181,.4)'}),borderRadius:4,yAxisID:'y'},
    {type:'line',label:'Jumlah kegiatan',data:d.trend.n,borderColor:c3,backgroundColor:c3,yAxisID:'y1'}]},
    options:{responsive:true,plugins:{legend:{labels:{color:ink}}},scales:{x:xy.x,y:xy.y,y1:{position:'right',beginAtZero:true,ticks:{color:ink,precision:0},grid:{drawOnChartArea:false}}}}}));
}
function bindLap(){
  $('lm').onchange=function(){if(this.value){S.lap.month=this.value;renderLap()}};
  $('lw').onchange=function(){S.lap.who=this.value;renderLap()};
  $('lpdf').onclick=function(){
    var b=this;b.disabled=true;b.textContent='Membuat PDF…';
    api('exportKegiatanPdf',S.lap.month,S.lap.who).then(function(r){dlB64(r);toast('PDF diunduh')}).catch(fail).then(function(){b.disabled=false;b.textContent='Ekspor PDF'});
  };
}

/* ---------- Form ---------- */
// Saran jenis kegiatan berdasarkan kategori tugas (bisa diganti pada form)
var TGS_JENIS={
  'Jaringan':'Menangani Aduan / Troubleshooting Jaringan',
  'Wi-Fi':'Menangani Aduan / Troubleshooting Jaringan',
  'Server':'Melakukan Instal Server, Migrasi, Maintenance Server',
  'Akun/Email':'Memberikan pendampingan dan layanan konsultasi kepada pengguna maupun rekan kerja (dalam dan luar unit kerja) dalam memanfaatkan layanan sistem informasi',
  'Perangkat':'Perbaikan Perangkat komputer / Device User / SARPRAS',
  'Website/Aplikasi':'Mengelola Website DTSL',
  'Lainnya':'Melakukan tugas lain yang relevan yang diberikan oleh Pimpinan'
};
function openForm(name,id){
  if(name==='Kegiatan')return openKegForm(id);
  if(name==='Speedtest')return openSpeedForm(id);
  var sc=SCHEMA[name],rec={};
  if(id){rec=(S.data[name]||[]).filter(function(r){return String(r.ID)===String(id)})[0]||{}}
  var ro=!canEdit(name);
  var h='<h2>'+(id?(ro?'Detail ':'Ubah ')+sc.label:'Tambah '+sc.label)+'</h2><form id="frm">';
  sc.fields.forEach(function(f){
    if(f.t==='nvr'){h+=nvrFieldHtml(rec,ro,f);return}
    var v=rec[f.k];
    if(v==null||v===''){v=id?'':(f.def==='today'?today():(f.def||''))}
    h+='<div class="f"><label>'+esc(f.l||f.k)+(f.req?' *':'')+'</label>';
    var dis=ro?' disabled':'';
    var fo=typeof f.o==='function'?f.o():f.o;
    if(f.t==='sel')h+='<select name="'+f.k+'"'+dis+'>'+['']. concat(fo, (v&&fo.indexOf(v)<0)?[v]:[]).map(function(o){return '<option'+(o===v?' selected':'')+'>'+esc(o)+'</option>'}).join('')+'</select>';
    else if(f.t==='area')h+='<textarea name="'+f.k+'" rows="3"'+dis+'>'+esc(v)+'</textarea>';
    else h+='<input name="'+f.k+'" type="'+({date:'date',dt:'datetime-local',num:'number'}[f.t]||'text')+'" value="'+esc(v)+'"'+(f.req?' required':'')+dis+'>';
    if(f.h)h+='<div class="hint">'+esc(f.h)+'</div>';
    h+='</div>';
  });
  if(name==='Aset'&&id&&isTipe(rec.Tipe,'nvr'))h+=nvrCctvHtml(id);
  h+='<div class="acts">';
  if(id&&!ro&&isAdmin())h+='<button type="button" class="btn danger" id="del">Hapus</button>';
  h+='<button type="button" class="btn ghost" id="cl">'+(ro?'Tutup':'Batal')+'</button>';
  if(!ro)h+='<button type="submit" class="btn">Simpan</button>';
  h+='</div></form>';
  $('box').innerHTML=h;$('modal').classList.add('on');
  $('cl').onclick=closeForm;
  if(name==='Aset'&&$('nvrf')){$('frm').elements.Tipe.addEventListener('change',function(){$('nvrf').style.display=isTipe(this.value,'cctv')?'block':'none'})}
  if(name==='Tugas'&&!ro){
    var el0=$('frm').elements,prevK=el0.Kategori.value;
    el0.Kategori.onchange=function(){
      var cur=el0.JenisKegiatan.value;
      if(!cur||cur===TGS_JENIS[prevK])el0.JenisKegiatan.value=TGS_JENIS[this.value]||'';
      prevK=this.value;
    };
  }
  if($('del'))$('del').onclick=function(){
    if(!confirm('Hapus data ini?'))return;
    api('deleteRecord',name,id).then(function(){closeForm();toast('Dihapus');refresh(name)}).catch(fail);
  };
  $('frm').onsubmit=function(e){
    e.preventDefault();
    var o={ID:id||''};
    sc.fields.forEach(function(f){
      if(f.t==='nvr'){o[f.k]=isTipe(o.Tipe,'cctv')?Array.prototype.map.call(document.querySelectorAll('#nvrbox .nvrcb:checked'),function(c){return c.value}).join(','):'';return}
      o[f.k]=$('frm').elements[f.k].value});
    if(name==='Tugas'&&o.Status==='Selesai'&&(!id||rec.Status!=='Selesai')&&(!o.JenisKegiatan||!o.DurasiMenit)){toast('Untuk menyelesaikan tugas, pilih jenis kegiatan dan isi durasi pengerjaan (menit) agar masuk ke Kegiatan Harian.');return}
    var btn=$('frm').querySelector('[type=submit]');btn.disabled=true;
    api('saveRecord',name,o).then(function(){closeForm();toast('Tersimpan');refresh(name)}).catch(function(e){btn.disabled=false;fail(e)});
  };
}
function closeForm(){$('modal').classList.remove('on')}
$('modal').onclick=function(e){if(e.target===this)closeForm()};
