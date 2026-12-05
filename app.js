const $ = (id) => document.getElementById(id);

const cars = window.GT500CarEntries;

// Fuji driving-data reference (qualitative only; not GT500 telemetry).

const fujiDrivingDataReference = {"title":"富士スピードウェイの走行データを見てみるという話","author":"TOMO","publishedAt":"2025-11-28","url":"https://note.com/rosy_owl2770/n/n87dbf327f7b9","method":"DigSpice GPSロガーによる個人走行データの比較。記事によるとスロットル開度・ブレーキ踏力は取得できず、簡易G計測が可能。","conditions":"11/26の走行と3/1の自己ベストを比較。今回の走行は途中から小雨、気温条件は良好。タイヤは3月が200R、今回が280R。","caveat":"個人走行の比較であり、走行日・天候・タイヤ条件が異なる。GT500の性能値、固定ブレーキングポイント、ラップタイム目標には転用せず、定性的な走り方のヒントとして扱う。","lessons":[["第1コーナー","自己ベスト側はブレーキをより奥まで残し、最低速度も高い。クリッピングポイントを外すと最低速度に影響するとの分析。","エイペックス精度と進入速度のバランスを重視する。遅いブレーキだけを正解にしない。"],["コカ・コーラコーナー〜100R","今回の走行はコカ・コーラで進入・旋回速度が高かった一方、100Rでは自己ベスト側がより長くアクセルを維持。記事でもタイヤ要因かドライバー要因かは断定していない。","一つのコーナーだけで評価せず、100Rまでの連続区間で安定性と加速を評価する。"],["ヘアピン","今回の走行は進入で遅れたものの立ち上がりが良く、進入時の約0.4秒差が出口では約0.26秒差まで縮小した。","進入速度だけでなく、向きを変えてからの立ち上がりと出口速度を評価する。"],["ダンロップコーナー","最初のクリッピングポイントを丁寧に取り、切り返し後をより直線的に立ち上がるラインが、13コーナーまでの区間に有利と分析。","複合コーナーでは前半の単独最速より、後半を直線的に抜けるラインを優先する。"],["13コーナー〜スープラコーナー","アプローチからエイペックスまでは速くても、その後の加速で自己ベスト側に差を付けられた。記事ではスローイン・ファストアウトと整理。","旋回中の速度だけでなく、エイペックス後の加速開始と次コーナーまでの速度維持を評価する。"],["最終コーナー","コーナー進入よりも脱出後のストレート区間が長いため、進入を抑えても立ち上がり速度を優先する考え方を示している。","ホームストレートに向けた出口速度とスリップストリーム機会を重視する。"],["セクター比較","第1セクターはほぼ同じ、第2セクターは今回が約0.3秒速く、第3セクターは自己ベストが約0.4秒速かった。","コーナー単体・セクター単体の評価と、ラップ全体の評価を分けて表示する。"],["全体の結論","記事の結論は「スローイン・ファストアウト」を徹底すること。","将来のAIライン設計や走行アドバイスでは、進入速度だけでなく出口速度と次の直線までを評価する。"]]};

const fujiVisualTelemetryReference = {"caption":"2019.4.19 86レース FSW FP 2'04\"66 谷口","summary":"距離目盛り付きコース図1枚と、全体・区間別の速度／縦G／横G／スロットル／ブレーキのグラフ5枚。","gameUse":"コースの距離位置とセクション別の速度変化を照合し、富士の攻略ガイドと将来のAIライン設計の定性的参考にする。","images":[{"title":"距離目盛り付きコース全体図","url":"https://cdn.snsimg.carview.co.jp/minkara/userstorage/000/074/946/422/541c2c26f8.jpg?ct=341c2632c8a8"},{"title":"全体・速度／加速度／操作量","url":"https://cdn.snsimg.carview.co.jp/minkara/userstorage/000/074/946/351/6dc85c1e65.jpg?ct=d3cdf54fd5ad"},{"title":"TGR〜コカ・コーラ（600〜1,600m）","distance":"600〜1,600m","url":"https://cdn.snsimg.carview.co.jp/minkara/userstorage/000/074/946/347/01f86ec584.jpg?ct=4256b5af4f82"},{"title":"100R〜ADVAN（1,400〜2,400m）","distance":"1,400〜2,400m","url":"https://cdn.snsimg.carview.co.jp/minkara/userstorage/000/074/946/348/cec6cedc0f.jpg?ct=4256b5af4f82"},{"title":"ダンロップ〜レクサス（2,400〜3,400m）","distance":"2,400〜3,400m","url":"https://cdn.snsimg.carview.co.jp/minkara/userstorage/000/074/946/349/014e967694.jpg?ct=d3cdf54fd5ad"},{"title":"パナソニック（3,400〜4,400m）","distance":"3,400〜4,400m","url":"https://cdn.snsimg.carview.co.jp/minkara/userstorage/000/074/946/350/1535e8fb69.jpg?ct=d3cdf54fd5ad"}],"sections":[{"name":"TGR〜コカ・コーラ","distance":"600〜1,600m","detail":"TGR付近で高速域から強く減速し、最低速度を経て加速。その後、コカ・コーラ付近にも減速と再加速がある。","gameUse":"第1コーナー進入とコカ・コーラ出口を含め、区間全体の速度推移で評価する。"},{"name":"100R〜ADVAN","distance":"1,400〜2,400m","detail":"100Rの旋回区間を経て、ADVAN進入で速度が落ち、コーナー後に加速へ移る。横Gの変化も同じ距離軸に表示されている。","gameUse":"長い旋回中の横Gを維持した後、ブレーキングで荷重を移し、ADVAN出口から再加速する流れを参考にする。"},{"name":"ダンロップ〜レクサス","distance":"2,400〜3,400m","detail":"ダンロップ、13コーナー、レクサス付近に複数の速度低下と再加速がある。","gameUse":"単一コーナーの最小速度だけでなく、連続する切り返しと次のコーナーへの速度のつながりを評価する。"},{"name":"パナソニック〜ホームストレート","distance":"3,400〜4,400m","detail":"パナソニック付近で速度が落ちた後、距離の進行に合わせてホームストレートで速度が上昇する。","gameUse":"最終コーナーの出口速度を重視し、立ち上がりから長い加速区間へつながる走行評価に使う。"}],"caveat":"画像に記された走行は86レースのデータでありGT500のテレメトリーではありません。画像グラフからの読取りなので生データのような精密数値やGT500用固定ブレーキングポイントとして扱わず、走行の傾向と距離位置の参考に限定します。"};

// Driver-view video reference supplied by the user. This is visual/cockpit guidance only, not GT500 performance telemetry.
const fujiDriverViewReference = {
  title: '【カマタクTV】ラリードライバーが富士スピードウェイを走ったら!!',
  recording: 'ユーザー提供の画面録画（約141.7秒）。録画開始時に元動画プレイヤーは約2:39 / 4:59を表示。',
  observations: [
    ['コックピット視点', '右ハンドル車の運転席後方寄りから前方を撮影。ステアリング、ドライバーのヘルメットと腕、ダッシュボード、シフトレバー、フロントガラス越しのコースが見える。', '視点の高さ・前後位置・視野角、ハンドルや手・ヘルメットの画面内配置を決める参考にする。'],
    ['操舵とコーナー進入', '連続フレームでステアリングの切り増し・保持・戻しと、前方路面・コース端の流れが確認できる。', 'コーナーに入るときの視線の先とカメラのヨー／ロール／ピッチを控えめに表現する。'],
    ['シフト操作', 'ドライバーがシフトレバー付近へ手を伸ばす場面が見える。', '車内の手や操作系の見せ方の参考に限定し、GT500の変速機構・シフト方式の根拠にはしない。'],
    ['コース脇の視覚情報', '路面端、縁石、ランオフ、ガードレール、フェンス、ピット・観客席などが車載視点から見える。', '3Dコース周辺の背景配置、視距離、縁石やガードレールとの距離感の検証に使う。'],
    ['速度制限の字幕', '映像中に「直線ではスピードリミッターが作動して180km/hしかでない」という字幕が表示される。', '映像内の車両・走行条件に関する表示として保存し、GT500の最高速度・加速性能には流用しない。']
  ],
  caveat: '映像は元動画の途中からの画面録画で、1周全体ではない。GPS座標、各フレームの距離位置、連続車速、ブレーキ踏力、スロットル開度、操舵角は取得できない。コーナー位置を断定せず、ドライバー視点の見え方と操作の視覚表現に限定して利用する。'
};

// Centerline sketches transcribed approximately from the three user-supplied track maps.
const tracks = [
  {id:'course-a',kicker:'TWIN RING MOTEGI',name:'ツインリンクもてぎ フルコース',desc:'提供資料のコース諸元を反映。走行ラインはコース図からの概略試作',length:'4,801.379m',lengthMeters:4801.379,specs:{title:'ツインリンクもてぎ コース諸元',displayRows:[['フルコース','4,801.379 m'],['西コース','1,490.361 m'],['東コース','3,422.115 m'],['最大直線長','762 m'],['幅員','12〜15 m'],['周回方向','時計回り'],['コーナー数','右8・左6'],['縦断勾配','4.916%〜4.650%'],['横断勾配','2%〜6%'],['最大高低差','30.4 m'],['標高','180 m']]},width:42,points:[[.24,.12],[.38,.09],[.46,.10],[.52,.20],[.59,.30],[.64,.31],[.68,.27],[.73,.29],[.75,.39],[.71,.49],[.79,.48],[.91,.31],[.95,.34],[.90,.42],[.76,.57],[.63,.72],[.55,.83],[.49,.72],[.45,.62],[.37,.63],[.31,.55],[.25,.39],[.20,.25],[.24,.12]]},
  {id:'course-b',kicker:'SUZUKA CIRCUIT',name:'鈴鹿サーキット フルコース',desc:'四輪5,807m・18コーナー。公式諸元を反映し、コース線形は概略レイアウト',length:'5,807m',lengthMeters:5807,specs:{title:'鈴鹿サーキット コース諸元',sourceLabel:'公式公開情報を参照',displayRows:[['四輪フルコース','5,807 m'],['二輪フルコース','5,821 m'],['東コース','2,243 m'],['西コース','3,475 m'],['周回方向','時計回り'],['幅員','10〜16 m（公式ガイド表記）'],['コーナー数','四輪18／二輪20'],['メインストレート','約800 m'],['最大高低差','52 m']],sections:[['ホームストレート〜1・2コーナー','ホームストレートからの強いブレーキングが勝負所。並走進入と立ち上がりの位置取りが重要。'],['S字コーナー','左右に切り返す連続コーナー。荷重移動を滑らかに保ち、リズムを崩さず走る必要がある。'],['逆バンク〜ダンロップ','旋回中のライン選択と、次の区間へ向けた速度維持がポイント。'],['デグナーカーブ','進入の判断と縁石の使い方が難しいテクニカル区間。'],['ヘアピン〜200R','低速コーナーで減速し、出口から次の高速区間へ加速する。'],['スプーンカーブ','複合コーナー。前半から後半へのライン取りと出口速度が西ストレートに影響する。'],['西ストレート〜130R','高速区間。130Rへの進入では車両の安定性とライン取りが重要。'],['カシオトライアングル（シケイン）','強い減速を伴う追い越し・ブレーキング勝負のポイント。'],['最終コーナー','ホームストレートへ向けた立ち上がり速度を重視する。']],note:'鈴鹿サーキット公式コースガイド、JAF、SUPER FORMULA公式情報を参照。幅員は資料により表記差があります。コース中心線の測量座標・各コーナー位置・標高プロファイルは未登録のため、表示中の線形は概略レイアウトです。'},width:38,points:[[.09,.46],[.11,.38],[.19,.35],[.27,.38],[.36,.40],[.42,.36],[.47,.42],[.49,.55],[.56,.58],[.61,.53],[.64,.35],[.64,.20],[.70,.11],[.76,.19],[.81,.29],[.88,.26],[.94,.16],[.96,.09],[.90,.08],[.82,.14],[.75,.11],[.69,.07],[.61,.17],[.58,.36],[.53,.48],[.48,.52],[.43,.61],[.47,.72],[.55,.75],[.60,.67],[.57,.59],[.48,.59],[.40,.53],[.31,.51],[.22,.55],[.14,.53]]},
  {id:'course-c',kicker:'FUJI SPEEDWAY',name:'富士スピードウェイ',desc:'1,475mのホームストレートと17コーナー。提供された施設全景図をもとにした概略レイアウト',length:'4,563m',lengthMeters:4563,specs:{title:'富士スピードウェイ コース諸元',displayRows:[['コース全長','4,563 m'],['ショートカット','4,526 m'],['全幅','15〜25 m'],['コーナー数','17（左6・右11）'],['直線数','8'],['最長直線','1,475 m'],['最大下り勾配','10.05%'],['最大上り勾配','8.88%']],sections:[['メインストレート','1,475mのホームストレート。パナソニックオートモーティブコーナーの立ち上がり速度が最高速に影響し、スリップストリームを使った追い越しの舞台になる。'],['TGRコーナー（第1コーナー）','最大のオーバーテイクポイント。複数台が並走して進入するブレーキング勝負とライン取りが見どころ。'],['第2コーナー','TGRコーナーのブレーキング後、急角度で下る10%勾配を右に回り込み、緩いコーナーを加速しながら抜ける。'],['コカ・コーラコーナー','出口が見づらく、アクセルを開けるタイミングが難しい。TGRコーナーからのバトルが続くこともある。'],['100R〜ADVANコーナー','100R出口まで横Gが続き、ADVANコーナーへのブレーキングで横Gの向きが変化する。下って上る難しい区間。'],['ADVANコーナー','フルブレーキングから300R・ダンロップの高速区間へつなぐ。短いブレーキングとロスの少ない立ち上がりが重要。'],['300R','少し上ってからダンロップコーナーへ下る複合コーナー。スムーズな加速がポイント。'],['ダンロップコーナー','コース内で標高が最も低い地点。シケイン形状を抜けると上りのテクニカルセクションが始まる。'],['第13コーナー〜GR Supraコーナー','高速区間とは異なり、アクセルコントロールとライン取りでタイムロスを抑える。'],['GR GTコーナー','複数の走行ラインがあり、ライン選択によってコースオフやタイムロスにつながる難しいコーナー。'],['パナソニックオートモーティブコーナー','出口速度が長いホームストレートの最高速に影響するため、速度を落とさない丁寧なライントレースが重要。']],drivingDataReference:fujiDrivingDataReference,visualTelemetryReference:fujiVisualTelemetryReference,driverViewReference:fujiDriverViewReference,note:'数値・コーナー説明はユーザー提供資料を転記。メインストレートの追い越し、各コーナーの勾配・走行特性を攻略メモとして登録。区間のGPS座標、正確な高低差プロファイル、各コーナーの実測位置は未提供のため未設定。'},width:44,points:[[.10,.28],[.12,.19],[.21,.16],[.31,.17],[.37,.19],[.40,.25],[.46,.25],[.50,.18],[.57,.14],[.68,.11],[.78,.12],[.86,.17],[.92,.28],[.93,.42],[.90,.59],[.86,.69],[.82,.64],[.84,.49],[.85,.35],[.82,.31],[.78,.38],[.75,.58],[.70,.69],[.63,.70],[.59,.61],[.58,.48],[.54,.46],[.51,.58],[.49,.73],[.44,.78],[.39,.71],[.37,.55],[.34,.43],[.29,.42],[.26,.55],[.21,.64],[.15,.62],[.11,.50],[.10,.28]]}
];

let selectedTrack = tracks[0];
let selectedCar = cars[0];
let mode = 'ai';
let socket = null;
let myPlayerId = null;
let room = null;
let isHost = false;
let peerStates = new Map();
let game = null;
let startingRace = false;
let raceStartupGeneration=0;
let raceSessionGeneration=0,raceRafId=0;
let paused = false;
function cancelRaceFrameSession(){
  raceSessionGeneration++;
  if(raceRafId)cancelAnimationFrame(raceRafId);
  raceRafId=0;
}
function scheduleRaceFrame(){
  if(!game||paused||raceRafId)return;
  const session=raceSessionGeneration;
  let scheduledId=0;
  scheduledId=requestAnimationFrame(now=>{
    // A delayed callback from an old session must not clear the ID of a newer
    // session's already-scheduled frame.
    if(raceRafId===scheduledId)raceRafId=0;
    if(session!==raceSessionGeneration||!game||paused)return;
    loop(now);
  });
  raceRafId=scheduledId;
}
let countdownTimer = 0;
window.GT500Cars = cars;
let touchInput = {left:false,right:false,gas:false,brake:false};

const GRAPHICS_QUALITY_KEY = 'gt500-graphics-quality';
const graphicsQualitySelect = $('graphics-quality');
const graphicsQualityDescriptions = {
  low: '軽量：描画解像度を大きく下げ、動作の軽さを優先します。',
  medium: '標準：描画解像度を抑え、画質と動作のバランスを取ります。',
  high: '高画質：従来と同じ標準の描画解像度です。',
  ultra: '最高画質：標準より高い解像度で描画します。端末によっては重くなります。'
};
function applyGraphicsQuality(value, persist = true) {
  const quality = Object.prototype.hasOwnProperty.call(graphicsQualityDescriptions, value) ? value : 'high';
  if (graphicsQualitySelect && graphicsQualitySelect.value !== quality) graphicsQualitySelect.value = quality;
  window.GT500Race3D?.setQuality?.(quality);
  const note = $('graphics-quality-note');
  if (note) note.textContent = '現在：' + graphicsQualityDescriptions[quality];
  if (persist) {
    try { localStorage.setItem(GRAPHICS_QUALITY_KEY, quality); } catch (error) {
      console.warn('画質設定を保存できませんでした:', error);
    }
  }
}
try {
  const savedQuality = localStorage.getItem(GRAPHICS_QUALITY_KEY);
  if (graphicsQualitySelect && savedQuality && Object.prototype.hasOwnProperty.call(graphicsQualityDescriptions, savedQuality)) {
    graphicsQualitySelect.value = savedQuality;
  }
} catch (error) {
  console.warn('保存済み画質設定を読み込めませんでした:', error);
}
graphicsQualitySelect?.addEventListener('change', () => applyGraphicsQuality(graphicsQualitySelect.value));
applyGraphicsQuality(graphicsQualitySelect?.value || 'high', false);

function syncSoundButton(){
  const button=$('sound-toggle'),audio=window.GT500Sound;
  if(!button)return;
  if(!audio?.available){button.textContent='音声非対応';button.disabled=true;return;}
  const isMuted=audio.isMuted();
  button.textContent=isMuted?'音声 ON':'音声 OFF';
  button.setAttribute('aria-pressed',String(!isMuted));
}
$('sound-toggle')?.addEventListener('click',async()=>{
  const audio=window.GT500Sound;
  if(!audio?.available)return;
  try{
    if(audio.isMuted())await audio.start();
    else audio.setMuted(true);
    syncSoundButton();
  }catch(error){
    console.warn('Audio could not be started:',error);
    $('race-note-message').textContent='音声を開始できませんでした。ブラウザの音量・サイト設定を確認してください。';
    syncSoundButton();
  }
});
syncSoundButton();

