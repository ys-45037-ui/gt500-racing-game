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

// Fallback preview outlines; loaded centreline data from race_paths.json replaces these in normal use.
const tracks = [
  {id:'course-a',kicker:'MOBILITY RESORT MOTEGI',name:'モビリティリゾートもてぎ フルコース',desc:'OpenStreetMap由来の中心線と公式コース諸元を反映',length:'4,801.379m',lengthMeters:4801.379,specs:{title:'モビリティリゾートもてぎ コース諸元',displayRows:[['フルコース','4,801.379 m'],['西コース','1,490.361 m'],['東コース','3,422.115 m'],['最大直線長','762 m'],['幅員','12〜15 m'],['周回方向','時計回り'],['コーナー数','右8・左6'],['縦断勾配','4.916%〜4.650%'],['横断勾配','2%〜6%'],['最大高低差','30.4 m'],['標高','180 m']]},roadWidthMeters:13.5,width:42,points:[[.24,.12],[.38,.09],[.46,.10],[.52,.20],[.59,.30],[.64,.31],[.68,.27],[.73,.29],[.75,.39],[.71,.49],[.79,.48],[.91,.31],[.95,.34],[.90,.42],[.76,.57],[.63,.72],[.55,.83],[.49,.72],[.45,.62],[.37,.63],[.31,.55],[.25,.39],[.20,.25],[.24,.12]]},
  {id:'course-b',kicker:'SUZUKA CIRCUIT',name:'鈴鹿サーキット フルコース',desc:'OpenStreetMap中心線と国土地理院の標高データを基にした四輪フルコース',length:'5,807m',lengthMeters:5807,specs:{title:'鈴鹿サーキット コース諸元',sourceLabel:'公式公開情報を参照',displayRows:[['四輪フルコース','5,807 m'],['二輪フルコース','5,821 m'],['東コース','2,243 m'],['西コース','3,475 m'],['周回方向','時計回り'],['幅員','10〜16 m（公式ガイド表記）'],['コーナー数','四輪18／二輪20'],['メインストレート','約800 m'],['ゲーム内標高差（GSI推定）','40.2 m']],sections:[['ホームストレート〜1・2コーナー','ホームストレートからの強いブレーキングが勝負所。並走進入と立ち上がりの位置取りが重要。'],['S字コーナー','左右に切り返す連続コーナー。荷重移動を滑らかに保ち、リズムを崩さず走る必要がある。'],['逆バンク〜ダンロップ','旋回中のライン選択と、次の区間へ向けた速度維持がポイント。'],['デグナーカーブ','進入の判断と縁石の使い方が難しいテクニカル区間。'],['ヘアピン〜200R','低速コーナーで減速し、出口から次の高速区間へ加速する。'],['スプーンカーブ','複合コーナー。前半から後半へのライン取りと出口速度が西ストレートに影響する。'],['西ストレート〜Umamusume 130R','高速区間。高速旋回を安定して抜け、Astemoシケインへの進入に備える。'],['Astemo Chicane（シケイン）','強い減速を伴う追い越し・ブレーキング勝負のポイント。'],['Last Curve（最終コーナー）','ホームストレートへ向けた立ち上がり速度を重視する。']],note:'2026年11月版の鈴鹿サーキット公式コースガイドを参照。3D中心線はOpenStreetMap relation 284570、標高・横断勾配は国土地理院データを基に再構築。画面の40.2mは現在のゲーム用GSI標高プロファイルの範囲で、公式の最大高低差ではありません。路端・縁石・ランオフ・建築物やコース周辺地形の一部はゲーム用近似です。'},roadWidthMeters:13,width:38,points:[[.09,.46],[.11,.38],[.19,.35],[.27,.38],[.36,.40],[.42,.36],[.47,.42],[.49,.55],[.56,.58],[.61,.53],[.64,.35],[.64,.20],[.70,.11],[.76,.19],[.81,.29],[.88,.26],[.94,.16],[.96,.09],[.90,.08],[.82,.14],[.75,.11],[.69,.07],[.61,.17],[.58,.36],[.53,.48],[.48,.52],[.43,.61],[.47,.72],[.55,.75],[.60,.67],[.57,.59],[.48,.59],[.40,.53],[.31,.51],[.22,.55],[.14,.53]]},
  {id:'course-c',kicker:'FUJI SPEEDWAY',name:'富士スピードウェイ',desc:'1,475mのホームストレートと17コーナー。ユーザー提供GPX由来の中心線を使用（公式測量線ではありません）',length:'4,563m',lengthMeters:4563,specs:{title:'富士スピードウェイ コース諸元',displayRows:[['コース全長','4,563 m'],['ショートカット','4,526 m'],['全幅','15〜25 m'],['コーナー数','17（左6・右11）'],['直線数','8'],['最長直線','1,475 m'],['最大下り勾配','10.05%'],['最大上り勾配','8.88%']],sections:[['メインストレート','1,475mのホームストレート。パナソニックオートモーティブコーナーの立ち上がり速度が最高速に影響し、スリップストリームを使った追い越しの舞台になる。'],['TGRコーナー（第1コーナー）','最大のオーバーテイクポイント。複数台が並走して進入するブレーキング勝負とライン取りが見どころ。'],['第2コーナー','TGRコーナーのブレーキング後、急角度で下る10%勾配を右に回り込み、緩いコーナーを加速しながら抜ける。'],['コカ・コーラコーナー','出口が見づらく、アクセルを開けるタイミングが難しい。TGRコーナーからのバトルが続くこともある。'],['100R〜ADVANコーナー','100R出口まで横Gが続き、ADVANコーナーへのブレーキングで横Gの向きが変化する。下って上る難しい区間。'],['ADVANコーナー','フルブレーキングから300R・ダンロップの高速区間へつなぐ。短いブレーキングとロスの少ない立ち上がりが重要。'],['300R','少し上ってからダンロップコーナーへ下る複合コーナー。スムーズな加速がポイント。'],['ダンロップコーナー','コース内で標高が最も低い地点。シケイン形状を抜けると上りのテクニカルセクションが始まる。'],['第13コーナー〜GR Supraコーナー','高速区間とは異なり、アクセルコントロールとライン取りでタイムロスを抑える。'],['GR GTコーナー','複数の走行ラインがあり、ライン選択によってコースオフやタイムロスにつながる難しいコーナー。'],['パナソニックオートモーティブコーナー','出口速度が長いホームストレートの最高速に影響するため、速度を落とさない丁寧なライントレースが重要。']],drivingDataReference:fujiDrivingDataReference,visualTelemetryReference:fujiVisualTelemetryReference,driverViewReference:fujiDriverViewReference,note:'公式公開諸元とユーザー提供の走行参考資料を併用。ゲーム内中心線はユーザー提供の92点GPXを900点に再サンプリングしたもの。全長は公式値との差約0.08%以内ですが、公式測量中心線ではありません。標高もGPX由来で独立した測量照合は未実施。'},roadWidthMeters:18,width:44,points:[[.10,.28],[.12,.19],[.21,.16],[.31,.17],[.37,.19],[.40,.25],[.46,.25],[.50,.18],[.57,.14],[.68,.11],[.78,.12],[.86,.17],[.92,.28],[.93,.42],[.90,.59],[.86,.69],[.82,.64],[.84,.49],[.85,.35],[.82,.31],[.78,.38],[.75,.58],[.70,.69],[.63,.70],[.59,.61],[.58,.48],[.54,.46],[.51,.58],[.49,.73],[.44,.78],[.39,.71],[.37,.55],[.34,.43],[.29,.42],[.26,.55],[.21,.64],[.15,.62],[.11,.50],[.10,.28]]}
];

let selectedTrack = tracks[0];
let selectedCar = cars[0];
let mode = 'ai';
let socket = null;
let myPlayerId = null;
let room = null;
let isHost = false;
let peerStates = new Map();
const MAX_ONLINE_PEERS = 14;
function onlineNumber(state,key,min,max){
  const value=state?.[key];
  if(typeof value!=='number'||!Number.isFinite(value))return undefined;
  return Math.max(min,Math.min(max,value));
}
function sanitizeOnlinePeerState(state){
  if(!state||typeof state!=='object'||Array.isArray(state)||typeof state.id!=='string')return null;
  const id=state.id.trim();
  if(!id||id.length>80)return null;
  const progressValue=onlineNumber(state,'progress',-2,2);
  const x=onlineNumber(state,'x',-20000,20000),z=onlineNumber(state,'z',-20000,20000);
  if(progressValue===undefined&&(x===undefined||z===undefined))return null;
  const validCar=cars.find(car=>car&&car.id===state.carId);
  const clean={
    id,
    name:String(typeof state.name==='string'?state.name:'ONLINE').replace(/[\x00-\x1f]/g,'').slice(0,18)||'ONLINE',
    carId:validCar?.id||cars[0]?.id,
    finished:state.finished===true,
    received:performance.now()
  };
  if(progressValue!==undefined)clean.progress=((progressValue%1)+1)%1;
  if(x!==undefined&&z!==undefined){clean.x=x;clean.z=z;}
  for(const [key,min,max] of [
    ['y',-500,500],['vx',-160,160],['vz',-160,160],['speed',0,160],
    ['lane',-30,30],['heading',-20,20],['headingWorld',-10000,10000],
    ['brake',0,1],['throttle',0,1],['steer',-1,1],['finishTime',0,3600000]
  ]){
    const value=onlineNumber(state,key,min,max);
    if(value!==undefined)clean[key]=value;
  }
  const lap=onlineNumber(state,'lap',0,1000);
  if(lap!==undefined)clean.lap=Math.floor(lap);
  return clean;
}
let game = null;
let startingRace = false;
let paused = false;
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