function trackCanvasPath(ctx, track, w, h, offsetX=0, offsetY=0, scale=1) {
  const pts = track.points.map(([x,y])=>[offsetX+x*w*scale,offsetY+y*h*scale]);
  ctx.beginPath(); pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); return pts;
}
function drawTrack(ctx, track, w, h, small=false) {
  if(!ctx||!track?.points?.length)return;
  ctx.save();
  ctx.clearRect(0,0,w,h);
  const ground=ctx.createLinearGradient(0,0,w,h);
  ground.addColorStop(0,'#b8c9ae');ground.addColorStop(.52,'#d8dfcf');ground.addColorStop(1,'#9fb39c');
  ctx.fillStyle=ground;ctx.fillRect(0,0,w,h);
  // Soft paddock / grass texture stays behind the circuit outline.
  for(let i=0;i<150;i++){
    const x=(i*83%997)/997*w,y=(i*137%991)/991*h;
    ctx.globalAlpha=.13+(i%4)*.035;
    ctx.fillStyle=i%3===0?'#536f55':'#eef0d9';
    ctx.beginPath();ctx.arc(x,y,1.5+(i%4)*.7,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=1;
  const pts=trackCanvasPath(ctx,track,w,h);
  if(pts.length<2){ctx.restore();return;}
  const path=()=>{ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));};
  const roadWidth=Math.min(24,Math.max(15,Number(track.width||36)*.55));
  ctx.lineCap='round';ctx.lineJoin='round';
  // Three clean strokes give the preview a readable kerb / asphalt / racing-line hierarchy.
  path();ctx.strokeStyle='rgba(25,39,43,.24)';ctx.lineWidth=roadWidth+15;ctx.stroke();
  path();ctx.strokeStyle='#f0eee2';ctx.lineWidth=roadWidth+9;ctx.stroke();
  path();ctx.strokeStyle='#38434a';ctx.lineWidth=roadWidth;ctx.stroke();
  path();ctx.strokeStyle='#59646a';ctx.lineWidth=Math.max(5,roadWidth-6);ctx.stroke();
  path();ctx.strokeStyle='rgba(235,239,229,.48)';ctx.lineWidth=1.2;ctx.setLineDash([5,9]);ctx.stroke();ctx.setLineDash([]);
  // Small red/white start-finish marker is anchored to the actual first segment.
  const [a,b]=pts,ang=Math.atan2(b[1]-a[1],b[0]-a[0]);
  ctx.save();ctx.translate(a[0]+Math.cos(ang)*9,a[1]+Math.sin(ang)*9);ctx.rotate(ang);
  const markerH=roadWidth*.9,cell= Math.max(2.2,markerH/6);
  for(let row=0;row<6;row++)for(let col=0;col<2;col++){
    ctx.fillStyle=(row+col)%2?'#e9ece8':'#202a30';
    ctx.fillRect(-cell+col*cell,-markerH/2+row*markerH/6,cell,markerH/6);
  }
  ctx.restore();
  // A restrained label makes the map instantly identifiable without obscuring the route.
  const label=(track.kicker||track.name||'CIRCUIT').toUpperCase();
  ctx.fillStyle='rgba(12,25,31,.68)';ctx.fillRect(10,9,Math.min(w-20,Math.max(90,label.length*6.2+18)),19);
  ctx.fillStyle='#f2f6ef';ctx.font='700 10px sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';
  ctx.fillText(label,18,18.5);
  ctx.restore();
}
function paintTrackPreviews(){
  document.querySelectorAll('.track-preview canvas').forEach(c=>{
    const t=tracks.find(x=>x.id===c.dataset.track);
    if(!t)return;
    try{
      const ctx=c.getContext('2d',{alpha:false});
      if(!ctx)throw new Error('2D preview context unavailable');
      c.setAttribute('aria-label',t.name+' コースレイアウト');
      drawTrack(ctx,t,c.width,c.height,true);
      c.dataset.previewState='ready';
    }catch(error){
      c.dataset.previewState='fallback';
      c.style.background='linear-gradient(135deg,#a9bca6,#d8dfcf)';
      console.warn('Track selection preview failed:',t.id,error);
    }
  });
}
function renderTrackSpecs(){
  const panel=$('track-spec-panel');
  const s=selectedTrack.specs;
  if(!s){panel.innerHTML='<div class="track-spec-empty">このコースの実測諸元は未登録です。コース長・幅・高低差の資料を追加すると、ここに反映できます。</div>';return;}
  const rows=s.displayRows||[];
  const sectionHtml=s.sections?.length?`<div class="track-section-heading"><span class="eyebrow">CORNER GUIDE</span><strong>コーナー・攻略ポイント</strong></div><div class="track-section-list">${s.sections.map(([name,description],i)=>`<article class="track-section-item"><span class="track-section-index">${String(i+1).padStart(2,'0')}</span><div><strong>${name}</strong><p>${description}</p></div></article>`).join('')}</div>`:'';
  const d=s.drivingDataReference;
  const drivingDataHtml=d?`<div class="track-section-heading"><span class="eyebrow">DRIVING DATA STUDY</span><strong>実走GPSデータからの走り方メモ</strong></div><div class="track-data-context"><p><strong>${d.title}</strong> — ${d.author}（${d.publishedAt}）</p><p>${d.method}</p><p>${d.conditions}</p></div><div class="track-section-list">${d.lessons.map(([name,observation,application],i)=>`<article class="track-section-item"><span class="track-section-index">${String(i+1).padStart(2,'0')}</span><div><strong>${name}</strong><p>${observation}</p><p class="track-data-application">ゲームへの反映：${application}</p></div></article>`).join('')}</div><p class="track-spec-note">注意：${d.caveat}</p><p class="track-spec-note"><a href="${d.url}" target="_blank" rel="noopener noreferrer">参考記事を開く：${d.title}</a></p>`:'';
  const v=s.visualTelemetryReference;
  const visualTelemetryHtml=v?`<div class="track-section-heading"><span class="eyebrow">TRACK MAP & TELEMETRY</span><strong>距離付きコース図・区間別走行グラフ</strong></div><div class="track-data-context"><p><strong>${v.caption}</strong></p><p>${v.summary}</p><p>ゲームへの用途：${v.gameUse}</p></div><div class="track-reference-gallery">${v.images.map(img=>`<a class="track-reference-card" href="${img.url}" target="_blank" rel="noopener noreferrer"><img src="${img.url}" alt="${img.title}" loading="lazy"><span>${img.title}</span>${img.distance?`<small>${img.distance}</small>`:''}</a>`).join('')}</div><div class="track-section-list">${v.sections.map((item,i)=>`<article class="track-section-item"><span class="track-section-index">${String(i+1).padStart(2,'0')}</span><div><strong>${item.name}（${item.distance}）</strong><p>${item.detail}</p><p class="track-data-application">ゲームへの活用：${item.gameUse}</p></div></article>`).join('')}</div><p class="track-spec-note">注意：${v.caveat}</p>`:'';
  const p=s.driverViewReference;
  const driverViewHtml=p?`<div class="track-section-heading"><span class="eyebrow">ONBOARD DRIVER VIEW</span><strong>ドライバー視点映像の観察メモ</strong></div><div class="track-data-context"><p><strong>${p.title}</strong></p><p>${p.recording}</p><p>ゲームへの用途：コックピット視点、操舵の見え方、コース脇の視覚情報の参考</p></div><div class="track-section-list">${p.observations.map(([name,detail,application],i)=>`<article class="track-section-item"><span class="track-section-index">${String(i+1).padStart(2,'0')}</span><div><strong>${name}</strong><p>${detail}</p><p class="track-data-application">ゲームへの活用：${application}</p></div></article>`).join('')}</div><p class="track-spec-note">注意：${p.caveat}</p>`:'';
  panel.innerHTML=`<div class="track-spec-heading"><div><span class="eyebrow">COURSE DATA</span><h3>${s.title||`${selectedTrack.name} コース諸元`}</h3></div><span class="track-spec-source">${s.sourceLabel||'提供資料の数値'}</span></div><div class="track-spec-grid">${rows.map(([label,value])=>`<div class="track-spec-item"><span>${label}</span><strong>${value}</strong></div>`).join('')}</div>${sectionHtml}${drivingDataHtml}${visualTelemetryHtml}${driverViewHtml}<p class="track-spec-note">${s.note||'※数値は提供資料を転記。現在のゲーム内コース線形は概略トレースで、実測座標・標高プロファイルを用いた精密再現ではありません。'}</p>`;
}
const COURSE_CACHE_TEST_DISABLED=(()=>{try{return new URLSearchParams(window.location.search).get('courseCache')==='off';}catch{return false;}})();
const RENDER_TEST_MODE=(()=>{try{const value=new URLSearchParams(window.location.search).get('renderTest');return value==='ai-livery-off'||value==='scenery-off'?value:'none';}catch{return 'none';}})();
let coursePreloadToken=0,coursePreloadIdleHandle=0,coursePreloadFallbackTimer=0;
let coursePreloadTask=null,coursePreloadTaskTrackId=null;
if(COURSE_CACHE_TEST_DISABLED){
  const status=$('course-cache-status');
  if(status)status.textContent='比較テスト：端末キャッシュOFF（自動先読み・IndexedDB読み書きを停止）。レース開始時にネットワークから取得します。';
}
function cancelScheduledCoursePreload(){
  coursePreloadToken++;
  if(coursePreloadIdleHandle&&typeof window.cancelIdleCallback==='function'){
    window.cancelIdleCallback(coursePreloadIdleHandle);coursePreloadIdleHandle=0;
  }
  if(coursePreloadFallbackTimer){clearTimeout(coursePreloadFallbackTimer);coursePreloadFallbackTimer=0;}
}
function scheduleSelectedCoursePreload(){
  if(COURSE_CACHE_TEST_DISABLED){
    const status=$('course-cache-status');
    if(status)status.textContent='比較テスト：端末キャッシュOFF（自動先読み・IndexedDB読み書きを停止）。レース開始時にネットワークから取得します。';
    return;
  }
  const token=++coursePreloadToken,trackId=selectedTrack.id;
  if(coursePreloadIdleHandle&&typeof window.cancelIdleCallback==='function'){
    window.cancelIdleCallback(coursePreloadIdleHandle);coursePreloadIdleHandle=0;
  }
  if(coursePreloadFallbackTimer){clearTimeout(coursePreloadFallbackTimer);coursePreloadFallbackTimer=0;}
  const run=()=>{
    coursePreloadIdleHandle=0;coursePreloadFallbackTimer=0;
    if(token!==coursePreloadToken||selectedTrack.id!==trackId||game||startingRace||coursePreloadTask||document.hidden
      ||$('setup-screen')?.classList.contains('hidden'))return;
    preloadSelectedCourse(trackId,token);
  };
  if(typeof window.requestIdleCallback==='function')
    coursePreloadIdleHandle=window.requestIdleCallback(run,{timeout:1600});
  else coursePreloadFallbackTimer=setTimeout(run,350);
}
async function preloadSelectedCourse(trackId=selectedTrack.id,token=coursePreloadToken){
  const status=$('course-cache-status'),engine=window.GT500Race3D;
  if(!status||!engine?.preloadCourseData||token!==coursePreloadToken||trackId!==selectedTrack.id||game||startingRace)return;
  const track=tracks.find(item=>item.id===trackId);
  if(!track)return;
  status.textContent=track.name+' の端末キャッシュを確認しています…';
  let preloadTask=null;
  try{
    preloadTask=engine.preloadCourseData(trackId,message=>{
      if(token===coursePreloadToken&&selectedTrack.id===trackId&&!game&&!startingRace)status.textContent=message;
    });
    coursePreloadTask=preloadTask;coursePreloadTaskTrackId=trackId;
    const result=await preloadTask;
    if(token===coursePreloadToken&&selectedTrack.id===trackId&&!game){
      status.textContent=result.meshCached&&result.pathCached
        ?track.name+'：コースデータを端末に保存済みです。GPU展開はレース開始時に行います。'
        :'端末保存が利用できないため、レース開始時に通常読み込みします。';
    }
  }catch(error){
    if(token===coursePreloadToken&&selectedTrack.id===trackId&&!game&&!startingRace)
      status.textContent='先読みは保留しました。レース開始時に通常読み込みします（'+(error?.message||String(error))+'）';
  }finally{
    if(coursePreloadTask===preloadTask){coursePreloadTask=null;coursePreloadTaskTrackId=null;}
    if(selectedTrack.id!==trackId&&!game&&!startingRace)scheduleSelectedCoursePreload();
  }
}
function renderTracks(){
  $('track-grid').innerHTML=tracks.map((t,i)=>`<button class="track-card ${t.id===selectedTrack.id?'selected':''}" data-track="${t.id}"><span class="select-mark">✓</span><span class="track-preview"><canvas width="500" height="220" data-track="${t.id}"></canvas></span><span class="track-card-body"><span class="track-number">${t.kicker} / ${String(i+1).padStart(2,'0')}</span><strong class="track-title">${t.name}</strong><span class="track-desc">${t.desc}</span></span></button>`).join('');
  document.querySelectorAll('.track-card').forEach(el=>el.addEventListener('click',()=>{
    selectedTrack=tracks.find(t=>t.id===el.dataset.track);renderTracks();
    if(room&&isHost)send({type:'player:profile',name:playerName(),carId:selectedCar.id});
    scheduleSelectedCoursePreload();
  }));
  paintTrackPreviews();
  renderTrackSpecs();
}
function carSelectionSvg(car){
  const id=String(car.id||car.no).replace(/[^a-z0-9_-]/gi,'');
  const body=escapeHtml(car.color||'#d5dce0'),accent=escapeHtml(car.accent||'#e84b42');
  const secondary=escapeHtml(car.secondary||'#17212b'),tertiary=escapeHtml(car.tertiary||'#f0eee8');
  const logo=escapeHtml(car.logo||car.team||'GT500'),sponsor=escapeHtml(car.sponsor||'RACING');
  const maker=String(car.manufacturer||'').toLowerCase();
  const roof=maker==='honda'
    ?'M132 66 L156 44 Q171 34 192 37 L245 42 Q265 44 282 63 Z'
    :maker==='nissan'
      ?'M141 65 L162 45 Q176 38 196 40 L247 43 Q265 45 280 62 Z'
      :'M145 65 L166 46 Q179 39 198 41 L247 44 Q264 46 278 62 Z';
  return `<svg class="car-art-svg" viewBox="0 0 420 140" role="img" aria-label="No.${escapeHtml(car.no)} ${escapeHtml(car.name)} のGT500マシン" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="paint-${id}" x1="0" y1="0" x2=".15" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".42" stop-color="${body}"/><stop offset="1" stop-color="${secondary}"/></linearGradient>
      <linearGradient id="glass-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a9d5e3" stop-opacity=".84"/><stop offset=".5" stop-color="#172b3b"/><stop offset="1" stop-color="#07111b"/></linearGradient>
    </defs>
    <ellipse cx="218" cy="119" rx="174" ry="9" fill="#02070b" opacity=".46"/>
    <path d="M350 63 L398 59 L402 67 L354 72 Z" fill="#090f15"/>
    <path d="M361 58 L410 57 L410 62 L358 66 Z" fill="${accent}"/>
    <path d="M359 70 L410 68 L407 73 L358 76 Z" fill="#080e14"/>
    <g fill="#080d12" stroke="#778894" stroke-width="2">
      <ellipse cx="111" cy="103" rx="24" ry="19"/><ellipse cx="321" cy="103" rx="24" ry="19"/>
    </g>
    <g fill="#9eabb2" stroke="#27343d" stroke-width="3">
      <circle cx="111" cy="103" r="10"/><circle cx="321" cy="103" r="10"/>
    </g>
    <g stroke="#48565e" stroke-width="2">
      <path d="M111 94V112 M102 103H120 M104 96L118 110 M118 96L104 110"/>
      <path d="M321 94V112 M312 103H330 M314 96L328 110 M328 96L314 110"/>
    </g>
    <path d="M26 91 L39 78 Q46 72 75 70 L111 65 L138 49 Q151 39 181 39 L247 41 Q275 42 297 55 L323 62 L365 70 L393 84 L401 95 L396 101 L353 101 C347 79 315 75 302 101 L145 101 C137 79 105 75 92 101 L42 100 Q29 99 26 91Z" fill="url(#paint-${id})" stroke="#d5e0e5" stroke-opacity=".68" stroke-width="1.4"/>
    <path d="M30 87 L77 76 L112 71 L142 72 L116 87 L60 94 L34 96 Z" fill="${accent}"/>
    <path d="M139 72 L291 70 L352 82 L382 91 L347 94 L290 84 L144 86 Z" fill="${accent}" opacity=".9"/>
    <path d="M151 86 L282 84 L338 94 L300 97 L145 97 Z" fill="${secondary}" opacity=".86"/>
    <path d="M40 81 L105 69 L127 72 L83 84 L43 91 Z" fill="${tertiary}" opacity=".9"/>
    <path d="${roof}" fill="url(#glass-${id})" stroke="#c5d8df" stroke-opacity=".55" stroke-width="1.4"/>
    <path d="M180 40 L179 63 L169 65 L168 46 Z" fill="${accent}" opacity=".82"/>
    <path d="M247 43 L263 47 L278 63 L259 63 Z" fill="${secondary}" opacity=".8"/>
    <path d="M145 68 L281 67" stroke="#f5f7f3" stroke-opacity=".5" stroke-width="1.5"/>
    <path d="M34 94 L22 99 L14 99 L17 104 L57 105 L64 101 Z" fill="#111820"/>
    <path d="M22 101 L65 103" stroke="${accent}" stroke-width="2.5"/>
    <path d="M389 84 L405 89 L411 95 L404 98 L386 94 Z" fill="${secondary}"/>
    <path d="M393 87 L406 91" stroke="#f7eeee" stroke-width="2.5"/>
    <path d="M70 92 L88 91 M286 92 L299 91" stroke="#d8e2e5" stroke-opacity=".75" stroke-width="1.3"/>
    <text x="204" y="82" fill="${tertiary}" font-size="8" font-family="Arial,sans-serif" font-weight="900" text-anchor="middle" letter-spacing=".8">${logo}</text>
    <text x="228" y="93" fill="#f8f8f4" font-size="5.5" font-family="Arial,sans-serif" font-weight="800" text-anchor="middle" letter-spacing=".6">${sponsor}</text>
    <path d="M51 76 L88 69" stroke="#fff" stroke-opacity=".72" stroke-width="2"/>
    <path d="M324 67 L354 73" stroke="#fff" stroke-opacity=".45" stroke-width="1.5"/>
  </svg>`;
}
function renderCars(){
  $('car-grid').innerHTML=cars.map(c=>`<button class="car-card ${c.id===selectedCar.id?'selected':''}" data-car="${escapeHtml(c.id)}" style="--car-color:${escapeHtml(c.color)}"><span class="car-art">${carSelectionSvg(c)}<span class="car-number">${escapeHtml(c.no)}</span><span class="car-maker">${escapeHtml(c.manufacturer.toUpperCase())}</span></span><strong class="car-name">${escapeHtml(c.name)}</strong><span class="car-team">${escapeHtml(c.team)}</span><span class="car-drivers">${escapeHtml(c.drivers)}</span><span class="car-spec">${escapeHtml(c.tire)} · ${escapeHtml(c.model)}</span></button>`).join('');
  document.querySelectorAll('.car-card').forEach(el=>el.addEventListener('click',()=>{selectedCar=cars.find(c=>c.id===el.dataset.car);renderCars();$('selected-car-label').textContent=`選択中：No.${selectedCar.no} ${selectedCar.name}`;window.GT500Race3D?.startShowroom(selectedCar);if(room)send({type:'player:profile',name:playerName(),carId:selectedCar.id});}));
  const exportButton=$('export-car-glb');
  if(exportButton&&!exportButton.dataset.bound){exportButton.dataset.bound='1';exportButton.addEventListener('click',()=>{const note=$('export-car-note');try{const result=window.GT500Race3D?.exportCarGLB?.(selectedCar);if(!result)throw new Error('3Dエクスポーターを初期化できません');if(note)note.textContent=`No.${selectedCar.no} のGLBを書き出しました（${result.vertexCount.toLocaleString()}頂点）`;}catch(error){if(note)note.textContent='書き出しに失敗しました：'+(error?.message||error);console.error(error);}});}
}
function setMode(next){
  mode=next;
  $('ai-mode-card').classList.toggle('selected',mode==='ai');
  $('timeattack-mode-card').classList.toggle('selected',mode==='timeattack');
  $('online-mode-card').classList.toggle('selected',mode==='online');
  $('online-panel').classList.toggle('hidden',mode!=='online');
  const notes={
    ai:'AI対戦：選択した車両で14台のAIに挑戦します。',
    timeattack:'タイムアタック：ライバル車なしの単独走行。自己ベスト、セクター記録、クリーンラップを更新しよう。',
    online:'オンライン対戦：ルーム接続後、ホストがレースを開始します。'
  };
  $('launch-note').textContent=notes[mode]||notes.ai;
  $('ai-level').disabled=mode==='timeattack';
  $('launch-race').disabled=mode==='online'&&(!room||!isHost);
}
$('ai-mode-card').addEventListener('click',()=>setMode('ai'));
$('timeattack-mode-card').addEventListener('click',()=>setMode('timeattack'));
$('online-mode-card').addEventListener('click',()=>{setMode('online');connectSocket();});
function playerName(){return $('player-name').value.trim()||'Player';}
function setConnection(text,live=false){$('connection-label').textContent=text;document.querySelector('.status-dot').classList.toggle('live',live);$('socket-badge').textContent=live?'接続済み':'未接続';$('socket-badge').classList.toggle('connected',live);}
function lobbyNotice(message){const node=$('lobby-notice');if(node)node.textContent=message||'';}
let pendingLobbyActionSocket=null;
function connectSocket(){
  if(socket&&(socket.readyState===WebSocket.OPEN||socket.readyState===WebSocket.CONNECTING))return;
  const protocol=location.protocol==='https:'?'wss:':'ws:';
  const url=(location.protocol==='file:')?'ws://localhost:8080':`${protocol}//${location.host}`;
  let connectionSocket;
  try{connectionSocket=new WebSocket(url);socket=connectionSocket;}
  catch(e){setConnection('オンラインサーバーに接続できません');lobbyNotice('サーバーに接続できません。公開済みサーバー、またはローカルでNode.jsサーバーを起動してください。');return;}
  const isActiveSocket=()=>socket===connectionSocket;
  connectionSocket.addEventListener('open',()=>{
    if(!isActiveSocket())return;
    setConnection('オンラインサーバー接続中',true);
    lobbyNotice('接続しました。ルームを作成するか、招待コードを入力してください。');
  });
  connectionSocket.addEventListener('message',event=>{
    if(!isActiveSocket())return;
    let m;try{m=JSON.parse(event.data)}catch{return;}
    try{handleServerMessage(m);}
    catch(error){
      console.warn('Online message was ignored after a state validation error:',error);
      lobbyNotice('オンライン通信の一部を読み取れませんでした。接続を維持して再同期します。');
    }
  });
  connectionSocket.addEventListener('close',()=>{
    if(!isActiveSocket())return;
    socket=null;pendingLobbyActionSocket=null;
    setConnection('オンライン未接続');
    lobbyNotice('サーバーとの接続が切れました。オンラインルームに再接続してください。');
    room=null;isHost=false;peerStates.clear();renderLobby();setMode(mode);
  });
  connectionSocket.addEventListener('error',()=>{
    if(!isActiveSocket())return;
    setConnection('接続エラー');
    lobbyNotice('オンライン接続に失敗しました。サーバーURLと公開状態を確認してください。');
  });
}
function runWhenSocketOpen(action){
  const target=socket;
  if(!target)return false;
  if(target.readyState===WebSocket.OPEN){action();return true;}
  if(target.readyState!==WebSocket.CONNECTING)return false;
  if(pendingLobbyActionSocket===target){
    lobbyNotice('接続中です。先に実行した操作が完了してから続けてください。');
    return false;
  }
  pendingLobbyActionSocket=target;
  const release=()=>{if(pendingLobbyActionSocket===target)pendingLobbyActionSocket=null;};
  target.addEventListener('open',()=>{
    if(pendingLobbyActionSocket!==target)return;
    release();
    if(socket===target&&target.readyState===WebSocket.OPEN)action();
  },{once:true});
  target.addEventListener('close',release,{once:true});
  return true;
}
function send(payload){
  if(socket?.readyState!==WebSocket.OPEN)return false;
  try{
    socket.send(JSON.stringify(payload));
    return true;
  }catch(error){
    console.warn('Online packet was skipped because the connection changed state:',error);
    return false;
  }
}
function handleServerMessage(m){
  if(m.type==='connected'){myPlayerId=m.playerId;return;}
  if(m.type==='error'){lobbyNotice(m.message);return;}
  if(m.type==='room:created'||m.type==='room:joined'){room=m.room;isHost=!!m.host||room?.hostId===myPlayerId;setMode('online');renderLobby();lobbyNotice(m.type==='room:created'?'ルームを作成しました。招待コードを友達に共有してください。':'ルームに参加しました。ホストの開始を待っています。');return;}
  if(m.type==='room:update'){room=m.room;isHost=room?.hostId===myPlayerId||room?.players?.some(p=>p.id===myPlayerId&&p.isHost);renderLobby();return;}
  if(m.type==='room:left'){room=null;isHost=false;renderLobby();lobbyNotice('ルームから退出しました。');setMode(mode);return;}
  if(m.type==='player:state'){
    const state=m.state;
    if(!state||typeof state.id!=='string'||state.id===myPlayerId)return;
    const hasUsableNumber=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value));
    const hasProgress=hasUsableNumber(state.progress);
    const hasWorldPosition=hasUsableNumber(state.x)&&hasUsableNumber(state.z);
    if(!hasProgress&&!hasWorldPosition)return;
    const received=performance.now();
    const previous=peerStates.get(state.id);
    // Keep packets even while this client is still loading the 3D course.
    // Interpolate only across closely spaced packets; after a load/resume gap,
    // snap to the fresh authoritative pose instead of blending from an old race pose.
    const canInterpolate=previous&&received-(previous.received||0)<500;
    const renderPrev=canInterpolate?{
      x:previous.x,z:previous.z,progress:previous.progress,
      headingWorld:previous.headingWorld,heading:previous.heading,lane:previous.lane
    }:null;
    peerStates.set(state.id,{
      ...state,received,renderPrev,
      renderPrevReceived:canInterpolate?previous.received:received
    });
    return;
  }
  if(m.type==='player:left'){peerStates.delete(m.playerId);return;}
  if(m.type==='race:started'){
    room=m.room;renderLobby();
    if(m.restart){
      if(startingRace||game)endRace(null);
      peerStates.clear();
      lastBroadcast=0;
    }
    if(!game&&!startingRace)startRace(true);
    return;
  }
  if(m.type==='race:finish'){
    const peerId=m.playerId;
    if(typeof peerId!=='string'||peerId===myPlayerId)return;
    const previous=peerStates.get(peerId)||{};
    const roomPlayer=room?.players?.find(p=>p.id===peerId);
    const result=m.result&&typeof m.result==='object'?m.result:{};
    const hasFinishTime=result.time!==null&&result.time!==undefined&&result.time!=='';
    const hasFinishLap=result.lap!==null&&result.lap!==undefined&&result.lap!=='';
    const finishTime=hasFinishTime?Number(result.time):NaN;
    const finishLap=hasFinishLap?Number(result.lap):NaN;
    const received=performance.now();
    peerStates.set(peerId,{
      ...previous,id:peerId,
      name:m.player?.name||roomPlayer?.name||previous.name||'ONLINE',
      carId:m.player?.carId||roomPlayer?.carId||previous.carId||cars[0]?.id,
      progress:Number.isFinite(previous.progress)?previous.progress:0,
      lap:Number.isFinite(finishLap)?finishLap:Math.max(Number(previous.lap)||1,(game?.laps||5)+1),
      finished:true,
      finishTime:Number.isFinite(finishTime)?finishTime:previous.finishTime,
      received,renderPrev:null,renderPrevReceived:received
    });
    return;
  }
}
function renderLobby(){
  const online=!!room,players=Array.isArray(room?.players)?room.players:[];
  const racing=room?.status==='racing';
  const me=players.find(p=>p.id===myPlayerId);
  const readyCount=players.filter(p=>p.ready===true).length;
  const allReady=players.length>0&&readyCount===players.length;
  const readyButton=$('ready-online');
  $('leave-room').disabled=!online;
  readyButton.disabled=!online||racing;
  readyButton.textContent=me?.ready?'準備完了済み ✓（解除）':'準備完了';
  readyButton.setAttribute('aria-pressed',String(!!me?.ready));
  readyButton.classList.toggle('is-ready',!!me?.ready);
  $('start-online').disabled=!online||!isHost||!allReady||racing;
  $('start-online').textContent=racing?'レース進行中':allReady?'ホストとしてレース開始':`準備待ち ${readyCount}/${players.length}`;
  $('launch-race').disabled=mode==='online'&&(!online||!isHost||!allReady||racing);
  const roster=$('lobby-players');
  if(!online){
    $('lobby-info').textContent='ルームに参加していません。ルームを作成するか、招待コードを入力してください。';
    roster.innerHTML='';
    return;
  }
  const track=tracks.find(item=>item.id===room.trackId);
  const hostId=room.hostId||players.find(p=>p.isHost)?.id||players[0]?.id;
  $('lobby-info').innerHTML=`<span class="lobby-room-code-label">ROOM CODE</span><strong class="lobby-room-code">${escapeHtml(room.code)}</strong><span class="lobby-room-status ${racing?'is-racing':'is-waiting'}">${racing?'レース中':'メンバー募集中'}</span><span class="lobby-room-track">${escapeHtml(track?.name||'コース未設定')}</span><span class="lobby-readiness">${readyCount}/${players.length} READY</span>`;
  $('room-code').value=room.code;
  const count=players.length;
  roster.setAttribute('aria-label',`参加メンバー ${count}人、準備完了 ${readyCount}人`);
  roster.innerHTML=`<div class="lobby-roster-heading"><div><span class="eyebrow">ROOM MEMBERS</span><h4>参加メンバー</h4></div><strong class="lobby-member-count"><b>${count}</b><span> / 15 人</span></strong></div><div class="lobby-member-grid">${players.map((p,index)=>{
    const car=cars.find(item=>item.id===p.carId);
    const host=p.id===hostId||p.isHost===true;
    const self=p.id===myPlayerId;
    const ready=p.ready===true;
    const carNo=car?.no||'?';
    const carName=car?.name||car?.model||'車両情報なし';
    const team=car?.team||car?.manufacturer||'チーム未登録';
    const color=car?.color||'#63d5cb';
    return `<article class="lobby-member-card${self?' is-self':''}${host?' is-host':''}${ready?' is-ready':''}">
      <div class="lobby-member-top"><span class="lobby-member-order">${String(index+1).padStart(2,'0')}</span><span class="lobby-member-connection"><i></i> 接続中</span></div>
      <div class="lobby-member-identity"><span class="lobby-member-avatar">${escapeHtml(String(p.name||'P').trim().slice(0,1)||'P')}</span><div class="lobby-member-name-wrap"><strong class="lobby-member-name">${escapeHtml(p.name||'Player')}</strong><div class="lobby-member-tags">${host?'<span class="member-role host-role">HOST</span>':''}${self?'<span class="member-role self-role">あなた</span>':''}<span class="member-role ${ready?'ready-role':'waiting-role'}">${ready?'準備完了':'未準備'}</span></div></div></div>
      <div class="lobby-member-car" style="--member-car-color:${escapeHtml(color)}"><span class="lobby-car-number">${escapeHtml(carNo)}</span><div class="lobby-car-details"><strong>${escapeHtml(carName)}</strong><small>${escapeHtml(team)}</small></div></div>
    </article>`;
  }).join('')}</div>`;
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
$('create-room').addEventListener('click',()=>{
  connectSocket();
  runWhenSocketOpen(()=>send({type:'room:create',name:playerName(),carId:selectedCar.id,trackId:selectedTrack.id}));
});
$('join-room').addEventListener('click',()=>{
  const code=$('room-code').value.trim().toUpperCase();
  if(code.length!==5){lobbyNotice('5文字のルームコードを入力してください。');return;}
  connectSocket();
  runWhenSocketOpen(()=>send({type:'room:join',code,name:playerName(),carId:selectedCar.id}));
});
$('leave-room').addEventListener('click',()=>{send({type:'room:leave'});room=null;isHost=false;peerStates.clear();renderLobby();lobbyNotice('ルームから退出しました。');setMode(mode);});
$('ready-online').addEventListener('click',()=>{
  const me=room?.players?.find(p=>p.id===myPlayerId);
  if(!room||room.status==='racing'||!me)return;
  send({type:'player:ready',ready:me.ready!==true});
});
$('start-online').addEventListener('click',()=>{
  const players=room?.players||[];
  if(!isHost||!room||room.status==='racing'||!players.length||!players.every(p=>p.ready===true)){
    lobbyNotice('参加者全員が準備完了になってから開始できます。');return;
  }
  selectedTrack=tracks.find(t=>t.id===room.trackId)||selectedTrack;
  send({type:'race:start',trackId:selectedTrack.id});
});
$('launch-race').addEventListener('click',()=>{
  if(mode==='ai'||mode==='timeattack')startRace(false);
  else if(room&&isHost&&room.status!=='racing'&&room.players?.length&&room.players.every(p=>p.ready===true)){
    selectedTrack=tracks.find(t=>t.id===room.trackId)||selectedTrack;
    send({type:'race:start',trackId:selectedTrack.id});
  }else if(mode==='online')lobbyNotice('参加者全員が準備完了になってから開始できます。');
});

function nearestOnTrack(x,y,track){
  const pts=track.points.map(([px,py])=>[px*1200,py*720]);let best={d:Infinity,x:0,y:0,index:0,t:0,progress:0};let cumulative=0;let total=0;for(let i=0;i<pts.length-1;i++)total+=Math.hypot(pts[i+1][0]-pts[i][0],pts[i+1][1]-pts[i][1]);
  for(let i=0;i<pts.length-1;i++){const [ax,ay]=pts[i],[bx,by]=pts[i+1],dx=bx-ax,dy=by-ay;const segLen=Math.hypot(dx,dy),len=dx*dx+dy*dy;const t=len?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/len)):0;const qx=ax+t*dx,qy=ay+t*dy;const d=Math.hypot(x-qx,y-qy);if(d<best.d)best={d,x:qx,y:qy,index:i,t,angle:Math.atan2(dy,dx),progress:total?(cumulative+segLen*t)/total:0};cumulative+=segLen;}
  return best;
}
function sampleAt(track,progress){const pts=track.points.map(([x,y])=>[x*1200,y*720]);const segs=[];let total=0;for(let i=0;i<pts.length-1;i++){const len=Math.hypot(pts[i+1][0]-pts[i][0],pts[i+1][1]-pts[i][1]);segs.push({a:pts[i],b:pts[i+1],len,start:total});total+=len;}let d=((progress%1)+1)%1*total;const s=segs.find(z=>d<=z.start+z.len)||segs[segs.length-1];const t=s.len?(d-s.start)/s.len:0;return{x:s.a[0]+(s.b[0]-s.a[0])*t,y:s.a[1]+(s.b[1]-s.a[1])*t,angle:Math.atan2(s.b[1]-s.a[1],s.b[0]-s.a[0]),total};}
function setRaceLoading(active,message=''){
  const panel=$('race-loading');
  if(!panel)return;
  panel.classList.toggle('hidden',!active);
  if(message){const label=$('race-loading-text');if(label)label.textContent=message;}
  if(active){
    $('retry-renderer')?.classList.add('hidden');
    $('race-render-spinner')?.classList.remove('hidden');
  }
}
function waitForStartup(promise,timeoutMs,label){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error(label+'が一定時間内に完了しませんでした。ページを再読み込みして再試行してください。')),timeoutMs);
    Promise.resolve(promise).then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});
  });
}
async function startRace(fromOnline){
  if(game||startingRace)return;
  startingRace=true;
  cancelScheduledCoursePreload();
  const pendingCoursePreload=coursePreloadTask;
  if(pendingCoursePreload){
    $('launch-note').textContent='進行中のコース先読みを完了してから車両準備を開始します…';
    try{await pendingCoursePreload;}catch(error){console.warn('Course preload was skipped; race startup will fetch assets normally:',error);}
  }
  const startupGeneration=++raceStartupGeneration;
  const startupIsCurrent=()=>startupGeneration===raceStartupGeneration;
  try{
    const audioStart=window.GT500Sound?.start?.();
    if(audioStart&&typeof audioStart.then==='function')audioStart.then(syncSoundButton).catch(error=>console.warn('Audio start was blocked:',error));
    if(fromOnline&&room)selectedTrack=tracks.find(t=>t.id===room.trackId)||selectedTrack;
    // Do not allow the retired simplified chassis to appear as a fallback.
    // All three imported manufacturer bodies are required for the full 15-car grid.
    if(!window.GT500Race3D?.prepareCars)throw new Error('標準3D車体エンジンを初期化できません。ページを再読み込みしてください。');
    $('launch-note').textContent='ゲーム内蔵の3D標準車体を確認しています…';
    // Recover a lost/partially initialized WebGL context before preparing the
    // selected vehicle. This avoids the old one-shot "context switched" failure.
    await waitForStartup(window.GT500Race3D.ensureRendererReady(cars,selectedCar),45000,'標準車体データと3D描画エンジンの復旧');
    if(!startupIsCurrent())return;
    window.GT500Race3D?.stopShowroom();
    adaptiveRenderScale=1;adaptiveFrameAverage=16.7;adaptiveFrameSamples=0;adaptiveLastAdjustment=performance.now();
    window.GT500Race3D?.setAdaptiveScale?.(1);
    $('setup-screen').classList.add('hidden');$('race-screen').classList.remove('hidden');
    setRaceLoading(true,'3Dコースの準備を開始しています…');
    const raceCanvas=$('race-canvas'),raceSlot=$('race-canvas-slot');
    if(raceCanvas&&raceSlot&&raceCanvas.parentElement!==raceSlot)raceSlot.appendChild(raceCanvas);
    raceCanvas?.classList.remove('hidden');
    const renderTestLabel=RENDER_TEST_MODE==='ai-livery-off'?'AI LIVERY OFF TEST · ':RENDER_TEST_MODE==='scenery-off'?'SCENERY OFF TEST · ':'';
    $('race-track-kicker').textContent=renderTestLabel+(COURSE_CACHE_TEST_DISABLED?'CACHE OFF TEST · ':'')+(mode==='timeattack'?'TIME ATTACK · ':'')+selectedTrack.kicker+' · '+selectedTrack.length;
    $('race-track-name').textContent=selectedTrack.name;
    $('race-note-message').textContent='3Dコース読み込み中…';
    await waitForStartup(window.GT500Race3D.loadCourse(selectedTrack.id,message=>{
      if(!startupIsCurrent())return;
      setRaceLoading(true,message);
      $('race-note-message').textContent=message;
    }),150000,'3Dコースの準備');
    if(!startupIsCurrent())return;
    if(!window.GT500Race3D.ready)throw new Error('3D描画エンジンが準備完了状態になりませんでした。');
    setRaceLoading(false);
    $('race-note-message').textContent='出走車両15台の実車体GLBを準備済み。';
    $('race-canvas')?.classList.remove('hidden');

    const peerNow=performance.now();
    for(const [peerId,peer] of peerStates){
      if(peerNow-(peer.received||0)>4500)peerStates.delete(peerId);
      else{peer.renderPrev=null;peer.renderPrevReceived=peer.received;}
    }
    paused=false;$('pause-race').textContent='一時停止';$('finish-overlay').classList.add('hidden');$('race-event')?.classList.add('hidden');$('countdown').classList.remove('hidden');$('countdown').textContent='3';
    const laps=Number($('laps').value),difficulty=Number($('ai-level').value);
    const ai=[];const aiCount=mode==='timeattack'?0:(fromOnline&&room?Math.max(0,15-room.players.length):14);
    const startProgress=.001,gridLane=2.1,trackLength=window.GT500Race3D.length;
    for(let i=0;i<aiCount;i++){
      const car=cars[(cars.findIndex(c=>c.id===selectedCar.id)+i+1)%cars.length];
      // Two-column staggered grid: P2 sits just behind the pole car, then 18 m per row.
      const gap=i===0?8:18*Math.ceil(i/2)+(i%2===0?8:0);
      const progress=(startProgress-gap/trackLength+1)%1;
      const lane=i%2===0?-gridLane:gridLane;
      ai.push({id:`ai-${i}`,name:car.team,car,progress,speed:0,lap:0,finish:false,aiSkill:difficulty*(.92+(i%5)*.025),lane,laneTarget:lane,tireTemp:70,tireWear:0,tireGrip:1});
    }
    const startPoint=window.GT500Race3D.sampleAt(startProgress);
    const startRight=[startPoint.tangent[1],-startPoint.tangent[0]];
    const player={id:myPlayerId||'local',name:playerName(),car:selectedCar,vx:0,vz:0,longitudinalAccel:0,yawRate:0,controls:{throttle:0,brake:0,steer:0,handbrake:0},progress:startProgress,lane:gridLane,x:startPoint.pos[0]+startRight[0]*gridLane,z:startPoint.pos[2]+startRight[1]*gridLane,speed:0,headingWorld:startPoint.yaw,lap:1,offTrack:0,tireTemp:70,tireWear:0,tireGrip:1,finish:false};
    cancelRaceFrameSession();
    game={track:selectedTrack,player,ai,laps,difficulty,started:0,last:performance.now(),elapsed:0,fromOnline,mode,is3d:true,finished:false,raceActive:false,
      aiPhysicsAccumulator:0,
      lapStartElapsed:0,sectorStartElapsed:0,sectorIndex:0,sectorTimes:[],bestSectors:[null,null,null],lapTimes:[],bestLap:null,
      finishPhaseStartedAt:null,finishOrderCounter:0};
    previousRacePosition=null;
    window.GT500Telemetry?.reset();
    $('race-note-message').textContent=mode==='timeattack'?'TIME ATTACK：単独走行です。3つのセクターとベストラップを更新しよう。W/↑アクセル、S/↓ブレーキ、A/Dまたは←/→で操舵。':'3D走行モード：W/↑アクセル、S/↓ブレーキ、A/Dまたは←/→でステアリング。ダートでは減速しますが、コースアウトによるタイムペナルティはありません。';
    scheduleRaceFrame();
    clearInterval(countdownTimer);let n=3;countdownTimer=setInterval(()=>{n--;if(n>0)$('countdown').textContent=String(n);else if(n===0){$('countdown').textContent='GO!';if(game){game.raceActive=true;game.started=performance.now();game.last=game.started;game.lapStartElapsed=0;game.sectorStartElapsed=0;if(paused)game.pauseStartedAt=game.started;}}else{$('countdown').classList.add('hidden');clearInterval(countdownTimer);countdownTimer=0;}},800);
    if(fromOnline&&room)send({type:'player:profile',name:playerName(),carId:selectedCar.id});
  }catch(e){
    // A stale startup must never cancel a newer launch attempt.
    if(!startupIsCurrent())return;
    // Timed-out startup work must not keep uploading an abandoned course.
    window.GT500Race3D?.cancelCourseLoad?.();
    window.GT500Race3D?.cancelVehiclePreparation?.();
    clearInterval(countdownTimer);countdownTimer=0;
    setRaceLoading(false);$('countdown')?.classList.add('hidden');
    console.error('3D course load failed; no lower-detail fallback will be used',e);
    window.GT500Sound?.stop?.();
    syncSoundButton();
    cancelRaceFrameSession();
    game=null;paused=false;
    $('race-screen').classList.add('hidden');
    $('setup-screen').classList.remove('hidden');
    const failedCanvas=$('race-canvas'),garageStage=$('garage-preview-stage');
    failedCanvas?.classList.remove('hidden');
    if(failedCanvas&&garageStage&&failedCanvas.parentElement!==garageStage)garageStage.appendChild(failedCanvas);
    adaptiveRenderScale=1;
    window.GT500Race3D?.setAdaptiveScale?.(1);
    window.GT500Race3D?.startShowroom(selectedCar);
    const reason=e?.message||String(e);
    $('launch-note').textContent=reason.includes('標準3D車体')
      ?'ゲーム内蔵の標準3D車体を準備できませんでした。ページを再読み込みして再試行してください。原因：'+reason
      :'3Dレースの準備に失敗しました。画質を下げずに再試行できます。原因：'+reason;
    $('race-note-message').textContent='3Dコースの読み込みに失敗しました：'+reason;
  }finally{
    if(startupIsCurrent())startingRace=false;
  }
}
function endRace(message='レースを終了しました。'){
  clearInterval(countdownTimer);countdownTimer=0;
  setRaceLoading(false);
  if(!game){
    if(!startingRace)return;
    // The race object is created only after model/course preparation. During that
    // window, invalidate the startup token and cancel any outstanding course work.
    raceStartupGeneration++;
    startingRace=false;
    cancelRaceFrameSession();
    window.GT500Race3D?.cancelCourseLoad?.();
    window.GT500Race3D?.cancelVehiclePreparation?.();
    clearRaceInputs();
    $('race-screen').classList.add('hidden');
    $('setup-screen').classList.remove('hidden');
    $('finish-overlay').classList.add('hidden');
    $('countdown').classList.add('hidden');
    const pendingCanvas=$('race-canvas'),garageStage=$('garage-preview-stage');
    pendingCanvas?.classList.remove('hidden');
    if(pendingCanvas&&garageStage&&pendingCanvas.parentElement!==garageStage)garageStage.appendChild(pendingCanvas);
    adaptiveRenderScale=1;
    window.GT500Race3D?.setAdaptiveScale?.(1);
    window.GT500Race3D?.startShowroom(selectedCar);
    if(message&&mode==='online')lobbyNotice(message);
    return;
  }
  cancelRaceFrameSession();
  window.GT500Sound?.stop?.();
  game=null;paused=false;$('race-screen').classList.add('hidden');$('setup-screen').classList.remove('hidden');$('finish-overlay').classList.add('hidden');$('countdown').classList.add('hidden');
  const raceCanvas=$('race-canvas'),previewStage=$('garage-preview-stage');
  raceCanvas?.classList.remove('hidden');
  if(raceCanvas&&previewStage&&raceCanvas.parentElement!==previewStage)previewStage.appendChild(raceCanvas);
  adaptiveRenderScale=1;
  window.GT500Race3D?.setAdaptiveScale?.(1);
  window.GT500Race3D?.startShowroom(selectedCar);
  if(message&&mode==='online')lobbyNotice(message);
}