const sceneTimeSelect=$('scene-time');
const SCENE_TIME_KEY='gt500-scene-time';
const applySceneTime=(value,persist=true)=>{
  const hour=Number(value);
  const valid=[8,12,15.2,17.3].includes(hour)?hour:15.2;
  if(sceneTimeSelect&&sceneTimeSelect.value!==String(valid))sceneTimeSelect.value=String(valid);
  window.GT500Race3D?.setTimeOfDay?.(valid);
  const labels={8:'朝 08:00',12:'正午 12:00',15.2:'午後 15:12',17.3:'夕方 17:18'};
  const note=$('scene-time-note');
  if(note)note.textContent='現在：'+labels[valid]+'。空・太陽光・車体反射を連動させます。';
  if(persist){try{localStorage.setItem(SCENE_TIME_KEY,String(valid));}catch(error){console.warn('環境時間を保存できませんでした:',error);}}
  return valid;
};
try{
  const savedSceneTime=localStorage.getItem(SCENE_TIME_KEY);
  if(sceneTimeSelect&&savedSceneTime!==null)sceneTimeSelect.value=savedSceneTime;
}catch(error){console.warn('保存済み環境時間を読み込めませんでした:',error);}
sceneTimeSelect?.addEventListener('change',()=>applySceneTime(sceneTimeSelect.value));
applySceneTime(sceneTimeSelect?.value||'15.2',false);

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
    $('race-note').textContent='音声を開始できませんでした。ブラウザの音量・サイト設定を確認してください。';
    syncSoundButton();
  }
});
syncSoundButton();