const CAREER_STORAGE_KEY='gt500-driver-career-v1';
const careerDefaults={races:0,wins:0,podiums:0,cleanRaces:0,timeAttacks:0,bestLapByTrack:{}};
let careerRecords={...careerDefaults,bestLapByTrack:{}};
let raceEventTimer=0,previousRacePosition=null;
function formatTime(ms){
  const t=Math.max(0,Number(ms)||0)/1000;
  const m=Math.floor(t/60),sec=Math.floor(t%60),mill=Math.floor((t%1)*1000);
  return `${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}.${String(mill).padStart(3,'0')}`;
}
function loadCareerRecords(){
  try{
    const stored=JSON.parse(localStorage.getItem(CAREER_STORAGE_KEY)||'null');
    if(stored&&typeof stored==='object')careerRecords={...careerDefaults,...stored,bestLapByTrack:stored.bestLapByTrack&&typeof stored.bestLapByTrack==='object'?stored.bestLapByTrack:{}};
  }catch(error){console.warn('Driver career record could not be loaded:',error);}
  renderCareerRecords();
}
function renderCareerRecords(){
  const put=(id,value)=>{const node=$(id);if(node)node.textContent=String(value);};
  put('career-races',careerRecords.races||0);put('career-wins',careerRecords.wins||0);
  put('career-podiums',careerRecords.podiums||0);put('career-clean',careerRecords.cleanRaces||0);
  put('career-timeattacks',careerRecords.timeAttacks||0);
  const entries=Object.entries(careerRecords.bestLapByTrack||{}).filter(([,v])=>Number.isFinite(v?.time)).sort((a,b)=>a[1].time-b[1].time);
  const best=entries[0],track=best?tracks.find(t=>t.id===best[0]):null;
  put('career-best-lap',best?formatTime(best[1].time):'--:--.---');
  put('career-best-track',best?(track?.name||best[0]):'まだ記録がありません');
}
function notifyRaceEvent(message,kind='info'){
  const node=$('race-event');if(!node)return;
  node.textContent=message;node.dataset.kind=kind;node.classList.remove('hidden','show');void node.offsetWidth;node.classList.add('show');
  clearTimeout(raceEventTimer);raceEventTimer=setTimeout(()=>node.classList.remove('show'),3200);
}
function raceDistanceUnits(entry){
  const lap=Number.isFinite(Number(entry.lap))?Number(entry.lap):1;
  const progress=Number.isFinite(Number(entry.progress))?((Number(entry.progress)%1)+1)%1:0;
  return lap-1+progress;
}
function officialFinishTime(entry){
  if(!Number.isFinite(entry.finishTime))return Infinity;
  // Off-track excursions never alter race time or classification.
  return entry.finishTime;
}
function getRaceStandings(){
  if(!game)return [];
  const entries=[{id:'player',isPlayer:true,name:game.player.name||playerName(),car:game.player.car,lap:game.player.lap,
    progress:game.player.progress,speed:game.player.speed,finish:!!game.player.finish,finishTime:game.player.finishTime,
    raceDistance:raceDistanceUnits(game.player)}];
  for(const ai of game.ai||[])entries.push({id:ai.id,name:ai.car?.team||ai.name||'AI',car:ai.car,lap:ai.lap,
    progress:ai.progress,speed:ai.speed,finish:!!ai.finish,finishTime:ai.finishTime,raceDistance:raceDistanceUnits(ai)});
  const peerNow=performance.now();
  for(const peer of peerStates.values()){
    const finished=peer.finished===true||Number(peer.lap)>game.laps;
    // Keep official finishers in the classification after they stop transmitting.
    if(!Number.isFinite(peer.progress)||(!finished&&peerNow-(peer.received||0)>10000))continue;
    const car=cars.find(c=>c.id===peer.carId)||cars[0];
    entries.push({id:peer.id||peer.carId,name:peer.name||'ONLINE',car,lap:peer.lap,progress:peer.progress,
      speed:peer.speed,finish:finished,finishTime:peer.finishTime,raceDistance:raceDistanceUnits(peer),isOnline:true});
  }
  entries.sort((a,b)=>{
    if(a.finish&&b.finish){
      const at=officialFinishTime(a),bt=officialFinishTime(b);
      if(at!==bt)return at-bt;
    }else if(a.finish!==b.finish)return a.finish?-1:1;
    return b.raceDistance-a.raceDistance;
  });
  entries.forEach((entry,index)=>entry.position=index+1);
  return entries;
}
function formatRaceGap(distance,referenceSpeed){
  const gap=Math.max(0,distance),length=window.GT500Race3D?.length||game?.track?.lengthMeters||4563;
  if(gap>=length*.88)return `+${Math.max(1,Math.floor(gap/length))}L`;
  return `+${(gap/Math.max(24,Number(referenceSpeed)||0)).toFixed(1)}s`;
}
function updateRaceHud(){
  if(!game)return;
  const standings=getRaceStandings(),index=standings.findIndex(entry=>entry.isPlayer);
  const player=standings[index],ahead=index>0?standings[index-1]:null;
  $('position-value').textContent=`${player?.position||1} / ${standings.length}`;
  $('gap-value').textContent=ahead?formatRaceGap((ahead.raceDistance-player.raceDistance)*(window.GT500Race3D?.length||4563),ahead.speed):'LEADER';
  $('best-lap-value').textContent=game.bestLap?formatTime(game.bestLap):'--:--.---';
  if(previousRacePosition!==null&&player&&player.position<previousRacePosition)notifyRaceEvent(`OVERTAKE  ·  POSITION ${player.position}`,'success');
  if(player)previousRacePosition=player.position;
}
function recordPlayerSector(progressBefore,progressAfter){
  if(!game||progressAfter<=progressBefore)return;
  const thresholds=[1/3,2/3];
  while(game.sectorIndex<2&&progressBefore<thresholds[game.sectorIndex]&&progressAfter>=thresholds[game.sectorIndex]){
    const sectorTime=game.elapsed-game.sectorStartElapsed,sectorNumber=game.sectorIndex+1;
    game.sectorTimes[game.sectorIndex]=sectorTime;
    const previous=game.bestSectors[game.sectorIndex],isBest=!Number.isFinite(previous)||sectorTime<previous;
    if(isBest)game.bestSectors[game.sectorIndex]=sectorTime;
    notifyRaceEvent(`SECTOR ${sectorNumber}  ·  ${formatTime(sectorTime)}${isBest?'  ·  PERSONAL BEST':''}`,isBest?'success':'info');
    game.sectorIndex++;game.sectorStartElapsed=game.elapsed;
  }
}
function completePlayerLap(){
  if(!game)return;
  const finalSector=game.elapsed-game.sectorStartElapsed;
  game.sectorTimes[2]=finalSector;
  const previous=game.bestSectors[2],sectorBest=!Number.isFinite(previous)||finalSector<previous;
  if(sectorBest)game.bestSectors[2]=finalSector;
  const lapTime=Math.max(0,game.elapsed-game.lapStartElapsed),lapNumber=Math.max(1,game.player.lap-1);
  game.lapTimes.push({lap:lapNumber,time:lapTime,sectors:game.sectorTimes.slice(0,3)});
  const isBest=!Number.isFinite(game.bestLap)||lapTime<game.bestLap;
  if(isBest)game.bestLap=lapTime;
  game.lapStartElapsed=game.elapsed;game.sectorStartElapsed=game.elapsed;game.sectorIndex=0;game.sectorTimes=[];
  notifyRaceEvent(`LAP ${lapNumber}  ·  ${formatTime(lapTime)}${isBest?'  ·  PERSONAL BEST':''}`,isBest?'success':'info');
}
function beginFinishPresentation(entry){
  if(!game?.is3d||!entry||entry.finishPresentation)return;
  const slot=Math.max(0,Math.floor(game.finishOrderCounter||0));
  game.finishOrderCounter=slot+1;
  // Arrange finishers in a compact three-wide staging grid beyond the line.
  // Earlier finishers take the far row, leaving the approach clear for later cars.
  const lanes=[-4.1,0,4.1],row=Math.max(0,4-Math.floor(slot/3));
  const offsetMeters=8+row*7;
  const length=Math.max(1,Number(window.GT500Race3D?.length)||4563);
  entry.finishPresentation={
    elapsed:0,duration:Math.max(1,offsetMeters/12),
    startProgress:((Number(entry.progress)||0)%1+1)%1,
    startLane:Number(entry.lane)||0,targetLane:lanes[slot%3],offsetMeters,complete:false
  };
  entry.braking=true;
}
function updateFinishPresentation(entry,dt){
  const presentation=entry?.finishPresentation;
  if(!presentation||presentation.complete)return;
  presentation.elapsed=Math.min(presentation.duration,presentation.elapsed+Math.max(0,dt));
  const t=Math.min(1,presentation.elapsed/presentation.duration);
  // Cubic ease-out produces a short, deliberate roll after the chequered flag.
  const eased=1-Math.pow(1-t,3);
  const length=Math.max(1,Number(window.GT500Race3D?.length)||4563);
  entry.progress=(presentation.startProgress+presentation.offsetMeters*eased/length)%1;
  entry.lane=presentation.startLane+(presentation.targetLane-presentation.startLane)*eased;
  entry.speed=(presentation.offsetMeters*3/presentation.duration)*Math.pow(1-t,2);
  entry.braking=t<.999;
  if(entry===game?.player){
    const sample=window.GT500Race3D.sampleAt(entry.progress),yaw=sample.yaw;
    entry.x=sample.pos[0]+Math.cos(yaw)*entry.lane;
    entry.z=sample.pos[2]-Math.sin(yaw)*entry.lane;
    entry.headingWorld=yaw;
    entry.vx=Math.sin(yaw)*entry.speed;entry.vz=Math.cos(yaw)*entry.speed;
    entry.controls={throttle:0,brake:t<.999?1:0,steer:0,handbrake:0};
  }
  if(t>=1){
    presentation.complete=true;entry.speed=0;entry.braking=false;
    entry.progress=(presentation.startProgress+presentation.offsetMeters/length)%1;
    entry.lane=presentation.targetLane;
    if(entry===game?.player){
      const sample=window.GT500Race3D.sampleAt(entry.progress),yaw=sample.yaw;
      entry.x=sample.pos[0]+Math.cos(yaw)*entry.lane;
      entry.z=sample.pos[2]-Math.sin(yaw)*entry.lane;
      entry.headingWorld=yaw;entry.vx=0;entry.vz=0;
      entry.controls={throttle:0,brake:0,steer:0,handbrake:0};
    }
  }
}
function markPlayerFinished(){
  if(!game||game.player.finish)return;
  game.player.finish=true;game.player.finishTime=game.elapsed;
  game.player.controls={throttle:0,brake:0,steer:0,handbrake:0};
  beginFinishPresentation(game.player);
  game.finishPhaseStartedAt=performance.now();
  notifyRaceEvent('CHEQUERED FLAG  ·  RIVALS STILL RACING','success');
  window.GT500Sound?.pause?.();
}
function saveCareerResult(results){
  if(!game||game.careerSaved)return;
  game.careerSaved=true;
  const player=results.find(entry=>entry.isPlayer);if(!player)return;
  careerRecords.races=(careerRecords.races||0)+1;
  if(game.mode==='timeattack')careerRecords.timeAttacks=(careerRecords.timeAttacks||0)+1;
  else{
    if(player.position===1)careerRecords.wins=(careerRecords.wins||0)+1;
    if(player.position<=3)careerRecords.podiums=(careerRecords.podiums||0)+1;
  }
  careerRecords.cleanRaces=(careerRecords.cleanRaces||0)+1;
  if(Number.isFinite(game.bestLap)){
    const old=careerRecords.bestLapByTrack[game.track.id];
    if(!old||game.bestLap<old.time)careerRecords.bestLapByTrack[game.track.id]={time:game.bestLap,car:game.player.car?.name||''};
  }
  try{localStorage.setItem(CAREER_STORAGE_KEY,JSON.stringify(careerRecords));}catch(error){console.warn('Driver career record could not be saved:',error);}
  renderCareerRecords();
}
function renderRaceResults(results){
  const list=$('results-list');if(!list)return;list.replaceChildren();
  const winner=results[0];
  for(const entry of results){
    const item=document.createElement('li');item.className=entry.isPlayer?'is-player':entry.finish?'is-finished':'is-running';
    const rank=document.createElement('span');rank.className='result-rank';rank.textContent=String(entry.position).padStart(2,'0');
    const identity=document.createElement('span');identity.className='result-identity';
    const name=document.createElement('strong');name.textContent=entry.name||'Racer';
    const detail=document.createElement('small');detail.textContent=`No.${entry.car?.no||'--'}  ·  ${entry.car?.model||entry.car?.manufacturer||'GT500'}`;
    identity.append(name,detail);
    const time=document.createElement('span');time.className='result-time';
    if(entry.finish&&Number.isFinite(entry.finishTime)){
      const officialTime=officialFinishTime(entry),winnerTime=winner?officialFinishTime(winner):officialTime;
      time.textContent=entry.position===1?formatTime(officialTime):`+${Math.max(0,(officialTime-winnerTime)/1000).toFixed(3)}s`;
    }else{
      const laps=Math.max(0,Math.min(game.laps,Math.floor(entry.raceDistance+1e-6)));
      time.textContent=`走行中 · ${laps}/${game.laps}L`;
    }
    item.append(rank,identity,time);list.append(item);
  }
  const player=results.find(entry=>entry.isPlayer),record=game.bestLap?formatTime(game.bestLap):'未計測';
  $('results-summary').textContent=`最終順位 ${player?.position||'-'}位 / ${results.length}台  ·  ${game.player.finishTime!==undefined?formatTime(game.player.finishTime):formatTime(game.elapsed)}  ·  ベストラップ ${record}`;
  const lapHistory=game.lapTimes?.length?`LAP TIMES  ${game.lapTimes.map(l=>`L${l.lap} ${formatTime(l.time)}`).join('   ·   ')}`:'ラップタイムを記録できませんでした。';
  const sectorHistory=(game.bestSectors||[]).map((time,index)=>`S${index+1} ${Number.isFinite(time)?formatTime(time):'--:--.---'}`).join('   ·   ');
  $('results-best-lap').textContent=lapHistory+`   |   BEST SECTORS  ${sectorHistory}`;
}
function finalizeRace(){
  if(!game||game.finished)return;
  clearInterval(countdownTimer);countdownTimer=0;
  game.finished=true;const results=getRaceStandings();game.results=results;saveCareerResult(results);
  window.GT500Sound?.stop?.();syncSoundButton();renderRaceResults(results);
  $('finish-overlay').classList.remove('hidden');
  $('finish-title').textContent=game.mode==='timeattack'?'TIME ATTACK COMPLETE':results[0]?.isPlayer?'RACE WINNER':'RACE CLASSIFICATION';
  $('finish-subtitle').textContent=`${game.track.name}  ·  ${game.mode==='timeattack'?'TIME ATTACK':game.laps+' LAPS'}  ·  ${results.length} CAR GRID`;
  $('race-note-message').textContent='チェッカーフラッグ。走行結果とベストラップを保存しました。';
  if(game.fromOnline)send({type:'race:finish',result:{time:game.player.finishTime||game.elapsed,lap:game.player.lap,position:results.find(x=>x.isPlayer)?.position}});
}
function finishRace(){markPlayerFinished();}
function checkRaceFinishPhase(now){
  if(!game||game.finished||!game.player.finish)return;
  const elapsed=now-(game.finishPhaseStartedAt||now);
  const aiDone=(game.ai||[]).every(entry=>entry.finish&&(!game.is3d||entry.finishPresentation?.complete));
  const playerParked=!game.is3d||!!game.player.finishPresentation?.complete;
  const expectedPeers=(game.fromOnline?(room?.players||[]).filter(entry=>entry.id!==myPlayerId):[]);
  const peersDone=expectedPeers.every(entry=>{
    const peer=peerStates.get(entry.id);
    return !!peer&&(peer.finished===true||Number(peer.lap)>game.laps);
  });
  // Give every connected online driver time to cross the line; disconnected
  // drivers are removed from the room roster and no longer hold up classification.
  if((aiDone&&playerParked&&peersDone&&elapsed>=3600)||elapsed>=45000)finalizeRace();
}

$('back-to-menu').addEventListener('click',()=>endRace());$('quit-race').addEventListener('click',()=>endRace());
$('export-telemetry').addEventListener('click',()=>window.GT500Telemetry?.exportCSV());
$('pause-race').addEventListener('click',()=>{
  if(!game||!game.raceActive||game.finished)return;
  paused=!paused;
  $('pause-race').textContent=paused?'再開':'一時停止';
  if(paused){
    game.pauseStartedAt=performance.now();
    clearRaceInputs();
    window.GT500Sound?.pause?.();
  }else{
    const now=performance.now();
    if(Number.isFinite(game.pauseStartedAt)){
      const pausedFor=Math.max(0,now-game.pauseStartedAt);
      game.started+=pausedFor;
      if(Number.isFinite(game.finishPhaseStartedAt))game.finishPhaseStartedAt+=pausedFor;
      game.pauseStartedAt=null;
    }
    game.last=now;
    Promise.resolve(window.GT500Sound?.resume?.()).then(syncSoundButton).catch(error=>console.warn('Audio resume was blocked:',error));
    scheduleRaceFrame();
  }
});
const keys=new Set();
window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys.add(e.key.toLowerCase());});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
function clearRaceInputs(){keys.clear();touchInput={left:false,right:false,gas:false,brake:false};}
function pauseWhenUnfocused(){
  clearRaceInputs();
  // Do not let a race silently start in a background tab while assets are loading.
  if(startingRace&&!game){endRace(null);return;}
  if(game&&!paused){
    paused=true;
    $('pause-race').textContent='再開';
    if(game.raceActive)game.pauseStartedAt=performance.now();
  }
  if(game)game.last=performance.now();
  window.GT500Sound?.pause?.();
}
window.addEventListener('blur',pauseWhenUnfocused);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)pauseWhenUnfocused();
  else if(game)game.last=performance.now();
});
function bindHold(id,key){const el=$(id);const down=e=>{e.preventDefault();touchInput[key]=true;};const up=e=>{e.preventDefault();touchInput[key]=false;};el.addEventListener('pointerdown',down);['pointerup','pointerleave','pointercancel'].forEach(ev=>el.addEventListener(ev,up));}
bindHold('touch-left','left');bindHold('touch-right','right');bindHold('touch-gas','gas');bindHold('touch-brake','brake');
function inputStateInto(out){
  out.gas=keys.has('w')||keys.has('arrowup')||touchInput.gas;
  out.brake=keys.has('s')||keys.has('arrowdown')||touchInput.brake;
  out.left=keys.has('a')||keys.has('arrowleft')||touchInput.left;
  out.right=keys.has('d')||keys.has('arrowright')||touchInput.right;
  out.hand=keys.has(' ');
  return out;
}
function inputState(){return inputStateInto({});}
function resolvePlayerCarContacts(player,dt){
  if(!game?.is3d||!player||!Array.isArray(game.ai))return;
  const halfLength=2.34,halfWidth=1.18;
  const py=Number.isFinite(player.roadY)?player.roadY:0;
  const ph=Number.isFinite(player.headingWorld)?player.headingWorld:0;
  const pfx=Math.sin(ph),pfz=Math.cos(ph),prx=Math.cos(ph),prz=-Math.sin(ph);
  const sampleInto=window.GT500Race3D.sampleAtInto;
  for(const rival of game.ai){
    if(!rival||rival.finish||!Number.isFinite(rival.progress))continue;
    const sample=sampleInto
      ?sampleInto(rival.progress,rival.aiCollisionSample||(rival.aiCollisionSample={pos:[0,0,0],tangent:[0,0]}))
      :window.GT500Race3D.sampleAt(rival.progress);
    rival.aiCollisionSample=sample;
    if(Math.abs(py-sample.pos[1])>1.35)continue;
    const rfx=sample.tangent[0],rfz=sample.tangent[1],rrx=sample.tangent[1],rrz=-sample.tangent[0];
    const rx=sample.pos[0]+rrx*(Number(rival.lane)||0),rz=sample.pos[2]+rrz*(Number(rival.lane)||0);
    let dx=player.x-rx,dz=player.z-rz,minOverlap=Infinity,nx=0,nz=0,separated=false;
    // The circumscribed radii of two GT500 bodies sum to less than 5.3 m.
    // A conservative 6 m broad phase skips SAT when contact is impossible.
    if(dx*dx+dz*dz>36)continue;
    for(let i=0;i<4;i++){
      const ax=i===0?pfx:i===1?prx:i===2?rfx:rrx;
      const az=i===0?pfz:i===1?prz:i===2?rfz:rrz;
      const distance=dx*ax+dz*az;
      const playerRadius=halfLength*Math.abs(pfx*ax+pfz*az)+halfWidth*Math.abs(prx*ax+prz*az);
      const rivalRadius=halfLength*Math.abs(rfx*ax+rfz*az)+halfWidth*Math.abs(rrx*ax+rrz*az);
      const overlap=playerRadius+rivalRadius-Math.abs(distance);
      if(overlap<=0){separated=true;break;}
      if(overlap<minOverlap){
        minOverlap=overlap;
        const sign=distance<0?-1:1;
        nx=ax*sign;nz=az*sign;
      }
    }
    if(separated||!Number.isFinite(minOverlap))continue;
    // Separate the cars along the shallowest SAT axis before the next physics step.
    player.x+=nx*(minOverlap+.018);
    player.z+=nz*(minOverlap+.018);
    const aiVx=rfx*(Number(rival.speed)||0),aiVz=rfz*(Number(rival.speed)||0);
    const relNormal=(player.vx-aiVx)*nx+(player.vz-aiVz)*nz;
    if(relNormal<0){
      const rebound=-relNormal*.24;
      player.vx+=nx*(rebound-relNormal);
      player.vz+=nz*(rebound-relNormal);
      const tangentX=-nz,tangentZ=nx;
      const relTangent=(player.vx-aiVx)*tangentX+(player.vz-aiVz)*tangentZ;
      player.vx-=tangentX*relTangent*.035;
      player.vz-=tangentZ*relTangent*.035;
      const transferredSpeed=Math.min(5,Math.abs(relNormal)*.10);
      // If the AI is ahead, pass a little momentum into it; if it rear-ends the player,
      // let the AI lose speed instead.
      if(rfx*nx+rfz*nz<0)rival.speed=Math.min(93,(Number(rival.speed)||0)+transferredSpeed);
      else rival.speed=Math.max(0,(Number(rival.speed)||0)-transferredSpeed);
    }
    player.collisionPulse=Math.max(Number(player.collisionPulse)||0,
      Math.min(1,Math.max(Math.abs(relNormal)/18,minOverlap/1.5)));
    const contactSpeed=Math.hypot(player.vx,player.vz);
    if(minOverlap>.06&&(Math.abs(relNormal)>1.2||contactSpeed>18)&&(Number(player.collisionFxCooldown)||0)<=0){
      player.collisionFxPending=true;
      // The effect normal points from the car toward the struck object.
      player.collisionFxNX=-nx;player.collisionFxNZ=-nz;
      player.collisionFxStrength=Math.min(1,Math.max(Math.abs(relNormal)/24,minOverlap/1.5));
      player.collisionFxCooldown=.14;
    }
  }
  // Online opponents are remote replicated cars, not members of game.ai.
  // Test their oriented GT500 body volumes against the local player's body too.
  if(game.fromOnline&&peerStates&&typeof peerStates.values==='function'){
    const now=performance.now();
    for(const peer of peerStates.values()){
      if(!peer||peer.finished===true||Number(peer.lap)>game.laps)continue;
      if(now-(peer.received||0)>1800||!Number.isFinite(peer.x)||!Number.isFinite(peer.z))continue;
      const peerProgress=Number.isFinite(peer.progress)?peer.progress:player.progress;
      const peerSampleInto=window.GT500Race3D.sampleAtInto;
      const road=peerSampleInto
        ?peerSampleInto(peerProgress,peer.aiCollisionSample||(peer.aiCollisionSample={pos:[0,0,0],tangent:[0,0]}))
        :window.GT500Race3D.sampleAt(peerProgress);
      peer.aiCollisionSample=road;
      if(Math.abs(py-road.pos[1])>1.35)continue;
      const yaw=Number.isFinite(peer.headingWorld)?peer.headingWorld:road.yaw;
      const rfx=Math.sin(yaw),rfz=Math.cos(yaw),rrx=Math.cos(yaw),rrz=-Math.sin(yaw);
      let dx=player.x-peer.x,dz=player.z-peer.z,minOverlap=Infinity,nx=0,nz=0,separated=false;
      if(dx*dx+dz*dz>36)continue;
      for(let i=0;i<4;i++){
        const ax=i===0?pfx:i===1?prx:i===2?rfx:rrx;
        const az=i===0?pfz:i===1?prz:i===2?rfz:rrz;
        const distance=dx*ax+dz*az;
        const playerRadius=halfLength*Math.abs(pfx*ax+pfz*az)+halfWidth*Math.abs(prx*ax+prz*az);
        const peerRadius=halfLength*Math.abs(rfx*ax+rfz*az)+halfWidth*Math.abs(rrx*ax+rrz*az);
        const overlap=playerRadius+peerRadius-Math.abs(distance);
        if(overlap<=0){separated=true;break;}
        if(overlap<minOverlap){
          minOverlap=overlap;
          const sign=distance<0?-1:1;
          nx=ax*sign;nz=az*sign;
        }
      }
      if(separated||!Number.isFinite(minOverlap))continue;
      // Push the local authoritative car out of the remote car's volume.
      player.x+=nx*(minOverlap+.035);
      player.z+=nz*(minOverlap+.035);
      const peerSpeed=Math.max(0,Number(peer.speed)||0);
      const peerVx=Number.isFinite(peer.vx)?peer.vx:rfx*peerSpeed;
      const peerVz=Number.isFinite(peer.vz)?peer.vz:rfz*peerSpeed;
      const relNormal=(player.vx-peerVx)*nx+(player.vz-peerVz)*nz;
      if(relNormal<0){
        const impulse=-relNormal*1.28;
        player.vx+=nx*impulse;
        player.vz+=nz*impulse;
        const tangentX=-nz,tangentZ=nx;
        const relTangent=(player.vx-peerVx)*tangentX+(player.vz-peerVz)*tangentZ;
        player.vx-=tangentX*relTangent*.045;
        player.vz-=tangentZ*relTangent*.045;
      }
      const impact=Math.min(1,Math.max(Math.abs(relNormal)/18,minOverlap/1.5));
      player.collisionPulse=Math.max(Number(player.collisionPulse)||0,impact);
      if(minOverlap>.06&&(Math.abs(relNormal)>1.2||Math.hypot(player.vx,player.vz)>18)&&(Number(player.collisionFxCooldown)||0)<=0){
        player.collisionFxPending=true;
        player.collisionFxNX=-nx;player.collisionFxNZ=-nz;
        player.collisionFxStrength=Math.min(1,Math.max(Math.abs(relNormal)/24,minOverlap/1.5));
        player.collisionFxCooldown=.14;
      }
    }
  }
  player.speed=Math.min(93,Math.hypot(player.vx,player.vz));
}
function smoothCommandValue(current,target,rate,dt){return current+(target-current)*(1-Math.exp(-dt*rate));}
function updatePlayer(dt){
  if(game?.is3d){
    const p=game.player,inp=inputStateInto(p.inputCache||(p.inputCache={})),width=window.GT500Race3D.width;
    if(p.finish)return;
    // Preserve the previous fixed-step pose for smooth render interpolation at any display refresh rate.
    p.renderPrevX=p.x;p.renderPrevZ=p.z;
    p.renderPrevYaw=Number.isFinite(p.headingWorld)?p.headingWorld:0;
    p.renderPrevProgress=Number.isFinite(p.progress)?p.progress:0;
    p.renderPrevRoadYValid=Number.isFinite(p.roadY);
    p.renderPrevRoadY=p.renderPrevRoadYValid?p.roadY:0;
    p.collisionFxCooldown=Math.max(0,(Number(p.collisionFxCooldown)||0)-dt);
    p.collisionPulse=Math.max(0,(Number(p.collisionPulse)||0)-dt*3.8);
    const steer=(inp.left?1:0)-(inp.right?1:0);
    p.headingWorld=Number.isFinite(p.headingWorld)?p.headingWorld:window.GT500Race3D.sampleAt(p.progress).yaw;
    if(!Number.isFinite(p.vx)||!Number.isFinite(p.vz)){
      p.vx=Math.sin(p.headingWorld)*(p.speed||0);
      p.vz=Math.cos(p.headingWorld)*(p.speed||0);
    }
    const speedNow=Math.hypot(p.vx,p.vz);
    const previousSpeed=speedNow;
    // Define speed ratio before steering response uses it (avoid temporal-dead-zone errors).
    const speedRatio=Math.min(1,speedNow/93);
    // Keyboard and touch are binary inputs; ease the pedal commands over a short,
    // frame-rate-independent ramp so launch, lift-off and braking are not abrupt.
    p.throttleCommand=smoothCommandValue(Number(p.throttleCommand)||0,inp.gas?1:0,inp.gas?13.5:11.0,dt);
    p.brakeCommand=smoothCommandValue(Number(p.brakeCommand)||0,inp.brake?1:0,inp.brake?20.0:13.0,dt);
    p.handbrakeCommand=smoothCommandValue(Number(p.handbrakeCommand)||0,inp.hand?1:0,inp.hand?18.0:14.0,dt);
    // Drafting is strongest in the wake of a car directly ahead and fades with
    // distance or lateral offset. Include fresh online cars as well as AI traffic.
    let draftFactor=0;
    const trackLength=window.GT500Race3D.length,playerProgress=p.progress,playerLane=Number(p.lane)||0;
    for(const rival of game.ai||[]){
      if(!rival||rival.finish||!Number.isFinite(rival.progress))continue;
      const gap=((rival.progress-playerProgress+1)%1)*trackLength;
      if(gap<=3||gap>=28)continue;
      const laneGap=Math.abs((Number(rival.lane)||0)-playerLane);
      if(laneGap>=5)continue;
      const strength=(1-(gap-3)/25)*(1-laneGap/5)*.085;
      if(strength>draftFactor)draftFactor=strength;
    }
    const peerNow=performance.now();
    if(game.fromOnline&&peerStates.size){
      for(const peer of peerStates.values()){
        if(!peer||peerNow-(peer.received||0)>=2500||!Number.isFinite(peer.progress))continue;
        const gap=((peer.progress-playerProgress+1)%1)*trackLength;
        if(gap<=3||gap>=28)continue;
        const laneGap=Math.abs((Number(peer.lane)||0)-playerLane);
        if(laneGap>=5)continue;
        const strength=(1-(gap-3)/25)*(1-laneGap/5)*.085;
        if(strength>draftFactor)draftFactor=strength;
      }
    }
    p.draftStrength=draftFactor;
    p.drafting=draftFactor>.015;
    // Tire temperature and wear gently alter the available grip: cold/hot or worn
    // tires need more care, while a warmed tire remains responsive.
    const tireTemp=Number.isFinite(p.tireTemp)?p.tireTemp:70;
    const tireWear=Math.max(0,Math.min(1,Number(p.tireWear)||0));
    const tireTempPenalty=Math.max(0,Math.abs(tireTemp-88)-7);
    const tireTempGrip=Math.max(.82,1-tireTempPenalty*.0032);
    const tireWearGrip=Math.max(.78,1-tireWear*.38);
    const vehicleGrip=Math.max(.94,Math.min(1.06,Number(p.car?.grip)||1));
    const tireGrip=tireTempGrip*tireWearGrip*vehicleGrip;
    p.tireGrip=tireGrip;
    // Limit cornering yaw by tire grip instead of rotating the car at an arbitrary rate.
    const lowSpeedAssist=1+.08*Math.max(0,1-speedNow/38);
    const yawLimit=Math.min(.97,(3.575*9.81)/Math.max(12,speedNow))*lowSpeedAssist*tireGrip;
    // Steering and yaw build-up are filtered instead of changing instantaneously.
    // This adds a small, speed-consistent response delay and lets the car settle
    // naturally when the driver unwinds the steering, without changing the grip ceiling.
    const steerResponse=1-Math.exp(-dt*12.5);
    p.steerCommand=Number.isFinite(p.steerCommand)
      ?p.steerCommand+(steer-p.steerCommand)*steerResponse
      :steer;
    const controls=p.controls||(p.controls={});
    controls.throttle=p.throttleCommand;controls.brake=p.brakeCommand;
    controls.steer=p.steerCommand;controls.handbrake=p.handbrakeCommand;
    const targetYawRate=p.steerCommand*yawLimit*(1+p.handbrakeCommand*.18);
    // Slightly slower yaw response at high speed prevents nervous snap rotation,
    // while the quicker steering command keeps low-speed direction changes responsive.
    const yawResponse=1-Math.exp(-dt*(9.0-2.0*speedRatio));
    p.yawRate=Number.isFinite(p.yawRate)
      ?p.yawRate+(targetYawRate-p.yawRate)*yawResponse
      :targetYawRate;
    const yawRate=p.yawRate;
    p.headingWorld+=yawRate*dt;

    // Resolve world velocity into forward and lateral components in the new car direction.
    const sn=Math.sin(p.headingWorld),cs=Math.cos(p.headingWorld);
    let forward=p.vx*sn+p.vz*cs;
    let lateral=p.vx*cs-p.vz*sn;
    const engine=11.2*p.car.speed*(1-.38*speedRatio)*(1+draftFactor)*p.throttleCommand;
    const braking=19.5*p.brakeCommand;
    const handBrake=15*p.handbrakeCommand;
    const rollingDrag=(.42+speedNow*.0028)*(1-draftFactor*.42);

    const before=window.GT500Race3D.projectPosition(p.x,p.z,p.progress,true,
      p.projectBeforeResult||(p.projectBeforeResult={}));
    p.roadY=Number.isFinite(before.y)?before.y:p.roadY;
    const edge=width*.5,offBefore=Math.max(0,before.distance-edge);
    const roughness=Math.min(1,offBefore/(width*1.8));
    // A thin layer of dirt should cost a little speed immediately, while
    // deeper gravel progressively adds drag without making shallow run-off feel sticky.
    const dirtAmount=Math.min(1,offBefore/Math.max(1,width*.42));
    const dirtSpeedLimit=93*(1-.14*dirtAmount);
    const dirtEngine=engine*(1-.10*dirtAmount);
    const dirtRollingResistance=dirtAmount*(.95+speedNow*.028);
    forward=Math.max(0,Math.min(dirtSpeedLimit,
      forward+(dirtEngine-braking-handBrake-rollingDrag-dirtRollingResistance)*dt));
    const slipAngle=Math.atan2(Math.abs(lateral),Math.max(8,Math.abs(forward)));
    const targetTireTemp=Math.max(42,Math.min(118,
      64+Math.min(24,speedNow*.23)+Math.min(24,slipAngle*105)
      +(p.brakeCommand*4)+(p.handbrakeCommand*6)-(offBefore>0?14:0)
    ));
    p.tireTemp=tireTemp+(targetTireTemp-tireTemp)*Math.min(1,dt*.055);
    const wearRate=dt*(.000022+slipAngle*.00042+(offBefore>0?.00035:0)
      +(p.handbrakeCommand*.00060)+(p.brakeCommand*(speedNow>60?.00012:0)));
    p.tireWear=Math.min(1,tireWear+wearRate);
    // Asphalt grips strongly; gravel lets the rear slide and needs more steering correction.
    const lateralGrip=(offBefore>0?Math.max(1.35,7.8-roughness*6.0):8.2)*(1-p.handbrakeCommand*.52)*tireGrip;
    lateral*=Math.exp(-lateralGrip*dt);
    p.vx=sn*forward+cs*lateral;
    p.vz=cs*forward-sn*lateral;
    p.x+=p.vx*dt;
    p.z+=p.vz*dt;
    // 3D GT500 body-to-body contact: oriented rectangular collision volumes,
    // vertical separation for circuit crossovers, and a damped contact rebound.
    resolvePlayerCarContacts(p,dt);
    p.speed=Math.min(93,Math.hypot(p.vx,p.vz));
    p.longitudinalAccel=dt>0?(p.speed-previousSpeed)/dt:0;

    let projected=window.GT500Race3D.projectPosition(p.x,p.z,p.progress,true,
      p.projectCurrentResult||(p.projectCurrentResult={}));
    // Guardrail contact uses the car's half-width: the body, not its centre,
    // reaches the barrier first. A damped rebound prevents tunnelling through it.
    const fenceLimit=edge+10-1.18;
    if(projected.distance>fenceLimit){
      const dx=p.x-projected.centerX,dz=p.z-projected.centerZ,len=Math.hypot(dx,dz)||1,nx=dx/len,nz=dz/len;
      p.x=projected.centerX+nx*fenceLimit;
      p.z=projected.centerZ+nz*fenceLimit;
      const outward=p.vx*nx+p.vz*nz;
      if(outward>0){
        const impact=Math.min(1,outward/24);
        p.vx-=nx*outward*(1.35+.18*impact);
        p.vz-=nz*outward*(1.35+.18*impact);
        p.collisionPulse=Math.max(Number(p.collisionPulse)||0,impact);
        if(outward>1.5&&(Number(p.collisionFxCooldown)||0)<=0){
          p.collisionFxPending=true;p.collisionFxNX=nx;p.collisionFxNZ=nz;
          p.collisionFxStrength=Math.min(1,outward/24);p.collisionFxCooldown=.14;
        }
      }
      p.speed=Math.hypot(p.vx,p.vz);
      projected=window.GT500Race3D.projectPosition(p.x,p.z,p.progress,true,p.projectCurrentResult);
    }
    const old=p.progress;
    p.progress=projected.progress;
    recordPlayerSector(old,p.progress);
    p.lane=projected.lane;
    p.roadY=Number.isFinite(projected.y)?projected.y:p.roadY;
    const gravel=Math.max(0,projected.distance-edge);
    if(gravel>0){
      const severity=Math.min(1,gravel/(width*1.8));
      // Deep gravel still slows the car, but avoids the previous near-instant speed dump.
      const loss=(8+p.speed*.11)*severity*dt;
      const scale=p.speed>0?Math.max(0,(p.speed-loss)/p.speed):0;
      p.vx*=scale;p.vz*=scale;p.speed*=scale;
      p.offTrack=Math.min(1,(p.offTrack||0)+dt*(.8+severity));
    }else{
      p.offTrack=Math.max(0,(p.offTrack||0)-dt*2.2);
    }
    if(old>.90&&p.progress<.10&&p.speed>5){p.lap++;completePlayerLap();if(p.lap>game.laps)finishRace();}
    return;
  }
  const p=game.player,inp=inputState(),car=p.car;const near=nearestOnTrack(p.x,p.y,game.track);const onTrack=near.d<game.track.width*.53;const maxSpeed=onTrack?285:100;const accel=inp.gas?155:0;const brake=inp.brake?245:0;let speed=p.speed;
  speed+=accel*dt*car.speed;speed-=brake*dt;speed-= (inp.hand?125:26)*dt;speed=Math.max(0,Math.min(maxSpeed,speed));
  const steer=(inp.left?1:0)-(inp.right?1:0);const steering=(.65+Math.min(speed/200,1)*1.05)*(inp.hand?1.25:1);p.angle+=steer*steering*dt*(speed/75+0.12)*(speed>1?1:0);p.x+=Math.cos(p.angle)*speed*dt;p.y+=Math.sin(p.angle)*speed*dt;
  const nearAfter=nearestOnTrack(p.x,p.y,game.track);const onAfter=nearAfter.d<game.track.width*.56;if(!onAfter){speed*=Math.pow(.78,dt*60);p.offTrack=Math.min(1,p.offTrack+dt);}else p.offTrack=Math.max(0,p.offTrack-dt*2);
  p.speed=speed*(onAfter?1:.86);const projected=nearAfter.progress;const old=p.progress;p.progress=projected;recordPlayerSector(old,p.progress);if(old>.85&&projected<.15&&p.speed>30){p.lap++;completePlayerLap();if(p.lap>game.laps)finishRace();}
  if(p.x<0||p.x>1200||p.y<0||p.y>720){p.x=Math.max(20,Math.min(1180,p.x));p.y=Math.max(20,Math.min(700,p.y));p.speed*=.3;}
}
function recordAIPerfWindow(metric,value){
  if(!game)return;
  const now=performance.now();
  let windowStats=game.aiPerfWindow;
  if(!windowStats||now-windowStats.startedAt>=1000){
    windowStats=game.aiPerfWindow={
      startedAt:now,updatePeakMs:0,roadPeakMs:0,trafficPeakMs:0,
      laneChecksPeak:0,overtakeCarsPeak:0,contactPeakMs:0,contactPairsPeak:0
    };
  }
  const numeric=Number(value)||0;
  windowStats[metric]=Math.max(Number(windowStats[metric])||0,numeric);
}
function resolveAICarContacts(){
  if(!game?.is3d||!Array.isArray(game.ai)||game.ai.length<2)return;
  const collisionStart=performance.now();
  const halfLength=2.34,halfWidth=1.18,length=window.GT500Race3D.length;
  const sampleInto=window.GT500Race3D.sampleAtInto;
  const samples=game.aiContactSamples||(game.aiContactSamples=[]);
  samples.length=game.ai.length;
  for(let i=0;i<game.ai.length;i++){
    const entry=game.ai[i];
    if(!entry||entry.finish||!Number.isFinite(entry.progress)){samples[i]=null;continue;}
    const target=entry.aiCollisionSample||(entry.aiCollisionSample={pos:[0,0,0],tangent:[0,0]});
    samples[i]=sampleInto?sampleInto(entry.progress,target):window.GT500Race3D.sampleAt(entry.progress);
    entry.aiCollisionSample=samples[i];
  }
  let candidatePairs=0;
  for(let i=0;i<game.ai.length;i++){
    const a=game.ai[i];
    if(!a||a.finish||!Number.isFinite(a.progress))continue;
    let sa=samples[i];
    if(!sa)continue;
    let afx=sa.tangent[0],afz=sa.tangent[1],arx=sa.tangent[1],arz=-sa.tangent[0];
    for(let j=i+1;j<game.ai.length;j++){
      const b=game.ai[j];
      if(!b||b.finish||!Number.isFinite(b.progress))continue;
      let sb=samples[j];
      if(!sb||Math.abs(sa.pos[1]-sb.pos[1])>1.35)continue;
      const bfx=sb.tangent[0],bfz=sb.tangent[1],brx=sb.tangent[1],brz=-sb.tangent[0];
      const laneA=Number(a.lane)||0,laneB=Number(b.lane)||0;
      const dx=sa.pos[0]+arx*laneA-sb.pos[0]-brx*laneB;
      const dz=sa.pos[2]+arz*laneA-sb.pos[2]-brz*laneB;
      // 6 m conservative broad phase: skip four-axis SAT when contact is impossible.
      if(dx*dx+dz*dz>36)continue;
      candidatePairs++;
      let minOverlap=Infinity,nx=0,nz=0,separated=false;
      for(let k=0;k<4;k++){
        const ax=k===0?afx:k===1?arx:k===2?bfx:brx;
        const az=k===0?afz:k===1?arz:k===2?bfz:brz;
        const distance=dx*ax+dz*az;
        const ra=halfLength*Math.abs(afx*ax+afz*az)+halfWidth*Math.abs(arx*ax+arz*az);
        const rb=halfLength*Math.abs(bfx*ax+bfz*az)+halfWidth*Math.abs(brx*ax+brz*az);
        const overlap=ra+rb-Math.abs(distance);
        if(overlap<=0){separated=true;break;}
        if(overlap<minOverlap){const sign=distance<0?-1:1;minOverlap=overlap;nx=ax*sign;nz=az*sign;}
      }
      if(separated||!Number.isFinite(minOverlap))continue;
      const shift=(minOverlap+.018)*.5,shax=nx*shift,shaz=nz*shift;
      a.progress=(a.progress+(shax*afx+shaz*afz)/length+1)%1;
      a.lane=laneA+shax*arx+shaz*arz;
      b.progress=(b.progress+(-shax*bfx-shaz*bfz)/length+1)%1;
      b.lane=laneB-shax*brx-shaz*brz;
      const av=Number(a.speed)||0,bv=Number(b.speed)||0;
      const relative=(av*afx-bv*bfx)*nx+(av*afz-bv*bfz)*nz;
      if(relative<0){
        const impulse=-relative*.59;
        a.speed=Math.max(0,av+impulse*(nx*afx+nz*afz));
        b.speed=Math.max(0,bv-impulse*(nx*bfx+nz*bfz));
      }
      sa=sampleInto?sampleInto(a.progress,a.aiCollisionSample):window.GT500Race3D.sampleAt(a.progress);
      sb=sampleInto?sampleInto(b.progress,b.aiCollisionSample):window.GT500Race3D.sampleAt(b.progress);
      samples[i]=sa;samples[j]=sb;
      if(minOverlap>.06&&(Math.abs(relative)>1.2||Math.max(av,bv)>18)){
        const energy=Math.min(1,Math.max(Math.abs(relative)/24,minOverlap/1.5));
        if((Number(a.collisionFxCooldown)||0)<=0){
          a.collisionFxPending=true;a.collisionFxX=sa.pos[0]+sa.tangent[1]*(Number(a.lane)||0);
          a.collisionFxZ=sa.pos[2]-sa.tangent[0]*(Number(a.lane)||0);
          a.collisionFxNX=-nx;a.collisionFxNZ=-nz;a.collisionFxStrength=energy;a.collisionFxCooldown=.14;
        }
        if((Number(b.collisionFxCooldown)||0)<=0){
          b.collisionFxPending=true;b.collisionFxX=sb.pos[0]+sb.tangent[1]*(Number(b.lane)||0);
          b.collisionFxZ=sb.pos[2]-sb.tangent[0]*(Number(b.lane)||0);
          b.collisionFxNX=nx;b.collisionFxNZ=nz;b.collisionFxStrength=energy;b.collisionFxCooldown=.14;
        }
      }
      afx=sa.tangent[0];afz=sa.tangent[1];arx=sa.tangent[1];arz=-sa.tangent[0];
    }
  }
  game.aiCollisionCpuMs=performance.now()-collisionStart;
  game.aiCollisionCandidates=candidatePairs;
  recordAIPerfWindow('contactPeakMs',game.aiCollisionCpuMs);
  recordAIPerfWindow('contactPairsPeak',candidatePairs);
}
function updateAI(dt){
  const aiUpdateStart=performance.now();
  if(game?.is3d){
    const length=window.GT500Race3D.length;
    const player=game.player;
    let aiIndex=0;
    let aiRoadCpuMs=0,aiTrafficCpuMs=0,aiLaneChecks=0,aiOvertakeCars=0;
    for(const a of game.ai){
      // AI simulation runs at 60 Hz. Spread 20 Hz road/traffic decisions across
      // three AI ticks (about 16.7 ms apart) to avoid 14-car CPU bursts.
      if(!a.aiThinkStaggerInitialized){
        const thinkDelay=(aiIndex%3+1)/60;
        a.aiCurveTimer=.05-thinkDelay;
        a.aiTrafficTimer=.05-thinkDelay;
        a.aiNearestCar=null;
        a.aiTrafficReady=true;
        a.aiBrakeSpeed=91;
        a.aiCurvature=.00018;
        a.aiThinkStaggerInitialized=true;
      }
      aiIndex++;
      // Keep the last fixed-step position so 60/90/120/144 Hz screens all see smooth motion.
      a.renderPrevProgress=Number.isFinite(a.progress)?a.progress:0;
      a.renderPrevLane=Number.isFinite(a.lane)?a.lane:0;
      a.collisionFxCooldown=Math.max(0,(Number(a.collisionFxCooldown)||0)-dt);
      if(a.finish){updateFinishPresentation(a,dt);continue;}
      // Read the road curvature in short distance-based slices up to 180 m ahead.
      // This catches the tightest part of an approaching corner instead of averaging
      // one long bend into a falsely generous speed limit.
      a.aiCurveTimer=(a.aiCurveTimer||0)+dt;
      if(!Number.isFinite(a.aiBrakeSpeed)||a.aiCurveTimer>=.05){
        const roadCheckStart=performance.now();
        a.aiCurveTimer=Math.max(0,a.aiCurveTimer-.05);
        const lookAheadStep=18,lookAheadCount=10;
        const roadSamples=a.aiRoadSamples||(a.aiRoadSamples=Array.from({length:lookAheadCount+1},()=>({pos:[0,0,0],tangent:[0,0]})));
        const sampleInto=window.GT500Race3D.sampleAtInto;
        for(let step=0;step<=lookAheadCount;step++){
          const progress=a.progress+step*lookAheadStep/length;
          if(sampleInto)sampleInto(progress,roadSamples[step]);
          else roadSamples[step]=window.GT500Race3D.sampleAt(progress);
        }
        let localCurvature=.00018,brakeSafeSpeed=91;
        for(let step=0;step<lookAheadCount;step++){
          const before=roadSamples[step],after=roadSamples[step+1];
          let headingDelta=after.yaw-before.yaw;
          if(headingDelta>Math.PI)headingDelta-=Math.PI*2;
          else if(headingDelta< -Math.PI)headingDelta+=Math.PI*2;
          const segmentDistance=Math.max(8,Math.hypot(
            after.pos[0]-before.pos[0],after.pos[2]-before.pos[2]
          ));
          const curvature=Math.abs(headingDelta)/segmentDistance;
          if(step<2)localCurvature=Math.max(localCurvature,curvature);
          const cornerSpeed=Math.sqrt((2.20*9.81)/Math.max(.00018,curvature))*.96;
          // Use the same 19.5 m/s² braking strength as the player's brake model.
          // The 6 m margin accounts for the sampled segment and vehicle length.
          const brakingDistance=Math.max(0,step*lookAheadStep-6);
          const approachSpeed=Math.sqrt(cornerSpeed*cornerSpeed+2*19.5*brakingDistance);
          brakeSafeSpeed=Math.min(brakeSafeSpeed,approachSpeed);
        }
        a.aiCurvature=localCurvature;
        a.aiCornerSpeed=Math.sqrt((2.20*9.81)/Math.max(.00018,localCurvature))*.96;
        a.aiBrakeSpeed=brakeSafeSpeed;
        aiRoadCpuMs+=performance.now()-roadCheckStart;
      }
      const aiCarSpeed=Math.max(.96,Math.min(1.04,Number(a.car?.speed)||1));
      const aiCarGrip=Math.max(.94,Math.min(1.06,Number(a.car?.grip)||1));
      const tireLoadG=Math.min(3.2,Math.pow(Math.max(0,a.speed||0),2)*(a.aiCurvature||.00018)/9.81);
      const aiTireTemp=Number.isFinite(a.tireTemp)?a.tireTemp:70;
      a.tireTemp=aiTireTemp+(Math.max(42,Math.min(118,68+tireLoadG*10+(a.braking?3:0)))-aiTireTemp)*Math.min(1,dt*.055);
      a.tireWear=Math.min(1,(Number(a.tireWear)||0)+dt*(.000075+tireLoadG*.000025+(a.braking&&a.speed>60?.00007:0)));
      const aiTireTempGrip=Math.max(.82,1-Math.max(0,Math.abs(a.tireTemp-88)-7)*.0032);
      const aiTireWearGrip=Math.max(.78,1-a.tireWear*.38);
      a.tireGrip=aiTireTempGrip*aiTireWearGrip*aiCarGrip;
      // Corner speed is a conservative tyre/grip limit, with a 4% reserve for sampling and line variation.
      // Skill changes straight-line pace only; it cannot cancel the physical braking limit.
      const cornerTarget=Math.max(12,Math.min(91,
        a.aiBrakeSpeed*Math.sqrt(aiTireTempGrip*aiTireWearGrip*aiCarGrip)
      ));
      const paceTarget=Math.max(12,Math.min(91,91*a.aiSkill*aiCarSpeed));
      let target=Math.min(cornerTarget,paceTarget);
      a.aiTrafficTimer=(Number(a.aiTrafficTimer)||0)+dt;
      const refreshTraffic=a.aiTrafficTimer>=.05;
      if(refreshTraffic)a.aiTrafficTimer=Math.max(0,a.aiTrafficTimer-.05);
      let nearest=a.aiNearestCar;
      if(!nearest||nearest.finish||!Number.isFinite(nearest.progress))nearest=null;
      let nearestGap=nearest?((nearest.progress-a.progress+1)%1)*length:Infinity;
      if(refreshTraffic){
        const trafficCheckStart=performance.now();
        nearest=null;nearestGap=Infinity;
        // Tactical traffic searches run at 20 Hz; the 120 Hz physics step still
        // updates speed, tyre state, lane easing and vehicle positions continuously.
        for(const other of game.ai){
          if(other===a||other.finish||!Number.isFinite(other.progress))continue;
          const gap=((other.progress-a.progress+1)%1)*length;
          if(gap>.25&&gap<nearestGap){nearest=other;nearestGap=gap;}
        }
        if(player&&!player.finish&&Number.isFinite(player.progress)){
          const gap=((player.progress-a.progress+1)%1)*length;
          if(gap>.25&&gap<nearestGap){nearest=player;nearestGap=gap;}
        }
        a.aiNearestCar=nearest;
        if(!Number.isFinite(a.lane))a.lane=0;
        const currentLane=a.lane;
        const trackWidth=Math.max(8,Number(window.GT500Race3D.width)||13);
        const laneLimit=Math.max(0,trackWidth*.5-1.18-.32);
        const passOffset=Math.min(2.70,laneLimit);
        const clampLane=value=>Math.max(-laneLimit,Math.min(laneLimit,value));
        let passTarget=null,passInProgress=false;
        if(nearest&&nearestGap<70){
          const otherLane=Number.isFinite(nearest.lane)?nearest.lane:0;
          const passLeft=clampLane(otherLane-passOffset);
          const passRight=clampLane(otherLane+passOffset);
          const trafficNow=performance.now();
          const laneBlocked=candidate=>{
            for(const other of game.ai){
              if(other===a||other===nearest||other.finish||!Number.isFinite(other.progress))continue;
              aiLaneChecks++;
              const gap=((other.progress-a.progress+1)%1)*length;
              const closeLongitudinal=gap<24||gap>length-10;
              if(closeLongitudinal&&Math.abs((Number(other.lane)||0)-candidate)<2.48)return true;
            }
            if(player&&player!==nearest&&!player.finish&&Number.isFinite(player.progress)){
              aiLaneChecks++;
              const gap=((player.progress-a.progress+1)%1)*length;
              const closeLongitudinal=gap<24||gap>length-10;
              if(closeLongitudinal&&Math.abs((Number(player.lane)||0)-candidate)<2.48)return true;
            }
            if(peerStates&&typeof peerStates.values==='function'){
              for(const peer of peerStates.values()){
                if(trafficNow-(peer.received||0)>2500||!Number.isFinite(peer.progress))continue;
                aiLaneChecks++;
                const gap=((peer.progress-a.progress+1)%1)*length;
                const closeLongitudinal=gap<24||gap>length-10;
                if(closeLongitudinal&&Math.abs((Number(peer.lane)||0)-candidate)<2.48)return true;
              }
            }
            return false;
          };
          const leftBlocked=laneBlocked(passLeft),rightBlocked=laneBlocked(passRight);
          let preferred=currentLane;
          const committedLane=a.overtakeTarget===nearest&&Number.isFinite(a.overtakeTargetLane)
            ?clampLane(a.overtakeTargetLane):null;
          if(committedLane!==null&&!laneBlocked(committedLane))preferred=committedLane;
          else if(leftBlocked&&!rightBlocked)preferred=passRight;
          else if(!leftBlocked&&rightBlocked)preferred=passLeft;
          else if(!leftBlocked&&!rightBlocked){
            const leftScore=Math.abs(passLeft-currentLane),rightScore=Math.abs(passRight-currentLane);
            preferred=leftScore<=rightScore?passLeft:passRight;
          }
          a.overtakeTarget=nearest;
          if(!leftBlocked||!rightBlocked){
            a.overtakeTargetLane=preferred;
            a.laneTarget=preferred;
            passTarget=nearest;
            passInProgress=true;
          }else{
            a.laneTarget=currentLane;
          }
          if(nearestGap<22)target=Math.min(cornerTarget,target+5.5);
        }else if(a.overtakeTarget&&Number.isFinite(a.overtakeTarget.progress)){
          const targetAhead=((a.overtakeTarget.progress-a.progress+1)%1)*length;
          const targetBehind=((a.progress-a.overtakeTarget.progress+1)%1)*length;
          if(targetBehind<9&&targetBehind<targetAhead){
            a.laneTarget=clampLane(Number(a.overtakeTargetLane)||0);
            passTarget=a.overtakeTarget;
            passInProgress=true;
          }else{
            a.overtakeTarget=null;
            a.overtakeTargetLane=0;
            a.laneTarget=0;
          }
        }else{
          a.overtakeTarget=null;
          a.overtakeTargetLane=0;
          a.laneTarget=0;
        }
        a.aiPassTarget=passTarget;
        a.aiPassInProgress=passInProgress;
        if(passInProgress)aiOvertakeCars++;
        aiTrafficCpuMs+=performance.now()-trafficCheckStart;
        a.aiTrafficReady=true;
      }
      nearest=a.aiNearestCar;
      if(!nearest||nearest.finish||!Number.isFinite(nearest.progress)){
        nearest=null;nearestGap=Infinity;
      }else nearestGap=((nearest.progress-a.progress+1)%1)*length;
      const passTarget=a.aiPassTarget===nearest?nearest:null;
      const passInProgress=!!a.aiPassInProgress;
      if(!Number.isFinite(a.laneTarget))a.laneTarget=a.lane;
      // Exponential lane easing is frame-rate independent; committed passes move briskly,
      // while returning to the racing line is deliberately calmer.
      const laneBefore=Number.isFinite(a.lane)?a.lane:0;
      const laneResponse=passInProgress?4.0:1.75;
      const laneAlpha=1-Math.exp(-laneResponse*dt);
      a.lane=laneBefore+(a.laneTarget-laneBefore)*laneAlpha;
      const laneRate=(a.lane-laneBefore)/Math.max(.001,dt);
      const laneVelocityAlpha=1-Math.exp(-dt*9.0);
      const previousLaneVelocity=Number.isFinite(a.laneVelocity)?a.laneVelocity:0;
      a.laneVelocity=previousLaneVelocity+(laneRate-previousLaneVelocity)*laneVelocityAlpha;
      target=Math.max(12,Math.min(93,target));
      // Only wait behind a car while lateral clearance is insufficient.
      // Once 2.48 m of centre separation is reached, continue past instead of braking to a stop.
      if(nearest&&nearestGap<14){
        const otherLane=Number.isFinite(nearest.lane)?nearest.lane:0;
        const passReady=passTarget===nearest&&Math.abs(a.lane-otherLane)>=2.48;
        if(!passReady)target=Math.min(target,Math.max(0,(nearest.speed||0)-4));
      }
      // Match the player's longitudinal acceleration and braking model. AI pace/difficulty
      // changes the requested speed, never grants an artificial acceleration multiplier.
      const speedBefore=Math.max(0,Number(a.speed)||0);
      const referencePower=Math.max(.94,Math.min(1.06,Number(player?.car?.speed)||1));
      const speedRatio=Math.min(1,speedBefore/93);
      const engineAcceleration=11.2*referencePower*(1-.38*speedRatio);
      const rollingDrag=.42+speedBefore*.0028;
      a.braking=target<speedBefore-1.2;
      const nextSpeed=target<speedBefore
        ?Math.max(target,speedBefore-19.5*dt)
        :Math.min(target,speedBefore+Math.max(0,engineAcceleration-rollingDrag)*dt);
      a.speed=nextSpeed;
      a.longitudinalAccel=dt>0?(nextSpeed-speedBefore)/dt:0;
      const old=a.progress;
      a.progress=(a.progress+a.speed*dt/length)%1;
      if(old>.90&&a.progress<.10)a.lap++;
      if(a.lap>game.laps){a.finish=true;a.finishTime=game.elapsed;beginFinishPresentation(a);}
    }
    // Contact collision solve at 60 Hz; main vehicle and tyre physics still run at 120 Hz.
    game.aiCollisionAccumulator=(Number(game.aiCollisionAccumulator)||0)+dt;
    if(game.aiCollisionAccumulator>=1/60){
      game.aiCollisionAccumulator%=1/60;
      resolveAICarContacts();
    }
    const aiUpdateMs=performance.now()-aiUpdateStart;
    game.aiUpdateCpuMs=Number.isFinite(game.aiUpdateCpuMs)
      ?game.aiUpdateCpuMs*.9+aiUpdateMs*.1:aiUpdateMs;
    recordAIPerfWindow('updatePeakMs',aiUpdateMs);
    recordAIPerfWindow('roadPeakMs',aiRoadCpuMs);
    recordAIPerfWindow('trafficPeakMs',aiTrafficCpuMs);
    recordAIPerfWindow('laneChecksPeak',aiLaneChecks);
    recordAIPerfWindow('overtakeCarsPeak',aiOvertakeCars);
    return;
  }
  for(const a of game.ai){if(a.finish)continue;const speedBase=160*a.aiSkill;const look=sampleAt(game.track,a.progress+.0035);const here=sampleAt(game.track,a.progress);const steerErr=Math.atan2(Math.sin(look.angle-here.angle),Math.cos(look.angle-here.angle));const curve=Math.min(1,Math.abs(steerErr)*2.8);const target=speedBase*(1-curve*.27);a.speed+=(target-a.speed)*Math.min(1,dt*1.8);a.progress+=(a.speed*dt/Math.max(1,here.total))%1;const lapDone=(a._lastProgress??a.progress)>.85&&a.progress<.15;if(lapDone)a.lap++;a._lastProgress=a.progress;if(a.lap>game.laps){a.finish=true;a.finishTime=game.elapsed;}}}