function trackCanvasPath(ctx, track, w, h, offsetX=0, offsetY=0, scale=1) {
  if (Array.isArray(track.mapPath) && track.mapPath.length >= 100) {
    const source = track.mapPath;
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for (const [x,z] of source) {
      minX=Math.min(minX,x); maxX=Math.max(maxX,x);
      minZ=Math.min(minZ,z); maxZ=Math.max(maxZ,z);
    }
    const margin=18;
    const rangeX=Math.max(1,maxX-minX),rangeZ=Math.max(1,maxZ-minZ);
    const fitScale=Math.min((w-margin*2)/rangeX,(h-margin*2)/rangeZ);
    const left=(w-rangeX*fitScale)*.5-minX*fitScale;
    const top=(h-rangeZ*fitScale)*.5+maxZ*fitScale;
    track.previewStrokeWidth=Math.max(8,Math.min(16,fitScale*(track.roadWidthMeters||13)*3));
    const pts=source.map(([x,z])=>[left+x*fitScale,top-z*fitScale]);
    ctx.beginPath(); pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    return pts;
  }
  const pts = track.points.map(([x,y])=>[offsetX+x*w*scale,offsetY+y*h*scale]);
  ctx.beginPath(); pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); return pts;
}
function drawTrack(ctx, track, w, h, small=false) {
  ctx.save();
  ctx.fillStyle = '#d9dfd5'; ctx.fillRect(0,0,w,h);
  // Surrounding greenery and paddock texture.
  for(let i=0;i<90;i++){
    const x=(i*83%997)/997*w, y=(i*137%991)/991*h;
    ctx.fillStyle=i%3===0?'#c3d1bd':'#cbd6c4'; ctx.globalAlpha=.32;
    ctx.beginPath();ctx.arc(x,y,2+(i%4),0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=1;
  const pts=trackCanvasPath(ctx,track,w,h);
  const path=()=>{ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));if(Array.isArray(track.mapPath)&&track.mapPath.length>=100)ctx.closePath();};
  ctx.lineCap='round';ctx.lineJoin='round';
  const roadWidth=Array.isArray(track.mapPath)&&track.mapPath.length>=100?track.previewStrokeWidth:track.width;
  path();ctx.strokeStyle='#566f77';ctx.lineWidth=roadWidth+8;ctx.stroke();
  path();ctx.strokeStyle='#f3f0df';ctx.lineWidth=roadWidth+4;ctx.stroke();
  path();ctx.strokeStyle='#41494e';ctx.lineWidth=roadWidth;ctx.stroke();
  path();ctx.strokeStyle='#555d62';ctx.lineWidth=Math.max(2,roadWidth-4);ctx.stroke();
  path();ctx.strokeStyle='#626b6f';ctx.lineWidth=1;ctx.setLineDash([4,8]);ctx.stroke();ctx.setLineDash([]);
  // Start line near the first segment.
  const [a,b]=pts;const ang=Math.atan2(b[1]-a[1],b[0]-a[0]);
  ctx.save();ctx.translate(a[0]+Math.cos(ang)*10,a[1]+Math.sin(ang)*10);ctx.rotate(ang);ctx.fillStyle='#f7f7f2';ctx.fillRect(-3,-roadWidth*.48,6,roadWidth*.96);ctx.fillStyle='#25292c';for(let k=0;k<5;k++)for(let j=0;j<2;j++)if((k+j)%2===0)ctx.fillRect(-3+k*1.2,-roadWidth*.48+j*roadWidth*.48,1.2,roadWidth*.48);ctx.restore();
  ctx.restore();
}
function paintTrackPreviews(){
  document.querySelectorAll('.track-preview canvas').forEach(c=>{const t=tracks.find(x=>x.id===c.dataset.track);if(!t)return;const ctx=c.getContext('2d');drawTrack(ctx,t,c.width,c.height,true);});
}
async function loadCoursePreviewPaths(){
  try {
    const response=await fetch('./race_paths.json?v=course-preview-reviewed3-20261223',{cache:'no-store'});
    if(!response.ok)throw new Error('コース中心線データを取得できませんでした（HTTP '+response.status+'）。');
    const payload=await response.json();
    const ids={'course-a':'motegi','course-b':'suzuka','course-c':'fuji'};
    for(const track of tracks){
      const points=payload?.courses?.[ids[track.id]];
      if(!Array.isArray(points)||points.length<100||points.some(point=>!Array.isArray(point)||point.length<3||!Number.isFinite(point[0])||!Number.isFinite(point[2]))){
        throw new Error(track.name+'の中心線データが不正です。');
      }
      track.mapPath=points.map(point=>[point[0],point[2]]);
    }
    paintTrackPreviews();
  } catch(error) {
    console.warn('Course preview kept its built-in fallback shape:',error);
  }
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
function renderTracks(){
  $('track-grid').innerHTML=tracks.map((t,i)=>`<button class="track-card ${t.id===selectedTrack.id?'selected':''}" data-track="${t.id}"><span class="select-mark">✓</span><span class="track-preview"><canvas width="500" height="220" data-track="${t.id}"></canvas></span><span class="track-card-body"><span class="track-number">${t.kicker} / ${String(i+1).padStart(2,'0')}</span><strong class="track-title">${t.name}</strong><span class="track-desc">${t.desc}</span></span></button>`).join('');
  document.querySelectorAll('.track-card').forEach(el=>el.addEventListener('click',()=>{selectedTrack=tracks.find(t=>t.id===el.dataset.track);renderTracks();if(room&&isHost)send({type:'player:profile',name:playerName(),carId:selectedCar.id});}));
  paintTrackPreviews();
  renderTrackSpecs();
}
function renderCars(){
  $('car-grid').innerHTML=cars.map(c=>`<button class="car-card ${c.id===selectedCar.id?'selected':''}" data-car="${c.id}" style="--car-color:${c.color}"><span class="car-art"><span class="car-number">${c.no}</span><span class="mini-car"></span><span class="car-maker">${c.manufacturer.toUpperCase()}</span></span><strong class="car-name">${c.name}</strong><span class="car-team">${c.team}</span><span class="car-drivers">${c.drivers}</span><span class="car-spec">${c.tire} · ${c.model}</span></button>`).join('');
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
function connectSocket(){
  if(socket&&(socket.readyState===WebSocket.OPEN||socket.readyState===WebSocket.CONNECTING))return;
  const protocol=location.protocol==='https:'?'wss:':'ws:';
  const url=(location.protocol==='file:')?'ws://localhost:8080':`${protocol}//${location.host}`;
  let nextSocket;
  try{nextSocket=new WebSocket(url);}catch(e){setConnection('オンラインサーバーに接続できません');lobbyNotice('サーバーに接続できません。公開済みサーバー、またはローカルでNode.jsサーバーを起動してください。');return;}
  socket=nextSocket;
  nextSocket.addEventListener('open',()=>{
    if(socket!==nextSocket)return;
    setConnection('オンラインサーバー接続中',true);
    lobbyNotice('接続しました。ルームを作成するか、招待コードを入力してください。');
  });
  nextSocket.addEventListener('message',event=>{
    if(socket!==nextSocket||typeof event.data!=='string'||event.data.length>32768)return;
    try{handleServerMessage(JSON.parse(event.data));}
    catch(error){console.warn('Online message was ignored safely:',error);}
  });
  nextSocket.addEventListener('close',()=>{
    if(socket!==nextSocket)return;
    socket=null;room=null;isHost=false;peerStates.clear();
    setConnection('オンライン未接続');
    lobbyNotice('サーバーとの接続が切れました。オンラインルームに再接続してください。');
    renderLobby();setMode(mode);
  });
  nextSocket.addEventListener('error',()=>{
    if(socket!==nextSocket)return;
    setConnection('接続エラー');
    lobbyNotice('オンライン接続に失敗しました。サーバーURLと公開状態を確認してください。');
  });
}
function send(payload){
  const activeSocket=socket;
  if(!activeSocket||activeSocket.readyState!==WebSocket.OPEN)return false;
  if(payload?.type==='player:state'&&activeSocket.bufferedAmount>65536)return false;
  if(activeSocket.bufferedAmount>524288){
    try{activeSocket.close(1013,'Network congestion');}catch{}
    return false;
  }
  try{activeSocket.send(JSON.stringify(payload));return true;}
  catch(error){console.warn('Online send skipped safely:',error);return false;}
}
function handleServerMessage(m){
  if(m.type==='connected'){myPlayerId=m.playerId;return;}
  if(m.type==='error'){lobbyNotice(m.message);return;}
  if(m.type==='room:created'||m.type==='room:joined'){
    room=m.room;peerStates.clear();
    isHost=!!m.host||room?.hostId===myPlayerId;
    setMode('online');renderLobby();
    lobbyNotice(m.type==='room:created'?'ルームを作成しました。招待コードを友達に共有してください。':'ルームに参加しました。ホストの開始を待っています。');
    return;
  }
  if(m.type==='room:update'){
    room=m.room;
    isHost=room?.hostId===myPlayerId||room?.players?.some(p=>p.id===myPlayerId&&p.isHost);
    const allowedIds=new Set((room?.players||[]).map(player=>player?.id).filter(id=>typeof id==='string'));
    for(const peerId of peerStates.keys())if(!allowedIds.has(peerId))peerStates.delete(peerId);
    renderLobby();return;
  }
  if(m.type==='room:left'){room=null;isHost=false;peerStates.clear();renderLobby();lobbyNotice('ルームから退出しました。');setMode(mode);return;}
  if(m.type==='player:state'){
    const clean=sanitizeOnlinePeerState(m.state);
    if(!clean||clean.id===myPlayerId)return;
    const roster=room?.players;
    if(Array.isArray(roster)&&!roster.some(player=>player?.id===clean.id))return;
    const received=clean.received;
    const previous=peerStates.get(clean.id);
    const canInterpolate=!!previous&&received-(previous.received||0)<500;
    if(clean.progress===undefined)clean.progress=Number.isFinite(previous?.progress)?previous.progress:0;
    const renderPrev=canInterpolate?{
      x:previous.x,z:previous.z,progress:previous.progress,
      headingWorld:previous.headingWorld,heading:previous.heading,lane:previous.lane
    }:null;
    if(!previous&&peerStates.size>=MAX_ONLINE_PEERS){
      let oldestId=null,oldestTime=Infinity;
      for(const [peerId,peer] of peerStates){
        const stamp=Number(peer?.received)||0;
        if(stamp<oldestTime){oldestTime=stamp;oldestId=peerId;}
      }
      if(oldestId!==null)peerStates.delete(oldestId);
    }
    peerStates.set(clean.id,{...clean,renderPrev,
      renderPrevReceived:canInterpolate?previous.received:received});
    return;
  }
  if(m.type==='player:left'){if(typeof m.playerId==='string')peerStates.delete(m.playerId);return;}
  if(m.type==='race:started'){
    room=m.room;peerStates.clear();renderLobby();
    if(!game)startRace(true);
    return;
  }
  if(m.type==='race:finish'){
    const peerId=m.playerId;
    if(typeof peerId!=='string'||peerId===myPlayerId)return;
    if(Array.isArray(room?.players)&&!room.players.some(player=>player?.id===peerId))return;
    const previous=peerStates.get(peerId)||{};
    const roomPlayer=room?.players?.find(p=>p.id===peerId);
    const result=m.result&&typeof m.result==='object'?m.result:{};
    const finishTime=typeof result.time==='number'&&Number.isFinite(result.time)
      ?Math.max(0,Math.min(3600000,result.time)):previous.finishTime;
    const finishLap=typeof result.lap==='number'&&Number.isFinite(result.lap)?Math.floor(result.lap):NaN;
    const received=performance.now();
    const finishCar=m.player?.carId||roomPlayer?.carId||previous.carId||cars[0]?.id;
    peerStates.set(peerId,{
      ...previous,id:peerId,
      name:String(m.player?.name||roomPlayer?.name||previous.name||'ONLINE').slice(0,18),
      carId:cars.some(car=>car.id===finishCar)?finishCar:cars[0]?.id,
      progress:Number.isFinite(previous.progress)?previous.progress:0,
      lap:Number.isFinite(finishLap)?Math.max(0,Math.min(1000,finishLap)):Math.max(Number(previous.lap)||1,(game?.laps||5)+1),
      finished:true,
      finishTime,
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
$('create-room').addEventListener('click',()=>{connectSocket();const go=()=>send({type:'room:create',name:playerName(),carId:selectedCar.id,trackId:selectedTrack.id});if(socket?.readyState===WebSocket.OPEN)go();else socket?.addEventListener('open',go,{once:true});});
$('join-room').addEventListener('click',()=>{connectSocket();const code=$('room-code').value.trim().toUpperCase();if(code.length!==5){lobbyNotice('5文字のルームコードを入力してください。');return;}const go=()=>send({type:'room:join',code,name:playerName(),carId:selectedCar.id});if(socket?.readyState===WebSocket.OPEN)go();else socket?.addEventListener('open',go,{once:true});});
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
  try{
    const audioStart=window.GT500Sound?.start?.();
    if(audioStart&&typeof audioStart.then==='function')audioStart.then(syncSoundButton).catch(error=>console.warn('Audio start was blocked:',error));
    if(fromOnline&&room)selectedTrack=tracks.find(t=>t.id===room.trackId)||selectedTrack;
    // Do not allow the retired simplified chassis to appear as a fallback.
    // All three imported manufacturer bodies are required for the full 15-car grid.
    if(!window.GT500Race3D?.prepareCars)throw new Error('標準3D車体エンジンを初期化できません。ページを再読み込みしてください。');
    $('launch-note').textContent='ゲーム内蔵の3D標準車体を確認しています…';
    await waitForStartup(window.GT500Race3D.prepareCars(cars,selectedCar),30000,'標準車体データの確認');
    window.GT500Race3D?.stopShowroom();
    adaptiveRenderScale=1;adaptiveFrameAverage=16.7;adaptiveFrameSamples=0;adaptiveLastAdjustment=performance.now();
    window.GT500Race3D?.setAdaptiveScale?.(1);
    $('setup-screen').classList.add('hidden');$('race-screen').classList.remove('hidden');
    setRaceLoading(true,'3Dコースの準備を開始しています…');
    const raceCanvas=$('race-canvas'),raceSlot=$('race-canvas-slot');
    if(raceCanvas&&raceSlot&&raceCanvas.parentElement!==raceSlot)raceSlot.appendChild(raceCanvas);
    raceCanvas?.classList.remove('hidden');
    $('race-track-kicker').textContent=(mode==='timeattack'?'タイムアタック · ':'')+selectedTrack.kicker+' · '+selectedTrack.length;
    $('race-track-name').textContent=selectedTrack.name;
    $('race-note').textContent='3Dコース読み込み中…';
    await waitForStartup(window.GT500Race3D.loadCourse(selectedTrack.id,message=>{
      setRaceLoading(true,message);
      $('race-note').textContent=message;
    }),150000,'3Dコースの準備');
    if(!window.GT500Race3D.ready)throw new Error('3D描画エンジンが準備完了状態になりませんでした。');
    setRaceLoading(false);
    $('race-note').textContent='出走車両15台の実車体GLBを準備済み。';
    $('race-canvas')?.classList.remove('hidden');

    const peerNow=performance.now();
    for(const [peerId,peer] of peerStates){
      if(peerNow-(peer.received||0)>4500)peerStates.delete(peerId);
      else{peer.renderPrev=null;peer.renderPrevReceived=peer.received;}
    }
    paused=false;syncPauseButtons();$('finish-overlay').classList.add('hidden');$('race-event')?.classList.add('hidden');$('countdown').classList.remove('hidden');$('countdown').textContent='3';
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
    const player={id:myPlayerId||'local',name:playerName(),car:selectedCar,vx:0,vz:0,longitudinalAccel:0,yawRate:0,controls:{throttle:0,brake:0,steer:0,handbrake:0},progress:startProgress,lane:gridLane,x:startPoint.pos[0]+startRight[0]*gridLane,z:startPoint.pos[2]+startRight[1]*gridLane,speed:0,headingWorld:startPoint.yaw,lap:1,offTrack:0,tireTemp:70,tireWear:0,tireGrip:1,lateralG:0,contactIncidents:0,trackLimitIncidents:0,incidents:0,trackLimitTimer:0,trackLimitActive:false,lastContactIncidentAt:0,finish:false};
    game={track:selectedTrack,player,ai,laps,difficulty,started:0,last:performance.now(),elapsed:0,fromOnline,mode,is3d:true,finished:false,raceActive:false,
      lapStartElapsed:0,sectorStartElapsed:0,sectorIndex:0,sectorTimes:[],bestSectors:[null,null,null],lapTimes:[],bestLap:null,
      finishPhaseStartedAt:null,finishOrderCounter:0};
    previousRacePosition=null;
    window.GT500Telemetry?.reset();
    $('race-note').textContent=mode==='timeattack'?'TIME ATTACK：単独走行です。3つのセクターとベストラップを更新しよう。W/↑アクセル、S/↓ブレーキ、A/Dまたは←/→で操舵。':'3D走行モード：W/↑アクセル、S/↓ブレーキ、A/Dまたは←/→でステアリング。ダートでは減速します。接触と継続的なコース外走行は記録されますが、タイムペナルティはありません。';
    requestAnimationFrame(loop);
    clearInterval(countdownTimer);let n=3;countdownTimer=setInterval(()=>{n--;if(n>0)$('countdown').textContent=String(n);else if(n===0){$('countdown').textContent='GO!';if(game){game.raceActive=true;game.started=performance.now();game.last=game.started;game.lapStartElapsed=0;game.sectorStartElapsed=0;if(paused)game.pauseStartedAt=game.started;}}else{$('countdown').classList.add('hidden');clearInterval(countdownTimer);countdownTimer=0;}},800);
    if(fromOnline&&room)send({type:'player:profile',name:playerName(),carId:selectedCar.id});
  }catch(e){
    clearInterval(countdownTimer);countdownTimer=0;
    setRaceLoading(false);$('countdown')?.classList.add('hidden');
    console.error('3D course load failed; no lower-detail fallback will be used',e);
    window.GT500Sound?.stop?.();
    syncSoundButton();
    game=null;
    $('race-screen').classList.add('hidden');
    $('setup-screen').classList.remove('hidden');
    const failedRaceCanvas=$('race-canvas'),garagePreviewStage=$('garage-preview-stage');
    if(failedRaceCanvas&&garagePreviewStage&&failedRaceCanvas.parentElement!==garagePreviewStage)
      garagePreviewStage.appendChild(failedRaceCanvas);
    failedRaceCanvas?.classList.remove('hidden');
    window.GT500Race3D?.startShowroom(selectedCar);
    const reason=e?.message||String(e);
    $('launch-note').textContent=reason.includes('標準3D車体')
      ?'ゲーム内蔵の標準3D車体を準備できませんでした。ページを再読み込みして再試行してください。原因：'+reason
      :'3Dレースの準備に失敗しました。画質を下げずに再試行できます。原因：'+reason;
    $('race-note').textContent='3Dコースの読み込みに失敗しました：'+reason;
  }finally{startingRace=false;}
}
function endRace(message='レースを終了しました。'){
  clearInterval(countdownTimer);countdownTimer=0;
  setRaceLoading(false);
  if(!game)return;
  const raceScreen=$('race-screen');
  raceScreen?.classList.remove('is-immersive');
  if(document.fullscreenElement&&document.exitFullscreen){
    try{document.exitFullscreen().catch(error=>console.info('Fullscreen exit skipped:',error));}catch(error){console.info('Fullscreen exit skipped:',error);}
  }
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
    if(!peer||typeof peer!=='object')continue;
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
  if(previousRacePosition!==null&&player&&player.position<previousRacePosition)notifyRaceEvent(`オーバーテイク  ·  順位 ${player.position}位`,'success');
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
    notifyRaceEvent(`セクター${sectorNumber}  ·  ${formatTime(sectorTime)}${isBest?'  ·  自己ベスト':''}`,isBest?'success':'info');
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
  notifyRaceEvent(`周回 ${lapNumber}  ·  ${formatTime(lapTime)}${isBest?'  ·  自己ベスト':''}`,isBest?'success':'info');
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
  notifyRaceEvent('チェッカーフラッグ  ·  他のマシンは走行中','success');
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
  if((Number(game.player.incidents)||0)===0)careerRecords.cleanRaces=(careerRecords.cleanRaces||0)+1;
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
  const contacts=Number(game.player.contactIncidents)||0,trackLimits=Number(game.player.trackLimitIncidents)||0;
  const drivingStatus=(contacts+trackLimits)===0?'クリーンレース':'接触 '+contacts+'回 · コース外 '+trackLimits+'回';
  $('results-summary').textContent=`最終順位 ${player?.position||'-'}位 / ${results.length}台  ·  ${game.player.finishTime!==undefined?formatTime(game.player.finishTime):formatTime(game.elapsed)}  ·  ベストラップ ${record}  ·  ${drivingStatus}`;
  const lapHistory=game.lapTimes?.length?`ラップタイム  ${game.lapTimes.map(l=>`${l.lap}周目 ${formatTime(l.time)}`).join('   ·   ')}`:'ラップタイムを記録できませんでした。';
  const sectorHistory=(game.bestSectors||[]).map((time,index)=>`S${index+1} ${Number.isFinite(time)?formatTime(time):'--:--.---'}`).join('   ·   ');
  $('results-best-lap').textContent=lapHistory+`   |   ベストセクター  ${sectorHistory}`;
}
function finalizeRace(){
  if(!game||game.finished)return;
  clearInterval(countdownTimer);countdownTimer=0;
  game.finished=true;const results=getRaceStandings();game.results=results;saveCareerResult(results);
  window.GT500Sound?.stop?.();syncSoundButton();renderRaceResults(results);
  $('finish-overlay').classList.remove('hidden');
  $('finish-title').textContent=game.mode==='timeattack'?'タイムアタック完了':results[0]?.isPlayer?'レース優勝':'レース結果';
  $('finish-subtitle').textContent=`${game.track.name}  ·  ${game.mode==='timeattack'?'タイムアタック':game.laps+'周'}  ·  ${results.length}台出走`;
  $('race-note').textContent='チェッカーフラッグ。走行結果とベストラップを保存しました。';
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
function syncPauseButtons(){
  const label=paused?'再開':'一時停止';
  const desktopPause=$('pause-race'),mobilePause=$('pause-race-mobile');
  if(desktopPause)desktopPause.textContent=label;
  if(mobilePause){
    mobilePause.textContent=paused?'▶ 再開':'⏸ 一時停止';
    mobilePause.setAttribute('aria-label',paused?'レースを再開':'レースを一時停止');
    mobilePause.setAttribute('aria-pressed',String(paused));
    mobilePause.title=label;
  }
}
function toggleRacePause(){
  if(!game||!game.raceActive||game.finished)return;
  paused=!paused;
  syncPauseButtons();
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
    window.GT500Sound?.resume?.().then(syncSoundButton).catch(error=>console.warn('Audio resume was blocked:',error));
    requestAnimationFrame(loop);
  }
}
$('pause-race')?.addEventListener('click',toggleRacePause);
$('pause-race-mobile')?.addEventListener('click',toggleRacePause);
const keys=new Set();
window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys.add(e.key.toLowerCase());});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
function clearRaceInputs(){keys.clear();touchInput={left:false,right:false,gas:false,brake:false};}
function pauseWhenUnfocused(){
  clearRaceInputs();
  if(game&&!paused){
    paused=true;
    syncPauseButtons();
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
function bindHold(id,key){const el=$(id);if(!el)return;const down=e=>{e.preventDefault();touchInput[key]=true;el.classList.add('is-pressed');try{el.setPointerCapture(e.pointerId);}catch(_){}};const up=e=>{e.preventDefault();touchInput[key]=false;el.classList.remove('is-pressed');};el.addEventListener('pointerdown',down);['pointerup','pointercancel','lostpointercapture'].forEach(ev=>el.addEventListener(ev,up));}
bindHold('touch-left','left');bindHold('touch-right','right');bindHold('touch-gas','gas');bindHold('touch-brake','brake');
let gyroEnabled=false,gyroSteer=0,gyroCenter=null,gyroLastRaw=null,gyroEventsSeen=0,gyroLastUpdateAt=0;
const GYRO_DEAD_ZONE_DEG=4;
const GYRO_FULL_STEER_DEG=24;
function clampGyro(value,min=0,max=1){return Math.max(min,Math.min(max,value));}
function updateGyroSteeringMeter(){
  const amount=clampGyro(gyroSteer,-1,1);
  const magnitude=Math.abs(amount);
  const fill=$('gyro-steering-fill');
  const marker=$('gyro-steering-marker');
  const value=$('gyro-steering-value');
  const meter=$('gyro-steering-meter');
  if(fill){
    fill.style.left=`${amount<0?50-magnitude*45:50}%`;
    fill.style.width=`${magnitude*45}%`;
  }
  if(marker)marker.style.left=`${50+amount*45}%`;
  const label=magnitude<.015?'中央':`${amount>0?'右':'左'} ${Math.round(magnitude*100)}%`;
  if(value)value.textContent=label;
  if(meter){
    meter.setAttribute('aria-valuenow',String(Math.round(amount*100)));
    meter.setAttribute('aria-valuetext',label);
  }
}
function readDeviceTilt(event){
  // Convert device axes into the screen's horizontal tilt axis. iOS Safari may
  // expose window.orientation even when screen.orientation.angle remains zero.
  const legacyAngle=Number(window.orientation);
  const screenAngle=Number(screen.orientation?.angle);
  const angle=Math.abs(legacyAngle)===90?legacyAngle:
    (Math.abs(screenAngle)===90?screenAngle:0);
  const landscape=Math.abs(angle)===90 ||
    (angle===0&&window.matchMedia?.('(orientation: landscape)').matches);
  let raw;
  if(landscape){
    const beta=Number(event.beta);
    if(!Number.isFinite(beta))return;
    raw=angle<0?beta:-beta;
  }else{
    raw=Number(event.gamma);
    if(!Number.isFinite(raw))return;
  }
  gyroLastRaw=raw;gyroEventsSeen++;
  if(gyroCenter===null)gyroCenter=raw;
  // Treat the calibrated hold position as zero and avoid angle-wrap jumps.
  const delta=((raw-gyroCenter+540)%360)-180;
  const absDelta=Math.abs(delta);
  // Keep the 4-degree straight-ahead zone, then build steering progressively.
  const normalized=clampGyro((absDelta-GYRO_DEAD_ZONE_DEG)/
    (GYRO_FULL_STEER_DEG-GYRO_DEAD_ZONE_DEG));
  const progressive=normalized*(.38+.62*normalized);
  // Positive screen-horizontal tilt maps to positive (right) steering.
  const target=Math.sign(delta)*progressive;
  // Time-based filtering keeps the wheel smooth even when sensor event rates vary.
  const now=performance.now();
  const elapsed=gyroLastUpdateAt?clampGyro((now-gyroLastUpdateAt)/1000,.005,.1):1/60;
  gyroLastUpdateAt=now;
  const timeConstant=Math.abs(target)<Math.abs(gyroSteer)?.12:.18;
  const blend=1-Math.exp(-elapsed/timeConstant);
  gyroSteer+=(target-gyroSteer)*blend;
  if(absDelta<=GYRO_DEAD_ZONE_DEG&&Math.abs(gyroSteer)<.004)gyroSteer=0;
  updateGyroSteeringMeter();
}
function gyroStatus(message){const el=$('gyro-status');if(el)el.textContent=message;}
function onGyroToggle(){
  if(gyroEnabled){
    gyroEnabled=false;gyroSteer=0;gyroCenter=null;gyroLastUpdateAt=0;steeringMode='buttons';updateGyroSteeringMeter();syncSteeringModeUI();
    window.removeEventListener('deviceorientation',readDeviceTilt);
    gyroStatus('ジャイロ OFF · 左右ボタンでも操作できます');
    return;
  }
  const enable=async()=>{
    try{
      if(typeof DeviceOrientationEvent==='undefined'){
        gyroStatus('この端末・ブラウザは傾きセンサーに対応していません');
        return;
      }
      if(typeof DeviceOrientationEvent.requestPermission==='function'){
        const permission=await DeviceOrientationEvent.requestPermission();
        if(permission!=='granted'){gyroStatus('センサーの使用が許可されませんでした');return;}
      }
      gyroEnabled=true;gyroCenter=null;gyroSteer=0;gyroEventsSeen=0;gyroLastUpdateAt=0;updateGyroSteeringMeter();
      window.addEventListener('deviceorientation',readDeviceTilt,{passive:true});
      gyroStatus('スマホを水平に持ち「中央合わせ」を押してね');
    }catch(error){
      console.warn('ジャイロを有効化できませんでした:',error);
      gyroStatus('センサーを開始できませんでした。HTTPSとブラウザ権限を確認してください');
    }
  };
  enable();
}
$('gyro-calibrate')?.addEventListener('click',()=>{
  if(!gyroEnabled){gyroStatus('先にジャイロを有効化してください');return;}
  if(gyroLastRaw===null){gyroStatus('端末を少し動かしてセンサーを確認してください');return;}
  gyroCenter=gyroLastRaw;gyroSteer=0;gyroLastUpdateAt=performance.now();updateGyroSteeringMeter();
  gyroStatus('中央合わせ完了 · 中央4°以内は直進、4°超から徐々に操舵（約24°で最大）');
});
let steeringMode='buttons';
function syncSteeringModeUI(){
  const buttons=$('steering-mode-buttons'),gyro=$('steering-mode-gyro');
  if(buttons){buttons.setAttribute('aria-pressed',String(steeringMode==='buttons'));buttons.classList.toggle('is-selected',steeringMode==='buttons');}
  if(gyro){gyro.setAttribute('aria-pressed',String(steeringMode==='gyro'));gyro.classList.toggle('is-selected',steeringMode==='gyro');}
  document.querySelectorAll('.steering-touch-button').forEach(el=>{el.hidden=steeringMode!=='buttons';});
  const calibrate=$('gyro-calibrate'),meter=$('gyro-steering-meter');
  if(calibrate)calibrate.hidden=steeringMode!=='gyro';
  if(meter)meter.hidden=steeringMode!=='gyro';
  if(steeringMode==='buttons')gyroStatus('ボタン操作 · 画面上の← → またはキーボードで操舵');
}
$('steering-mode-buttons')?.addEventListener('click',()=>{steeringMode='buttons';gyroSteer=0;updateGyroSteeringMeter();syncSteeringModeUI();});
$('steering-mode-gyro')?.addEventListener('click',()=>{
  steeringMode='gyro';syncSteeringModeUI();
  if(!gyroEnabled)onGyroToggle();
  else gyroStatus('ジャイロ操作 · 普段の持ち方で中央合わせをしてください');
});
function inputState(){
  const directional=(keys.has('a')||keys.has('arrowleft')||touchInput.left?1:0)-(keys.has('d')||keys.has('arrowright')||touchInput.right?1:0);
  const steer=steeringMode==='gyro'?(gyroEnabled?gyroSteer:0):directional;
  return{gas:keys.has('w')||keys.has('arrowup')||touchInput.gas,
    brake:keys.has('s')||keys.has('arrowdown')||touchInput.brake,
    left:steer>0,right:steer<0,steer,
    hand:keys.has(' ')};
}
syncSteeringModeUI();
function recordPlayerIncident(kind,severity=0){
  const player=game?.player;
  if(!player)return false;
  const now=performance.now();
  if(kind==='contact'){
    if(now-(Number(player.lastContactIncidentAt)||0)<900)return false;
    player.lastContactIncidentAt=now;
    player.contactIncidents=(Number(player.contactIncidents)||0)+1;
    const level=severity>=10?'強い接触':'車体接触';
    notifyRaceEvent(`レースコントロール：${level}を記録 · タイム加算なし`,'warning');
  }else if(kind==='track'){
    player.trackLimitIncidents=(Number(player.trackLimitIncidents)||0)+1;
    notifyRaceEvent('レースコントロール：コース外走行を記録 · タイム加算なし','warning');
  }else return false;
  player.incidents=(Number(player.contactIncidents)||0)+(Number(player.trackLimitIncidents)||0);
  return true;
}
function resolvePlayerCarContacts(player,dt){
  if(!game?.is3d||!player||!Array.isArray(game.ai))return;
  const halfLength=2.34,halfWidth=1.18;
  const py=Number.isFinite(player.roadY)?player.roadY:0;
  const ph=Number.isFinite(player.headingWorld)?player.headingWorld:0;
  const pfx=Math.sin(ph),pfz=Math.cos(ph),prx=Math.cos(ph),prz=-Math.sin(ph);
  for(const rival of game.ai){
    if(!rival||rival.finish||!Number.isFinite(rival.progress))continue;
    const sample=window.GT500Race3D.sampleAt(rival.progress,getReusableRoadSample(rival,'playerContactRoadSample'));
    if(Math.abs(py-sample.pos[1])>1.35)continue;
    const rfx=sample.tangent[0],rfz=sample.tangent[1],rrx=sample.tangent[1],rrz=-sample.tangent[0];
    const rx=sample.pos[0]+rrx*(Number(rival.lane)||0),rz=sample.pos[2]+rrz*(Number(rival.lane)||0);
    let dx=player.x-rx,dz=player.z-rz,minOverlap=Infinity,nx=0,nz=0,separated=false;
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
    if(minOverlap>.08&&Math.abs(relNormal)>3.2)recordPlayerIncident('contact',Math.abs(relNormal));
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
      const road=window.GT500Race3D.sampleAt(peerProgress,getReusableRoadSample(peer,'playerContactRoadSample'));
      if(Math.abs(py-road.pos[1])>1.35)continue;
      const yaw=Number.isFinite(peer.headingWorld)?peer.headingWorld:road.yaw;
      const rfx=Math.sin(yaw),rfz=Math.cos(yaw),rrx=Math.cos(yaw),rrz=-Math.sin(yaw);
      let dx=player.x-peer.x,dz=player.z-peer.z,minOverlap=Infinity,nx=0,nz=0,separated=false;
      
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
      if(minOverlap>.08&&Math.abs(relNormal)>3.2)recordPlayerIncident('contact',Math.abs(relNormal));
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
function updatePlayer(dt){
  if(game?.is3d){
    const p=game.player,inp=inputState(),width=window.GT500Race3D.width;
    if(p.finish)return;
    // Preserve the previous fixed-step pose for smooth render interpolation at any display refresh rate.
    p.renderPrevX=p.x;p.renderPrevZ=p.z;
    p.renderPrevYaw=Number.isFinite(p.headingWorld)?p.headingWorld:0;
    p.renderPrevProgress=Number.isFinite(p.progress)?p.progress:0;
    p.renderPrevRoadYValid=Number.isFinite(p.roadY);
    p.renderPrevRoadY=p.renderPrevRoadYValid?p.roadY:0;
    p.collisionFxCooldown=Math.max(0,(Number(p.collisionFxCooldown)||0)-dt);
    p.collisionPulse=Math.max(0,(Number(p.collisionPulse)||0)-dt*3.8);
    const steer=Number.isFinite(inp.steer)?inp.steer:(inp.left?1:0)-(inp.right?1:0);
    p.headingWorld=Number.isFinite(p.headingWorld)?p.headingWorld:window.GT500Race3D.sampleAt(p.progress,getReusableRoadSample(p,'physicsRoadSample')).yaw;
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
    const smoothCommand=(current,target,rate)=>current+(target-current)*(1-Math.exp(-dt*rate));
    p.throttleCommand=smoothCommand(Number(p.throttleCommand)||0,inp.gas?1:0,inp.gas?13.5:11.0);
    p.brakeCommand=smoothCommand(Number(p.brakeCommand)||0,inp.brake?1:0,inp.brake?20.0:13.0);
    p.handbrakeCommand=smoothCommand(Number(p.handbrakeCommand)||0,inp.hand?1:0,inp.hand?18.0:14.0);
    // Drafting is strongest in the wake of a car directly ahead and fades with
    // distance or lateral offset. Include fresh online cars as well as AI traffic.
    let draftFactor=0;
    const trackLength=window.GT500Race3D.length;
    const considerDraft=other=>{
      if(!other||!Number.isFinite(Number(other.progress)))return;
      const gap=((Number(other.progress)-p.progress+1)%1)*trackLength;
      if(gap<=3||gap>=28)return;
      const laneGap=Math.abs((Number(other.lane)||0)-(Number(p.lane)||0));
      if(laneGap>=5)return;
      const strength=(1-(gap-3)/25)*(1-laneGap/5)*.085;
      if(strength>draftFactor)draftFactor=strength;
    };
    for(const rival of game.ai||[])if(!rival.finish)considerDraft(rival);
    const peerNow=performance.now();
    for(const peer of peerStates.values())if(peer&&typeof peer==='object'&&peerNow-(peer.received||0)<2500)considerDraft(peer);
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
    p.controls={throttle:p.throttleCommand,brake:p.brakeCommand,
      steer:p.steerCommand,handbrake:p.handbrakeCommand};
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

    const before=window.GT500Race3D.projectPosition(p.x,p.z,p.progress);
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
    // Signed lateral G drives the exterior chassis roll without adding render-loop simulation work.
    p.lateralG=Math.max(-3,Math.min(3,(p.yawRate*forward)/9.81));

    let projected=window.GT500Race3D.projectPosition(p.x,p.z,p.progress);
    // Guardrail contact uses the car's half-width: the body, not its centre,
    // reaches the barrier first. A damped rebound prevents tunnelling through it.
    const fenceLimit=edge+10-1.18;
    if(projected.distance>fenceLimit){
      const dx=p.x-projected.centerX,dz=p.z-projected.centerZ,len=Math.hypot(dx,dz)||1,nx=dx/len,nz=dz/len;
      p.x=projected.centerX+nx*fenceLimit;
      p.z=projected.centerZ+nz*fenceLimit;
      const outward=p.vx*nx+p.vz*nz;
      if(outward>0){
        if(outward>3.2)recordPlayerIncident('contact',outward);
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
      projected=window.GT500Race3D.projectPosition(p.x,p.z,p.progress);
    }
    const old=p.progress;
    p.progress=projected.progress;
    recordPlayerSector(old,p.progress);
    p.lane=projected.lane;
    p.roadY=Number.isFinite(projected.y)?projected.y:p.roadY;
    const gravel=Math.max(0,projected.distance-edge);
    // Record one track-limit event per excursion after a sustained crossing.
    // This is race-control feedback only: it never adds time or changes classification.
    if(gravel>.42){
      p.trackLimitTimer=(Number(p.trackLimitTimer)||0)+dt;
      if(!p.trackLimitActive&&p.trackLimitTimer>=.32){
        p.trackLimitActive=true;
        recordPlayerIncident('track');
      }
    }else if(gravel<.12){
      p.trackLimitTimer=0;
      p.trackLimitActive=false;
    }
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
  const steer=Number.isFinite(inp.steer)?inp.steer:(inp.left?1:0)-(inp.right?1:0);const steering=(.65+Math.min(speed/200,1)*1.05)*(inp.hand?1.25:1);p.angle+=steer*steering*dt*(speed/75+0.12)*(speed>1?1:0);p.x+=Math.cos(p.angle)*speed*dt;p.y+=Math.sin(p.angle)*speed*dt;
  const nearAfter=nearestOnTrack(p.x,p.y,game.track);const onAfter=nearAfter.d<game.track.width*.56;if(!onAfter){speed*=Math.pow(.78,dt*60);p.offTrack=Math.min(1,p.offTrack+dt);}else p.offTrack=Math.max(0,p.offTrack-dt*2);
  p.speed=speed*(onAfter?1:.86);const projected=nearAfter.progress;const old=p.progress;p.progress=projected;recordPlayerSector(old,p.progress);if(old>.85&&projected<.15&&p.speed>30){p.lap++;completePlayerLap();if(p.lap>game.laps)finishRace();}
  if(p.x<0||p.x>1200||p.y<0||p.y>720){p.x=Math.max(20,Math.min(1180,p.x));p.y=Math.max(20,Math.min(700,p.y));p.speed*=.3;}
}
function getReusableRoadSample(owner,key){
  let sample=owner?.[key];
  if(!sample){
    sample={pos:[0,0,0],tangent:[0,0]};
    if(owner)owner[key]=sample;
  }
  return sample;
}
function resolveAICarContacts(){
  if(!game?.is3d||!Array.isArray(game.ai)||game.ai.length<2)return;
  const halfLength=2.34,halfWidth=1.18,length=window.GT500Race3D.length;
  // Reuse one contact sample per AI and one fixed array for the whole race.
  const samples=game.aiContactSamples||(game.aiContactSamples=new Array(game.ai.length));
  samples.length=game.ai.length;
  for(let index=0;index<game.ai.length;index++){
    const entry=game.ai[index];
    samples[index]=entry&&!entry.finish&&Number.isFinite(entry.progress)
      ?window.GT500Race3D.sampleAt(entry.progress,getReusableRoadSample(entry,'contactRoadSample')):null;
  }
  for(let i=0;i<game.ai.length;i++){
    const a=game.ai[i];
    if(!a||a.finish||!Number.isFinite(a.progress))continue;
    let sa=samples[i];
    if(!sa)continue;
    let afx=sa.tangent[0],afz=sa.tangent[1],arx=sa.tangent[1],arz=-sa.tangent[0];
    for(let j=i+1;j<game.ai.length;j++){
      const b=game.ai[j];
      if(!b||b.finish||!Number.isFinite(b.progress))continue;
      const sb=samples[j];
      if(!sb||Math.abs(sa.pos[1]-sb.pos[1])>1.35)continue;
      const bfx=sb.tangent[0],bfz=sb.tangent[1],brx=sb.tangent[1],brz=-sb.tangent[0];
      let dx=sa.pos[0]+arx*(Number(a.lane)||0)-sb.pos[0]-brx*(Number(b.lane)||0);
      let dz=sa.pos[2]+arz*(Number(a.lane)||0)-sb.pos[2]-brz*(Number(b.lane)||0);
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
      a.lane=(Number(a.lane)||0)+shax*arx+shaz*arz;
      b.progress=(b.progress+(-shax*bfx-shaz*bfz)/length+1)%1;
      b.lane=(Number(b.lane)||0)-shax*brx-shaz*brz;
      const av=Number(a.speed)||0,bv=Number(b.speed)||0;
      const relative=(av*afx-bv*bfx)*nx+(av*afz-bv*bfz)*nz;
      if(relative<0){
        const impulse=-relative*.59;
        a.speed=Math.max(0,av+impulse*(nx*afx+nz*afz));
        b.speed=Math.max(0,bv-impulse*(nx*bfx+nz*bfz));
      }
      // Refresh both samples immediately after positional correction. These same
      // values also anchor any collision sparks, so each road projection is reused.
      sa=window.GT500Race3D.sampleAt(a.progress,getReusableRoadSample(a,'contactRoadSample'));
      const correctedB=window.GT500Race3D.sampleAt(b.progress,getReusableRoadSample(b,'contactRoadSample'));
      samples[i]=sa;samples[j]=correctedB;
      if(minOverlap>.06&&(Math.abs(relative)>1.2||Math.max(av,bv)>18)){
        const energy=Math.min(1,Math.max(Math.abs(relative)/24,minOverlap/1.5));
        if((Number(a.collisionFxCooldown)||0)<=0){
          a.collisionFxPending=true;a.collisionFxX=sa.pos[0]+sa.tangent[1]*(Number(a.lane)||0);
          a.collisionFxZ=sa.pos[2]-sa.tangent[0]*(Number(a.lane)||0);
          a.collisionFxNX=-nx;a.collisionFxNZ=-nz;a.collisionFxStrength=energy;a.collisionFxCooldown=.14;
        }
        if((Number(b.collisionFxCooldown)||0)<=0){
          b.collisionFxPending=true;b.collisionFxX=correctedB.pos[0]+correctedB.tangent[1]*(Number(b.lane)||0);
          b.collisionFxZ=correctedB.pos[2]-correctedB.tangent[0]*(Number(b.lane)||0);
          b.collisionFxNX=nx;b.collisionFxNZ=nz;b.collisionFxStrength=energy;b.collisionFxCooldown=.14;
        }
      }
      afx=sa.tangent[0];afz=sa.tangent[1];arx=sa.tangent[1];arz=-sa.tangent[0];
    }
  }
}
function updateAI(dt){
  if(game?.is3d){
    const length=window.GT500Race3D.length;
    const player=game.player;
    for(const a of game.ai){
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
        a.aiCurveTimer=0;
        const curveData=window.GT500Race3D.sampleAICurve?.(
          a.progress,a.aiCurveSample||(a.aiCurveSample={})
        );
        if(curveData){
          a.aiCurvature=curveData.curvature;
          a.aiCornerSpeed=curveData.cornerSpeed;
          a.aiBrakeSpeed=curveData.brakeSpeed;
        }else{
          // Safe fallback for an incomplete/older course profile.
          const lookAheadStep=18,lookAheadCount=10;
          let roadSamples=a.aiRoadSamples;
          if(!roadSamples){
            roadSamples=new Array(lookAheadCount+1);
            for(let step=0;step<=lookAheadCount;step++)
              roadSamples[step]={pos:[0,0,0],tangent:[0,0]};
            a.aiRoadSamples=roadSamples;
          }
          for(let step=0;step<=lookAheadCount;step++)
            roadSamples[step]=window.GT500Race3D.sampleAt(a.progress+step*lookAheadStep/length,roadSamples[step]);
          let localCurvature=.00018,brakeSafeSpeed=91;
          for(let step=0;step<lookAheadCount;step++){
            const before=roadSamples[step],after=roadSamples[step+1];
            const headingDelta=Math.atan2(
              Math.sin(after.yaw-before.yaw),Math.cos(after.yaw-before.yaw)
            );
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
        }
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
      const refreshTraffic=!a.aiTrafficReady||a.aiTrafficTimer>=.05;
      if(refreshTraffic)a.aiTrafficTimer=0;
      let nearest=a.aiNearestCar;
      if(!nearest||nearest.finish||!Number.isFinite(nearest.progress))nearest=null;
      let nearestGap=nearest?((nearest.progress-a.progress+1)%1)*length:Infinity;
      if(refreshTraffic){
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
          const committedLane=a.overtakeTarget===nearest&&Number.isFinite(a.overtakeTargetLane)
            ?clampLane(a.overtakeTargetLane):null;
          let leftBlocked=false,rightBlocked=false,committedBlocked=false;
          const markBlocked=lane=>{
            if(Math.abs(lane-passLeft)<2.48)leftBlocked=true;
            if(Math.abs(lane-passRight)<2.48)rightBlocked=true;
            if(committedLane!==null&&Math.abs(lane-committedLane)<2.48)committedBlocked=true;
          };
          const checkTraffic=(progress,lane)=>{
            const gap=((progress-a.progress+1)%1)*length;
            if(gap<24||gap>length-10)markBlocked(Number(lane)||0);
          };
          // Inspect nearby traffic once for both passing lanes and any committed lane.
          for(const other of game.ai){
            if(other===a||other===nearest||other.finish||!Number.isFinite(other.progress))continue;
            checkTraffic(other.progress,other.lane);
          }
          if(player&&player!==nearest&&!player.finish&&Number.isFinite(player.progress))
            checkTraffic(player.progress,player.lane);
          if(peerStates&&typeof peerStates.values==='function'){
            for(const peer of peerStates.values()){
              if(!peer||typeof peer!=='object'||trafficNow-(peer.received||0)>2500||!Number.isFinite(peer.progress))continue;
              checkTraffic(peer.progress,peer.lane);
            }
          }
          let preferred=currentLane;
          if(committedLane!==null&&!committedBlocked)preferred=committedLane;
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
    // Resolve AI-to-AI body contact after all opponents have advanced this frame.
    resolveAICarContacts();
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
  for(const a of game.ai){if(a.finish)continue;const q=window.GT500Race3D.sampleAt(a.progress,getReusableRoadSample(a,'minimapRoadSample'));dot(q.pos[0],q.pos[2],'#e0a24b',2.7);}
  if(peerStates&&typeof peerStates.values==='function'){
    for(const peer of peerStates.values()){
      if(!peer||now-(peer.received||0)>4500)continue;
      let x=Number(peer.x),z=Number(peer.z);
      if(!Number.isFinite(x)||!Number.isFinite(z)){
        if(!Number.isFinite(peer.progress))continue;
        const sample=window.GT500Race3D.sampleAt(peer.progress,getReusableRoadSample(peer,'minimapRoadSample'));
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
  if(!enabled){if(!canvas.classList.contains('hidden'))canvas.classList.add('hidden');return;}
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
let cachedCameraModeElement=null,cachedRaceFrameElement=null,lastAppliedRaceCameraMode=null;
const raceDrawPerf={preRendererMs:0,rendererMs:0,cockpitMs:0,hudMs:0,minimapMs:0};
function drawRace(){
  if(!game?.is3d)throw new Error('3D専用モードです。2D走行モードは廃止されています。');
  const preRendererStarted=performance.now();
  if(!cachedCameraModeElement)cachedCameraModeElement=$('camera-mode');
  if(!cachedRaceFrameElement)cachedRaceFrameElement=$('race-canvas')?.closest('.game-frame')||null;
  const viewMode=cachedCameraModeElement?.value||'chase';
  if(viewMode!==lastAppliedRaceCameraMode){
    cachedRaceFrameElement?.classList.toggle('driver-view-active',viewMode==='driver');
    lastAppliedRaceCameraMode=viewMode;
  }
  raceDrawPerf.preRendererMs=performance.now()-preRendererStarted;
  let phaseStarted=performance.now();
  window.GT500Race3D.render(game,peerStates,viewMode);
  raceDrawPerf.rendererMs=performance.now()-phaseStarted;
  const p=game.player;
  phaseStarted=performance.now();
  drawCockpitOverlay(false,p);
  raceDrawPerf.cockpitMs=performance.now()-phaseStarted;
  const hudNow=performance.now();
  phaseStarted=hudNow;
  if(hudNow-lastRaceHudUpdate>=50){
    lastRaceHudUpdate=hudNow;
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
  raceDrawPerf.hudMs=performance.now()-phaseStarted;
  phaseStarted=performance.now();
  drawTrackMiniMap();
  raceDrawPerf.minimapMs=performance.now()-phaseStarted;
}
let lastBroadcast=0;
let adaptiveRenderScale=1;
let adaptiveFrameAverage=16.7;
let adaptiveFrameSamples=0;
let adaptiveLastAdjustment=0;
function tuneAdaptiveRenderScale(now,frameMilliseconds){
  if(!game?.is3d)return;
  const sample=Math.min(100,Math.max(0,frameMilliseconds));
  adaptiveFrameAverage=adaptiveFrameAverage*.90+sample*.10;
  adaptiveFrameSamples++;
  // Resolution is the last resort: wait for a long, stable sample window and
  // use asynchronous GPU timing to avoid lowering quality for a CPU-only stall.
  if(adaptiveFrameSamples<45||now-adaptiveLastAdjustment<600)return;
  const renderer=window.GT500Race3D;
  const gpuSupported=!!renderer?.gpuTimerSupported;
  const gpuFresh=gpuSupported&&Number.isFinite(renderer.gpuTimeMs)
    &&renderer.gpuTimeAgeMs<1500;
  const gpuMs=gpuFresh?renderer.gpuTimeMs:NaN;
  let next=adaptiveRenderScale;
  if(gpuFresh){
    if(adaptiveFrameAverage>24&&gpuMs>20.5)next=Math.max(.78,adaptiveRenderScale-.06);
    else if(adaptiveFrameAverage>20&&gpuMs>18.0)next=Math.max(.78,adaptiveRenderScale-.035);
    else if(adaptiveFrameAverage>18.5&&gpuMs>16.8)next=Math.max(.78,adaptiveRenderScale-.02);
    else if(adaptiveFrameAverage<15.5&&gpuMs<13.8&&now-adaptiveLastAdjustment>=1400)
      next=Math.min(1,adaptiveRenderScale+.005);
  }else{
    // When timer queries are unavailable, only make a tiny emergency adjustment
    // after severe, sustained frame-time loss. Never chase small CPU-side spikes.
    if(adaptiveFrameAverage>28.5)next=Math.max(.86,adaptiveRenderScale-.025);
    else if(adaptiveFrameAverage<14.5&&now-adaptiveLastAdjustment>=1600)
      next=Math.min(1,adaptiveRenderScale+.004);
  }
  if(Math.abs(next-adaptiveRenderScale)<.003)return;
  adaptiveRenderScale=next;
  adaptiveLastAdjustment=now;
  renderer?.setAdaptiveScale?.(adaptiveRenderScale);
}
function loop(now){
  if(!game||paused)return;
  const callbackStarted=performance.now();
  try{
    const prepStarted=performance.now();
    const rawFrameDt=Math.max(0,(now-game.last)/1000||.016);
    // Measure real frame pacing for the adaptive renderer, but never feed a huge
    // background-tab/resume delta into the simulation.
    tuneAdaptiveRenderScale(now,Math.min(80,rawFrameDt*1000));
    game.last=now;
    const frameDt=Math.min(.05,rawFrameDt);
    if(game.raceActive)game.elapsed=now-game.started;
    const prepCPU=performance.now()-prepStarted;
    let steps=0;
    const simulationStarted=performance.now();
    if(!game.finished&&game.raceActive){
      // Fixed 120 Hz simulation keeps steering, braking and AI consistent across displays.
      // A six-step budget avoids a catch-up spiral on slower Chromebook GPUs.
      game.physicsAccumulator=(game.physicsAccumulator||0)+frameDt;
      const fixedDt=1/120;
      while(game.physicsAccumulator>=fixedDt&&steps<6&&!game.finished){
        if(!game.player.finish)updatePlayer(fixedDt);
        else if(game.is3d)updateFinishPresentation(game.player,fixedDt);
        if(!game.finished){
          // Player and AI advance on the same fixed step for consistent relative motion.
          updateAI(fixedDt);
        }
        game.physicsAccumulator-=fixedDt;
        steps++;
      }
      // If the device cannot keep up, discard excess backlog rather than freezing
      // the next several frames while trying to simulate old time.
      if(steps===6&&game.physicsAccumulator>=fixedDt)game.physicsAccumulator=game.physicsAccumulator%fixedDt;
    }
    const simulationCPU=performance.now()-simulationStarted;
    const otherStarted=performance.now();
    if(game.raceActive&&!game.player.finish)window.GT500Telemetry?.record(game,now);
    try{window.GT500Sound?.update?.(game,peerStates);}
    catch(soundError){console.warn('Online/race audio update skipped; simulation continues:',soundError);}
    checkRaceFinishPhase(now);
    let otherCPU=performance.now()-otherStarted;
    const renderStarted=performance.now();
    drawRace();
    const renderCPU=performance.now()-renderStarted;
    const networkStarted=performance.now();
    if(game.fromOnline&&now-lastBroadcast>50){
      lastBroadcast=now;const p=game.player;
      send({type:'player:state',state:{
        x:Number.isFinite(p.x)?p.x:0,y:Number.isFinite(p.roadY)?p.roadY:(Number.isFinite(p.y)?p.y:0),
        z:Number.isFinite(p.z)?p.z:0,
        vx:Number.isFinite(p.vx)?p.vx:0,vz:Number.isFinite(p.vz)?p.vz:0,
        angle:Number.isFinite(p.angle)?p.angle:0,speed:Number.isFinite(p.speed)?p.speed:0,
        lap:Number.isFinite(p.lap)?p.lap:1,progress:Number.isFinite(p.progress)?p.progress:0,
        lane:Number.isFinite(p.lane)?p.lane:0,heading:Number.isFinite(p.heading)?p.heading:0,
        headingWorld:Number.isFinite(p.headingWorld)?p.headingWorld:0,
        brake:Number(p.controls?.brake)||0,throttle:Number(p.controls?.throttle)||0,
        steer:Number(p.controls?.steer)||0,
        finished:!!p.finish,finishTime:Number.isFinite(p.finishTime)?p.finishTime:null
      }});
    }
    const networkCPU=performance.now()-networkStarted;
    const renderPerf=window.GT500Race3D?.getRenderPerf?.();
    // Diagnostics must never be able to stop the race loop.
    try{
      window.GT500Performance?.recordFrame?.(
      rawFrameDt*1000,simulationCPU,renderCPU,otherCPU,steps,
      game.player?.progress||0,1+(game.ai?.length||0),performance.now()-callbackStarted,now,
      prepCPU,networkCPU,callbackStarted,
      renderPerf?.setupMs||0,renderPerf?.healthMs||0,renderPerf?.cameraMs||0,renderPerf?.glPrepMs||0,
      renderPerf?.courseMs||0,renderPerf?.vehicleMs||0,renderPerf?.effectsMs||0,
      renderPerf?.sceneryChunksDrawn||0,renderPerf?.sceneryDrawCalls||0,
      raceDrawPerf.preRendererMs||0,raceDrawPerf.rendererMs||0,raceDrawPerf.cockpitMs||0,raceDrawPerf.hudMs||0,raceDrawPerf.minimapMs||0
    );
    }catch(diagnosticError){console.warn('Performance diagnostics failed:',diagnosticError);}
    if(game.finished)return;
    requestAnimationFrame(loop);
  }catch(error){
    console.error('Race frame failed:',error);
    paused=true;
    const stackOrigin=String(error?.stack||'').split('\n').find(line=>/race3d\.js|app\.js/.test(line))||'';
    const originText=stackOrigin.trim().slice(0,180);
    $('finish-overlay').classList.remove('hidden');
    $('finish-title').textContent='画面描画エラー';
    $('finish-subtitle').textContent='原因：'+(error?.message||String(error))+(originText?' ／ 発生箇所：'+originText:'')+' ／ メニューへ戻って再試行してください。';
    $('race-note').textContent='描画処理を停止しました。エラー位置も表示しています。';
  }
}
$('pause-race').addEventListener('click',()=>{if(game&&paused){game.last=performance.now();}});
$('back-to-menu').addEventListener('click',()=>{endRace();});
$('retry-race')?.addEventListener('click',()=>{
  const wasOnline=!!game?.fromOnline,nextMode=game?.mode||mode;
  endRace(null);
  if(wasOnline){
    setMode('online');
    if(isHost)send({type:'race:start',trackId:selectedTrack.id});
    else lobbyNotice('ルームに戻りました。ホストが再戦を開始するまでお待ちください。');
    return;
  }
  setMode(nextMode);
  startRace(false);
});

loadCareerRecords();renderTracks();loadCoursePreviewPaths();renderCars();setMode('ai');setConnection('オフライン（AI走行可能）');window.GT500Race3D?.startShowroom(selectedCar);


// 2025 standard-body model library. Shared GLBs are stored on the game server
// and downloaded/cached automatically; optional user GLBs remain local overrides.
(() => {
  const status=$('vehicle-model-status');
  const labels={honda:'Honda Civic',toyota:'Toyota Supra',nissan:'Nissan Z'};
  const renderStatus=()=>{
    if(!status||!window.GT500Race3D?.getVehicleModelStatus)return;
    const models=window.GT500Race3D.getVehicleModelStatus();
    const actual=models.filter(model=>model.glb).length;
    const shared=models.filter(model=>model.shared).length;
    const bundled=models.filter(model=>model.bundled).length;
    status.textContent=actual===3&&bundled===3
      ?'3車種の標準GLBをゲーム本体から読み込み済みです。Render Freeの再起動後も利用できます。'
      :actual===3&&shared===3
        ?'3車種をこの端末に保存済みです。起動中のサーバーにも一時共有中（Render Freeのスリープ・再起動・再デプロイでサーバー側の共有データは消去されます）。'
        :actual===3
          ?'3車種のGLBをこの端末に保存済みです。サーバー共有は一時的で、再起動後の保持は保証されません。'
          :models.map(model=>(model.glb?'✓ ':model.loaded?'… ':'… ')+labels[model.maker]).join('　')
            +' — GLBを端末内に保存できます。サーバーへの共有は稼働中のみ一時的に利用できます。';
  };
  document.querySelectorAll('[data-vehicle-model]').forEach(input=>{
    input.addEventListener('change',async()=>{
      const file=input.files?.[0],maker=input.dataset.vehicleModel;
      if(!file)return;
      if(status)status.textContent=labels[maker]+' を解析・保存しています…';
      input.disabled=true;
      try{
        const result=await window.GT500Race3D.importVehicleModel(file,maker);
        if(status)status.textContent=result.sharedInstalled
          ?labels[maker]+' をこの端末に保存し、起動中のサーバーにも一時共有しました。サーバーのスリープ・再起動・再デプロイ後は再登録が必要です。'
          :result.sharedAlreadyExists
            ?labels[maker]+' は起動中のサーバーですでに一時共有されています。今回のGLBはこの端末だけに保存しました。'
            :labels[maker]+' はこの端末に保存しました。サーバーへの一時共有は未完了：'+(result.sharedError||'サーバーを確認してください');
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


/* Immersive race view works with native Fullscreen where supported and a fixed
   viewport fallback on iOS browsers that do not expose element fullscreen. */
const raceView=$('race-screen'),gameFrame=document.querySelector('.game-frame');
const fullBtn=$('fullscreen-toggle');
function syncRaceViewButtons(){
  const active=!!document.fullscreenElement||raceView?.classList.contains('is-immersive');
  const portrait=window.matchMedia?.('(max-width: 900px) and (orientation: portrait)').matches;
  // Some iOS browsers cannot lock the device orientation. In that case rotate
  // the immersive race surface itself to landscape and keep touch controls aligned.
  raceView?.classList.toggle('is-portrait-locked',!!active&&!!portrait);
  if(fullBtn){
    fullBtn.textContent=active?'全画面を終了':'⛶ 全画面表示';
    fullBtn.setAttribute('aria-label',active?'全画面表示を終了':'レース画面を全画面表示');
    fullBtn.setAttribute('aria-pressed',String(active));
  }
}
async function toggleRaceFullscreen(){
  if(!raceView)return;
  const active=!!document.fullscreenElement||raceView.classList.contains('is-immersive');
  if(active){
    raceView.classList.remove('is-immersive');
    syncRaceViewButtons();
    if(document.fullscreenElement&&document.exitFullscreen){
      try{await document.exitFullscreen();}catch(e){console.warn('Fullscreen exit failed:',e);}
    }
    try{if(screen.orientation?.unlock)screen.orientation.unlock();}catch(_){}
  }else{
    // Apply the CSS full-viewport mode immediately. This is the reliable path
    // on iPhone browsers where requestFullscreen for regular elements is absent.
    raceView.classList.add('is-immersive');
    syncRaceViewButtons();
    if(raceView.requestFullscreen){
      try{await raceView.requestFullscreen();}catch(e){console.info('Native fullscreen unavailable; using immersive layout:',e);}
    }
    try{
      if(screen.orientation?.lock)await screen.orientation.lock('landscape');
    }catch(error){
      // CSS landscape fallback is enabled by syncRaceViewButtons on iOS.
      console.info('Landscape orientation lock unavailable; using rotated race view:',error);
    }
  }
  syncRaceViewButtons();
}
fullBtn?.addEventListener('click',toggleRaceFullscreen);
document.addEventListener('fullscreenchange',()=>{
  if(!document.fullscreenElement)raceView?.classList.remove('is-immersive');
  syncRaceViewButtons();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!document.fullscreenElement)raceView?.classList.remove('is-immersive');
  syncRaceViewButtons();
});
window.addEventListener('orientationchange',syncRaceViewButtons,{passive:true});
window.addEventListener('resize',syncRaceViewButtons,{passive:true});
window.visualViewport?.addEventListener('resize',syncRaceViewButtons,{passive:true});
syncRaceViewButtons();