function drawCar(ctx,x,y,angle,car,num,ghost=false){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=ghost?.84:1;ctx.shadowColor='#0008';ctx.shadowBlur=7;ctx.fillStyle='#080d12';ctx.fillRect(-13,-9,8,4);ctx.fillRect(6,-9,8,4);ctx.fillRect(-13,5,8,4);ctx.fillRect(6,5,8,4);ctx.shadowBlur=0;ctx.fillStyle=car.color;ctx.beginPath();ctx.moveTo(17,0);ctx.lineTo(9,-7);ctx.lineTo(-7,-7);ctx.lineTo(-14,-4);ctx.lineTo(-16,0);ctx.lineTo(-14,4);ctx.lineTo(-7,7);ctx.lineTo(9,7);ctx.closePath();ctx.fill();ctx.fillStyle=car.accent;ctx.fillRect(-8,-5,13,10);ctx.fillStyle='#172732';ctx.beginPath();ctx.moveTo(4,-5);ctx.lineTo(10,-3);ctx.lineTo(12,0);ctx.lineTo(10,3);ctx.lineTo(4,5);ctx.closePath();ctx.fill();ctx.fillStyle='#f5f6ee';ctx.fillRect(-15,-2,3,4);ctx.fillStyle='#fbfbf4';ctx.font='bold 6px sans-serif';ctx.textAlign='center';ctx.fillText(num||car.no,-1,2);ctx.fillStyle='#111';ctx.fillRect(-12,-8,5,2);ctx.fillRect(-12,6,5,2);ctx.restore();}
let lastTrackMiniMapDraw=0;
let minimapBoundsPath=null,minimapBoundsCache=null;
function drawTrackMiniMap(){
  const now=performance.now();
  if(now-lastTrackMiniMapDraw<100)return;
  lastTrackMiniMapDraw=now;
  const map=$('track-minimap');if(!map||!game?.is3d){if(map)map.classList.add('hidden');return;}
  map.classList.remove('hidden');
  const points=window.GT500Race3D.mapPoints;if(!points||points.length<3)return;
  const ctx=map.getContext('2d');
  if(!ctx)return;
  const w=map.width,h=map.height,pad=13;
  if(minimapBoundsPath!==points){
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(const p of points){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minZ=Math.min(minZ,p[2]);maxZ=Math.max(maxZ,p[2]);}
    minimapBoundsCache={minX,maxX,minZ,maxZ};
    minimapBoundsPath=points;
  }
  const {minX,maxX,minZ,maxZ}=minimapBoundsCache;
  const scale=Math.min((w-pad*2)/(maxX-minX||1),(h-pad*2)/(maxZ-minZ||1));
  const ox=(w-(maxX-minX)*scale)*.5,oy=(h-(maxZ-minZ)*scale)*.5;
  const xy=(x,z)=>[ox+(x-minX)*scale,oy+(maxZ-z)*scale];
  ctx.clearRect(0,0,w,h);ctx.fillStyle='rgba(4,12,18,.86)';ctx.fillRect(0,0,w,h);
  ctx.beginPath();points.forEach((p,i)=>{const q=xy(p[0],p[2]);i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]);});
  ctx.closePath();ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle='#aab6b2';ctx.lineWidth=9;ctx.stroke();
  ctx.strokeStyle='#3c484e';ctx.lineWidth=6;ctx.stroke();
  ctx.strokeStyle='#d9e1dc';ctx.lineWidth=1;ctx.setLineDash([3,4]);ctx.stroke();ctx.setLineDash([]);
  const dot=(x,z,color,r)=>{const q=xy(x,z);ctx.beginPath();ctx.arc(q[0],q[1],r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#08121a';ctx.lineWidth=1.5;ctx.stroke();};
  // AI opponents stay amber; connected online rivals use a bright cyan marker.
  for(const a of game.ai){
     if(a.finish)continue;
     const q=window.GT500Race3D.sampleAtInto
       ?window.GT500Race3D.sampleAtInto(a.progress,a.minimapRoadSample||(a.minimapRoadSample={pos:[0,0,0],tangent:[0,0]}))
       :window.GT500Race3D.sampleAt(a.progress);
     dot(q.pos[0],q.pos[2],'#e0a24b',2.7);
   }
  if(peerStates&&typeof peerStates.values==='function'){
    for(const peer of peerStates.values()){
      if(!peer||now-(peer.received||0)>4500)continue;
      let x=Number(peer.x),z=Number(peer.z);
      if(!Number.isFinite(x)||!Number.isFinite(z)){
        if(!Number.isFinite(peer.progress))continue;
        const sample=window.GT500Race3D.sampleAtInto
          ?window.GT500Race3D.sampleAtInto(peer.progress,peer.minimapRoadSample||(peer.minimapRoadSample={pos:[0,0,0],tangent:[0,0]}))
          :window.GT500Race3D.sampleAt(peer.progress);
        const lane=Number(peer.lane)||0;
        x=sample.pos[0]+sample.tangent[1]*lane;
        z=sample.pos[2]-sample.tangent[0]*lane;
      }
      const q=xy(x,z);
      // Dark outer ring and light inner ring keep online markers distinct on every surface.
      ctx.save();
      ctx.shadowColor='#38dfff';
      ctx.shadowBlur=7;
      ctx.beginPath();ctx.arc(q[0],q[1],4.1,0,Math.PI*2);
      ctx.fillStyle='#28d9f2';ctx.fill();
      ctx.shadowBlur=0;
      ctx.strokeStyle='#e8fbff';ctx.lineWidth=1.25;ctx.stroke();
      ctx.restore();
    }
  }
  if(Number.isFinite(game.player.x)&&Number.isFinite(game.player.z)){
    const p=game.player,q=xy(p.x,p.z),angle=Math.atan2(-Math.cos(p.headingWorld||0),Math.sin(p.headingWorld||0))+Math.PI/2;
    ctx.save();ctx.translate(q[0],q[1]);ctx.rotate(angle);ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(-4.5,5);ctx.lineTo(4.5,5);ctx.closePath();ctx.fillStyle='#ff5454';ctx.fill();ctx.strokeStyle='#08121a';ctx.lineWidth=1.5;ctx.stroke();ctx.restore();
  }
  map.title='コース全体図：赤い矢印=自車、橙=AI、水色=オンライン参加者';
}
let cockpitOverlayReady=false;
function drawCockpitOverlay(enabled,player){
  const canvas=$('cockpit-overlay'),base=$('race-canvas');
  if(!canvas||!base)return;
  if(!enabled){canvas.classList.add('hidden');return;}
  canvas.classList.remove('hidden');
  const w=base.width,h=base.height;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;cockpitOverlayReady=false;}
  if(cockpitOverlayReady)return;
  const ctx=canvas.getContext('2d');
  if(!ctx){canvas.classList.add('hidden');return;}
  ctx.clearRect(0,0,w,h);
  const gradient=(x0,y0,x1,y1,stops)=>{const g=ctx.createLinearGradient(x0,y0,x1,y1);for(const [at,color] of stops)g.addColorStop(at,color);return g;};
  ctx.fillStyle=gradient(0,0,w*.12,h,[[0,'#080d12e8'],[1,'#10182088']]);
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(w*.055,0);ctx.lineTo(w*.145,h);ctx.lineTo(0,h);ctx.closePath();ctx.fill();
  ctx.fillStyle=gradient(w,0,w*.88,h,[[0,'#080d12e8'],[1,'#10182088']]);
  ctx.beginPath();ctx.moveTo(w,0);ctx.lineTo(w*.945,0);ctx.lineTo(w*.855,h);ctx.lineTo(w,h);ctx.closePath();ctx.fill();
  ctx.fillStyle='#111820';
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(w,0);ctx.lineTo(w*.975,h*.018);ctx.quadraticCurveTo(w*.5,h*.035,w*.025,h*.018);ctx.closePath();ctx.fill();
  ctx.fillStyle=gradient(0,h*.76,0,h,[[0,'#26323a'],[.3,'#151d24'],[1,'#070b10']]);
  ctx.beginPath();ctx.moveTo(0,h*.91);ctx.lineTo(w*.14,h*.805);ctx.quadraticCurveTo(w*.5,h*.745,w*.86,h*.805);ctx.lineTo(w,h*.91);ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#65737a';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(w*.13,h*.806);ctx.quadraticCurveTo(w*.5,h*.745,w*.87,h*.806);ctx.stroke();
  // The steering wheel and column are rendered as a live 3D assembly in race3d.js.
  ctx.fillStyle='#aeb7b7';ctx.font='600 '+Math.max(10,h*.018)+'px sans-serif';ctx.textAlign='left';ctx.fillText('DRIVER VIEW',w*.035,h*.075);
  cockpitOverlayReady=true;
}
function updateRaceTelemetry(kmh,gear,rpmRatio,tireTemp=70,tireWear=0){
  $('hud-speed-value').textContent=kmh;
  $('hud-gear-value').textContent=gear;
  $('hud-rpm-fill').style.width=(12+rpmRatio*88)+'%';
  $('hud-rpm-fill').classList.toggle('near-redline',rpmRatio>.88);
  const temp=Number.isFinite(Number(tireTemp))?Number(tireTemp):70;
  const wear=Math.max(0,Math.min(1,Number(tireWear)||0));
  const tireValue=$('hud-tyre-value'),tireFill=$('hud-tyre-fill'),wearValue=$('hud-tyre-wear');
  if(tireValue)tireValue.textContent=Math.round(temp)+'°C';
  if(tireFill){
    tireFill.style.width=(Math.max(0,Math.min(100,(temp-45)/65*100)))+'%';
    tireFill.classList.toggle('tyre-cold',temp<72);
    tireFill.classList.toggle('tyre-hot',temp>108);
  }
  if(wearValue)wearValue.textContent=Math.round(wear*100)+'%';
}
let lastRaceHudUpdate=0;
let lastRenderStatsUpdate=0;
let racePhysicsCpuMs=0,racePhysicsSteps=0;
let raceRendererRecoveryPending=false;
let raceRendererRecoveryAttempts=0,raceRendererRecoveryRetryAt=0;
let raceRendererCanvasRecoveryId=0;
let raceLoopFaultCount=0,raceLoopFaultWindowAt=0;
function showRendererRecoveryFailure(message){
  setRaceLoading(true,'3D画面を復旧できませんでした。レース状態は保持されています。');
  $('race-render-spinner')?.classList.add('hidden');
  $('retry-renderer')?.classList.remove('hidden');
  const diagnostics=$('render-diagnostics');
  if(diagnostics)diagnostics.textContent='描画復旧エラー：'+String(message||'原因不明').slice(0,180);
}
function startRaceRendererCanvasRebuild(message='GPUの描画画面を新しく作り直しています…'){
  const engine=window.GT500Race3D;
  if(!game)return;
  if(typeof engine?.recreateRendererCanvas!=='function'){
    raceRendererRecoveryPending=false;
    showRendererRecoveryFailure('新しいGPU描画画面を作る機能が利用できません。ページを再読み込みしてください。');
    return;
  }
  const recoveryId=++raceRendererCanvasRecoveryId;
  let completed=false;
  raceRendererRecoveryPending=true;
  setRaceLoading(true,message);
  $('retry-renderer')?.classList.add('hidden');
  const timeout=setTimeout(()=>{
    if(recoveryId!==raceRendererCanvasRecoveryId||completed||!game)return;
    raceRendererRecoveryPending=false;
    showRendererRecoveryFailure('GPU描画画面の再構築が25秒以内に完了しませんでした。再試行で古い処理を打ち切れます。');
  },25000);
  Promise.resolve().then(()=>engine.recreateRendererCanvas()).then(()=>{
    if(recoveryId!==raceRendererCanvasRecoveryId)return;
    completed=true;clearTimeout(timeout);
    raceRendererRecoveryPending=false;
    raceRendererRecoveryAttempts=0;raceRendererRecoveryRetryAt=0;
    if(game){game.last=performance.now();game.physicsAccumulator=0;game.aiPhysicsAccumulator=0;game.loopPhysicsSuspended=false;raceLoopFaultCount=0;}
    setRaceLoading(false);
    $('race-note-message').textContent='新しいGPU描画画面でレースを復旧しました。';
  }).catch(error=>{
    if(recoveryId!==raceRendererCanvasRecoveryId||completed)return;
    completed=true;clearTimeout(timeout);
    raceRendererRecoveryPending=false;
    showRendererRecoveryFailure(error?.message||String(error));
  });
}
function requestRaceRendererRecovery(force=false){
  const engine=window.GT500Race3D;
  if(!game||(raceRendererRecoveryPending&&!force))return;
  const recoveryNow=performance.now();
  if(!force&&recoveryNow<raceRendererRecoveryRetryAt)return;
  if(!force){
    raceRendererRecoveryAttempts++;
    raceRendererRecoveryRetryAt=recoveryNow+Math.min(20000,1500*Math.pow(2,Math.min(4,Math.max(0,raceRendererRecoveryAttempts-1))));
  }
  if(engine?.contextLost){
    if(!force)return;
    const requested=engine.requestContextRestore?.();
    if(requested){
      raceRendererRecoveryPending=true;
      setRaceLoading(true,'GPUコンテキストの復帰を再要求しました。ブラウザの復旧を待っています…');
      setTimeout(()=>{
        if(!game||!engine.contextLost||!raceRendererRecoveryPending)return;
        // If Chrome never emits webglcontextrestored, replace the lost canvas and
        // rebuild the renderer instead of leaving the race behind a permanent spinner.
        if(typeof engine.recreateRendererCanvas!=='function'){
          raceRendererRecoveryPending=false;
          showRendererRecoveryFailure('GPUの復旧イベントが戻ってきません。ページを再読み込みしてください。');
          return;
        }
        setRaceLoading(true,'GPUコンテキストを新しい描画画面に切り替えて復旧しています…');
        Promise.resolve(engine.recreateRendererCanvas()).then(()=>{
          raceRendererRecoveryPending=false;
          raceRendererRecoveryAttempts=0;raceRendererRecoveryRetryAt=0;
          if(game){game.last=performance.now();game.physicsAccumulator=0;game.aiPhysicsAccumulator=0;game.loopPhysicsSuspended=false;raceLoopFaultCount=0;}
          setRaceLoading(false);
          $('race-note-message').textContent='GPU描画画面を再構築しました。レースを続行できます。';
        }).catch(error=>{
          raceRendererRecoveryPending=false;
          showRendererRecoveryFailure(error?.message||String(error));
        });
      },6000);
    }else{
      raceRendererRecoveryPending=false;
      showRendererRecoveryFailure('このブラウザからGPUの復旧要求を送れませんでした。ページを再読み込みしてください。');
    }
    return;
  }
  if(engine?.recoveryFailed&&!force)return;
  if(typeof engine?.recoverRenderer!=='function'){
    showRendererRecoveryFailure('復旧機能が読み込まれていません。ページを再読み込みしてください。');
    return;
  }
  raceRendererRecoveryPending=true;
  setRaceLoading(true,'3D描画を再構築しています。レースデータは保持しています…');
  Promise.resolve().then(()=>engine.recoverRenderer()).then(()=>{
    raceRendererRecoveryPending=false;
    if(game){game.last=performance.now();game.physicsAccumulator=0;game.aiPhysicsAccumulator=0;game.loopPhysicsSuspended=false;raceLoopFaultCount=0;}
    setRaceLoading(false);
    $('race-note-message').textContent='3D画面を復旧しました。レースを続行できます。';
  }).catch(error=>{
    raceRendererRecoveryPending=false;
    const retryDelay=Math.min(20000,1500*Math.pow(2,Math.min(4,Math.max(0,raceRendererRecoveryAttempts-1))));
    raceRendererRecoveryRetryAt=performance.now()+retryDelay;
    showRendererRecoveryFailure(error?.message||String(error));
  });
}
window.addEventListener('gt500-renderer-context-lost',()=>{
  if(!game)return;
  raceRendererRecoveryPending=true;
  setRaceLoading(true,'GPUの描画機能が一時停止しました。ブラウザの復旧を待っています…');
  $('race-note-message').textContent='3D画面を復旧中です。レースデータとサウンドは保持しています。';
  // Chrome may never emit webglcontextrestored after a GPU reset. Do not leave
  // the player behind an endless modal: after the browser's restore grace period,
  // rebuild on a fresh canvas automatically while keeping race state in game.
  setTimeout(()=>{
    const engine=window.GT500Race3D;
    if(!game||!raceRendererRecoveryPending||!engine?.contextLost)return;
    if(typeof engine.recreateRendererCanvas!=='function'){
      raceRendererRecoveryPending=false;
      showRendererRecoveryFailure('GPU復旧が戻らず、新しい描画画面を作る機能も利用できません。ページを再読み込みしてください。');
      return;
    }
    startRaceRendererCanvasRebuild('GPUが自動復旧しないため、新しい3D画面を作り直しています…');
  },8000);
});
window.addEventListener('gt500-renderer-context-restoring',()=>{
  if(!game)return;
  raceRendererRecoveryPending=true;
  setRaceLoading(true,'GPUを再初期化し、車両とコースを再転送しています…');
  // A browser may report context restoration while a subsequent model/course
  // upload silently stalls. Do not leave the modal blocking the race forever.
  setTimeout(()=>{
    if(!game||!raceRendererRecoveryPending)return;
    const engine=window.GT500Race3D;
    if(typeof engine?.recreateRendererCanvas!=='function'){
      raceRendererRecoveryPending=false;
      showRendererRecoveryFailure('GPU復旧の再試行機能が利用できません。ページを再読み込みしてください。');
      return;
    }
    startRaceRendererCanvasRebuild('GPU復旧処理が停止したため、描画画面を新しく作り直しています…');
  },20000);
});
window.addEventListener('gt500-renderer-recovery-progress',event=>{
  if(game&&event.detail?.message)setRaceLoading(true,'画面復旧中：'+event.detail.message);
});
window.addEventListener('gt500-renderer-context-recovered',()=>{
  raceRendererRecoveryPending=false;
  raceRendererRecoveryAttempts=0;raceRendererRecoveryRetryAt=0;
  setRaceLoading(false);
  if(game){game.last=performance.now();game.physicsAccumulator=0;game.aiPhysicsAccumulator=0;game.loopPhysicsSuspended=false;raceLoopFaultCount=0;$('race-note-message').textContent='3D画面を復旧しました。レースを続行できます。';}
});
window.addEventListener('gt500-renderer-context-recovery-failed',event=>{
  raceRendererRecoveryPending=false;
  if(game)showRendererRecoveryFailure(event.detail?.message||'WebGL復旧に失敗しました。');
});
$('retry-renderer')?.addEventListener('click',()=>startRaceRendererCanvasRebuild('停止している復旧処理を切り替え、新しいGPU画面を構築しています…'));
function ensureRaceDiagnosticsPanel(){
  let panel=$('render-diagnostics-panel'),diagnostics=$('render-diagnostics');
  if(panel&&diagnostics)return diagnostics;
  const raceScreen=$('race-screen');
  const raceBottom=raceScreen?.querySelector('.race-bottom');
  if(!raceScreen||!raceBottom)return null;
  panel=document.createElement('section');
  panel.id='render-diagnostics-panel';
  panel.className='render-diagnostics-panel';
  panel.setAttribute('aria-label','性能診断');
  const heading=document.createElement('div');
  heading.className='render-diagnostics-heading';
  const eyebrow=document.createElement('span');eyebrow.textContent='PERFORMANCE TELEMETRY';
  const title=document.createElement('strong');title.textContent='性能診断';
  heading.append(eyebrow,title);
  diagnostics=document.createElement('pre');
  diagnostics.id='render-diagnostics';
  diagnostics.className='render-diagnostics';
  diagnostics.setAttribute('role','status');
  diagnostics.setAttribute('aria-live','polite');
  diagnostics.textContent='レース開始後にCPU・AI・描画負荷を計測します…';
  panel.append(heading,diagnostics);
  raceScreen.insertBefore(panel,raceBottom);
  return diagnostics;
}
function refreshDiagnosticsWatchdog(){
  const diagnostics=ensureRaceDiagnosticsPanel();
  if(!diagnostics)return;
  if(!game){
    diagnostics.textContent='性能診断｜レース開始後にCPU・AI・描画負荷を計測します。';
    return;
  }
  const now=performance.now();
  if(now-lastRenderStatsUpdate>1600){
    const engine=window.GT500Race3D;
    const state=engine?.contextLost?'GPUコンテキスト喪失・復旧待ち':
      raceRendererRecoveryPending?'GPU描画エンジンを復旧中':
      '3D描画または診断更新が停止';
    diagnostics.textContent='性能診断｜'+state+'\n診断表示は動作中です。復旧後にCPU・AI・描画負荷の数値を再開します。';
  }
}
setInterval(refreshDiagnosticsWatchdog,700);
function drawRace(){
  if(!game?.is3d)throw new Error('3D専用モードです。2D走行モードは廃止されています。');
  const viewMode=$('camera-mode').value;
  $('race-canvas')?.closest('.game-frame')?.classList.toggle('driver-view-active',viewMode==='driver');
  let rendered=false;
  try{rendered=window.GT500Race3D.render(game,peerStates,viewMode)!==false;}
  catch(error){console.warn('3D renderer failed; attempting in-place recovery:',error);}
  if(!rendered)requestRaceRendererRecovery();
  else{raceRendererRecoveryAttempts=0;raceRendererRecoveryRetryAt=0;}
  const p=game.player;
  drawCockpitOverlay(false,p);
  const hudNow=performance.now();
  if(hudNow-lastRaceHudUpdate>=50){
    lastRaceHudUpdate=hudNow;
    if(hudNow-lastRenderStatsUpdate>=500){
      const diagnostics=$('render-diagnostics');
      const stats=window.GT500Race3D?.getPerformanceStats?.();
      if(diagnostics&&stats){
        lastRenderStatsUpdate=hudNow;
        const gpu=stats.gpuMs===null?'GPU計測非対応':'GPU合計 '+stats.gpuMs.toFixed(1)+'ms';
        const gpuParts=stats.gpuBreakdownMs||{};
        const gpuPartText='GPU内訳｜コース '+(gpuParts.course===null||gpuParts.course===undefined?'—':gpuParts.course.toFixed(1)+'ms')+' ／ 車両 '+(gpuParts.vehicles===null||gpuParts.vehicles===undefined?'—':gpuParts.vehicles.toFixed(1)+'ms')+' ／ エフェクト '+(gpuParts.effects===null||gpuParts.effects===undefined?'—':gpuParts.effects.toFixed(1)+'ms');
        const collision=Number(game.aiCollisionCpuMs)||0,collisionPairs=Number(game.aiCollisionCandidates)||0;
        const aiPerf=game.aiPerfWindow||{};
        const renderer=window.GT500Race3D;
        const gpuContextStatus=renderer?.contextLost?'コンテキスト喪失・復旧待ち':renderer?.ready?'正常':'初期化中／停止';
        const renderCpuText=renderer?.ready?stats.cpuMs.toFixed(1)+'ms (最大 '+(Number(stats.cpuPeakMs)||0).toFixed(1)+'ms)':'停止中（計測不可）';
        const renderError=Number(stats.renderErrorCount)||0;
        const renderErrorText=renderError?' ／ 描画エラー '+renderError+'回'+(stats.lastRenderError?'：'+stats.lastRenderError:''):'';
        const physicsState=game.loopPhysicsSuspended?' ／ 物理更新は安全停止中':'';
        const wheelSaved=Number(stats.wheelBatchSavedDrawCalls)||0;
        const shadowSaved=Number(stats.shadowBatchSavedDrawCalls)||0;
        const batchSaved=wheelSaved+shadowSaved;
        const batchText=' ／ 車輪・影の描画 '+((stats.wheelBatchDrawCalls||0)+(stats.shadowBatchDrawCalls||0))+'回（約'+batchSaved+'回削減）';
        const vehicleText=' ／ 詳細AI '+(stats.detailedOpponents||0)+'台 ／ ラッピング描画 '+(stats.vehicleLiveryPasses||0)+'回';
        const renderTestText=stats.renderTestMode&&stats.renderTestMode!=='none'?' ／ 比較テスト '+(stats.renderTestMode==='ai-livery-off'?'AIラッピングOFF':'景観OFF'):'';
        diagnostics.textContent='GPU状態 '+gpuContextStatus+'\n性能診断｜物理CPU '+racePhysicsCpuMs.toFixed(1)+'ms ('+racePhysicsSteps+' steps) ／ AI更新 '+(Number(game.aiUpdateCpuMs)||0).toFixed(2)+'ms (最大 '+(Number(aiPerf.updatePeakMs)||0).toFixed(2)+'ms)\n追越判断 '+(Number(aiPerf.trafficPeakMs)||0).toFixed(2)+'ms ／ 道路計算 '+(Number(aiPerf.roadPeakMs)||0).toFixed(2)+'ms ／ 車線確認 '+(Number(aiPerf.laneChecksPeak)||0)+'回・追越中 '+(Number(aiPerf.overtakeCarsPeak)||0)+'台\nAI接触 '+collision.toFixed(2)+'ms (最大 '+(Number(aiPerf.contactPeakMs)||0).toFixed(2)+'ms・'+collisionPairs+'組) ／ 3D描画CPU '+renderCpuText+' ／ '+gpu+' ／ 車両 '+stats.visibleCars+'台'+vehicleText+batchText+renderTestText+renderErrorText+physicsState+'\n'+gpuPartText;
      }
    }
    const kmh=Math.round(p.speed*3.6);
    $('lap-value').textContent=Math.min(p.lap,game.laps)+' / '+game.laps;
    updateRaceHud();
    $('hud-draft-indicator')?.classList.toggle('active',!!p.drafting);
    $('time-value').textContent=formatTime(game.elapsed);
    $('speed-value').textContent=kmh;
    const gear=Math.max(1,Math.min(6,Math.floor(Math.max(0,kmh)/55)+1));
    const rpmRatio=Math.max(0,Math.min(1,((kmh-(gear-1)*55)/55)));
    $('gear-value').textContent=gear;
    $('rpm-fill').style.width=(12+rpmRatio*88)+'%';
    updateRaceTelemetry(kmh,gear,rpmRatio,p.tireTemp,p.tireWear);
    $('rpm-fill').classList.toggle('near-redline',rpmRatio>.88);
  }
  drawTrackMiniMap();
}
let lastBroadcast=0;
let adaptiveRenderScale=1;
let adaptiveFrameAverage=16.7;
let adaptiveFrameSamples=0;
let adaptiveLastAdjustment=0;
let adaptiveHoldUntil=0;
function resetAdaptiveRenderScale(){
  adaptiveRenderScale=1;
  adaptiveFrameAverage=16.7;
  adaptiveFrameSamples=0;
  adaptiveLastAdjustment=performance.now();
  adaptiveHoldUntil=adaptiveLastAdjustment+5000;
  window.GT500Race3D?.setAdaptiveScale?.(1);
}
function tuneAdaptiveRenderScale(now,frameMilliseconds){
  if(!game?.is3d)return;
  const sample=Number(frameMilliseconds);
  // Ignore one-off tab switches, debugger pauses and major hitch frames. They are
  // not sustained GPU pressure and must not permanently lower the race resolution.
  if(!Number.isFinite(sample)||sample<7||sample>55)return;
  adaptiveFrameAverage=adaptiveFrameAverage*.90+sample*.10;
  adaptiveFrameSamples++;
  if(adaptiveFrameSamples<30||now<adaptiveHoldUntil||now-adaptiveLastAdjustment<1100)return;

  const stats=window.GT500Race3D?.getPerformanceStats?.();
  const gpuMs=Number(stats?.gpuMs);
  const hasGpuTiming=stats?.gpuTimerSupported&&Number.isFinite(gpuMs)&&gpuMs>0;
  // Prefer actual asynchronous GPU timer data when the browser exposes it. Without
  // that extension, use frame cadence with a wide dead band for common 60 Hz displays.
  const loadMs=hasGpuTiming?gpuMs:adaptiveFrameAverage;
  const overload=hasGpuTiming?20.5:25.0;
  const recovery=hasGpuTiming?17.5:22.5;
  let next=adaptiveRenderScale;
  if(loadMs>overload)next=Math.max(.82,adaptiveRenderScale-.04);
  else if(loadMs<recovery)next=Math.min(1,adaptiveRenderScale+.025);
  if(Math.abs(next-adaptiveRenderScale)<.005)return;
  adaptiveRenderScale=next;
  adaptiveLastAdjustment=now;
  window.GT500Race3D?.setAdaptiveScale?.(adaptiveRenderScale);
}
graphicsQualitySelect?.addEventListener('change',()=>{
  resetAdaptiveRenderScale();
});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)resetAdaptiveRenderScale();
});
$('reset-render-quality')?.addEventListener('click',()=>{
  resetAdaptiveRenderScale();
  const note=$('render-diagnostics');
  if(note)note.textContent='解像度を復元しました。負荷が続く場合のみ、ゆっくり自動調整します。';
});
function loop(now){
  if(!game||paused)return;
  try{
    const rawFrameDt=Math.max(0,(now-game.last)/1000||.016);
    // Measure real frame pacing for the adaptive renderer, but never feed a huge
    // background-tab/resume delta into the simulation.
    tuneAdaptiveRenderScale(now,Math.min(80,rawFrameDt*1000));
    game.last=now;
    const frameDt=Math.min(.05,rawFrameDt);
    if(game.raceActive)game.elapsed=now-game.started;
    const physicsStart=performance.now();
    let steps=0;
    if(!game.finished&&game.raceActive&&!game.loopPhysicsSuspended){
      // Fixed 120 Hz simulation keeps steering, braking and AI consistent across displays.
      // A six-step budget avoids a catch-up spiral on slower Chromebook GPUs.
      game.physicsAccumulator=(game.physicsAccumulator||0)+frameDt;
      const fixedDt=1/120,aiFixedDt=1/60;
      while(game.physicsAccumulator>=fixedDt&&steps<6&&!game.finished){
        if(!game.player.finish)updatePlayer(fixedDt);
        else if(game.is3d)updateFinishPresentation(game.player,fixedDt);
        if(!game.finished&&game.ai?.length){
          // Keep player vehicle physics at 120 Hz, but run the AI simulation at
          // 60 Hz. Race3D interpolates AI poses independently to keep motion smooth.
          game.aiPhysicsAccumulator=(Number(game.aiPhysicsAccumulator)||0)+fixedDt;
          if(game.aiPhysicsAccumulator>=aiFixedDt){
            game.aiPhysicsAccumulator-=aiFixedDt;
            updateAI(aiFixedDt);
          }
        }
        game.physicsAccumulator-=fixedDt;
        steps++;
      }
      // If the device cannot keep up, discard excess backlog rather than freezing
      // the next several frames while trying to simulate old time.
      if(steps===6&&game.physicsAccumulator>=fixedDt)game.physicsAccumulator=game.physicsAccumulator%fixedDt;
    }
    racePhysicsCpuMs=performance.now()-physicsStart;
    racePhysicsSteps=steps;
    window.GT500Race3D?.setSimulationCpuMs?.(racePhysicsCpuMs);
    // The physics still runs at 120 Hz; telemetry storage is sampled at 20 Hz.
    // This avoids formatting/allocating a CSV row on every display frame.
    if(game.raceActive&&!game.player.finish&&now-(game.telemetryLastRecord||0)>=50){
      game.telemetryLastRecord=now;
      try{window.GT500Telemetry?.record(game,now);}
      catch(error){game.telemetryFaulted=true;console.warn('Race telemetry paused after an error:',error);}
    }
    if(!game.soundFaulted){
      try{window.GT500Sound?.update?.(game,peerStates);}
      catch(error){game.soundFaulted=true;console.warn('Race audio updates paused after an error:',error);}
    }
    try{checkRaceFinishPhase(now);}
    catch(error){game.finishPhaseFaulted=true;console.warn('Finish phase update skipped after an error:',error);}
    // Keep simulation at 120 Hz, but cap expensive full-scene rendering at 60 Hz.
    // On 120/144 Hz displays this avoids duplicate GPU work without reducing
    // vehicle detail, circuit geometry, texture quality or physics update rate.
    game.renderAccumulator=(Number(game.renderAccumulator)||0)+frameDt;
    const renderInterval=1/60;
    if(game.renderAccumulator>=renderInterval){
      game.renderAccumulator%=renderInterval;
      try{drawRace();}
      catch(error){
        game.renderUiFaulted=true;
        console.warn('Race HUD/render wrapper recovered from a frame error:',error);
        $('race-note-message').textContent='画面処理の一部でエラーを検知しました。次のフレームで再試行しています。';
      }
    }
    if(game.fromOnline&&now-lastBroadcast>50){
      lastBroadcast=now;const p=game.player;
      try{send({type:'player:state',state:{
        x:p.x||0,y:Number.isFinite(p.roadY)?p.roadY:(p.y||0),z:p.z||0,
        vx:Number(p.vx)||0,vz:Number(p.vz)||0,
        angle:p.angle||0,speed:p.speed,lap:p.lap,progress:p.progress,
        lane:p.lane||0,heading:p.heading||0,headingWorld:p.headingWorld||0,
        brake:Number(p.controls?.brake)||0,
        finished:!!p.finish,finishTime:Number.isFinite(p.finishTime)?p.finishTime:null
      }});}
      catch(error){console.warn('Online state packet was skipped:',error);}
    }
    if(game.finished)return;
    raceLoopFaultCount=0;raceLoopFaultWindowAt=now;
    scheduleRaceFrame();
  }catch(error){
    // Do not permanently cancel requestAnimationFrame after one transient exception.
    // Reset the accumulator and isolate a repeatedly failing physics subsystem while
    // keeping the last valid 3D scene on screen.
    const faultNow=performance.now();
    if(!raceLoopFaultWindowAt||faultNow-raceLoopFaultWindowAt>5000){raceLoopFaultCount=0;raceLoopFaultWindowAt=faultNow;}
    raceLoopFaultCount++;
    console.error('Race frame isolated (attempt '+raceLoopFaultCount+'):',error);
    if(game){
      game.last=faultNow;game.physicsAccumulator=0;game.aiPhysicsAccumulator=0;
      if(raceLoopFaultCount>=3){
        game.loopPhysicsSuspended=true;
        $('race-note-message').textContent='物理更新で連続エラーを検知したため車両位置を保護しています。3D描画の再試行を継続します。';
        requestRaceRendererRecovery();
      }else{
        $('race-note-message').textContent='一時的なフレームエラーを検知しました。レース画面を再試行しています。';
      }
    }
    if(game&&!paused){
      const retryDelay=Math.min(500,60*Math.pow(2,Math.min(3,raceLoopFaultCount-1)));
      const session=raceSessionGeneration;
      setTimeout(()=>{if(session===raceSessionGeneration&&game&&!paused)scheduleRaceFrame();},retryDelay);
    }
  }
}
$('pause-race').addEventListener('click',()=>{if(game&&paused){game.last=performance.now();}});
$('back-to-menu').addEventListener('click',()=>{endRace();});
$('retry-race')?.addEventListener('click',()=>{
  const wasOnline=!!game?.fromOnline,nextMode=game?.mode||mode;
  endRace(null);
  if(wasOnline){
    setMode('online');
    if(isHost)send({type:'race:restart',trackId:selectedTrack.id});
    else lobbyNotice('ルームに戻りました。ホストが再戦を開始するまでお待ちください。');
    return;
  }
  setMode(nextMode);
  startRace(false);
});

loadCareerRecords();renderTracks();renderCars();setMode('ai');setConnection('オフライン（AI走行可能）');window.GT500Race3D?.startShowroom(selectedCar);


// 2025 standard-body model library. Default GLBs are bundled with the game and
// automatically cached in this browser; optional user GLBs remain local overrides.
(() => {
  const status=$('vehicle-model-status');
  const labels={honda:'Honda Civic',toyota:'Toyota Supra',nissan:'Nissan Z'};
  const renderStatus=()=>{
    if(!status||!window.GT500Race3D?.getVehicleModelStatus)return;
    const models=window.GT500Race3D.getVehicleModelStatus();
    const ready=models.filter(model=>model.uploaded);
    status.textContent=ready.length===3
      ?'3車種の標準3D車体を登録済みです。個別のGLB登録は不要です。'
      :models.map(model=>(model.uploaded?'✓ ':model.loaded?'… ':'… ')+labels[model.maker]).join('　')+' — ゲーム内蔵の標準3D車体を準備しています。';
  };
  document.querySelectorAll('[data-vehicle-model]').forEach(input=>{
    input.addEventListener('change',async()=>{
      const file=input.files?.[0],maker=input.dataset.vehicleModel;
      if(!file)return;
      if(status)status.textContent=labels[maker]+' を解析・保存しています…';
      input.disabled=true;
      try{
        const result=await window.GT500Race3D.importVehicleModel(file,maker);
        if(status)status.textContent=labels[maker]+' 登録完了：'+result.vertexCount.toLocaleString()+'頂点／'+result.triangleCount.toLocaleString()+'三角形。端末内に保存しました。';
        renderStatus();
      }catch(error){
        if(status)status.textContent='読み込み失敗：'+(error?.message||String(error));
      }finally{
        input.disabled=false;
        input.value='';
      }
    });
  });
  window.addEventListener('gt500-vehicle-models-ready',renderStatus);
  window.GT500Race3D?.restoreVehicleModels?.().then(renderStatus).catch(error=>{
    if(status)status.textContent='端末保存を確認できません：'+(error?.message||String(error));
  });
  renderStatus();
})();
