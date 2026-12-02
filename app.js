// ===== 빅이닝 라이프 · app.js =====
// 게임 진행 로직 · 상태 관리 · 화면(React) · 캐릭터 렌더링 · Firebase 연동
// ================= 유틸 =================
const rnd=(a,b)=>a+Math.random()*(b-a);
const ri=(a,b)=>Math.floor(a+Math.random()*(b-a+1));
const pick=a=>a[Math.floor(Math.random()*a.length)];
const chance=p=>Math.random()<p;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const clone=o=>JSON.parse(JSON.stringify(o));
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const uid=()=>Math.random().toString(36).slice(2,9);
const careerId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10); // 랭킹 중복 방지용 커리어 고유 번호
const jo=(w,a,b)=>{w=String(w);const c=w.charCodeAt(w.length-1);if(c<0xAC00||c>0xD7A3)return w+b;return w+((c-0xAC00)%28?a:b)};
// 현재 화면/행동 중인 커리어의 리그 (MLB 모드면 금액을 달러로 표기). 내부 금액 단위: KBO=만원, MLB 모드=$K(천 달러)
let CUR_LG='KBO';const setCurLg=g=>{CUR_LG=g&&['MLB','NPB','CPBL'].includes(g.league)?g.league:'KBO'};
const USDF=.25; // KBO 기준 금액(만원) → MLB 모드 금액($K) 환산 비율 (최저 연봉 3,000만원 ≈ $760K 수준의 체감 물가)
const usd=v=>{v=Math.round(v);const a=Math.abs(v);return a>=1e6?`$${+(v/1e6).toFixed(2)}B`:a>=1000?`$${+(v/1000).toFixed(1)}M`:`$${v}K`};
const won=v=>{if(CUR_LG==='MLB')return usd(v);if(CUR_LG==='NPB')return yen(v);if(CUR_LG==='CPBL'){const x=Math.round(v*.02326);return 'NT$'+x.toLocaleString('ko-KR')+'만'}v=Math.round(v);if(v>=10000){return (Math.round(v/1000)/10)+'억원'}return v.toLocaleString('ko-KR')+'만원'};

// ================= 데이터 =================
// ================= 리그 설정 (내부 전용 · 화면 표시 없음) =================
// 현재 게임 규칙을 한곳에 모아 둔 스키마. 지금은 KBO 규칙만 쓴다.
// 추후 리그를 추가할 때는 같은 모양의 설정 객체를 여기에 더한다. 값은 기존 하드코딩 값과 동일하다.



const leagueOpen=id=>{const c=LEAGUE_CONFIG[String(id||'').toUpperCase()];return !!(c&&c.status==='open')};



LEAGUE_CONFIG.KBO.teams=TEAMS;
// 🇺🇸 MLB 독립 플레이 모드 (정식 오픈). 금액 내부 단위: $K
LEAGUE_CONFIG.MLB={id:'MLB',name:'MLB',full:'메이저리그',country:'US',status:'open',
 teamCount:30,teams:MLB,
 currency:{code:'USD',unit:'$K'},
 draft:{rounds:20,perRound:30},
 startAge:{hs:16,draftHS:18,draftUniv:21,intl:16,first:18},
 season:{games:162,starts:32,relief:70},
 military:{required:false},
 service:{arb:3,superTwo:2,fa:6,tenFive:[10,5]},  // 서비스 타임: 연봉조정 3년 · 슈퍼 투 2년 · FA 6년 · 10-and-5
 salary:{milb:{rookie:30,singleA:35,doubleA:42,tripleA:50},min:760,qo:21050},
 promote:{rookie:45,singleA:55,doubleA:63,tripleA:70}}; // 마이너 승격 기준 OVR
const TEAM={};TEAMS.forEach(t=>TEAM[t.id]=t);MLB.forEach(t=>TEAM[t.id]=t);NPB.forEach(t=>TEAM[t.id]=t);
const yen=v=>{const m=Math.round(v*10000/9/1e4);if(m>=10000){const e=Math.floor(m/10000),r=Math.round((m%10000)/100)*100;return r?`${e}억 ${r.toLocaleString('ko-KR')}만엔`:`${e}억엔`}return `${m.toLocaleString('ko-KR')}만엔`}; // 100엔 ≈ 900원
const isPro=lv=>lv==='kbo'||lv==='mlb'||lv==='npb'||lv==='cpbl';
const MILB=['rookie','singleA','doubleA','tripleA']; // MLB 모드 마이너리그 단계
const isM=n=>!!n&&n.league==='MLB'; // MLB 독립 모드 커리어인가
Object.entries({nyc:'m_nyy',lax:'m_lad',bos:'m_bos',chi:'m_chc',sdg:'m_sd'}).forEach(([o,k])=>TEAM[o]=TEAM[k]); // 예전 세이브 호환
const BASE_RETIRED={giants:[10,11],tigers:[7,18],twins:[9,33,41],lions:[10,21,22,36],landers:[14,26],eagles:[21,23,35,52],bears:[21,54],wiz:[],dinos:[],heroes:[]};
const REGIONS=[
 {r:'서울',s:['덕수고','휘문고','서울고','충암고','장충고','경기고','선린인터넷고','신일고','배재고','배명고','성남고','경동고']},
 {r:'인천',s:['인천고','동산고','제물포고']},
 {r:'경기',s:['유신고','비봉고','야탑고','부천고','장안고','소래고']},
 {r:'강원',s:['강릉고','원주고','설악고']},
 {r:'충청',s:['북일고','세광고','대전고','공주고','청주고']},
 {r:'호남',s:['광주일고','전주고','광주동성고','진흥고','군산상일고','화순고','효천고']},
 {r:'대구·경북',s:['경북고','대구고','상원고','포항제철고','경주고']},
 {r:'부산·경남',s:['경남고','부산고','마산용마고','물금고','개성고','부경고','김해고','마산고']},
];
// 히든: 3=전통 강호, 2=중견, 1=신생/약체 (UI 비공개)
const TIER={덕수고:3,경남고:3,광주일고:3,부산고:3,경북고:3,휘문고:3,북일고:3,서울고:3,충암고:3,유신고:3,장충고:3,경기고:2,대구고:2,마산용마고:2,전주고:2,강릉고:2,세광고:2,원주고:1,비봉고:1,물금고:1,설악고:1,
 선린인터넷고:3,신일고:3,인천고:3,동산고:3,대전고:3,광주동성고:3,상원고:3,개성고:3,군산상일고:3,
 배재고:2,배명고:2,성남고:2,야탑고:2,부천고:2,제물포고:2,공주고:2,청주고:2,진흥고:2,화순고:2,포항제철고:2,경주고:2,마산고:2,김해고:2,부경고:2,
 경동고:1,장안고:1,소래고:1,효천고:1};
const ALL_SCHOOLS=REGIONS.flatMap(r=>r.s);
const UNIVS=['연세대','고려대','성균관대','한양대','동국대','경희대','단국대','동의대'];
const POS={C:'포수','1B':'1루수','2B':'2루수','3B':'3루수',SS:'유격수',LF:'좌익수',CF:'중견수',RF:'우익수',DH:'지명타자',SP:'선발',RP:'불펜',LR:'롱릴리프',SU:'필승조',CL:'마무리'};
const H_POS=['C','1B','2B','3B','SS','LF','CF','RF'];
// 2단 계층 스탯: 대분류 3개 × 세부 3개. 대분류 점수는 세부 스탯 평균으로 자동 계산
const P_KEYS=['fb','brk','arsenal','ctrl','crisis','gb','wt','sta','clutch'];
const H_KEYS=['con','pow','eye','spd','rng','arm','wt','sta','clutch'];
const LABEL={fb:'직구',brk:'변화구',arsenal:'구종 다양성',ctrl:'보더라인 제구',crisis:'위기 관리',gb:'땅볼 유도',wt:'웨이트',sta:'지구력',clutch:'클러치',con:'컨택',pow:'파워',eye:'선구안',spd:'스피드',rng:'수비 범위',arm:'송구',
 stuff:'구위',men:'클러치',def:'수비 범위'}; // 마지막 줄: 옛 세이브 표시용 별칭
const CATS={P:[{id:'stuffC',name:'구위',en:'Stuff',ks:['fb','brk','arsenal']},{id:'cmdC',name:'제구',en:'Command',ks:['ctrl','crisis','gb']},{id:'pmC',name:'피지컬·멘탈',en:'Physical & Mental',ks:['wt','sta','clutch']}],
 H:[{id:'hitC',name:'타격',en:'Hitting',ks:['con','pow','eye']},{id:'frC',name:'주루·수비',en:'Fielding & Run',ks:['spd','rng','arm']},{id:'pmC',name:'피지컬·멘탈',en:'Physical & Mental',ks:['wt','sta','clutch']}]};
const catsOf=p=>p.type==='P'?CATS.P:CATS.H;
const catAvg=(r,c)=>c.ks.reduce((t,k)=>t+(r[k]||0),0)/c.ks.length;
const stuffOf=r=>(r.fb+r.brk+r.arsenal)/3,cmdOf=r=>(r.ctrl+r.crisis+r.gb)/3,fldOf=r=>r.rng*.6+r.arm*.4,powOf=r=>r.pow*.85+r.wt*.15;
// 옛 6스탯 세이브 → 9스탯 변환
function migrateR(r,P,np){if(!r)return r;
 if(P&&r.stuff!=null&&r.arsenal==null){const st=r.stuff,ct=r.ctrl,m=r.men!=null?r.men:r.clutch;
  r.arsenal=clamp(Math.round(st+((np||2)-2)*3),1,100);r.crisis=clamp(Math.round((m+ct)/2),1,100);r.gb=clamp(Math.round((ct+st)/2),1,100);r.wt=clamp(Math.round((st+r.fb)/2),1,100);r.clutch=m;delete r.stuff;delete r.men}
 if(!P&&r.def!=null&&r.rng==null){const m=r.men!=null?r.men:r.clutch;r.rng=r.def;r.arm=clamp(Math.round((r.def*2+r.pow)/3),1,100);r.wt=clamp(Math.round((r.pow+r.con)/2),1,100);r.sta=clamp(Math.round((r.spd+m)/2),1,100);r.clutch=m;delete r.def;delete r.men}
 if(r.men!=null&&r.clutch==null){r.clutch=r.men;delete r.men}
 return r}
function migrateSave(g){if(g&&typeof g==='object'&&!g.league)g.league=LEAGUE_DEFAULT;if(g&&typeof g==='object'&&!g.cid)g.cid=careerId(); // cid: 커리어 고유 번호 (랭킹 중복 등록 방지)
 // 리그 호환 태그 (예전 세이브 = KBO)
 try{if(g&&g.p&&!g.manAge){g.manAge=1;if(typeof g.age==='number')g.age--;(g.history||[]).forEach(h=>{if(typeof h.age==='number')h.age--});if(g.yd&&typeof g.yd.age==='number')g.yd.age--;const F=g.flags||{};if(F.rivalP&&typeof F.rivalP.age==='number')F.rivalP.age--;(F.left||[]).forEach(x=>{if(typeof x.age==='number')x.age--});if(F.twAgeAsk)F.twAgeAsk--}}catch(e){}
 try{if(g&&g.p){const p=g.p;if(ARCH_OLD[p.arch]){p.arch=ARCH_OLD[p.arch];if(p.arch==='gb')(p.pitches||[]).forEach(x=>{if(x.fast)x.n='투심'})}if(!ARCH[p.arch])p.arch=p.type==='P'?'fire':'five';if(p.two&&!ARCH[p.two.arch])p.two.arch='slug';migrateR(p.r,p.type==='P',(p.pitches||[]).length);if(p.two)migrateR(p.two.r,false)}}catch(e){}
 // 예전 세이브: 타자 전향 뒤에도 남아 있던 투수 전용 대기 이벤트 정리 (큐가 비면 그대로 둔다)
 try{if(g&&g.p&&Array.isArray(g.queue)&&g.queue.length){const LP=['신구종 장착 제안','구종 봉인 제안','투구폼 교정 제안'],q=g.queue.filter(x=>needOk(g,x)&&!(!x.need&&g.p.type!=='P'&&LP.includes(x.title)));if(q.length)g.queue=q}}catch(e){}return g}
const ARCH={
 contact:{name:'교타자',type:'H',bias:{con:7,eye:4,sta:2,pow:-5,wt:-2},mis:'pow',main:['con','eye','sta'],desc:'어떤 공이든 맞혀내는 배트 컨트롤'},
 slug:{name:'거포',type:'H',bias:{pow:7,wt:4,con:-2,spd:-5},mis:'spd',main:['pow','wt','eye'],desc:'담장을 넘기는 한 방 · 삼진은 많다'},
 five:{name:'호타준족',type:'H',bias:{spd:6,pow:4,eye:-3,con:-2},mis:null,main:['spd','pow','con'],desc:'장타와 스피드를 겸비한 만능형'},
 grit:{name:'악바리',type:'H',bias:{sta:6,rng:5,arm:4,con:1,pow:-5,wt:-2},mis:'pow',main:['sta','rng','arm'],desc:'수비 유틸리티 · 주전 공백마다 투입',util:true},
 fire:{name:'파이어볼러',type:'P',bias:{fb:6,brk:2,wt:4,ctrl:-4,gb:-2},mis:'ctrl',main:['fb','wt','brk'],desc:'강속구로 윽박지른다 · 볼넷은 많다',pitches:['슬라이더']},
 tech:{name:'기교파',type:'P',bias:{brk:6,arsenal:6,ctrl:2,fb:-4,wt:-2},mis:'fb',main:['brk','arsenal','ctrl'],desc:'다양한 변화구로 타이밍을 뺏는다',pitches:['체인지업','커브']},
 ctrl:{name:'컨트롤 아티스트',type:'P',bias:{ctrl:7,crisis:5,brk:1,fb:-4,wt:-2},mis:'fb',main:['ctrl','crisis','brk'],desc:'보더라인을 찌른다 · 볼넷이 적다',pitches:['체인지업','커터']},
 gb:{name:'땅볼 머신',type:'P',bias:{gb:7,sta:6,ctrl:2,fb:-2,brk:-3},mis:'brk',main:['gb','sta','ctrl'],desc:'땅볼을 굴려 병살로 이닝을 지운다',pitches:['슬라이더','체인지업'],fast:'투심'},
};
const ARCH_OLD={eater:'gb'}; // 이전 버전 유형 → 새 유형
const fastName=p=>{const f=(p.pitches||[]).find(x=>x.fast);return f?f.n:'포심'};
const sinker=p=>fastName(p)==='투심';
const PITCH_POOL=['투심','슬라이더','커브','체인지업','스플리터','포크','커터','싱커'];

// 밸런스(엄격): 프로 리그 수준을 올리고, 타자·투수 성적 격차를 보정한다
const PRO_ADJ={H:-8,P:8};
const SUR=['김','이','박','최','정','강','조','윤','장','임','한','오','서','신','권','황','안','송','류','홍','전','고','문','양','손','배','백','허','남','노'];
const GIV=['민준','서준','도윤','예준','시우','하준','주원','지호','지후','준우','현우','건우','우진','선우','서진','연우','유준','정우','승우','승현','시윤','준혁','은우','지환','승민','지훈','민재','윤우','유찬','태윤','동현','재원','성민','태양','한결','도현','진우','상우','민성','재희'];
// 성씨 가중치: 통계청 2015 인구주택총조사 성씨별 인구 비율(%) 근사치
const SUR_W=[['김',21.5],['이',14.7],['박',8.4],['최',4.7],['정',4.3],['강',2.3],['조',2.1],['윤',2.1],['장',2.0],['임',1.7],['한',1.5],['오',1.5],['서',1.5],['신',1.4],['권',1.4],['황',1.4],['안',1.4],['송',1.3],['유',1.2],['전',1.1],['홍',1.1],['류',0.7],['고',0.9],['문',0.9],['양',0.9],['손',0.9],['배',0.8],['백',0.7],['허',0.7],['노',0.6],['남',0.6],['심',0.5],['하',0.5],['곽',0.4],['성',0.4],['차',0.4],['주',0.4],['우',0.4],['구',0.4],['민',0.3],['진',0.3],['나',0.3],['지',0.3],['엄',0.3],['채',0.3],['원',0.3],['천',0.2],['방',0.2],['공',0.2],['현',0.2],['함',0.2],['변',0.2],['염',0.1],['여',0.1],['추',0.1],['도',0.1],['소',0.1],['석',0.1],['선',0.1],['설',0.1],['마',0.1],['길',0.1],['연',0.1],['위',0.1],['표',0.1]];
const SUR_T=SUR_W.reduce((a,x)=>a+x[1],0);
function pickSur(){let r=Math.random()*SUR_T;for(const [s,w] of SUR_W){r-=w;if(r<0)return s}return '김'}
const randName=()=>pickSur()+pick(GIV);
const AW_W={npbmvp:7,b9:1.8,ntitle:1.8,jsring:2.5,npbpen:1,npbstar:.6,psmvp:.6,intlmedal:.8,mvp:8,gg:2.5,title:2,roy:3,star:.6,ring:2,ksmvp:1.5,intl:1.5,amateur:.2,mlbmvp:12,cy:12,ss:3,mlbgg:3,ws:5,mlbstar:1.5,mlbroy:4};
const AW_NAME={npbmvp:'NPB MVP',b9:'베스트나인',ntitle:'NPB 개인 타이틀',jsring:'재팬시리즈 우승',npbpen:'NPB 리그 우승',npbstar:'NPB 올스타',psmvp:'포스트시즌 시리즈 MVP',intlmedal:'국제대회 메달',mvp:'MVP',gg:'골든글러브',title:'개인 타이틀',roy:'신인왕',star:'올스타',ring:'KS 우승',ksmvp:'KS MVP',intl:'국제대회 금',amateur:'아마 수상',mlbmvp:'MLB MVP',cy:'사이영상',ss:'실버슬러거',mlbgg:'MLB 골드글러브',ws:'WS 우승',mlbstar:'MLB 올스타',mlbroy:'MLB 신인왕'};

// ================= 명예의 전당(브라우저 저장) =================
function loadHall(){try{const h=JSON.parse(localStorage.getItem('mdrn_hall'));if(h&&h.retired&&h.hof){if(!h.league)h.league=LEAGUE_DEFAULT;return h}}catch(e){}return {league:LEAGUE_DEFAULT,retired:{},hof:[]}} // league: 리그 호환 태그 (화면 표시 없음)
function saveHall(h){try{if(h&&!h.league)h.league=LEAGUE_DEFAULT;localStorage.setItem('mdrn_hall',JSON.stringify(h))}catch(e){}}
const MLB_RETIRED_ALL=[42]; // MLB 전 구단 공통 영구결번 (재키 로빈슨 · 1997)
function lockedNumbers(id){if(String(id).startsWith('m_')){const h=loadHall();return [...new Set([...MLB_RETIRED_ALL,...((h.retired[id]||[]).map(x=>x.no))])]}if(!BASE_RETIRED[id])return [];const h=loadHall();return [...new Set([...BASE_RETIRED[id],...((h.retired[id]||[]).map(x=>x.no))])]}

// ================= 선수 =================
const keysOf=p=>p.type==='P'?P_KEYS:H_KEYS;
// 아마추어(고교·대학·독립) 단계 성장 둔화: 이미 높은 세부 스탯은 덜 오른다 → 신인이 벌써 만렙 찍는 일 방지
const AM=new Set(['hs','univ','indie']);
function amGain(n,v,d){if(d<=0||!n||!AM.has(n.phase))return d;const m=v>=80?.2:v>=70?.4:v>=60?.7:1;if(m===1)return d;const x=d*m;return Math.floor(x)+(chance(x%1)?1:0)}
function ovr(p){const cs=catsOf(p);return clamp(Math.round(cs.reduce((t,c)=>t+Math.round(catAvg(p.r,c)),0)/cs.length),0,99)} // OVR = 대분류 3개 점수(세부 3개 평균)의 평균 (0~99)
const pitchVal=(p,x)=>x.fast?p.r.fb*.7+p.r.wt*.3:x.lvl*.5+p.r.brk*.4+p.r.arsenal*.1;
const gradeOf=v=>v>=82?'S':v>=70?'A':v>=58?'B':v>=45?'C':'D';
// 최고 구속: 내부 능력치(빅리그 한계 돌파분 포함) 기준. 직구 표시 90(내부 100)이면 약 160
const maxVelo=p=>{const f=(p.r.fb||0)+(p.r.mx&&p.r.mx.fb||0),w=(p.r.wt||0)+(p.r.mx&&p.r.mx.wt||0);return Math.round(114+f*.42+w*.03+(p.arch==='fire'?2:0)-(sinker(p)?3:0))}; // 웨이트 → 구속 보너스
const avgVelo=p=>maxVelo(p)-(sinker(p)?5:4);
const mph=k=>Math.round(k/1.609); // km/h → mph
const veloTxt=(n,k)=>isM(n)?`${mph(k)} mph (${k} km/h)`:`${k}km/h`; // MLB 모드는 마일 병기
const maxEV=p=>Math.round(128+p.r.pow*.42+p.r.wt*.06); // 웨이트 → 타구 속도
const handLabel=p=>`${p.throws==='R'?'우':'좌'}투${p.bats==='R'?'우':p.bats==='L'?'좌':'양'}타`;
const posLabel=p=>POS[p.pos];

function newGame(f){
 const a=ARCH[f.arch],keys=f.type==='H'?H_KEYS:P_KEYS,r={};
 keys.forEach(k=>r[k]=clamp(28+ri(-3,3)+(a.bias[k]||0),10,45)); // 학교와 무관하게 균등 시작
 if(f.roll&&f.roll.r)keys.forEach(k=>{if(f.roll.r[k])r[k]=f.roll.r[k]});
 const pitches=f.type!=='H'?[{n:a.fast||'포심',fast:true,lvl:0},...a.pitches.map(x=>({n:x,lvl:28+ri(-4,4)}))]:[];
 const p={name:f.name,no:f.no,hsNo:f.no,type:f.type==='TW'?'P':f.type,arch:f.arch,throws:f.throws,bats:f.bats,pos:f.pos,r,pitches,bestHR:0,look:f.look?Object.assign({},f.look):null};
 if(f.type==='TW'){const ha=ARCH[f.harch],hr={};H_KEYS.forEach(k=>hr[k]=clamp(26+ri(-3,3)+(ha.bias[k]||0),10,43));if(f.roll&&f.roll.hr)H_KEYS.forEach(k=>{if(f.roll.hr[k])hr[k]=f.roll.hr[k]});if(!(f.roll&&f.roll.r))keysOf(p).forEach(k=>p.r[k]=clamp(p.r[k]-2,10,45));
  if(!p.pitches.length)p.pitches=[{n:a.fast||'포심',fast:true,lvl:0},...a.pitches.map(x=>({n:x,lvl:28+ri(-4,4)}))];p.two={r:hr,arch:f.harch,pos:f.hpos}}
 return {v:1,p,year:2027,age:16,manAge:1,phase:'hs',grade:1,school:f.school,tier:TIER[f.school],firstSchool:f.school,univ:null,team:null,homeTeam:null,proStart:null,
  salary:0,bonus:0,contract:null,fa:{service:0,need:LC('KBO').fa.first,count:0},mil:{status:'none',left:0},league:LEAGUE_DEFAULT,cid:careerId(),mlb:{done:false,team:null,years:0,seasons:0},npb:{done:false,team:null,years:0,seasons:0},
  injury:null,mods:{},flags:{},buzz:0,popularity:0,legacyBonus:0,moved:false,source:'hs',queue:[],stage:'pre',yd:null,history:[],awards:[],
  news:[`2027 ${f.school} 야구부 입학. 등번호 ${f.no}번을 받았다.`],log:[{y:2027,t:`${f.school} 야구부 입학 · 등번호 ${f.no}번`}],teams:[],ending:null};
}
function news(n,t){n.news.unshift(`${n.year} ${t}`);n.news=n.news.slice(0,30);(n.log=n.log||[]).push({y:n.year,t})} // log: 은퇴 연대기용 전체 기록
function levelKey(n){if(n.phase==='milb')return n.milb&&n.milb.lv||'rookie';if(n.phase==='cpbl')return n.farm?'cpbl2':'cpbl';if(n.phase==='npb'&&n.farm&&isN(n))return 'npb2';return {hs:'hs',univ:'univ',indie:'indie',kbo:'kbo',mlb:'mlb',npb:'npb'}[n.phase]||(n.phase==='military'&&n.mil.status==='sangmu'?'sangmu':null)}
// 소속 표기: 해외 리그 팀은 리그명을 앞에 붙인다 (KBO·MLB·NPB에 같은 마스코트명이 있어도 구분)
const teamName=id=>{const t=TEAM[id];if(!t)return id||'';return (String(id).startsWith('m_')?'MLB ':String(id).startsWith('n_')?'NPB ':String(id).startsWith('c_')?'CPBL ':'')+t.name};
function teamLabel(n){
 if(n.phase==='milb')return `${teamName(n.mlb.team)} 산하 ${LV[n.milb.lv].name}`;if(isM(n)&&n.phase==='indie')return '미국 독립리그 애틀랜틱 크랩스';if(n.phase==='kwait')return 'KBO 복귀 대기';if(n.phase==='cpbl')return teamName(n.cpbl.team)+(n.farm?' 2군':'');if(n.phase==='npb'&&isN(n))return teamName(n.npb.team)+(n.farm?' 니군':'');
 switch(n.phase){case 'hs':return n.school;case 'univ':return n.univ+' 야구부';case 'indie':return '독립리그 드림워커스';
  case 'kbo':return TEAM[n.team].name;case 'mlb':return teamName(n.mlb.team);case 'npb':return teamName(n.npb.team);case 'military':return n.mil.status==='sangmu'?'상무 피닉스':'육군 현역 복무';
  default:return n.team?TEAM[n.team].name:n.school}}
function phaseLabel(n){
 if(n.phase==='milb')return LV[n.milb.lv].name;if(isM(n)&&n.phase==='hs')return n.nat==='kor'?`고${n.grade}`:n.route==='intl'||natOf(n).route!=='draft'?`아마추어 ${n.grade}년차`:`하이스쿨 ${n.grade+9}학년`;if(isM(n)&&n.phase==='univ')return `NCAA ${n.grade}학년`;if(isLH(n)&&(n.phase==='npb'||n.phase==='cpbl'))return `${n.farm?(isN(n)?'니군':'2군'):'1군'} · 프로 ${Math.max(1,n.year-(n.proStart||n.year)+1)}년차`;if(n.phase==='kwait')return '2년 유예';if(isM(n)&&n.phase==='kbo')return `KBO ${n.year-(n.kboStart||n.year)+1}년차`;
 switch(n.phase){case 'hs':return `고${n.grade}`;case 'univ':return `대학 ${n.grade}학년`;case 'indie':return '독립리그';
  case 'kbo':return `프로 ${n.year-n.proStart+1}년차`;case 'mlb':return `빅리그 ${n.mlb.seasons+1}년차`;case 'npb':return `NPB ${n.npb.seasons+1}년차`;case 'military':return '병역 복무';default:return '은퇴'}}
function colorsOf(n){
 if(n.phase==='kbo'&&n.team)return TEAM[n.team];if(n.phase==='mlb'||n.phase==='milb')return TEAM[n.mlb.team];if(n.phase==='npb')return TEAM[n.npb.team];if(n.phase==='cpbl')return TEAM[n.cpbl.team];
 if(n.phase==='ended'&&n.ending&&n.ending.best)return TEAM[n.ending.best.id];
 if(n.phase==='military')return {c1:'#4b5a2a',c2:'#c9b458'};if(n.phase==='indie')return {c1:'#4e3f7a',c2:'#d6c7a8'};
 return {c1:'#2f6b4f',c2:'#e9c25b'}}
const lastStint=n=>{const id=n.phase==='mlb'||n.phase==='milb'?n.mlb.team:n.phase==='npb'?n.npb.team:n.team;for(let i=n.teams.length-1;i>=0;i--)if(n.teams[i].id===id)return n.teams[i];return null};
const cnt=(n,k)=>n.awards.filter(a=>a.k===k).length;

// ================= 이벤트 =================
function ev(who,speaker,title,text,choices,extra){return Object.assign({id:uid(),type:'event',who,speaker,title,text,choices},extra||{})}
// 이벤트 유효 조건(need): 큐에 미리 쌓아 둔 이벤트가 전향·보직 변경·입대·시즌 아웃 같은 큰 변화 뒤에도 그대로 뜨지 않게 한다
// t: 만들 때 투/타(P·H) · pos: 만들 때 보직/포지션 · two: 투타겸업 여부 · nomil: 군 복무 중엔 불가 · fit: 시즌 아웃 부상이면 불가
const needOf=(n,e,o)=>{if(e)e.need=Object.assign(e.need||{},o);return e};
function seasonOut(n){const w=n.flags&&n.flags.injWin;return !!(w&&w.year===n.year&&w.a<=3&&w.b>=12)}
// 포스트시즌 시작 시점(정규시즌 종료 다음 달)에도 재활 중이면 가을야구 엔트리에 들 수 없다 (수술 = 시즌 아웃)
function psOut(n){const w=n.flags&&n.flags.injWin;return !!(w&&w.year===n.year&&w.b>psM(n))}
function needOk(n,e){const d=e&&e.need;if(!d)return true;const p=n.p;
 if(d.t&&p.type!==d.t)return false;if(d.pos&&p.pos!==d.pos)return false;if(d.two!==undefined&&!!p.two!==d.two)return false;
 if(d.nomil&&n.phase==='military')return false;if(d.fit&&seasonOut(n))return false;return true}
// 큰 변화 직후 호출: 대기 중인 이벤트와 시즌 중 부상 예약을 다시 검증한다
function needPurge(n){n.queue=(n.queue||[]).filter(x=>needOk(n,x));
 if(n.pendInj&&!needOk(n,n.pendInj)){n.pendInj=null;if(n.stage==='season'&&isPro(n.phase)){const r=injuryEvent(n);if(r&&r.injMonth!=='2월')n.pendInj=needOf(n,r,{t:n.p.type})}}}
function notice(title,text,who,speaker){return {id:uid(),type:'notice',who:who||'news',speaker:speaker||'알림',title,text,choices:[{label:'확인'}]}}
function numberEvent(n,team,league,why,from){
 return {id:uid(),type:'number',who:'front',speaker:`${TEAM[team].name} 구단`,title:`${TEAM[team].name} ${why}`,
  text:isM(n)&&league==='mlb'?'새 유니폼에 새길 등번호를 고르자. 42번은 MLB 전 구단 영구결번(재키 로빈슨)이다. 잠금을 풀면 직접 달 수도 있다.':league==='kbo'?(n.flags&&n.flags.legend?'새 유니폼에 새길 등번호를 고르자. 레전드 모드에서는 모든 번호를 고를 수 있다.':'새 유니폼에 새길 등번호를 고르자. 구단 영구결번은 선택할 수 없다.'):league==='npb'?'일본 무대에서 달 등번호를 고르자.':league==='cpbl'?'대만 무대에서 달 등번호를 고르자.':'빅리그 유니폼에 새길 등번호를 고르자.',
  data:Object.assign({team,league,from:from||n.year+1},n.flags&&n.flags.legend?{noLock:true}:{},isM(n)&&league==='mlb'?{mlbLock:true}:{},legendNo(n,team,league)),choices:[{act:'setNo'}]}}
// 레전드 모드: 프로 첫 입단 때 레전드 고유 등번호를 기본값으로 (레전드 모드는 영구결번 잠금 없음)
function legendNo(n,team,league){const L=n.flags&&n.flags.legend&&typeof LEGEND_BY!=='undefined'?LEGEND_BY[n.flags.legend]:null;
 if(!L||!L.no||n.flags.legendNoSet||league!=='kbo')return {};n.flags.legendNoSet=true;return {preset:L.no}}

function applyFx(n,a){
 const p=n.p;let t=a.text||'';
 const add=(k,d)=>{if(p.r[k]!=null)gainR(n,p.r,k,amGain(n,p.r[k],d))};
 if(a.r)for(const k in a.r)add(k,a.r[k]);
 if(a.main)ARCH[p.arch].main.forEach(k=>add(k,a.main));
 if(a.all)keysOf(p).forEach(k=>add(k,a.all));
 if(a.share)n.mods.shareAdj=(n.mods.shareAdj||0)+a.share;if(a.fut)n.mods.fut=true;
 if(a.buzz)n.buzz+=a.buzz;if(a.pop)n.popularity+=a.pop;if(a.legacy)n.legacyBonus+=a.legacy;
 if(a.risk&&chance(a.risk.p)){t+='\n'+a.risk.text;if(a.risk.share)n.mods.shareAdj=(n.mods.shareAdj||0)+a.risk.share;if(a.risk.r)for(const k in a.risk.r)add(k,a.risk.r[k])}
 if(a.coin){const ok=chance(a.coin.p);t+=(t?'\n':'')+applyFx(n,ok?a.coin.win:a.coin.lose)}
 return t}

function flavorHS(n){
 const m=ARCH[n.p.arch].main.map(k=>LABEL[k]).join('·');
 return pick([
  ()=>ev('manager',`${n.school} 감독`,'주말 특훈 제안',`"주말에 남아서 ${m} 집중 특훈 해볼 테냐? 대신 쉬는 날은 없다."`,[
   {label:'특훈을 자청한다',sub:`${m} 상승 · 클러치 소폭 하락`,act:'fx',arg:{main:2,r:{clutch:-1},text:'손바닥이 다 까졌지만 확실히 감이 왔다.'}},
   {label:'쉬면서 컨디션을 관리한다',sub:'클러치 상승',act:'fx',arg:{r:{clutch:2},text:'푹 쉬고 나니 머리가 맑아졌다.'}}]),
  ()=>ev('scout','프로 스카우트','스카우트 방문',`"오늘 연습경기에 프로 스카우트 여섯 명이 왔다더라." 동료가 귀띔했다.`,[
   {label:'평소보다 힘을 더 싣는다',sub:'스카우트 평가 상승 · 부상 위험',act:'fx',arg:{buzz:3,text:'스피드건 숫자가 스카우트 수첩에 적혔다.',risk:{p:.15,text:'하지만 무리한 탓에 옆구리가 결렸다. 한동안 출전이 줄어든다.',share:-.2}}},
   {label:'평소대로 한다',sub:'클러치 상승',act:'fx',arg:{r:{clutch:1},buzz:1,text:'흔들리지 않는 모습이 오히려 인상적이었다는 평.'}}]),
  ()=>ev('family','부모님','야구와 학업','"야구도 좋지만 공부도 놓지 마라." 어머니의 걱정 섞인 한마디.',[
   {label:'야구에 올인한다',sub:'주요 능력 상승',act:'fx',arg:{main:1,text:'새벽 훈련을 하나 더 늘렸다.'}},
   {label:'공부도 챙긴다',sub:'클러치 상승',act:'fx',arg:{r:{clutch:2},text:'야구 밖의 세상을 알게 되니 마음이 단단해졌다.'}}]),
 ])()}
function flavorAm(n){
 return ev('manager','감독','야간 개인 훈련',`"불 꺼진 운동장에서 혼자 뭐 하냐?" 감독이 웃으며 다가왔다.`,[
  {label:'매일 밤 개인 훈련을 이어간다',sub:'주요 능력 상승',act:'fx',arg:{main:2,text:'남들이 잘 때 한 개씩 더. 몸이 기억하기 시작했다.'}},
  {label:'휴식도 훈련이다',sub:'클러치 상승',act:'fx',arg:{r:{clutch:2},text:'충분히 잔 다음 날, 공이 커 보였다.'}}])}
function flavorPro(n){
 const list=[
  ()=>{const PO=n.p.type==='P'&&!n.p.two,M=n.phase==='mlb',J=n.phase==='npb',lo=M?'마이너리그':J?'니군':'2군',lo2=M?'마이너리그':J?'니군(2군)':'퓨처스(2군)',up=M?'빅리그':'1군';return ev('manager','감독','슬럼프 면담',`"${PO?'요즘 공에 힘이 안 실리지?':'요즘 공이 안 보이지?'} ${lo} 내려가서 재정비하고 올래, 아니면 ${up}에서 부딪혀 볼래?"`,[
   {label:`${lo}에서 재정비한다`,sub:`개막을 ${lo2}에서 맞는다 · 출전 감소 · 능력 고르게 상승`,act:'fx',arg:{share:-.08,all:1,fut:1,text:`${M?'마이너리그 구장':J?'니군 구장':'퓨처스 구장'}의 땡볕 아래서 기본기를 다시 다졌다.\n개막은 ${lo2}에서 맞고, 감을 찾으면 ${up}에 올라간다.`}},
   {label:`${up}에서 정면 돌파`,sub:'클러치 승부 (성공 시 상승, 실패 시 하락)',act:'fx',arg:{coin:{p:.55,win:{r:{clutch:4},text:PO?'9회 무실점 완벽투로 슬럼프 탈출!':'끝내기 한 방으로 슬럼프 탈출!'},lose:{r:{clutch:-2},text:'부진이 길어졌다. 마음이 무겁다.'}}}}])},
  ()=>ev('media','구단 홍보팀','예능 출연 제안','"주말 인기 예능에서 섭외가 왔어요. 팬층 넓히기 딱 좋은 기회예요!"',[
   {label:'출연한다',sub:'인기 상승 (올스타 투표 유리)',act:'fx',arg:{pop:1,text:'방송 다음 날, 유니폼 판매량이 두 배로 뛰었다.'}},
   {label:'정중히 사양한다',sub:'주요 능력 상승',act:'fx',arg:{main:1,text:'그 시간에 배팅 케이지/불펜으로 향했다.'}}]),
  ()=>ev('media','SNS','악성 댓글',`지난 경기 실책 이후 SNS에 악성 댓글이 쏟아진다.`,[
   {label:'신경 끄고 훈련에 집중',sub:'클러치 상승',act:'fx',arg:{r:{clutch:2},text:'핸드폰을 사물함에 넣고 배트/글러브를 잡았다.'}},
   {label:'재치 있게 받아친다',sub:'인기 상승 · 클러치 소폭 하락',act:'fx',arg:{pop:1,r:{clutch:-1},text:'유쾌한 답글이 화제가 됐다.'}}]),
 ];
 if(n.age>=30)list.push(()=>ev('manager','감독','후배 멘토링',`"어린 애들이 너만 쳐다본다. 캠프 동안 후배들 좀 맡아줄 수 있겠나?"`,[
   {label:'멘토를 맡는다',sub:'클러치 상승 · 커리어 점수 상승',act:'fx',arg:{r:{clutch:2},legacy:1.5,text:'후배들 사이에서 "선배님"이 아니라 "형"이 됐다.'}},
   {label:'내 훈련에 집중한다',sub:'주요 능력 상승',act:'fx',arg:{main:1,text:'아직 내 야구도 끝나지 않았다.'}}]));
 if(n.salary>=10000)list.push(()=>ev('front','에이전트','개인 트레이너 고용',`"연봉도 올랐으니 전담 트레이너를 붙이죠. 몸이 재산입니다."`,[
   {label:'전담 트레이너를 고용한다',sub:'지구력·웨이트 상승',act:'fx',arg:{r:{sta:3,wt:3},text:'식단부터 수면까지 관리가 시작됐다.'}},
   {label:'구단 시스템으로 충분하다',act:'none'}]));
 return pick(list)()}

function interview(n){
 const p=n.p,age=n.age;
 if(p.type==='H'){
  if(['2B','3B','SS','C'].includes(p.pos)&&p.arch!=='grit'&&fldOf(p.r)<55&&age<=28&&chance(.5)){
   const to=p.r.spd>=60?'CF':pick(['LF','RF']);
   return ev('manager','감독','외야 전향 면담',`"수비 부담 때문에 네 방망이가 아깝다. ${jo(POS[to],'으로','로')} 옮기면 매일 라인업에 넣어줄 수 있어. 네 생각은 어때?"`,[
    {label:`${POS[to]} 전향을 받아들인다`,sub:'출전 기회 증가 · 수비 부담 감소',act:'changePos',arg:to},
    {label:'내야를 지키겠다',sub:'자존심은 지키지만 출전은 줄어들 수 있다',act:'declinePos'}])}
  if(age>=32&&!['1B','DH'].includes(p.pos)&&(fldOf(p.r)<62||p.r.spd<48)&&chance(.55)){
   return ev('manager','감독','베테랑 포지션 면담',`"발이 예전 같지 않다는 건 너도 알 거다. 1루수나 지명타자로 방망이에만 집중하는 건 어떻겠나?"`,[
    {label:'1루수로 전환한다',act:'changePos',arg:'1B'},{label:'지명타자에 전념한다',act:'changePos',arg:'DH'},
    {label:'원래 포지션을 고수한다',sub:'출전이 줄어들 수 있다',act:'declinePos'}])}
 }else{
  // 레전드 '끝판왕 돌부처': 2년 차부터 감독이 마무리를 제안한다. 거절해도 2년마다 다시 묻는다 (최대 4번)
  if(n.flags.legend==='stonebuddha'&&p.pos!=='CL'&&p.pos!=='SP'&&n.proStart){const y=n.year-n.proStart,A=n.flags.clAsk||{c:0,y:-9};
   if(y>=1&&A.c<4&&y-A.y>=2){n.flags.clAsk={c:A.c+1,y};
    const first=A.c===0;
    return ev('manager','감독','마무리 투수 제안',first?`"9회는 결국 배짱이다. 네 공은 마지막 이닝에 어울린다.\n올해부터 우리 팀 마무리를 맡아 보겠나?"`:`"전에 거절한 거 기억한다. 그래도 내 생각은 그대로야.\n9회는 네 자리다. 이번엔 맡아 주겠나?"`,[
     {label:'마무리를 맡겠습니다',sub:'9회의 주인 · 세이브를 쌓는다',act:'changePos',arg:'CL'},
     {label:'아직은 셋업맨으로 더 배우겠습니다',sub:'다음에 다시 제안받을 수 있다',act:'none'}])}}
  if(p.pos==='SP'&&(p.r.sta<50||age>=34)&&chance(.5)){
   const ch=[{label:'롱릴리프로 간다',sub:'긴 이닝을 막는 전천후 불펜',act:'changePos',arg:'LR'},{label:'필승조로 간다',sub:'홀드를 쌓는 셋업맨',act:'changePos',arg:'SU'}];
   if(stuffOf(p.r)>=62)ch.push({label:'마무리를 맡겠다',sub:'9회의 주인',act:'changePos',arg:'CL'});
   ch.push({label:'선발을 고수하겠다',sub:'출전이 줄어들 수 있다',act:'declinePos'});
   return ev('manager','감독','보직 변경 면담',`"5회 이후에 구위가 확 떨어진다. 짧게 전력으로 던지는 게 네게 맞을지도 몰라. 불펜으로 가 보겠나?"`,ch)}
  if(['RP','LR','SU','CL'].includes(p.pos)&&p.r.sta>=68&&age<=31&&chance(.45)){
   return ev('manager','감독','선발 전환 면담',`"그 체력이면 선발로 6이닝은 충분하다. 로테이션에 들어와라."`,[
    {label:'선발로 전환한다',act:'changePos',arg:'SP'},{label:'지금 보직이 좋다',sub:'출전이 줄어들 수 있다',act:'declinePos'}])}
  if(['SU','RP'].includes(p.pos)&&stuffOf(p.r)>=72&&chance(.35)){
   return ev('manager','감독','마무리 제안',`"올해부터 9회는 네 몫이다. 해낼 수 있겠나?"`,[
    {label:'마무리를 맡는다',act:'changePos',arg:'CL'},{label:'셋업맨이 편하다',act:'none'}])}
 }
 return null}
function pitchEvent(n){
 const p=n.p,own=p.pitches.map(x=>x.n);
 if(own.length>=4&&chance(.4)){
  const weak=p.pitches.filter(x=>!x.fast).sort((a,b)=>pitchVal(p,a)-pitchVal(p,b))[0];
  return ev('coach','투수코치','구종 봉인 제안',`"${jo(weak.n,'은','는')} 계속 맞아나간다. 봉인하고 주무기에 집중하자."`,[
   {label:`${weak.n} 봉인`,sub:'나머지 구종 가치 상승 · 제구 향상',act:'sealPitch',arg:weak.n},{label:'그대로 간다',act:'none'}])}
 const opts=shuffle(PITCH_POOL.filter(x=>!own.includes(x))).slice(0,2);if(!opts.length)return null;
 return ev('coach','투수코치','신구종 장착 제안',`"타자들이 네 공에 눈이 익었다. 새 무기를 하나 장착해 보자."`,[
  ...opts.map(o=>({label:`${o} 장착`,sub:'적응기 동안 제구 소폭 하락',act:'addPitch',arg:o})),{label:'지금 구종을 다듬겠다',act:'none'}])}
function convertEvent(n){const L=n.flags.legend&&typeof LEGEND_BY!=='undefined'?LEGEND_BY[n.flags.legend]:null;
 if(!L||!L.convert||n.p.type!=='P'||n.flags.convAsked)return null;n.flags.convAsked=n.year;
 return ev('coach','타격코치','타자 전향 면담','"불펜에서 던지는 것보다 배팅 케이지에서 치는 타구 소리가 더 크더라. 그 체격에 그 손목이면 방망이가 더 아깝다.\n타자로 전향하겠나?"',[
  {label:'타자로 전향한다',sub:'투수 기록은 통산 기록에 남는다',act:'convertH'},{label:'마운드를 지키겠다',sub:'투수로 계속 간다',act:'none'}])}
function formEvent(n){
 const P=n.p.type==='P';
 return ev('coach',P?'투수코치':'타격코치',P?'투구폼 교정 제안':'타격폼 교정 제안',P?'"팔 각도를 조금만 올리면 공 끝이 확 살아날 거다. 대신 몸에 익을 때까지 고생 좀 할 거야."':'"레그킥을 줄이고 히팅 포인트를 앞으로 당겨 보자. 성공하면 완전히 다른 타자가 된다."',[
  {label:'폼을 바꾼다',sub:'성공하면 큰 도약, 실패하면 슬럼프',act:'form'},{label:'내 폼을 믿는다',act:'none'}])}
function buildPre(n){
 const q=[],p=n.p;
 hostNews(n).forEach(x=>q.push(x));q.push(intlNotice(n));intlPre(n).forEach(x=>q.push(x));
 if(n.rehab&&n.rehab.year<=n.year)q.push(rehabEvent(n));
 if(n.phase==='hs'){if(chance(.5))q.push(flavorHS(n))}
 else if(n.phase==='univ'||n.phase==='indie'){if(chance(.4))q.push(flavorAm(n))}
 else if(n.phase==='milb')milbPre(n).forEach(x=>q.push(x));
 else if(n.phase==='kbo'||n.phase==='mlb'||n.phase==='npb'){
  if(n.phase==='npb')npbPre(n).forEach(x=>q.push(x));
  const inj=injuryEvent(n);if(inj){if(inj.injMonth==='2월')q.push(inj);else n.pendInj=needOf(n,inj,{t:p.type})}
  if(n.phase==='kbo'){mediaDay(n).forEach(x=>q.push(needOf(n,x,{fit:1})));const cv=convertEvent(n);if(cv)q.push(needOf(n,cv,{t:'P'}));const iv=cv?null:interview(n);if(iv)q.push(needOf(n,iv,{t:p.type,pos:p.pos,fit:1}));const ce=chanceEvent(n);if(ce)q.push(needOf(n,ce,{t:p.type,pos:p.pos,fit:1}))}
  if(p.type==='P'&&chance(.25)){const e=pitchEvent(n);if(e)q.push(needOf(n,e,{t:'P'}))}
  else if(chance(.18))q.push(needOf(n,formEvent(n),{t:p.type,two:!!p.two}));
  if(chance(.35)){const fp=needOf(n,flavorPro(n),{t:p.type,two:!!p.two});if(fp&&fp.title==='슬럼프 면담')fp.need.fit=1;q.push(fp)}
 }
 return q}

// ---- 고교 ----
function transferEvent(n){
 const sc=pick(ALL_SCHOOLS.filter(s=>TIER[s]===3));
 return ev('scout',`${sc} 감독`,'스카우트 전학 오퍼',`"${n.school}에서 그렇게 던지고/치는 걸 계속 봤다. 우리 학교로 오면 전국대회 우승을 같이 노릴 수 있다. 프로 스카우트들 눈에도 훨씬 잘 띄지."`,[
  {label:`${jo(sc,'으로','로')} 전학한다`,sub:'명문의 무대 · 전학 규정상 다음 해 상반기 대회 출전 제한',act:'transfer',arg:sc},
  {label:'의리를 지킨다',sub:`${n.school}에 남아 주전으로 계속 뛴다`,act:'stayHS'}])}
function scoutEstimate(n){const v=ovr(n.p)+Math.min(15,cnt(n,'amateur')*3)+({3:6,2:3,1:1}[n.tier]||0)+n.buzz-(n.flags.surgYear===n.year?10:0);
 return v>=65?'1라운드 상위 지명 유력':v>=60?'상위 라운드 지명 후보':v>=54?'중위 라운드 지명 예상':v>=47?'하위 라운드 지명 예상':v>=42?'지명 여부 불투명, 마지막 라운드에 걸릴 수도 있다':'이대로면 지명받기 어렵다'} // 드래프트 순번 공식(draftEvent)과 같은 기준
function pathEvent(n){
 return ev('manager',`${n.school} 감독`,'고3, 운명의 갈림길',`"프로 스카우트들 평가는 '${scoutEstimate(n)}'이란다. 드래프트에 나갈 거냐, 대학에서 더 키울 거냐. 네 인생이다."${n.flags.surgYear===n.year?'\n\n"수술 이력 때문에 구단들이 몸 상태를 걱정하고 있다. 대학에서 재활하며 몸값을 다시 올리는 방법도 있다."':''}`,[
  {label:'KBO 신인 드래프트 참가',sub:'실시간 중계로 운명이 결정된다',act:'enterDraft',arg:'hs'},
  {label:'대학 진학 (드래프트 거부)',sub:'2학년 후 얼리 드래프트 또는 졸업 후 재도전',act:'chooseUniv'}])}
function univEvent(){return ev('front','진로 상담','대학 선택','4년제 대학 야구부에서 러브콜이 왔다. 어디로 갈까?',UNIVS.map(u=>({label:u,act:'enrollUniv',arg:u})))}
function draftBonus(i){return i<=10?Math.round((50000-(i-1)*2800)/100)*100:i<=20?12000:i<=30?9000:i<=50?6000:3000}
function draftEvent(n,source){
 const o=ovr(n.p);
 let v=source==='hs'?o+Math.min(15,cnt(n,'amateur')*3)+({3:6,2:3,1:1}[n.tier]||0)+n.buzz+rnd(-4,4):o+Math.min(12,cnt(n,'amateur')*2.5)-4+rnd(-4,4);
 if(n.flags.surgYear===n.year)v-=rnd(7,13);
 let pk=source==='hs'?Math.round((67-v)*4.2)+1+ri(-4,4):Math.round((72-v)*2.6)+1+ri(-2,2);if(v>=(source==='hs'?71:78))pk=ri(1,3);pk=Math.max(1,pk);const my=pk<=110?pk:null;
 const order=shuffle(TEAMS.map(t=>t.id)),picks=[];
 const from=source==='hs'?n.school:n.univ;
 for(let i=1;i<=110;i++){const team=order[(i-1)%10];
  if(i===my)picks.push({i,team,name:n.p.name,school:from,pos:n.p.type==='P'?'투수':(['LF','CF','RF'].includes(n.p.pos)?'외야수':n.p.pos==='C'?'포수':'내야수'),me:true});
  else picks.push({i,team,name:randName(),school:chance(.75)?pick(ALL_SCHOOLS):pick(UNIVS),pos:pick(['투수','투수','투수','포수','내야수','내야수','외야수'])})}
 return {id:uid(),type:'draft',who:'news',speaker:'KBO',title:`${n.year+1} KBO 신인 드래프트`,data:{picks,my,source},choices:[{act:'draftDone'}]}}
function undraftedEvent(n,src){
 const ch=[];
 if(src==='hs')ch.push({label:'4년제 대학에 진학한다',sub:'대학에서 다시 드래프트를 노린다',act:'chooseUniv'});
 if(n.phase==='univ'&&n.grade<4)ch.push({label:'대학으로 돌아간다',sub:'4학년 졸업 드래프트에 재도전',act:'none'});
 ch.push({label:'독립야구단에 입단한다',sub:'육성선수 계약을 노리는 마지막 승부',act:'goIndie'});
 if(src!=='hs')ch.push({label:'야구공을 내려놓는다',act:'retire',arg:'early'});
 return ev('family','휴대폰 화면','끝내 불리지 않은 이름','마지막 라운드가 끝났다. 내 이름은 없었다.\n하지만 야구는 아직 끝나지 않았다.',ch)}
// 슈퍼루키: 고졸 신인 중 드물게 첫 프로 캠프에서 재능이 각성 (성장기 대폭발·1라운더면 확률↑) → 초반 5년 빠른 성장
const SR_P={base:.045,big:.05,first:.05},SR_JUMP=[10,13],SR_GROW=[1,2]; // 확률, 캠프 각성 오버롤 상승폭, 초반 성장 보너스
function superRookieEvent(n){if(n.source!=='hs'||n.age>19||n.flags.legend||n.flags.superRookie)return null;
 const pr=SR_P.base+(n.flags.spurtBig?SR_P.big:0)+(n.flags.draft&&n.flags.draft.round===1?SR_P.first:0);if(!chance(pr))return null;
 const p=n.p,before=clone(p.r),o0=ovr(p),P=p.type==='P',v0=P?maxVelo(p):maxEV(p);n.flags.superRookie=n.year+1;
 const tg=o0+ri(SR_JUMP[0],SR_JUMP[1]);let it=0;while(ovr(p)<tg&&it++<60){const ci=campInfo(n);applyCamp(n,pick(ci.keys.filter(k=>k!==ci.mis)),0)}
 news(n,'첫 스프링캠프에서 코칭스태프를 놀라게 하다 · 슈퍼루키 등장');
 return {id:uid(),type:'camp',who:'coach',speaker:'1군 스프링캠프',title:'슈퍼루키',data:{keys:Object.keys(p.r).filter(k=>p.r[k]!==before[k]),before,after:clone(p.r),
  head:'고졸 신인이 캠프를 뒤집어 놓았다',story:P?`첫 불펜 피칭. 공 열 개를 던지자 불펜이 조용해졌다.\n투수코치가 감독에게 다가가 낮게 말했다. "감독님, 저 친구는 2군에 둘 선수가 아닙니다."`:`첫 라이브 배팅. 1군 투수의 공을 연달아 담장 밖으로 넘겼다.\n타격코치가 웃음을 참지 못했다. "고졸 신인이 이러면 반칙이지."`,
  metric:{label:P?'최고 구속':'최고 타구 속도',from:v0,to:P?maxVelo(p):maxEV(p),unit:'km/h'}},choices:[{label:'확인'}]}}
function signPro(n,team,bonus){
 n.phase='kbo';n.team=team;n.salary=3000;n.bonus=bonus;n.grade=null;n.proStart=n.year+1;
 n.fa={service:0,need:n.source==='univ'?7:8,count:0};
 n.queue.unshift(numberEvent(n,team,'kbo','입단 · 등번호 선택'));if(n.p.two&&!n.flags.twoWay)n.flags.srDefer=1;else{const sr=superRookieEvent(n);if(sr)n.queue.splice(1,0,sr)}makeRival(n);if(n.p.two&&!n.flags.twoWay)n.queue.splice(1,0,twoWayEvent(n))} // 투타겸업 신인은 투/타를 고른 뒤에 슈퍼루키 판정 (고른 쪽 능력치로)

// ---- 프로 ----
// ================= 조장 · 주장 =================
function myRole(n){return n.role&&n.role.team===n.team&&n.phase==='kbo'?n.role:null}
function roleName(n,k){return k==='captain'?'주장':n.p.type==='P'?'투수조 조장':'야수조 조장'}
function leaderEvent(n){const r=myRole(n),s=lastStint(n),perf=seasonPerf(n),P=n.p.type==='P',yd=n.yd;if(!s||!yd||yd.level!=='kbo')return null;
 if(n.role&&!r)n.role=null;
 if(r&&(perf===0||perf===-1||(perf===1&&yd.stats.war<1.5))&&chance(.7)){const nm=roleName(n,r.kind);
  return ev('manager','1군 감독',`${nm} 완장, 어떻게 할까`,`시즌이 끝나고 감독실에 불려갔다.\n"요즘 많이 힘들어 보이더라. ${nm} 일이 짐이 된다면 내려놔도 괜찮다. 네 야구부터 되찾는 게 먼저야."`,[
   {label:'완장을 내려놓는다',sub:`${nm} 사임 · 부담이 줄어 ${P?'제구':'선구안'}·클러치 상승`,act:'roleDrop',arg:r.kind},
   {label:'책임지고 계속 맡는다',sub:'클러치 +1 · 팀 내 신망 상승, 부담은 그대로',act:'roleKeep',arg:r.kind}])}
 const est=yd.share>=.7&&s.seasons>=3&&n.age>=23&&perf!==0&&perf!==-1;
 if(!r&&est&&n.flags.roleOff!==n.team&&chance(.4)){n.flags.roleOff=n.team;const nm=roleName(n,'group');
  return ev('manager','1군 감독',`${nm} 제안`,`스프링캠프 출발을 앞두고 감독이 불렀다.\n"이제 너도 우리 팀 붙박이다. 올해 ${nm}을 맡아줬으면 한다. ${P?'투수들':'야수들'} 분위기는 네가 잡아라."`,[
   {label:'맡겠습니다',sub:`${nm} 취임 · 팀 내 신망·커리어 점수 상승, 부진하면 부담`,act:'roleTake',arg:'group'},{label:'아직은 제 야구에 집중하고 싶습니다',sub:'정중히 고사',act:'none'}])}
 if(r&&r.kind==='group'&&n.flags.capOff!==n.team&&n.year-r.since>=1&&n.age>=26&&s.seasons>=5&&perf===2&&chance(.45)&&(n.flags.capOff=n.team))
  return ev('manager','1군 감독','주장 제안',`"선수단 투표 결과가 나왔다. 압도적으로 네 이름이더라."\n감독이 웃으며 손을 내밀었다. "${teamLabel(n)}의 주장을 맡아줘."`,[
   {label:'주장 완장을 찬다',sub:'주장 취임 · 미디어데이 참석 · 커리어 점수 상승',act:'roleTake',arg:'captain'},{label:'조장 역할에 충실하겠습니다',sub:'정중히 고사',act:'none'}]);
 return null}
function teamResult(n){const y=n.yd;if(!y)return 0;if(y.awards.some(a=>a.k==='ring'))return 2;return y.rank&&y.rank<=5?1:0}
function mediaDay(n){if(n.phase!=='kbo')return [];const r=myRole(n),s=lastStint(n),o=ovr(n.p);
 const pick_=!r||r.kind!=='captain'?(s&&s.seasons>=1&&o>=58&&chance(proYear(n)<=3?.3:.22)):false;if(!(r&&r.kind==='captain')&&!pick_)return [];
 const tm=teamLabel(n),cap=r&&r.kind==='captain',P=n.p.type==='P';
 const intro=notice(`${n.year} KBO 미디어데이`,cap?`개막 일주일 전, 10개 구단 감독과 주장이 한자리에 모였다.\n${tm} 주장 자격으로 무대에 올랐다. 플래시가 쉴 새 없이 터진다.`:`개막을 앞둔 미디어데이. 감독이 "올 시즌 눈여겨볼 선수"로 나를 지목했다.\n감독 옆자리에 앉아 마이크를 잡았다.`,'media','KBO 미디어데이');
 if(pick_)n.flags.mpick=n.year;
 const ch='KBO 미디어데이',V=ivVars(n),B=IVB.media,q=ivQ(n,B.q,V);
 const ans=[['bold',ivQ(n,B.bold,V)],['humble',ivQ(n,B.humble,V)],['luck',ivQ(n,B.luck,V)]];
 const SUB={humble:'가을야구 목표 · 감독 신뢰 상승',bold:'우승 공약 · 인기 상승, 못 지키면 역풍',luck:'부담 내려놓기 · 클러치 상승'};
 return [intro,{id:uid(),type:'interview',who:'media',speaker:ch,title:'미디어데이 팀 목표',text:q,data:{kind:'media',channel:ch},choices:shuffle(ans).map(([st,t])=>({label:`"${t}"`,sub:SUB[st],act:'ivAnswer',arg:{kind:'media',style:st,quote:t,channel:ch,title:'미디어데이 팀 목표',sit:pick_?'pick':null}}))}]}
// ================= 투타겸업 =================
function hView(p){return {...p,type:'H',r:p.two.r,arch:p.two.arch,pos:p.two.pos,pitches:[]}}
function twoGrowth(n,lv,share){const p=n.p,b=clone(p.r);growth(n,lv,share);keysOf(p).forEach(k=>{const d=p.r[k]-b[k];if(d>0)p.r[k]=b[k]+Math.round(d*.95)});
 const hb=clone(p.two.r);n.p=hView(p);try{growth(n,lv,share*.8)}finally{n.p=p}H_KEYS.forEach(k=>{const d=p.two.r[k]-hb[k];if(d>0)p.two.r[k]=hb[k]+Math.round(d*.75)})}
function twoNote(n,lv,share){const p=n.p;if(!p.two)return;const h=simHitter(hView(p),lv,share*(n.flags.twoWay?.55:.7));n.yd.stats2=h;
 if(h.AB>0)n.yd.notes.push(`투타겸업 · 타자로는 ${h.G}경기 타율 ${f3(h.H/h.AB)} ${h.HR}홈런 ${h.RBI}타점`);if(n.flags.twoWay)n.legacyBonus+=1}
function twoWayEvent(n){const p=n.p,oP=ovr(p),oH=ovr(hView(p));
 return ev('coach','1군 수석코치','투수냐, 타자냐',`첫 프로 캠프. 수석코치가 불펜과 배팅 케이지를 번갈아 보더니 한숨을 쉬었다.\n"재능은 인정한다. 하지만 프로는 고등학교랑 달라. 둘 다 하다간 둘 다 놓친다. 하나만 하자."\n\n스카우트 평가 · 투수 OVR ${oP} / 타자 OVR ${oH}`,[
  {label:'투수에 전념한다',sub:`${POS[p.pos]} · 마운드에 모든 걸 건다`,act:'twoPick',arg:'P'},
  {label:'타자에 전념한다',sub:`${POS[p.two.pos]} · 방망이 하나로 승부한다`,act:'twoPick',arg:'H'},
  {label:'그래도 둘 다 하겠습니다',sub:'1년 시험 기회 · 성공 확률은 극히 낮다',act:'twoPick',arg:'TW'}])}
function twoRecheck(n){const p=n.p,f=n.flags;if(!p.two||!f.twoWay||f.twoWay===n.year)return null;if(f.twAsk&&n.year-f.twAsk<3)return null;
 const perf=seasonPerf(n),inj=(f.injYears||[]).filter(y=>y>=n.year-1).length,ageR=n.age>=32&&(!f.twAgeAsk||n.age-f.twAgeAsk>=3);
 const why=ageR?'age':inj>=2?'inj':perf===0?'slump':null;if(!why)return null;f.twAsk=n.year;if(why==='age')f.twAgeAsk=n.age;
 const oP=ovr(p),oH=ovr(hView(p)),T={age:`"너도 이제 ${n.age}살이다. 몸이 예전 같지 않다는 거, 본인이 제일 잘 알 거다. 투타를 다 하기엔 회복이 따라오지 않는다."`,inj:`"최근 2년 사이에만 ${inj}번을 다쳤다. 투타를 같이 하면서 몸에 쌓인 피로가 원인이라는 게 의료진 소견이다."`,slump:`"올해는 마운드에서도, 타석에서도 어중간했다. 둘 다 잡으려다 둘 다 놓치는 건 아닌지 생각해 봐야 할 때다."`}[why];
 return ev('coach',n.phase==='mlb'?'전담 코치':'1군 수석코치','이도류의 갈림길',`${T}\n투수 OVR ${dispR(oP)} / 타자 OVR ${dispR(oH)}. "이제는 하나에 집중하는 게 어떻겠나?"`,[
  {label:'투수에 전념한다',sub:'한 가지에 집중 · 전 능력치 +2',act:'twoPick',arg:'P'},{label:'타자에 전념한다',sub:'한 가지에 집중 · 전 능력치 +2',act:'twoPick',arg:'H'},
  {label:'그래도 이도류를 이어간다',sub:'내 야구는 둘 다 하는 야구다 · 클러치 +1',act:'twKeep'}])}
const _twKeep=(n)=>{n.p.r.clutch=clamp(n.p.r.clutch+1,1,100);news(n,'이도류 유지 선언');return '"끝까지 둘 다 하겠습니다." 코치가 한숨을 쉬더니 웃었다. "그래, 그게 너지."\n(클러치 +1)'};
function twoVerdict(n){const p=n.p,oP=ovr(p),oH=ovr(hView(p)),w=n.yd&&n.yd.stats?n.yd.stats.war:0,h=n.yd&&n.yd.stats2;
 const ok=oP>=60&&oH>=58&&w>=1&&h&&h.AB>=60&&h.H/h.AB>=.25&&chance(.4);n.flags.twTrial=null;
 if(ok){n.flags.twoWay=n.year;n.popularity+=2;news(n,'KBO 이도류 탄생');
  return notice('이도류 탄생',`시즌이 끝나고 코치가 먼저 찾아왔다.\n"내가 틀렸다. 너는 둘 다 해도 되는 선수다."\n구단은 공식적으로 투타겸업을 허락했다. 기사 제목이 쏟아진다. "KBO에도 이도류가 나타났다"\n\n(인기 +2 · 앞으로 매 시즌 타격 기록도 함께 쌓인다)`,'coach','1군 수석코치')}
 return ev('coach','1군 수석코치','시험은 끝났다',`"1년 지켜봤다. 솔직히 말하마. 이대로면 둘 다 어중간하다."\n투수 OVR ${oP} / 타자 OVR ${oH}. 이제는 정해야 한다.`,[
  {label:'투수에 전념한다',sub:'한 가지에 집중 · 전 능력치 +2',act:'twoPick',arg:'P'},{label:'타자에 전념한다',sub:'한 가지에 집중 · 전 능력치 +2',act:'twoPick',arg:'H'},
  {label:'그래도 겸업을 이어가겠습니다',sub:(oP<58&&oH<58)?'능력치가 부족해 퓨처스에서 시작할 가능성이 높다 · 내년에 다시 판정':'1년 더 시험 · 내년에 다시 판정',act:'twoPick',arg:'TW'}])}
function franchise(n){const s=lastStint(n);return (s&&s.seasons>=5&&ovr(n.p)>=68)||n.popularity>=4}
function proYear(n){return n.proStart?n.year-n.proStart+1:99}
// 신인 시절 기회 → 포텐 폭발
function chanceEvent(n){if(n.phase!=='kbo'||proYear(n)>4||n.flags.chanceYr===n.year||n.flags.breakout)return null;
 if(calcShare(n,'kbo')>=.6||!chance(.5))return null;n.flags.chanceYr=n.year;const P=n.p.type==='P';
 const line=P?(n.p.pos==='SP'?'5선발 자리를 너한테 맡긴다. 맞아도 계속 내보낼 거다.':'올해 필승조 한 자리 비워뒀다. 승부처에 올린다.'):`올해 ${POS[n.p.pos]} 주전은 너다. 삼진 먹어도 바꾸지 않는다.`;
 return ev('manager','1군 감독','감독의 믿음',`스프링캠프 마지막 날, 감독이 따로 불렀다.\n"${line}"\n구단도 리빌딩 기조를 밝혔다. 올해는 기회가 온다.`,[
  {label:'기회를 꽉 잡는다',sub:'출전 기회 대폭 상승 · 포텐 폭발 확률 상승',act:'grabChance',arg:1},
  {label:'욕심내지 않고 차근차근',sub:'출전 기회 소폭 상승 · 클러치 +1',act:'grabChance',arg:0}])}
function breakoutCheck(n,st,share){if(n.flags.breakout||proYear(n)>5||n.age>26||share<.45)return;
 const pr=clamp(.25+(share-.45)*.6+(n.mods_chance||0)*.12,.2,.7);if(!chance(pr))return;
 n.flags.breakout=n.year;const p=n.p,a=ARCH[p.arch],keys=keysOf(p).filter(k=>k!=='clutch'),fx=[];
 a.main.forEach(k=>{const d=ri(4,7);p.r[k]=clamp(p.r[k]+d,1,100);fx.push(`${LABEL[k]} +${d}`)});
 shuffle(keys.filter(k=>!a.main.includes(k))).slice(0,2).forEach(k=>{const d=ri(2,4);p.r[k]=clamp(p.r[k]+d,1,100);fx.push(`${LABEL[k]} +${d}`)});
 p.r.clutch=clamp(p.r.clutch+3,1,100);fx.push('클러치 +3');n.popularity+=1;news(n,'포텐 폭발! 1군 주전 도약');
 const P=p.type==='P';
 n.yd.breakoutEv=(notice('포텐 폭발',`1군 경기를 꾸준히 뛰면서 무언가 \'딸깍\' 맞아떨어졌다.\n${P?'포수 미트에 꽂히는 소리부터 달라졌다. 타자들이 내 공을 따라오지 못한다.':'투수의 공이 느리게 보이기 시작했다. 타석에 서는 게 즐겁다.'}\n코치진: "이제야 눈을 떴구나. 내년부터는 붙박이다."\n\n${fx.join(' · ')}`,'coach','1군 코치'))}
function tradeEvent(n,mid){
 const to=pick(TEAMS.filter(t=>t.id!==n.team)).id,age=n.age;
 const kind=age<=24?'유망주 출혈 트레이드':age<=30?'주전 맞트레이드':'베테랑 우승 청부사 트레이드';
 const why={'유망주 출혈 트레이드':`우승이 급한 ${TEAM[to].name}에서 너를 콕 집어 원했다. 미안하다.`,'주전 맞트레이드':'서로의 약점을 메우는 주전 대 주전 맞교환이다.','베테랑 우승 청부사 트레이드':`우승을 노리는 ${TEAM[to].name}이 마지막 퍼즐로 너를 찍었다.`}[kind];
 return ev('gm','단장','전격 트레이드 통보',`${mid?'7월 트레이드 마감 직전':'스토브리그 한복판'}, 단장실로 호출됐다.\n"${kind}다. 오늘부로 ${TEAM[to].name} 선수다. ${why}"`,[
  {label:'담담히 짐을 싼다',sub:'클러치 상승',act:'tradeAck',arg:{to,clutch:2,mid}},{label:'팬들에게 작별 인사를 남긴다',sub:'인기 상승',act:'tradeAck',arg:{to,pop:1,mid}}],{req:'kbo'})}
function avgWar(n,lv,k){const h=n.history.filter(x=>x.level===lv&&x.stats).slice(-k);return h.length?h.reduce((s,x)=>s+x.stats.war,0)/h.length:0}
// FA 시장가: 최근 3시즌 평균 WAR(w)로 등급을 매기고, 나이로 기간·연평균을 깎는다 (단위: 만원)
// 참고: 양의지 4+2년 152억, 나성범 6년 150억, 최정(38세) 4년 110억, 강백호 4년 최대 100억
const FA_TIER=[{min:7,t:'S',ann:[220000,320000],yrs:[5,6]},{min:5,t:'A',ann:[150000,240000],yrs:[4,6]},{min:3.2,t:'B',ann:[80000,150000],yrs:[4,4]},{min:1.5,t:'C',ann:[30000,80000],yrs:[3,4]},{min:-99,t:'D',ann:[10000,30000],yrs:[1,2]}];
function faMarket(n){const w=avgWar(n,'kbo',3),T=FA_TIER.find(x=>w>=x.min),a=n.age;
 const top=FA_TIER.find(x=>x.min<=99&&x.min>T.min&&x!==T),hi=FA_TIER[FA_TIER.indexOf(T)-1];
 const fr=hi?clamp((w-T.min)/(hi.min-T.min),0,1):clamp((w-7)/3,0,1); // 등급 안에서 성적이 좋을수록 상단
 let ann=T.ann[0]+(T.ann[1]-T.ann[0])*clamp(fr*.75+rnd(0,.25),0,1),yrs=ri(T.yrs[0],T.yrs[1]);
 if(a>=35){ann*=.7;yrs=Math.min(yrs,T.t==='S'||T.t==='A'?3:2)}else if(a>=32){ann*=.85;yrs=Math.min(yrs,T.t==='S'||T.t==='A'?4:3)}else if(a<=28&&(T.t==='S'||T.t==='A'))yrs=Math.max(yrs,5);
 return {ann:Math.round(ann/100)*100,yrs,tier:T.t,w}}
function faWarnEvent(n){n.flags.faWarn=n.year+1;const c=n.fa.count?'두 번째':'첫';
 return ev('front','에이전트','FA까지 1년',`"내년 시즌만 잘 치르면 ${c} FA입니다. 구단들은 직전 시즌 성적을 제일 크게 봅니다."\n에이전트가 계산기를 두드렸다. "이번 1년이 앞으로 몇 년의 몸값을 정합니다."`,[
  {label:'FA로이드, 몸을 갈아 넣는다',sub:'이번 시즌 경기력이 크게 오른다 · 대신 부상 위험이 커진다',act:'faRoid'},
  {label:'평소대로 한다',sub:'페이스를 지키며 시즌을 치른다',act:'none'}],{req:'kbo'})}
const _faRoid=n=>{n.flags.faRoid=n.year+1;news(n,'FA 직전 시즌 · 독하게 몸을 만든다');return '"이번 1년은 미친 듯이 해 보겠습니다." 비시즌부터 훈련량을 두 배로 늘렸다.\n몸이 버텨줄지는 아무도 모른다.'};
function roidOn(n){return n.flags.faRoid===n.year&&(n.phase==='kbo')}
// 시즌 한정 능력치 보정: FA로이드(+6) · 결혼 안정기(+1) · 이혼 후유증(-4) · 독기 재기(+3)
function statDelta(n){const f=n.flags,y=n.year;let d=roidOn(n)?6:0;const b=f.lifeBuff;if(b&&y>=b.a&&y<=b.b)d+=1;if(f.lifeDown&&f.lifeDown.y===y)d+=f.lifeDown.d;if(f.dokgiBuff===y)d+=3;if(n.phase==='mlb'&&n.mlb&&n.homeTeam)d+=([-12,-6][n.mlb.seasons]||0); // 빅리그 첫 2년 적응: KBO·NPB에서 건너간 선수만
 if(n.phase==='milb'&&isM(n)&&n.route==='intl'&&n.milb){const pen=[-4,-2][n.milb.yrs||0]||0;d+=n.flags.interp?Math.round(pen/2):pen} // 국제 계약 선수 타지 적응 (통역사 고용 시 절반)
 return d}
// ================= 사기 (0~10, 기준 5) =================
// 멘탈 능력치가 높을수록 같은 사건에도 사기가 덜 흔들린다 (변동 계수 1.3 → 0.55)
const moOf=n=>typeof n.morale==='number'?n.morale:5;
const moFactor=n=>clamp(1.5-n.p.r.clutch/80,.55,1.3);
function moraleAdd(n,d,raw){const b=moOf(n);n.morale=+clamp(b+(raw?d:d*moFactor(n)),0,10).toFixed(2);return n.morale-b}
// 경기력 배율: 사기 5 = 100%, 10 = 108%, 4 ≈ 95%, 3 ≈ 78%, 2 ≈ 65%, 1 = 50%, 0 = 40% (프로 무대에만 적용)
function moraleMult(n){const m=moOf(n);return m>=5?1+(m-5)*.016:Math.max(.4,1-.5*Math.pow((5-m)/4,1.2))}
const moLabel=m=>m>=8.5?'최고':m>=6.5?'좋음':m>=4?'보통':m>=2.5?'저조':'바닥';
function withRoid(n,fn){const d=statDelta(n),mu=isPro(levelKey(n))?moraleMult(n):1;if(!d&&mu===1)return fn();const p=n.p,b=clone(p.r);keysOf(p).forEach(k=>p.r[k]=clamp(Math.round(p.r[k]*mu)+d,1,100));try{return fn()}finally{p.r=b}}
function faEvent(n){
 const M=faMarket(n),R=v=>Math.round(v/100)*100;M.ann*=payMul(n,'fa');
 // 프랜차이즈 장기 계약: S·A등급 30세 이하일 때 원소속팀이 확률적으로 8년 장기 계약을 내민다
 const mega=(M.tier==='S'&&n.age<=29&&chance(.45))||(M.tier==='A'&&n.age<=28&&chance(.2));
 const home=mega?{annual:R(M.ann*rnd(.95,1.05)),yrs:8}:{annual:R(M.ann*rnd(.92,1.0)),yrs:M.yrs};
 // 라이벌 구단 오퍼: B등급 이상일 때 40% 확률로 원소속팀보다 연평균 30~40% 많은 금액을 써 낸다
 const rv=RIVAL[n.team],rvOn=!!rv&&['S','A','B'].includes(M.tier)&&chance(.4);
 const others=shuffle(TEAMS.filter(t=>t.id!==n.team&&t.id!==rv)).slice(0,rvOn?1:2).map(t=>({team:t.id,annual:R(M.ann*rnd(1.0,1.2)),yrs:clamp(M.yrs+(chance(.3)?1:0),1,M.tier==='S'?6:5)}));
 const ro=rvOn?{team:rv,annual:R(home.annual*rnd(1.3,1.4)),yrs:Math.min(home.yrs,6),rival:true}:null;if(ro)home.rivalRej=true;
 const npb=n.fa.count===0&&kboSeasons(n)>=8&&!(n.npb&&n.npb.done)&&ovr(n.p)>=68&&chance(.4)?npbOffer(n,'fa'):null;
 const head=mega?`"${TEAM[n.team].name}이 ${home.yrs}년 장기 계약을 들고 왔습니다. 사실상 종신 프랜차이즈 제안입니다."`:`"${TEAM[n.team].name}은 '${n.moved?'우리 팀의 기둥':'원클럽맨'}'으로 남아 달라고 합니다."`;
 const extra=(ro?`\n\n그리고 뜻밖의 한 장. 라이벌 ${jo(TEAM[rv].name,'이','가')} 원소속팀보다 훨씬 큰 금액을 써 냈다. 사인하는 순간 '배신자' 소리는 각오해야 한다.`:'')+(npb?`\n\n일본에서도 연락이 왔다. NPB ${jo(TEAM[npb.team].name,'이','가')} 해외 FA 자격으로 영입하고 싶다고 한다.`:'');
 const ch=[{label:`${TEAM[n.team].name} 잔류`,sub:`${home.yrs}년 총액 ${won(home.annual*home.yrs)}${mega?' · 프랜차이즈 장기 계약':n.moved?'':' · 원클럽맨의 길'}${ro?' · 라이벌의 유혹을 뿌리친다':''}`,act:'faStay',arg:home},
  ...(ro?[{label:`${TEAM[rv].name} 이적 (라이벌 구단)`,sub:`${ro.yrs}년 총액 ${won(ro.annual*ro.yrs)} · 배신자 낙인 · 영구결번 자격 상실`,act:'faMove',arg:ro}]:[]),
  ...others.map(o=>({label:`${TEAM[o.team].name} 이적`,sub:`${o.yrs}년 총액 ${won(o.annual*o.yrs)} · 영구결번 자격 상실`,act:'faMove',arg:o})),
  ...(npb?[{label:`NPB ${TEAM[npb.team].name} 진출 (해외 FA)`,sub:`${npbTerms(npb)} · 외국인 1군 엔트리 4명 제한 · 첫해 니군 강등 위험`,act:'npbGo',arg:npb}]:[])];
 return ev('front','에이전트',`FA 권리 취득`,`드디어 FA다. 테이블 위에 ${['','한','두','세','네','다섯'][ch.length]||ch.length} 장의 계약서가 놓였다.\n${head}${extra}`,ch,{req:'kbo'})}
// ================= MLB 포스팅 · 오퍼 비교 =================
const kboSeasons=n=>n.history.filter(h=>h.level==='kbo'&&h.stats&&h.stats.G).length;
function postEligible(n){const o=ovr(n.p),PC=LC('KBO').posting;if(n.mlb.done||n.mil.status==='none'||n.age>PC.maxAge||o<PC.minOvr||kboSeasons(n)<PC.minSeasons)return false;
 if(n.flags.postFail&&n.year-n.flags.postFail<PC.retryGap)return false;return avgWar(n,'kbo',3)>=PC.minWar}
function mlbInterest(n){const o=ovr(n.p),aw=avgWar(n,'kbo',3),big=cnt(n,'mvp')>=1||cnt(n,'title')+cnt(n,'gg')>=4;return mainDisp(n.p)>=89&&aw>=(n.p.type==='P'?3.5:3.2)}
function mainDisp(p){const m=ARCH[p.arch].main;return m.reduce((t,k)=>t+dispR(effR(p.r,k)),0)/m.length}
function mlbPostEvent(n){
 return ev('front','에이전트','해외 진출 도전',`"KBO에서 증명할 건 다 증명했어요. 이번 겨울 포스팅을 신청해 볼까요?\n다만 빅리그 구단들이 얼마나 관심을 보일지는 장담 못 합니다."`,[
  {label:'포스팅을 신청한다',sub:'빅리그 구단들의 평가를 받는다 · 관심이 부족하면 무산되고 KBO에 남는다',act:'mlbPost'},
  {label:'KBO에 남는다',sub:`${TEAM[n.team].name}에서 계속 뛴다 · 2년 뒤 다시 도전할 수 있다`,act:'postSkip'}],{req:'kbo'})}
const _mlbPost=(n)=>{if(mlbInterest(n)){n.queue.unshift(mlbOfferEvent(n));return null}
 n.flags.postFail=n.year;n.p.r.clutch=clamp(n.p.r.clutch-1,1,100);news(n,'MLB 포스팅 무산 · KBO 잔류');
 return `포스팅 마감일. 에이전트의 전화는 끝내 울리지 않았다.\n"MLB 구단들의 관심이 부족해 무산되었습니다."\n${TEAM[n.team].name}에 남아 다시 증명하기로 했다. (클러치 -1 · 2년 뒤 재도전 가능)`};
const STR_TXT={contend:'우승 후보',mid:'중위권',rebuild:'리빌딩'};
function mlbOffers(n,k,base){base*=payMul(n,'fa');const tiers=shuffle(['contend','mid','rebuild',pick(['contend','mid','rebuild'])]).slice(0,k);
 const cl=shuffle(MLB.filter(t=>t.id!==n.mlb.team)).slice(0,k);
 return cl.map((c,i)=>{const t=tiers[i],P={contend:[1,1.15,.1,.15,.1],mid:[.95,1.1,.45,.4,.35],rebuild:[.9,1.05,.85,.6,.65]}[t];
  const annual=Math.round(base*rnd(P[0],P[1])/100)*100,yrs=t==='contend'?ri(4,5):ri(3,4);let mv=chance(P[2]),tv=chance(P[3]),oo=chance(P[4]);if(t==='rebuild'&&!mv&&!oo)mv=true;
  return {team:c.id,name:c.name,div:c.div,str:t,annual,yrs,mv,tv,oo}})}
function offerChoice(o,act){return {label:`${o.name} (${o.div})`,sub:`${o.yrs}년 총액 ${won(o.annual*o.yrs)} · ${STR_TXT[o.str]}`,act,arg:o,offer:o}}
function mlbOfferEvent(n){const o=ovr(n.p),base=clamp((o-75)*9000,40000,300000),k=o>=90?4:3;
 const L=mlbOffers(n,k,base);
 return {id:uid(),type:'offers',who:'front',speaker:'에이전트',title:'꿈의 무대: 빅리그 오퍼',text:`포스팅 결과가 나왔다. ${k}개 구단이 서로 다른 조건을 내밀었다.\n"우승 후보는 돈과 무대를 주지만 조건이 까다롭고, 리빌딩 팀은 거부권과 옵트아웃을 얹어 줍니다."`,
  choices:[...L.map(x=>offerChoice(x,'mlbGo')),{label:'국내에 남는다',sub:`${TEAM[n.team].name}에서 계속 뛴다 · 2년 뒤 다시 도전할 수 있다`,act:'postSkip'}],req:'kbo'}}
function optOutEvent(n){const o=ovr(n.p),aw=avgWar(n,'mlb',2),base=clamp((o-75)*9000+aw*4000,30000,350000);
 const L=mlbOffers(n,3,base);n.mlb.optList=L;
 return ev('front','에이전트','옵트아웃 조항 발동 시점',`계약 2년 차가 끝났다. 계약서의 옵트아웃 조항을 쓸 수 있다.\n"남은 계약을 깨고 FA 시장에 나가면 이런 조건들이 기다리고 있어요. 아니면 지금 계약대로 갑니다."`,[
  {label:`옵트아웃 행사 · FA 시장으로`,sub:L.map(x=>`${x.name} ${x.yrs}년 ${won(x.annual*x.yrs)}`).join(' / '),act:'optOut'},
  {label:`${TEAM[n.mlb.team].name}에 남는다`,sub:`잔여 ${n.mlb.years}년 · 연봉 ${won(n.mlb.annual)} 유지`,act:'fx',arg:{r:{clutch:1},text:'"여기서 끝까지 해보겠습니다." 계약서를 그대로 서랍에 넣었다.'}}])}
const _optOut=(n)=>{n.mlb.optUsed=true;const L=n.mlb.optList||mlbOffers(n,3,n.mlb.annual);
 n.queue.unshift({id:uid(),type:'offers',who:'front',speaker:'에이전트',title:'FA 재도전 · 빅리그 오퍼',text:'옵트아웃을 행사했다. 이제 다시 자유의 몸이다.\n세 구단의 조건을 비교해 보자.',choices:L.map(x=>offerChoice(x,'mlbSign'))});
 news(n,`옵트아웃 행사 · ${TEAM[n.mlb.team].name} 잔여 계약 파기`);return null};
const _mlbSign=(n,a)=>{const from=n.mlb.team;Object.assign(n.mlb,{team:a.team,years:a.yrs,annual:a.annual,yrs0:a.yrs,str:a.str,mv:!!a.mv,tv:!!a.tv,oo:!!a.oo,optUsed:!a.oo});n.salary=a.annual;
 news(n,`FA ${TEAM[a.team].name} ${a.yrs}년 ${won(a.annual*a.yrs)}`);if(a.team!==from)n.queue.unshift(numberEvent(n,a.team,'mlb','입단 · 등번호 선택'));
 return `${TEAM[a.team].name}과 ${a.yrs}년 총액 ${won(a.annual*a.yrs)}에 사인했다.${a.oo?'\n이번 계약에도 옵트아웃 조항이 들어갔다.':''}`};
function mlbTradeEvent(n){const to=pick(MLB.filter(t=>t.id!==n.mlb.team)).id,str=pick(['contend','mid','rebuild']);
 return ev('gm',`${TEAM[n.mlb.team].name} 단장`,'트레이드 통보',`"구단 방향이 바뀌었다. 오늘부로 ${TEAM[to].name} 선수다."\n계약에 트레이드 거부권이 없어 막을 방법이 없다.`,[
  {label:'담담히 짐을 싼다',sub:`${TEAM[to].name} (${STR_TXT[str]})로 이적 · 클러치 상승`,act:'mlbTrade',arg:{to,str}}])}
const _mlbTrade=(n,a)=>{const from=n.mlb.team;n.mlb.team=a.to;n.mlb.str=a.str;news(n,`${TEAM[from].name} → ${TEAM[a.to].name} 트레이드`);n.p.r.clutch=clamp(n.p.r.clutch+1,1,100);
 n.queue.unshift(numberEvent(n,a.to,'mlb','합류 · 등번호 선택'));return null};
function homecomingFeed(n,from){if(from==='npb')return npbHomeFeed(n);const V=ivVars(n,{team:n.homeTeam});V.tm=TEAM[n.homeTeam].name;V.no=String(n.homeNo);
 const head=`[금의환향] 빅리그를 호령한 ${V.nm}, 친정팀 ${jo(V.tm,'으로','로')} 전격 복귀! 구단이 비워둔 #${V.no}번 다시 단다`;
 const cs=labelCh(sitComments('home',4,V).concat(sitComments('home',2,V)));const b=n.p.r.clutch;n.p.r.clutch=clamp(b+2,1,100);n.popularity+=1;
 return {id:uid(),type:'snsfeed',who:'media',speaker:'스포츠 뉴스 속보',title:'금의환향',data:{cs,quote:head,qtitle:'헤드라인',d:n.p.r.clutch-b,before:b,after:n.p.r.clutch,fx:['인기 +1']},choices:[{label:'확인'}]}}
function milIntl(n){const o=ovr(n.p),L=[];[1,2].forEach(d=>{const y=n.year+d;['ag','oly'].forEach(k=>{if(!INTL[k].is(y))return;const T=INTL[k],age=n.age+d;
  const ok=isM(n)?o+d*2>=(n.phase==='mlb'?64:60):T.pick({age},o+d*2),cond=k==='ag'?'금메달':'메달';L.push({y,d,k,name:T.name,month:T.month,cond,age,ok})})});return L}
function milEvent(n){
 const forced=n.age>=27,U=milIntl(n);
 const ch=[{label:'상무 피닉스 지원',sub:'1.5년 복무하며 퓨처스에서 뛰고 능력치 상승 (합격 보장 없음)',act:'sangmu'},
  {label:'현역 입대',sub:'1.5년 동안 야구 공백 · 능력치 하락',act:'active'}];
 U.filter(u=>u.age<=29).forEach(u=>ch.push({label:`${u.d===1?'내년':'2년 뒤'} ${u.name}까지 입대를 미룬다`,sub:`${u.cond} 시 병역 특례 · 실패하면 상무 지원 기한이 지나 현역 입대`,act:'milBet',arg:{year:u.y,k:u.k,name:u.name}}));
 if(!forced)ch.push({label:'한 해 더 미룬다',sub:'올해는 병역 계획을 정하지 않고 1군에서 뛴다',act:'none'});
 const info=U.length?U.map(u=>`${u.y}년 ${u.month} ${u.name} (${u.d===1?'내년':'2년 뒤'}) · ${u.cond} 시 병역 특례 · 대표 발탁 ${u.ok?'유력':'불투명'}`):['1~2년 안에 병역 특례가 걸린 국제대회(아시안게임·올림픽)가 없다'];
 return ev('front','구단 운영팀','병역 문제',forced?`"상무 지원 마지노선입니다. 올겨울 입대하든지, 아니면 국제대회에 모든 걸 걸든지 정해야 합니다."`:`"병역 계획을 세워야 할 때입니다.${U.length?` ${U[0].d===1?'내년':'2년 뒤'}엔 ${jo(U[0].name,'이','가')} 있긴 하죠.`:''}"`,ch,{req:'kbo',info,infoTitle:'다가오는 국제대회'})}
function milFailEvent(n,B){const T=INTL[B.k],yd=n.yd||{},nt=(yd.notes||[]).join('\n');
 const why=(yd.intlDrop||[]).includes(T.name)?`부상으로 ${T.name} 대표팀에서 낙마했다.`:(yd.declined||[]).includes(T.name)?`${T.name} 차출을 스스로 고사했다.`:nt.includes(`${T.name} 국가대표 합류`)?`${T.name}에서 ${B.k==='ag'?'금메달':'메달'}을 따내지 못했다.`:`${T.name} 최종 엔트리에 이름이 없었다.`;
 news(n,`${T.name} 병역 특례 무산 · 현역 입대 확정`);
 const cm=pick(['"상무 기한까지 넘기고 올인했는데… 이건 너무 가혹하다"','"현역 가서 몸 잘 만들고 와라. 기다린다"','"도박이 실패했네. 그래도 1년 반이면 금방이다"','"이래서 미리 상무 가라고 했잖아ㅠㅠ"','"전역하는 날 잠실 꽉 채워 준다"']);
 return ev('front','구단 운영팀','병역 특례 무산',`${why}\n상무 지원 기한도 이미 지났다. 이번 겨울, 현역으로 입대해야 한다.\n\n커뮤니티 반응: ${cm}`,[{label:'현역 입대',sub:'1.5년 동안 야구 공백 · 능력치 하락',act:'active'}],{req:'kbo'})}
const _milBet=(n,a)=>{n.flags.milBet=a;news(n,`입대 연기 · ${a.year} ${a.name} 병역 특례 도전`);return `"${a.year} ${a.name}에 모든 걸 걸겠습니다."\n입대를 미뤘다. 이제 상무로 갈 길은 없다. 태극마크와 메달, 아니면 현역이다.`};
// 갑작스러운 은퇴에도 은퇴식은 연다
function ceremonyEv(n,kind){const p=n.p,tm=teamLabel(n),why=kind==='coach'?'플레잉코치로 새 출발을 앞두고':kind==='age'?'세월 앞에 유니폼을 벗기로 하고':'갑작스러운 은퇴 발표였지만';
 return ev('news',`${tm} 홈 구장`,'은퇴식',`${why}, 구단은 서둘러 은퇴식을 준비했다.\n홈 구장 전광판에 데뷔부터 마지막 경기까지의 장면이 흐르고, 동료들이 한 명씩 다가와 안아준다.\n관중석에서 등번호 ${p.no}번 응원가가 울려 퍼진다.`,[
  {label:'관중석을 향해 마지막 인사를 한다',act:'retire',arg:kind}])}
function releaseEvent(n){
 return ev('gm',`${TEAM[n.team].name} 단장`,'방출 통보',`"구단은 리빌딩을 결정했다. 내년 선수 계약은 어렵다… 대신 플레잉코치 자리를 제안하고 싶다."`,[
  {label:'플레잉코치를 수락한다',sub:'후배들을 이끌며 유니폼을 벗는다',act:'retire',arg:'coach'},
  {label:'타 구단 입단 테스트에 도전',sub:'최저 연봉이라도 그라운드에 서고 싶다',act:'relTest'},
  ...(ovr(n.p)>=62&&!(n.npb&&n.npb.done)&&chance(.55)?(()=>{const o=npbOffer(n,'rel');return [{label:`일본 ${TEAM[o.team].name}의 러브콜에 응한다`,sub:`${npbTerms(o)} · 외국인 엔트리 경쟁 · 첫해 니군 강등 위험`,act:'npbGo',arg:o}]})():[]),
  {label:'현역 은퇴를 선언한다',act:'retire',arg:'retire'}])}
function mlbEndEvent(n,old){
 const home=n.homeTeam,ann=Math.round(clamp(ovr(n.p)*500,15000,250000)/100)*100;
 const ch=[{label:`친정팀 ${TEAM[home].name} 복귀`,sub:`${n.age>=35?2:3}년 연평균 ${won(ann)}`,act:'kboReturn',arg:{team:home,annual:ann,yrs:n.age>=35?2:3}}];ch[0].sub=`${n.age>=35?2:3}년 총액 ${won(ann*(n.age>=35?2:3))}`;
 if(!old&&ovr(n.p)>=80){const sa=Math.round(n.salary*rnd(.8,1.1)/100)*100;ch.push({label:'빅리그에 남는다',sub:`2년 총액 ${won(sa*2)}`,act:'mlbStay',arg:{yrs:2,annual:sa}})}
 ch.push({label:'여기서 은퇴한다',act:'retire',arg:'retire'});
 return ev('front','에이전트','빅리그 계약 만료',`"${TEAM[n.mlb.team].name}과의 계약이 끝났습니다. 친정팀에서 '돌아와 달라'는 연락이 왔어요."`,ch)}
function demoteEvent(n){
 return ev('manager',`${TEAM[n.mlb.team].name} 감독`,'마이너리그 강등 통보',`"마이너리그에서 감을 찾고 오는 게 좋겠다." 계약에 마이너리그 거부권이 없어 구단의 결정을 따라야 한다.`,[
  (()=>{const an=Math.round(clamp(ovr(n.p)*450,12000,200000)/100)*100;return {label:`친정팀 ${TEAM[n.homeTeam].name}로 돌아간다`,sub:`3년 총액 ${won(an*3)}`,act:'kboReturn',arg:{team:n.homeTeam,annual:an,yrs:3}}})(),
  {label:'마이너리그에서 다시 시작한다',sub:'개막을 마이너리그에서 맞고 콜업을 노린다 · 능력치 고르게 +1',act:'fx',arg:{share:-.45,all:1,text:'짐을 싸서 마이너리그 구단으로 향했다. 긴 버스 이동, 작은 구장, 그래도 매일 경기에 나선다. 콜업 전화만 기다린다.'}},
  ])}

function buildOff(n){
 const q=[],p=n.p,o=ovr(p);
 if(n.flags.farewell===n.year&&isPro(n.phase)){const tm=teamLabel(n);
  q.push(ev('news',`${tm} 홈 구장`,'마지막 경기, 은퇴식',`시즌 최종전이 끝나고 조명이 꺼졌다. 한 줄기 스포트라이트가 ${p.type==='P'?'마운드':'타석'} 위의 나를 비춘다.\n전광판에 데뷔부터 오늘까지의 장면이 흐르고, 동료들이 한 명씩 다가와 안아준다.\n관중석에서 등번호 ${p.no}번 응원가가 울려 퍼진다.`,[
   {label:'관중석을 향해 마지막 인사를 한다',act:'retire',arg:'farewell'}]));return q}
 {const cr=clRegainEvent(n);if(cr)q.push(cr)}
 if(isM(n))mOff(n,q); else if(isLH(n))lOff(n,q); // MLB 독립 모드 · NPB/CPBL 독립 모드: 국적별 입단 루트 · 마이너 승격 · 서비스 타임 계약
 else if(n.phase==='hs'){
  if(n.grade<3&&n.tier===1&&!n.flags.transferred&&o>=(n.grade===1?37:45)&&chance(.8))q.push(transferEvent(n));
  if(n.grade===3)q.push(pathEvent(n));
 }else if(n.phase==='univ'){
  if(n.grade===2)q.push(ev('manager',`${n.univ} 감독`,'얼리 드래프트',`"2학년이면 얼리 드래프트 신청 자격이 있다. 스카우트 평가는 나쁘지 않아. 나갈 테냐?"`,[
   {label:'얼리 드래프트 신청',sub:'지금 프로에 도전한다',act:'enterDraft',arg:'univ'},{label:'4학년까지 다닌다',sub:'2년 더 성장한 뒤 재도전',act:'none'}]));
  if(n.grade>=4){q.push(notice('졸업 드래프트','4년의 대학 생활이 끝났다. 다시 한 번, 드래프트 무대다.','news','대학야구'));q.push(draftEvent(n,'univ'))}
 }else if(n.phase==='indie'){
  if(o>=48||chance(.15)){const t=pick(TEAMS);
   q.push(ev('scout',`${t.name} 스카우트`,'육성선수 계약 제안',`"독립리그에서 뛰는 모습 계속 지켜봤어. 육성선수로 시작하자. 최저 연봉이지만 1군 등록은 네 하기 나름이야."`,[
    {label:'육성선수로 입단한다',sub:`${t.name} · 연봉 ${won(3000)}`,act:'ikseong',arg:t.id},{label:'1년 더 독립리그에서',act:'none'}]))}
  else if(n.age>=25)q.push(ev('family','동료','독립리그의 겨울','"우리 나이도 이제…" 동료의 말끝이 흐려졌다.',[{label:'1년만 더 버틴다',act:'none'},{label:'꿈을 내려놓는다',act:'retire',arg:'early'}]));
 }else if(n.phase==='kbo'){
  const w=n.yd&&n.yd.stats?n.yd.stats.war:0,under=!!(n.contract&&n.contract.years>1);
  const so=n.salOffer;n.salOffer=null;if(so)n.salary=so.offer; // 협상 전 기본값 = 구단 제시액
  if(n.flags.twTrial===n.year&&n.p.two)q.push(twoVerdict(n));
  {const tr=twoRecheck(n);if(tr)q.push(tr)}
  const le=leaderEvent(n);if(le)q.push(tagTeam(n,le));
  if(n.age>=37&&!n.flags.farewell&&chance(.55))q.push(veteranEvent(n));
  if(n.age>=43){q.push(ev('news','세월','마지막 시즌','몸이 먼저 신호를 보낸다. 이제는 내려놓을 때다.',[{label:'유니폼을 벗는다',act:'retire',arg:'age'}]));return q}
  if(!under&&n.age>=32&&(o<60||(n.age>=36&&w<1))){q.push(releaseEvent(n));return q}
  if(postEligible(n))q.push(mlbPostEvent(n));
  if(so&&so.y===n.year&&!(!under&&n.fa.service>=n.fa.need))q.push(tagTeam(n,salaryEvent(n,so)));
  if(!under&&n.fa.service>=n.fa.need)q.push(faEvent(n));
  else if(n.fa.service+1>=n.fa.need&&!(n.contract&&n.contract.years>2)&&n.age<=37&&n.flags.faWarn!==n.year+1)q.push(tagTeam(n,faWarnEvent(n)));
  if(n.mil.status==='none'){const B=n.flags.milBet;if(B){if(n.year>=B.year){n.flags.milBet=null;q.push(milFailEvent(n,B))}}else if(n.age>=LC('KBO').military.ageMin&&n.age<=LC('KBO').military.ageMax)q.push(milEvent(n))}
  if(!under&&!franchise(n)&&chance(.03))q.push(tagTeam(n,tradeEvent(n,false)));
 }else if(n.phase==='mlb'){
  n.mlb.years--;const w=n.yd&&n.yd.stats?n.yd.stats.war:0;{const tr=twoRecheck(n);if(tr)q.push(tr)}
  if(n.age>=39)q.push(mlbEndEvent(n,true));else if(n.mlb.years<=0)q.push(mlbEndEvent(n,false));
  else if(n.mlb.oo&&!n.mlb.optUsed&&n.mlb.seasons===2)q.push(optOutEvent(n));
  else if(w<.5&&chance(.5)&&!n.mlb.mv)q.push(demoteEvent(n));
  else if(!n.mlb.tv&&chance(.1))q.push(mlbTradeEvent(n));
 }else if(n.phase==='npb'){
  const N=n.npb,w=n.yd&&n.yd.stats?n.yd.stats.war:0;N.years--;{const tr=twoRecheck(n);if(tr)q.push(tr)}
  if(n.age>=40)q.push(npbEndEvent(n,true));
  else if(N.big===n.year&&!N.asked){N.asked=true;q.push(npbCrossEvent(n))}
  else if(N.years<=0)q.push(npbEndEvent(n,false));
  else if(N.opt&&N.seasons===1){if(w<1&&chance(.65)){N.years=0;q.push(npbEndEvent(n,false,true))}else q.push(notice('계약 옵션 실행',`${jo(TEAM[N.team].name,'이','가')} 계약 옵션(+1년)을 실행했다. 일본에서 한 시즌 더 뛴다.`,'front',`${TEAM[N.team].name} 구단`))}
 }
 if(isPro(n.phase)){const ad=adEvent(n);if(ad)q.push(needOf(n,ad,{nomil:1}))}
 if(isPro(n.phase)){if(n.flags.dokgi===n.year)q.push(dokgiEvent(n));else{const le=lifeEvent(n);if(le)q.push(le.title==='사생활 논란'?needOf(n,le,{nomil:1}):le)}}
 return q}

function finalEvent(n,i){
 const t=n.yd.tourneys[i];
 if(n.p.type==='P')return ev('manager',`${n.school} 감독`,`${t.name} 결승전`,`9회, 1점 차 리드. 투구수는 이미 112개.\n감독이 마운드에 올라와 묻는다. "더 던질 수 있겠나?"`,[
  {label:'끝까지 던진다 (강행)',sub:'우승 확률 상승 · 팔꿈치 부상 위험',act:'finalPush',arg:i},{label:'여기서 내려온다 (관리)',sub:'몸을 지킨다 · 우승 확률 하락',act:'finalManage',arg:i}]);
 return ev('manager',`${n.school} 감독`,`${t.name} 결승전`,`9회말 2사 만루, 한 점 차. 타석에 들어서는 너에게 감독이 사인을 보낸다.\n"네 스윙을 해라."`,[
  {label:'초구부터 풀스윙',sub:'파워 승부',act:'finalSwing',arg:{i,k:'pow'}},{label:'짧게 밀어친다',sub:'컨택 승부',act:'finalSwing',arg:{i,k:'con'}}])}
function hsAwards(n,t,win,pl,boost){
 t.awards=[];if(pl<.5)return;const o=ovr(n.p),st=n.yd.stats,list=t.awards;
 if(win){if(chance(clamp(.28+(o-40)*.012+boost,.05,.92)))list.push('MVP');else if(n.p.type==='P'&&chance(.5+boost))list.push('우수투수상')}
 else if(t.result==='준우승'&&n.p.type==='P'&&chance(.2))list.push('우수투수상');
 if(n.p.type==='H'){const avg=st&&st.AB?st.H/st.AB:0;if(chance(clamp(.06+(avg-.32)*1.6+(win?.12:0),0,.7)))list.push('타격상')}
 list.forEach(a=>n.yd.awards.push({name:`${t.name} ${a}`,k:'amateur'}))}

const ACT={
 none:()=>null,
 fx:(n,a)=>applyFx(n,a),
 transfer:(n,sc)=>{const old=n.school;n.school=sc;n.tier=TIER[sc];n.flags.transferred=true;n.mods.transferBan=true;n.buzz+=2;news(n,`${old} → ${sc} 전학`);
  return `${jo(sc,'으로','로')} 전학했다. 명문의 유니폼은 무겁다.\n전학 규정 때문에 내년 상반기 두 대회는 벤치에서 지켜봐야 한다.`},
 stayHS:(n)=>{n.p.r.clutch=clamp(n.p.r.clutch+3,1,100);n.legacyBonus+=.5;return '"에이스가 남는다!" 동료들이 헹가래를 쳤다. 클러치 +3'},
 enterDraft:(n,src)=>{n.queue.unshift(draftEvent(n,src));return null},
 chooseUniv:(n)=>{n.queue.unshift(univEvent());return null},
 enrollUniv:(n,u)=>{n.phase='univ';n.univ=u;n.grade=0;n.source='univ';news(n,`${u} 야구부 입학`);return `${u} 야구부에 입학했다. 4년, 혹은 2년 뒤 다시 드래프트에 도전한다.`},
 goIndie:(n)=>{n.phase='indie';n.grade=null;news(n,'독립야구단 드림워커스 입단');return '독립야구단 드림워커스에 입단했다. 낮엔 훈련, 밤엔 아르바이트. 그래도 꿈은 크다.'},
 draftDone:(n,_,e)=>{if(e.data.lg==='MLB')return mDraftDone(n,e);if(e.data.lg==='NPB'||e.data.lg==='CPBL')return lDraftDone(n,e);const {my,picks}=e.data;
  if(my){const pk=picks[my-1],r=Math.ceil(my/10),s=(my-1)%10+1,b=draftBonus(my);
   n.flags.draft={round:r,slot:s,team:pk.team,year:n.year+1};{const isP=n.p.type==='P',c=picks.filter(x=>x&&!x.me&&x.team!==pk.team&&((x.pos==='투수')===isP)).sort((a,b)=>Math.abs(a.i-my)-Math.abs(b.i-my)).slice(0,4);if(c.length)n.flags.rivalSrc=Object.assign({},pick(c))}news(n,`신인 드래프트 ${r}라운드 ${s}순위 ${TEAM[pk.team].name} 지명`);
   signPro(n,pk.team,b);n.queue.unshift(interviewEvent(n,'draft',{round:r,slot:s,team:pk.team}));return `${TEAM[pk.team].name} 입단 계약 완료.\n계약금 ${won(b)} · 연봉 ${won(3000)}`}
  n.queue.unshift(undraftedEvent(n,e.data.source));return null},
 ikseong:(n,t)=>{n.flags.ikseong=true;signPro(n,t,0);n.queue.unshift(interviewEvent(n,'draft',{round:11,slot:0,team:t}));news(n,`${TEAM[t].name} 육성선수 입단`);return `극적인 육성선수 계약! ${TEAM[t].name} 유니폼을 입는다.`},
 setNo:(n,no,e)=>{n.p.no=no;n.teams.push({id:e.data.team,league:e.data.league,no,seasons:0,from:e.data.from});news(n,`${TEAM[e.data.team].name} 등번호 ${no}번`);return null},
 changePos:(n,to)=>{const p=n.p,was=p.pos;p.pos=to;let extra='';
  if(['LF','CF','RF'].includes(to)&&!['LF','CF','RF'].includes(was)){p.r.rng=clamp(p.r.rng+5,1,100);n.mods.shareAdj=.12;extra=' 외야 적응 훈련으로 수비 범위 +5.'}
  else if(['1B','DH'].includes(to)){n.mods.shareAdj=.1;extra=' 방망이에만 집중한다.'}
  else if(to==='SP'){extra=' 선발 로테이션 합류.'}else{p.r.fb=clamp(p.r.fb+2,1,100);extra=' 짧은 이닝 전력투구로 직구 +2.'}
  news(n,`${POS[was]} → ${POS[to]} 전환`);return `${POS[was]} → ${POS[to]}.${extra}`},
 convertH:(n)=>{const L=LEGEND_BY[n.flags.legend],c=L.convert,p=n.p,was=p.pos;p.type='H';p.pos=c.pos;p.arch=c.arch;p.r=Object.assign({},c.r);p.pitches=[];n.flags.converted=n.year;
  news(n,`${POS[was]} → ${POS[c.pos]} 타자 전향`);return `${POS[was]} → ${POS[c.pos]}. 글러브 대신 방망이를 잡았다. 이제 타석에서 승부한다.`},
 declinePos:(n)=>{n.mods.shareAdj=-.1;n.p.r.clutch=clamp(n.p.r.clutch+1,1,100);return '감독은 고개를 끄덕였지만 표정이 굳었다. 출전 기회가 줄어들 수 있다.'},
 addPitch:(n,name)=>{const p=n.p;p.pitches.push({n:name,lvl:30+ri(0,8)+Math.round(p.r.brk*.15)});p.r.ctrl=clamp(p.r.ctrl-1,1,100);p.r.arsenal=clamp(p.r.arsenal+3,1,100);news(n,`신구종 ${name} 장착`);return `${name} 장착! 아직은 손에 덜 익었다. (구종 다양성 +3, 보더라인 제구 -1)`},
 sealPitch:(n,name)=>{const p=n.p;p.pitches=p.pitches.filter(x=>x.n!==name);p.pitches.forEach(x=>{if(!x.fast)x.lvl=clamp(x.lvl+6,1,100)});p.r.ctrl=clamp(p.r.ctrl+2,1,100);p.r.arsenal=clamp(p.r.arsenal-2,1,100);return `${name} 봉인. 남은 구종이 한층 날카로워졌다. (보더라인 제구 +2, 구종 다양성 -2)`},
 form:(n)=>{const p=n.p,ks=shuffle(p.type==='P'?['fb','ctrl','brk']:['con','pow','eye']).slice(0,2);
  if(chance(.62)){const t=ks.map(k=>{const d=ri(3,6);p.r[k]=clamp(p.r[k]+d,1,100);return `${LABEL[k]} +${d}`});return `새 폼이 몸에 착 붙었다! ${t.join(', ')}`}
  const t=ks.map(k=>{const d=ri(1,3);p.r[k]=clamp(p.r[k]-d,1,100);return `${LABEL[k]} -${d}`});p.r.clutch=clamp(p.r.clutch-1,1,100);return `폼이 무너졌다… ${t.join(', ')}, 클러치 -1`},
 finalPush:(n,i)=>{const t=n.yd.tourneys[i],win=chance(clamp(t.pw+.15,0,.95));t.result=win?'우승':'준우승';t.pending=false;hsAwards(n,t,win,1,.15);
  let s=win?'완투! 마지막 타자를 삼진으로 잡고 우승 트로피를 들어 올렸다.':'혼신의 역투에도 끝내 역전패. 준우승.';
  if(chance(.32)){const sg=doSurgery(n,'팔꿈치 내측측부인대 파열 (토미존 수술)',t.month);
   s+=`\n\n경기 후 팔꿈치에 찌릿한 통증… 정밀검진 결과 내측측부인대 손상. 토미존 수술이 결정됐다.\n(${lostText(sg.lost,'-')} · 재활 ${sg.wk}주 · 내년 ${sg.retM>=9?'막판':sg.retM+'월'} 복귀 목표)${n.grade===3?'\n스카우트들의 평가가 흔들리기 시작했다.':''}`}
  if(t.awards.length)s+=`\n수상: ${t.awards.join(', ')}`;return s},
 finalManage:(n,i)=>{const t=n.yd.tourneys[i],win=chance(clamp(t.pw-.06,.05,.9));t.result=win?'우승':'준우승';t.pending=false;hsAwards(n,t,win,1,0);n.p.r.clutch=clamp(n.p.r.clutch+1,1,100);
  let s=win?'불펜이 리드를 지켜냈다! 우승. 팔은 멀쩡하다.':'불펜이 무너졌다. 준우승. 그래도 팔은 지켰다.';if(t.awards.length)s+=`\n수상: ${t.awards.join(', ')}`;return s},
 finalSwing:(n,a)=>{const t=n.yd.tourneys[a.i],ok=chance(clamp(.28+(n.p.r[a.k]+35-65)*.012,.15,.8)),win=ok||chance(clamp(t.pw-.15,.05,.9));
  t.result=win?'우승':'준우승';t.pending=false;hsAwards(n,t,win,1,ok?.4:0);
  let s=ok?(a.k==='pow'?'초구를 통타! 담장을 넘기는 끝내기 그랜드슬램!':'밀어친 타구가 1·2루간을 꿰뚫었다. 끝내기 안타!'):(win?'범타였지만 다음 타자가 끝내기를 쳐냈다. 우승!':'타구는 내야를 벗어나지 못했다. 준우승.');
  if(t.awards.length)s+=`\n수상: ${t.awards.join(', ')}`;return s},
 tradeAck:(n,a)=>{const from=n.team;leftTeam(n,from,'trade');n.flags.trades=(n.flags.trades||0)+1;n.team=a.to;n.moved=true;if(a.clutch)n.p.r.clutch=clamp(n.p.r.clutch+a.clutch,1,100);if(a.pop)n.popularity+=a.pop;
  news(n,`${TEAM[from].name} → ${TEAM[a.to].name} 트레이드`);n.queue.unshift(numberEvent(n,a.to,'kbo','합류 · 등번호 선택',a.mid?n.year:n.year+1));return null},
 faStay:(n,a)=>{n.contract={years:a.yrs,annual:a.annual,total:a.annual*a.yrs,yrs0:a.yrs};n.salary=a.annual;n.fa={service:0,need:LC('KBO').fa.re,count:n.fa.count+1,need0:n.fa.need};if(!n.moved)n.legacyBonus+=1;news(n,`FA 잔류 계약 ${a.yrs}년 ${won(a.annual*a.yrs)}`);return `${TEAM[n.team].name}과 ${a.yrs}년 총액 ${won(a.annual*a.yrs)}에 사인했다.`},
 faMove:(n,a)=>{leftTeam(n,n.team,'fa');n.contract={years:a.yrs,annual:a.annual,total:a.annual*a.yrs,yrs0:a.yrs};n.salary=a.annual;n.fa={service:0,need:LC('KBO').fa.re,count:n.fa.count+1};n.team=a.team;n.moved=true;news(n,`FA 이적 ${TEAM[a.team].name} ${a.yrs}년 ${won(a.annual*a.yrs)}`);
  n.queue.unshift(numberEvent(n,a.team,'kbo','FA 이적 · 등번호 선택'));return `대형 FA 이적! ${TEAM[a.team].name}과 ${a.yrs}년 총액 ${won(a.annual*a.yrs)}.`},
 mlbGo:(n,a)=>{n.homeTeam=n.team;n.homeNo=n.p.no;n.phase='mlb';n.mlb={done:true,team:a.team,years:a.yrs,seasons:0,annual:a.annual,yrs0:a.yrs,str:a.str,mv:!!a.mv,tv:!!a.tv,oo:!!a.oo,optUsed:false};news(n,`${TEAM[n.homeTeam].name}, #${n.homeNo} 임시 결번 지정 · "언제든 돌아와라"`);n.salary=a.annual;n.contract=null;news(n,`빅리그 진출 · ${TEAM[a.team].name} ${a.yrs}년 ${won(a.annual*a.yrs)}`);
  n.queue.unshift(numberEvent(n,a.team,'mlb','입단 · 등번호 선택'),lbIntro());return `${TEAM[a.team].name}과 ${a.yrs}년 총액 ${won(a.annual*a.yrs)} 계약! 꿈의 무대로 간다.`},
 mlbStay:(n,a)=>{n.mlb.years=a.yrs;n.mlb.annual=a.annual;n.salary=a.annual;news(n,`빅리그 재계약 ${a.yrs}년 ${won(a.annual*a.yrs)}`);return `${a.yrs}년 총액 ${won(a.annual*a.yrs)}에 재계약. 빅리그 도전은 계속된다.`},
 kboReturn:(n,a)=>{if(n.homeTeam&&a.team!==n.homeTeam)leftTeam(n,n.homeTeam,'noreturn');n.phase='kbo';n.team=a.team;n.salary=a.annual;n.contract={years:a.yrs,annual:a.annual,total:a.annual*a.yrs,yrs0:a.yrs};n.fa={service:0,need:LC('KBO').fa.re,count:n.fa.count};news(n,`친정팀 ${TEAM[a.team].name} 복귀 ${a.yrs}년 ${won(a.annual*a.yrs)}`);
  if(a.team===n.homeTeam&&n.homeNo&&(n.flags.legend||!lockedNumbers(a.team).includes(n.homeNo))){n.p.no=n.homeNo;n.teams.push({id:a.team,league:'kbo',no:n.homeNo,seasons:0,from:n.year+1});n.flags.homecoming=n.year;n.queue.unshift(homecomingFeed(n,a.from));
   return `친정팀 ${TEAM[a.team].name}에 ${a.yrs}년 총액 ${won(a.annual*a.yrs)}로 돌아왔다.\n구단이 비워 둔 등번호 ${n.homeNo}번을 다시 받았다. 홈 팬들의 기립박수.`}
  if(a.from==='npb')n.queue.unshift(npbHomeFeed(n,true));n.queue.unshift(numberEvent(n,a.team,'kbo','복귀 · 등번호 선택'));return `${a.team===n.homeTeam?'친정팀':'KBO'} ${TEAM[a.team].name}에 ${a.yrs}년 총액 ${won(a.annual*a.yrs)}로 돌아왔다. 홈 팬들의 기립박수.`},
 sangmu:(n)=>{const pass=chance(clamp((ovr(n.p)-45)/30,.25,.92));
  if(pass){n.phase='military';n.mil={status:'sangmu',left:2};news(n,'상무 피닉스 입대');return '상무 피닉스 야구단 합격! 1.5년 동안 퓨처스리그에서 칼을 간다.'}
  if(n.age>=27){n.phase='military';n.mil={status:'active',left:2};news(n,'현역 입대');return '상무에 떨어졌다. 더는 미룰 수 없어 현역으로 입대한다.'}
  return '상무 서류 전형 탈락… 내년에 다시 도전해야 한다.'},
 active:(n)=>{n.phase='military';n.mil={status:'active',left:2};news(n,'현역 입대');return '현역으로 입대했다. 1.5년 뒤, 더 단단해져서 돌아오자.'},
 relTest:(n)=>{const pass=chance(clamp((ovr(n.p)-42)/30,.1,.85));
  if(pass){const t=pick(TEAMS.filter(x=>x.id!==n.team)).id;if(n.team)leftTeam(n,n.team,'release');n.team=t;n.salary=3000;n.contract=null;n.moved=true;n.flags.flame=(n.flags.flame||0)+1;news(n,`${TEAM[t].name} 입단 테스트 합격`);
   n.queue.unshift(numberEvent(n,t,'kbo','입단 테스트 합격 · 등번호 선택'));return `${TEAM[t].name} 입단 테스트 합격! 최저 연봉 ${won(3000)}. 불꽃 투혼은 계속된다.`}
  endCareer(n,'release');return null},
 retire:(n,kind)=>{if(['retire','age','coach'].includes(kind)&&isPro(n.phase)&&n.flags.cere!==n.year){n.flags.cere=n.year;return ceremonyEv(n,kind)}endCareer(n,kind);return null},
};

// 소속팀이 바뀌면(포스팅·해외 이적·트레이드 등) 이전 팀 기준으로 미리 잡혀 있던 일정(연봉 협상 등)은 버린다
const teamKey=n=>{let t=n.team;try{const M=lMy(n);if(M&&M.team)t=M.team}catch(x){}return n.phase+'|'+(t||'')};
const tagTeam=(n,e)=>{if(e){e.tk=teamKey(n)}return e};
function resolve(n,i,val){
 settlePend(n);const e=n.queue.shift();if(!e)return;const tk0=teamKey(n);
 const c=e.choices[i]||{};let res=null;const m0=n.p.r.clutch,mo0=moOf(n),ids=new Set(n.queue.map(x=>x.id));n._moSkip=0;
 if(c.act&&ACT[c.act])res=ACT[c.act](n,val!==undefined?val:c.arg,e);
 if(res&&n.phase!=='ended')n.queue.unshift(typeof res==='string'?notice(e.title,res,e.who,e.speaker):res);
 {const tk1=teamKey(n);if(tk1!==tk0)n.queue=n.queue.filter(x=>!x.tk||x.tk===tk1)}
 needPurge(n); // 전향·보직 변경·입대·시즌 아웃 수술 뒤 앞뒤가 안 맞게 된 대기 이벤트 제거
 {const dm=n.p.r.clutch-m0-(n._moSkip||0);delete n._moSkip;if(dm&&n.phase!=='ended')moraleAdd(n,dm*.45);
  const a=moOf(n);if(Math.abs(a-mo0)>=.05&&n.phase!=='ended'){const t=n.queue.find(x=>!ids.has(x.id)&&(x.type==='snsfeed'||x.type==='notice'));if(t&&!t.mo)t.mo={b:mo0,a}}}
 while(n.queue.length&&n.queue[0].req&&n.queue[0].req!==n.phase)n.queue.shift();
 if(!n.queue.length&&n.phase!=='ended')flow(n)}
function flow(n){if(n.stage==='season')runSeason(n);else if(n.stage==='offs')finishYear(n)}
function startYear(n){n.stage='season';n.queue=buildPre(n);if(!n.queue.length)runSeason(n)}
function askRetire(n){n.queue.push(ev('news','기자회견장','은퇴 결심',`${n.age}세. 수많은 카메라 앞에서 마이크를 잡았다.`,[
 {label:'지금 바로 은퇴를 선언한다',sub:'오늘로 현역 생활을 마친다',act:'retire',arg:'retire'},
 {label:'다음 시즌까지 뛰고 은퇴한다',sub:'은퇴 예고 · 구단이 마지막 시즌 은퇴 투어를 준비한다',act:'farewell'},
 {label:'아직 더 뛸 수 있다',act:'none'}]))}
// 은퇴를 예고하면 앞뒤가 안 맞는 대기 이벤트(방출·FA·해외 진출·노장 고민 등)를 지운다
const FW_DROP=['연봉 조정 협상','조기 다년 연장 계약 제안','MLB FA 시장 개방','트리플A 아웃라이트','지명할당(DFA) · 방출','논텐더(Non-tender) 방출','트레이드 통보','방출 통보','FA 권리 취득','FA까지 1년','해외 진출 도전','몸이 보내는 신호','마지막 시즌','은퇴 결심','전격 트레이드 통보'];
function fwPurge(n){n.queue=(n.queue||[]).filter(e=>!FW_DROP.includes(e.title))}
ACT.farewell=(n)=>{n.flags.farewell=n.year;fwPurge(n);news(n,`${n.year} 시즌 후 은퇴 예고`);const tm=teamLabel(n);
 return `"${n.year} 시즌을 끝으로 유니폼을 벗겠습니다."\n\n발표 직후 ${tm} 구단이 공식 입장을 냈다.\n"마지막 시즌, 리그 모든 구장에서 은퇴 투어를 열겠습니다. 팬 여러분과 함께 그의 마지막 1년을 기억하겠습니다."`};

// ================= 국제대회 =================
const NAT={kor:['대한민국','#0b3d91'],jpn:['일본','#23345c'],twn:['대만','#1f5fa8'],usa:['미국','#2a3f6b'],dom:['도미니카','#b3202a'],cub:['쿠바','#9c1c25'],mex:['멕시코','#1d6b3a'],chn:['중국','#c8102e'],aus:['호주','#1e6e4e'],ned:['네덜란드','#d8650f'],ven:['베네수엘라','#7a1a2e'],hkg:['홍콩','#b52b39'],pur:['푸에르토리코','#2b4d8c']};
Object.entries(NAT).forEach(([id,[name,c1]])=>TEAM[id]={id,name,c1,c2:'#ffffff'});
const ov=x=>typeof x==='function'?x():x;
// 일정(2026.11 확인): AG 2026 아이치·나고야, 2030 도하, 2034 리야드 / WBC 2026 → 다음 2030(4년 주기) / APBC 2026 도쿄 → 4년 주기(가정) / 프리미어12 2027 타이베이·도쿄(LA28 예선) → 4년 주기(가정) / 올림픽 2028 LA, 2032 브리즈번 야구 제외, 2036~ (가정)
const INTL={
 wbc:{name:'WBC',month:'3월',is:y=>y===2026||(y>=2030&&(y-2030)%4===0),pick:(n,o)=>o>=76,league:['kbo','mlb','npb'],
  stages:[{n:'1라운드',o:'aus',p:.62},{n:'1라운드',o:'jpn',p:.35},{n:'8강',o:()=>pick(['dom','ven','pur']),p:.4,ko:1},{n:'준결승',o:()=>pick(['usa','jpn']),p:.35,ko:1}],reach:.15,final:{n:'결승',o:()=>pick(['usa','jpn','dom']),p:.4},gold:'WBC 우승'},
 oly:{name:'올림픽',month:'7월',is:y=>y===2028||(y>=2036&&(y-2036)%4===0),pick:(n,o)=>o>=72,league:['kbo','mlb','npb'],
  stages:[{n:'조별리그',o:'mex',p:.55},{n:'조별리그',o:'usa',p:.4}],semi:{n:'준결승',o:()=>pick(['jpn','usa','dom']),p:.25},final:{n:'결승',o:()=>pick(['jpn','usa']),p:.42},bronze:{n:'동메달 결정전',o:()=>pick(['mex','dom','twn']),p:.28},gold:'올림픽 금메달'},
 ag:{name:'아시안게임',month:'9월',is:y=>y>=2026&&(y-2026)%4===0,pick:(n,o)=>(n.age<=24&&o>=66)||(o>=80&&n.age<=32),league:['kbo'],
  stages:[{n:'조별리그',o:'hkg',p:.95},{n:'조별리그',o:'twn',p:.72},{n:'슈퍼라운드',o:'jpn',p:.6}],reach:.9,final:{n:'결승',o:()=>pick(['jpn','twn','twn']),p:.7},gold:'아시안게임 금메달'},
 apbc:{name:'APBC',month:'11월',is:y=>y>=2026&&(y-2026)%4===0,pick:(n,o)=>n.age<=24&&o>=60,league:['kbo'],
  stages:[{n:'예선',o:'aus',p:.68},{n:'예선',o:'twn',p:.52},{n:'예선',o:'jpn',p:.33}],reach:.45,final:{n:'결승',o:()=>'jpn',p:.32},gold:'APBC 우승'},
 p12:{name:'프리미어12',month:'11월',is:y=>y>=2027&&(y-2027)%4===0,pick:(n,o)=>o>=70&&n.age<=33,league:['kbo'],
  stages:[{n:'오프닝라운드',o:'aus',p:.62},{n:'오프닝라운드',o:'twn',p:.5},{n:'슈퍼라운드',o:()=>pick(['usa','ven','mex']),p:.45},{n:'슈퍼라운드',o:'jpn',p:.35}],reach:.3,final:{n:'결승',o:()=>pick(['jpn','jpn','twn','usa']),p:.4},gold:'프리미어12 우승'},
};
const IK=['wbc','oly','ag','p12','apbc'];
const INTL_HOST={ag:{2026:'아이치·나고야',2030:'도하',2034:'리야드'},oly:{2028:'LA'},wbc:{2026:'도쿄·산후안·휴스턴·마이애미'},apbc:{2026:'도쿄'},p12:{2027:'타이베이·도쿄'}};
const HOST_POOL={wbc:['서울 고척·도쿄·마이애미','도쿄·타이중·로스앤젤레스','서울 고척·도쿄·휴스턴','타이중·도쿄·라스베이거스','도쿄·서울 고척·뉴욕'],
 apbc:['도쿄','서울 고척','타이베이','도쿄','부산'],p12:['서울 고척·도쿄','타이중·도쿄','타이베이·도쿄','서울 고척·타이베이','로스앤젤레스·도쿄'],
 oly:['서울','부다페스트','아마다바드','도하','이스탄불','마드리드','베를린','뉴욕','타이베이'],ag:['서울·인천','부산','도쿄','오사카','타이베이']};
function intlHost(k,y,n){if(INTL_HOST[k][y])return INTL_HOST[k][y];const h=n&&n.intlHosts&&n.intlHosts[k+y];return h||'개최지 미정'}
function intlList(y,n){return IKn(n).filter(k=>INTL[k].is(y)).map(k=>({k,y,name:INTL[k].name,month:INTL[k].month,host:intlHost(k,y,n)}))}
function hostNews(n){n.intlHosts=n.intlHosts||{};const out=[];
 for(let yy=n.year;yy<=n.year+2;yy++)IKn(n).forEach(k=>{const T=INTL[k];if(!T.is(yy)||INTL_HOST[k][yy]||n.intlHosts[k+yy])return;
  const h=pick(HOST_POOL[k]);n.intlHosts[k+yy]=h;const kr=natM(n)?mHomeHost(n,h):/서울|부산|인천/.test(h);
  const body={wbc:`월드베이스볼클래식(WBC) 조직위원회가 ${yy} 대회 개최지를 발표했다. 1라운드부터 챔피언십 라운드까지 ${h}에서 열린다.`,
   apbc:`한·일·대만 야구기구가 ${yy} 아시아 프로야구 챔피언십(APBC)을 ${h}에서 열기로 합의했다. 만 24세 이하·입단 3년 차 이하 선수들이 출전한다.`,
   p12:`세계야구소프트볼연맹(WBSC)이 ${yy} 프리미어12 개최지를 ${h}로 확정했다. 세계 랭킹 상위 12개국이 출전한다.`,
   oly:`IOC 총회에서 ${yy} 하계올림픽 개최지가 ${h}로 결정됐다. 야구 종목도 정식 종목으로 포함됐다.`,
   ag:`아시아올림픽평의회(OCA)가 ${yy} 아시안게임 개최지를 ${h}로 확정했다. 야구는 정식 종목으로 치러진다.`}[k];
  out.push(notice(`[속보] ${yy} ${T.name} 개최지 확정`,`${body}${kr?'\n\n국내 개최 소식에 야구팬들이 들썩이고 있다. "안방에서 '+(natM(n)&&n.nat!=='kor'?'국가대표 유니폼을':'태극마크를')+'!"':''}\n\n· 대회: ${yy}년 ${T.month} ${T.name}\n· 개최지: ${h}`,'news','스포츠 뉴스'))});
 return out}
function intlNotice(n){const y=n.year,cur=intlList(y,n);const fmt=t=>`· ${t.y}년 ${t.month} ${t.name} · ${t.host}`;
 const lines=[];
 if(cur.length){lines.push('올해 열리는 국제대회');cur.forEach(t=>lines.push(fmt(t)))}else lines.push('올해는 열리는 국제대회가 없다.');
 if(y===2032)lines.push('· 브리즈번 올림픽은 야구 종목이 빠졌다');
 const up=[];for(let yy=y+1;yy<=y+3&&up.length<3;yy++)intlList(yy,n).forEach(t=>{if(up.length<3)up.push(t)});
 if(up.length){lines.push('','다가오는 대회');up.forEach(t=>lines.push(fmt(t)))}
 if(n.flags.natRetired)lines.push('','국가대표에서 은퇴해 소집 대상이 아니다.');
 else if(cur.length&&!isPro(n.phase)&&!(natM(n)&&n.phase==='milb'))lines.push('',isM(n)?'MLB 구단과 계약한 프로 선수만 대표팀에 뽑힐 수 있다.':'프로 1군 선수만 대표팀에 뽑힐 수 있다.');
 else if(cur.length)lines.push('','시즌 활약에 따라 대표팀 소집 여부가 결정된다.');
 return notice(`${y} 국제대회 일정`,lines.join('\n'),'news',isM(n)?'MLB 소식':isN(n)?'NPB 소식':isC(n)?'CPBL 소식':'KBO 소식')}
const mOf=T=>+T.month.replace('월','');
function intlPre(n){const o=ovr(n.p),q=[];n.intlPend={year:n.year,join:[],decline:[]};if(!isPro(n.phase)&&!(natM(n)&&n.phase==='milb'))return q;
 IKn(n).forEach(k=>{const T=INTL[k];if(T.is(n.year)&&!n.flags.natRetired&&(T.league.includes(n.phase)||natM(n))&&(natM(n)?mIntlPick(n,k,o):T.pick(n,o)))q.push(intlCallEvent(n,k))});return q}
function intlYear(n,st,late){const P=n.intlPend&&n.intlPend.year===n.year?n.intlPend:{join:[],decline:[]};
 IKn(n).forEach(k=>{const T=INTL[k];if(!T.is(n.year)||(mOf(T)>=11)!==!!late)return;
  if((P.early||[]).includes(k))return; // 부상 전에 이미 치른 대회
  if(P.join.includes(k)){const t=mOf(T),W=n.flags.injWin,RH=n.rehab;
   const out=(W&&W.year===n.year&&t>=W.a&&t<W.b)||(RH&&RH.year===n.year&&RH.retM>3&&t<RH.retM);
   if(out){n.yd.notes.push(`${T.month} · 부상 재활로 ${T.name} 대표팀 낙마 · 소속팀에서 재활에 전념`);news(n,`부상으로 ${T.name} 대표팀 낙마`);n.yd.intlDrop=(n.yd.intlDrop||[]).concat(T.name);return}
   if(t>=5&&n.yd&&n.yd.share&&n.yd.share/(n.yd.avail||1)<.25){n.yd.notes.push(`${T.month} · 시즌 대부분을 2군에서 보내 ${T.name} 최종 엔트리에서 제외`);news(n,`${T.name} 최종 엔트리 제외`);n.yd.intlDrop=(n.yd.intlDrop||[]).concat(T.name);return} // 사전 발탁 후 2군 강등 → 최종 명단 제외
   runIntl(n,k,late);return}
  if(P.decline.includes(k)){n.yd.declined=(n.yd.declined||[]).concat(T.name);n.yd.notes.push(`${T.month} · ${T.name} 국가대표 차출 고사`);return}
  if(P.retired&&!P.retNote){P.retNote=1;n.yd.notes.push('국가대표 은퇴 선언')}
  n.yd.notes.push(`${T.month} · ${n.year} ${T.name}(${intlHost(k,n.year,n)}) 개최 · ${n.flags.natRetired?'국가대표 은퇴로 TV로 지켜봤다':!T.league.includes(n.phase)&&!natM(n)?'KBO 선수 위주로 꾸려져 소집 대상이 아니었다':'최종 엔트리에 들지 못했다'}`)})}
function intlCallEvent(n,k){const T=INTL[k],mil=n.mil.status==='none'&&(k==='ag'||k==='oly'),NM=natM(n)?natOf(n).name:'대한민국',FL=natM(n)&&n.nat!=='kor';
 const ch=[{label:'합류한다',sub:`${FL?NM+' 유니폼을 입고':'태극마크를 달고'} ${T.name}에 나선다${mil?' · 메달 시 병역 특례':''}`,act:'intlJoin',arg:k},
  {label:'정중히 거절한다',sub:'몸 관리에 집중한다 · 팬들의 비난을 각오해야 한다',act:'intlDecline',arg:k}];
 if(n.age>=27||(n.flags.caps||0)>=2)ch.push({label:'국가대표 은퇴를 선언한다',sub:'앞으로 국가대표에 선발되지 않는다',act:'intlRetire',arg:k});
 return ev('front',natM(n)?`${NM} 야구 대표팀`:'KBO 기술위원회',`${T.name} 국가대표 선발`,`${T.month}에 열리는 ${n.year} ${T.name} ${NM} 국가대표 최종 명단에 이름이 올랐다.\n"대표팀에 꼭 필요한 선수입니다. 함께해 주시겠습니까?"`,ch)}
ACT.intlJoin=(n,k)=>{n.flags.caps=(n.flags.caps||0)+1;if(n.stage==='report'){runIntl(n,k);return null}
 (n.intlPend=n.intlPend||{year:n.year,join:[],decline:[]}).join.push(k);const T=INTL[k];news(n,`${T.name} 국가대표 합류`);
 return `"영광입니다. 최선을 다하겠습니다."\n${T.month}, ${T.name} 대표팀에 합류한다.${mOf(T)>=4&&mOf(T)<=10?' 리그는 휴식기에 들어간다.':''}`};
ACT.intlDecline=(n,k)=>{const T=INTL[k];if(n.stage==='report'){n.yd.declined=(n.yd.declined||[]).concat(T.name);n.yd.notes.push(`${T.month} · ${T.name} 국가대표 차출 고사`)}else (n.intlPend=n.intlPend||{year:n.year,join:[],decline:[]}).decline.push(k);news(n,`${T.name} 국가대표 고사`);
 return `"소속팀 일정과 몸 상태를 고려했습니다." 정중히 고사했다.\n기사 댓글창이 심상치 않다.`};
ACT.intlRetire=(n,k)=>{n.flags.natRetired=true;if(n.stage==='report')n.yd.notes.push('국가대표 은퇴 선언');else (n.intlPend=n.intlPend||{year:n.year,join:[],decline:[]}).retired=true;news(n,'국가대표 은퇴 선언');n.legacyBonus+=.5;
 return `"이제 후배들에게 ${natM(n)&&n.nat!=='kor'?'대표팀 유니폼':'태극마크'}를 넘겨주려 합니다." 국가대표 은퇴를 선언했다. 앞으로는 소속팀에만 집중한다.`};
const CLUTCH_INTL=['wbc','oly','p12']; // 결승전 9회 승부처 미니게임이 열리는 대회
function runIntl(n,k,late){const st=n.yd.stats,T=intlT(n,k),yd=n.yd;{
  yd.notes.push(`${T.month} · ${n.year} ${T.name} 국가대표 합류`);
  const rounds=[],bw=st.war*.006;let gi=1;
  const R=(stage,g,extra)=>{const opp=ov(stage.o);rounds.push(Object.assign({name:stage.n,opp,games:[g],won:g.win,w:g.win?1:0,l:g.win?0:1,adv:''},extra||{}));return g.win};
  const quick=(stage,force)=>R(stage,psGame(n,st,stage.p+bw,gi++,force,chance(.5)),{quick:true});
  const FIN=(wt,lt)=>{const g=CLUTCH_INTL.includes(k)?clutchPend(n,'intl',`${T.name} 결승`):psGame(n,st,T.final.p+bw,0,undefined,chance(.5));R(T.final,g,{wonText:wt,lostText:lt});return g.pend?'?':g.win?'금':'은'};
  let medal=null,fin=false;
  if(k==='oly'){fin=true;T.stages.forEach(sg=>quick(sg));
   if(quick(T.semi,chance(T.semi.p+bw)))medal=FIN('금메달!','은메달');
   else medal=R(T.bronze,psGame(n,st,T.bronze.p+bw,0,undefined,chance(.5)),{wonText:'동메달 획득!',lostText:'4위, 노메달'})?'동':null}
  else{const reach=chance(T.reach+bw);const last=T.stages.length-1;
   T.stages.forEach((sg,i)=>{const f=reach?(sg.ko?true:undefined):(i===last?false:(sg.ko?true:undefined));quick(sg,f)});
   fin=reach;if(reach)medal=FIN(k==='ag'?'금메달!':'우승!',k==='ag'?'은메달':'준우승');
   else medal=k==='ag'?'동':null}
  const pe=({id:uid(),intl:mOf(T),res:{txt:'',fin,k},type:'post',who:'news',speaker:'국가대표',title:`${n.year} ${T.name}`,choices:[{label:'확인'}],
   data:{team:natM(n)?n.nat:'kor',venue:k==='oly'&&n.year===2028?'LA 올림픽 야구장':`${intlHost(k,n.year,n)}`,head:`${natM(n)?natOf(n).name:'대한민국'} 국가대표 · ${T.name}`,rounds,champ:false,champText:k==='oly'||k==='ag'?'금메달!':'우승!',done:'다음',summary:null}});
  let iv=null;
  if(medal==='?'){pe.data.pend=true;pe.cx={k};pe.res.txt=`${T.name} 결승 진출`;yd.notes.push('PEND:'+pe.id)}
  else iv=intlClose(n,k,pe,medal);
  const evs=[pe].concat(iv?[iv]:[]);if(late)evs.forEach(x=>n.queue.push(x));else n.queue.unshift(...evs)}}
function intlClose(n,k,pe,medal){const T=INTL[k],yd=n.yd,rounds=pe.data.rounds;
 const mil=n.mil.status==='none'&&((k==='ag'&&medal==='금')||(k==='oly'&&medal));
 if(medal==='금')yd.awards.push({name:T.gold,k:'intl'});else if(medal&&k==='oly')yd.awards.push({name:`올림픽 ${medal}메달`,k:'intlmedal'});else if(medal==='은')yd.awards.push({name:`${T.name} ${k==='ag'?'은메달':'준우승'}`,k:'intlmedal'});
 if(mil){n.mil.status='exempt';news(n,`${T.name} ${medal}메달 · 병역 특례`)}
 const txt=medal==='금'?(k!=='ag'&&k!=='oly'?`${T.name} 우승!`:`${T.name} 금메달!`):medal==='은'?(k==='ag'||k==='oly'?`${T.name} 은메달`:`${T.name} 준우승`):medal==='동'?`${T.name} 동메달`:`${T.name} ${rounds[rounds.length-1].name} 탈락`;
 const note=`${T.month} · ${txt}${mil?' · 병역 특례 혜택':''}`,pi=yd.notes.indexOf('PEND:'+pe.id);if(pi>=0)yd.notes[pi]=note;else yd.notes.push(note);
 const good=medal==='금'||(k==='oly'&&!!medal)||(k==='wbc'&&medal==='은');
 pe.res.txt=txt;pe.data.champ=medal==='금';pe.data.pend=false;if(medal==='금'||medal==='은'||medal==='동')pe.data.medal=medal;
 pe.data.summary={title:txt,text:mil?'병역 특례 혜택을 받았다. 이제 야구에만 집중할 수 있다.':good?(natM(n)&&n.nat!=='kor'?`${natOf(n).flag} ${natOf(n).name} 국기를 들고 시상대에 섰다.`:'태극기를 들고 시상대에 섰다.'):medal?'메달을 목에 걸었지만 아쉬움이 남는다.':'다음 국제대회에서 설욕을 다짐했다.',good};
 return (medal==='금'||(k==='oly'&&medal))&&!(natM(n)&&n.nat!=='kor')?Object.assign(interviewEvent(n,'medal',{name:T.name,medal,mil,k}),{intl:mOf(T)}):null}

// ================= 포스트시즌 =================
function psGame(n,st,base,gi,force,home){if(home===undefined)home=true;
 const p=n.p;let line,perf=0,ER=0,role=null,ps=null;const bench=!!(n.yd&&n.yd.psRole==='bench');
 if(p.type==='H'&&bench){if(chance(.45)){const avg=st.AB?st.H/st.AB:.25,H=chance(clamp(avg,.1,.45))?1:0,HR=H&&chance(st.H?st.HR/st.H:.05)?1:0,RBI=HR+(H&&!HR&&chance(.35)?1:0);perf=H*.06+HR*.09-.03;line=`대타 1타수 ${H}안타${HR?' 1홈런':''}${RBI?` ${RBI}타점`:''}`;ps={t:'H',AB:1,H,HR,RBI,SB:0}}else line='출전 없음 (벤치 대기)'}
 else if(p.type==='P'&&bench){const era=st.outs?st.ER*27/st.outs:4.5;if(chance(.35)){role='RP';ER=chance(clamp(era/14,.05,.5))?ri(1,2):0;perf=ER?-.12:.05;line=`구원 1이닝 ${ER}실점`;ps={t:'P',outs:3,ER,K:chance(.4)?1:0}}else line='등판 없음 (불펜 대기)'}
 else if(p.type==='H'){
  const avg=st.AB?st.H/st.AB:.25,hrp=st.H?st.HR/st.H:.05,AB=chance(.3)?5:4;let H=0,HR=0;
  for(let i=0;i<AB;i++)if(chance(clamp(avg*rnd(.8,1.2),.08,.6))){H++;if(chance(hrp*1.1))HR++}
  const RBI=HR+Math.round((H-HR)*rnd(0,.9)),SB=chance(clamp((p.r.spd-55)*.01,0,.4))?1:0;
  perf=H*.06+HR*.09-.1;
  line=`${AB}타수 ${H}안타${HR?` ${HR}홈런`:''}${RBI?` ${RBI}타점`:''}${SB?' 1도루':''}`;ps={t:'H',AB,H,HR,RBI,SB};
 }else{
  const era=st.outs?st.ER*27/st.outs:4.5;
  if(p.pos==='SP'){if(gi%4===0){role='SP';const ip=clamp(ri(4,7)+(p.r.sta>=70?1:0),3,9);ER=Math.round(era*ip/9*rnd(0,2));const K=Math.round(ip*clamp(st.SO/Math.max(1,st.outs/3),.5,1.6)*rnd(.7,1.3));
    perf=(2.5-ER)*.05+ip*.01;line=`선발 ${ip}이닝 ${ER}실점 ${K}탈삼진`;ps={t:'P',outs:ip*3,ER,K}}else line='등판 없음 (선발 로테이션 대기)'}
  else if(chance(.65)){role='RP';ER=chance(clamp(era/14,.05,.5))?ri(1,2):0;perf=ER?-.12:.06;line=`구원 1이닝 ${ER}실점`;ps={t:'P',outs:3,ER,K:chance(.45)?1:0}}else line='등판 없음'}
 const win=force===undefined?chance(clamp(base+perf,.12,.88)):force;
 let my,op;if(win){op=ri(0,5);my=op+ri(1,4)}else{my=ri(0,5);op=my+ri(1,4)}
 if(role==='SP'&&op<ER){op=ER;if(win)my=op+ri(1,3)}
 const inn=home?lineScore(my,op,win):lineScore(op,my,!win);inn.home=home;
 if(role==='SP'){const d=win?(ER<=3?'W':''):(ER>=3?'L':'');line+=d==='W'?' · 승리투수':d==='L'?' · 패전투수':'';if(ps)ps.dec=d}
 if(role==='RP'&&win&&ER===0){const d=p.pos==='CL'?'SV':p.pos==='LR'?'':'HLD';line+=d==='SV'?' · 세이브':d==='HLD'?' · 홀드':'';if(ps)ps.dec=d}
 const s2=n.yd&&n.yd.stats2;if(p.two&&s2&&s2.AB){const avg=s2.H/s2.AB,AB=4;let H=0,HR=0;for(let i=0;i<AB;i++)if(chance(clamp(avg*rnd(.8,1.2),.08,.6))){H++;if(chance((s2.HR/Math.max(1,s2.H))*1.1))HR++}
  line+=` / 타석 ${AB}타수 ${H}안타${HR?` ${HR}홈런`:''}`;if(ps)ps.h2={AB,H,HR}}
 return {my,op,win,line,perf,inn,home,ps}}
function splitRuns(t){const a=Array(9).fill(0);let last=-1;for(let r=0;r<t;r++){const i=last>=0&&chance(.45)?last:ri(0,8);a[i]++;last=i}return a}
function lineScore(my,op,win){ // my=홈(말), op=원정(초)
 const o=splitRuns(op),m=splitRuns(my);
 const before=m.slice(0,8).reduce((x,y)=>x+y,0);
 if(win&&m[8]>0&&before>op){const k=m[8];m[8]=0;for(let i=0;i<k;i++)m[ri(0,7)]++}
 const walk=win&&before<=op;
 return {o,m,x:win&&!walk}}
function makeStandings(n,rank){const pc=Array.from({length:10},()=>clamp(.5+rnd(-1,1)*.075+rnd(-1,1)*.03,.36,.66)).sort((a,b)=>b-a);
 const others=shuffle(TEAMS.filter(t=>t.id!==n.team).map(t=>t.id));let k=0;
 const rows=pc.map((p,i)=>{const T=ri(0,3),W=Math.round(p*(144-T)),L=144-T-W;return {team:i+1===rank?n.team:others[k++],W,L,T}});
 rows.sort((a,b)=>(b.W/(b.W+b.L))-(a.W/(a.W+a.L)));const mi=rows.findIndex(r=>r.team===n.team);if(mi!==rank-1){const t=rows[mi].team;rows[mi].team=rows[rank-1].team;rows[rank-1].team=t}
 rows.forEach(r=>r.gb=((rows[0].W-rows[0].L)-(r.W-r.L))/2);return rows}
const TITLE_ALL={H:['타격왕','홈런왕','타점왕','도루왕'],P:['평균자책점왕','다승왕','탈삼진왕','세이브왕','홀드왕']};
function ceremonyEvent(n){const yd=n.yd,my=new Set(yd.awards.map(a=>a.name)),rt=()=>pick(TEAMS).id,rows=[];
 const R=(award,mine)=>rows.push(mine?{award,name:n.p.name,team:n.team,me:true}:{award,name:randName(),team:rt(),me:false});
 R('정규시즌 MVP',my.has('정규시즌 MVP'));R('신인왕',my.has('신인왕'));
 [...TITLE_ALL.H,...TITLE_ALL.P].forEach(t=>R(t,my.has(t)));
 yd.awards.filter(a=>a.k==='gg').forEach(a=>rows.push({award:a.name,name:n.p.name,team:n.team,me:true}));
 return {id:uid(),type:'ceremony',who:'news',speaker:'KBO 시상식',title:`${n.year} KBO 시상식`,data:{rows,mine:yd.awards.filter(a=>['mvp','roy','title','gg'].includes(a.k)).length},choices:[{label:'확인'}]}}
function psM(n){const e=(n.yd.sched&&n.yd.sched.end)||9;return e===9?10:e}
function simPostseason(n,st,rank){
 const others=shuffle(TEAMS.filter(t=>t.id!==n.team).map(t=>t.id)),seeds=[];let k=0;
 for(let i=1;i<=5;i++)seeds.push(i===rank?n.team:others[k++]);
 const R=[{name:'와일드카드 결정전',hi:4},{name:'준플레이오프',hi:3,need:3},{name:'플레이오프',hi:2,need:3},{name:'한국시리즈',hi:1,need:4}];
 let ri0=rank>=4?0:4-rank;const rounds=[];let alive=true,champ=false;
 for(let r=ri0;r<R.length&&alive;r++){
  const rd=R[r];let opp,needMe,needOp,meHi;
  if(r===0){meHi=rank===4;opp=seeds[meHi?4:3];needMe=meHi?1:2;needOp=meHi?2:1}
  else{meHi=r===ri0;opp=meHi?seeds[pick(r===1?[3,4]:r===2?[2,3,4]:[1,2,3,4])]:seeds[rd.hi-1];needMe=needOp=rd.need}
  const S={name:rd.name,opp,games:[],won:false,w:0,l:0,mvp:null,adv:r===0?(meHi?'4위 1승 어드밴티지':'5위 2승 필요'):'',needMe,needOp,meHi,base:.5+(meHi?.05:-.05)+st.war*.012,hh:r===0?null:rd.need===3?[0,1,4]:[0,1,5,6],ks:r===3}; // WC 4위 홈 / 5전 2-2-1 / 7전 2-3-2
  rounds.push(S);
  if(!seriesRun(n,st,S))return {rank,team:n.team,rounds,champ:false,pend:true};
  seriesEnd(n,S);if(!S.won)alive=false;else if(r===3)champ=true}
 return psClose(n,{rank,team:n.team,rounds,champ})}
// 시리즈 진행: 한국시리즈 6·7차전(시리즈가 끝날 수 있는 경기)은 9회 승부처 미니게임으로 멈춘다
function seriesRun(n,st,S){while(S.w<S.needMe&&S.l<S.needOp){const gi=S.games.length;
  if(S.ks&&gi>=5){S.games.push(clutchPend(n,'ks',`한국시리즈 ${gi+1}차전`,S.hh?S.hh.includes(gi)===S.meHi:S.meHi));return false}
  const hm=S.hh?S.hh.includes(gi)===S.meHi:S.meHi,g=psGame(n,st,S.base,gi,undefined,hm);S.games.push(g);g.win?S.w++:S.l++}return true}
function seriesEnd(n,S){const won=S.w>=S.needMe,sp=S.games.reduce((a,g)=>a+g.perf,0)/Math.max(1,S.games.length),cl=S.games.some(g=>g.clutch&&g.win);
 const meMvp=won&&(cl?chance(.6):sp>=.06&&chance(clamp(.35+sp*3,.35,.85)));S.won=won;
 const myT=isM(n)?n.mlb.team:n.team; // MLB 모드는 KBO 소속이 없으므로 현 소속(MLB 구단)으로 표기
 S.mvp=meMvp?{name:n.p.name,team:myT,me:true}:{name:isM(n)?randNameM():randName(),team:won?myT:S.opp,me:false};
 if(meMvp&&!S.noAw)n.yd.awards.push({name:`${S.name} MVP`,k:S.ks?'ksmvp':'psmvp'})}
// ---- 리그별 포스트시즌 포맷 (MLB·NPB · 이후 다른 리그도 여기에 포맷만 추가) ----
// 결과(어디까지 가는지)는 기존 확률로 먼저 정하고, 경기별 승패를 거기에 맞춰 만든다 → 밸런스 불변
const PS_FMT={
 mlb:{name:'MLB 포스트시즌',final:'월드시리즈',champ:{name:'월드시리즈 우승',k:'ws'},m:'10월',
  rounds:[{name:'와일드카드 시리즈',need:2,hh:[0,1,2]},{name:'디비전 시리즈',need:3,hh:[0,1,4]},{name:'리그 챔피언십 시리즈',need:4,hh:[0,1,5,6]},{name:'월드시리즈',need:4,hh:[0,1,5,6]}]},
 npb:{name:'NPB 포스트시즌',final:'재팬시리즈',champ:{name:'재팬시리즈 우승',k:'jsring'},m:'10월',
  rounds:[{name:'CS 퍼스트 스테이지',need:2,hh:[0,1,2]},{name:'CS 파이널 스테이지',need:4,adv:1,hh:[0,1,2,3,4,5]},{name:'재팬시리즈',need:4,hh:[0,1,5,6]}]}};
function lgPool(n,lg){if(lg==='mlb'){const me=TEAM[n.mlb.team],L=(me.div||'').slice(0,2);return {same:MLB.filter(t=>t.id!==me.id&&(t.div||'').slice(0,2)===L).map(t=>t.id),other:MLB.filter(t=>(t.div||'').slice(0,2)!==L).map(t=>t.id)}}
 if(lg==='cpbl'){const L=CPBL.filter(t=>t.id!==n.cpbl.team).map(t=>t.id);return {same:L,other:L}}
 const me=TEAM[n.npb.team];return {same:NPB.filter(t=>t.id!==me.id&&t.lg===me.lg).map(t=>t.id),other:NPB.filter(t=>t.lg!==me.lg).map(t=>t.id)}}
// plan: {seed, start:시작 라운드, exit:탈락 라운드(-1=우승), clutch:최종전 7차전 승부처}
function lgPostseason(n,st,lg,plan){const F=PS_FMT[lg],team=lg==='mlb'?n.mlb.team:lg==='cpbl'?n.cpbl.team:n.npb.team,pool=lgPool(n,lg),used=new Set(),rounds=[];
 const oppOf=fin=>{const L=(fin?pool.other:pool.same).filter(x=>!used.has(x));const o=pick(L.length?L:fin?pool.other:pool.same);used.add(o);return o};
 for(let r=plan.start;r<F.rounds.length;r++){const rd=F.rounds[r],fin=r===F.rounds.length-1,meHi=fin?chance(.5):lg==='mlb'?(r===0?plan.seed<=4:r===1?plan.seed<=2:chance(.5)):(r===0?plan.seed===2:plan.seed===1);
  let needMe=rd.need,needOp=rd.need,adv='';if(rd.adv){if(plan.seed===1){needMe=rd.need-rd.adv;adv=`1위 ${rd.adv}승 어드밴티지`}else{needOp=rd.need-rd.adv;adv=`상대 1위 ${rd.adv}승 어드밴티지`}}
  const S={name:rd.name,opp:oppOf(fin),games:[],won:false,w:0,l:0,mvp:null,adv,needMe,needOp,meHi,base:.5+(meHi?.05:-.05)+st.war*.012,hh:rd.hh,final:fin,noAw:true};rounds.push(S);
  const win=plan.exit!==r,hm=gi=>S.hh.includes(gi)===S.meHi;
  if(fin&&plan.clutch){const k=needMe-1;const seq=shuffle([...Array(k).fill(true),...Array(needOp-1).fill(false)]);seq.forEach(x=>{const g=psGame(n,st,S.base,S.games.length,x,hm(S.games.length));S.games.push(g);x?S.w++:S.l++});
   S.games.push(clutchPend(n,lg==='mlb'?'ws':'js',`${rd.name} ${S.games.length+1}차전`,hm(S.games.length)));return {lg,rank:plan.seed,team,rounds,champ:false,pend:true}}
  const lose=ri(0,(win?needOp:needMe)-1),seq=shuffle([...Array(win?needMe-1:lose).fill(true),...Array(win?lose:needOp-1).fill(false)]);seq.push(win);
  seq.forEach(x=>{const g=psGame(n,st,S.base,S.games.length,x,hm(S.games.length));S.games.push(g);x?S.w++:S.l++});
  seriesEnd(n,S);if(!win)break}
 return psClose(n,{lg,rank:plan.seed,team,rounds,champ:false})}
function lgPostEvent(n,ps){const F=PS_FMT[ps.lg],T=TEAM[ps.team];ps.done='시즌 결산으로';ps.champText=`${F.final} 우승!`;ps.fname=F.final;
 ps.head=ps.lg==='mlb'?`${(T.div||'').slice(0,2)} ${ps.rank}번 시드 ${T.name}`:ps.lg==='cpbl'?`정규시즌 ${ps.rank}위 ${T.name}`:`${T.lg}리그 ${ps.rank}위 ${T.name}`;
 return {id:uid(),type:'post',who:'news',speaker:F.name,title:`${n.year} ${F.name}`,data:ps,choices:[{label:'확인'}]}}
function psClose(n,ps){const yd=n.yd,last=ps.rounds[ps.rounds.length-1];ps.champ=!!((last.ks||last.final)&&last.won);ps.pend=false;
 if(ps.lg){const F=PS_FMT[ps.lg];if(ps.champ){yd.awards.push(Object.assign({},F.champ));if(ps.lg==='npb')n.npb.big=n.year;yd.notes.push(`${F.m} · ${F.final} 우승! ${ps.lg==='mlb'?'반지를 끼었다':ps.lg==='cpbl'?'대만 정상에 섰다':'일본 정상에 섰다'}`)}
  else yd.notes.push(last.final?`${F.m} · ${F.final} 준우승`:`${F.m} · ${last.name}에서 ${TEAM[last.opp].name}에 ${last.w}승 ${last.l}패로 탈락${last.adv?` (${last.adv})`:''}`);return ps}
 if(ps.champ){yd.awards.push({name:'한국시리즈 우승',k:'ring'});yd.notes.push(`${psM(n)}월 · 한국시리즈 우승! 우승 반지를 꼈다`)}
 else yd.notes.push(`${psM(n)}월 · ${last.name}에서 ${TEAM[last.opp].name}에 ${last.w}승 ${last.l}패로 탈락${last.adv?` (${last.adv})`:''}`);
 return ps}

// ================= 시즌 시뮬레이션 =================
// 팀 내 입지 (상단바 배지): 포스트시즌 엔트리 판정과 같은 1군 비중 기준 (.5 이상 주전 / .2 이상 1군 백업 / 그 아래 2군)
function squadRole(n){if(!isPro(n.phase))return null;if(n.farm&&isLH(n))return 'fut';const yd=n.yd;let sh;
 if(yd&&yd.level===n.phase&&yd.share&&!yd.pushed)sh=yd.share/Math.max(.3,yd.avail||1); // 시즌 결과가 나온 뒤에는 실제 1군 비중
 else{sh=calcShare(n,n.phase);const m=n.mods||{};if(m.shareAdj)sh+=m.shareAdj;if(m.fut)sh=Math.min(sh,.19);if(n.injury&&n.injury.mult)sh*=n.injury.mult} // 시즌 전에는 예상 비중
 return sh>=.5?'reg':sh>=.2?'bench':'fut'}
// 2군 강등 판정용 성적 부진 기준 (타자 타율 · 투수 평균자책점)
const poorSt=(st,lv)=>!!st&&(st.type==='P'?(st.outs>0&&st.ER*27/st.outs>(lv==='mlb'?4.7:4.6)):(st.AB>0&&st.H/st.AB<(lv==='mlb'?.235:lv==='npb'?.245:.262)));
function calcShare(n,lv){
 const o=ovr(n.p),off=LV[lv].off;
 if(lv==='hs'){if(n.tier===1)return 1;const k=n.tier===3?40:34;return clamp((o+n.grade*8-k)/12,.25,1)} // 약체고는 고1부터 풀타임
 if(isPro(lv)){const o2=n.p.type==='P'?o:Math.round(o*.4+catAvg(n.p.r,CATS.H[0])*.6);return clamp((Math.max(o,o2)+off-52)/18,.05,1)} // 출전 기회: 타자는 타격 능력 비중을 높여 본다 (잘 치면 수비가 약해도 1군에 남는다)
 return clamp((o+off-50)/15,.3,1)}
const AVG_LIFT=.47,AVG_TOP=.30,ERA_CAP=5.5,ERA_SQ=.5; // 프로 기록 표시 보정값
// 능력치→절대 기록 곡선 (표시 능력치 기준 · 1군 리그만). 같은 능력치라도 리그 수준이 높을수록 기록이 떨어진다
const STAT_X=[30,50,70,90,95,99];
const AVG_CURVE={kbo:[.190,.230,.285,.350,.365,.375],cpbl:[.198,.240,.295,.358,.372,.382],npb:[.170,.210,.260,.315,.335,.345],mlb:[.150,.180,.215,.255,.280,.305]};
const ERA_CURVE={kbo:[7.2,5.8,4.2,2.5,2.1,1.85]},ERA_LG={kbo:1,cpbl:.95,npb:1,mlb:1.25};
const HR_X=[30,50,70,80,90,99],HR_CURVE=[0,5,18,28,40,50],HR_LG={kbo:1,cpbl:1.05,npb:.85,mlb:.8};
const SB_X=[40,50,70,90,99],SB_CURVE=[0,5,25,50,60],SB_LG={kbo:1,cpbl:1,npb:.87,mlb:.87};
const lerpC=(xs,ys,x)=>{if(x<=xs[0])return ys[0]+(x-xs[0])*(ys[1]-ys[0])/(xs[1]-xs[0]);for(let i=1;i<xs.length;i++)if(x<=xs[i])return ys[i-1]+(x-xs[i-1])*(ys[i]-ys[i-1])/(xs[i]-xs[i-1]);return ys[ys.length-1]};
const dispOf=(p,ks)=>{const o={};ks.forEach(k=>o[k]=dispR(effR(p.r,k)));return o};
const hitAbil=d=>d.con*.65+d.eye*.15+d.pow*.1+d.clutch*.1; // 타율 기준 종합 타격 능력
const SB_ARCH={five:1.15,slug:.7};
function simHitter(p,lv,share){
 const L=LV[lv],r={};H_KEYS.forEach(k=>r[k]=effR(p.r,k)+L.off+(L.pro?PRO_ADJ.H:L.adj?PRO_ADJ.H*L.adj:0));
 const G=Math.round(L.games*share*rnd(.9,1)*clamp(.985+(r.sta-60)*.0012,.95,1.015)); // 지구력: 전 경기 출장
 if(G<=0)return {type:'H',G:0,PA:0,AB:0,H:0,D:0,T:0,HR:0,RBI:0,SB:0,BB:0,SO:0,war:0,longHR:0};
 const PA=Math.round(G*(share>.7?4.25:3.3)*rnd(.95,1.05));
 const BB=Math.round(PA*clamp(.045+(r.eye-50)*.0014,.02,.17)*rnd(.85,1.15)),AB=PA-BB;
 const fade=share>.7?clamp((r.sta-55)*.0003,-.008,.006):0; // 지구력: 시즌 후반 하락 방어
 const avg=clamp(.205+(r.con-50)*.0027+(r.eye-50)*.0005+(r.clutch-50)*.0004+fade+rnd(-.025,.025),.12,.41);
 const D0=dispOf(p,H_KEYS),AC=AVG_CURVE[lv];
 const H0=Math.round(AB*avg),avgS=AC?clamp(lerpC(STAT_X,AC,hitAbil(D0))+fade+rnd(-.025,.025),.1,lv==='mlb'?.36:.395):avg,H=Math.round(AB*avgS); // 타율 표시 현실화: 낮은 구간을 끌어올림 (WAR·밸런스는 원래 값 H0 기준)
 const PW=powOf(r),HR=Math.min(H,Math.round(AC?AB/520*Math.max(0,lerpC(HR_X,HR_CURVE,powOf(D0)))*HR_LG[lv]*rnd(.8,1.2):AB*clamp(.004+(PW-40)*.00095,.001,.09)*rnd(.8,1.2))); // 파워+웨이트 → 장타
 const rest=H-HR,D=Math.round(rest*clamp(.17+(PW-50)*.002,.1,.3)),T=Math.round(rest*clamp(.01+(r.spd-50)*.0008,0,.05));
 const RBI=Math.round(HR*1.55+rest*.3*clamp(1+(r.clutch-60)*.004,.85,1.15)*rnd(.85,1.15)); // 클러치 → 득점권
 const SB=Math.round(G/144*Math.max(0,lerpC(SB_X,SB_CURVE,D0.spd))*(SB_LG[lv]||1)*(SB_ARCH[p.arch]||1)*rnd(.8,1.2)); // 주력 → 풀시즌 도루 (경기 수 비례 · 2군·마이너는 경기 수만큼 적다)
 const SO=Math.round(PA*clamp(.24-(r.con-50)*.0018+(r.pow-50)*.0006+(p.arch==='slug'?.03:0),.06,.38)); // 거포: 삼진 증가
 const obp=(H0+BB)/PA,slg=(H0+Math.round((H0-HR)*D/Math.max(1,rest))+2*T+3*HR)/Math.max(1,AB); // WAR용: 보정 전 안타 기준
 const posAdj={C:1.2,SS:1,'2B':.6,CF:.6,'3B':.3,LF:-.2,RF:-.2,'1B':-.6,DH:-1.2}[p.pos]||0;
 const util=p.arch==='grit'&&['1B','2B','3B','SS'].includes(p.pos)?1.4:0; // 악바리: 내야 전 포지션 소화
 const war=((obp+slg-.68)*PA/40)+(PA/600)*1.5+SB*.03+((fldOf(p.r)-50)*.03+posAdj+util)*(G/L.games);
 return {type:'H',G,PA,AB,H,D,T,HR,RBI,SB,BB,SO,H0,war:+war.toFixed(1),longHR:HR>0?Math.round(98+powOf(p.r)*.4+rnd(0,8)):0}}
function simPitcher(p,lv,share){
 const L=LV[lv],r={};P_KEYS.forEach(k=>r[k]=effR(p.r,k)+L.off+(L.pro?PRO_ADJ.P:L.adj?PRO_ADJ.P*L.adj:0));
 const best=Math.max(40,...p.pitches.filter(x=>!x.fast).map(x=>pitchVal(p,x)))+L.off;
 const SC=stuffOf(r);
 const pO=SC*.22+r.ctrl*.13+r.crisis*.08+r.gb*.04+r.fb*.16+r.brk*.2+r.clutch*.17; // 위기 관리=잔루 처리, 땅볼 유도=장타 억제
 const era=clamp(6.4-(pO-50)*.095+rnd(-.55,.55),.9,12);
 let G=0,GS=0,IP=0,W=0,Lo=0,SV=0,HLD=0;
 if(p.pos==='SP'){GS=Math.round(L.starts*share*rnd(.9,1.03));IP=GS*clamp(3.8+r.sta*.03,3.5,7.6)*rnd(.92,1.05);G=GS+(share<.5?ri(0,6):0);IP+=(G-GS)*1.2;
  const dec=Math.round(GS*.72),wp=clamp(.5-(era-4.2)*.09+rnd(-.06,.06),.15,.85);W=Math.round(dec*wp);Lo=dec-W}
 else{G=Math.round(L.relief*share*rnd(.9,1.03));IP=G*(p.pos==='LR'?1.55:.97)*rnd(.92,1.05);
  if(p.pos==='CL')SV=Math.round(G*.6*clamp(.92-(era-2.5)*.08,.5,.97));else if(p.pos!=='LR')HLD=Math.round(G*.42*clamp(1-(era-3)*.1,.4,1.1));
  W=Math.round(G*rnd(.04,.09));Lo=Math.round(G*rnd(.03,.07))}
 const PD=dispOf(p,P_KEYS),pD=stuffOf(PD)*.22+PD.ctrl*.13+PD.crisis*.08+PD.gb*.04+PD.fb*.16+PD.brk*.2+PD.clutch*.17;
 const eraS=ERA_LG[lv]?clamp(lerpC(STAT_X,ERA_CURVE.kbo,pD)*ERA_LG[lv]*rnd(.88,1.12),.8,9.5):L.pro&&era>ERA_CAP?ERA_CAP+(era-ERA_CAP)*ERA_SQ:era; // 평균자책점 표시 현실화: 높은 구간을 눌러 줌 (WAR는 원래 값)
 const outs=Math.round(IP*3),ER=Math.round(eraS*outs/27),ER0=Math.round(era*outs/27);
 const sk=sinker(p),k9=clamp(5.2+(SC-50)*.075+(r.fb-50)*.04+(best-50)*.03-(sk?.5:0),3,15.5); // 직구·변화구·구종 다양성 → 탈삼진
 const SO=Math.round(outs/3*k9/9),BB=Math.round(outs/3*clamp(4.6-(r.ctrl*.7+r.crisis*.15+r.gb*.15-50)*.05+({fire:.45,ctrl:-.4}[p.arch]||0),.7,7)/9),HA=Math.round(outs/27*clamp(9.3-(pO-50)*.06+rnd(-.6,.6),4.5,14));
 const eraR=outs?ER0*27/outs:0;
 const war=outs?((4.8-eraR)*outs/3/75+outs/3/180*1.2+SV*.04+HLD*.025):0;
 const QS=GS?Math.round(GS*clamp(.62-(era-3.5)*.1+(r.sta-60)*.006,.05,.88)):0,CG=GS?Math.round(GS*clamp((r.sta-68)*.004+(4-era)*.01,0,.14)*rnd(.6,1.4)):0; // 지구력 → QS·완투
 const DP=Math.round(outs/27*clamp(.5+(r.gb-50)*.018+(r.crisis-50)*.005,.12,1.5)*(sk?1.3:1)*rnd(.85,1.15)); // 땅볼 유도·위기 관리 → 병살
 return {type:'P',G,GS,outs,W,L:Lo,SV,HLD,ER,SO,BB,HA,QS,CG,DP,war:+war.toFixed(1)}}

// 에이징 커브: 30대 초반엔 완만하게 버티다가, 어느 겨울 한 번 크게 꺾인다 (웨이트·지구력이 좋을수록 늦게 온다)
function cliffCheck(n,lv,age){const f=n.flags,p=n.p;if(f.cliff||['hs','univ','indie','sangmu'].includes(lv)||age<30)return;
 const base=age>=36?.45:({30:.05,31:.08,32:.13,33:.2,34:.28,35:.36}[age]||0),fit=((p.r.wt||50)+(p.r.sta||50))/2;
 if(!chance(base*clamp(1.4-(fit-50)*.015,.6,1.6)*(f.restYr===n.year?.65:1)))return;f.cliff=n.year;
 const P=p.type==='P',txt=P?`${age}세 겨울. 불펜 피칭을 시작했는데 공이 손끝에서 힘없이 빠져나간다. 스피드건 숫자가 믿기지 않는다.\n트레이너가 조심스럽게 말한다. "작년이랑은 몸이 다릅니다. 에이징 커브가 온 것 같아요."`
  :`${age}세 겨울. 배팅 케이지에 들어섰는데 늘 맞던 공이 자꾸 먹힌다. 1루까지 뛰는 다리도 무겁다.\n트레이너가 조심스럽게 말한다. "작년이랑은 몸이 다릅니다. 에이징 커브가 온 것 같아요."`;
 if(n.queue)n.queue.push(notice('기량이 꺾였다',txt+'\n\n(전반적인 능력치 크게 하락)','front','구단 트레이너'))}
function growth(n,lv,share){
 const p=n.p,a=ARCH[p.arch],age=n.age;cliffCheck(n,lv,age);const CL=n.flags.cliff,cy=CL===n.year;
 keysOf(p).forEach(k=>{let d=0;
  if(lv==='hs'){const [lo,hi]={3:[3,7],2:[3,9],1:[4,11]}[n.tier];d=Math.round(ri(lo,hi)*(.5+.5*share))} // 히든: 약체고 성장 기댓값↑
  else if(lv==='univ'||lv==='indie')d=Math.round(ri(2,6)*(.6+.4*share));
  else if(lv==='sangmu')d=ri(3,7)+1;
  else{
   if(age<=23)d=Math.round(ri(1,5)*(.5+.5*share));else if(age<=27)d=Math.round(ri(0,3)*(.7+.3*share));else if(age<=29)d=ri(-1,1);
   else{const core=['sta','fb','spd','wt'].includes(k);
    if(!CL)d=age>=34?(core?-ri(1,4):-ri(0,2)):(core?-ri(0,2):-ri(0,1)); // 꺾이기 전: 완만
    else{d=core?-ri(2,5):-ri(1,3);if(cy)d-=core?ri(6,10):ri(4,7)} // 꺾인 해: 크게 / 이후: 가파르게
    if(k==='clutch')d=ri(0,1);if(d<0&&age>=34&&n.shop&&n.shop.own&&n.shop.own.chamber)d=Math.round(d*.6);if(d<0&&n.flags.restYr===n.year)d=Math.round(d*.6)} // 에이징 커브
  }
  if(lv==='mlb'&&a.main.includes(k)&&n.mlb.seasons<=5&&age<=35)d=Math.max(d,0)+ri(2,4);
  if(lv==='kbo'&&n.flags.superRookie&&age<=24)d=Math.max(d,0)+(a.main.includes(k)?ri(SR_GROW[0],SR_GROW[1]):ri(0,1)); // 슈퍼루키: 초반 5년 빠른 성장
  if(MILB.includes(lv)&&lv!=='tripleA'&&age<=24)d=Math.max(d,0)+ri(0,1); // 마이너리그 육성 시스템(루키~더블A): 만 24세 이하 성장 보정
  if(d>0&&a.main.includes(k)&&age<29)d+=1;
  gainR(n,p.r,k,amGain(n,p.r[k],d))});
 if(p.type==='P'&&n.age<33)p.pitches.forEach(x=>{if(!x.fast)x.lvl=clamp(x.lvl+ri(0,3),1,100)})}

function hsTourneys(n,share,mods){
 const names=isLH(n)?L_HS_T[n.league]:isM(n)?mHsTourneys(n):['황금사자기','청룡기','대통령배','봉황대기'],months=['5월','7월','8월','9월'],base={3:.70,2:.58,1:.46}[n.tier],o=ovr(n.p);
 let pend=-1;
 n.yd.tourneys=names.map((nm,i)=>{
  const ban=!!(mods.transferBan&&i<2),pl=ban?0:share,pw=clamp(base+(o-40)*.005*pl+rnd(-.05,.05),.2,.9);
  let r=0;while(r<4&&chance(pw))r++;
  const t={name:nm,month:months[i],ban,pw,awards:[],result:null};
  if(r===4){if(pend<0&&pl>=.5){t.result='결승 진출';t.pending=true;pend=i}else{const w=chance(pw);t.result=w?'우승':'준우승';hsAwards(n,t,w,pl,0)}}
  else{t.result=['1회전 탈락','16강','8강','4강'][r];hsAwards(n,t,false,pl,0)}
  return t});
 if(pend>=0)n.queue.push(finalEvent(n,pend))}
function univTourneys(n,share){
 const names=isLH(n)?L_UNIV_T[n.league]:isM(n)?['NCAA 컨퍼런스 리그','컨퍼런스 토너먼트','칼리지 월드시리즈']:['대학야구 U-리그','전국대학야구선수권','대통령기 대학야구'],months=['4월','7월','9월'],o=ovr(n.p);
 n.yd.tourneys=names.map((nm,i)=>{const pw=clamp(.55+(o-55)*.004*share+rnd(-.05,.05),.2,.9);let r=0;while(r<4&&chance(pw))r++;
  const t={name:nm,month:months[i],pw,awards:[],result:null};
  if(r===4){const w=chance(pw);t.result=w?'우승':'준우승';hsAwards(n,t,w,share,0)}else{t.result=['1회전 탈락','16강','8강','4강'][r];hsAwards(n,t,false,share,0)}
  return t})}
// ---- 포스트시즌 엔트리 발표: 1군 출전 비중·능력치·성적으로 포함 여부와 역할(주전/벤치)을 정한다 ----
// 시즌 내내 2군에 있던 선수는 낮은 확률의 깜짝 발탁만 가능. 주전(선발 출전·선발 등판)은 더 엄격한 기준.
function psEntry(n,st,share){const yd=n.yd;if(psOut(n))return {in:false,how:'inj'};if(yd&&yd.avail&&yd.avail<1)share=Math.min(1,share/Math.max(.5,yd.avail)); // 부상·군 복귀로 빠진 몫은 2군 강등으로 보지 않는다
const o=dispR(ovr(n.p)),w=st.war||0,P=n.p.type==='P';
 let pin,how;
 if(share>=.5){pin=.97;how='reg'}
 else if(share>=.3){pin=clamp(.7+w*.05+(o-70)*.01,.55,.95);how='part'}
 else if(share>=.2){pin=clamp(.45+w*.08+(o-70)*.01,.3,.75);how='sept'}
 else{pin=clamp(.04+(o-65)*.008+Math.max(0,w)*.05,.02,.18);how='fut'}
 const inn=chance(pin);if(!inn)return {in:false,how};
 const star=share>=.5&&(P?(n.p.pos!=='SP'||w>=1||o>=72):(w>=1||o>=72));
 const start=star||(how==='part'&&chance(clamp(.25+w*.12+(o-72)*.02,.05,.6)));
 return {in:true,how,role:start?'start':'bench'}}
function psEntryEv(n,E,lg){const P=n.p.type==='P',T=teamLabel(n),tl=lg==='mlb'?'포스트시즌 26인 로스터 발표':lg==='npb'?'클라이맥스 시리즈 출장 선수 명단 발표':'포스트시즌 엔트리 발표';
 const lo=lg==='mlb'?'마이너리그':lg==='npb'?'니군':lg==='cpbl'?'2군':'퓨처스';
 let t;if(E.how==='inj')t=`${T} 구단이 가을야구에 나설 명단을 발표했다.\n재활 중인 내 이름은 명단에 없었다.\n\n재활실에서 동료들의 가을야구를 TV로 지켜봤다. 몸부터 완전히 만들어 돌아가겠다.`;
 else if(!E.in)t=`${T} 구단이 가을야구에 나설 명단을 발표했다.\n끝까지 화면을 내려 봤지만 내 이름은 없었다.\n\n${lo} 구장 숙소에서 동료들의 가을야구를 TV로 지켜봤다. 내년엔 저 자리에 서고 말겠다.`;
 else{const lead=E.how==='fut'?`예상 밖의 이름이 명단에 있었다. 시즌 내내 ${lo}에 있던 내 이름이었다.\n코치가 어깨를 두드렸다. "2군에서 보여 준 거, 다 보고 있었다."`:E.how==='sept'?`9월 ${lg==='mlb'?'로스터 확장으로':'확대 엔트리로'} 올라온 뒤 마지막 한 자리를 잡았다. 막차로 명단에 이름을 올렸다.`:`명단 발표. 내 이름이 당연하다는 듯 들어 있었다.`;
  const role=E.role==='start'?(P?(n.p.pos==='SP'?'선발 로테이션에 포함됐다.':'필승조로 경기 후반을 맡는다.'):'주전 라인업의 한 자리를 맡는다.'):(P?'불펜에서 대기하며 기회를 기다린다.':'벤치에서 대타·대수비로 기회를 기다린다.');
  t=`${lead}\n\n${role}`}
 return notice(tl,t,'front',`${T} 구단`)}
function kboSeason(n,st,share){
 const yd=n.yd,p=n.p,o=ovr(p),w=st.war,A=(nm,k)=>yd.awards.push({name:nm,k});
 const s=lastStint(n);if(s)s.seasons++;if(share>=.4)n.fa.service++;
 {const r=myRole(n);if(r&&share/(yd.avail||1)>=.3){n.legacyBonus+=r.kind==='captain'?.8:.3;yd.notes.push(`${teamLabel(n)} ${roleName(n,r.kind)}으로 시즌을 이끌었다`)}}
 if(n.flags.farewell===n.year){yd.notes.push('은퇴 투어 · 원정 구장마다 상대 구단이 기념 선물과 헌정 영상을 준비했다');n.popularity+=1;n.legacyBonus+=2}
 if(share>=.45&&chance(clamp(.2+(o-68)*.06+n.popularity*.05,0,.95))){A('올스타','star');yd.notes.push('7월 · 올스타전 베스트12 선정');yd.allstarEv=allstarEvent(n)}
 intlYear(n,st,false);
 const rank=clamp(10-Math.floor((Math.random()*.85+w*.035)*10),1,10);yd.rank=rank;
 yd.standings=makeStandings(n,rank);
 const EM=(yd.sched&&yd.sched.end)||9;
 const en=rank<=5?psEntry(n,st,share):null;yd.psRole=en&&en.in?en.role:null;if(en)n.queue.push(psEntryEv(n,en,'kbo'));
 if(rank<=5&&!en.in)yd.notes.push(`${EM}월 · 팀은 정규시즌 ${rank}위로 가을야구 진출 · ${en.how==='inj'?'나는 부상 재활로 포스트시즌에 나서지 못했다':'나는 포스트시즌 엔트리에서 제외됐다'}`);
 else if(rank<=5){yd.notes.push(`${EM}월 · 정규시즌 ${rank}위, 가을야구 진출${en.how==='fut'?' · 포스트시즌 엔트리 깜짝 발탁':en.how==='sept'?' · 포스트시즌 엔트리 막차 합류':''}`);const ps=simPostseason(n,st,rank);ps.done='시즌 시상식으로';yd.post=ps;n.queue.push({id:uid(),type:'post',who:'news',speaker:'KBO 포스트시즌',title:`${n.year} 포스트시즌`,data:ps,choices:[{label:'확인'}]});if(ps.champ)n.queue.push(interviewEvent(n,'champ'))}
 else yd.notes.push(`${EM}월 · 정규시즌 ${rank}위, 가을야구 실패`);
 intlYear(n,st,true);
 const T=[];
 if(p.type==='H'){if(st.PA>=446&&st.H/st.AB>=rnd(.33,.362))T.push('타격왕');if(st.HR>=ri(29,42))T.push('홈런왕');if(st.RBI>=ri(98,125))T.push('타점왕');if(st.SB>=ri(32,50))T.push('도루왕')}
 else{const era=st.outs?st.ER*27/st.outs:9;if(st.outs>=432&&era<=rnd(2.2,2.95))T.push('평균자책점왕');if(st.W>=ri(14,18))T.push('다승왕');if(st.SO>=ri(165,210))T.push('탈삼진왕');if(st.SV>=ri(30,40))T.push('세이브왕');if(st.HLD>=ri(26,34))T.push('홀드왕')}
 T.forEach(t=>A(t,'title'));
 if(p.type==='H'?(st.G>=100&&w+clamp((fldOf(p.r)+p.r.spd*.3-88)*.025,-.6,.6)>=4.2+rnd(-.7,.7)):(w>=5.3+rnd(-.6,.6)))A(`골든글러브 (${p.type==='H'?POS[p.pos]:'투수'})`,'gg');
 if(w>=8+rnd(-.6,.6)||(T.length>=3&&w>=6))A('정규시즌 MVP','mvp');
 {const yg=n.age<=21;if(!n.flags.roy&&n.history.filter(h=>h.level==='kbo').length<=4&&(p.type==='H'?st.PA>=(yg?180:250):st.outs>=(yg?120:150))&&w>=(yg?1:3.1)+rnd(-.5,.5)){A('신인왕','roy');n.flags.roy=true}} // 신인왕: 어린 고졸 신인은 기준 완화, 대졸은 강화
 if(!(n.contract&&n.contract.years>0)&&!(n.phase==='mlb'&&n.mlb.annual&&n.mlb.years>0)){const prev=n.salary;const ns=(w>0?prev*(.92+w*.12)+w*1500:prev*.82)*payMul(n,'sal');n.salOffer={y:n.year,prev,offer:clamp(Math.round(ns/100)*100,3000,300000),w}} // 구단 제시액 → 스토브리그 연봉 협상
 if(!n.contract&&rank>5&&!franchise(n)&&!n.flags.farewell&&chance(.02))n.queue.push(tradeEvent(n,true));
 breakoutCheck(n,st,share)}
function mlbSeason(n,st,share){
 const yd=n.yd,p=n.p,o=ovr(p),w=st.war,A=(nm,k)=>yd.awards.push({name:nm,k});
 const s=lastStint(n);if(s)s.seasons++;n.mlb.seasons++;
 if(n.flags.farewell===n.year){yd.notes.push('은퇴 투어 · 빅리그 원정 구장에서도 기립박수가 이어졌다');n.legacyBonus+=2}
 if(share>=.5&&chance(clamp((o-82)*.08+.15+n.popularity*.03,0,.9))){A('MLB 올스타','mlbstar');yd.notes.push('7월 · 빅리그 올스타 선정')}
 intlYear(n,st,false);intlYear(n,st,true);
 const SB={contend:.2,mid:0,rebuild:-.15}[n.mlb.str]||0;if(chance(.3+w*.03+SB)){const q=.2+w*.012+SB*.4,seed=chance(clamp(.2+w*.04+SB,.05,.6))?ri(1,2):ri(3,6),start=seed<=2?1:0;let plan;
  if(chance(Math.min(.92,q*2))){const c=chance(.4);plan={seed,start,clutch:c,exit:c?-1:chance(.5)?-1:3}}else plan={seed,start,exit:ri(start,2)};
  const en=psEntry(n,st,share);yd.psRole=en.in?en.role:null;n.queue.push(psEntryEv(n,en,'mlb'));if(!en.in)yd.notes.push(en.how==='inj'?'10월 · 팀은 포스트시즌에 진출했지만 나는 부상 재활로 결장했다':'10월 · 팀은 포스트시즌에 진출했지만 나는 로스터에서 제외됐다');
  else{const ps=lgPostseason(n,st,'mlb',plan);n.queue.push(lgPostEvent(n,ps))}}else yd.notes.push('10월 · 포스트시즌 진출 실패');
 if(p.type==='P'&&p.pos==='SP'&&w>=6.3+rnd(-.5,.5))A('사이영상','cy');
 if(p.type==='H'&&w>=4.6+rnd(-.5,.5))A('실버슬러거','ss');
 if(p.type==='H'&&fldOf(p.r)>=82&&st.G>=120&&chance(.5))A('MLB 골드글러브','mlbgg');
 if(w>=7.8+rnd(-.5,.5))A('MLB MVP','mlbmvp');
 if(n.mlb.seasons===1&&w>=3.2+rnd(-.5,.5))A('MLB 신인왕','mlbroy')}

function runSeason(n){
 if(n.yd&&n.yd.partA&&!n.yd.partDone&&n.yd.year===n.year)return runSeasonB(n);
 const p=n.p,lv=levelKey(n),mods=n.mods;n.mods={};n.mods_chance=mods.chance||0;
 const yd={year:n.year,age:n.age,phase:n.phase,label:phaseLabel(n),team:teamLabel(n),before:clone(p.r),before2:p.two?clone(p.two.r):null,notes:[],awards:[],stats:null,salBefore:n.salary,tourneys:null,pushed:false,level:lv,share:0};
 n.yd=yd;n.stage='report';
 if(!lv){yd.notes.push('야구공 대신 총을 잡은 1년. 몸은 무뎌졌지만 마음은 단단해졌다.');keysOf(p).forEach(k=>p.r[k]=clamp(p.r[k]+(k==='clutch'?2:-ri(1,3)),1,100));return}
 let share=calcShare(n,lv),avail=1; // avail: 부상·군 복귀로 뛸 수 없던 몫을 뺀 비율 (2군 강등과 구분)
 if(isPro(lv)){moraleAdd(n,rnd(-1.5,1.5)+(chance(.2)?-rnd(1,2.5):0)+(chance(.12)?rnd(.5,1.5):0));yd.morale=moOf(n);const m=yd.morale;if(m<2.5)yd.notes.push('사기 바닥 · 시즌 내내 자신감을 잃고 헤맸다');else if(m<4)yd.notes.push('사기 저조 · 좀처럼 흐름을 타지 못했다');else if(m>=8)yd.notes.push('사기 충천 · 그라운드에서 자신감이 넘쳤다')}
 if(lv==='mlb'){const pd=clamp(.3-(ovr(p)-85)*.02+(5-moOf(n))*.05,.06,.6);if(chance(pd)){if(n.mlb.mv)yd.veto=true;else{share*=rnd(.4,.65);yd.demote=true}}}
 if(mods.half){share*=.5;avail*=.5;yd.notes.push('6월 · 전역 후 소속팀 복귀, 시즌 절반만 소화')}
 const inf={half:!!mods.half,pre:n.injury,inj:mods.inj,fut:!!mods.fut,demote:!!yd.demote};
 if(n.injury){share*=n.injury.mult;avail*=n.injury.mult;yd.notes.push(n.injury.note);n.injury=null}
 if(mods.shareAdj)share=clamp(share+mods.shareAdj,.03,1);
 if(mods.chance&&lv==='kbo'){yd.chance=mods.chance;share=Math.max(share,mods.chance===2?rnd(.78,.9):rnd(.5,.6))}
 if(mods.inj){share*=mods.inj.mult;avail*=mods.inj.mult;yd.notes.push(mods.inj.note)}
 if(lv==='kbo'&&n.flags.superRookie&&n.year-n.flags.superRookie<=1&&share<.6){share=Math.max(share,rnd(.55,.7));if(n.year===n.flags.superRookie)yd.notes.push('개막 엔트리 · 고졸 신인으로 1군 주전 기회를 잡았다')} // 슈퍼루키: 첫 2년 1군 기회
 if(p.arch==='grit'&&isPro(lv)&&share<.9&&['1B','2B','3B','SS'].includes(p.pos)){const add=(.92-share)*rnd(.3,.45);if(add>.04){share+=add;yd.notes.push('내야 유틸리티 · 주전 공백이 생길 때마다 가장 먼저 불려 나갔다')}} // 악바리: 내야 전 포지션 대체 투입
 if(lv==='kbo'||lv==='mlb'){
 }
 yd.share=share;yd.avail=avail;yd.sched=makeSched(n,lv);
 const SIM=sh=>withRoid(n,()=>p.type==='P'?simPitcher(p,lv,sh):simHitter(p,lv,sh));
 if(n.pendInj&&isPro(lv)){const pe=n.pendInj;n.pendInj=null;const m=+String(pe.injMonth).replace('월',''),cut=yd.sched.MONTHS.indexOf(m);
  if(cut>0){const MW=yd.sched.MW,T=MW.reduce((a,b)=>a+b,0),fa=MW.slice(0,cut).reduce((a,b)=>a+b,0)/T;
   const stA=SIM(share*fa);yd.partA=stA;yd.cut=cut;yd.baseShare=share;yd.fa=fa;n.stage='season';
   const tk=seasonTicker(n,stA,share,{...inf,range:[0,cut]});tk.data.done='부상 상태 확인';tk.title=`${n.year} 시즌 · ${m}월 부상 발생`;
   tk.data.months.push({m,items:[{k:'inj',t:pe.injOdd?`경기장 밖 돌발 부상 · ${pe.injName}`:`${p.type==='P'?'투구 도중':'주루 도중'} 통증을 호소하며 교체`},{k:'inj',t:pe.injSev==='severe'?'들것에 실려 나갔다… 시즌 아웃 우려':`정밀검진 결과 · ${pe.injName}`}]});
   // 부상 전에 열린 국제대회(예: 3월 WBC)는 부상 발생 장면보다 먼저 치르고 보여준다
   const early=[];{const P=n.intlPend&&n.intlPend.year===n.year?n.intlPend:null;if(P)IKn(n).forEach(k=>{const T=INTL[k],t=mOf(T);if(!T.is(n.year)||!P.join.includes(k)||t>=m||t>=11)return;
    const q0=new Set(n.queue);yd.stats=stA;runIntl(n,k,false);yd.stats=null;P.join=P.join.filter(x=>x!==k);(P.early=P.early||[]).push(k);early.push(...n.queue.filter(e=>!q0.has(e)))})}
   n.queue=[...early,tk,pe];return}}
 const st=SIM(share);yd.stats=st;if(yd.demote&&!poorSt(st,lv))yd.demote=false;if(p.two)twoNote(n,lv,share);
 seasonTail(n,st,share,inf,mods,st)}
function addStats(a,b){const r={...a};for(const k in b){if(k==='type')continue;if(k==='longHR')r[k]=Math.max(a[k]||0,b[k]||0);else if(typeof b[k]==='number')r[k]=(a[k]||0)+b[k]}r.war=+(r.war||0).toFixed(1);return r}
function runSeasonB(n){const p=n.p,yd=n.yd,lv=yd.level,mods=n.mods;n.mods={};n.stage='report';
 const fa=yd.fa,fb=1-fa,L=mods.inj?1-mods.inj.mult:0;if(mods.inj)yd.notes.push(mods.inj.note);
 const effB=clamp((fb*yd.baseShare-L)/fb,0,1);const stB=withRoid(n,()=>p.type==='P'?simPitcher(p,lv,effB*fb):simHitter(p,lv,effB*fb));
 const st=addStats(yd.partA,stB),share=yd.baseShare*fa+effB*fb;yd.share=share;yd.stats=st;if(p.two)twoNote(n,lv,share);
 const cum0={};for(const k in yd.partA)if(typeof yd.partA[k]==='number')cum0[k]=yd.partA[k];yd.partDone=true;
 seasonTail(n,st,share,{inj:mods.inj,range:[yd.cut,yd.sched.MONTHS.length],cum0,noDemote:true},mods,stB)}
// 세부 스탯 연출: 호수비(스피드·수비 범위·송구력), 병살 유도(땅볼 유도), 완투(지구력)
const FINE_PLAY=['다이빙 캐치로 안타를 지워 버린 장면이 주간 호수비 1위에 뽑혔다','펜스 앞 점프 캐치! 홈런성 타구를 걷어냈다','홈으로 뛰던 주자를 노바운드 레이저 송구로 잡아냈다','역동작 송구로 1루 주자를 지웠다. 중계진이 할 말을 잃었다','깊숙한 타구를 끝까지 따라가 슬라이딩 캐치. 관중석이 기립했다'];
function playNotes(n,st){const p=n.p,r=p.r;
 if(p.type==='H'){const f=fldOf(r)+r.spd*.3;if(chance(clamp((f-78)*.012,0,.55)))n.yd.notes.push('호수비 하이라이트 · '+pick(FINE_PLAY))}
 else{if(st.CG>0)n.yd.notes.push(`완투 ${st.CG}회 · 마지막 아웃까지 혼자 책임졌다`);if(st.DP>=12&&r.gb>=65)n.yd.notes.push(`병살 유도 ${st.DP}개 · 위기마다 땅볼 하나로 이닝을 지웠다`)}}
function seasonTail(n,st,share,inf,mods,tickSt){const p=n.p,yd=n.yd,lv=yd.level;
 if(st.longHR)p.bestHR=Math.max(p.bestHR||0,st.longHR);
 if(lv==='hs'){if(mods.transferBan)yd.notes.push('전학 규정으로 상반기 대회 출전 정지');hsTourneys(n,share,mods)}
 else if(lv==='univ')univTourneys(n,share);
 else if(lv==='indie')yd.notes.push('독립리그 시즌 완주. 스카우트들이 관중석에 보였다.');
 else if(lv==='sangmu')yd.notes.push('상무 피닉스 소속으로 퓨처스리그 풀타임 출전');
 else if(lv==='kbo'){if(share/(yd.avail||1)<.3)yd.notes.unshift('대부분의 시간을 퓨처스(2군)에서 보냈다');kboSeason(n,st,share)}
 else if(lv==='mlb'){if(share/(yd.avail||1)<.3)yd.notes.unshift('대부분의 시간을 마이너리그에서 보냈다');mlbSeason(n,st,share);if(isM(n))mSeasonExtra(n,st,share)}
 else if(lv==='cpbl')cpblSeason(n,st,share);
 else if(lv==='npb2'||lv==='cpbl2')lFarmSeason(n,st,share);
 else if(MILB.includes(lv))milbSeason(n,st,share);
 else if(lv==='npb'){if(share/(yd.avail||1)<.3)yd.notes.unshift('대부분의 시간을 니군(2군)에서 보냈다');npbSeason(n,st,share);if(isN(n))nSeasonExtra(n,st,share)}
 if(isPro(lv)&&share>=.5)playNotes(n,st);
 yd.awards.filter(x=>SPOT.includes(x.k)).forEach(x=>{n.queue.push(awardEv(n,x,st));if(x.k==='mvp'||x.k==='mlbmvp'||x.k==='npbmvp')n.queue.push(interviewEvent(n,'mvp',x));else if(x.k==='gg'||x.k==='mlbgg'||x.k==='b9')n.queue.push(interviewEvent(n,'gg',x))});
 if(isPro(lv)){const pf=seasonPerf(n);if(pf===2)moraleAdd(n,1);else if(pf===0)moraleAdd(n,-1.2);else if(pf===-1)moraleAdd(n,-.6);
  if(yd.demote){moraleAdd(n,-.8);news(n,'시즌 중 마이너리그 강등')}
  if(yd.veto&&lv==='mlb')n.queue.push(vetoFeed(n))}
 if(yd.breakoutEv){n.queue.push(yd.breakoutEv);delete yd.breakoutEv}
 else if(yd.chance){const pf=seasonPerf(n);
  if(pf===0||pf===-1){const d=yd.chance===2?ri(3,5):ri(1,3);p.r.clutch=clamp(p.r.clutch-d,1,100);yd.notes.push('감독의 믿음에 응답하지 못했다');
   n.queue.push(notice('믿음에 응답하지 못했다',`감독은 끝까지 나를 라인업에 넣었다. "왜 계속 쓰냐"는 비난이 감독에게 쏟아졌다.\n기자회견에서 감독은 "내가 책임진다"고만 했다. 그 말이 더 아팠다.\n\n(클러치 -${d})`,'manager','1군 감독'))}
  else if(pf===2){p.r.clutch=clamp(p.r.clutch+2,1,100);n.queue.push(notice('감독의 안목',`"내가 뭐랬나." 시즌이 끝나고 감독이 웃으며 어깨를 쳤다.\n믿고 내보낸 1년, 확실하게 보답했다. (클러치 +2)`,'manager','1군 감독'))}}
 if(n.shop&&n.shop.own&&n.shop.own.car&&isPro(lv)&&seasonPerf(n)<=0&&chance(.5)){const nm=n.p.name;
  n.queue.push(feedEv(n,{title:'슈퍼카 악플',speaker:'커뮤니티',clutch:-1,quote:`[포착] 부진한 ${nm}, 한정판 슈퍼카 타고 출근… 팬들 "야구나 잘해라"`,fx:['클러치 하락'],
   cs:[['슈퍼카 몰 시간에 배팅 연습이나 해라',false,['ㄹㅇ 성적 보고 차 사라']],['연봉 받는 만큼만 해도 아무 말 안 한다',false,[]],['남의 돈으로 산 차 아니잖아 그만해라',true,['ㅇㅈ 사생활은 사생활']],['내년에 잘하면 다 묻힌다',true,[]]]}))}
 if(yd.standings){const si=n.queue.findIndex(e=>!(e.intl&&e.intl<=10));n.queue.splice(si<0?n.queue.length:si,0,{id:uid(),type:'standings',who:'news',speaker:'KBO',title:`${n.year} 정규시즌 최종 순위`,data:{rows:yd.standings,rank:yd.rank,team:n.team,stats:st,post:yd.rank<=5},choices:[{label:'확인'}]})}
 n.queue.unshift(seasonTicker(n,tickSt,inf.range?(inf.cum0?clamp((yd.share-yd.baseShare*yd.fa)/(1-yd.fa),0,1):share):share,inf));
 {const tk=n.queue[0];n.queue.filter(e=>e.type==='post'&&e.intl>=4&&e.intl<=10&&e.res).forEach(e=>{
   n.queue=n.queue.filter(x=>x!==e);const ms=tk.data.months;let mo=ms.find(x=>x.m===e.intl)||(e.intl<ms[0].m?ms[0]:ms[ms.length-1]);const r=e.res,md=/금메달|우승/.test(r.txt)?'big':/메달|준우승/.test(r.txt)?'mile':'down';
   if(r.fin){e.data.done='정규시즌으로 돌아가기';mo.items.push({pause:1,post:e})}
   mo.items.push(Object.assign(resItem(r),e.data.pend?{rid:e.id}:{}))})}
 if(yd.allstarEv){const ms=n.queue[0].data.months,mo=ms.find(x=>x.m===7)||ms[Math.min(ms.length-1,Math.floor(ms.length/2))];mo.items.push({pause:1,post:yd.allstarEv});delete yd.allstarEv}
 {const pre=n.queue.filter(e=>e.intl&&e.intl<=3);if(pre.length){n.queue=n.queue.filter(e=>!(e.intl&&e.intl<=3));n.queue.unshift(...pre)}}
 if(p.two)twoGrowth(n,lv,share);else growth(n,lv,share)}
// ================= 시즌 타임라인 (따다닥 연출) =================
function makeSched(n,lv){const brk=lv==='kbo'?['oly','ag'].filter(k=>INTL[k].is(n.year)).map(k=>({k,m:mOf(INTL[k]),name:INTL[k].name})):[];
 let end=9;if(lv==='kbo'){const x=Math.random();end=brk.length?(x<.1?9:x<.94?10:11):(x<.33?9:x<.97?10:11)}
 const MONTHS=[];for(let m=3;m<=end;m++)MONTHS.push(m);
 const MW=MONTHS.map(m=>{let w=m===3?.25:m===end?(end===9?.75:end===10?.4:.15):1;if(brk.some(b=>b.m===m))w*=.45;return w});
 return {end,brk,MONTHS,MW}}
function capTo(a,cap){for(let i=0;i<a.length;i++)while(a[i]>cap[i]){const j=a.findIndex((x,jj)=>jj!==i&&x<cap[jj]);if(j<0)break;a[i]--;a[j]++}return a}
function splitBy(total,w){const s=w.reduce((a,b)=>a+b,0),out=w.map(()=>0);if(!total||s<=0)return out;
 for(let i=0;i<total;i++){let x=Math.random()*s;for(let j=0;j<w.length;j++){x-=w[j];if(x<=0||j===w.length-1){out[j]++;break}}}return out}
function proCareer(n){return sumLines(n.history.filter(h=>isPro(h.level)&&h.stats).map(h=>h.stats),n.p.type)}
function seasonTicker(n,st,share,inf){
 const yd=n.yd,lv=yd.level,P=st.type==='P',pro=isPro(lv),am=lv==='hs'||lv==='univ',J=lv==='npb';
 const SC=yd.sched||makeSched(n,lv),MONTHS=SC.MONTHS,MW=SC.MW,LM=SC.end,IDX=MONTHS.map((_,i)=>i);
 const RF=inf.range?inf.range[0]:0,RT=inf.range?inf.range[1]:MONTHS.length,inR=i=>i>=RF&&i<RT;
 const act=MONTHS.map((_,i)=>inR(i)?1:0),ev={};const add=(m,t,k)=>{(ev[m]=ev[m]||[]).push({t,k})};
 const total=MW.reduce((a,b,i)=>a+(inR(i)?b:0),0),totalAll=MW.reduce((a,b)=>a+b,0);let missing=Math.max(0,total-share*total);
 const gap=MONTHS.map(()=>null);const firstOn=from=>{for(let i=Math.max(from,RF);i<RT;i++)if(act[i]>.08)return i;return -1};
 const removeFrom=(start,amount,dir,why)=>{let left=amount,last=start;const idx=MONTHS.map((_,i)=>i).filter(i=>inR(i)&&(dir>0?i>=start:true));
  for(const i of idx){if(left<=.05)break;const can=act[i]*MW[i];const take=Math.min(can,left);act[i]-=take/MW[i];left-=take;last=i;if(act[i]<=.08&&why&&!gap[i])gap[i]=why}return {used:amount-left,last}};
 // 1) 지난 시즌부터 이어진 재활 / 전역
 if(inf.pre){const loss=Math.min(missing,(1-inf.pre.mult)*total);const r=removeFrom(0,loss,1,'재활 중');missing-=r.used;
  add(3,inf.pre.note.replace(/^\d+월 · /,''),'inj');const b=firstOn(0);if(b>0)add(MONTHS[b],'재활을 마치고 실전 복귀!','up');else if(b<0)add(LM,'끝내 실전 복귀는 다음 시즌으로','inj')}
 if(inf.half){const r=removeFrom(0,Math.min(missing,total*.5),1,'군 복무 중');missing-=r.used}
 // 1-2) 시즌 전 2군 재정비 → 퓨처스에서 개막, 이후 콜업
 if(inf.fut&&pro&&RF===0){const M=lv==='mlb';const amt=Math.max(missing,MW[0]+MW[1]*rnd(.3,.8));const r=removeFrom(0,amt,1,M?'마이너리그에서 재정비':J?'니군에서 재정비':'퓨처스리그에서 재정비');missing=Math.max(0,missing-r.used);
  add(MONTHS[0],M?'개막을 마이너리그에서 맞았다 · 재정비 중':J?'개막을 니군(2군)에서 맞았다 · 재정비 중':'개막을 퓨처스(2군)에서 맞았다 · 재정비 중','down');const b=firstOn(0);if(b>0)add(MONTHS[b],M?'재정비를 마치고 빅리그 콜업!':'재정비를 마치고 1군 콜업!','up')}
 // 2) 시즌 중 부상
 if(inf.inj){const m=+((inf.inj.note.match(/^(\d+)월/)||[])[1]||5);const i0=Math.max(RF,MONTHS.indexOf(m));
  const loss=Math.min(missing,(1-inf.inj.mult)*totalAll);const r=removeFrom(i0,loss,1,'재활 중');missing-=r.used;
  {const nm0=inf.inj.name||inf.inj.note.replace(/^\d+월 · /,'').split(' · ')[0];if(m<3)add(MONTHS[RF],`스프링캠프 부상 여파 · 개막 엔트리 제외, 재활 중 (${nm0})`,'inj');else add(m,`부상자 명단 등재 · ${nm0}`,'inj')}
  const back=firstOn(i0+1);if(back>0&&r.used>0)add(MONTHS[back],'부상 털고 복귀','up');else if(r.used>0)add(LM,'시즌 아웃','inj')}
 // 3) 출전 기회 부족 → 강등/콜업
 // 성적 부진 판정: 2군 강등은 실제 성적이 나쁠 때만
 const poor=pro&&poorSt(st,lv);
 if(inf.demote&&!poor){inf.demote=false;if(yd.demote){yd.demote=false}}
 let dmS=-1;
 if(missing>.3&&!inf.noDemote&&!(lv==='mlb'&&n.mlb&&n.mlb.mv)){const dn=lv==='mlb'?'마이너리그 강등':J?'니군(2군) 강등':'퓨처스(2군) 강등',up=lv==='mlb'?'빅리그 콜업':'1군 콜업';
  if(pro&&share<.35){const r=removeFrom(0,missing,1,lv==='mlb'?'마이너리그에서 담금질':J?'니군에서 담금질':'퓨처스리그에서 담금질');add(3,lv==='mlb'?'개막 로스터 탈락 · 마이너리그에서 시작':J?'개막 엔트리 탈락 · 니군에서 시작':'개막 엔트리 탈락 · 퓨처스에서 시작','down');
   const b=firstOn(0);if(b>=0)add(MONTHS[b],MONTHS[b]===9?`${up} · 9월 확대 엔트리`:up,'up');else add(LM,lv==='mlb'?'빅리그 무대는 끝내 밟지 못했다':'1군 무대는 끝내 밟지 못했다','down')}
  else if(pro&&poor&&(missing>.6||inf.demote)){const s=ri(2,4);dmS=s;const r=removeFrom(s,missing,1,lv==='mlb'?'마이너리그에서 담금질':J?'니군에서 담금질':'퓨처스리그에서 담금질');add(MONTHS[s],`부진으로 ${dn}`,'down');const b=firstOn(s+1);if(b>0)add(MONTHS[b],`${up} · ${lv==='mlb'?'다시 빅리그로':'다시 1군 무대로'}`,'up')}
  else{for(let i=RF;i<RT;i++)act[i]=Math.max(0,act[i]-missing/total)}}
 // 4) 월별 기록 분배
 const w=act.map((a,i)=>Math.max(0,a)*MW[i]*rnd(.75,1.25));const keys=P?['outs','W','L','SV','HLD','SO','ER','G']:['AB','H','HR','RBI','SB','G'];
 const sp={};if(P){sp.outs=splitBy(st.outs,w);const w2=sp.outs.map(x=>x*rnd(.6,1.4));['W','L','SV','HLD','SO','ER'].forEach(k=>sp[k]=splitBy(st[k],w2));sp.G=splitBy(st.G,sp.outs);
  for(let i=0;i<MONTHS.length;i++)if(sp.outs[i]>0&&!sp.G[i]){const j=sp.G.indexOf(Math.max(...sp.G));if(sp.G[j]>1){sp.G[j]--;sp.G[i]++}}
  const dk=['W','L','SV','HLD'];for(let g=0;g<40;g++){let moved=false;for(let i=0;i<MONTHS.length;i++){let over=dk.reduce((a,k)=>a+sp[k][i],0)-sp.G[i];
   while(over>0){const k=dk.find(k=>sp[k][i]>0);const j=IDX.find(j=>j!==i&&sp.G[j]-dk.reduce((a,kk)=>a+sp[kk][j],0)>0);if(j===undefined)break;sp[k][i]--;sp[k][j]++;over--;moved=true}}if(!moved)break}
  if(dmS>=0&&st.outs){const era=st.ER*27/st.outs;for(let i=0;i<=dmS;i++){if(!sp.outs[i])continue;const need=Math.ceil(sp.outs[i]*era*1.2/27);for(let j=MONTHS.length-1;j>dmS&&sp.ER[i]<need;j--)while(sp.ER[j]>0&&sp.ER[i]<need){sp.ER[j]--;sp.ER[i]++}}}} // 강등 직전 달은 실제로 부진하게
 else{sp.AB=splitBy(st.AB,w);sp.H=sp.AB.map(()=>0);const wh=sp.AB.map(x=>x*rnd(.7,1.3));sp.H=splitBy(st.H,wh);
  for(let i=0;i<MONTHS.length;i++)if(sp.H[i]>sp.AB[i]){const ex=sp.H[i]-sp.AB[i];sp.H[i]=sp.AB[i];const j=sp.AB.indexOf(Math.max(...sp.AB));sp.H[j]+=ex}
  if(dmS>=0&&st.AB){const av=st.H/st.AB;for(let i=0;i<=dmS;i++){const cap=Math.floor(sp.AB[i]*av*.85);while(sp.H[i]>cap){const j=IDX.find(j=>j>dmS&&sp.H[j]<sp.AB[j]);if(j===undefined)break;sp.H[i]--;sp.H[j]++}}} // 강등 직전 달은 실제로 부진하게
  ['HR','RBI','SB','G'].forEach(k=>sp[k]=splitBy(st[k],sp.AB.map(x=>x*rnd(.6,1.4))));capTo(sp.HR,sp.H)}
 const MILE=P?(am?{W:[3,5,8,10],SO:[50,80,100],SV:[5,10]}:{W:[5,10,15,20],SO:[100,150,200],SV:[10,20,30,40],HLD:[10,20,30]})
  :(am?{HR:[3,5,10,15],H:[30,50],SB:[10,20]}:{HR:[10,20,30,40,50],H:[100,150,200],SB:[20,30,40,50],RBI:[100]});
 const ML={W:'승',SO:'탈삼진',SV:'세이브',HLD:'홀드',HR:'홈런',H:'안타',SB:'도루',RBI:'타점'};
 const CAR=pro?(P?{W:[50,100,150,200],SO:[500,1000,1500,2000],SV:[100,200,300,400]}:{HR:[100,200,300,400,500],H:[500,1000,1500,2000,2500,3000],SB:[200,300,400]}):{};
 const s2=yd.stats2&&yd.stats2.AB?yd.stats2:null,sp2={},cum2={AB:0,H:0,HR:0,RBI:0};
 if(s2){sp2.AB=splitBy(s2.AB,w);sp2.H=splitBy(s2.H,sp2.AB.map(x=>x*rnd(.7,1.3)));for(let i=0;i<MONTHS.length;i++)if(sp2.H[i]>sp2.AB[i]){const ex=sp2.H[i]-sp2.AB[i];sp2.H[i]=sp2.AB[i];const j=sp2.AB.indexOf(Math.max(...sp2.AB));sp2.H[j]+=ex}
  ['HR','RBI'].forEach(k=>sp2[k]=splitBy(s2[k],sp2.AB.map(x=>x*rnd(.6,1.4))));capTo(sp2.HR,sp2.H)}
 const base=pro?proCareer(n):null;const cum={};keys.forEach(k=>cum[k]=(inf.cum0&&inf.cum0[k])||0);const out=[];
 if(yd.chance)add(3,yd.chance===2?'개막 엔트리 합류 · 감독의 믿음 속에 주전으로 출발':'개막 엔트리 합류 · 1군에서 기회를 받는다','up');
 const JP=n.intlPend&&n.intlPend.year===n.year?n.intlPend.join:[];
 SC.brk.forEach(b=>add(b.m,JP.includes(b.k)?`리그 휴식기 · ${b.name} 대표팀 합류, 태극마크를 달고 출국`:`리그 휴식기 · ${n.year} ${b.name} 개막`,JP.includes(b.k)?'big':'note'));
 MONTHS.forEach((m,i)=>{if(!inR(i))return;const before={...cum};keys.forEach(k=>cum[k]+=sp[k][i]);
  const items=(ev[m]||[]).slice();if(gap[i]&&act[i]<=.08&&!items.length)items.push({t:gap[i],k:'sum'});
  if(act[i]>.05&&(P?sp.outs[i]>0:sp.AB[i]>0)){
   items.push({t:P?(n.p.pos==='SP'?`${sp.G[i]}경기 ${sp.W[i]}승 ${sp.L[i]}패 · 탈삼진 ${sp.SO[i]}`:`${sp.G[i]}경기 · ${n.p.pos==='CL'?`${sp.SV[i]}세이브`:`${sp.HLD[i]}홀드`} · 평균자책점 ${(sp.ER[i]*27/sp.outs[i]).toFixed(2)}`)
    :`${sp.AB[i]}타수 ${sp.H[i]}안타 ${sp.HR[i]}홈런 · 월간 타율 ${f3(sp.H[i]/sp.AB[i])}`,k:'sum'});
   for(const k in MILE)MILE[k].forEach(th=>{if(before[k]<th&&cum[k]>=th)items.push({t:k==='W'?`시즌 ${th}승 달성!`:k==='SV'||k==='HLD'?`시즌 ${th}${ML[k]} 달성!`:k==='SO'?`시즌 ${th}탈삼진 돌파!`:`시즌 ${th}${ML[k]} 고지!`,k:'mile'})});
   for(const k in CAR)CAR[k].forEach(th=>{const b=(base[k]||0)+before[k],a=(base[k]||0)+cum[k];if(b<th&&a>=th)items.push({t:`프로 통산 ${th}${ML[k]} 대기록!`,k:'big'})})}
  yd.notes.forEach(x=>{const mm=x.match(/^(\d+)월 · (.*)$/);if(mm&&+mm[1]===m&&!/이탈|조기 복귀|재발|수술대|정규시즌 \d+위|국가대표 합류|금메달|은메달|동메달|우승|준우승|탈락|노메달/.test(x))items.push({t:mm[2],k:'note'})});
  (yd.tourneys||[]).forEach(t=>{if(+t.month.replace('월','')===m)items.push({t:t.ban?`${t.name} · 출전 정지`:t.pending?`${t.name} · 결승 진출!`:`${t.name} · ${t.result}${t.awards.length?` (${t.awards.join(', ')})`:''}`,k:t.result==='우승'?'big':t.pending?'mile':'note'})});
  const ip=cum.outs||0;
  if(s2){const b2={...cum2};['AB','H','HR','RBI'].forEach(k=>cum2[k]+=sp2[k][i]);if(sp2.AB[i]>0)items.push({t:`타석 · ${sp2.AB[i]}타수 ${sp2.H[i]}안타 ${sp2.HR[i]}홈런 · 월간 타율 ${f3(sp2.H[i]/sp2.AB[i])}`,k:'sum'});
   (am?[3,5,10]:[5,10,20,30]).forEach(th=>{if(b2.HR<th&&cum2.HR>=th)items.push({t:`투타겸업 시즌 ${th}홈런!`,k:'mile'})})}
  if(m===LM&&lv==='kbo'&&RT===MONTHS.length)items.push({t:`정규시즌 144경기 종료${LM===11?' · 우천 순연 경기가 쌓여 11월까지 이어졌다':LM===10?' · 잔여 경기 일정 소화':''}`,k:'note'});
  out.push({m,items,cum:(P?!cum.outs:!cum.AB)?null:P?`${cum.W}승 ${cum.L}패${cum.SV?` ${cum.SV}세이브`:''}${cum.HLD?` ${cum.HLD}홀드`:''} · 평균자책점 ${ip?(cum.ER*27/ip).toFixed(2):'-.--'} · 탈삼진 ${cum.SO}`
   :`타율 ${cum.AB?f3(cum.H/cum.AB):'.000'} · ${cum.HR}홈런 · ${cum.RBI}타점 · ${cum.SB}도루`,cum2:s2&&cum2.AB?`타격 · 타율 ${f3(cum2.H/cum2.AB)} · ${cum2.HR}홈런 · ${cum2.RBI}타점`:null,
   cs:P?{W:cum.W||0,L:cum.L||0,SV:cum.SV||0,HLD:cum.HLD||0}:{avg:cum.AB?cum.H/cum.AB:0,HR:cum.HR||0,H:cum.H||0,SB:cum.SB||0},cs2:s2?{avg:cum2.AB?cum2.H/cum2.AB:0,HR:cum2.HR,H:cum2.H}:null,P})});
 if(!out.length)out.push({m:MONTHS[RF]||3,items:[],cum:null});const last=out[out.length-1].cum;[].forEach(m=>{const it=yd.notes.map(x=>x.match(/^(\d+)월 · (.*)$/)).filter(mm=>mm&&+mm[1]===m).map(mm=>({t:mm[2],k:'note'}));if(it.length)out.push({m,items:it,cum:last})});
 return {id:uid(),type:'ticker',who:'news',speaker:yd.team,title:`${yd.year} 시즌`,data:{months:out,label:yd.label,team:yd.team},choices:[{label:'확인'}]}}

// ================= 재활 =================
function surgeryFor(name,P){if(/토미존/.test(name))return {tj:true,wk:ri(50,60),lost:{fb:3,brk:1,ctrl:2}};
 if(/회전근개/.test(name))return {wk:ri(40,52),lost:{fb:3,wt:2,sta:1}};if(/십자인대/.test(name))return {wk:ri(36,48),lost:{spd:4,rng:2}};
 return {wk:ri(28,40),lost:P?{sta:2,fb:1}:{spd:4,pow:1}}}
function doSurgery(n,name,month){const p=n.p,P=p.type==='P',s=surgeryFor(name,P),mi=+String(month).replace('월','');
 const elapsed=Math.max(0,(mi-3.7)*4.3),remain=Math.max(0,26-elapsed),next=Math.max(0,s.wk-remain-26);
 const lost={};for(const k in s.lost){if(p.r[k]===undefined)continue;const d=Math.min(s.lost[k],p.r[k]-1);p.r[k]-=d;lost[k]=d}
 const retM=next<=0?3:clamp(Math.round(3.7+next/4.3),4,9);
 n.rehab={name,lost,tj:!!s.tj,year:n.year+1,retM,wk:s.wk};
 if(next>0)n.injNext={mult:clamp(1-next/26,.03,.95),note:`${name.replace(/ \(.*\)/,'')} 수술 재활 · ${retM>=9?'시즌 막판':retM+'월'} 복귀 목표`};
 n.flags.surgYear=n.year;n.flags.injCount=(n.flags.injCount||0)+1;(n.flags.injYears=n.flags.injYears||[]).push(n.year);news(n,`${name} 수술`);
 return {thisMult:clamp(elapsed/26,.03,.95),wk:s.wk,retM,lost}}
function lostText(lost,sign){return Object.keys(lost).filter(k=>lost[k]).map(k=>`${LABEL[k]} ${sign}${lost[k]}`).join(', ')}
function rehabEvent(n){const r=n.rehab;n.rehab=null;const p=n.p,age=n.age;
 const pg=clamp(.24+(age<=24?.1:0)+(p.r.clutch-60)*.003,.1,.45),pb=clamp(.14+Math.max(0,age-29)*.025,.08,.45),x=Math.random();
 const back=`${r.retM<=3?'개막전':r.retM>=9?'시즌 막판':r.retM+'월'} 복귀 예정`;let title,txt,fx=[];
 if(x<pg){title='재활 대성공';for(const k in r.lost){p.r[k]=clamp(p.r[k]+r.lost[k],1,100)}
  const bk=r.tj?'fb':p.type==='P'?'sta':'pow',b=ri(2,4);p.r[bk]=clamp(p.r[bk]+b,1,100);const tot={...r.lost};tot[bk]=(tot[bk]||0)+b;fx.push(lostText(tot,'+'));
  txt=r.tj?`재활 기간 동안 하체와 코어를 처음부터 다시 만들었다. 불펜 피칭에서 스피드건 숫자가 수술 전보다 높게 찍힌다.\n트레이너: "오히려 더 좋아졌는데요?"`:`재활하면서 몸을 완전히 새로 만들었다. 수술 전보다 몸이 가볍다.`}
 else if(x<1-pb){title='재활 순조';for(const k in r.lost)p.r[k]=clamp(p.r[k]+r.lost[k],1,100);fx.push(lostText(r.lost,'+'));
  txt=`${r.wk}주에 걸친 긴 재활이 계획대로 흘러갔다. 수술 전 감각을 거의 되찾았다.`}
 else{title='재활 난항';const half={};for(const k in r.lost){half[k]=Math.floor(r.lost[k]/2);p.r[k]=clamp(p.r[k]+half[k],1,100)}p.r.clutch=clamp(p.r.clutch-1,1,100);
  const t=lostText(half,'+');if(t)fx.push(t);fx.push('클러치 -1');txt=`통증이 쉽게 가시지 않는다. 몸은 돌아왔지만 예전 같은 느낌은 아니다.\n"시간이 더 필요할지도 모릅니다." 의료진의 말이 무겁다.`}
 return notice(`${title} · ${r.name.replace(/ \(.*\)/,'')}`,`${txt}\n\n${back}${fx.length?`\n능력치 변화: ${fx.join(', ')}`:''}`,'front','구단 의무팀')}
ACT.injSurg=(n,a)=>{const s=doSurgery(n,a.name,a.month);n.flags.injWin={year:n.year,a:+String(a.month).replace('월',''),b:13};n.mods.inj={mult:s.thisMult,note:`${a.month} · ${a.name} · 수술대에 올랐다`,name:a.name};
 return `수술은 잘 끝났다. 이제 길고 지루한 재활의 시간이다.\n예상 재활 기간 ${s.wk}주 · ${s.retM<=3?'다음 시즌 개막 복귀 목표':`다음 시즌 ${s.retM>=9?'막판':s.retM+'월'} 복귀 목표`}\n수술 직후 능력치: ${lostText(s.lost,'-')}\n재활 결과에 따라 능력치는 회복되거나, 오히려 오를 수도 있다.`};
const SPOT=['ksmvp','roy','title','gg','mvp','mlbroy','ss','mlbmvp','cy','mlbgg','npbmvp','b9','ntitle'];

// ================= 부상 =================
// 연간 부상자 명단(IL)급 부상 확률: 타자 약 18%, 투수 약 25% 기준 + 나이·체력·선발 부담 가중
function injuryRate(n){const p=n.p,P=p.type==='P';let r=P?.25:.18;
 if(n.age>27)r+=(n.age-27)*.015;if(n.age>=33)r+=.05;if(n.age>=37)r+=.07;
 if(p.r.sta<50)r+=.05;r+=clamp((55-(p.r.wt||55))*.0015,-.04,.03);if(P&&p.pos==='SP')r+=.04;if(roidOn(n))r+=.15;{const b=n.flags.lifeBuff;if(b&&n.year>=b.a&&n.year<=b.b)r-=.04}if(n.shop&&n.shop.guardY===n.year)r-=.04;if(n.flags.injCount)r+=Math.min(.08,n.flags.injCount*.02);if(isPro(n.phase))r+=clamp((5-moOf(n))*.025,-.03,.1);if(n.flags.restYr===n.year)r-=.07;return clamp(r,.05,.75)}
function injuryEvent(n){
 if(!chance(injuryRate(n)))return null;const p=n.p,P=p.type==='P',age=n.age;
 const sevR=Math.random(),sevP=.05+Math.max(0,age-29)*.008;
 const sev=sevR<sevP?'severe':sevR<sevP+.22?'mod':'minor';
 const month=chance(.25)?'2월':pick(['4월','5월','6월','7월','8월']);
 const odd=age>=32&&chance(.25+(age-32)*.04);
 const T={minor:P?['오른쪽 옆구리 근육 미세 손상','손가락 물집','허리 근육 뭉침','햄스트링 경미한 염좌']:['햄스트링 경미한 염좌','손목 타박상','옆구리 근육 미세 손상','발목 염좌'],
  mod:P?['어깨 염증','팔꿈치 굴곡근 염좌','내전근 부분 파열']:['햄스트링 부분 파열','손목 유구골 골절','종아리 근육 파열'],
  severe:P?['팔꿈치 내측측부인대 파열 (토미존 수술)','어깨 회전근개 파열']:['무릎 전방십자인대 파열','아킬레스건 부분 파열']}[sev];
 const ODD=['샤워하다 미끄러져 발목 염좌','아이를 번쩍 안아 올리다 허리 삐끗','재채기를 크게 하다가 옆구리 근육 파열','더그아웃 계단을 헛디뎌 무릎 타박','가방을 들다 어깨 담'];
 const name=odd&&sev!=='severe'?pick(ODD):pick(T);
 const W={minor:[3,5],mod:[7,10],severe:[22,40]}[sev];const wk=ri(W[0],W[1]);
 const lose=x=>clamp(x/26,.04,.95);// 시즌 약 26주
 const full={mult:1-lose(wk),note:`${month} · ${name} · ${wk}주 이탈 후 복귀`};
 const ch=sev==='severe'?[{label:'수술받는다',sub:'올 시즌은 사실상 끝 · 재활 결과에 따라 능력치 회복 또는 상승',act:'injSurg',arg:{name,month}}]:[{label:'충분히 재활한다',sub:`${wk}주 결장 · 재발 걱정 없이 돌아온다`,act:'injFull',arg:{full,sev,name,wk}}];
 if(sev!=='severe')ch.push({label:'조기 복귀한다',sub:`${Math.ceil(wk/2)}주 만에 복귀 · 재발 위험`,act:'injRush',arg:{sev,name,wk,month}});
 else ch.push({label:'수술 대신 재활로 버틴다',sub:'결장 기간은 줄지만 재발하면 더 길어진다',act:'injRush',arg:{sev,name,wk,month}});
 if(age>=35)ch.push({label:'이참에 은퇴를 고려한다',sub:'재활 후 복귀해 올 시즌을 마지막으로 뛴다 (은퇴 투어)',act:'injFarewell',arg:{full,name}});
 const txt=odd&&sev!=='severe'?`${month}, 야구장 밖에서 어이없는 일이 벌어졌다. ${name}.\n"나이 들면 이런 데서 다친다니까…" 트레이너가 한숨을 쉰다.`:
  `${month==='2월'?'2월 스프링캠프, 훈련 도중':`${month}, ${P?'투구 도중':'주루 도중'}`} 몸에서 이상한 소리가 났다. 정밀검진 결과는 ${name}.\n${sev==='severe'?'의료진: "시즌 대부분을 날릴 각오를 하셔야 합니다."':sev==='mod'?'의료진: "한두 달은 쉬어야 합니다."':'의료진: "큰 부상은 아닙니다. 다만 무리하면 덧날 수 있어요."'}`;
 return Object.assign(ev('front','구단 의무팀',sev==='severe'?'시즌 아웃급 부상':'부상 발생',txt+(age>=37?'\n\n몸이 회복되는 속도가 예전 같지 않다. 문득 끝이 머지않았다는 생각이 든다.':''),ch),{injMonth:month,injName:name,injSev:sev,injOdd:odd&&sev!=='severe'})}
function injWinOf(note){const m=(String(note).match(/^(\d+)월/)||[])[1],w=(String(note).match(/(\d+)주/g)||[]).pop();if(!m)return null;const a=+m;return {a,b:a+(w?parseInt(w)/4.3:1)}}
function injApply(n,inj,sev,name){n.mods.inj=inj;{const w=injWinOf(inj.note);if(w)n.flags.injWin={year:n.year,...w}}n.flags.injCount=(n.flags.injCount||0)+1;(n.flags.injYears=n.flags.injYears||[]).push(n.year);news(n,name);
 if(sev==='severe'){const p=n.p;if(p.type==='P'){p.r.fb=clamp(p.r.fb-2,1,100);p.r.brk=clamp(p.r.brk-1,1,100)}else{p.r.spd=clamp(p.r.spd-3,1,100);p.r.rng=clamp(p.r.rng-1,1,100)}
  if(inj.mult<.4)n.injNext={mult:.85,note:'지난 시즌 수술 여파로 시즌 초반 컨디션 조절'}}}
ACT.grabChance=(n,a)=>{n.mods.shareAdj=(n.mods.shareAdj||0)+(a?.35:.15);n.mods.chance=a?2:1;if(!a)n.p.r.clutch=clamp(n.p.r.clutch+1,1,100);
 return a?'"감사합니다. 실망시키지 않겠습니다." 올 시즌, 1군에서 꾸준히 뛴다.':'조급해하지 않기로 했다. 그래도 1군 기회는 지난해보다 많아질 것이다.'};
ACT.roleTake=(n,k)=>{n.role={kind:k,team:n.team,since:n.year};n.legacyBonus+=k==='captain'?1.5:.5;n.p.r.clutch=clamp(n.p.r.clutch+1,1,100);news(n,`${teamLabel(n)} ${roleName(n,k)} 선임`);
 return k==='captain'?`${teamLabel(n)}의 주장 완장을 찼다.\n이제 더그아웃의 목소리이자 미디어데이의 얼굴이다. (클러치 +1)`:`${roleName(n,k)}을 맡았다.\n후배들이 먼저 다가와 인사한다. (클러치 +1)`};
ACT.roleDrop=(n,k)=>{const P=n.p.type==='P',key=P?'ctrl':'eye';n.role=null;n.p.r[key]=clamp(n.p.r[key]+2,1,100);n.p.r.clutch=clamp(n.p.r.clutch+2,1,100);news(n,`${roleName(n,k)} 사임`);
 return `"이제 제 야구에만 집중하겠습니다." 완장을 내려놓았다.\n어깨가 한결 가볍다. (${LABEL[key]} +2, 클러치 +2)`};
ACT.roleKeep=(n,k)=>{n.p.r.clutch=clamp(n.p.r.clutch+1,1,100);n.legacyBonus+=.3;return '"제가 흔들리면 팀이 흔들립니다. 끝까지 맡겠습니다."\n감독이 말없이 어깨를 두드렸다. (클러치 +1)'};
ACT.twoPick=(n,k)=>{const r=_twoPick0(n,k);if(n.flags.srDefer){delete n.flags.srDefer;const sr=superRookieEvent(n);if(sr)n.queue.unshift(sr)}return r};
const _twoPick0=(n,k)=>{const p=n.p;
 if(k==='TW'){n.flags.twTrial=n.year+1;const oP=ovr(p),oH=ovr(hView(p)),low=Math.max(oP,oH)<58;n.mods.shareAdj=(n.mods.shareAdj||0)-(low?.45:.15);n.flags.twYears=(n.flags.twYears||0)+1;
  return low?'"그 실력으로는 1군에 둘 수 없다. 퓨처스에서 둘 다 증명해라."\n2군 구장에서 불펜 피칭과 배팅 훈련을 하루에 다 소화하는 강행군이 이어진다. (퓨처스 위주 출전)':'"한 시즌만 지켜보마. 결과로 증명해라."\n불펜 피칭과 배팅 훈련을 하루에 다 소화하는 강행군이 시작됐다. (출전 기회 감소)'}
 if(k==='H'){const t=p.two;p.type='H';p.r=t.r;p.arch=t.arch;p.pos=t.pos;p.pitches=[];delete p.two;news(n,'투타겸업 마감 · 타자 전념');keysOf(p).forEach(x=>p.r[x]=clamp(p.r[x]+2,1,100));p.r.clutch=clamp(p.r.clutch+1,1,100);
  return `글러브를 내려놓고 배트를 잡았다. 이제 타자 ${n.p.name}이다.\n(포지션 ${POS[p.pos]} · 한 가지에 집중하니 전 능력치 +2)`}
 delete p.two;news(n,'투타겸업 마감 · 투수 전념');keysOf(p).forEach(x=>p.r[x]=clamp(p.r[x]+2,1,100));return `배트를 내려놓았다. 이제 마운드가 내 자리다.\n(${POS[p.pos]} · 한 가지에 집중하니 전 능력치 +2)`};
ACT.injFull=(n,a)=>{injApply(n,a.full,a.sev,a.name);return `서두르지 않기로 했다. ${a.wk}주 동안 재활에 전념한다.${a.sev==='severe'?'\n수술 여파로 능력치가 소폭 떨어졌다.':''}`};
ACT.injRush=(n,a)=>{const re=chance(a.sev==='severe'?.45:.35);
 if(!re){const wk=Math.ceil(a.wk/2);injApply(n,{mult:1-clamp(wk/26,.03,.9),note:`${a.month} · ${a.name} · ${wk}주 만에 조기 복귀`},a.sev==='mod'?'mod':'minor',a.name);return `${Math.ceil(a.wk/2)}주 만에 그라운드로 돌아왔다. 다행히 몸이 버텨줬다.`}
 const wk=Math.round(a.wk*1.6);const p=n.p,k=p.type==='P'?'sta':'spd';p.r[k]=clamp(p.r[k]-2,1,100);
 injApply(n,{mult:1-clamp(wk/26,.05,.95),note:`${a.month} · ${a.name} 조기 복귀 후 재발 · 총 ${wk}주 이탈`},a.sev,a.name+' 재발');
 return `조기 복귀 3경기 만에 같은 부위가 다시 탈이 났다. 재발이다.\n총 ${wk}주 이탈, ${LABEL[k]} -2`};
ACT.injFarewell=(n,a)=>{injApply(n,a.full,'minor',a.name);n.flags.farewell=n.year;fwPurge(n);news(n,`${n.year} 시즌 후 은퇴 예고`);
 return `재활실 천장을 보며 결심했다.\n"올 시즌을 끝으로 은퇴하겠습니다." 구단은 남은 시즌 은퇴 투어를 준비하겠다고 발표했다.`};
function veteranEvent(n){
 return ev('family','가족','몸이 보내는 신호',`${n.age}세. 아침에 일어나면 온몸이 뻐근하고, 회복에 걸리는 시간이 해마다 길어진다.\n가족이 조심스럽게 묻는다. "내년에도 할 거야?"`,[
  {label:'내년을 마지막 시즌으로 하겠다',sub:'은퇴 예고 · 구단이 은퇴 투어를 준비한다',act:'farewellNext'},
  {label:'아직 할 수 있다',sub:'몸이 허락하는 한 계속 뛴다',act:'fx',arg:{r:{clutch:1},text:'"한 해만 더." 새벽 재활 루틴을 30분 늘렸다.'}}])}
ACT.farewellNext=(n)=>{n.flags.farewell=n.year+1;fwPurge(n);news(n,`${n.year+1} 시즌 후 은퇴 예고`);
 return `"${n.year+1} 시즌을 끝으로 유니폼을 벗겠습니다."\n구단은 내년 시즌 리그 모든 구장에서 은퇴 투어를 열겠다고 발표했다.`};

// ================= 인터뷰 =================
function interviewEvent(n,kind,x){
 if(kind==='medal')return medalInterview(n,x);
 x=x||{};const p=n.p,P=p.type==='P',lv=n.yd&&n.yd.level;let ch,title,qs,B=IVB[kind]||IVB.year;
 const V=ivVars(n,{team:x.team,V:{x:kind==='draft'?(x.round>10?'':`${x.round}라운드 ${x.slot}순위`):(x.name||''),yr:String(n.year)}});
 if(kind==='draft'){const r1=x.round===1;ch=r1?'스포츠 중계 방송 · 드래프트 현장':`${V.tm} 공식 유튜브 채널`;title=r1?'1라운드 지명 소감':'구단 채널 입단 인터뷰';qs=(r1?IVB.draftHi:IVB.draftLo).q}
 else if(kind==='champ'){ch='우승 세리머니 현장 인터뷰';title=lv==='mlb'?'월드시리즈 우승 인터뷰':lv==='npb'?'재팬시리즈 우승 인터뷰':'한국시리즈 우승 인터뷰';qs=B.q}
 else if(kind==='mvp'){ch='시상식 무대 인터뷰';title='MVP 수상 소감';qs=B.q}
 else if(kind==='gg'){ch=lv==='mlb'?'골드글러브 시상식 인터뷰':lv==='npb'?'NPB 시상식 인터뷰':'골든글러브 시상식 인터뷰';title=`${x.name||'골든글러브'} 수상 소감`;qs=B.q}
 else if(kind==='dynasty'){ch='우승 세리머니 현장 인터뷰';title=`${x.name} 우승 인터뷰`;qs=B.q}
 else if(kind==='mvp2'){ch='시상식 무대 인터뷰';title=`${x.name} MVP 수상 소감`;qs=B.q}
 else{kind='year';ch='스포츠 매거진 시즌 결산 인터뷰';title=`${n.year} 시즌 결산 인터뷰`;qs=B.q}
 const q=ivQ(n,qs,V),ans=['humble','bold','fan'].map(st=>[st,ivQ(n,B[st],V)]);
 const sit=kind==='draft'?'hs':careerHigh(n)?'high':null;
 return {id:uid(),type:'interview',who:'media',speaker:ch,title,text:q,data:{kind,channel:ch},choices:shuffle(ans).map(([st,t])=>({label:`"${t}"`,sub:IV_SUB[st],act:'ivAnswer',arg:{kind,style:st,quote:t,channel:ch,title,sit,team:x.team}}))}}
ACT.ivAnswer=(n,a)=>{
 const p=n.p,nm=p.name,b=p.r.clutch,fx=[];
 if(a.style==='humble'){n.mods.shareAdj=(n.mods.shareAdj||0)+.03;n.legacyBonus+=.3;p.r.clutch=clamp(b+1,1,100);fx.push('감독 신뢰 상승')}
 else if(a.style==='bold'){n.popularity+=1;p.r.clutch=clamp(b+1,1,100);fx.push('인기 +1');if(a.kind==='goal'){n.goal={year:n.year+1};fx.push('공약은 내년 시즌 결산 때 평가된다')}if(a.kind==='media'){n.goal={year:n.year,team:true};fx.push('우승 공약은 시즌 결산 때 평가된다')}}
 else if(a.style==='mil'){n.popularity=Math.max(0,n.popularity-1);p.r.clutch=clamp(b-2,1,100);n.legacyBonus-=1;n.legPen=(n.legPen||0)+1;fx.push('인기 -1','커리어 점수 -1');n.flags.milGaffe=n.year;news(n,'메달 인터뷰 "군면제" 발언 논란')}
 else{p.r.clutch=clamp(b+2,1,100)}
 const K={draft:['1라운더 클래스 다르다','하위 라운드 신화 한번 써보자','첫 인터뷰부터 떡잎이 보인다'],champ:['우승 인터뷰 보면서 같이 울었다','이 장면 평생 못 잊음'],mvp:['MVP 소감까지 MVP','시상식 클립 벌써 100만 뷰'],gg:['골글 소감 듣고 더 좋아짐','장갑만큼 빛나는 인터뷰'],media:['미디어데이 최고의 입담','주장 포스 미쳤다','이 인터뷰 보고 시즌권 끊음'],goal:['내년 시즌이 벌써 기다려진다','이 인터뷰 캡처해둔다'],medal:['태극마크 단 모습 멋있었다','시상대 장면 보고 소름 돋음'],year:['결산 인터뷰까지 완벽한 시즌','이 인터뷰 보고 내년 시즌권 예약'],dynasty:['왕조 인터뷰 클래스 보소','이 팀 진짜 왕조다','연속 우승 인터뷰 소장각'],mvp2:['연속 MVP 소감도 클래스가 다르다','이제 MVP는 그냥 이 선수 거']}[a.kind]||[];
 const R={humble:{g:['인성까지 완벽하네','이런 선수가 잘돼야 함','겸손한 거 봐 ㅠㅠ',`동료 챙기는 ${nm}, 리더감이다`,'말 한마디로 팬 됐습니다','모범 답안 그 자체','이래서 동료들이 다 좋아하는구나'],b:['너무 교과서적인 답변 ㅋㅋ','미디어 트레이닝 받은 티 난다']},
  bold:{g:['패기 미쳤다ㅋㅋ 이런 선수 좋아함','슈퍼스타 마인드 인정',`${teamLabel(n)} 팬들 심장 뛴다`,'말한 거 지켜라 진짜. 믿는다'],b:['건방지다 벌써부터','캡처해둠. 내년에 보자','입만 살면 곤란한데…','동료들은 이 인터뷰 보고 무슨 생각할까']},
  mil:{g:['솔직하긴 하네ㅋㅋ','다들 속으로는 같은 생각 아님?'],b:['국가대표를 군면제 수단으로 생각하냐','태극마크 달고 할 소리냐','솔직한 건 좋은데 선 넘었다','병역 혜택 폐지 청원 간다','금메달 반납해라','군대 간 동기들은 무슨 생각할까','기사 제목: "군면제가 목표였다"… 역대급 망언']},
  luck:{g:['솔직해서 좋다','운도 실력이다','실감 안 나는 표정 귀엽네ㅋㅋ','운이라기엔 너무 잘했는데?'],b:['너무 겸손한 거 아님?','자신감 좀 가져도 되는데…']},
  fan:{g:['팬서비스 미쳤다 ㅠㅠ','이런 선수 덕분에 야구장 간다',`${nm} 사인 받으러 갑니다`,'낭만 그 자체','팬 마음을 아는 선수',`#${p.no} 유니폼 지금 주문함`],b:['멘트는 좋은데 실력으로도 보여줘','팬서비스만 하지 말고 성적도 ㅋㅋ']}}[a.style];
 const users=['야구는인생','직관러_','9회말역전','외야석고정','우승가즈아','덕아웃토크','새벽야구','응원단장','치맥직관','그린라이트','스코어북','원정러'];
 const ng=a.style==='mil'?1:a.style==='bold'?2:3,nb=a.style==='mil'?4:a.style==='bold'?2:1;
 const dia=dialectComments(n,a.style==='mil'?['B']:a.style==='bold'?[pick(['G','B'])]:['G']);
 const cs=shuffle([...shuffle(R.g).slice(0,ng),...shuffle(R.b).slice(0,nb),...shuffle(K).slice(0,1)].map(t=>({t,good:!R.b.includes(t)})).concat(dia)).map(x=>({u:'@'+pick(users)+ri(1,99),t:x.t,like:ri(10,3000),good:x.good}));
 const V=Object.assign(ivVars(n,{team:a.team}),{q:shortQ(a.quote)});n.lastIv={year:n.year,style:a.style,kind:a.kind,q:V.q};
 const link=ivReact(a.style,2,V),sc=a.sit?sitComments(a.sit,1,V):[];cs.unshift(link[0]);if(link[1])cs.splice(2,0,link[1]);sc.forEach(c=>cs.splice(ri(3,cs.length),0,c));
 return {id:uid(),type:'snsfeed',who:'media',speaker:a.channel,title:'인터뷰 반응',data:{cs:labelCh(cs.filter(Boolean)),quote:a.quote,qtitle:a.title,d:p.r.clutch-b,before:b,after:p.r.clutch,fx},choices:[{label:'확인'}]}};

function medalInterview(n,x){
 const mt=x.medal==='금'?(x.k&&x.k!=='ag'&&x.k!=='oly'?'우승':'금메달'):`${x.medal}메달`;const V=ivVars(n,{V:{x:x.name,mt}}),B=IVB.medal;
 const ans=[['humble',ivQ(n,B.humble,V)],['bold',ivQ(n,B.bold,V)],['luck',ivQ(n,B.luck,V)]];
 if(x.mil)ans.push(['mil',ivQ(n,B.mil,V)]);
 const SUB={humble:'국민 덕분이다 · 감독 신뢰 상승',bold:'대한민국 야구 최고 · 인기 상승',luck:'운이 좋았다 · 클러치 상승',mil:'솔직한 속마음… 후폭풍을 각오해야 할지도'};
 const ch='방송사 메달리스트 공동 인터뷰',title=`${x.name} ${mt==='우승'?'우승':'메달'} 인터뷰`;
 return {id:uid(),type:'interview',who:'media',speaker:ch,title,text:ivQ(n,B.q,V),data:{kind:'medal',channel:ch},
  choices:shuffle(ans).map(([st,t])=>({label:`"${t}"`,sub:SUB[st],act:'ivAnswer',arg:{kind:'medal',style:st,quote:t,channel:ch,title,sit:'intl'}}))}}

// ================= 시즌 종료 SNS =================
// 시즌 평가: 표본(타석/이닝)과 비율 기록을 함께 본다. -1 = 출전 기회 부족
function seasonPerf(n){const st=n.yd&&n.yd.stats;if(!st||!st.G)return null;const lv=n.yd.level,pro=isPro(lv);
 if(st.type==='H'){const pa=st.PA,o=rates(st.H0!=null?Object.assign({},st,{H:st.H0}):st).ops;if(pa<(pro?120:40))return -1; // 평가는 보정 전 기록 기준
  if(pro)return o>=.880&&pa>=300?2:(st.war>=4?2:o<.660?0:1);return o>=.950?2:o<.700?0:1}
 const ip=st.outs/3,e=st.outs?st.ER*27/st.outs:9,sp=n.p.pos==='SP';if(ip<(pro?(sp?40:20):12))return -1;
 if(pro)return (e<=3.30&&ip>=(sp?120:45))||st.SV>=30||st.war>=4?2:e>=5.2?0:1;return e<=2.8?2:e>=5?0:1}
function snsEvent(n){
 const adv=pick([['고교 시절 선배','"웬만하면 댓글은 보지 마라. 득 될 거 하나 없다."'],['프로 10년 차 선배','"잘한 날만 댓글 봐라. 못한 날은 폰 뒤집어 놔."'],['룸메이트 선배','"댓글은 칭찬 10개보다 욕 1개가 오래 남는다."'],['은퇴한 레전드 선배','"팬들 마음은 고마운 거다. 근데 휘둘리면 끝이야."']]);
 return ev('media','SNS 알림',`${n.year} 시즌 종료 · 팬 반응`,`시즌이 끝나자 휴대폰 알림이 멈추질 않는다. 내 이름 검색 결과가 쏟아지고 있다.\n\n${adv[0]}: ${adv[1]}`,[
  {label:'댓글을 본다',sub:'팬들의 진짜 목소리를 확인한다',act:'snsRead'},{label:'안 본다',sub:'휴대폰을 내려놓고 내 야구에 집중한다',act:'snsSkip'}])}
// ================= 사투리 댓글 =================
const DIALECT={
 gs:{G:['{nm} 니 진짜 미칫나ㅋㅋ 억수로 잘하네','올해 {nm} 아이었으면 우짤뻔했노','마! 이기 야구다!!','{nm} 니는 절대 딴 데 가지 마래이','직관 갔다가 목 다 쉬었다 아이가','와 {nm} 쎄리 치는 거 봤나? 고마 쥑이네','우리 아들내미가 {nm} 유니폼 사돌라 카더라'],
  B:['니 머하노 진짜…','마! 정신 차리라!!','이래 할끼면 2군 가가 쉬다 온나','보는 내가 다 속 터진다 아이가','돈 받고 이기 뭐꼬','아이고 마 고마해라 고마','니 땜에 술만 늘었다 아이가'],
  S:['괜찮다 마, 내년에 잘하믄 된다','힘내래이 {nm}, 우리가 있다 아이가','욕하는 아들 신경 쓰지 마래이']},
 jl:{G:['{nm} 겁나 잘해부네잉~','워메 올해 미쳐부렀어야','{nm} 땜시 야구 볼 맛 나부러','거시기, 이 선수 진짜 물건이여','징하게 잘한다잉','오메 홈런 친 거 봤당가? 소름 돋아부렀어'],
  B:['아따 뭐하는겨 시방','겁나 답답해 죽겄네잉','이라고 할 거믄 쉬어부러','워메 속 터져불겄어','징하다 징해… 나쁜 쪽으로'],
  S:['괜찮어~ 내년엔 잘할 거여','기죽지 말어잉, 응원할랑께','욕허는 사람들 신경 쓰지 말랑께']},
 cc:{G:['{nm} 잘하네유~ 겁나 잘하쥬','올해 진짜 대박이었슈','이 선수 없었으면 어쩔 뻔했대유','천천히 해두 다 해내는구먼유','{nm} 나오면 마음이 편해유','이 정도면 우리 팀 보물이쥬'],
  B:['뭐 하는 겨유 대체…','이래서야 되겄슈?','답답해서 속 터지겄네유','내년엔 좀 잘해유 제발','보다가 그냥 채널 돌렸슈'],
  S:['괜찮아유, 내년에 잘하면 되쥬','힘내유~ 우리가 기다릴게유','급할 거 없슈. 천천히 올라오면 돼유']}};
const TIGERS_DIA={G:['{nm} 땜시 살어야~','올해는 {nm} 땜시 살았당께','이것이 바로 타이거즈 정신이여!','타이거즈 정신 살아있당께, {nm} 고맙다잉','{nm} 땜시 챔필 가는 맛이 나부러','역시 타이거즈엔 {nm} 같은 선수가 있어야 혀','{nm} 니가 진짜 타이거즈 정신이여'],
 B:['타이거즈 정신 어디다 팔아묵었냐','{nm} 땜시 살었는디 올해는 {nm} 땜시 죽겄어야','이라믄 타이거즈 정신이 울어부러','타이거즈 유니폼 입었으믄 정신 차려야제','작년엔 {nm} 땜시 살었는디 워메…'],
 S:['타이거즈 정신으로 다시 일어서랑께','내년엔 또 {nm} 땜시 살 거여, 믿어부러','타이거즈는 끝까지 안 포기혀, {nm} 힘내잉','우리는 {nm} 땜시 산당께, 기죽지 말어']};
const SCHOOL_DIA={경남고:'gs',부산고:'gs',마산용마고:'gs',물금고:'gs',경북고:'gs',대구고:'gs',광주일고:'jl',전주고:'jl',북일고:'cc',세광고:'cc',상원고:'gs',포항제철고:'gs',경주고:'gs',개성고:'gs',부경고:'gs',김해고:'gs',마산고:'gs',광주동성고:'jl',진흥고:'jl',군산상일고:'jl',화순고:'jl',효천고:'jl',대전고:'cc',공주고:'cc',청주고:'cc',동의대:'gs'};
function dialectOf(n){const t=n.phase==='kbo'?n.team:n.phase==='military'?n.team:null;
 if(t)return {lions:'gs',giants:'gs',dinos:'gs',tigers:'jl',eagles:'cc'}[t]||null;
 if(n.phase==='hs')return SCHOOL_DIA[n.school]||null;if(n.phase==='univ')return SCHOOL_DIA[n.univ]||null;return null}
function dialectComments(n,mix){const d=DIALECT[dialectOf(n)];if(!d)return [];const nm=n.p.name,f=t=>t.replace(/\{nm\}/g,nm);
 const pools={G:shuffle(d.G),B:shuffle(d.B),S:shuffle(d.S)};const out=mix.map(k=>({t:f(pools[k].pop()),good:k!=='B'}));
 const tg=(n.phase==='kbo'||n.phase==='military')&&n.team==='tigers';
 if(tg&&mix.length){const k=mix[0];out[0]={t:f(pick(TIGERS_DIA[k])),good:k!=='B'};if(mix.length>2)out[mix.length-1]={t:f(pick(TIGERS_DIA[mix[mix.length-1]].filter(x=>f(x)!==out[0].t))),good:mix[mix.length-1]!=='B'}}
 return out}
function snsComments(n,perf){
 const p=n.p,yd=n.yd,st=yd.stats,tm=yd.team,nm=p.name,P=st.type==='P',pro=isPro(yd.level),am=yd.level==='hs'||yd.level==='univ';
 const r=P?null:rates(st),era=P?eraStr(st):'',key=P?`${st.W}승 ERA ${era}`:`타율 ${f3(r.avg)} ${st.HR}홈런`;
 const pickN=(a,k)=>shuffle(a).slice(0,k);
 let G=[`${nm} 올해 미쳤다 진짜ㅋㅋㅋ`,`${tm}의 보물. 절대 트레이드 금지`,`국대 가자 ${nm}!!`,`이번 시즌 직관 갈 맛 났다. 고마워요 #${p.no}`,`유니폼 마킹 ${nm}로 바꿨습니다`,`${nm} 응원가 아직도 귀에서 맴돈다`,`이 선수 보려고 시즌권 끊었음`,`올해 우리 팀 최고의 수확은 ${nm}`,`엄마가 ${nm} 팬 됐어요ㅋㅋ`,`${nm} 나오는 날은 치킨 시켜놓고 봄`,`솔직히 리그 탑급 아님?`,`#${p.no} 영구결번 미리 예약합니다`,`작년이랑 완전 다른 선수가 됐네`];
 let B=[`2군 가서 정신 좀 차리고 와라`,`이럴 거면 왜 주전 줌?`,`${nm} 나올 때마다 채널 돌림`,`기대했는데 실망이 크다`,`작년 그 선수 어디 갔냐`,`응원가 부르다 목만 쉬었다`,`솔직히 유망주 거품이었던 듯`,`이 정도면 팬들한테 사과해야 함`,`${tm} 암흑기의 주역`,`경기 보다가 리모컨 던질 뻔`,`멘탈 관리 좀 하자… 표정부터 졌음`];
 const S=[`그래도 ${nm} 성실한 건 다 안다. 내년엔 터진다`,`못해도 응원함. 기죽지 마요`,`악플 다는 사람들 신경 쓰지 마세요!!`,`한 시즌으로 판단하지 말자. 아직 젊다`,`부상 없이 시즌 완주한 것만으로도 고생했어`,`내년 캠프에서 칼 갈고 오자 ${nm}`];
 const H=[`잘하는 건 인정하는데 세리머니 좀 과하던데`,`솔직히 운도 좀 따랐지`,`기록은 좋은데 중요할 때는 조용하더라`,`인터뷰 태도가 좀 별로던데`,`다른 팀 가서도 이렇게 할 수 있을까?`];
 const avg=r?r.avg:0,ops=r?r.ops:0,ip=P?st.outs/3:0,bb9=P&&ip?st.BB*9/ip:0,E=P&&st.outs?st.ER*27/st.outs:0;
 if(P){G.push('공 끝이 살아서 들어온다 진짜',`${nm} 올라오면 마음이 편함`);B.push('불 지르러 마운드 올라가냐',`${nm} 올라오면 일단 화장실 다녀옴`,'제구가 안 되니까 볼카운트가 늘 불리함');
  if(p.pos==='SP')G.push(`${nm} 선발인 날은 마음 편히 봄`);
  if(E<=3.0&&ip>=40)G.push(`ERA ${era} 이게 사람이냐`);if(st.W>=12)G.push(`${st.W}승 에이스 인정`);if(st.SO>=150)G.push(`${st.SO}탈삼진… 타자들 다 얼어붙었다`);
  if(E>=5&&ip>=30)B.push(`ERA ${era}… 방화범 인정`);if(bb9>=4.5&&ip>=30)B.push(`볼넷 ${st.BB}개는 너무하잖아`);if(st.L>=10)B.push(`${st.L}패… 나올 때마다 진다`);
  if(p.pos==='CL'){G.push(`9회에 ${nm} 나오면 퇴근 준비`);if(st.SV>=20)G.push(`${st.SV}세이브! 뒷문 잠금 완료`);B.push('블론 세이브 몇 개냐 진짜','9회만 되면 심장이 떨린다 (나쁜 의미로)')}
  if((p.pos==='SU'||p.pos==='RP')&&st.HLD>=15)G.push(`${st.HLD}홀드, 필승조의 심장`)}
 else{G.push('타석 들어오면 뭔가 해줄 것 같은 느낌');B.push('찬스만 오면 병살 장인','삼진 아니면 땅볼. 패턴이 보인다','초구에 방망이 나가는 거 좀 참자');
  if(avg>=.300)G.push(`타율 ${f3(avg)}, 3할 타자 인정`);if(ops>=.900)G.push(`OPS ${f3(ops)} 이게 사람이냐`);if(r.obp>=.390)G.push(`출루율 ${f3(r.obp)}… 눈야구 장인`);
  if(st.HR>=20)G.push(`${st.HR}홈런 치는 ${posLabel(p)} 실화?`);if(st.HR>=30)G.push(`${st.HR}홈런!! 홈런볼 잡으러 외야석 간다`);if(st.RBI>=90)G.push(`${st.RBI}타점, 찬스에 강한 해결사`);if(st.SB>=20)G.push(`도루 ${st.SB}개, 1루 나가면 2루는 그냥 자기 꺼`);
  if(avg<.240&&st.PA>=150)B.push(`타율 ${f3(avg)}… 이건 좀 아니지`);if(ops<.650&&st.PA>=200)B.push(`OPS ${f3(ops)}로 주전은 양심이…`);if(st.SO>=120)B.push(`${st.SO}삼진은 좀…`);
  if(p.arch==='slug'&&st.HR<8&&st.PA>=300)B.push(`거포라며 홈런 ${st.HR}개?`)}
 if(am){G.push(`${yd.team} 최대어 맞네`,'스카우트들 줄 서겠다',`이 선수 프로 가면 무조건 터진다`);B.push('이 정도면 프로는 힘들 듯','고교 때가 전성기인가…')}
 if(pro&&n.age<=21){G.push('신인이 이 정도면 미래가 밝다','10년 먹여 살릴 선수 나왔다');S.push('아직 어리잖아. 경험치 쌓는 중')}
 if(pro&&n.age>=33){G.push('나이는 숫자에 불과하다 진짜','아직 녹슬지 않았네. 레전드는 레전드');B.push('이제 은퇴 각인가…','에이징 커브 무섭다…')}
 if(pro&&perf===0&&n.contract)B.push('FA 계약 먹튀 소리 듣기 싫으면 내년엔 증명해라');
 if(pro&&perf===0)B.push('연봉 루팡 소리 듣기 싫으면 내년엔 잘해라');
 const ctx=[];
 yd.awards.forEach(a=>{if(a.k==='mvp'||a.k==='mlbmvp')ctx.push(`MVP ${nm}!! 올해는 당신의 해였다`);else if(a.k==='gg'||a.k==='mlbgg')ctx.push(`${a.name} 축하해요!! 받을 자격 충분`);else if(a.k==='title')ctx.push(`${a.name} 축하합니다 👏`.replace(' 👏',''));else if(a.k==='roy')ctx.push('신인왕 축하! 시작부터 범상치 않네');else if(a.k==='ring')ctx.push('우승 반지 축하해요 ㅠㅠ 올해 눈물 났다');else if(a.k==='intl')ctx.push(`${a.name}! 태극마크 달고 날아다녔다`);else if(a.k==='cy')ctx.push('사이영상이라니… 한국 야구 역사다')});
 if(yd.post&&!yd.post.champ)ctx.push(pick(['가을에 왜 그랬어…',`${yd.post.rounds[yd.post.rounds.length-1].name}에서 끝나다니 아쉽다`,'정규시즌만 잘하면 뭐하냐']));
 if(n.mil.status==='exempt'&&yd.awards.some(a=>a.k==='intl'||a.k==='intlmedal'))ctx.push('병역 특례 축하! 이제 마음껏 날아오르자');
 if(n.goal&&n.goal.year===yd.year&&n.goal.team)ctx.push(teamResult(n)===2?'미디어데이 우승 공약 지켰다!! 말하는 대로 됐다':pick(['미디어데이에서 우승한다며?ㅋㅋ','우승 공약 캡처 다시 올립니다…','말은 우승, 결과는…']));
 else if(n.goal&&n.goal.year===yd.year)ctx.push(perf===2?'작년 인터뷰 공약 지켰다! 말하는 대로 되는 남자':pick(['작년 그 패기 넘치던 인터뷰 어디 갔냐ㅋㅋ','입만 산 거 인정?','공약 캡처 다시 올립니다…']));
 if(yd.chance)ctx.push(perf===2?pick(['감독 안목 인정합니다',`${nm} 밀어준 감독 칭찬해`]):perf===1?'기회 받은 만큼은 했다':pick(['감독이 저렇게 밀어줬는데…','감독은 왜 계속 쓰는 거냐','기회 줄 때 잡았어야지']));
 if(n.flags.milGaffe&&n.flags.milGaffe===yd.year)ctx.push(pick(['"군면제가 목표" 인터뷰는 평생 박제다','실력은 인정하는데 그 인터뷰는 아니었다','메달 따고 망언한 선수 1위']));
 if(n.flags.farewell&&n.flags.farewell===yd.year)ctx.push(pick(['마지막 시즌까지 멋있었다. 고마웠어요',`#${p.no} 없는 내년이 상상이 안 된다`,'은퇴 투어 직관 다녀왔는데 펑펑 울었음']));
 if(yd.intlDrop&&yd.intlDrop.length)ctx.push(pick([`${yd.intlDrop[0]} 낙마 아쉽다… 몸부터 챙기자`,'대표팀보다 몸이 먼저다. 재활 잘하고 돌아와','부상만 아니었으면 태극마크 달았을 텐데 ㅠㅠ']));
 const dec=yd.declined||[],DEF=['거절도 선수 권리임. 그만들 해','몸 상태는 본인이 제일 잘 알겠지'];
 if(dec.length){G=G.filter(t=>!t.startsWith('국대 가자'));ctx.push(...pickN([`${dec[0]} 거절이 말이 되냐?`,'나라가 불렀는데 몸 사리기?','태극마크가 그렇게 우습냐','연봉만 챙기는 선수 인증','국대 거절한 거 평생 따라다닌다','팬들은 다 기억함. 국대 고사한 거'],2),pick(DEF))}
 const BENCH=[`1군에서 ${nm} 얼굴 보기 힘들었네`,'기회만 주면 할 수 있는 선수인데','감독은 왜 안 써주냐 진짜',`2군에서 칼 갈고 있는 거 맞지? ${nm}`,'내년엔 1군에서 자주 보자','몇 경기 안 나왔는데 평가는 이르다','퓨처스 중계로만 보는 중…','이대로 묻히기엔 아까운 선수'];
 const base=perf===-1?[...pickN(BENCH,4),...pickN(S,1)]:perf===2?[...pickN(G,4),...pickN(H,1)]:perf===1?[...pickN(G,2),...pickN(B,2),...pickN(S,1)]:[...pickN(B,4),...pickN(S,1)];
 const dia=perf===-1?dialectComments(n,['S']):dialectComments(n,perf===2?['G','G']:perf===1?['G','B']:['B','S']);
 const list=[...pickN(ctx,3),...dia.map(x=>x.t),...base].slice(0,7);
 const users=['야구는인생','직관러_','9회말역전','외야석고정','우승가즈아','불펜요정','덕아웃토크','홈런볼수집가','새벽야구','응원단장','야구보는고양이','치맥직관','삼진콜','그린라이트','파울볼러','만루의꿈','야알못탈출','스코어북','원정러','배트플립'];
 const pos=new Set([...G,...S,...DEF,...BENCH,...ctx.filter(t=>!/거절|몸 사리|우습|연봉만|따라다닌|기억함|왜 그랬|끝나다니|정규시즌만|결과는|우승한다며|캡처|입만|어디 갔냐|아직도 박제|망언|아니었다/.test(t))]);
 dia.forEach(x=>{if(x.good)pos.add(x.t)});
 const old=list.slice(0,6).map(t=>({u:'@'+pick(users)+ri(1,99),t,like:ri(3,1500),good:pos.has(t)}));
 return labelCh(shuffle(old.concat(seasonChComments(n,perf))))}
ACT.snsRead=(n)=>{const perf=seasonPerf(n);const cs=LC(n.league).comments.build(n,perf); // 리그별 커뮤니티 댓글 모듈
 const gl=n.goal&&n.goal.year===n.yd.year?(n.goal.team?(teamResult(n)===2?1:teamResult(n)===1?0:-1):(perf===2?1:-1)):0;if(n.goal&&n.goal.year===n.yd.year)n.goal=null;if(gl)n.goal=null;if(gl>0)n.popularity+=1;
 const d=(perf===-1?ri(-1,0):perf===2?ri(1,3):perf===1?ri(-2,1):-ri(2,4))-((n.yd.declined||[]).length?ri(1,2):0)+gl;const b=n.p.r.clutch;n.p.r.clutch=clamp(b+d,1,100);if(perf===2)n.popularity+=1;
 return {id:uid(),type:'snsfeed',who:'media',speaker:'SNS',title:'댓글 반응',data:{cs,d,before:b,after:n.p.r.clutch,perf},choices:[{label:'휴대폰을 내려놓는다'}]}};
ACT.snsSkip=(n)=>{const k=n.p.type==='P'?'ctrl':'eye',b=n.p.r[k];n.p.r[k]=clamp(b+1,1,100);
 return `휴대폰을 서랍에 넣었다. 머릿속이 조용해지니 공 하나에 더 집중된다.\n집중력 상승: ${LABEL[k]} ${dispR(b)} → ${dispR(n.p.r[k])}`};

function reportNext(n){if(levelKey(n)&&seasonPerf(n)!==null){const iv=yearEndInterview(n);if(iv)n.queue.push(iv);n.queue.push(snsEvent(n))}if(!levelKey(n)||(n.flags.farewell===n.year&&isPro(n.phase))){commitYear(n);n.stage='offs';n.queue=buildOff(n);if(!n.queue.length)finishYear(n)}else n.stage='camp'} // 은퇴 예고한 마지막 시즌은 캠프(스탯 훈련) 없이 바로 은퇴식
function campInfo(n){const p=n.p,keys=keysOf(p),a=ARCH[p.arch],cand=keys.filter(k=>k!==a.mis);const rec=cand.reduce((m,k)=>p.r[k]<p.r[m]?k:m,cand[0]);return {keys,rec,mis:a.mis,main:a.main}}
// 빅리그 한계 돌파: 빅리그에서는 내부 100(표시 90)을 넘는 성장분을 r.mx에 쌓는다(최대 +19 = 표시 99). 하락은 돌파분부터 깎인다.
function gainR(n,r,k,d){
 if(d>0&&n.phase==='mlb'&&r[k]+d>100){const o=r[k]+d-100,m=r.mx||(r.mx={}),b=m[k]||0;r[k]=100;m[k]=Math.min(19,b+o);
  if(m[k]>b&&!n.flags.lbHit){n.flags.lbHit=k;news(n,`${LABEL[k]} 한계 돌파 · 빅리그에서 한 단계 올라서다`)}return}
 if(d>0&&(n.phase==='npb'||(n.phase==='cpbl'&&n.p.type==='P'&&r===n.p.r))&&r[k]+d>100){const m=r.mx||(r.mx={}),b=m[k]||0,o=r[k]+d-100;r[k]=100;if(b<4){m[k]=Math.min(4,b+o);if(!n.flags.npbHit){n.flags.npbHit=k;news(n,n.phase==='cpbl'?`${LABEL[k]} 한계 돌파 · 대만 무대에서 한 단계 올라서다`:`${LABEL[k]} 한계 돌파 · 일본 무대에서 한 단계 올라서다`)}}return} // NPB: 표시 92까지 성장
 if(d<0&&r.mx&&r.mx[k]>0){const t=Math.min(r.mx[k],-d);r.mx[k]-=t;d+=t;}
 r[k]=clamp(r[k]+d,1,100)}
function lbIntro(n){const M=isM(n),W=n&&n.home==='NPB'?'일본':n&&n.home==='CPBL'?'대만':M?'마이너리그':'한국';return notice('빅리그의 훈련장',`스프링캠프 첫날 새벽 5시 반. 클럽하우스에는 이미 불이 켜져 있었다.\n초고속 카메라와 투구·타구 추적 장비가 동작 하나하나를 숫자로 쪼개 모니터에 띄운다. 바이오메카닉스 분석가, 영양사, 수면 코치까지, 선수 한 명에게 붙는 스태프만 여럿이다.\n더 놀라운 건 사람이었다. 이름만 대면 아는 베테랑이 루키보다 먼저 나와 티배팅을 치고 있었다. 누구도 대충 하지 않는다.\n트레이너가 웃으며 말했다. "${W}에서 끝이라고 생각했던 숫자? 여기선 거기서부터 시작이야."\n\n(빅리그 훈련 시스템 · ${W}에서 막혀 있던 능력치 한계가 열린다)`,'coach','전담 트레이너')}
function lbBreak(n){const k=n.flags.lbHit;return notice('한계를 넘어서다',`${LABEL[k]} 측정표를 받아 들고 한참을 들여다봤다.\n${isM(n)?'마이너리그에서는':'한국에서는'} 아무리 해도 꿈쩍 않던 숫자가 올라가 있었다. 매일 영상 분석, 매일 웨이트, 밤이면 숙소 지하 케이지.\n옆자리 동료들도 똑같이, 아니 더 지독하게 했다. 그 속에 있으니 나도 모르게 한 걸음 더 나아가 있었다.\n코치가 태블릿을 내밀며 웃었다. "봐, 벽은 원래 없었어. 여긴 그냥 수준이 다른 곳이야."\n\n(빅리그에서는 한국에서의 한계를 넘어 더 성장할 수 있다)`,'coach','전담 코치')}
function applyCamp(n,k,mult){
 const p=n.p,{rec,mis,main}=campInfo(n),before=effR(p.r,k);let g;
 const half=mult===.5;let bon=0;{if(k!==mis)bon=(k===rec?1:0)+(main.includes(k)?1:0);g=ri(3,6)+(half?0:bon);if(n.age>=29&&n.phase!=='mlb')g=Math.max(1,Math.round(g*(n.age>=33?.35:.55)));if(k===mis){const x=g*.5;g=Math.floor(x)+(chance(x%1)?1:0)}} // 약점 능력치: 훈련 효율 50%
 if(mult){const x=g*mult;g=Math.floor(x)+(chance(x%1)?1:0)}
 if(half&&bon)g+=chance(n.age>=29?.3:.6)?bon:0;
 g=amGain(n,p.r[k],g);if(g>0&&n.phase==='mlb'&&k!==mis)g+=1;gainR(n,p.r,k,g);if(k==='brk')p.pitches.forEach(x=>{if(!x.fast)x.lvl=clamp(x.lvl+g+2,1,100)});
 const cat=catsOf(p).find(c=>c.ks.includes(k));if(cat&&g>0)cat.ks.filter(x=>x!==k).forEach(x=>{const y=g*.32;gainR(n,p.r,x,amGain(n,p.r[x],Math.floor(y)+(chance(y%1)?1:0)))}); // 같은 대분류 세부 스탯 동반 상승
 const real=p.r[k]-before;
 return `겨우내 ${LABEL[k]} 훈련에 매달렸다.\n${LABEL[k]} ${dispR(before)} → ${dispR(effR(p.r,k))} (+${dispR(effR(p.r,k))-dispR(before)})`}
function campInfoH(n){const p=n.p;n.p=hView(p);try{return campInfo(n)}finally{n.p=p}}
function doCamp(n,k){if(k==='rest')return doRest(n);if(isPro(n.phase)){const s=n.flags.campStreak=(n.flags.campStreak||0)+1;moraleAdd(n,-Math.min(1,.25+.15*(s-1)),true)} // 쉬지 않고 훈련만 이어가면 사기(컨디션)가 점점 더 깎인다
 const p=n.p,two=!!p.two&&String(k).includes('|'),[pk,hk]=two?k.split('|'):[k,''];const before=clone(p.r),before2=p.two?clone(p.two.r):null;
 const ks=[...new Set(String(pk).split('+').filter(Boolean))],hs=String(hk||'').split('+').filter(Boolean);
 if(!two){if(ks.length>1)ks.forEach(x=>applyCamp(n,x,.5));else applyCamp(n,ks[0],0)}
 else{const m=ks.length&&hs.length?.7:.5;ks.forEach(x=>applyCamp(n,x,m));if(hs.length){n.p=hView(p);try{hs.forEach(x=>applyCamp(n,x,m))}finally{n.p=p}}}
 {const wg=((p.r.wt||0)-(before.wt||0))+(before2&&p.two?((p.two.r.wt||0)-(before2.wt||0)):0);if(wg>0)bulkUp(n,wg)}
 commitYear(n);n.stage='offs';
 const q=[{id:uid(),type:'camp',who:'coach',speaker:'비시즌 캠프',title:'캠프 결과',data:{key:ks[0],keys:ks,key2:hs[0]||null,keys2:hs,before,after:clone(p.r),before2,after2:p.two?clone(p.two.r):null},choices:[{label:'확인'}]}];
 const sp=growthSpurt(n);if(sp)q.push(sp);if(n.flags.lbHit&&!n.flags.lbShown){n.flags.lbShown=1;q.push(lbBreak(n))}
 n.queue=[...q,...buildOff(n)]}
// 체형 벌크업: 구속·파워와 무관하게 캠프 웨이트 훈련 누적치로만 슬림 → 표준 → 근육형 (외모의 [체형 고정]이 켜져 있으면 그대로)
const BULK_STEP=10;
function bulkUp(n,g){const p=n.p;p.look=p.look||{};const px=p.look.px=p.look.px||{};if(px.buildLock)return;
 const b=px.build!=null?px.build:1;if(b>=2)return;n.flags.wtCum=(n.flags.wtCum||0)+g;
 if(n.flags.wtCum>=BULK_STEP){n.flags.wtCum-=BULK_STEP;px.build=b+1;news(n,'꾸준한 웨이트 트레이닝으로 한층 다부진 체격이 완성되었다!')}}
// 비시즌 휴식: 훈련 성장 없음 · 사기(컨디션) 회복 · 다음 시즌 부상 위험 감소 · 30세 이후 노쇠화 완화
function doRest(n){const p=n.p,st=n.flags.campStreak||0;n.flags.campStreak=0;n.flags.restYr=n.year+1;moraleAdd(n,1.6+Math.min(1,st*.25),true);
 commitYear(n);n.stage='offs';const old=n.age>=30;news(n,'비시즌 휴식 · 몸과 마음 재정비');
 const q=[notice('휴식 · 몸과 마음 재정비',`올겨울은 배트와 글러브를 내려놓았다.\n${old?'재활 센터에서 관절과 근육을 점검하고, ':''}가족과 여행을 다녀오고, 잠을 푹 잤다. 머릿속이 맑아졌다.\n트레이너가 말했다. "이번 겨울은 쉬는 게 훈련입니다. 다음 시즌 몸이 다를 거예요."\n\n(사기 회복 · 다음 시즌 부상 위험 감소${old?' · 노쇠화 완화':''} · 이번 겨울 능력치 성장 없음)`,'coach','전담 트레이너')];
 n.queue=[...q,...buildOff(n)]}
// 고1·고2 동계훈련 신체 성장기 (커리어 1회)
const SPURT_BIG=.35,SPURT_ADD=[6,9]; // 성장기 중 대폭발 확률, 대폭발 때 추가로 오르는 오버롤 폭
function growthSpurt(n){
 if(n.phase!=='hs'||n.grade>2||n.flags.spurt||!chance(n.grade===1?.5:.7))return null;
 n.flags.spurt=n.year;const p=n.p,P=p.type==='P',before=clone(p.r),v0=P?maxVelo(p):maxEV(p),cm=ri(4,9);
 const add=(k,a,b)=>p.r[k]=clamp(p.r[k]+ri(a,b),1,100);
 if(P){add('fb',12,18);add('wt',4,7);add('sta',2,4)}else{add('pow',10,15);add('wt',2,4);add('rng',1,3)}
 const big=chance(SPURT_BIG); // 대폭발: 몸 전체가 바뀌며 1라운더급으로 도약 (빠른 시작 1라운더와 같은 출발선)
 if(big){const tg=ovr(p)+ri(SPURT_ADD[0],SPURT_ADD[1]);let it=0;while(ovr(p)<tg&&it++<60){const ci=campInfo(n);applyCamp(n,pick(ci.keys.filter(k=>k!==ci.mis)),0)}n.flags.spurtBig=n.year}
 const v1=P?maxVelo(p):maxEV(p);news(n,`동계훈련 중 키 ${cm}cm 성장, ${P?'최고 구속':'타구 속도'} ${v0}→${v1}km/h${big?' · 몸 전체가 달라졌다':''}`);
 const ks=Object.keys(p.r).filter(k=>p.r[k]!==before[k]);
 return {id:uid(),type:'camp',who:'coach',speaker:'동계훈련',title:'신체 성장기',data:{keys:ks.length?ks:(P?['fb','wt','sta']:['pow','wt','rng']),before,after:clone(p.r),
  head:big?`겨울 사이 키가 ${cm}cm 자랐다. 몸이 완전히 달라졌다`:`겨울 사이 키가 ${cm}cm 자랐다`,story:big?`키만 큰 게 아니었다. 어깨가 넓어지고 하체가 단단해지자 모든 동작이 한 단계 올라섰다.\n연습경기 날, 백네트 뒤에 앉은 스카우트들이 일제히 수첩을 꺼냈다. "저 친구, 작년 그 선수 맞아?"`:P?`몸이 커지자 공이 손끝에서 다르게 튀어나간다. 불펜 포수가 미트를 빼며 소리쳤다. "야, 너 공 왜 이렇게 무거워졌어?"`:`몸이 커지자 같은 스윙에도 타구가 담장 너머로 날아간다. 배팅볼을 던지던 코치가 고개를 저었다. "이제 너한테는 못 던지겠다."`,
  metric:isM(n)&&P?{label:'최고 구속',from:mph(v0),to:mph(v1),unit:'mph'}:{label:P?'최고 구속':'최고 타구 속도',from:v0,to:v1,unit:'km/h'}},choices:[{label:'확인'}]}}
function commitYear(n){const yd=n.yd;if(!yd||yd.pushed)return;n.history.push({year:yd.year,age:yd.age,label:yd.label,team:yd.team,level:yd.level,stats:yd.stats,stats2:yd.stats2||null,share:yd.share,mo:yd.morale,r:clone(n.p.r),r2:n.p.two?clone(n.p.two.r):null});yd.awards.forEach(a=>n.awards.push({year:yd.year,name:a.name,k:a.k}));try{shopIncome(n,yd)}catch(e){}yd.pushed=true}
function finishYear(n){
 if(n.phase==='ended')return;
 n.year++;if(n.flags.ageHold){delete n.flags.ageHold}else n.age++;n.morale=+(5+(moOf(n)-5)*.5).toFixed(2);
 if(n.injNext){n.injury=n.injNext;n.injNext=null}
 n.salOffer=null;
 if(n.phase==='hs'||n.phase==='univ')n.grade++;
 if(n.phase==='kbo'&&n.contract){n.contract.years--;if(n.contract.years<=0)n.contract=null}
 if(n.phase==='military'){n.mil.left--;if(n.mil.left<=0){const bk=n.mil.back;n.phase=bk||'kbo';n.mil.status='done';n.mods.half=true;news(n,bk==='mlb'?'전역! 빅리그 소속팀에 복귀했다.':bk==='milb'?'전역! 마이너리그 소속팀에 복귀했다.':'전역! 소속팀에 복귀했다.')}}
 n.stage='pre'}

// ================= 기록 =================
function sumLines(lines,type){
 const t=type==='H'?{G:0,PA:0,AB:0,H:0,D:0,T:0,HR:0,RBI:0,SB:0,BB:0,SO:0,war:0}:{G:0,GS:0,outs:0,W:0,L:0,SV:0,HLD:0,ER:0,SO:0,BB:0,HA:0,war:0};
 lines.forEach(s=>{if(!s)return;for(const k in t)t[k]+=s[k]||0});t.war=+t.war.toFixed(1);t.type=type;return t}
const f3=v=>(isFinite(v)?v:0).toFixed(3).replace(/^0/,'');
const rates=s=>{const avg=s.AB?s.H/s.AB:0,obp=s.PA?(s.H+s.BB)/s.PA:0,slg=s.AB?(s.H+s.D+2*s.T+3*s.HR)/s.AB:0;return {avg,obp,slg,ops:obp+slg}};
const ipStr=o=>`${Math.floor(o/3)}${o%3?'.'+o%3:''}`;
const eraStr=s=>s.outs?(s.ER*27/s.outs).toFixed(2):'-.--';
function linesOf(n,l,type){return n.history.filter(h=>h.level===l).flatMap(h=>[h.stats,h.stats2]).filter(s=>s&&s.type===type)}
function careerTotals(n,lv){return sumLines(n.history.filter(h=>h.level===lv&&h.stats&&(!h.stats.type||h.stats.type===n.p.type)).map(h=>h.stats),n.p.type)} // 타자 전향 시 투수 시즌은 투수 통산으로 따로 남는다

// ================= 은퇴 / 엔딩 =================
function makeNick(n,T,best,oneClub){
 const p=n.p,a=p.arch,tn=best?TEAM[best.id].name:'';let core;
 if(p.type==='H'){const avg=T.AB?T.H/T.AB:0;
  if(a==='slug')core=T.HR>=400?'홈런 제왕':T.HR>=250?'인간 대포':T.HR>=100?'한 방의 사나이':'미완의 거포';
  else if(a==='contact')core=T.H>=2500?'안타 제조기':avg>=.315?'타격 장인':T.H>=1200?'배트 마술사':'근성의 교타자';
  else if(a==='grit')core=T.G>=1800?'철인 유틸리티':T.G>=1000?'내야의 만능 열쇠':'그라운드의 악바리';
  else core=(T.SB>=300&&T.HR>=200)?'완성형 호타준족':T.SB>=300?'다이아몬드 질주자':T.HR>=150?'만능 해결사':'질주 본능'}
 else{const ip=T.outs/3;
  if(T.SV>=250)core='9회의 지배자';else if(T.HLD>=200)core='불펜의 심장';
  else if(a==='fire')core=T.SO>=2000?'광속구 괴물':T.SO>=1000?'불꽃 강속구':'미완의 파이어볼러';
  else if(a==='tech')core=T.W>=150?'마운드 위의 마술사':T.W>=70?'변화구 장인':'영리한 승부사';
  else if(a==='ctrl')core=T.W>=150?'제구의 예술가':T.W>=70?'핀셋 컨트롤':'영리한 승부사';
  else if(a==='gb')core=ip>=2500?'땅볼 공장장':ip>=1200?'병살 제조기':'묵묵한 일꾼';
  else core=ip>=2500?'강철 어깨':ip>=1200?'철완':'묵묵한 일꾼'}
 if(cnt(n,'cy')||cnt(n,'mlbmvp'))return '빅리그를 정복한 '+core;
 if(oneClub)return `${tn}의 영원한 ${core}`;
 if(isM(n)&&n.nat!=='usa')return `${natOf(n).name}에서 온 ${core}`;
 if(n.mlb.seasons&&!isM(n))return '태평양을 건넌 '+core;
 if(n.npb&&n.npb.seasons)return '현해탄을 건넌 '+core;
 if(n.flags.flame)return '불꽃 투혼의 '+core;
 return tn?`${tn}의 ${core}`:core}
// ---- 영구결번 심사: 1단계 자격(한 팀 15시즌 · 이적 이력) → 2단계 프랜차이즈 공헌도 ----
// 인정되는 이탈: 해외 진출(포스팅·해외 FA, 원소속팀 복귀 시) · 만 22세 이전 트레이드. 그 외 FA 이적·트레이드·방출은 탈락
const RET={S:15,k:4,c:20,T:260,sp:2.2,rp:2.1}; // 투수는 WAR·수상이 낮게 나오므로 같은 포지션 기준으로 환산
function leftTeam(n,id,how){(n.flags.left=n.flags.left||[]).push({id,how,age:n.age,y:n.year})}
const LEFT_TXT={fa:'FA 이적',trade:'만 22세 이후 트레이드',release:'방출 후 이적',noreturn:'해외 진출 후 다른 팀으로 복귀'};
function retJudge(n,best,oneClub){
 const R={need:RET.S,tenure:0,dq:null,score:0,T:RET.T,ok:false};
 const LK=isLH(n)?lHomeKey(n):'kbo',bad=(n.flags.left||[]).filter(x=>!isLH(n)||String(x.id).startsWith(LK==='npb'?'n_':'c_')).find(x=>!(x.how==='trade'&&x.age<22));
 if(bad)R.dq=`${TEAM[bad.id]?TEAM[bad.id].name+' ':''}${LEFT_TXT[bad.how]||'이적'} 이력`;
 else if(n.flags.traitor)R.dq='FA 이적 이력';
 if(!best)return R;
 const ovs=best.id===n.homeTeam&&n.flags.homecoming?(n.mlb.seasons||0)+((n.npb&&n.npb.seasons)||0):0;
 R.tenure=best.seasons+ovs;R.ovs=ovs;
 const ys=new Set();n.teams.filter(t=>t.league===LK&&t.id===best.id).forEach(t=>{for(let y=t.from;y<t.from+t.seasons;y++)ys.add(y)});
 const tw=n.history.filter(h=>(h.level===LK||(LK==='npb'&&h.level==='npb2')||(LK==='cpbl'&&h.level==='cpbl2'))&&ys.has(h.year)&&h.stats).reduce((a,h)=>a+(h.stats.war||0),0);
 const ta=n.awards.filter(a=>ys.has(a.year)).reduce((a,x)=>a+(AW_W[x.k]||0),0);
 R.tw=Math.round(tw*10)/10;R.ta=Math.round(ta*10)/10;
 R.mul=n.p.type!=='P'?1:n.p.pos==='SP'?RET.sp:RET.rp;R.score=Math.round((tw+ta)*R.mul+RET.k*R.tenure+(oneClub?RET.c:0));
 R.ok=!R.dq&&R.tenure>=RET.S&&R.score>=RET.T;return R}
function computeEnding(n,kind){
 const K=careerTotals(n,'kbo'),M=careerTotals(n,'mlb'),N=careerTotals(n,'npb'),C=careerTotals(n,'cpbl'),ALL=sumLines([K,M,N,C],n.p.type);
 let awp=0;n.awards.forEach(a=>awp+=AW_W[a.k]||0);const shopLeg=(n.shop&&n.shop.leg)||0;let legacy=K.war+M.war*1.3+N.war*1.1+C.war*.9+n.legacyBonus+awp+shopLeg;
 const LGK=isM(n)?'mlb':isLH(n)?lHomeKey(n):'kbo',by={};n.teams.filter(t=>t.league===LGK).forEach(t=>{const b=by[t.id]||(by[t.id]={id:t.id,seasons:0,no:t.no,top:-1});b.seasons+=t.seasons;if(t.seasons>b.top){b.top=t.seasons;b.no=t.no}});
 const arr=Object.values(by).sort((a,b)=>b.seasons-a.seasons),best=arr[0]&&arr[0].seasons>0?arr[0]:null;
 const oneClub=arr.length===1&&!!best&&best.seasons>=10;if(oneClub)legacy+=5;
 legacy=Math.max(0,Math.round(legacy));
 const r1=v=>Math.round(v*10)/10,parts={kbo:r1(K.war),mlb:r1(M.war*1.3),npb:r1(N.war*1.1),cpbl:r1(C.war*.9),award:r1(awp),bonus:r1(n.legacyBonus+(oneClub?5:0)),shop:r1(shopLeg),pen:r1(n.legPen||0)};
 const ret=isM(n)?mRetJudge(n,best):retJudge(n,best,oneClub),retired=ret.ok;
 const career=legacy;parts.career=career; // 커리어 점수 (WAR·수상·스토리) · 레거시 점수 = 커리어 + 영구결번 +10 + 명예의 전당 +15
 if(retired){legacy+=10;parts.ret=10} // 영구결번 보너스 +10 (실제 영구결번이 확정된 경우만)
 const counts={};n.awards.forEach(a=>counts[a.k]=(counts[a.k]||0)+1);
 const homecoming=!!(retired&&(n.mlb.done||(n.npb&&n.npb.done))&&n.flags.homecoming&&best.id===n.homeTeam);
 let peakOvr=ovr(n.p);(n.history||[]).forEach(h=>{if(h&&h.r){try{peakOvr=Math.max(peakOvr,ovr(Object.assign({},n.p,{r:h.r})))}catch(e){}}});
 const E0={N,kind,legacy,career,parts,cid:n.cid||careerId(),peakOvr,legend:!!n.flags.legend,ret,homecoming,tour:kind==='farewell'||(!!best&&career>=60),retired,hof:false,best,oneClub,K,M,ALL,counts,nick:makeNick(n,ALL,best,oneClub),age:n.age,year:n.year,name:n.p.name,no:best?best.no:n.p.no,
  path:[n.firstSchool,...(n.school!==n.firstSchool?[n.school]:[]),...(n.univ?[n.univ]:[]),...n.teams.map(t=>TEAM[t.id].name).filter((x,i,a)=>a.indexOf(x)===i)]};
 if(isM(n)){E0.league='MLB';E0.nat=n.nat;E0.coop=mCoopVote(n,E0);E0.hof=!!E0.coop.pass} // 쿠퍼스타운 투표
 if(isLH(n)){E0.league=lHomeKey(n)==='npb'?'NPB':'CPBL';E0.nat=n.nat;E0.coop=mCoopVote(n,E0,E0.league==='NPB'?'npb':'cpbl');E0.hof=!!E0.coop.pass} // 일본 야구전당 · 대만 야구 명인당 투표 (은퇴 5년 후 · 75%)
 if(E0.hof){E0.legacy+=15;E0.parts.hof=15} // 명예의 전당 보너스 +15 (KBO는 명예의 전당이 없다)
 return E0}
function endCareer(n,kind){
 if(n.yd&&!n.yd.pushed)commitYear(n);
 n.ending=computeEnding(n,kind);n.phase='ended';n.queue=[];
 const E=n.ending,h=loadHall();
 if(E.retired)(h.retired[E.best.id]=h.retired[E.best.id]||[]).push({no:E.no,name:E.name,year:E.year,league:n.league||LEAGUE_DEFAULT});
 if(E.hof)h.hof.push({league:n.league||LEAGUE_DEFAULT,cid:E.cid,cap:E.coop?E.coop.cap:null,nat:n.nat||null,name:E.name,nick:E.nick,no:E.no,team:E.best?E.best.id:null,year:E.year,legacy:E.legacy,parts:E.parts,look:n.p.look||null,age:E.age});
 if(E.retired||E.hof)saveHall(h)}

// ================= 동적 변수 · 인터뷰/커뮤니티 확장 =================
// 템플릿 변수: {nm} 이름 {tm} 소속 {no} 등번호 {age} 나이 {rec} 시즌 기록 {wpn} 주무기/강점 {sal} 연봉 {riv} 라이벌 {prev} 이전 소속팀
// {pl} 마운드/라인업 {pos} 포지션 {x} 상황 이름 {mt} 메달/우승 {yr} 시즌 {q} 인터뷰 인용  ·  {key|받침있을때|없을때} 조사 자동
const V_HKEY={con:'정교한 컨택',pow:'장타력',eye:'선구안',spd:'빠른 발',rng:'넓은 수비 범위',arm:'강한 어깨'};
function recOf(st){if(!st||!st.G)return '';
 if(st.type==='P'){const e=eraStr(st);if(st.SV>=10)return `${st.SV}세이브 ERA ${e}`;if(st.HLD>=10)return `${st.HLD}홀드 ERA ${e}`;return `${st.W}승 ${st.L}패 ERA ${e}`+(st.SO>=100?` ${st.SO}탈삼진`:'')}
 const r=rates(st);return `타율 ${f3(r.avg)} ${st.HR}홈런 ${st.RBI}타점`}
function lastStatsOf(n){if(n.yd&&n.yd.stats&&n.yd.stats.G)return n.yd.stats;for(let i=n.history.length-1;i>=0;i--){const s=n.history[i].stats;if(s&&s.G)return s}return null}
function weaponOf(p){
 if(p.type==='P'&&p.pitches&&p.pitches.length){const b=p.pitches.slice().sort((a,c)=>pitchVal(p,c)-pitchVal(p,a))[0];return b.fast?`최고 ${maxVelo(p)}km ${b.n==='투심'?'투심':'직구'}`:b.n}
 const k=['con','pow','eye','spd','rng','arm'].sort((a,b)=>p.r[b]-p.r[a])[0];return V_HKEY[k]}
function rivalOf(n){const f=n.flags;
 if(n.phase==='kbo'||n.phase==='military'){if(!n.team)return '';if(!f.rival||f.rival.of!==n.team)f.rival={of:n.team,id:pick(TEAMS.filter(t=>t.id!==n.team)).id};return TEAM[f.rival.id].name}
 if(n.phase==='mlb'){const me=n.mlb.team;if(!f.rival||f.rival.of!==me)f.rival={of:me,id:pick(MLB.filter(t=>t.id!==me)).id};return TEAM[f.rival.id].name}
 if(n.phase==='npb'){const me=n.npb.team;if(!f.rival||f.rival.of!==me)f.rival={of:me,id:pick(NPB.filter(t=>t.id!==me)).id};return TEAM[f.rival.id].name}
 if(n.phase==='cpbl'){const me=n.cpbl.team;if(!f.rival||f.rival.of!==me)f.rival={of:me,id:pick(CPBL.filter(t=>t.id!==me)).id};return TEAM[f.rival.id].name}
 const sc=n.phase==='univ'?n.univ:n.school;if(!sc)return '';if(!f.rival||f.rival.of!==sc)f.rival={of:sc,name:pick(ALL_SCHOOLS.filter(s=>s!==sc))};return f.rival.name}
function prevTeamOf(n){const cur=n.phase==='mlb'?n.mlb.team:n.phase==='npb'?n.npb.team:n.phase==='cpbl'?n.cpbl.team:n.team;if(!cur)return '';for(let i=n.teams.length-1;i>=0;i--){const t=n.teams[i];if(t.id&&t.id!==cur&&TEAM[t.id])return TEAM[t.id].name}return ''}
function ivVars(n,x){const p=n.p;x=x||{};
 const V={nm:p.name,tm:x.team&&TEAM[x.team]?TEAM[x.team].name:teamLabel(n),no:String(p.no),age:String(n.age),rec:recOf(lastStatsOf(n)),wpn:weaponOf(p),
  sal:n.salary>0?won(n.salary):'',riv:rivalOf(n),prev:prevTeamOf(n),pl:p.type==='P'?'마운드':'라인업',pos:p.type==='P'?(p.pos==='CL'?'마무리':p.pos==='SP'?'선발 투수':'불펜 투수'):posLabel(p),yr:String(n.year)};
 return Object.assign(V,x.V||{})}
const V_RE=/\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g;
const fillV=(s,V)=>s.replace(V_RE,(m,k,a,b)=>{const v=V[k];if(v==null||v==='')return m;return a!==undefined?jo(v,a,b):v});
const usableV=(s,V)=>{let ok=true;s.replace(V_RE,(m,k)=>{if(V[k]==null||V[k]==='')ok=false;return m});return ok};
function pickT(arr,V,avoid){const c=arr.filter(s=>usableV(s,V)&&!(avoid&&avoid.has(s)));if(!c.length)return null;const s=pick(c);if(avoid)avoid.add(s);return s}
const shortQ=t=>{const m=t.match(/^[^.!?…]+[.!?]?/);let s=(m?m[0]:t).trim().replace(/[.]$/,'');
 // 다른 언어 화면: 먼저 번역한 뒤 자른다 (잘린 한국어는 번역할 수 없어서)
 if(typeof LANG!=='undefined'&&LANG!=='ko'&&typeof trText==='function'){let x=trText(s);if(/[가-힣]/.test(x)){const y=trText(t),k=y.match(/^[^.!?。！？…]+[.!?。！？]?/);x=(k?k[0]:y).trim().replace(/[.。]$/,'')}if(!/[가-힣]/.test(x)){const L=LANG==='ja'||LANG==='zh'?24:48;return x.length>L?x.slice(0,L-2)+'…':x}}
 return s.length>24?s.slice(0,22)+'…':s};

// ---------- 인터뷰 문구 뱅크 (질문 · 겸손/도발/팬서비스) ----------
const IVB={
 draftHi:{q:['"{x}로 {tm} 유니폼을 입게 됐습니다. 전국의 팬들께 소감 한마디 부탁드립니다!"','"{age}세 {nm} 선수, 이름이 불린 순간 어떤 생각이 들었나요?"','"고교 시절 {rec} 기록이 화제였는데요, 프로에서도 통할 거라 보시나요?"',
   '"{tm} 팬들이 벌써 \'{nm} 유니폼 언제 나오냐\'고 난리입니다. 한마디 해주시죠."','"스카우트들은 {wpn|을|를} 최고로 꼽던데요, 스스로 생각하는 강점은요?"','"프로 첫 시즌 목표가 궁금합니다. 1군 데뷔는 언제쯤으로 보시나요?"','"라이벌 {riv|과|와}의 경쟁 끝에 지명됐습니다. 각오 한마디요."']},
 draftLo:{q:['"{tm} 유튜브 구독자 여러분께 첫인사 부탁드려요! 하위 라운드 지명, 각오가 남다를 것 같은데요?"','"{x} 지명입니다. 솔직히 기다리는 동안 마음 졸이셨죠?"','"{tm} 팬들에게 {nm} 선수를 한 문장으로 소개해 주세요!"',
   '"하위 라운드에서 스타가 된 선배들도 많죠. 롤모델이 있나요?"','"{wpn|이|가} 장점이라고 들었어요. 구독자분들께 자랑 좀 해주세요!"','"1군 데뷔, 언제쯤으로 목표 잡고 계세요?"','"{age}세 신인 {nm}, 프로 무대에서 가장 해보고 싶은 게 뭔가요?"']},
 draft:{
  humble:['부모님, 감독님, 함께 땀 흘린 동료들 덕분입니다. 열심히 배우겠습니다.','지명해 주신 {tm}에 감사드립니다. 선배님들 뒤에서 하나씩 배우겠습니다.','아직 많이 부족합니다. 2군에서부터 차근차근 올라가겠습니다.','고교 때 기록은 다 잊겠습니다. 프로에서는 신인으로 처음부터 시작하겠습니다.',
   '저 혼자 받은 지명이 아닙니다. 같이 뛴 친구들 몫까지 열심히 하겠습니다.','팀이 필요로 하는 자리라면 어디든 뛰겠습니다. 그게 제 첫 목표입니다.','{tm} 선배님들께 먼저 인사드리고, 막내답게 궂은일부터 하겠습니다.'],
  bold:['{tm} {pl|은|는} 이제 제 겁니다. 신인왕 노리겠습니다.','신인왕 트로피 자리 비워두세요. 제가 가져가겠습니다.','저를 안 뽑은 구단들, 후회하게 만들어 드리겠습니다.','제 {wpn|은|는} 프로에서도 바로 통한다고 봅니다.',
   '제 이름 석 자, 10년 뒤엔 {tm} 역사책에 있을 겁니다.','1년 차부터 1군입니다. 2군 버스는 탈 생각 없습니다.','라이벌 {riv} 동기들보다 무조건 먼저 1군 올라갑니다.'],
  fan:['{tm} 팬 여러분, 직관 오시면 사인 무조건 다 해드리겠습니다!','어릴 때 {tm} 경기 보면서 꿈 키웠습니다. 이제 제가 그 꿈을 돌려드리고 싶어요.','첫 월급 받으면 응원단 분들께 치킨 쏘겠습니다!','언젠가 {tm} 응원가에 제 이름 들어가는 날까지 달리겠습니다.',
   '야구장 오는 꼬마 팬들에게 제가 어릴 때 보던 선배들 같은 선수가 되고 싶습니다.','팬분들 댓글 하나하나 다 읽겠습니다. 이름 많이 불러 주세요!','오늘 뽑아 주신 거 평생 안 잊겠습니다. 야구장에서 꼭 뵈어요!']},
 media:{q:['"{yr} 시즌, {tm}의 목표는 무엇입니까?"','"{tm} 팬들이 가장 궁금해하는 질문입니다. 올해 목표, 어디까지 보시나요?"','"작년 성적표를 받아 든 {tm}, 올 시즌 목표를 한 문장으로 말씀해 주시죠."',
   '"다른 9개 구단 앞에서 출사표를 던져 주세요. {tm}의 목표는?"','"{riv} 쪽에서는 올해 우승을 외쳤는데요. {tm}의 목표는 무엇인가요?"','"개막을 앞두고 팬들에게 약속 하나 해주시죠. 올해 {tm}의 목표는요?"','"{nm} 선수, 감독님이 옆에서 웃고 계신데요. 올 시즌 팀 목표를 직접 말씀해 주세요."'],
  bold:['이제는 우승할 때가 됐습니다. 올해가 적기입니다.','{tm} 왕조 건설을 목표로 해보겠습니다.','올해가 우승 적기입니다. 10월 마지막 날까지 야구하겠습니다.','목표는 하나, 우승입니다. 그리고 내년, 내후년까지 {tm} 왕조 시대를 열겠습니다.',
   '다른 팀 목표는 모르겠고, 저희는 우승입니다. {riv}도 저희 상대 안 됩니다.','우승 반지 끼러 왔습니다. 올해 {tm}, 우승 적기 맞습니다.','한 번 우승으로 끝낼 생각 없습니다. 왕조를 만들겠습니다.'],
  humble:['가을야구가 목표입니다. 한 경기 한 경기 최선을 다하겠습니다.','팬 여러분, 가을 잠바 얼른 사두세요. 올해는 가을에 야구장 오시게 될 겁니다.','일단 가을야구부터입니다. 거기서부터는 누구도 모르는 거니까요.','가을 잠바 장롱에서 꺼내 두세요. 10월에도 야구장에서 뵙겠습니다.',
   '5강이 첫 번째 목표입니다. 계단 하나씩 올라가겠습니다.','팬분들, 올해는 가을 잠바 입고 직관 오실 준비 하셔도 됩니다.','가을야구 진출이 목표입니다. 동료들 믿고 한 시즌 버티겠습니다.'],
  luck:['순위보다는 다치지 않고 끝까지 가는 게 목표입니다. 결과는 따라올 거라 믿습니다.','다치지 않는 게 첫 번째입니다. 144경기 모두 건강하게 치르겠습니다.','팀 목표요? 일단 아무도 안 다치는 겁니다. 그러면 성적은 나옵니다.','부상 없이 완주하는 게 목표입니다. 작년엔 그게 제일 아쉬웠거든요.',
   '다치지만 않으면 저희 충분히 강합니다. 몸 관리가 목표입니다.','모두가 끝까지 건강하게 그라운드에 서 있는 것, 그게 저희 목표입니다.']},
 medal:{q:['"{x} {mt} 축하드립니다! 지금 심정이 어떠세요?"','"{nm} 선수, 목에 건 {mt}의 무게가 느껴지시나요?"','"{x} {mt}, 대회 내내 {wpn|이|가} 빛났는데요. 소감 한마디 부탁드립니다."',
   '"태극마크를 달고 {mt}의 주인공이 됐습니다. 가장 먼저 떠오르는 사람은요?"','"{tm} 팬들도 새벽까지 응원했다고 합니다. 한마디 해주시죠."','"시상대 위에서 애국가가 울릴 때 무슨 생각을 하셨나요?"'],
  humble:['국민 여러분의 응원 덕분입니다. 이 {mt|은|는} 모두의 것입니다.','대표팀 선후배들이 하나로 뭉친 결과입니다. 저는 한 조각이었을 뿐입니다.','코칭스태프와 지원 스태프분들께 감사드립니다. 보이지 않는 곳에서 고생 많으셨습니다.',
   '제가 잘한 게 아니라 팀이 잘했습니다. 함께한 동료들 이름 하나하나 불러주고 싶어요.','{tm} 동료들도 응원 메시지 보내줬습니다. 돌아가서 고맙다고 하겠습니다.','새벽에 응원해 주신 국민 여러분께 이 {mt|을|를} 바칩니다.'],
  bold:['대한민국 야구가 최고라는 걸 보여줬습니다. 다음 대회도 우리가 가져갑니다.','아시아든 세계든, 이제 한국 야구 무시 못 할 겁니다.','제 {wpn}, 세계 무대에서도 통한다는 거 증명했습니다.','다음 대회도 제가 태극마크 달고 나가겠습니다. 결과는 똑같을 겁니다.',
   '결승 상대가 누구든 자신 있었습니다. 이게 한국 야구입니다.','이번 {mt|은|는} 시작일 뿐입니다. 한국 야구 황금기, 지금부터입니다.'],
  luck:['운이 많이 따라준 대회였어요. 동료들이 잘해줬습니다.','솔직히 하늘이 도왔습니다. 공 하나하나가 운 좋게 풀리더라고요.','아직도 실감이 안 나요. 꿈꾸는 것 같습니다.','운이 좋았습니다. 마지막 순간에 야구의 신이 저희 편이었던 것 같아요.',
   '그냥 정신없이 뛰었습니다. 운이 따라줬어요.','저보다 잘한 선수들이 많았는데 운 좋게 제가 마이크 앞에 섰네요.'],
  mil:['솔직히… 군면제라는 목표가 있어서 정말 열심히 했습니다.','군대 안 가도 된다니!! 진짜 너무 신납니다! 어머니, 저 군면제예요!!','이제 입대 걱정 없이 야구만 할 수 있겠네요. 솔직히 그게 제일 좋습니다.',
   '동기들한테 미안하지만… 군면제, 진짜 꿈만 같습니다!','제일 먼저 병무청 생각났습니다. 하하, 너무 좋아요!','이 메달 하나로 2년 벌었네요. 진짜 최고입니다!']},
 champ:{q:['"우승을 확정 지은 순간, 어떤 생각이 드셨나요?"','"{tm} 팬들이 그라운드로 쏟아질 기세입니다! 한마디 해주시죠!"','"올 시즌 {rec}, 그리고 우승 반지까지 거머쥐었습니다. 소감은요?"',
   '"샴페인이 아직 마르지도 않았는데요, 지금 가장 생각나는 사람은요?"','"라이벌 {riv|을|를} 넘어 정상에 섰습니다. 가장 힘들었던 순간은 언제였나요?"','"우승 퍼레이드에서 팬들에게 무슨 말을 하고 싶으세요?"'],
  humble:['동료들이 없었으면 불가능했습니다. 이 우승은 우리 모두의 것입니다.','묵묵히 뒤에서 준비해 준 프런트, 스태프분들께 이 영광 돌리겠습니다.','저는 제 몫만 했을 뿐입니다. 진짜 MVP는 벤치에 있던 동료들입니다.',
   '시즌 내내 아팠던 동료들, 2군에서 버텨준 후배들 모두 함께 받은 반지입니다.','감독님이 믿어주셔서 여기까지 왔습니다. 감사하다는 말밖에 없습니다.','{rec}보다 동료들과 함께 웃는 지금이 더 좋습니다.'],
  bold:['이 팀은 제 팀입니다. {tm} 왕조는 지금부터 시작입니다.','내년에도, 내후년에도 이 자리에 서겠습니다. 반지 낄 손가락 다 채울 겁니다.','시즌 전에 다들 우리 안 된다고 했죠? 다 보셨죠?',
   '{riv} 팬분들 죄송합니다. 내년에도 저희가 가져갑니다.','우승은 습관이 돼야 합니다. 이제 시작입니다.','가을에 제일 강한 팀, 제일 강한 선수. 그게 저희고 접니다.'],
  fan:['{tm} 팬 여러분, 오래 기다리셨죠? 이 반지는 여러분 겁니다!','오늘 밤 다 같이 응원가 부르면서 마셔요! 제가 쏘겠습니다!','외야석에서 울고 계신 팬분들 보이더라고요. 저도 울었습니다.',
   '우승 퍼레이드에서 팬분들 한 분 한 분 다 하이파이브하겠습니다!','비 오는 날에도 직관 와주신 팬분들 덕분입니다. 사랑합니다!','등번호 {no}번 유니폼 입고 계신 분들, 오늘 그 유니폼 평생 간직해 주세요!']},
 mvp:{q:['"올 시즌 최고의 선수로 뽑히셨습니다. 수상 소감 부탁드립니다."','"{rec}, 누가 봐도 압도적인 시즌이었습니다. 스스로 몇 점을 주시겠어요?"','"MVP 트로피를 든 {nm} 선수, 가장 먼저 생각나는 얼굴은요?"',
   '"{age}세에 리그 정상에 섰습니다. 다음 목표는 무엇인가요?"','"올해 {wpn|이|가} 특히 빛났는데요, 비결이 있다면요?"','"연봉 {sal}, 협상 테이블 분위기가 달라질 것 같은데요? 하하."'],
  humble:['팀원들과 코칭스태프, 그리고 팬 여러분 덕분입니다. 이 상은 함께 받은 겁니다.','같이 뛴 동료들이 만들어 준 기록입니다. 저는 대표로 받았을 뿐입니다.','{rec}, 이 숫자 뒤에는 동료들의 땀이 있습니다.',
   '저보다 팀이 더 빛났던 시즌이었습니다. 이 트로피는 {tm} 라커룸에 두겠습니다.','코치님들이 밤새 영상 돌려 주신 덕분입니다. 감사합니다.','상은 제가 받았지만 시즌은 우리가 함께 만들었습니다.'],
  bold:['당연히 제가 받을 거라고 생각했습니다. 내년에도 이 자리는 제 겁니다.','{rec}? 내년엔 이 기록 제가 다시 깨겠습니다.','리그 최고요? 이제 시작입니다. 다음 목표는 역사입니다.',
   '경쟁자가 있었나요? 솔직히 저는 잘 모르겠습니다.','이 트로피, 해마다 받으러 오겠습니다. 자리 비워두세요.','제 {wpn}, 내년엔 더 무서워질 겁니다.'],
  fan:['이 트로피는 매일 {tm} 응원가 불러주신 팬 여러분 겁니다!','팬 여러분, 내년 시즌권 미리 사두세요. 더 재밌는 야구 보여드릴게요!','등번호 {no}번 유니폼 입고 응원해 준 꼬마 팬들, 고마워요!',
   'MVP 상금으로 팬분들 초대해서 밥 한번 사고 싶습니다. 진심입니다!','비 오는 날에도, 지는 날에도 와주신 팬분들. 저는 그 함성으로 뛰었습니다.','오늘 밤만큼은 {tm} 팬들이 제일 행복했으면 좋겠습니다!']},
 gg:{q:['"{x} 수상을 축하드립니다. 한마디 해주시죠."','"올해 {rec}, 황금장갑을 낄 자격이 충분했습니다. 소감은요?"','"시상식 무대 위 {nm} 선수, 수트가 잘 어울리시네요. 수상 소감 부탁드립니다."',
   '"골든글러브의 무게, 직접 껴보니 어떤가요?"','"리그 최고의 {pos} 자리에 섰습니다. 경쟁자들에게 한마디 하시죠."','"객석에 가족분들이 와 계신데요, 한마디 해주시겠어요?"'],
  humble:['옆에서 함께 뛴 동료들이 받아야 할 상입니다. 감사합니다.','함께 후보에 오른 선수들 모두 받을 자격이 있었습니다. 부끄럽지 않게 뛰겠습니다.','저 혼자 받은 장갑이 아닙니다. 코치님들과 동료들 이름을 같이 새기고 싶어요.',
   '이 장갑 덕분에 더 겸손하게 내년을 준비하겠습니다.','늘 곁에서 도와주신 코치님들 덕분입니다. 이 장갑은 같이 낀 겁니다.','가족들에게 고맙다는 말 먼저 하고 싶습니다. 그리고 동료들, 사랑합니다.'],
  bold:['{pos} 하면 이제 제 이름이 떠오르게 만들겠습니다. 이 자리는 아무에게도 안 넘깁니다.','내년에도 이 무대 서겠습니다. 장갑 진열장 넓혀 놔야겠네요.','경쟁자요? 내년에도 2등 자리 싸움이나 하시면 될 것 같습니다.',
   '{rec}, 이 정도면 당연한 결과라고 생각합니다.','황금장갑 하나로는 부족합니다. 다섯 개는 모아야죠.','리그 최고 {pos}, 그게 저입니다.'],
  fan:['이 황금장갑, {tm} 팬분들 직관 인증샷에 빌려드리고 싶습니다!','시상식까지 보러 와주신 팬분들, 추운데 감사합니다!','외야석에서 제 이름 불러주신 목소리, 다 들렸습니다.',
   '팬분들 응원이 제 장갑을 금색으로 만들어 줬습니다. 내년에도 실망 안 시켜드릴게요!','이 장갑 끼고 다음 홈 개막전에서 팬분들께 인사드리겠습니다!','등번호 {no}번, 내년에도 그라운드에서 빛나겠습니다. 응원 부탁드려요!']},
 dynasty:{q:['"{x} 우승! 이제 {tm|을|를} 왕조라고 불러도 될까요?"','"{x} 우승을 달성했습니다. 매년 정상을 지키는 비결은 무엇인가요?"','"다른 구단들이 {tm|을|를} 견제하는 게 느껴지시나요? 왕조의 중심에 선 소감은요?"',
   '"{x} 우승, 이제 다음 목표는 몇 년 연속인가요?"','"왕조 시대의 주역 {nm} 선수, 올해 우승은 작년과 어떻게 달랐나요?"','"{riv} 팬들은 \'또 {tm|이냐|냐}\'며 한숨이라는데요, 한마디 해주시죠."'],
  humble:['왕조라는 말은 아직 과분합니다. 매년 도전자의 마음으로 뛰었습니다.','연속 우승은 저 혼자 만든 게 아닙니다. 해마다 새로 합류한 동료들 덕분입니다.','작년 우승은 잊고 시작했습니다. 그래서 올해도 가능했던 것 같습니다.',
   '프런트와 코칭스태프가 꾸준히 팀을 만들어 주셨습니다. 그분들의 왕조입니다.','{x} 우승보다, 다치지 않고 함께 버틴 동료들이 더 자랑스럽습니다.','내년에도 겸손하게 처음부터 다시 쌓겠습니다.'],
  bold:['네, 이제 {tm} 왕조라고 불러 주셔도 됩니다.','{x} 우승? 반지 낄 손가락이 아직 많이 남았습니다.','다른 팀들은 내년에도 2등 싸움 하시면 됩니다.',
   '왕조는 이제 막 시작됐습니다. 10년은 이 자리 안 비켜드립니다.','{riv} 팬분들 죄송합니다. 내년에도 저희 겁니다.','우승이 습관이 됐습니다. 이게 {tm}입니다.'],
  fan:['{tm} 팬 여러분, 우승 퍼레이드 길 이제 외우셨죠? 내년에도 같이 걸어요!','해마다 가을 잠바 입게 해드려서 다행입니다. 내년에도 꺼내 두세요!','왕조는 팬들이 만든 겁니다. 매년 끝까지 남아 주셔서 감사합니다!',
   '우승 반지 개수만큼 팬분들께 사인해 드리겠습니다!','등번호 {no}번 유니폼, 해마다 우승 사진에 찍히게 해드릴게요!','응원가 떼창은 올해가 제일 컸습니다. 내년엔 더 크게 불러 주세요!']},
 mvp2:{q:['"{x} MVP입니다. 이제 리그에 적수가 없다는 말이 나오는데요?"','"{x} MVP 수상, 작년과 비교해 올해 무엇이 더 좋아졌나요?"','"{rec}, 또 한 번 리그를 지배했습니다. 매년 정상을 지키는 비결은요?"',
   '"연속 MVP의 무게, 부담은 없으셨나요?"','"{age}세 {nm} 선수, {x} MVP 기록을 어디까지 이어가고 싶으세요?"','"후배들이 {nm} 선수를 보며 꿈을 키운다고 합니다. 연속 수상 소감 부탁드립니다."'],
  humble:['해마다 동료들이 더 좋은 상황을 만들어 줬습니다. 연속 수상은 팀의 기록입니다.','작년 상은 잊고 다시 시작했습니다. 올해도 받게 돼서 감사할 뿐입니다.','저보다 꾸준히 잘한 동료들이 많았습니다. 함께 받은 상이라 생각합니다.',
   '연속 수상은 저를 믿어 준 코칭스태프 덕분입니다.','{rec}, 숫자보다 매일 같이 땀 흘린 시간이 더 소중합니다.','다음 시즌엔 처음 받는 사람처럼 다시 준비하겠습니다.'],
  bold:['내년에도 받겠습니다. 이 트로피는 제 자리입니다.','{x}? 이제 시작입니다. 기록은 깨라고 있는 겁니다.','경쟁자가 있었나요? 솔직히 잘 모르겠습니다.',
   '리그 최고는 저라는 거, 이제 다들 인정하시죠?','연속 수상 기록, 아무도 못 따라오게 늘리겠습니다.','제 {wpn}, 내년엔 더 무서워질 겁니다.'],
  fan:['이 트로피들은 매년 야구장을 채워 주신 팬분들 겁니다!','해마다 같은 무대에서 인사드리게 돼 영광입니다. 내년에도 뵙겠습니다!','연속 수상 기념으로 팬 사인회 꼭 열겠습니다!',
   '등번호 {no}번 유니폼 입은 꼬마 팬들, 형이 또 해냈다!','팬분들 함성이 해마다 커져서, 저도 해마다 더 잘할 수밖에 없었어요.','오늘 밤만큼은 {tm} 팬들이 제일 행복했으면 좋겠습니다!']},
 year:{q:['"{yr} 시즌을 마친 소감 부탁드립니다. {rec}, 만족하시나요?"','"올해 {nm} 선수 최고의 순간은 언제였나요?"','"{age}세 시즌을 돌아본다면, 스스로 몇 점을 주고 싶으세요?"',
   '"{wpn|이|가} 올해 한층 날카로워졌다는 평입니다. 비결은요?"','"연봉 {sal}에서 얼마나 오를지 벌써 관심이 뜨거운데요?"','"다음 시즌 {riv|과|와}의 맞대결, 벌써 기대하는 팬들이 많습니다."','"겨울 동안 어떤 준비를 하실 계획인가요?"'],
  humble:['팀이 이긴 경기들이 제일 기억에 남습니다. 숫자는 그다음입니다.','{rec}, 동료들이 만들어 준 기록입니다. 저는 제 차례에 할 일을 했을 뿐이에요.','아쉬운 경기도 많았습니다. 겨울에 부족한 부분 더 채우겠습니다.',
   '코치님들 덕분에 한 단계 올라선 시즌이었습니다. 감사드립니다.','개인 기록보다 팀 순위가 더 마음에 남습니다. 내년엔 더 위로 가겠습니다.','아직 멀었습니다. 선배님들처럼 꾸준한 선수가 되는 게 먼저입니다.'],
  bold:['{rec}? 시작일 뿐입니다. 내년엔 리그를 지배하겠습니다.','올해는 몸 풀었다고 생각합니다. 진짜는 내년입니다.','연봉 협상, 기대 많이 하고 있습니다. 숫자가 증명하니까요.',
   '{riv} 상대로 내년엔 더 확실히 보여드리겠습니다.','리그 최고 소리 듣고 싶습니다. 아니, 듣게 만들겠습니다.','제 {wpn}, 내년엔 아무도 못 건드릴 겁니다.'],
  fan:['올해 가장 좋았던 순간은 팬분들이 제 응원가 떼창해 주실 때였습니다.','겨울에 팬 사인회 꼭 하고 싶어요. 직접 감사 인사드리겠습니다!','한 시즌 동안 {tm} 응원해 주셔서 감사합니다. 내년에도 야구장에서 만나요!',
   '응원 댓글 남겨주신 분들, 다 읽었습니다. 정말 힘이 됐어요.','원정 경기까지 와주신 팬분들, 내년엔 더 멋진 장면으로 보답할게요!','등번호 {no}번 유니폼 입은 팬분들이 늘어난 게 올해 제일 기뻤어요!']}};
const IV_SUB={humble:'겸손·팀 퍼스트 · 감독 신뢰 상승',bold:'자신감·패기 도발 · 인기 상승, 말에 책임이 따른다',fan:'낭만·팬 서비스 · 팬심에 힘입어 클러치 상승',luck:'운이 좋았다 · 부담을 내려놓아 클러치 상승'};
function ivLine(arr,V){return fillV(pickT(arr,V)||arr[0].replace(V_RE,''),V)}
// 최근 3시즌 안에 나온 질문·답변은 다시 뽑지 않는다
function ivQ(n,arr,V){const H=(n.ivHist||[]).filter(h=>h.y>=n.year-2),used=new Set(H.map(h=>h.q));let c=arr.filter(s=>usableV(s,V)&&!used.has(s));if(!c.length)c=arr.filter(s=>usableV(s,V));const s=c.length?pick(c):arr[0];H.push({y:n.year,q:s});n.ivHist=H;return fillV(s,V).replace(V_RE,'')}

// ---------- 커뮤니티 4채널 ----------
const CHN={kg:'크보 갤러리',town:'야구 타운',fm:'펨코 야구판',news:'스포츠 뉴스 베스트 댓글'};
const CHN_C={'크보 갤러리':'#7fb2ff','야구 타운':'#9fd38a','펨코 야구판':'#ffb36b','스포츠 뉴스 베스트 댓글':'#e6d36f'};
function chUser(c){
 if(c==='kg')return `ㅇㅇ(${ri(1,223)}.${ri(10,250)})`;
 if(c==='town')return '@'+pick(['직관러','스탯분석가','야구통','불펜포수','기록원','홈플레이트','타운지기','세이버매트릭스'])+ri(1,999);
 if(c==='fm')return '@'+pick(['펨붕이','야빠','구단주시점','돔구장러','직관펨코','야구에진심'])+ri(1,99);
 return '@'+pick(['base','spor','kbof','hrun','pitc','dugo','homr','glov'])+'****'}
const chObj=(c,t,good)=>({u:chUser(c),t,like:c==='news'?ri(400,9000):ri(5,1800),good,ch:CHN[c]});
// '!' = 비판 댓글, '+' = 응원 댓글 (접두어 없으면 상황 기본값)
const SIT={
 hs:{kg:['{tm} {nm} 이거 물건이노 ㅋㅋ {rec} 실화냐','고딩이 {wpn} 이 정도면 프로 가서 바로 1군이다','{nm} 직캠 봤는데 피지컬부터 다르더라 ㅋㅋ','우리 팀 1픽 무조건 {nm} 가자 제발','고교야구 얘기 나오면 {nm} 얘기만 나옴 ㄹㅇ','{age}살에 {rec} 찍는 거 ㄷㄷ','스카우트들 {tm} 경기 때마다 쫙 깔렸다던데 ㅋㅋ','{riv} 상대로 털어버린 거 보고 입덕함'],
  town:['{tm}의 {nm}, 고교 최대어라는 평가가 과장이 아니네요.','{rec}. 고교 레벨에서는 이미 완성형입니다.','{wpn|은|는} 프로에서도 바로 통할 수준으로 보입니다.','체격 조건과 멘탈 모두 좋아 보이네요. 지명 순위가 궁금합니다.','{riv}전 영상 다시 봤는데, 위기 관리가 고교생 같지 않더군요.','몇 년 뒤 국가대표 명단에서 {nm} 이름을 보게 될 것 같습니다.','{age}세라는 나이를 감안하면 성장 여지가 큽니다.','고교 성적이 전부는 아니지만, 이 정도면 기대해도 좋겠습니다.'],
  fm:['{nm} 고교 하이라이트 보고 왔는데 ㄹㅇ 미쳤음','{rec} 고딩 맞냐? 인정? 어 인정','{tm} {nm} 벌써 드래프트 1순위 각 아님?','{wpn} 보소 ㅋㅋ 고딩 레벨 아님','우리 팀 제발 {nm} 뽑아라 제발','{riv} 애들 {nm} 만나고 멘탈 나갔다던데 ㅋㅋ','이 선수 프로 가면 무조건 터짐. 박제 ㄱ','{nm} 직관하려고 고교야구 처음 보러 감 ㅋㅋ'],
  news:['{tm} {nm} 선수, 앞으로가 더 기대됩니다.','{rec}, 고교생 기록이라니 놀랍습니다.','학업과 야구 병행하느라 고생 많습니다. 응원합니다.','{nm} 선수 같은 유망주가 한국 야구의 미래입니다.','프로 무대에서도 지금 모습 그대로 보여주길 바랍니다.','부모님이 정말 자랑스러우시겠어요.','!혹사만은 조심합시다. 아직 {age}살입니다.','{wpn}, 고교 무대에선 적수가 없어 보입니다.']},
 pick:{kg:['감독이 시즌 전부터 {nm} 픽할 때 알아봤다 ㅋㅋ','미디어데이에 {nm} 데려간 거 ㄹㅇ 신의 한 수노','{nm} 올해 {rec} 찍고 연봉 {sal} 값 톡톡히 하네','!감독픽 {nm}, 못 하면 감독도 같이 욕먹는다 ㅋㅋ','미디어데이 {nm} 말투 보니까 자신감 미쳤던데','{tm} 올해 키 플레이어는 무조건 {nm}임','{riv} 팬들 벌써 {nm} 경계하는 거 웃기노 ㅋㅋ','감독이 이름 직접 부른 선수는 다르다 ㄹㅇ'],
  town:['감독이 주목할 선수로 {nm|을|를} 꼽은 이유가 있었네요.','미디어데이 지목은 그만큼 믿는다는 뜻이겠죠. {nm} 선수 기대됩니다.','{wpn|이|가} 올 시즌 {tm}의 핵심 무기가 될 겁니다.','{rec}, 감독의 기대에 기록으로 답하고 있습니다.','감독의 신뢰는 출전 기회로 이어집니다. 기회를 잡길 바랍니다.','{nm} 선수가 터지면 {tm} 순위표가 달라질 겁니다.','연봉 {sal} 선수가 팀의 얼굴이 됐네요. 성장 스토리가 좋습니다.','부담이 클 텐데, 미디어데이 표정은 여유가 있었습니다.'],
  fm:['감독픽 {nm} ㄹㅇ 기대된다','미디어데이 {nm} 나온 거 실화냐 ㅋㅋ 우리 팀 얼굴 됐네','{nm} 터지면 감독 안목 인정이다','{wpn} 올해 리그 씹어먹을 듯','{tm} 팬들 올해 {nm} 유니폼 다 삼 ㅋㅋ','{riv} 팬들 {nm} 이름 보고 긴장 타는 중','감독이 직접 찍은 선수는 써 줌. 출전 걱정 끝','{nm} 연봉 {sal}인데 이 정도면 가성비 甲'],
  news:['감독님이 믿고 맡긴 만큼 좋은 시즌 되길 바랍니다.','{nm} 선수, 미디어데이에서 보니 더 응원하게 되네요.','{tm}의 새로운 얼굴 {nm}, 올 시즌 기대합니다.','부담 갖지 말고 하던 대로만 해주세요.','감독 픽은 결과로 증명하면 됩니다. 화이팅!','{rec}, 감독님 안목이 틀리지 않았네요.','{age}세 {nm} 선수의 성장이 기대됩니다.','이번 시즌 {tm} 직관 갈 이유가 생겼습니다.']},
 intl:{kg:['태극마크 단 {nm} ㄹㅇ 국대 핵심이노 ㅋㅋ','{wpn} 국제무대에서도 통하는 거 봤냐','새벽에 {nm} 보려고 알람 맞춰놓음 ㅋㅋ','{tm} 팬인데 {nm} 국대에서 잘하니까 괜히 뿌듯하노','상대 팀들 {nm} 만나고 표정 굳은 거 봤냐 ㅋㅋ','국대 {nm} 마킹 유니폼 사러 간다','이번 대회 MVP는 {nm|이다|다} ㄹㅇ','{riv} 팬들도 국대 {nm|은|는} 응원하더라 ㅋㅋ'],
  town:['국제대회에서 {wpn|이|가} 통한다는 걸 확인했습니다.','{nm} 선수의 경험치가 한 단계 올라갔을 겁니다.','큰 무대에서 흔들리지 않는 멘탈이 인상적이었습니다.','리그로 돌아가서도 이 감각을 유지하면 좋겠네요.','!{tm} 입장에선 대회 후 피로 관리가 숙제입니다.','이번 대회로 해외 스카우트들의 관심이 커질 것 같습니다.','{age}세에 국가대표 주축이라니, 앞으로 10년은 든든합니다.','대표팀 세대교체의 중심에 {nm} 선수가 있네요.'],
  fm:['{nm} 국대 ㄹㅇ 미쳤다 ㅋㅋ','새벽 야구 보다가 소리 질러서 옆집에서 벽 침 ㅋㅋ','{wpn} 세계 무대에서도 통함. 인정? 어 인정','국대 {nm} 클립 조회수 터짐 ㅋㅋ','이번 대회 지분 절반은 {nm}임','{tm} 팬들 {nm} 보면서 어깨 펴는 중','빅리그 스카우트들 {nm} 체크했다는 썰 ㄷㄷ','태극마크 = {nm} 공식 성립'],
  news:['대한민국 야구의 자존심을 지켜줘서 고맙습니다.','{nm} 선수, 국가를 위해 뛰어줘서 감사합니다.','태극마크의 무게를 이겨낸 모습이 자랑스럽습니다.','새벽까지 응원한 보람이 있었습니다.','부상 없이 소속팀 {tm|으로|로} 돌아가길 바랍니다.','{wpn}, 세계 무대에서도 빛났습니다.','한국 야구의 미래가 밝습니다.','이번 대회 최고의 수확은 {nm} 선수입니다.']},
 high:{kg:['{nm} 올해 {rec} ㅁㅊ ㅋㅋ 커하 찍었노','연봉 {sal} 받고 {rec}? 이건 혜자 계약이노','{no}번 영구결번 벌써 예약 각','{tm}에 {nm} 없었으면 어쩔 뻔했노 ㄹㅇ','{riv} 상대로 특히 미쳐 날뛰더라 ㅋㅋ','{wpn} 올해 리그 탑 아니냐','{age}살에 커리어하이면 전성기 시작도 안 한 거임','내년 연봉 협상 프런트 머리 아프겠노 ㅋㅋ'],
  town:['{rec}. 데뷔 이후 최고의 시즌입니다.','{wpn}의 완성도가 확실히 한 단계 올라갔습니다.','연봉 {sal}에서 큰 폭의 인상이 확실해 보입니다.','{age}세 시즌에 커리어하이라니, 관리만 잘하면 전성기가 길겠네요.','세부 지표까지 좋아서 운이 아니라 실력이라고 봐야 합니다.','{tm}의 확실한 중심이 됐습니다.','올해 같은 시즌을 2~3년 유지하면 레전드 반열입니다.','{riv}전 성적이 특히 좋았던 게 인상적입니다.'],
  fm:['{nm} 커하 ㄹㅇ 축하한다 ㅋㅋ','{rec} 이거 실화냐? 게임 기록 아님?','{sal} 받고 이 성적이면 구단이 이득 본 거','{wpn} 올해 사기캐임','{tm} 팬들 올해 {nm} 덕에 행복했다','내년엔 MVP 가자 {nm}','{no}번 마킹 유니폼 품귀 각','인정? 어 인정. 올해는 {nm}의 시즌이었다'],
  news:['{rec}, 정말 대단한 시즌이었습니다. 축하합니다!','노력이 결실을 맺었네요. {nm} 선수 응원합니다.','{tm}의 보물입니다. 오래오래 함께해 주세요.','연봉 대박 나길 바랍니다. 그럴 자격 충분합니다.','이 기세 그대로 내년에도 부탁드립니다.','{age}세에 최고의 시즌, 앞으로가 더 기대됩니다.','{wpn}, 리그 최고 수준이었습니다.','꾸준함이 만든 커리어하이. 박수 보냅니다.']},
 slump:{kg:['연봉 {sal} 받고 {rec}? 이게 맞냐 ㅋㅋ','{nm} 먹튀 확정이노','{wpn} 어디 갔냐 진짜','{tm} 프런트 {nm} 계약 누가 했노','2군 보내라 제발','{riv} 팬들만 신났노 ㅋㅋ','{age}살인데 벌써 에이징커브 옴?','{no}번 유니폼 산 거 환불되냐'],
  town:['{rec}. 몸 상태에 문제가 있는 건 아닌지 걱정됩니다.','연봉 {sal|을|를} 생각하면 아쉬운 시즌입니다.','{wpn|이|가} 예전 같지 않습니다. 겨울에 원인을 찾아야겠네요.','한 시즌 부진으로 판단하긴 이르지만, 반등이 꼭 필요합니다.','멘탈적으로 쫓기는 모습이 보였습니다.','{tm}도 플랜 B를 고민할 시점입니다.','기록만큼 내용도 좋지 않았던 게 더 걱정입니다.','+{age}세면 아직 반등할 시간은 충분합니다.'],
  fm:['{nm} 먹튀 논란 ㄹㅇ 할 말 없음','{sal} 받고 {rec} ㅋㅋㅋ 연봉 루팡','{wpn} 실종 사건','{tm} 팬인데 {nm} 나오면 채널 돌림','내년에도 이러면 진짜 끝이다','{riv} 팬들이 {nm} 고맙다고 함 ㅋㅋ','계약할 때 박수 친 사람 손 들어봐','+그래도 {nm} 내년엔 반등할 거라 믿는다'],
  news:['연봉 {sal}에 걸맞은 활약을 보여주길 바랍니다.','{rec}, 본인도 많이 답답했을 겁니다.','팬들 실망이 큽니다. 내년엔 달라진 모습 기대합니다.','부상이 있다면 숨기지 말고 치료부터 하세요.','+{nm} 선수, 악플에 흔들리지 마세요.','{tm}의 중심이라면 책임감을 보여줘야 합니다.','이름값을 못 한 시즌이었습니다.','겨울에 독하게 준비하길 바랍니다.']},
 solo:{kg:['{tm} 소년가장 {nm} ㅠㅠ 혼자 다 한다','{nm} 빼면 {tm} 라인업 실화냐 ㅋㅋ','{rec} 찍었는데 팀은 하위권… 눈물 난다','{nm} 이러다 FA 때 딴 팀 간다 ㄹㅇ','{riv}였으면 우승 경쟁했다 ㅋㅋ','연봉 {sal}로 팀을 혼자 끌고 감','프런트 각성해라. {nm} 혼자 못 한다','{no}번 아니었으면 꼴찌 확정이었노'],
  town:['팀 성적과 무관하게 {nm} 선수 개인 기록은 리그 정상급이었습니다.','{rec}, 팀이 하위권이라 저평가된 시즌입니다.','{tm|이|가} 반등하려면 {nm} 선수 주변을 채워줘야 합니다.','혼자 짊어진 부담이 기록 이면에 보입니다.','FA를 앞두고 있다면 구단은 비상입니다.','리빌딩의 중심축으로 손색없습니다.','{wpn}만큼은 리그 어디에 내놔도 상위권입니다.','이런 선수에게 가을야구를 경험시켜 주지 못하는 게 아쉽네요.'],
  fm:['{nm} 소년가장 ㄹㅇ ㅠㅠ','{tm} 경기 = {nm} 하이라이트 + 나머지 패배','{rec} 찍고 팀은 하위권 ㅋㅋ 인생 쓰다','{nm} 탈출해 ㅋㅋ 너 정도면 어디든 감','프런트야 {nm} 좀 도와줘라','{riv} 팬: {nm} 우리 팀 오면 우승인데','{wpn} 하나로 팀 먹여 살림','{nm} 없었으면 진짜 볼 맛 없었다'],
  news:['팀은 어려웠지만 {nm} 선수 덕분에 야구 볼 맛이 났습니다.','혼자서 고군분투한 {nm} 선수, 고생 많았습니다.','구단은 {nm} 선수를 위해서라도 전력 보강해 주세요.','{rec}, 팀 성적 때문에 묻히기엔 아까운 시즌입니다.','{tm}의 희망은 {nm} 선수입니다.','내년엔 꼭 가을야구에서 보고 싶습니다.','지는 경기에서도 최선을 다하는 모습 감동입니다.','이런 선수가 있으니 팬들이 떠나지 않는 겁니다.']},
 move:{kg:['{prev}에서 온 {nm}, {tm} 와서 날아다니노 ㅋㅋ','{prev} 팬들 지금 배 아프겠노','연봉 {sal} 값은 하노 ㄹㅇ','이적생 {nm} 적응 끝났다 ㅋㅋ','{tm} 유니폼 {nm}한테 생각보다 잘 어울리노','{no}번 새 유니폼 벌써 샀다','{prev} 시절보다 더 잘하는 거 실화냐','프런트 이번 영입은 칭찬한다'],
  town:['{prev}에서 {tm|으로|로} 둥지를 옮긴 효과가 확실합니다.','새 팀 적응이 빨랐던 게 가장 큰 수확입니다.','연봉 {sal} 값은 충분히 했습니다.','{prev} 시절 쌓은 경험이 새 팀에서 빛나고 있습니다.','{rec}, 이적 첫 시즌으로는 성공적입니다.','{tm} 라커룸에 빠르게 녹아든 모습이 보기 좋습니다.','{prev} 입장에선 아쉬운 이적이 됐겠네요.','이적 평가는 3년은 지켜봐야 하지만 출발은 좋습니다.'],
  fm:['{prev} 출신 {nm}, {tm}에서 미쳤다 ㅋㅋ','{prev} 팬들 반응 궁금하다 ㅋㅋ','{sal} 값 한다 인정? 어 인정','이적생 {nm} 우리 팀 복덩이','친정 {prev} 상대로 터지는 거 국룰','{nm} 데려온 프런트 상 줘라','{tm} 유니폼이 더 잘 어울림 ㅋㅋ','{no}번 {nm} 새 응원가 중독됨'],
  news:['새 팀에서도 좋은 활약 기대합니다, {nm} 선수!','{prev} 팬들도 여전히 응원하고 있을 겁니다.','{tm}에서 새로운 전성기를 열길 바랍니다.','이적 후에도 변함없는 모습 보기 좋습니다.','{rec}, 이적 첫해에 훌륭합니다.','어느 유니폼을 입든 {nm} 선수는 {nm} 선수입니다.','{prev} 시절 추억도 고맙고, 새 출발도 응원합니다.','연봉 {sal}, 그 이상의 가치를 보여주세요.']},
 vet:{kg:['{age}살 {nm} 아직도 {rec} ㄷㄷ','노장은 죽지 않는다 ㄹㅇ','{nm} 몸 관리 비법 공개해라 ㅋㅋ','{wpn} 아직 살아있노','{tm} 정신적 지주 {nm}','은퇴 얘기 꺼낸 놈 나와라 ㅋㅋ','{riv} 어린 애들 {nm}한테 혼나는 거 웃기노','{no}번 영구결번 가자 이제'],
  town:['{age}세에 {rec}. 자기 관리의 표본입니다.','세월이 무색한 {wpn}입니다.','후배들에게 좋은 본보기가 되고 있습니다.','출전 관리만 잘하면 한두 시즌은 더 충분합니다.','베테랑의 존재감은 기록 이상입니다.','{tm} 라커룸의 리더 역할도 큽니다.','에이징 커브를 거스르는 보기 드문 사례입니다.','이런 노장이 있어야 팀이 단단해집니다.'],
  fm:['{age}살 {nm} ㄹㅇ 회춘함','노장 투혼 인정? 어 인정','{nm} 아직 {rec} 찍는 거 실화?','{wpn} 나이 안 먹음 ㅋㅋ','{tm}의 살아있는 역사','은퇴하지 마 {nm} ㅠㅠ','젊은 애들보다 {nm|이|가} 더 잘함 ㅋㅋ','{nm} 마흔까지 가자'],
  news:['{age}세의 투혼, 정말 존경스럽습니다.','나이는 숫자에 불과하다는 걸 증명했습니다.','다치지 말고 오래오래 뛰어주세요.','{nm} 선수의 꾸준함에 박수를 보냅니다.','후배들이 보고 배워야 할 선수입니다.','{tm}의 레전드, 마지막까지 응원합니다.','{rec}, 이 나이에 이 기록이라니 대단합니다.','은퇴는 아직 멀었습니다!']},
 home:{kg:['{nm} 돌아왔다!!! 미쳤노 ㅋㅋㅋ','#{no} 다시 단다고? 프런트 오늘만큼은 칭찬한다','빅리그 물 먹고 온 {nm} 클래스 기대된다 ㄹㅇ','{prev} 시절 하이라이트 다시 보는 중 ㅋㅋ','{riv} 팬들 벌써 떨고 있노','복귀 첫 경기 예매 성공함 ㅠㅠ'],
  town:['비워 둔 #{no}번을 다시 단다니, 구단이 예우를 제대로 갖췄네요.','빅리그 경험이 {tm} 젊은 선수들에게 큰 자산이 될 겁니다.','{wpn|이|가} 빅리그에서 더 다듬어졌는지 확인해 보고 싶습니다.','친정팀 통산 시즌이 이어지니 영구결번 이야기도 다시 나오겠네요.','복귀 계약 규모를 보면 구단의 기대치가 분명합니다.','돌아온 레전드, 남은 커리어가 더 중요해졌습니다.'],
  fm:['{nm} 컴백 ㄹㅇ 실화냐','#{no} 유니폼 다시 꺼냄 ㅋㅋ','빅리거 {nm} 친정 복귀 인정? 어 인정','{tm} 이번 겨울 승자임','영구결번 루트 다시 열렸다','복귀 기자회견 보다 울었다'],
  news:['돌아와 줘서 고맙습니다, {nm} 선수!','빅리그에서 고생 많았습니다. 이제 집에서 편하게 뛰어 주세요.','#{no}번을 비워 둔 구단도, 돌아온 선수도 멋집니다.','{tm} 팬으로서 오늘이 최고의 날입니다.','어린 선수들에게 좋은 본보기가 되길 바랍니다.','다시 {tm} 유니폼을 입은 모습, 너무 반갑습니다.']},
 tour:{kg:['{nm} 은퇴 투어 직관 갔다가 펑펑 울었다','{no}번 없는 {tm} 상상이 안 되노','마지막 시즌에도 {rec} ㄷㄷ 레전드는 레전드','{riv} 팬들도 기립박수 치더라 ㄹㅇ','영구결번 안 하면 프런트 가만 안 둔다','{nm} 은퇴식 티켓팅 실패함 ㅠㅠ','{wpn} 이제 못 본다니 ㅠㅠ','고마웠다 {nm}. 니 덕에 야구 봤다'],
  town:['한 시대가 저물어 갑니다. 고생 많았습니다, {nm} 선수.','은퇴 시즌에도 {rec}. 박수 칠 때 떠나는 모범입니다.','{no}번, {tm} 역사에 길이 남을 번호입니다.','원정 구장마다 이어진 기립박수가 커리어를 말해줍니다.','지도자로 돌아오는 날을 기다리겠습니다.','{wpn}, 한국 야구사에 남을 무기였습니다.','마지막까지 품격을 지킨 선수였습니다.','{age}세까지 그라운드를 지킨 것만으로도 존경받을 일입니다.'],
  fm:['{nm} 은퇴 투어 ㅠㅠ 눈물 버튼','{no}번 영구결번 가즈아','마지막 시즌 {rec} ㅋㅋ 은퇴 미뤄라','{riv} 원정에서도 기립박수 실화냐','우리 세대 야구는 {nm|이었다|였다}','은퇴식 날 연차 냄','고마웠다 {nm} ㅠㅠ','{nm} 없는 내년 시즌 어떻게 보냐'],
  news:['{nm} 선수, 그동안 정말 고마웠습니다.','{tm} 팬으로서 행복했습니다. 수고 많으셨습니다.','제2의 인생도 응원합니다.','{no}번은 영원히 기억될 겁니다.','마지막 경기, 꼭 직관 가겠습니다.','한국 야구의 큰 별이 집니다.','{age}세까지 뛰어준 열정에 감사드립니다.','은퇴 후에도 야구장에서 자주 뵙길 바랍니다.']}};
const SIT_BAD={slump:true};
// 부진 시 크보갤 '자격증 따라' 밈
const CERT=[['{nm} 이제 야구 그만하고 컴활 따라','컴활 1급은 필기부터 떨어질 듯 ㅋㅋ','그래도 엑셀은 자기 기록 정리하느라 잘할 듯'],['{nm} 토익 따라 ㅋㅋ 그게 인생에 더 도움 됨','토익 500도 못 넘길 성적이노','토익은 점수라도 오르지'],['{nm} 지금이라도 지게차 따라 그게 현실적이다','지게차는 공 대신 팔레트라도 들어 올리지 ㅋㅋ','지게차 운전도 멘탈 필요함 ㅋㅋ'],['연봉 {sal} 받고 {rec}? {nm|아|야} 한국사 능력검정 따라','한능검 따면 {tm} 역사 공부라도 하겠노','역사에 남을 부진이긴 함 ㅋㅋ'],['{nm} 정보처리기사 따라 진심이다','{nm|이|가} 처리할 정보는 삼진 개수뿐이노','기사 필기 붙을 확률이 {nm} 반등 확률보다 높음'],['{nm} 운전면허라도 따라 ㅋㅋ 2군 출퇴근 하려면','버스 타도 됨 ㅋㅋ','장롱면허 각'],['{nm} 공인중개사 따서 {tm} 홈구장 근처 원룸이나 중개해라','부동산은 {nm}보다 잘 오르겠노 ㅋㅋ','중개 수수료가 연봉보다 나을 듯']];
function certMeme(V,avoid){const L=CERT.filter(x=>!avoid||!avoid.has(x[0]));if(!L.length)return null;const x=pick(L);if(avoid)avoid.add(x[0]);
 const c=chObj('kg',fillV(x[0],V),false);c.re=[{u:chUser('kg'),t:fillV(pick(x.slice(1)),V),like:ri(20,900)}];return c}
function sitComments(sit,k,V,avoid){const P=SIT[sit];if(!P)return [];avoid=avoid||new Set();
 return shuffle(Object.keys(CHN)).slice(0,k).map(c=>{if(c==='kg'&&sit==='slump'&&chance(.45)){const m=certMeme(V,avoid);if(m)return m}const s=pickT(P[c],V,avoid);if(!s)return null;const f=s[0];const good=f==='!'?false:f==='+'?true:!SIT_BAD[sit];return chObj(c,fillV(s.replace(/^[!+]/,''),V),good)}).filter(Boolean)}
// 인터뷰 직후: 발언을 직접 인용하는 반응
const IVR={
 humble:{kg:['"{q}" 이 멘트 개추 ㅋㅋ 인성 보소','{nm} 인터뷰 볼 때마다 정 간다 ㄹㅇ','"{q}" ← 이거 모범답안이노','겸손한 척이 아니라 진짜 겸손한 듯 ㅋㅋ "{q}"'],
  town:['"{q}" 이 말에 선수 성격이 다 드러나네요.','{nm} 선수 인터뷰는 늘 팀 얘기부터 하네요. 라커룸 분위기 좋을 듯.','이런 마인드면 오래 갑니다. "{q}" 인상 깊네요.'],
  fm:['"{q}" 크 인성 미쳤네','{nm} 인터뷰 ㄹㅇ 교과서임 ㅋㅋ "{q}"','"{q}" 팀퍼스트 인정? 어 인정'],
  news:['"{q}" 이런 선수가 잘돼야 합니다.','실력도 인성도 갖춘 선수. "{q}" 이 한마디에 팬 됐습니다.','"{q}" 겸손한 인터뷰 보기 좋습니다. {tm}의 복이네요.']},
 bold:{kg:['"{q}" 이거 박제함 ㅋㅋㅋ','{nm} 패기 ㅁㅊ ㅋㅋ "{q}" 이런 놈이 진짜 스타다','!"{q}" ㅋㅋ 못 하면 평생 놀림감이노','"{q}" {riv} 팬들 지금 부들부들하노 ㅋㅋ'],
  town:['!"{q}"… 자신감은 좋은데 부담도 될 것 같네요.','"{q}" 도발 인터뷰는 결과로 증명해야 멋있는 법이죠.','스타성은 확실히 있네요. "{q}" 기억해 두겠습니다.'],
  fm:['"{q}" ㅋㅋㅋ 상대 팀 팬들 부들부들','"{q}" 이게 낭만이지 ㅋㅋ 말한 거 지켜라','!"{q}" 캡처 완료. 시즌 끝나고 보자'],
  news:['"{q}" 당찬 각오 좋습니다. 결과로 보여주세요.','"{q}" 건방져 보일 수 있지만 이런 선수가 리그를 키웁니다.','!"{q}" 말이 앞서면 곤란합니다. 실력으로 증명하길.']},
 fan:{kg:['"{q}" 이거 듣고 시즌권 결제함 ㅋㅋ','{nm} 팬서비스 레전드 ㄹㅇ "{q}"','와 "{q}" 이 멘트 응원단장 해도 되겠노'],
  town:['"{q}" 팬을 아는 선수네요. 직관 갈 이유가 하나 더 생겼습니다.','{nm} 선수 팬서비스는 리그 최고 수준입니다. "{q}"'],
  fm:['"{q}" ㅠㅠ 이게 낭만야구다','팬서비스 장인 {nm} ㅋㅋ "{q}" 사인 받으러 간다','"{q}" 이 인터뷰 보고 유니폼 마킹 {nm|으로|로} 바꿈'],
  news:['"{q}" 팬을 생각하는 마음이 느껴집니다.','"{q}" 이런 선수 덕분에 야구장 갑니다. 고마워요 {nm}!','팬과 함께하는 선수, 오래오래 보고 싶습니다. "{q}"']},
 luck:{kg:['"{q}" ㅋㅋ 운이라기엔 너무 잘했는데','{nm} 실감 안 나는 표정 귀엽노 ㅋㅋ "{q}"'],
  town:['"{q}" 담백한 답변이네요. 부담 없이 하는 게 오히려 낫습니다.','"{q}" 본인은 운이라지만 기록이 실력을 말해주네요.'],
  fm:['"{q}" 겸손 오지네 ㅋㅋ','"{q}" 운도 실력임 ㄹㅇ'],
  news:['"{q}" 솔직한 답변이 좋네요.','"{q}" 부담 내려놓고 하던 대로만 해주세요.']},
 mil:{kg:['!"{q}" ㅋㅋㅋ 이거 평생 박제다','!군면제 인터뷰 실화냐 ㅋㅋㅋ "{q}"','+"{q}" 솔직하긴 하네 ㅋㅋ'],
  town:['!"{q}" 솔직함과 경솔함은 다릅니다.','!"{q}" 국가대표의 무게를 생각했으면 합니다.'],
  fm:['!"{q}" ㅋㅋㅋ 병무청 실시간 분노','!메달 따고 "{q}" 이 소리는 좀 ㅋㅋ'],
  news:['!"{q}" 군복무 중인 장병들은 어떤 마음일까요.','!"{q}" 실력은 인정하지만 발언은 실망입니다.']}};
function ivReact(style,k,V){const P=IVR[style]||IVR.humble,avoid=new Set();
 return shuffle(Object.keys(CHN)).slice(0,k).map(c=>{const s=pickT(P[c],V,avoid);if(!s)return null;const f=s[0];const good=f==='!'?false:f==='+'?true:style!=='mil';return chObj(c,fillV(s.replace(/^[!+]/,''),V),good)}).filter(Boolean)}
// 시즌 종료: 그해 인터뷰 발언을 되짚는 댓글
const IVF={bold:{g:['"{q}" 말한 대로 해냈노 ㅋㅋ','"{q}" 이 인터뷰 다시 보니 소름','"{q}" 입으로 한 약속, 기록으로 지켰다'],b:['"{q}" 이러더니 ㅋㅋㅋ 박제 다시 올림','"{q}"… 말이 너무 앞섰다','시즌 전 "{q}" 기억하는 사람?']},
 humble:{g:['"{q}" 그 겸손함 그대로 시즌도 잘 치렀네','인터뷰처럼 팀 먼저 생각한 시즌이었다. "{q}"'],b:['"{q}" 겸손한 건 좋은데 성적도 챙기자','"{q}" 말은 좋았는데 시즌은 아쉬웠다']},
 fan:{g:['"{q}" 그 약속 지켜줘서 고마워','"{q}" 팬서비스에 성적까지 완벽'],b:['"{q}" 팬들 생각한다면 내년엔 성적으로 보여줘','"{q}" 멘트는 좋았는데 경기력이…']},
 luck:{g:['"{q}" 운 아니고 실력이었다','"{q}" 부담 내려놓더니 진짜 잘했네'],b:['"{q}" 부담 내려놓은 건 좋은데…','"{q}" 편하게 하라 했더니 너무 편했나']},
 mil:{g:['군면제 논란 딛고 실력으로 증명했다'],b:['"{q}" 그 인터뷰 아직도 박제 중','군면제 발언 이후로 폼이 영…']}};
function ivFollow(n,perf,V){const L=n.lastIv,yd=n.yd;if(!L||!(L.year===yd.year||(L.kind==='draft'&&L.year===yd.year-1)))return [];if(perf===-1)return [];
 const ok=perf>=1,P=(IVF[L.style]||IVF.humble)[ok?'g':'b'];const c=pick(['kg','fm']);return [chObj(c,fillV(pick(P),Object.assign({},V,{q:L.q})),ok)]}
function careerHigh(n){const yd=n.yd;if(!yd||!yd.stats)return false;const prev=n.history.filter(h=>h.year!==yd.year&&h.level===yd.level&&h.stats).map(h=>h.stats.war);return prev.length>=2&&yd.stats.war>Math.max(...prev)}
let DIA_RE=null;function isDia(t){if(!DIA_RE){const all=[];Object.values(DIALECT).forEach(d=>['G','B','S'].forEach(k=>all.push(...d[k])));['G','B','S'].forEach(k=>all.push(...TIGERS_DIA[k]));DIA_RE=all.map(x=>new RegExp('^'+x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\\\{nm\\\}/g,'.+')+'$'))}return DIA_RE.some(r=>r.test(t))}
function labelCh(cs){const seen=new Set();return cs.filter(c=>c&&!seen.has(c.t)&&seen.add(c.t)).map(c=>{if(!c||c.ch)return c;const k=isDia(c.t)?'kg':pick(['kg','fm']);return Object.assign({},c,{u:chUser(k),ch:CHN[k],like:k==='news'?Math.max(c.like,ri(400,3000)):c.like})})}
function seasonSits(n,perf){const yd=n.yd,lv=yd.level,pro=isPro(lv),S=[];
 if(n.flags.farewell===yd.year&&pro)S.push('tour');
 if(yd.awards.some(a=>a.k==='intl'||a.k==='intlmedal'))S.push('intl');
 if(lv==='hs'&&perf>=1)S.push('hs');
 if(pro&&perf===0)S.push('slump');
 if(pro&&perf===2&&(yd.rank||0)>=7)S.push('solo');
 if(pro&&perf===2&&careerHigh(n))S.push('high');
 if(pro&&perf>=1&&prevTeamOf(n)&&n.news.some(s=>(s.startsWith(`${yd.year} `)||s.startsWith(`${yd.year-1} `))&&/FA 이적|트레이드|복귀 \d|빅리그 진출|NPB .* 입단/.test(s)))S.push('move');
 if(pro&&n.age>=34&&perf>=1&&!S.includes('tour'))S.push('vet');
 if(pro&&perf>=1&&n.flags.mpick===yd.year)S.push('pick');
 return S}
function seasonChComments(n,perf){const V=ivVars(n),S=seasonSits(n,perf),avoid=new Set();
 const out=[];S.slice(0,2).forEach((s,i)=>out.push(...sitComments(s,i===0?2:1,V,avoid)));
 return out.concat(ivFollow(n,perf,V))}
function streakOf(n,ks){const yd=n.yd,yrs=new Set(n.awards.filter(a=>ks.includes(a.k)&&a.year<yd.year).map(a=>a.year));let s=1;
 while(yrs.has(yd.year-s)){const h=n.history.find(x=>x.year===yd.year-s);if(!h||h.team!==yd.team)break;s++}return s}
function yearEndInterview(n){const yd=n.yd,lv=yd.level;if(!isPro(lv))return null;const aw=yd.awards.map(a=>a.k),perf=seasonPerf(n);
 if(aw.includes('ring')||aw.includes('ws')||aw.includes('jsring')){const s=streakOf(n,['ring','ws','jsring']);if(s>=2)return interviewEvent(n,'dynasty',{name:`${s}년 연속`})}
 if(aw.includes('mvp')||aw.includes('mlbmvp')||aw.includes('npbmvp')){const s=streakOf(n,['mvp','mlbmvp','npbmvp']);if(s>=2)return interviewEvent(n,'mvp2',{name:`${s}년 연속`})}
 if((aw.includes('ring')||aw.includes('ws')||aw.includes('jsring'))&&chance(.75))return interviewEvent(n,'champ',{});
 if((aw.includes('mvp')||aw.includes('mlbmvp')||aw.includes('npbmvp'))&&chance(.85))return interviewEvent(n,'mvp',{});
 const gg=yd.awards.find(a=>a.k==='gg'||a.k==='mlbgg');if(gg&&chance(.4))return interviewEvent(n,'gg',{name:gg.name});
 if(perf===2&&chance(.35))return interviewEvent(n,'year',{});return null}

// ================= 모드 2: 1라운더 데뷔 =================
function quickStart(f){const n=newGame(f);
 for(let g=1;g<=3;g++){n.grade=g;if(n.p.two)twoGrowth(n,'hs',1);else growth(n,'hs',1);for(let c=0;c<2;c++)applyCamp(n,campInfo(n).rec,0)}
 const tg=ri(54,64)-(n.p.two?6:0);let it=0;while(ovr(n.p)<tg&&it++<60)applyCamp(n,pick(campInfo(n).keys.filter(k=>k!==campInfo(n).mis)),0); // 일반 모드 고졸 1라운더와 비슷한 커리어 기댓값
 if(n.p.two){const p=n.p;n.p=hView(p);try{let j=0;while(ovr(n.p)<tg&&j++<60)applyCamp(n,pick(campInfo(n).keys.filter(k=>k!==campInfo(n).mis)),0)}finally{p.two.r=n.p.r;n.p=p}}
 n.year=2029;n.age=18;n.grade=3;n.stage='offs';n.flags.quick=true;n.news=[`2029 ${f.school} 졸업반. 고교 무대를 평정하고 드래프트를 기다린다.`];n.log=[{y:2029,t:`${f.school} 졸업반 · 드래프트 1라운드 후보`}];
 const slot=ri(1,10),order=shuffle(TEAMS.map(t=>t.id).filter(t=>t!==f.team));order.splice(slot-1,0,f.team);
 const ev0=draftEvent(n,'hs');const picks=ev0.data.picks.map((x,i)=>{const team=order[i%10];if(x.me)return null;return Object.assign({},x,{team})}).filter(Boolean).filter(x=>x.i!==slot);
 const me={i:slot,team:f.team,name:n.p.name,school:f.school,pos:n.p.type==='P'?'투수':(['LF','CF','RF'].includes(n.p.pos)?'외야수':n.p.pos==='C'?'포수':'내야수'),me:true};
 const all=[];let k=0;for(let i=1;i<=110;i++){if(i===slot)all.push(me);else{const x=picks[k++]||{name:randName(),school:pick(ALL_SCHOOLS),pos:'투수'};all.push(Object.assign({},x,{i,team:order[(i-1)%10]}))}}
 ev0.data={picks:all,my:slot,source:'hs'};n.queue=[ev0];return n}

// ================= 레전드 키우기 모드 =================
// 한 줄에 한 명씩 추가 (career: 실제 통산 기록 [항목, 값] 목록): draftType '고졸'|'대졸', draftAge(만 나이, 프로 1년 차 시작 나이), 고정 초기 능력치 r


// opts: {id, name, team, round(1~10), slot(1~10)}
function legendStart(opts){const L=LEGEND_BY[opts.id]||LEGEND_PRESETS[0];
 const nm=String(opts.name||L.name).trim().slice(0,8)||L.name,team=opts.team,round=clamp(+opts.round||1,1,10),slot=clamp(+opts.slot||1,1,10);
 const n=newGame({name:nm,no:L.hsNo||1,school:L.school,throws:L.throws,bats:L.bats,type:L.type,pos:L.pos,arch:L.arch,look:L.look,roll:{r:Object.assign({},L.r)}});
 n.p.pitches=L.type==='P'?[{n:(ARCH[L.arch].fast||'포심'),fast:true,lvl:0},...L.pitches.map(x=>({n:x,lvl:Math.round(30+L.r.brk*.25)}))]:[];
 n.flags.legend=L.id;n.flags.quick=true;
 const uni=L.draftType==='대졸';
 n.year=2029;n.age=L.draftAge;n.flags.ageHold=true; // 지명 당시 나이 그대로 프로 1년 차 시작
 if(uni){n.phase='univ';n.univ=L.univ;n.grade=4}else{n.grade=3}
 n.stage='offs';
 const from=uni?L.univ:L.school;
 n.news=[uni?`2029 ${L.univ} 4학년. 대학 무대를 평정하고 드래프트를 기다린다.`:`2029 ${L.school} 졸업반. 고교 무대를 평정하고 드래프트를 기다린다.`];
 n.log=[{y:2029,t:uni?`${L.univ} 졸업반 · 드래프트 지명 후보`:`${L.school} 졸업반 · 드래프트 지명 후보`}];
 const my=(round-1)*10+slot,order=shuffle(TEAMS.map(t=>t.id).filter(t=>t!==team));order.splice(slot-1,0,team);
 const picks=[];const pos=n.p.type==='P'?'투수':(['LF','CF','RF'].includes(n.p.pos)?'외야수':n.p.pos==='C'?'포수':'내야수');
 for(let i=1;i<=110;i++){const tm=order[(i-1)%10];
  if(i===my)picks.push({i,team:tm,name:n.p.name,school:from,pos,me:true});
  else picks.push({i,team:tm,name:randName(),school:chance(.7)?pick(ALL_SCHOOLS):pick(UNIVS),pos:pick(['투수','투수','투수','포수','내야수','내야수','외야수'])})}
 n.queue=[{id:uid(),type:'draft',who:'news',speaker:'KBO',title:`${n.year+1} KBO 신인 드래프트`,data:{picks,my,source:uni?'univ':'hs'},choices:[{act:'draftDone'}]}];
 return n}

// ================= 백업 코드 =================
function exportCode(){let save=null;try{save=JSON.parse(localStorage.getItem('mdrn_save'))}catch(e){}
 return 'MDRN1:'+btoa(unescape(encodeURIComponent(JSON.stringify({league:LEAGUE_DEFAULT,hall:loadHall(),save}))))}
function importCode(code){const t=String(code||'').trim().replace(/^MDRN1:/,'');const d=JSON.parse(decodeURIComponent(escape(atob(t))));
 if(!d||!d.hall||!d.hall.retired||!d.hall.hof)throw new Error('bad');saveHall(d.hall);
 if(d.save&&d.save.v===1)localStorage.setItem('mdrn_save',JSON.stringify(d.save));return d}

// ---- 기기 간 이어하기용 세이브 코드 (압축 + 암호화 + 체크섬) · 예전 MDRN1 코드도 읽는다 ----
const SC_KEY='road-to-legend';
function scXor(u8){const k=new TextEncoder().encode(SC_KEY);for(let i=0;i<u8.length;i++)u8[i]^=k[i%k.length]^((i*31)&255);return u8}
function b64u(u8){let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function unb64u(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
async function zpipe(u8,C){const s=new Blob([u8]).stream().pipeThrough(new C('deflate-raw'));return new Uint8Array(await new Response(s).arrayBuffer())}
function scSum(u8){let h=2166136261;for(let i=0;i<u8.length;i++){h^=u8[i];h=Math.imul(h,16777619)>>>0}return h.toString(36)}
async function makeSaveCode(save){if(save===undefined){try{save=JSON.parse(localStorage.getItem('mdrn_save'))}catch(e){save=null}}
 const raw=new TextEncoder().encode(JSON.stringify({v:2,league:LEAGUE_DEFAULT,hall:loadHall(),save:save||null}));let z=raw,tag='RTL2';
 if(typeof CompressionStream!=='undefined'){try{z=await zpipe(raw,CompressionStream);tag='RTL2Z'}catch(e){z=raw;tag='RTL2'}}
 return `${tag}-${scSum(z)}-${b64u(scXor(z.slice()))}`}
async function readSaveCode(code){const c=String(code||'').replace(/\s+/g,'');if(!/^RTL2/.test(c))return importCode(c);
 const m=c.match(/^(RTL2Z?)-([0-9a-z]+)-([A-Za-z0-9_-]+)$/);if(!m)throw new Error('bad');let z=scXor(unb64u(m[3]));if(scSum(z)!==m[2])throw new Error('sum');
 if(m[1]==='RTL2Z'){if(typeof DecompressionStream==='undefined')throw new Error('nozip');z=await zpipe(z,DecompressionStream)}
 const d=JSON.parse(new TextDecoder().decode(z));if(!d||!d.hall||!d.hall.retired||!d.hall.hof)throw new Error('bad');saveHall(d.hall);
 if(d.save&&d.save.v===1)localStorage.setItem('mdrn_save',JSON.stringify(d.save));return d}

// ================= 저장 안전장치 · 클라우드 이어하기 코드 (20261202e) =================
// 브라우저마다(카톡 인앱 / 크롬 / 사파리) 저장 공간이 따로라서, 10자리 이어하기 코드로 Firestore cloud_saves/{코드}에 저장해 어디서든 이어간다.
const IS_KAKAO=typeof navigator!=='undefined'&&/KAKAOTALK/i.test(navigator.userAgent||'');
const STORE_OK=(()=>{try{const k='__mdrn_t';localStorage.setItem(k,'1');const ok=localStorage.getItem(k)==='1';localStorage.removeItem(k);return ok}catch(e){return false}})();
try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}catch(e){} // 브라우저가 저장소를 임의로 지우지 않도록 요청
const CS_AB='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// 일부 인앱 브라우저·설정은 브라우저를 닫을 때 localStorage만 비우기도 해서, 세이브를 IndexedDB에도 한 벌 더 둔다
const IDB={p:null};
function idbOpen(){if(IDB.p)return IDB.p;IDB.p=new Promise((ok,no)=>{try{const r=indexedDB.open('mdrn',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}catch(e){no(e)}}).catch(()=>{IDB.p=null;return null});return IDB.p}
async function idbSet(k,v){const db=await idbOpen();if(!db)return;try{const t=db.transaction('kv','readwrite');if(v==null)t.objectStore('kv').delete(k);else t.objectStore('kv').put(v,k)}catch(e){}}
async function idbGet(k){const db=await idbOpen();if(!db)return null;return new Promise(ok=>{try{const r=db.transaction('kv','readonly').objectStore('kv').get(k);r.onsuccess=()=>ok(r.result==null?null:r.result);r.onerror=()=>ok(null)}catch(e){ok(null)}})}
const ckGet=()=>{try{const m=document.cookie.match(/(?:^|; )mdrn_cloud=([A-Z2-9]{10})/);return m?m[1]:''}catch(e){return ''}};
const ckSet=id=>{try{document.cookie='mdrn_cloud='+(id||'')+'; path=/; SameSite=Lax; max-age='+(id?63072000:0)+(location.protocol==='https:'?'; Secure':'')}catch(e){}};
const csGet=()=>{let v='';try{v=localStorage.getItem('mdrn_cloud')||''}catch(e){}if(!/^[A-Z2-9]{10}$/.test(v)){v=ckGet();if(v)try{localStorage.setItem('mdrn_cloud',v)}catch(e){}}return /^[A-Z2-9]{10}$/.test(v)?v:''};
const csSet=id=>{try{if(id)localStorage.setItem('mdrn_cloud',id);else localStorage.removeItem('mdrn_cloud')}catch(e){}ckSet(id);idbSet('cloud',id||null)};
const csFmt=id=>id?id.slice(0,5)+'-'+id.slice(5):'';
const csParse=v=>{const t=String(v||'').toUpperCase().replace(/[\s-]/g,'');return /^[A-Z2-9]{10}$/.test(t)?t:''};
function csNew(){const u=new Uint8Array(10);if(window.crypto&&crypto.getRandomValues)crypto.getRandomValues(u);else for(let i=0;i<10;i++)u[i]=Math.random()*256;return Array.from(u,b=>CS_AB[b&31]).join('')}
const lsTs=()=>{try{return +localStorage.getItem('mdrn_save_ts')||0}catch(e){return 0}};
const csErr=e=>e&&e.message==='nofb'?'서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.':e&&e.code==='permission-denied'?'서버 저장이 아직 열려 있지 않아요. (관리자 설정이 필요해요)':'서버 저장에 실패했어요. 잠시 뒤 다시 시도해 주세요.';
async function csPush(id,save){const F=await fbDB();if(!F)throw new Error('nofb');const d=await makeSaveCode(save);const at=lsTs()||Date.now();
 await rkTO(F.fs.collection('cloud_saves').doc(id).set({d,at,ts:F.fv.serverTimestamp()}),10000);CS.st='ok';CS.last=Date.now();return at}
async function csPull(id){const F=await fbDB();if(!F)throw new Error('nofb');const s=await rkTO(F.fs.collection('cloud_saves').doc(id).get(),10000);
 if(!s.exists)return null;const x=s.data();return x&&typeof x.d==='string'?{d:x.d,at:Number(x.at)||0}:null}
async function csDecode(code){const c=String(code||'').replace(/\s+/g,''),m=c.match(/^(RTL2Z?)-([0-9a-z]+)-([A-Za-z0-9_-]+)$/);if(!m)return null; // 부작용 없이 해독만
 let z=scXor(unb64u(m[3]));if(scSum(z)!==m[2])return null;if(m[1]==='RTL2Z'){if(typeof DecompressionStream==='undefined')return null;z=await zpipe(z,DecompressionStream)}
 const d=JSON.parse(new TextDecoder().decode(z));return d&&d.hall&&d.hall.retired&&d.hall.hof?d:null}
const CS={t:0,g:null,busy:false,st:'',last:0};
// 주소가 두 개(biginninglife.com / biginninglife-dc.pages.dev)면 브라우저는 저장 공간을 따로 쓴다.
// pages.dev로 들어오면 그 주소에 있던 세이브를 주소 뒤(#move=…, 서버로 전송되지 않음)에 실어 biginninglife.com으로 옮긴다.
const CANON_HOST='biginninglife.com',ALT_HOSTS=['biginninglife-dc.pages.dev','www.biginninglife.com'];
setTimeout(async()=>{try{if(typeof location==='undefined'||!ALT_HOSTS.includes(location.hostname))return;let tail='';
 try{const hasSave=!!localStorage.getItem('mdrn_save'),h=loadHall(),hasHall=Object.keys(h.retired||{}).length||(h.hof||[]).length;
  if(hasSave||hasHall||csGet())tail='#move='+(lsTs()||Date.now())+'~'+csGet()+'~'+await makeSaveCode(undefined)}catch(e){tail=''}
 location.replace('https://'+CANON_HOST+'/'+location.search+tail)}catch(e){}},0); // 스크립트가 다 읽힌 뒤 실행
function csQueue(g){if(!csGet())return;CS.g=g;clearTimeout(CS.t);CS.t=setTimeout(csFlush,6000)} // 진행할 때마다 6초 묶어서 자동 업로드
async function csFlush(){clearTimeout(CS.t);const id=csGet(),g=CS.g;if(!id||!g||CS.busy)return;CS.g=null;CS.busy=true;
 try{await csPush(id,g.phase!=='ended'?g:null)}catch(e){CS.st='fail';if(!CS.g)CS.g=g}CS.busy=false}
if(typeof document!=='undefined'&&document.addEventListener){document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')csFlush()});window.addEventListener('pagehide',()=>csFlush())}
function SaveNotice({ err }) {const [hide, setHide] = useState(false);
  if (hide || !(err || IS_KAKAO) || (!err && csGet())) return null;
  const ext = () => {location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href);};
  return React.createElement("div", { className: "card p-4 mt-3 border border-[#e5b34f]/60" },
  React.createElement("div", { className: "font-bold text-[15px]" }, err ? '⚠️ 이 브라우저에는 저장이 안 되고 있어요' : '💬 카카오톡 안에서 열었어요'),
  React.createElement("p", { className: "text-[13px] text-mute mt-1.5 leading-relaxed" }, err ? '사생활 보호(시크릿) 모드이거나 저장 공간이 막혀 있을 수 있어요. 이대로 창을 닫으면 진행이 사라져요. ☰ 메뉴 → [이어하기 코드]를 만들어 두면 서버에 자동 저장돼요.' : '카톡·크롬·사파리는 저장 공간이 서로 따로예요. 여기서 한 게임은 카톡에서만 이어져요. 다른 브라우저에서도 이어하려면 ☰ 메뉴 → [이어하기 코드]를 만들어 두세요.'),
  React.createElement("div", { className: "grid grid-cols-2 gap-2 mt-3" }, IS_KAKAO ? React.createElement("button", { className: "btn btn-g !h-10 !text-[13px]", onClick: ext }, '기본 브라우저로 열기') : React.createElement("span", null), React.createElement("button", { className: "btn btn-g !h-10 !text-[13px]", onClick: () => setHide(true) }, '닫기')));}

// ================= ① 승부처 미니게임 =================
// 대상 경기: 한국시리즈 6·7차전, 월드시리즈·재팬시리즈 최종전(별도 카드), WBC·올림픽·프리미어12 결승 (경기 승패 = 미니게임 결과, 확률은 기존과 동일)
// 발동 이닝: 8회초 이후 (8회초·8회말·9회초·9회말·연장)
//  타자: 원정이면 8·9회초(연장 10회초), 홈이면 8·9회말(연장 10회말) · 동점~3점 차 열세 · 득점권/만루
//  선발·중간계투: 8회 수비(홈 8회초 / 원정 8회말) · 동점~2점 차 리드 · 주자 출루 · 홀드/승리 투수 요건
//  마무리: 홈 9회초 / 원정 9회말 · 1~3점 차 리드 세이브 상황
const resItem=r=>{const md=/금메달|우승/.test(r.txt)?'big':/메달|준우승/.test(r.txt)?'mile':'down';return {t:`${r.txt}${/!$/.test(r.txt)||md==='down'?'':'!'}`,k:md}};
function spread9(t,k){const a=Array(9).fill(0);for(let r=0;r<t;r++)a[ri(0,k-1)]++;return a}
const halfTxt=h=>`${Math.floor((h-1)/2)+1}회${h%2?'초':'말'}`;
const RUN_TXT={1:H=>H?'2루':pick(['1루','2루']),2:()=>pick(['1·3루','2·3루','1·2루']),3:()=>'만루'};
// 반 이닝 h(1=1회초, 18=9회말, 19=10회초…)에 득점 넣기 · 초=원정(o), 말=홈(m)
function innPut(I,h,r){const i=Math.floor((h-1)/2);while(I.o.length<=i){I.o.push(0);I.m.push(0)}(h%2?I.o:I.m)[i]+=r}
function innSpread(I,side,t,h0,maxH){const hs=[];for(let h=1;h<h0&&h<=(maxH||99);h++)if((h%2===1)===(side==='o'))hs.push(h);for(let r=0;r<t;r++)innPut(I,pick(hs),1)}
function clutchPend(n,kind,label,home){const p=n.p,H=p.type==='H';if(home===undefined)home=chance(.5);
 const I={o:Array(9).fill(0),m:Array(9).fill(0),x:false,home},my=home?'m':'o',op=home?'o':'m',base=ri(1,4);let h0,d,r,rt,outs=chance(.6)?2:1,sit,role,cl=false;
 if(H){role='H';
  if(chance(.22)){d=home?ri(0,2):0;h0=home?20:19;innSpread(I,my,base,19,18);innSpread(I,op,base,19,18);if(d)innPut(I,19,d)}
  else{d=ri(0,3);h0=home?pick([16,18,18]):pick([15,17,17]);innSpread(I,my,base,h0);innSpread(I,op,base+d,h0)}
  r=d>=2?3:d===1?ri(2,3):ri(1,3);
  rt=RUN_TXT[r](true);sit=`${halfTxt(h0)} ${outs}사 ${rt}, ${d?`${d}점 차로 뒤져 있다`:'동점 상황'}. ${home?'홈 관중이 모두 일어섰다.':'원정 응원석만 목이 터져라 외친다.'} ${d?(home&&h0>=18?'한 방이면 끝내기 역전이다.':'여기서 뒤집어야 한다.'):(home&&h0>=18?'한 점이면 끝내기다.':'결승점이 필요하다.')}`}
 else{const CL=p.pos==='CL';cl=CL;role='P';
  if(CL){h0=home?17:18;d=ri(1,3)}else{h0=home?15:16;d=ri(0,2)}
  innSpread(I,my,base+d,h0);innSpread(I,op,base,h0);r=Math.min(3,Math.max(d,ri(1,2)));rt=RUN_TXT[r](false);
  sit=`${halfTxt(h0)} ${outs}사 ${rt}, ${d?`${d}점 차 리드`:'동점'}. ${CL?`${home?'홈':'원정'} 9회 세이브 상황, 아웃카운트 ${3-outs}개만 잡으면 경기가 끝난다.`:d?(p.pos==='SP'?'8회까지 버틴 선발, 승리 투수 요건이 걸린 승부처다.':'홀드가 걸린 승부처다.'):'동점 위기, 여기서 막아야 역전의 기회가 온다.'}`}
 const sum=a=>a.reduce((x,y)=>x+y,0),myS=sum(I[my]),opS=sum(I[op]);
 const g={pend:kind,label,role,cl,home,half:h0,d,r,rt,outs,innTxt:halfTxt(h0),sit:`${label} · ${sit}`,my:myS,op:opS,win:null,perf:0,line:`${halfTxt(h0)} 승부처`,inn:I};
 g.box=castBox(n,g);return g}
// ---- 중계 화면용 오늘 경기 기록 (승부처 경기 전용 · 결과 확률과 무관한 연출 데이터) ----
const PA_TXT={'1B':['좌전 안타','중전 안타','우전 안타','내야 안타'],'2B':['좌중간 2루타','우익선상 2루타'],HR:['솔로 홈런','홈런'],BB:['볼넷','볼넷 출루'],K:['헛스윙 삼진','루킹 삼진'],OUT:['유격수 땅볼','중견수 뜬공','2루수 땅볼','좌익수 뜬공','3루수 직선타']};
function castBox(n,g){const p=n.p,st=(n.yd&&n.yd.stats)||{},I=g.inn,h0=g.half,my=g.home?'m':'o',runsAt=h=>{const i=Math.floor((h-1)/2);return ((h%2?I.o:I.m)[i])||0};
 if(g.role==='H'){const o=ovr(p),order=o>=80?pick([3,4]):o>=70?pick([2,3,5]):pick([6,7,8]);
  const avg=st.AB?st.H/st.AB:.27,bb=st.PA?st.BB/st.PA:.08,so=st.PA?st.SO/st.PA:.18,hrp=st.H?st.HR/st.H:.1,pas=[];
  const offH=i=>g.home?2*i:2*i-1,i0=Math.floor((h0-1)/2)+1;let inn=order<=4?1:2;
  while(inn<i0){const h=offH(inn),runs=runsAt(h),x=Math.random(),boost=runs?.12:0;let res;
   if(x<bb)res='BB';else if(x<bb+clamp(avg+boost,.1,.6)){res=runs&&chance(hrp*1.3)?'HR':chance(.2)?'2B':'1B'}else res=chance(so/(1-bb-avg)*.9)?'K':'OUT';
   const rbi=res==='HR'?ri(1,Math.max(1,runs)):runs&&(res==='1B'||res==='2B')&&chance(.6)?ri(1,runs):0,sc=res==='HR'?1:(res!=='K'&&res!=='OUT'&&runs>rbi&&chance(.5))?1:0;
   pas.push({h,res,rbi,r:sc,t:pick(PA_TXT[res])});inn+=chance(.5)?2:3}
  return {kind:'H',order,pos:POS[p.pos]||posLabel(p),pas}}
 const role=g.cl?'CL':p.pos==='SP'?'SP':p.pos||'SU',inns=[];
 if(role==='SP'){const k9=st.outs?st.SO*27/st.outs:7.5;for(let h=g.home?1:2;h<h0;h+=2){const R=runsAt(h);inns.push({h,R,H:R+ri(0,R?1:2),BB:chance(.3)?1:0,K:Math.min(3,Math.round(k9/9*rnd(.5,1.5))),P:ri(11,17)+R*6,outs:3})}}
 if(role==='SP'&&g.outs)inns.push({h:h0,R:0,H:Math.min(g.r,2),BB:g.r>2?1:0,K:ri(0,g.outs),P:ri(8,14),outs:g.outs,pre:true});
 return {kind:'P',role,inns,entry:h0,req:role==='CL'?'세이브 요건':g.d?(role==='SP'?'승리투수 요건':'홀드 요건'):'동점 승부'}}
function castFin(g,res,runs,tbH){const B=g.box;
 if(B.kind==='H'){const hit=['hr','hit','h2'].includes(res.how),K=res.how==='hk'||res.how==='hkr';B.fin={h:g.half,res:res.how==='hr'?'HR':res.how==='h2'?'2B':hit?(runs>=2?'2B':'1B'):K?'K':'OUT',rbi:hit?runs:0,r:res.how==='hr'?1:0,t:res.how==='hr'?`${HR_N[runs]||''} 홈런`:res.how==='h2'?`${runs?runs+'타점 ':''}2루타`:hit?`${runs?runs+'타점 ':''}적시타`:K?'헛스윙 삼진':g.outs===1?'병살타':'내야 땅볼'};return}
 const ok=res.win,outs=ok?3-g.outs:0;const own=B.role==='SP'?runs:Math.max(res.how==='phr'?1:0,runs-(g.r||0));B.fin={h:g.half,R:ok?0:own,H:['pwl','phr','psh','psl','pdf'].includes(res.how)?1+(res.how==='pwl'?1:0):0,BB:res.how==='pwh'||res.how==='pwl'?1:0,K:res.how==='pk'&&g.outs===2?1:0,P:ri(5,11),outs,inh:g.outs};
 B.dec=ok?(B.role==='CL'?'세이브':B.role==='SP'?'승리투수':g.d?'홀드':(tbH?'승리투수':'홀드')):(B.role==='CL'||g.d?'블론세이브 · 패전투수':'패전투수')}
const CLUTCH_SIT={H:'9회말 1사 1·3루, 한 점 차로 뒤져 있다. 끝내기냐, 시리즈 종료냐.',P:'9회말 1사 1·2루, 한 점 차 리드. 아웃카운트 두 개만 잡으면 끝난다.'}; // 예전 세이브 호환
const CL_TXT={hr:['끝내기 스리런 홈런!'],hit:['끝내기 역전 적시타!'],h2:['끝내기 2루타!'],hk:['삼진, 경기 종료.'],hout:['병살타로 경기 종료.'],hkr:['삼진… 그런데 다음 타자가 해냈다!'],hor:['범타… 그런데 다음 타자가 해냈다!'],pk:['삼진! 경기 끝!'],pwh:['위기를 넘겼다!'],psh:['안타는 맞았지만 지켜냈다!'],psl:['안타 한 방에 동점…'],pdf:['수비가 살렸다!'],pwl:['끝내기 적시타를 맞았다…'],phr:['끝내기 피홈런…']};
// 승부처 확률 (성공 이후)
// 타자: 홈런=무조건 승리 · 2루타 승리 .9 · 안타 승리 .75 · 삼진·범타여도 동료가 해결 .15
// 투수: 내 공(own) 성공=삼진 승리, 실패=무조건 피홈런 · 포수 리드(lead) 성공=삼진 .65 / 안타 .35(그중 지켜냄 .6), 실패=적시타(수비가 살림 .25)
const CLP={dbl:.35,win1:.75,win2:.9,rescue:.15,leadK:.65,hold:.6,def:.25};
function clutchOutcome(n,role,inp){const m=n.p.r.clutch,b=clamp(.4+(m-60)*.005,.3,.62);let how,win;
 if(role==='H'){let A,ok;if(!inp){A=chance(.4);ok=chance(A?b-.12:b+.12)}else{A=inp.mode==='A';ok=inp.z==='hit'}
  if(A){if(ok){how='hr';win=true}else{win=chance(CLP.rescue);how=win?'hkr':'hk'}}
  else if(ok){how=chance(CLP.dbl)?'h2':'hit';win=chance(how==='h2'?CLP.win2:CLP.win1)}
  else{win=chance(CLP.rescue);how=win?'hor':'hout'}}
 else{let own,z;if(!inp){own=chance(.3);z=chance(own?b-.12:b+.1)?'perfect':pick(['early','late'])}else{own=inp.mode==='own';z=inp.z}
  if(own){if(z==='perfect'){how='pk';win=true}else{how='phr';win=false}}
  else if(z==='perfect'){if(chance(CLP.leadK)){how='pk';win=true}else{win=chance(CLP.hold);how=win?'psh':'psl'}}
  else{win=chance(CLP.def);how=win?'pdf':'pwl'}}
 return {how,win,txt:pick(CL_TXT[how]),auto:!inp}}
// 승부처 이후 이닝 마무리: 남은 반 이닝은 무득점, 동점이면 승자 쪽 다음 공격에 결승점 1점 · 9회 이후 승부가 갈리면 종료
function innFinish(g,h0,winSide){const I=g.inn,sum=a=>a.reduce((x,y)=>x+y,0);let h=h0,tb=0,tbH=0;
 for(let z=0;z<12;z++){const i=Math.floor((h-1)/2),top=h%2===1,A=sum(I.o),M=sum(I.m);
  if(!top&&i>=8&&A!==M)break;if(top&&i>=8&&M>A){I.x=true;break}
  h++;innPut(I,h,0);if(!tb&&sum(I.o)===sum(I.m)&&((h%2===1)===(winSide==='o'))){innPut(I,h,1);tb=1;tbH=h}}
 const my=g.home?'m':'o';g.my=sum(I[my]);g.op=sum(I[g.home?'o':'m']);g.endH=h;return tbH}
const HR_N={1:'솔로',2:'투런',3:'스리런',4:'만루'};
function clutchSettle(g,res){const H=g.role==='H',my=g.home?'m':'o',op=g.home?'o':'m',h0=g.half||18;
 if(!g.inn.o.length){g.inn.o=Array(9).fill(0);g.inn.m=Array(9).fill(0)}
 if(g.half==null){g.half=18;g.d=1;g.r=2;g.outs=1;g.innTxt='9회말';g.cl=!H} // 예전 세이브 호환
 const d=g.d,r=g.r,walkHalf=g.home&&h0%2===0&&h0>=18;let runs=0,txt;
 if(H){if(res.how==='hr')runs=r+1;else if(res.how==='hit'||res.how==='h2'){runs=res.win?Math.max(d+1,Math.min(r,res.how==='h2'?r:d+1)):Math.min(d,r)}else if(res.win)runs=d+1;if(runs)innPut(g.inn,h0,runs)} // 안타·2루타도 못 이기면 동점까지 · 삼진·범타여도 동료가 해결하면 결승점
 else{if(!res.win)runs=res.how==='phr'?r+1:res.how==='psl'?Math.max(d,1):d+1;else if(res.how==='psh'||res.how==='pdf')runs=Math.max(0,d-1);if(runs)innPut(g.inn,h0,runs)}
 const winSide=res.win?my:op,tbH=innFinish(g,h0,winSide),walk=g.home&&g.endH%2===0&&g.endH>=18&&res.win&&(H?g.endH===h0:tbH===g.endH),lostWalk=!g.home&&!res.win&&g.endH%2===0&&g.endH>=18;
 const it=g.innTxt,lead=H&&runs>d?(d?'역전':'결승'):'';
 if(H){txt=res.how==='hr'?`${it} ${g.outs}사 ${g.rt||(r===3?'만루':'득점권')}, 노림수 적중! 담장을 넘기는 ${walkHalf?'끝내기 ':''}${lead} ${HR_N[runs]||''} 홈런!`
  :res.how==='hit'?`${it}, 끈질긴 승부 끝에 ${runs>r?'싹쓸이 적시타에 상대 송구 실책까지! 타자 주자마저 홈인':runs>=2?`${runs}타점 ${lead} 적시타`:`${lead} 적시타`}!${walkHalf?' 끝내기!':''}`
  :res.how==='h2'?`${it}, 끈질긴 승부 끝에 외야를 가르는 ${runs>=2?`${runs}타점 `:''}${lead} 2루타!${walkHalf&&res.win?' 끝내기!':''}`
  :res.how==='hk'?`${it} 풀스윙… 헛스윙 삼진${g.outs===1?', 다음 타자마저 범타':''}. 찬스가 날아갔다.`
  :res.how==='hkr'?`${it} 풀스윙… 헛스윙 삼진. 고개를 떨군 채 더그아웃으로 들어오는데, 다음 타자가 초구를 받아쳐 ${runs}타점 ${walkHalf?'끝내기 ':''}적시타! 동료들이 나를 끌어안았다.`
  :res.how==='hor'?`${it}, 방망이 끝에 걸린 타구가 내야 정면. 아웃. 그런데 다음 타자가 끈질기게 버틴 끝에 ${runs}타점 ${walkHalf?'끝내기 ':''}적시타! 덕아웃이 뒤집어졌다.`
  :`${it}, 방망이 끝에 걸린 타구가 내야 정면. ${g.outs===1?'병살타':'평범한 땅볼'}로 이닝 종료.`;
  if((res.how==='hit'||res.how==='h2')&&!res.win)txt=`${it}, 끈질긴 승부 끝에 ${res.how==='h2'?'2루타':'적시타'}! ${runs?`${runs}점을 따라붙어 `:''}${d>0&&runs>=d?'동점을 만들었다. 하지만 ':'하지만 '}`+(tbH?`${halfTxt(tbH)}에 결승점을 내줬다.`:'뒤를 이은 타자들이 침묵했다.');
  else if(!res.win&&tbH)txt+=` 결국 ${halfTxt(tbH)}에 결승점을 내줬다.`;else if(!res.win)txt+=' 이후 반격은 없었다.'}
 else{const end=g.cl;txt=res.how==='pk'?`${it} 혼신의 한 구! ${g.outs===1?'병살타 유도':'헛스윙 삼진'}${end?', 경기 끝!':', 이닝 종료!'}`
  :res.how==='pwh'?`${it} 볼넷으로 위기가 커졌다… 그래도 마지막 힘을 짜낸 공이 ${g.outs===1?'병살타로':'범타로'} 이어졌다. 지켜냈다!`
  :res.how==='psh'?`${it} 포수 미트를 믿고 던진 공. 빗맞은 타구가 외야 앞에 떨어졌다. ${runs?`${runs}실점은 했지만 `:'주자는 3루에서 멈췄다. '}다음 타자를 범타로 잡고 지켜냈다!`
  :res.how==='psl'?`${it} 포수 미트를 믿고 던졌지만, 타자가 받아쳤다. 안타 한 방에 ${d?'동점':'실점'}…`
  :res.how==='pdf'?`${it} 공이 손에서 빠졌다. 맞는 순간 안타라 생각했는데, 외야수의 레이저 송구가 홈에서 주자를 잡아냈다! 수비가 살렸다!`
  :res.how==='pwl'?`${it} 공이 손에서 일찍 빠졌다. 볼넷 뒤 ${runs}실점 ${lostWalk?'끝내기 ':''}적시타…`
  :`${it} 너무 세게 쥐었다. 한가운데 몰린 공이 담장을 넘어간다. ${lostWalk?'끝내기 ':''}${HR_N[runs]||''} 피홈런…`;
  if(res.win&&tbH)txt+=` 그리고 ${halfTxt(tbH)} 결승점! 승리 투수가 됐다.`;else if(res.win&&!end&&g.d)txt+=' 리드를 지킨 채 마운드를 내려왔다.'}
 res.txt=txt;res.walk=walk;res.inn=it;if(g.box)castFin(g,res,runs,tbH);
 g.win=res.win;g.clutch=res;g.perf=res.win?.35:-.2;g.line=txt;delete g.pend;return g}
function findPend(n,id){for(const e of n.queue){if(e.id===id)return {e};if(e.type==='ticker')for(const mo of e.data.months)for(const it of mo.items)if(it.post&&it.post.id===id)return {e:it.post,tk:e}}return null}
function pendIds(e){if(!e)return [];if((e.type==='post'||e.type==='clutch')&&e.data.pend)return [e.id];
 if(e.type==='ticker')return e.data.months.flatMap(mo=>mo.items.filter(it=>it.post&&it.post.data.pend).map(it=>it.post.id));return []}
function settlePend(n){for(let z=0;z<4;z++){const ids=pendIds(n.queue[0]);if(!ids.length)return;clutchApply(n,ids[0],null)}}
function clutchApply(n,id,inp){const f=findPend(n,id);if(!f)return;const e=f.e,ins=[];
 if(e.type==='clutch'){const g=e.data.g;if(!g.pend)return;const res=clutchOutcome(n,g.role,inp);clutchSettle(g,res);e.data.pend=false;
  const K=e.data.kind,yd=n.yd,nm=K==='ws'?'월드시리즈':'재팬시리즈',pi=yd.notes.indexOf('PEND:'+e.id);
  const note=res.win?`10월 · ${nm} 7차전 ${g.innTxt} 승부처를 이겨냈다! ${nm} 우승`:`10월 · ${nm} 7차전 ${g.innTxt} 승부처에서 무너지며 준우승`;if(pi>=0)yd.notes[pi]=note;else yd.notes.push(note);
  if(res.win){yd.awards.push({name:`${nm} 우승`,k:K==='ws'?'ws':'jsring'});if(K==='js')n.npb.big=n.year;ins.push(interviewEvent(n,'champ'))}
  ins.push(clutchFeed(n,res,nm,res.win));n.queue.splice(1,0,...ins);return}
 const rs=e.data.rounds,S=rs[rs.length-1],g=S.games[S.games.length-1];if(!g||!g.pend)return;
 const res=clutchOutcome(n,g.role,inp);clutchSettle(g,res);
 if(e.cx){S.won=g.win;S.w=g.win?1:0;S.l=g.win?0:1;const iv=intlClose(n,e.cx.k,e,g.win?'금':'은');
  if(f.tk)f.tk.data.months.forEach(mo=>mo.items.forEach((it,i)=>{if(it.rid===e.id)mo.items[i]=resItem(e.res)}));
  if(iv)ins.push(iv);ins.push(clutchFeed(n,res,INTL[e.cx.k].name,g.win))}
 else{g.win?S.w++:S.l++;
  if(seriesRun(n,n.yd.stats,S)){seriesEnd(n,S);psClose(n,e.data);n.yd.post=e.data;
   if(e.data.champ){const mv=n.yd.awards.find(a=>a.k==='ksmvp');if(mv)ins.push(awardEv(n,mv,n.yd.stats));ins.push(interviewEvent(n,'champ'))}
   ins.push(clutchFeed(n,res,e.data.fname||'한국시리즈',e.data.champ))}
  else e.data.pend=true}
 n.queue.splice(1,0,...ins)}
function awardEv(n,x,st){const lv=n.yd&&n.yd.level;return {id:uid(),type:'award',who:'news',speaker:x.k==='gg'?'12월 골든글러브 시상식':x.k==='ksmvp'?'한국시리즈':lv==='mlb'?'MLB 어워즈':lv==='npb'?'NPB 어워즈':'11월 KBO 시상식',title:x.name,data:{name:x.name,k:x.k,year:n.year,team:teamLabel(n),stats:st},choices:[{label:'확인'}]}}
function clutchEvent(n,kind){const nm=kind==='ws'?'월드시리즈':'재팬시리즈',g=clutchPend(n,kind,`${nm} 7차전`),team=kind==='ws'?n.mlb.team:n.npb.team;
 const e={id:uid(),type:'clutch',who:'news',speaker:nm,title:`${n.year} ${nm} 7차전`,text:`3승 3패. 모든 것이 걸린 최종전, ${g.innTxt}.\n${g.sit}`,data:{kind,g,team,opp:kind==='ws'?pick(MLB.filter(t=>t.id!==team)).id:pick(NPB.filter(t=>t.id!==team)).id,pend:true},choices:[{label:'확인'}]};
 n.yd.notes.push('PEND:'+e.id);return e}
// 성공: 영웅 대접 · 커리어 점수 +1 / 실패: '역적' 여론 · 클러치 하락
const CL_FEED={
 good:[['{nm} {inn} 그 장면 평생 돌려본다',['나 그거 보고 소리 지르다 이웃집에서 연락 옴','직관 갔는데 아직도 손이 떨림']],['큰 경기에서 해내는 게 진짜 스타다',['ㅇㅈ 정규시즌 백 경기보다 이 한 장면']],['{x} 역사에 남을 장면 나왔다',['다큐 각이다 진짜']],['심장이 강철로 만들어졌나 보다',['멘탈 뭐임 ㄷㄷ']]],
 bad:[['{x} {inn}, 그 한 장면 때문에 잠이 안 온다',['나도… 오늘은 야구 얘기 하지 말자']],['{nm} 역적 소리 들어도 할 말 없다',['그래도 여기까지 끌고 온 것도 걔다','한 경기로 다 욕하는 건 좀…']],['하필 그 순간에 그게 나오냐',['그게 야구다… 너무 아프다']],['{nm} 오늘은 SNS 닫아라',['내년 가을에 갚아라 진짜']]]};
function clutchFeed(n,res,name,champ){const V={nm:n.p.name,x:name,inn:res.inn||'9회'},f=t=>t.replace(/\{(\w+)\}/g,(m,k)=>V[k]||m),G=res.win;
 if(G){n.legacyBonus+=champ?.5:0;n.popularity+=1}
 const L=shuffle(CL_FEED[G?'good':'bad']).slice(0,3);
 return feedEv(n,{title:G?`${res.inn||'9회'}의 영웅`:`${res.inn||'9회'}의 역적`,speaker:'스포츠 뉴스 속보',qtitle:'헤드라인',clutch:G?2:-2,
  quote:G?`[${name}] ${n.p.name}, ${res.inn||'9회'} 승부처를 지배했다${champ?' · 정상 등극':''}`:`[${name}] ${res.inn||'9회'} 결정적 순간… 고개 숙인 ${n.p.name}`,
  cs:L.map(([t,re])=>[f(t),G,re]),fx:G?(champ?['커리어 점수 상승','인기 +1']:['인기 +1']):['클러치 하락']})}
function feedEv(n,o){const b=n.p.r.clutch;n.p.r.clutch=clamp(b+(o.clutch||0),1,100);n._moSkip=(n._moSkip||0)+(n.p.r.clutch-b);const mo0=moOf(n);moraleAdd(n,o.mo!=null?o.mo:(n.p.r.clutch-b)*.45,o.moRaw);const moA=moOf(n);
 const cs=o.cs.map(([t,good,re],i)=>{const k=pick(['kg','fm','town']);const c={u:chUser(k),t,like:ri(80,4000),good,ch:CHN[k]};
  if(re&&re.length&&(i<2))c.re=shuffle(re).slice(0,1).map(r=>({u:chUser(k),t:r,like:ri(3,600)}));return c});
 if(!cs.some(c=>c.re)&&cs[0])cs[0].re=[];
 return {id:uid(),type:'snsfeed',who:'media',speaker:o.speaker||'스포츠 뉴스',title:o.title,data:{cs,quote:o.quote,qtitle:o.qtitle||'헤드라인',d:n.p.r.clutch-b,before:b,after:n.p.r.clutch,fx:o.fx||[]},mo:Math.abs(moA-mo0)>=.05?{b:mo0,a:moA}:null,choices:[{label:'확인'}]}}

// ================= ② 라이벌 =================
// 라이벌 구단 짝: 자이언츠↔라이온즈, 베어스↔트윈스, 타이거즈↔이글스, 랜더스↔히어로즈, 위즈↔다이노스
const RIVAL={giants:'lions',lions:'giants',bears:'twins',twins:'bears',tigers:'eagles',eagles:'tigers',landers:'heroes',heroes:'landers',wiz:'dinos',dinos:'wiz'};
function makeRival(n){const f=n.flags;if(f.rivalP)return;const src=f.rivalSrc;f.rivalSrc=null;const P=n.p.type==='P';
 const team=src&&src.team&&TEAM[src.team]&&src.team!==n.team?src.team:pick(TEAMS.filter(t=>t.id!==n.team)).id;
 f.rivalP={name:src&&src.name?src.name:randName(),team,kind:src?'draft':'pos',P,pos:P?'투수':(src&&src.pos)||posLabel(n.p),o:ovr(n.p)+ri(-3,5),age:n.age+ri(-1,1),war:0,mvp:0,gg:0,titles:0,rings:0,seasons:0,wins:0,on:true}}
function rivalSeason(R){const a=R.age;R.o=clamp(R.o+(a<=23?ri(1,4):a<=27?ri(0,2):a<=30?ri(-1,1):-ri(1,3)),30,96);
 const w=+clamp((R.o-55)*.22+rnd(-1.3,1.3),-1.5,10.5).toFixed(1),aw=[];R.war=+(R.war+w).toFixed(1);R.seasons++;R.age++;
 if(w>=7.6&&chance(.5)){aw.push('정규시즌 MVP');R.mvp++}if(w>=4.3&&chance(.55)){aw.push('골든글러브');R.gg++}
 if(w>=4&&chance(.35)){aw.push(pick(R.P?['다승왕','탈삼진왕','평균자책점왕']:['홈런왕','타격왕','타점왕']));R.titles++}if(chance(.1)){aw.push('한국시리즈 우승');R.rings++}
 return {w,aw}}
function rivalEvent(n,st,share){if(n.phase!=='kbo')return null;if(!n.flags.rivalP){makeRival(n);n.flags.rivalP.lastY=n.year;return null}const R=n.flags.rivalP;if(!R.on)return null;
 for(let y=(R.lastY||n.year-1)+1;y<n.year&&R.on;y++){rivalSeason(R);if(R.age>=39)R.on=false}R.lastY=n.year;if(!R.on)return null;const rs=rivalSeason(R);
 if(R.age>=39||(R.age>=35&&rs.w<1&&chance(.5))){R.on=false;news(n,`라이벌 ${R.name} 현역 은퇴`);
  return notice('라이벌의 은퇴',`${TEAM[R.team].name} ${jo(R.name,'이','가')} 은퇴를 발표했다. ${R.kind==='draft'?'같은 해 드래프트에서 프로에 들어와':'같은 포지션에서'} ${R.seasons}시즌 동안 엎치락뒤치락했던 사이.\n기자회견에서 그가 말했다. "${n.p.name} 선수가 있어서 여기까지 올 수 있었습니다."\n\n(통산 WAR · 나 ${(careerTotals(n,'kbo').war+st.war).toFixed(1)} vs ${R.name} ${R.war})`,'news','스포츠 뉴스')}
 if(share<.3||!st.G)return null;
 const me=st.war,myTot=+(careerTotals(n,'kbo').war+me).toFixed(1),myAw=n.yd.awards.filter(a=>['mvp','gg','title','ring','roy'].includes(a.k)).map(a=>a.name.replace(/ \(.*\)/,''));
 const win=me>=rs.w;if(win)R.wins++;const bet=n.flags.rivalBet===n.year?(win?1:-1):0;n.flags.rivalBet=null;
 if(bet>0){n.popularity+=1;n.p.r.clutch=clamp(n.p.r.clutch+1,1,100)}else if(bet<0)n.p.r.clutch=clamp(n.p.r.clutch-2,1,100);
 const C=k=>cnt(n,k)+n.yd.awards.filter(a=>a.k===k).length,tag=R.kind==='draft'?'드래프트 동기':`${R.pos} 라이벌`;
 const info=[`올 시즌 WAR · 나 ${me} vs ${R.name} ${rs.w}`,`통산 WAR · 나 ${myTot} vs ${R.name} ${R.war}`,`올해 수상 · 나 ${myAw.join(', ')||'없음'} / ${R.name} ${rs.aw.join(', ')||'없음'}`,`통산 MVP·골든글러브 · 나 ${C('mvp')}·${C('gg')} / ${R.name} ${R.mvp}·${R.gg}`,`시즌 맞대결 전적 · ${R.wins}승 ${R.seasons-R.wins}패`];
 const lead=win?(me-rs.w>=2?'올해는 완승이다.':'근소하게 앞섰다.'):(rs.w-me>=2?'올해는 완패다.':'아깝게 밀렸다.');
 return ev('media','스포츠 뉴스',`${n.year} 라이벌 결산`,`[라이벌 결산] ${tag} ${TEAM[R.team].name} ${jo(R.name,'과','와')}의 올 시즌 성적표가 나왔다. ${lead}${bet?`\n\n작년 인터뷰의 "내년엔 넘어서겠다" 발언, ${bet>0?'말한 대로 해냈다는 평가다. (인기 +1)':'결과로 증명하지 못했다는 비판이 나온다.'}`:''}\n\n기자가 마이크를 내민다. "${R.name} 선수에 대해 한마디 해 주시죠."`,[
  {label:`"좋은 자극이 되는 친구입니다"`,sub:'존중 · 클러치 상승 · 커리어 점수 소폭 상승',act:'rivalAns',arg:'respect'},
  {label:win?`"내년엔 격차를 더 벌리겠습니다"`:`"내년엔 반드시 넘어서겠습니다"`,sub:'도발 · 인기 상승 · 내년 결과로 평가된다',act:'rivalAns',arg:'bold'},
  {label:`"남 신경 쓸 시간에 제 야구 하겠습니다"`,sub:'무관심 · 주요 능력 소폭 상승',act:'rivalAns',arg:'cool'}],{req:'kbo',info,infoTitle:`라이벌 성적표 · ${R.name} (${TEAM[R.team].name})`})}
ACT.rivalAns=(n,k)=>{const R=n.flags.rivalP,p=n.p;
 if(k==='respect'){p.r.clutch=clamp(p.r.clutch+1,1,100);n.legacyBonus+=.1;return `"서로 밀어주고 끌어주는 사이입니다." 훈훈한 인터뷰에 양 팀 팬들이 박수를 보냈다. (클러치 +1)`}
 if(k==='bold'){n.popularity+=1;n.flags.rivalBet=n.year+1;return `"${R?R.name:'그'} 선수, 내년엔 각오하라고 전해 주세요." 기사 제목이 순식간에 퍼졌다.\n말에는 책임이 따른다. 내년 시즌 결산에서 평가받는다. (인기 +1)`}
 const k2=ARCH[p.arch].main[0];p.r[k2]=clamp(p.r[k2]+1,1,100);return `"비교는 기자님들이 하시는 거죠." 짧게 답하고 웨이트장으로 향했다. (${LABEL[k2]} +1)`};
const _faStay0=ACT.faStay,_faMove0=ACT.faMove;
ACT.faStay=(n,a)=>{const t=_faStay0(n,a);if(a&&a.rivalRej){n.legacyBonus+=1;n.popularity+=1;news(n,'라이벌 구단 거액 제안 거절 · 잔류');n.queue.unshift(stayFeed(n))}return t};
ACT.faMove=(n,a)=>{const from=n.team,t=_faMove0(n,a);if(a&&a.rival){n.flags.traitor={from,to:a.team,year:n.year};n.popularity=Math.max(0,n.popularity-1);news(n,`'배신자' 논란 · 라이벌 ${TEAM[a.team].name} 이적`);n.queue.splice(1,0,traitorFeed(n,from,a.team))}return t};
function stayFeed(n){const tm=TEAM[n.team].name,nm=n.p.name;
 return feedEv(n,{title:'의리의 잔류',speaker:'스포츠 뉴스 속보',clutch:2,quote:`[단독] ${nm}, 라이벌의 거액 제안 뿌리치고 ${tm} 잔류 "돈보다 이 유니폼"`,fx:['커리어 점수 +1','인기 +1'],
  cs:[[`${nm} 진짜 낭만 그 자체다`,true,['이게 프랜차이즈지 ㅠㅠ','유니폼 하나 더 산다']],[`라이벌 팀이 더 준다는데 남았다고? 평생 응원한다`,true,['저쪽 팬들 지금 멘붕일 듯 ㅋㅋ']],[`${tm} 프런트 이번만큼은 칭찬한다`,true,[]],[`돈 덜 받고 남은 거 잊지 말자 우리`,true,[]]]})}
function traitorFeed(n,from,to){const nm=n.p.name,A=TEAM[from].name,B=TEAM[to].name;
 return feedEv(n,{title:'배신자 논란',speaker:'스포츠 뉴스 속보',clutch:-2,quote:`[충격] ${nm}, ${A} 떠나 라이벌 ${B}행… 팬들 "유니폼 불태운다"`,fx:['인기 -1','클러치 하락'],
  cs:[[`${A} 팬들한테 이건 진짜 선 넘은 거다`,false,['돈 앞에 의리 없다 ㅋㅋ','다음 맞대결 때 야유 각오해라']],[`라이벌 팀 유니폼 입은 ${nm} 상상도 하기 싫다`,false,['합성인 줄 알았음 ㅠ']],[`프로가 돈 따라가는 게 뭐가 문제냐`,true,['ㅇㅈ 구단이 더 쓰면 되는 거였음']],[`${B} 팬인데 솔직히 땡큐다 ㅋㅋ`,true,[]]]})}

// ================= ③ 사생활 =================
// 프로 4년 차부터, 2년 이상 간격, 커리어 최대 4번
const wpick=L=>{const T=L.reduce((a,x)=>a+x[1],0);let r=Math.random()*T;for(const [k,w] of L){r-=w;if(r<0)return k}return L[0][0]};
function lifeEvent(n){const f=n.flags,L=f.life||(f.life=[]);if(proYear(n)<4||L.length>=4)return null;const last=L.length?L[L.length-1].y:0;if(n.year-last<2||!chance(.24))return null;
 const o=[];if(!f.married)o.push(['love',3]);else if(n.year-f.married>=2&&!f.divorced&&!(n.shop&&n.shop.own&&n.shop.own.pent))o.push(['divorce',.9]);o.push(['scandal',1.2],['good',2]);
 const k=wpick(o);L.push({y:n.year,k});return LIFE[k](n)}
const LIFE={
 love:n=>ev('family','소속사','열애설 보도',`"${n.p.name}, ${pick(['배우','아나운서','대학 동창','고교 시절 첫사랑','요가 강사'])}와 3년째 열애 중" 단독 기사가 떴다.\n구단 홍보팀 전화가 쉬지 않고 울린다. 이제 답을 해야 한다.`,[
  {label:'열애를 인정하고 결혼을 발표한다',sub:'2~3시즌 동안 멘탈과 경기력이 안정된다',act:'lifeMarry'},
  {label:'"사생활은 지켜 주세요" 말을 아낀다',sub:'조용히 연애를 이어 간다 · 클러치 소폭 상승',act:'fx',arg:{r:{clutch:1},text:'"좋은 분인 건 맞습니다. 그 이상은 지켜 주셨으면 합니다." 짧은 입장문을 냈다.'}}]),
 divorce:n=>ev('family','소속사','파경 소식',`결혼 생활이 끝났다. 몇 달 동안 숨겨 왔던 이야기가 결국 기사로 나왔다.\n집에 돌아와도 불이 꺼져 있다. 야구장이 유일한 도피처다.`,[{label:'힘든 겨울을 버틴다',act:'lifeDivorce'}]),
 scandal:n=>{const S=n.shop;if(S&&S.own&&S.own.found&&!S.shieldUsed){S.shieldUsed=n.year;news(n,'구설수 · 장학재단 덕에 여론 방어');
   return notice('구설수, 그러나',`[논란] ${n.p.name} 관련 루머가 돌았지만, 댓글창 분위기가 다르다.\n"유소년 장학재단까지 만든 사람이다", "한 번 실수로 매장하지 마라"는 반응이 줄을 잇는다.\n그동안 쌓아 온 선행이 여론을 지켜 줬다. (여론 타격 방어 · 장학재단 방어권 사용)`,'media','스포츠 뉴스')}
  const w=pick([['심야 술자리 영상','새벽 술집에서 언성을 높이는 영상이 SNS에 퍼졌다.'],['과거 SNS 발언','데뷔 전 SNS에 남긴 거친 글이 재조명됐다.'],['팬 서비스 논란','사인을 요청하는 어린 팬을 지나치는 영상이 퍼졌다.']]);
  return ev('media','기자','사생활 논란',`[논란] ${n.p.name}, ${w[0]} 파문\n${w[1]} 포털 댓글창이 불타고 있다. 구단은 선수 본인의 입장을 기다린다.`,[
   {label:'고개 숙여 사과한다',sub:'구단 자체 징계(출장 정지) · 연봉 삭감 · 팬심 하락',act:'lifeSorry'},
   {label:'강경 대응을 선언한다',sub:'오해였다면 여론이 뒤집힌다 · 사실로 드러나면 후폭풍이 크다',act:'lifeFight'}])},
 good:n=>ev('family','사회복지재단','남몰래 한 선행',`몇 년째 ${pick(['소아암 병동','보육원 야구부','유소년 야구 꿈나무','독거노인 쉼터'])}에 이름 없이 후원을 이어 왔다. 재단에서 연락이 왔다.\n"이제 세상에 알려도 될까요? 더 많은 분이 동참할 것 같아서요."`,[
  {label:'공개하고 캠페인을 연다',sub:'커리어 점수 +2 · 인기 상승',act:'lifeGood',arg:'open'},
  {label:'끝까지 익명으로 남는다',sub:'커리어 점수 +2 · 클러치 상승',act:'lifeGood',arg:'anon'}])};
ACT.lifeMarry=n=>{const f=n.flags;f.married=n.year;f.lifeBuff={a:n.year+1,b:n.year+ri(2,3)};n.p.r.clutch=clamp(n.p.r.clutch+3,1,100);news(n,'결혼 발표');
 n.queue.unshift(feedEv(n,{title:'결혼 발표',speaker:'연예 뉴스',quote:`${n.p.name}, 품절남 됐다 "야구도 가정도 책임지겠습니다"`,fx:['클러치 +3','안정기 돌입'],
  cs:[['결혼 축하해요!! 신혼버프 받아서 커리어하이 가자',true,['신혼 시즌 국룰 ㅋㅋ']],['형수님 직관 오시는 날은 무조건 이긴다',true,[]],['결혼하면 멘탈 안정된다더라 기대된다',true,['ㅇㅈ 가정 생기면 다르더라']],['이제 야구만 잘하면 된다 ㅋㅋ',true,[]]]}));
 return '"평생 함께할 사람이 생겼습니다." 기자회견장에서 웃으며 반지를 보여 줬다.\n당분간 마음이 한결 편할 것 같다.'};
ACT.lifeDivorce=n=>{const f=n.flags;f.divorced=n.year;f.lifeBuff=null;f.lifeDown={y:n.year+1,d:-4};f.dokgi=n.year+1;const b=n.p.r.clutch;n.p.r.clutch=clamp(b-5,1,100);news(n,'이혼 소식');
 return `잠이 오지 않는 밤이 이어졌다. 공이 손에 잡히지 않는다.\n(클러치 ${dispR(b)} → ${dispR(n.p.r.clutch)} · 다음 시즌 경기력 하락이 예상된다)`};
function dokgiEvent(n){return ev('coach','전담 트레이너','독기',`지옥 같은 1년이 지나갔다. 성적도, 마음도 바닥을 쳤다.\n트레이너가 말한다. "이제 다시 올라갈 차례야. 어떻게 할래?"`,[
  {label:'독기를 품고 재기를 준비한다',sub:'다음 시즌 경기력이 오른다 · 멘탈 크게 상승',act:'lifeDokgi'},
  {label:'천천히 마음을 추스른다',sub:'클러치 소폭 상승',act:'fx',arg:{r:{clutch:2},text:'가족들과 겨울을 보냈다. 조급해하지 않기로 했다.'}}])}
ACT.lifeDokgi=n=>{n.flags.dokgiBuff=n.year+1;n.flags.dokgi=null;n.p.r.clutch=clamp(n.p.r.clutch+4,1,100);news(n,'독기 품은 재기 선언');
 return '새벽 5시, 아무도 없는 실내 훈련장에 불을 켰다.\n"보여 주겠다. 나는 아직 끝나지 않았다." (클러치 +4 · 다음 시즌 경기력 상승)'};
const salCut=(n,r)=>{n.salary=Math.round(n.salary*r/100)*100;if(n.contract){n.contract.annual=Math.round(n.contract.annual*r/100)*100}};
ACT.lifeSorry=n=>{n.mods.shareAdj=(n.mods.shareAdj||0)-.12;salCut(n,.9);n.popularity=Math.max(0,n.popularity-1);n.legacyBonus-=.5;n.legPen=(n.legPen||0)+.5;n.p.r.clutch=clamp(n.p.r.clutch-1,1,100);news(n,'사생활 논란 사과 · 구단 자체 징계');
 n.queue.unshift(feedEv(n,{title:'사과문 반응',speaker:'스포츠 뉴스',quote:`${n.p.name} 자필 사과문 "변명의 여지가 없습니다"`,fx:['출장 정지','연봉 10% 삭감','인기 -1'],
  cs:[['사과는 빨리 했네. 행동으로 보여줘라',true,['ㅇㅇ 지켜보자']],['징계 너무 가벼운 거 아님?',false,['구단이 감싸는 거 티 난다']],['실망했다. 한동안 응원 못 할 듯',false,[]],['잘못은 했지만 야구로 갚아라',true,[]]]}));
 return '고개를 깊이 숙였다. 구단은 자체 징계로 시즌 초반 출장 정지와 연봉 삭감을 발표했다.'};
ACT.lifeFight=n=>{if(chance(.5)){n.popularity+=1;n.p.r.clutch=clamp(n.p.r.clutch+2,1,100);news(n,'사생활 논란 · 오해로 밝혀져');
  n.queue.unshift(feedEv(n,{title:'여론 반전',speaker:'스포츠 뉴스',quote:`[반전] ${n.p.name} 논란, 전후 맥락 공개되자 "오히려 피해자"`,fx:['인기 +1','클러치 +2'],
   cs:[['역시 끝까지 봐야 한다니까',true,['조회수 장사한 곳 사과해라']],['괜히 욕했네 미안하다 ㅠ',true,[]],['강경 대응 잘했다',true,[]],['그래도 처신은 조심하자',false,['ㅇㅈ 오해 살 일은 만들지 말자']]]}));
  return '"사실과 다릅니다." 전체 영상이 공개되자 여론이 뒤집혔다. 악성 게시물 작성자들에게 법적 대응을 이어 가기로 했다.'}
 n.popularity=Math.max(0,n.popularity-2);n.legacyBonus-=2;n.legPen=(n.legPen||0)+2;n.mods.shareAdj=(n.mods.shareAdj||0)-.25;salCut(n,.85);n.p.r.clutch=clamp(n.p.r.clutch-3,1,100);news(n,'사생활 논란 · 거짓 해명 후폭풍');
 n.queue.unshift(feedEv(n,{title:'후폭풍',speaker:'스포츠 뉴스',quote:`[단독] 추가 영상 공개… ${n.p.name} 해명 거짓이었나`,fx:['장기 출장 정지','연봉 15% 삭감','인기 -2','커리어 점수 -2'],
  cs:[['강경 대응한다더니 이게 뭐냐',false,['차라리 사과를 하지…']],['거짓말이 제일 실망스럽다',false,[]],['야구는 잘하는데 사람이…',false,['실력이랑 인성은 별개더라']],['그래도 다시 일어서길 바란다',true,[]]]}));
 return '추가 영상이 공개됐다. 해명이 거짓이었다는 비판이 쏟아졌고, 구단은 장기 출장 정지와 연봉 삭감을 발표했다.'};
ACT.lifeGood=(n,k)=>{n.legacyBonus+=2;if(k==='open')n.popularity+=1;else n.p.r.clutch=clamp(n.p.r.clutch+2,1,100);news(n,'선행 미담 공개');
 n.queue.unshift(feedEv(n,{title:'선행 미담',speaker:'스포츠 뉴스',quote:k==='open'?`${n.p.name}, 수년간 남몰래 후원… "이제 함께해 주세요"`:`뒤늦게 알려진 ${n.p.name}의 선행… 본인은 끝까지 "제가 아닙니다"`,fx:k==='open'?['커리어 점수 +2','인기 +1']:['커리어 점수 +2','클러치 +2'],
  cs:[['야구도 잘하는데 사람이 더 멋있다',true,['이래서 이 선수 좋아함']],[`#${n.p.no} 유니폼 오늘 주문했다`,true,[]],['이런 기사가 많아졌으면 좋겠다',true,['ㄹㅇ 훈훈하다']],['나도 소액이라도 동참한다',true,[]]]}));
 return k==='open'?'재단과 함께 캠페인을 열었다. 첫날부터 팬들의 후원이 줄을 이었다.':'"그냥 하던 거 계속할게요." 재단에는 이름을 밝히지 말아 달라고 부탁했다. 그래도 소문은 퍼지기 마련이다.'};

// ================= ④ NPB 진출 =================
const npbTerms=a=>`${a.opt?'1+1년':'1년'} · 연봉 ${yen(a.annual)} (약 ${won(a.annual)})`;
function npbOffer(n,mode){const o=ovr(n.p),R=v=>Math.round(v/100)*100,t=pick(NPB).id;
 const annual=mode==='fa'?R(faMarket(n).ann*rnd(1.1,1.35)):R(clamp((o-50)*2500+rnd(-3000,3000),25000,90000));const opt=chance(.55);return {team:t,annual,yrs:opt?2:1,opt,mode}}
ACT.npbGo=(n,a)=>{n.homeTeam=n.team;n.homeNo=n.p.no;n.phase='npb';n.npb={done:true,team:a.team,years:a.yrs,yrs0:a.yrs,opt:!!a.opt,annual:a.annual,seasons:0,mode:a.mode,big:0,asked:false};n.salary=a.annual;n.contract=null;n.moved=true;
 news(n,`NPB ${TEAM[a.team].name} 입단 · ${a.opt?'1+1년':'1년'} 연봉 ${yen(a.annual)}`);n.queue.unshift(numberEvent(n,a.team,'npb','입단 · 등번호 선택'));
 return `${jo(TEAM[a.team].name,'과','와')} 계약했다. ${npbTerms(a)}.\n현해탄을 건넌다. 외국인 선수 1군 엔트리는 4명뿐, 자리는 실력으로 지켜야 한다.`};
function npbPre(n){if(isN(n))return [];const o=ovr(n.p),q=[],T=TEAM[n.npb.team].name,P=n.p.type==='P';
 if(n.npb.seasons===0&&!isN(n))q.push(ev('manager',`${T} 감독`,'일본 야구 적응',`캠프 첫날, 감독이 통역을 통해 말한다.\n"${P?'일본 타자들은 끈질기게 커트하고 볼을 골라낸다.':'일본 투수들은 유인구 승부가 집요하다.'} 니군에서 먼저 적응할 텐가, 아니면 1군에서 부딪혀 볼 텐가?"`,[
  {label:'니군에서 차근차근 적응한다',sub:'개막을 니군에서 맞는다 · 출전 감소 · 능력 고르게 상승',act:'fx',arg:{share:-.15,all:1,fut:1,text:'니군 구장의 아침 훈련부터 시작했다. 공 하나하나가 낯설다. 그래도 하나씩 몸에 익힌다.'}},
  {label:'1군 개막 엔트리에 도전한다',sub:'적응에 실패하면 니군 강등',act:'fx',arg:{coin:{p:clamp((o-60)/25,.25,.85),win:{share:.03,r:{clutch:2},text:'시범경기 맹활약! 외국인 선수 1군 엔트리 한 자리를 꿰찼다.'},lose:{share:-.3,fut:1,r:{clutch:-1},text:'시범경기 부진… 외국인 엔트리 경쟁에서 밀려 개막을 니군에서 맞는다.'}}}}]));
 else if(o<80&&chance(o<72?.35:.18)){n.mods.shareAdj=(n.mods.shareAdj||0)-.2;n.mods.fut=true;
  q.push(notice('외국인 엔트리 경쟁',`${jo(T,'이','가')} 새 외국인 선수를 영입했다. 1군 외국인 엔트리는 4명뿐.\n올 시즌은 니군에서 출발해 자리를 되찾아야 한다.`,'manager',`${T} 감독`))}
 return q}
function npbSeason(n,st,share){
 const yd=n.yd,p=n.p,o=ovr(p),w=st.war,A=(nm,k)=>yd.awards.push({name:nm,k}),T=TEAM[n.npb.team];
 const s=lastStint(n);if(s)s.seasons++;n.npb.seasons++;
 if(n.flags.farewell===n.year){yd.notes.push('은퇴 투어 · 일본 원정 구장에서도 꽃다발과 박수가 이어졌다');n.legacyBonus+=2}
 if(share>=.45&&chance(clamp((o-74)*.07+.15+n.popularity*.03,0,.9))){A('NPB 올스타','npbstar');yd.notes.push('7월 · 일본 올스타전 출전')}
 intlYear(n,st,false);intlYear(n,st,true);
 const pen=chance(clamp(.1+w*.03,.05,.45));if(pen){A(`${T.lg}리그 우승`,'npbpen');yd.notes.push(`9월 · ${T.lg}리그 정규시즌 우승!`);n.npb.big=n.year}
 if(pen||chance(.35+w*.02)){const seed=pen?1:ri(2,3),start=pen?1:0;let plan;
  if(chance(pen?.6:.35)){const c=chance(.4);plan={seed,start,clutch:c,exit:c?-1:chance(.5)?-1:2}}else plan={seed,start,exit:ri(start,1)};
  const en=psEntry(n,st,share);yd.psRole=en.in?en.role:null;n.queue.push(psEntryEv(n,en,'npb'));if(!en.in)yd.notes.push(en.how==='inj'?'10월 · 팀은 클라이맥스 시리즈에 진출했지만 나는 부상 재활로 결장했다':'10월 · 팀은 클라이맥스 시리즈에 진출했지만 나는 엔트리에서 제외됐다');
  else{const ps=lgPostseason(n,st,'npb',plan);n.queue.push(lgPostEvent(n,ps))}}
 else yd.notes.push('10월 · 클라이맥스 시리즈 진출 실패');
 const L=[];
 if(p.type==='H'){if(st.PA>=443&&st.H/st.AB>=rnd(.315,.345))L.push('수위타자');if(st.HR>=ri(28,40))L.push('홈런왕');if(st.RBI>=ri(92,115))L.push('타점왕');if(st.SB>=ri(28,42))L.push('도루왕')}
 else{const era=st.outs?st.ER*27/st.outs:9;if(st.outs>=429&&era<=rnd(1.9,2.6))L.push('최우수 방어율');if(st.W>=ri(13,16))L.push('최다승');if(st.SO>=ri(150,190))L.push('최다 탈삼진');if(st.SV>=ri(30,40))L.push('최다 세이브')}
 L.forEach(t=>A(`NPB ${t}`,'ntitle'));
 if(p.type==='H'?(st.G>=90&&w>=4.3+rnd(-.6,.6)):(w>=5+rnd(-.6,.6)))A(`베스트나인 (${p.type==='H'?POS[p.pos]:'투수'})`,'b9');
 if(w>=7.3+rnd(-.6,.6)){A(`${T.lg}리그 MVP`,'npbmvp');n.npb.big=n.year}}
function npbKboArg(n){const home=n.homeTeam&&n.npb.mode!=='rel'?n.homeTeam:pick(TEAMS.filter(t=>t.id!==n.homeTeam)).id,ann=Math.round(clamp(ovr(n.p)*500,15000,250000)/100)*100,yrs=n.age>=35?2:3;return {team:home,annual:ann,yrs,from:'npb'}}
function npbCrossEvent(n){const N=n.npb,o=ovr(n.p),T=TEAM[N.team].name,K=npbKboArg(n),ch=[];
 if(!n.mlb.done&&o>=78&&n.age<=33)ch.push({label:'메이저리그 역수출에 도전한다',sub:'빅리그 구단들의 오퍼를 받아 본다',act:'npbMlb'});
 ch.push({label:`${K.team===n.homeTeam?'친정 ':''}${TEAM[K.team].name}으로 금의환향`,sub:`KBO 복귀 · ${K.yrs}년 총액 ${won(K.annual*K.yrs)}`,act:'kboReturn',arg:K});
 if(N.years>0)ch.push({label:`계약대로 ${T}에 남는다`,sub:`잔여 ${N.years}년 · 연봉 ${yen(N.annual)}`,act:'none'});
 else ch.push({label:`${T}와 재계약한다`,sub:`2년 · 연봉 ${yen(Math.round(N.annual*1.2/100)*100)}`,act:'npbStay',arg:{yrs:2,annual:Math.round(N.annual*1.2/100)*100}});
 return ev('front','에이전트','일본 정상, 그 다음',`${jo(T,'과','와')} 함께 일본 무대 정상에 섰다. 에이전트의 휴대폰이 쉬지 않는다.\n"메이저리그에서도, KBO 친정에서도 연락이 왔습니다. 어디서 다음 장을 쓸까요?"`,ch,{req:'npb'})}
function npbEndEvent(n,old,declined){const N=n.npb,o=ovr(n.p),T=TEAM[N.team].name,K=npbKboArg(n),ch=[];
 if(!old&&!declined&&o>=66){const an=Math.round(N.annual*rnd(.85,1.15)/100)*100,y=chance(.5)?2:1;ch.push({label:`${T}와 재계약한다`,sub:npbTerms({annual:an,opt:y===2}),act:'npbStay',arg:{yrs:y,annual:an,opt:y===2}})}
 // 실제 경로(오승환·이대호·임창용): NPB 외국인 선수는 계약이 끝나면 자유계약 신분 → 빅리그 보장 계약 또는 마이너 계약+스프링캠프 초청
 if(!old&&!n.mlb.done&&n.age<=35){const md=mainDisp(n.p),aw=avgWar(n,'npb',2);
  if(md>=88&&aw>=3.5)ch.push({label:'빅리그 구단과 FA 계약에 도전한다',sub:'외국인 선수라 계약이 끝나면 자유계약 신분 · 빅리그 보장 계약 오퍼를 받아 본다',act:'npbMlb'});
  else if(md>=82&&aw>=2)ch.push({label:'마이너 계약으로 빅리그에 도전한다',sub:'스프링캠프 초청 선수 · 개막 로스터는 캠프에서 실력으로 따내야 한다',act:'npbSplit'})}
 ch.push({label:`KBO ${K.team===n.homeTeam?'친정 ':''}${TEAM[K.team].name}으로 돌아간다`,sub:`${K.yrs}년 총액 ${won(K.annual*K.yrs)}`,act:'kboReturn',arg:K});
 ch.push({label:'여기서 은퇴한다',act:'retire',arg:'retire'});
 return ev('front','에이전트',declined?'계약 옵션 미실행':'NPB 계약 만료',declined?`${jo(T,'이','가')} +1년 옵션을 실행하지 않았다. 일본에서의 시간이 끝났다.`:`${T}와의 계약이 끝났다. "다음 행선지를 정해야 합니다."`,ch,{req:'npb'})}
ACT.npbStay=(n,a)=>{const N=n.npb;N.years=a.yrs;N.yrs0=a.yrs;N.opt=!!a.opt;N.annual=a.annual;n.salary=a.annual;news(n,`${TEAM[N.team].name} 재계약 · 연봉 ${yen(a.annual)}`);return `${TEAM[N.team].name}와 재계약했다. ${a.yrs}년 · 연봉 ${yen(a.annual)}.`};
ACT.npbMlb=n=>{const o=ovr(n.p),base=clamp((o-75)*9000,40000,300000),L=mlbOffers(n,o>=88?3:2,base);
 n.queue.unshift({id:uid(),type:'offers',who:'front',speaker:'에이전트',title:'역수출: 빅리그 오퍼',text:'일본에서 증명한 실력에 빅리그 구단들이 응답했다.\n"아시아 야구 정상을 찍은 선수라는 평가입니다."',
  choices:[...L.map(x=>offerChoice(x,'mlbGoN')),{label:`${TEAM[n.npb.team].name}에 남는다`,sub:'일본에서 계속 뛴다',act:'none'}],req:'npb'});return null};
// 마이너 계약 + 스프링캠프 초청: 캠프 성적으로 개막 로스터 여부가 갈린다
ACT.npbSplit=n=>{const md=mainDisp(n.p),t=pick(MLB),an=Math.round(rnd(9000,15000)/100)*100,made=chance(clamp(.3+(md-82)*.06,.25,.75));
 ACT.mlbGoN(n,{team:t.id,yrs:1,annual:an,str:pick(['mid','rebuild'])});news(n,`${t.name} 마이너 계약 · 스프링캠프 초청`);
 const q=made?notice('스프링캠프 · 개막 로스터 합류',`초청 선수 명단 맨 끝에 있던 이름. 시범경기 내내 눈에 불을 켜고 뛰었다.\n캠프 마지막 날, 감독실에 불려 갔다. "축하한다. 개막 로스터다." 라커에 내 이름표가 붙었다.`,'manager',`${t.name} 감독`)
  :notice('스프링캠프 · 개막은 트리플A에서',`시범경기에서 나쁘지 않았다. 하지만 마지막 한 자리는 다른 선수에게 돌아갔다.\n"트리플A에서 준비하고 있어라. 기회는 반드시 온다." 짐을 싸서 마이너리그 구장으로 향했다.`,'manager',`${t.name} 감독`);
 if(!made)n.mods.shareAdj=(n.mods.shareAdj||0)-.45;
 const qi=n.queue.findIndex(e=>e.title==='빅리그의 훈련장');n.queue.splice(qi+1,0,q);return `${jo(t.name,'과','와')} 마이너 계약을 맺었다. 연봉 ${won(an)} · 스프링캠프 초청 선수. 빅리그 로스터는 스스로 따내야 한다.`};
ACT.mlbGoN=(n,a)=>{const from=n.npb.team;n.phase='mlb';n.mlb={done:true,team:a.team,years:a.yrs,seasons:0,annual:a.annual,yrs0:a.yrs,str:a.str,mv:!!a.mv,tv:!!a.tv,oo:!!a.oo,optUsed:false};n.salary=a.annual;
 news(n,`NPB ${TEAM[from].name} → 빅리그 ${TEAM[a.team].name} ${a.yrs}년 ${won(a.annual*a.yrs)}`);n.queue.unshift(numberEvent(n,a.team,'mlb','입단 · 등번호 선택'),lbIntro());
 return `${jo(TEAM[a.team].name,'과','와')} ${a.yrs}년 총액 ${won(a.annual*a.yrs)} 계약! 한국, 일본을 거쳐 꿈의 무대로 간다.`};
function npbHomeFeed(n,plain){const nm=n.p.name,tm=TEAM[n.team].name,b0=n.p.r.clutch;
 return feedEv(n,{title:plain?'KBO 복귀':'금의환향',speaker:'스포츠 뉴스 속보',clutch:2,quote:plain?`${nm}, 일본 생활 마치고 ${tm} 유니폼 입는다`:`[금의환향] 일본 무대를 평정한 ${nm}, 친정 ${jo(tm,'으로','로')} 돌아온다! 비워 둔 #${n.homeNo}번 다시 단다`,fx:['클러치 +2'],
  cs:[[`일본 정상 찍고 온 ${nm} 클래스 기대된다`,true,['니군부터 다시 올라간 거 생각하면 ㄹㅇ 대단함']],[`돌아와 줘서 고맙다 진짜`,true,['이 순간을 기다렸다']],[`일본에서 배워 온 거 다 보여 줘라`,true,[]],[`복귀 첫 경기 예매 각이다`,true,[]]]})}

// 마이너리그 거부권으로 강등을 피했을 때: 악플 → 사기 하락
function vetoFeed(n){const nm=n.p.name,tm=TEAM[n.mlb.team].name;
 return feedEv(n,{title:'거부권 논란',speaker:'현지 커뮤니티',mo:-1.6,quote:`[현지 반응] 부진한 ${nm}, 마이너리그 거부권으로 빅리그 버티기… ${tm} 팬들 부글부글`,fx:['사기 하락'],
  cs:[[`계약서 하나로 로스터 자리 지키는 거 보기 좀 그렇다`,false,['거부권 넣어 준 프런트 잘못이지','그래도 계약은 계약이다']],[`마이너 가서 감 찾고 오는 게 본인한테도 낫지 않나`,false,['ㅇㅈ 지금은 그냥 자존심 싸움임']],[`${nm} 요즘 타석/마운드에서 자신감이 하나도 안 보임`,false,[]],[`작년 생각하면 아직 기다려 줄 만하다`,true,['한 달만 더 지켜보자']]]})}

Object.assign(ACT,{faRoid:_faRoid,twKeep:_twKeep,milBet:_milBet,postSkip:(n)=>{n.flags.postFail=n.year;return null},mlbPost:_mlbPost,optOut:_optOut,mlbSign:_mlbSign,mlbTrade:_mlbTrade});

// ================= 선수 생성: 초기 능력치 굴리기 =================
// 기본 27(-3~+2) + 유형 보정(다시 굴리기 3회를 감안해 낮춤). 10% 확률로 주력 능력치 하나에 '타고난 재능' +3~6
function makeDev(){const d={p:{},h:{},hh:{},t:chance(.1),tb:ri(3,6),ti:ri(0,1)};[...P_KEYS,...H_KEYS].forEach(k=>{d.p[k]=ri(-3,2);d.hh[k]=ri(-3,3)});return d}
function rollStats(f,dev){dev=dev||makeDev();const P=f.type!=='H',a=ARCH[f.arch],keys=P?P_KEYS:H_KEYS,tw=f.type==='TW',r={};
 keys.forEach(k=>r[k]=clamp(27+dev.p[k]+(a.bias[k]||0)-(tw?2:0),10,45));let talent=null;
 if(dev.t){const k=a.main[dev.ti%a.main.length];r[k]=clamp(r[k]+dev.tb,10,52);talent={k,b:dev.tb}}
 let hr=null;if(tw){const ha=ARCH[f.harch];hr={};H_KEYS.forEach(k=>hr[k]=clamp(25+dev.hh[k]+(ha.bias[k]||0),10,43))}
 return {r,hr,talent,dev,key:`${f.type}|${f.arch}|${f.harch||''}`}}

// ================= 능력치 표시 눈금 =================
// 내부 계산(성장·기록·밸런스)은 그대로 두고, 화면에는 60 이상 구간을 0.75배로 압축해 보여준다.
// 내부 100 = 표시 90. 상위권으로 갈수록 표시 성장 폭이 작아져 90은 리그 최정상급만 닿는다.
const dispR=v=>v<=60?v:v<=100?Math.round(60+(v-60)*.75):Math.min(99,Math.round(90+(v-100)*9/19));
// 빅리그 한계 돌파분(r.mx)은 내부 100 위로 얹어서 표시: 내부 119 = 표시 99
const effR=(r,k)=>r[k]+(r.mx&&r.mx[k]||0);
function dispMap(r){if(!r||typeof r!=='object')return r;const o={};for(const k in r)if(k!=='mx')o[k]=typeof r[k]==='number'?dispR(effR(r,k)):r[k];return o}
function dispGame(g){if(!g)return g;const d=clone(g);if(g.p.type==='P'||g.p.two){d.p.vMax=maxVelo(g.p);d.p.vAvg=avgVelo(g.p)}d.p.r=dispMap(d.p.r);if(d.p.two)d.p.two.r=dispMap(d.p.two.r);
 if(d.yd){d.yd.before=dispMap(d.yd.before);if(d.yd.before2)d.yd.before2=dispMap(d.yd.before2)}
 d.queue.forEach(e=>{const D=e.data;if(!D)return;['before','after','before2','after2'].forEach(k=>{if(D[k]&&typeof D[k]==='object')D[k]=dispMap(D[k]);else if(typeof D[k]==='number'&&e.type==='snsfeed')D[k]=dispR(D[k])});
  if(e.type==='snsfeed'&&typeof D.before==='number')D.d=D.after-D.before});
 return d}

// ================= 은퇴 연대기 =================
function careerTimeline(n){const Y={};const get=y=>Y[y]||(Y[y]={year:y,age:null,team:'',lines:[],awards:[],events:[]});
 n.history.forEach(h=>{const o=get(h.year);o.age=h.age;o.team=h.team;[h.stats,h.stats2].forEach(s=>{const r=recOf(s);if(r)o.lines.push(`${h.level==='mlb'?'MLB ':h.level==='npb'?'NPB ':h.level==='kbo'?'':LV[h.level]?LV[h.level].name+' ':''}${r}${s&&typeof s.war==='number'&&isPro(h.level)?` · WAR ${s.war}`:''}`)})});
 n.awards.forEach(a=>get(a.year).awards.push(a.name));
 const L=n.log&&n.log.length?n.log:n.news.slice().reverse().map(x=>({y:+x.slice(0,4),t:x.slice(5)}));
 L.forEach(x=>{if(x.y)get(x.y).events.push(x.t)});
 const out=Object.values(Y).sort((a,b)=>a.year-b.year);out.forEach(o=>{if(o.age==null)o.age=n.age-(n.year-o.year)});return out}

// ================= 스토브리그 상점 · 자산 =================
// 금액 단위는 게임 전체와 같은 '만원'. 시즌(비시즌)마다 최대 3개 구매.
const SHOP_MAX=3;
const SHOP=[
 {id:'bat',cat:'gear',name:'맞춤형 수제 배트/글러브',price:2000,once:'season',r:{H:{con:1},P:{ctrl:1}}},
 {id:'spike',cat:'gear',name:'초경량 커스텀 스파이크',price:1000,once:'season',r:{H:{spd:1},P:{gb:1}}},
 {id:'guard',cat:'gear',name:'최고급 보호대 풀세트',price:2000,once:'season',r:{H:{pow:1},P:{crisis:1}},note:'올 시즌 부상 위험 감소'},
 {id:'drive',cat:'self',name:'오프시즌 드라이브라인 유학',price:10000,once:'season',r:{H:{pow:2},P:{fb:1,brk:1}}},
 {id:'trainer',cat:'self',name:'전담 트레이너·영양사 고용',price:15000,once:'season',r:{H:{wt:2,sta:1},P:{wt:2,sta:1}}},
 {id:'chamber',cat:'self',name:'자택 고압산소 챔버 설치',price:30000,once:'perm',r:{H:{sta:3},P:{sta:3}},note:'34세 이후 노쇠화 완화'},
 {id:'mental',cat:'self',name:'전담 스포츠 심리 멘탈 코치',price:10000,once:'season',r:{H:{clutch:2},P:{clutch:2}}},
 {id:'car',cat:'flex',name:'한정판 슈퍼카',price:40000,once:'perm',r:{H:{clutch:2},P:{clutch:2}},pop:1,note:'팬 인기 상승 · 성적이 부진하면 악플이 달릴 수 있다'},
 {id:'pent',cat:'flex',name:'한강뷰 펜트하우스',price:3000000,once:'perm',r:{H:{sta:3,clutch:3},P:{sta:3,clutch:3}},note:'초대형 FA 대박을 터뜨린 슈퍼스타의 최종 자산 · 결혼 생활 안정 · 은퇴 시 칭호'},
 {id:'w1',cat:'watch',name:'클래식 다이버 워치',price:10000,once:'perm',r:{H:{clutch:1},P:{clutch:1}},note:'연봉 협상 소폭 유리'},
 {id:'w2',cat:'watch',name:'하이엔드 스포츠 워치',price:50000,once:'perm',r:{H:{clutch:2},P:{clutch:2}},note:'연봉 협상 유리'},
 {id:'w3',cat:'watch',name:'초경량 투르비옹 워치',price:150000,once:'perm',r:{H:{spd:2,clutch:2},P:{fb:2,clutch:2}},note:'FA 협상 유리'},
 {id:'w4',cat:'watch',name:'전 세계 1점 커스텀 다이아 워치',price:500000,once:'perm',r:{H:{clutch:3},P:{clutch:3}},note:'FA 협상 크게 유리'},
 {id:'school',cat:'give',name:'모교 야구부 훈련 용품 기부',price:5000,once:'season',pop:1,note:'팬 지지율 상승'},
 {id:'found',cat:'give',name:'유소년 야구 장학재단 설립',price:100000,once:'perm',note:'스캔들·구설수 여론 타격 1회 완전 방어'}];
const SHOP_CAT=[['gear','프로 장비'],['self','자기투자'],['flex','럭셔리 플렉스'],['watch','명품 시계 컬렉션'],['give','자선·기부']];
const SHOP_BY={};SHOP.forEach(x=>SHOP_BY[x.id]=x);
function shopOf(n){const s=n.shop||(n.shop={cash:0,earned:0,own:{},log:[],leg:0,season:{y:n.year,c:0,ids:[]},titles:[]});
 if(!s.season||s.season.y!==n.year)s.season={y:n.year,c:0,ids:[]};if(!s.titles)s.titles=[];return s}
function moneyTxt(v){v=Math.max(0,Math.round(v));if(CUR_LG!=='KBO')return won(v);const e=Math.floor(v/10000),r=v%10000,c=Math.floor(r/1000),m=r%1000;
 const out=[];if(e)out.push(`${e.toLocaleString('ko-KR')}억`);if(c)out.push(`${c}천${m?'':'만'}`);if(m)out.push(`${m}만`);return (out.length?out.join(' '):'0')+' 원'}
function watchCount(n){const o=shopOf(n).own;return ['w1','w2','w3','w4'].filter(k=>o[k]).length}
// 연봉·FA 협상 배율 (시계 보유 효과)
function payMul(n,kind){const o=(n.shop&&n.shop.own)||{};return kind==='fa'?1+(o.w3?.07:0)+(o.w4?.1:0):1+(o.w1?.03:0)+(o.w2?.05:0)}
// 상점 능력치 효과는 이미 높은 능력치일수록 덜 오른다 (돈으로 산 성장이 커리어를 뒤집지 않도록)
function shopGain(v,g){const m=v<60?1:v<70?.6:v<80?.35:.15,x=g*m;return Math.floor(x)+(Math.random()<x-Math.floor(x)?1:0)}
function shopState(n,it){const s=shopOf(n);if(it.once==='perm'&&s.own[it.id])return 'own';if(it.once==='season'&&s.season.ids.includes(it.id))return 'done';
 if(s.season.c>=SHOP_MAX)return 'limit';if(s.cash<it.price)return 'poor';return 'ok'}
function shopBuy(n,id){const it=SHOP_BY[id],s=shopOf(n);if(!it||shopState(n,it)!=='ok')return null;
 s.cash-=it.price;s.season.c++;s.season.ids.push(id);if(it.once==='perm')s.own[id]=n.year;s.log.push({y:n.year,id,price:it.price});
 const P=n.p.type==='P'?'P':'H',r=it.r&&it.r[P],fx=[];
 if(r)Object.entries(r).forEach(([k,v])=>{if(n.p.r[k]!=null){const g=shopGain(n.p.r[k],v);n.p.r[k]=clamp(n.p.r[k]+g,1,100);fx.push(g>0?`${LABEL[k]} +${g}`:`${LABEL[k]} 그대로 (이미 최상급)`)}});
 if(it.leg){s.leg+=it.leg;fx.push(`커리어 점수 +${it.leg}`)}if(it.pop){n.popularity+=it.pop;fx.push('인기 상승')}
 if(id==='guard')s.guardY=n.year;
 if(id==='pent'&&!s.titles.includes('초호화 펜트하우스 오너'))s.titles.push('초호화 펜트하우스 오너');
 if(it.cat==='give')s.given=(s.given||0)+it.price;
 if(it.cat==='watch'&&watchCount(n)===4&&!s.titles.includes('🏆 시계 컬렉터 마스터')){s.titles.push('🏆 시계 컬렉터 마스터');keysOf(n.p).forEach(k=>n.p.r[k]=clamp(n.p.r[k]+1,1,100));fx.push('🏆 시계 컬렉터 마스터 · 모든 능력치 +1')}
 news(n,`${it.name} 구매${fx.length?` (${fx.join(', ')})`:''}`);return fx}
// 매년 수입: 연봉 + 인센티브(수상) + 스폰서(인기) · 첫 프로 계약금
function shopIncome(n,yd){const s=shopOf(n);let inc=0;
 if(!s.bonusPaid&&n.bonus){inc+=n.bonus;s.bonusPaid=true}
 if(isPro(yd.level)||MILB.includes(yd.level)){inc+=n.salary||0;inc+=mny(n,(yd.awards||[]).reduce((t,a)=>t+(AW_W[a.k]||0)*500,0));inc+=mny(n,Math.max(0,n.popularity||0)*300)}
 s.cash+=inc;s.earned+=inc;return inc}
// ---- 커리어 도중 커리어 점수 현황 ----
function legacyNow(n){try{return computeEnding(n,'now')}catch(e){return null}}
const LEG_GRADE=[[0,'유망주'],[20,'1군 주전급'],[40,'팀의 핵심'],[60,'올스타급'],[90,'리그 대표 스타'],[120,'명예의 전당 입성권'],[160,'레전드 도전'],[196,'살아있는 레전드']];
const LEG_GOAL=[[60,'은퇴 투어 레전드 대우'],[120,'명예의 전당 헌액'],[196,'살아있는 레전드']];
function legacyGrade(E){const L=E.legacy;let g=LEG_GRADE[0][1];LEG_GRADE.forEach(([v,t])=>{if(L>=v)g=t});
 const nx=LEG_GOAL.find(([v])=>L<v);return {grade:g,next:nx?{need:nx[0]-L,name:nx[1],at:nx[0]}:null}}

// ================= 스토브리그 연봉 협상 (FA와 별도 · 다년 계약이 없는 해) =================
function salTrust(n){return n.flags.salTrust||0}
function salaryEvent(n,so){const tm=teamLabel(n),pf=seasonPerf(n),d=so.offer-so.prev,up=d>0,s=n.yd&&n.yd.stats;
 const why=pf===2?'"올 시즌 팀 내 최고 수준의 활약이었어요. 구단도 그만큼 성의를 보였습니다."':pf===1?'"제 몫은 충분히 해 줬어요. 기여도를 고려한 금액입니다."':pf===0?'"솔직히 기대에 못 미친 시즌이었어요. 구단 고과 기준으로는 이 금액이 최선입니다."':'"출전 기회가 많지 않았죠. 고과 산정에 반영할 기록이 부족했습니다."';
 return ev('front',`${tm} 운영팀장`,'연봉 협상 테이블',`스토브리그. 구단 사무실 협상 테이블에 마주 앉았다.\n운영팀장이 서류를 내민다. ${why}\n\n올해 연봉 ${won(so.prev)} → 구단 제시액 ${won(so.offer)}${up?` (${won(d)} 인상)`:d<0?` (${won(-d)} 삭감)`:' (동결)'}`,[
  {label:'제시액 수락 (도장 찍기)',sub:`${won(so.offer)}에 계약 · 구단과의 신뢰 유지`,act:'salAccept',arg:so},
  {label:'연봉 인상 역제안 (더 요구하기)',sub:'성적·인기·팀 내 입지에 따라 더 받을 수도, 협상이 꼬일 수도 있다',act:'salCounter',arg:so}])}
ACT.salAccept=(n,so)=>{n.salary=so.offer;n.flags.salTrust=Math.min(2,salTrust(n)+.5);news(n,`연봉 ${won(so.offer)} 재계약`);
 return `도장을 찍었다. ${won(so.offer)}.\n운영팀장이 웃으며 악수를 건넸다. "역시 프로답네요. 내년에도 잘 부탁합니다."`};
ACT.salCounter=(n,so)=>{const pf=seasonPerf(n),pop=n.popularity||0,fr=franchise(n),o=ovr(n.p);
 const p=clamp(.32+(pf===2?.28:pf===1?.08:pf===0?-.2:-.25)+Math.min(.2,pop*.04)+(fr?.12:0)+(o>=75?.06:0)+salTrust(n)*.08,.08,.88);
 if(chance(p)){const ask=Math.max(so.offer*rnd(1.08,1.22),so.prev*1.05,so.offer+500),fin=clamp(Math.round(ask/100)*100,3000,320000);n.salary=fin;moraleAdd(n,.6);news(n,`연봉 협상 타결 · ${won(fin)}`);
  return `"좋습니다, 이 정도면 서로 납득할 수 있겠네요." 몇 차례 줄다리기 끝에 운영팀장이 계산기를 내려놓았다.\n협상 타결. 구단 제시액보다 ${won(fin-so.offer)} 많은 ${won(fin)}에 사인했다.\n(사기 상승)`}
 const cut=chance(.5),base=Math.min(so.offer,so.prev),fin=clamp(Math.round(base*(cut?.95:1)/100)*100,3000,320000);n.salary=fin;n.flags.salTrust=salTrust(n)-1;moraleAdd(n,-1.1);n.p.r.clutch=clamp(n.p.r.clutch-1,1,100);news(n,`연봉 협상 난항 · ${cut?'소폭 삭감':'동결'} ${won(fin)}`);
 return `운영팀장의 표정이 굳었다. "선수 측 요구는 구단 고과 기준과 너무 거리가 멉니다."\n협상은 해를 넘기기 직전까지 평행선을 달렸고, 결국 구단 안대로 ${cut?'소폭 삭감된':'동결된'} ${won(fin)}에 도장을 찍었다.\n언론에는 '연봉 협상 진통' 기사가 실렸다.\n(구단 신뢰도 하락 · 사기 하락 · 클러치 -1)`};
// ================= 비시즌 부가수익: 광고 모델 · 용품 스폰서 · 홍보대사 =================
const AD_BRAND={cf:['이온음료','치킨 프랜차이즈','통신사','스포츠 브랜드 의류','국산 SUV','라면'],gear:['국산 배트 브랜드','글러브 공방','스파이크 브랜드','보호장비 업체'],amb:['연고지 시청','유소년 야구 재단','헌혈 캠페인','지역 관광공사']};
function adEvent(n){if(!isPro(n.phase)||n.flags.adYr===n.year)return null;const yd=n.yd,pf=seasonPerf(n),pop=Math.max(0,n.popularity||0),aw=(yd&&yd.awards)||[];
 const big=aw.some(a=>/mvp/.test(a.k)),tit=aw.filter(a=>a.k==='title'||a.k==='ntitle'||a.k==='cy').length,gg=aw.some(a=>/gg|b9/.test(a.k)),star=aw.some(a=>/star/.test(a.k));
 const pr=clamp(.08+Math.min(pop,12)*.025+(pf===2?.2:pf===1?.05:0)+(big?.35:0)+tit*.1+(gg?.08:0)+(star?.05:0),0,.8);if(!chance(pr))return null;n.flags.adYr=n.year;
 const w=yd&&yd.stats?Math.max(0,yd.stats.war||0):0,base=clamp(1000+Math.min(pop,12)*450+w*300+(big?9000:0)+tit*2500+(gg?1500:0)+(star?800:0),1000,40000)*(n.phase==='mlb'?1.6:n.phase==='npb'?1.2:1)*(isM(n)?USDF:1);
 const R=v=>Math.max(300,Math.round(v/100)*100),cf=R(base*rnd(1.25,1.5)),gear=R(base*rnd(.7,.9)),amb=R(base*rnd(.35,.5)),bigTxt=base>=12000;
 const AB=isM(n)?AD_BRAND_M:AD_BRAND,b1=pick(AB.cf),b2=pick(AB.gear),b3=pick(AB.amb);
 return ev('front','에이전트',bigTxt?'대형 광고 제의가 쏟아진다':'비시즌 광고·스폰서 제의',`"${bigTxt?'시상식 이후로 전화가 끊이질 않아요. 이번엔 급이 다릅니다.':'올 시즌 활약 덕분에 몇 군데서 연락이 왔어요.'} 비시즌 일정상 하나만 고르는 게 좋겠습니다."\n\n· ${b1} CF 광고 모델\n· ${b2} 용품 스폰서십\n· ${b3} 홍보대사`,[
  {label:`${b1} CF 광고 모델`,sub:`모델료 ${won(cf)} · 인기 상승 · 촬영 일정으로 클러치 소폭 하락`,act:'adDeal',arg:{k:'cf',b:b1,v:cf}},
  {label:`${b2} 용품 스폰서십`,sub:`후원금 ${won(gear)} · 맞춤 장비 지원으로 주요 능력 상승`,act:'adDeal',arg:{k:'gear',b:b2,v:gear}},
  {label:`${b3} 홍보대사`,sub:`활동비 ${won(amb)} · 인기·커리어 점수 상승`,act:'adDeal',arg:{k:'amb',b:b3,v:amb}},
  {label:'모두 사양하고 훈련에 집중한다',sub:'주요 능력 상승',act:'fx',arg:{main:1,text:'"광고는 은퇴하고 찍어도 됩니다." 비시즌 내내 훈련장으로 향했다.'}}])}
ACT.adDeal=(n,a)=>{const s=shopOf(n);s.cash+=a.v;s.earned+=a.v;let fx='';
 if(a.k==='cf'){n.popularity+=1;n.p.r.clutch=clamp(n.p.r.clutch-1,1,100);fx='인기 +1 · 클러치 -1'}
 else if(a.k==='gear'){ARCH[n.p.arch].main.forEach(k=>{if(n.p.r[k]!=null)n.p.r[k]=clamp(n.p.r[k]+1,1,100)});fx='주요 능력 +1'}
 else{n.popularity+=1;n.legacyBonus+=.5;fx='인기 +1 · 커리어 점수 상승'}
 news(n,`${a.b} ${a.k==='cf'?'광고 모델':a.k==='gear'?'용품 스폰서':'홍보대사'} 계약`);
 return `${a.k==='cf'?`${a.b} 광고 촬영 현장. 감독님 앞에서보다 더 긴장했다. 방송이 나가자 "광고 장인"이라는 별명이 붙었다.`:a.k==='gear'?`${a.b} 장인이 직접 손과 체형을 재 갔다. 몸에 딱 맞는 장비가 도착했다.`:`${a.b} 홍보대사 위촉식. 아이들이 사인을 받으려고 길게 줄을 섰다.`}\n\n${won(a.v)}이 보유 자금에 들어왔다. (${fx})`};
// ================= 올스타 브레이크 (스토리 연출) =================
function allstarEvent(n){const p=n.p,tm=teamLabel(n),mo=moOf(n);
 // 사기(컨디션)가 낮을수록 전반기 강행군 피로 위험이 커진다
 const ks=keysOf(p).filter(k=>k!=='clutch'&&p.r[k]!=null),k1=pick(['sta','wt'].filter(k=>ks.includes(k)).concat(ks.slice(0,1))),k2=pick(ks.filter(k=>k!==k1)),tired=chance(clamp(.06+(5-mo)*.04,.03,.3)),two=tired&&chance(.5);
 const ft=tired?`\n\n하지만 전반기 강행군에 올스타전 일정까지 겹치며 몸이 무거워졌다. 후반기 첫 주, 트레이너가 고개를 저었다.\n(${LABEL[k1]} -1${two?` · ${LABEL[k2]} -1`:''})`:'';
 const e=ev('news','KBO 올스타전','별들의 축제, 올스타전',`7월, 전반기 성적으로 올스타 베스트12에 뽑혔다.\n팬 투표 결과 발표 직후 구단 트레이너가 조용히 다가왔다. "전반기에 많이 뛰었어. 나가는 건 영광이지만, 쉬는 것도 방법이야."`,[
  {label:'올스타전에 출전한다',sub:'인기·사기 크게 상승 · 컨디션이 나쁘면 피로가 쌓일 수 있다'},
  {label:'사양하고 휴식 · 몸과 마음 재정비',sub:'피로 위험 없음 · 사기 회복 · 인기는 그대로, 팬 반응은 엇갈린다'}]);
 e.data={story:1,allstar:1,fx:[{pop:1,mo:1.4,leg:.3,dr:tired?[k1].concat(two?[k2]:[]):[]},{pop:0,mo:1,leg:0,dr:[]}],
  res:[`${tm} 유니폼 대신 올스타 유니폼을 입고 리그 최고 스타들과 같은 더그아웃에 앉았다.\n${p.type==='P'?'마운드에 오르자 관중석이 휴대폰 불빛으로 물결쳤다.':'타석에 들어서자 관중석에서 응원가가 울려 퍼졌다.'} 팬 사인회 줄은 경기장 밖까지 이어졌다.\n\n(인기 상승 · 사기 크게 상승)${ft}`,
   `"몸 관리 차원에서 이번 올스타전은 사양하겠습니다." 구단을 통해 짧은 입장을 냈다.\n나흘 동안 휴대폰을 끄고 푹 잤다. 후반기 첫 훈련, 몸이 가볍다.\n커뮤니티에서는 "프로답다"는 말과 "팬 서비스가 아쉽다"는 말이 엇갈렸다.\n\n(사기 회복 · 피로 없음)`]};
 return e}
function allstarPick(n,id,i){const f=findPend(n,id);if(!f)return;let ev=f.e;if(ev.type==='ticker'){for(const mo of ev.data.months)for(const it of mo.items)if(it.post&&it.post.id===id)ev=it.post}
 const d=ev.data;if(!d||!d.allstar||d.picked!=null)return;d.picked=i;const x=d.fx[i]||d.fx[0],p=n.p;
 n.popularity+=x.pop;moraleAdd(n,x.mo,true);n.legacyBonus+=x.leg;x.dr.forEach(k=>{p.r[k]=clamp(p.r[k]-1,1,100)});if(i===1)n.flags.asRest=n.year}

// ================= 🇺🇸 MLB 독립 플레이 모드 =================
// 기존 KBO 커리어 로직은 그대로 두고, n.league==='MLB'인 커리어에서만 아래 함수들이 끼어든다.
// 금액 단위: $K (won()이 CUR_LG를 보고 달러로 표기) · 마이너리그 단계: n.phase='milb', n.milb.lv
// WBC 참가 20개국: [코드, 국기, 이름, 전력(1~5), 입단 루트(draft=MLB 드래프트 · intl=국제 아마추어 계약)]
const WBC_NATS=[['kor','🇰🇷','대한민국',3.5,'intl'],['usa','🇺🇸','미국',5,'draft'],['jpn','🇯🇵','일본',5,'intl'],['twn','🇹🇼','대만',3,'intl'],['aus','🇦🇺','호주',2.5,'intl'],
 ['cze','🇨🇿','체코',1.5,'intl'],['ita','🇮🇹','이탈리아',2,'intl'],['ned','🇳🇱','네덜란드',3,'intl'],['gbr','🇬🇧','영국',1.5,'intl'],['isr','🇮🇱','이스라엘',2,'intl'],
 ['dom','🇩🇴','도미니카공화국',5,'intl'],['ven','🇻🇪','베네수엘라',4.5,'intl'],['pur','🇵🇷','푸에르토리코',4,'draft'],['can','🇨🇦','캐나다',3,'draft'],['mex','🇲🇽','멕시코',3.5,'intl'],
 ['cub','🇨🇺','쿠바',3.5,'intl'],['pan','🇵🇦','파나마',2.5,'intl'],['col','🇨🇴','콜롬비아',2.5,'intl'],['nic','🇳🇮','니카라과',2,'intl'],['bra','🇧🇷','브라질',1.5,'intl']];
const NAT_BY={};WBC_NATS.forEach(([id,flag,name,str,route])=>NAT_BY[id]={id,flag,name,str,route});
Object.assign(NAT,{cze:['체코','#11457e'],ita:['이탈리아','#0a6e3a'],gbr:['영국','#1d2f6b'],isr:['이스라엘','#1f5fb4'],can:['캐나다','#c8102e'],pan:['파나마','#1f3f8f'],col:['콜롬비아','#d4a017'],nic:['니카라과','#1d58a8'],bra:['브라질','#1d7a3a']});
Object.entries(NAT).forEach(([id,[name,c1]])=>{if(!TEAM[id])TEAM[id]={id,name,c1,c2:'#ffffff'}});
const natOf=n=>NAT_BY[n&&n.nat]||NAT_BY.kor;
const LATIN=new Set(['dom','ven','col','nic','pan','cub','bra','mex']); // 루키리그: 중남미 → 도미니칸 서머리그, 그 외 → 애리조나 컴플렉스리그
// 국적별 출신 학교 (유명 고교·아카데미) · 대한민국은 KBO 모드 고교 목록을 그대로 쓴다 · 학교 등급은 숨김(전원 동일 출발선)

const NCAA=["밴더빌트대", "LSU", "플로리다대", "텍사스대", "스탠퍼드대", "UCLA", "아칸소대", "오리건주립대", "TCU", "웨이크포레스트대"];

const mSchools=(natId,route)=>route==='ncaa'?NCAA:natId==='kor'?ALL_SCHOOLS:(M_SCHOOLS[natId]||M_SCHOOLS.usa);
const mHighSchool=nat=>pick(mSchools(nat.id));
const mAcademy=mHighSchool;
const EN_FIRST=['제이크','라이언','타일러','브랜던','카터','메이슨','타일러','잭슨','오스틴','콜','헌터','루이스','호세','후안','미겔','카를로스','라파엘','에두아르도','케빈','대니'];
const EN_LAST=['밀러','존슨','윌리엄스','브라운','데이비스','가르시아','로드리게스','마르티네스','에르난데스','로페스','곤살레스','앤더슨','톰프슨','화이트','해리스','클라크','루이스','워커','영','라미레스'];
const randNameM=()=>`${pick(EN_FIRST)} ${pick(EN_LAST)}`;
const mLg=n=>((TEAM[n.mlb&&n.mlb.team]||{}).div||'AL').slice(0,2); // AL / NL
Object.assign(AW_W,{milb:.3});Object.assign(AW_NAME,{milb:'마이너리그 수상'});
// 금액 환산: KBO 기준(만원) 금액 → MLB 모드($K)
const mny=(n,v)=>isM(n)?Math.round(v*USDF):v;

// ---- 새 커리어: 모드 1(국적별 루트) / 모드 2(MLB 1라운더 Top 10 픽) ----
function mlbStart(f,mode){const nat=NAT_BY[f.nat]||NAT_BY.usa;
 const route=mode===2?'first':nat.route==='draft'?(f.mroute==='ncaa'?'ncaa':'draft'):'intl';
 const hs=route!=='ncaa'&&f.school&&mSchools(nat.id).includes(f.school)?f.school:mHighSchool(nat); // 고른 학교 · 없으면 국적 목록에서 무작위
 const n=newGame(Object.assign({},f,{school:hs}));
 Object.assign(n,{league:'MLB',nat:nat.id,route,tier:2,mil:{status:nat.id==='kor'?'none':'na',left:0},fa:{service:0,need:99,count:0},svc:0,mc:{arb:0}});
 const T0=route==='intl'?`${hs} 입단 · 국제 아마추어 계약을 노린다`:`${hs} 야구부 입단 · 등번호 ${f.no}번`;
 n.news=[`2027 ${T0}`];n.log=[{y:2027,t:T0}];
 const grow=(yrs,tg)=>{for(let g=1;g<=yrs;g++){n.grade=g;if(n.p.two)twoGrowth(n,'hs',1);else growth(n,'hs',1);for(let c=0;c<2;c++)applyCamp(n,campInfo(n).rec,0)}
  if(tg){let it=0;while(ovr(n.p)<tg&&it++<60)applyCamp(n,pick(campInfo(n).keys.filter(k=>k!==campInfo(n).mis)),0)}};
 if(route==='ncaa'){grow(2,null);const u=NCAA.includes(f.school)?f.school:pick(NCAA);Object.assign(n,{phase:'univ',univ:u,grade:1,age:18,year:2029,source:'univ',stage:'pre'});
  n.news=[`2029 ${u} 야구부 입학. 3학년을 마치면 만 21세에 MLB 드래프트에 나간다.`];n.log=[{y:2029,t:`${hs} 졸업 · ${u} 야구부 입학`}]}
 if(route==='first'){grow(3,ri(56,64)-(n.p.two?6:0));Object.assign(n,{year:2029,age:18,grade:3,stage:'offs'});n.flags.quick=true;
  n.news=[`2029 ${hs} 졸업반. ${nat.route==='draft'?'전미':'세계'} 최대어로 꼽히며 MLB 드래프트를 기다린다.`];n.log=[{y:2029,t:`${hs} 졸업반 · MLB 드래프트 Top 10 후보`}];
  n.queue=[mDraftEvent(n,'hs',{team:f.team,slot:ri(1,10)})]}
 return n}

// ---- 아마추어: 고교·아카데미·NCAA ----
function mScoutEstimate(n,src){const v=ovr(n.p)+Math.min(12,cnt(n,'amateur')*3)+n.buzz-(n.flags.surgYear===n.year?10:0)-(src==='univ'?3:0);
 return v>=70?'1라운드 상위 지명 유력':v>=64?'1~2라운드 지명 후보':v>=57?'3~5라운드 예상':v>=50?'중하위 라운드 예상':v>=44?'20라운드 안쪽, 막차 가능성':'이대로면 지명받기 어렵다'}
function mPathEvent(n){
 return ev('manager',`${n.school} 감독`,'시니어 시즌 종료, 운명의 갈림길',`"MLB 스카우트들 평가는 '${mScoutEstimate(n,'hs')}'이다. 드래프트에 나가서 바로 프로에 갈 거냐, 대학에서 3년 더 키우고 만 21세에 도전할 거냐."`,[
  {label:'MLB 신인 드래프트 참가',sub:'20라운드 · 30개 구단 · 실시간 중계',act:'mEnterDraft',arg:'hs'},
  {label:'NCAA 대학 진학',sub:'3학년을 마치면 만 21세에 다시 드래프트에 나간다',act:'mChooseNcaa'}])}
function mNcaaEvent(){return ev('front','진로 상담','NCAA 대학 선택','디비전 I 명문 대학들에서 장학금 제안이 왔다. 어디로 갈까?',shuffle(NCAA).slice(0,6).map(u=>({label:u,act:'mEnrollNcaa',arg:u})))}
// 드래프트 슬롯 보너스($K): 1번 약 $9.7M → 10번 약 $5M → 1라운드 끝 약 $2.5M → 이후 급감
function mDraftSlotBonus(i){return Math.round(i<=10?9700-(i-1)*520:i<=30?5000-(i-10)*125:i<=75?2500-(i-30)*30:i<=150?1150-(i-75)*8:i<=300?550-(i-150)*2.6:125)}
const mDraftPos=p=>p.type==='P'?(p.throws==='L'?'좌완 투수':'우완 투수'):['LF','CF','RF'].includes(p.pos)?'외야수':p.pos==='C'?'포수':'내야수';
function mDraftEvent(n,source,force){const o=ovr(n.p),PER=30,TOT=600;
 let v=source==='hs'?o+Math.min(12,cnt(n,'amateur')*3)+n.buzz+rnd(-4,4):o+Math.min(12,cnt(n,'amateur')*2.5)-3+rnd(-4,4);if(n.flags.surgYear===n.year)v-=rnd(6,12);
 let pk=source==='hs'?Math.round((70-v)*14)+1+ri(-8,8):Math.round((76-v)*12)+1+ri(-6,6);if(v>=(source==='hs'?72:78))pk=ri(1,8);pk=Math.max(1,pk);
 let my=pk<=TOT?pk:null;const order=shuffle(MLB.map(t=>t.id));
 if(force){my=force.slot;order.splice(order.indexOf(force.team),1);order.splice(force.slot-1,0,force.team)}
 const from=source==='hs'?n.school:n.univ,picks=[];
 for(let i=1;i<=TOT;i++){const team=order[(i-1)%PER];
  if(i===my)picks.push({i,team,name:n.p.name,school:from,pos:mDraftPos(n.p),me:true});
  else picks.push({i,team,name:randNameM(),school:chance(.55)?pick(NCAA):'고교',pos:pick(['우완 투수','우완 투수','좌완 투수','포수','내야수','내야수','외야수'])})}
 const lv=force?'tripleA':source==='univ'?'singleA':'rookie',bonus=my?mDraftSlotBonus(my):0;
 return {id:uid(),type:'draft',who:'news',speaker:'MLB',title:`${n.year} MLB 신인 드래프트`,data:{picks,my,source,lg:'MLB',per:PER,bonus,lv,salTxt:`${LV[lv].name} 연봉 ${usd(LC('MLB').salary.milb[lv])}`},choices:[{act:'draftDone'}]}}
function mDraftDone(n,e){const {my,picks,per,bonus,lv}=e.data;
 if(!my){n.queue.unshift(mUndraftedEvent(n,e.data.source));return null}
 const pk=picks[my-1],r=Math.ceil(my/per),s=(my-1)%per+1;
 n.flags.draft={round:r,slot:s,team:pk.team,year:n.year,lg:'MLB'};news(n,`MLB 드래프트 ${r}라운드 ${s}순위(전체 ${my}번) ${TEAM[pk.team].name} 지명`);
 mSignOrg(n,pk.team,bonus,lv);n.queue.unshift(interviewEvent(n,'draft',{round:Math.min(r,11),slot:s,team:pk.team}));
 return `${TEAM[pk.team].name} 입단 계약 완료.\n사이닝 보너스 ${usd(bonus)} · ${LV[lv].name}에서 프로 생활을 시작한다.${lv==='tripleA'?'\n특급 유망주 대우. 빅리그 콜업까지 한 계단만 남았다.':''}`}
function mUndraftedEvent(n,src){const ch=[];
 if(src==='hs')ch.push({label:'NCAA 대학에 진학한다',sub:'3학년을 마치고 만 21세에 다시 드래프트에 나간다',act:'mChooseNcaa'});
 ch.push({label:'독립리그에 입단한다',sub:'MLB 구단 스카우트의 눈에 들어 마이너 계약을 노린다',act:'goIndie'});
 if(src!=='hs')ch.push({label:'야구공을 내려놓는다',act:'retire',arg:'early'});
 return ev('family','휴대폰 화면','끝내 불리지 않은 이름','20라운드, 600번째 지명까지 끝났다. 내 이름은 없었다.\n하지만 야구는 아직 끝나지 않았다.',ch)}
// 국제 아마추어 자유계약 (만 16~18세): 매년 겨울 계약 제의 · 만 18세 겨울이 마지막 기회
function mIntlOfferEvent(n){const o=ovr(n.p),g=n.grade,last=g>=3,need=g===1?40:g===2?43:0;
 if(!last&&o<need){news(n,'국제 아마추어 계약 제의 없음 · 쇼케이스에서 더 보여 주자');return null}
 const k=o>=55?3:o>=46?2:1,base=o>=58?rnd(2500,5000):o>=52?rnd(800,2500):o>=46?rnd(150,800):rnd(10,60);
 const L=shuffle(MLB).slice(0,k).map(t=>({team:t.id,bonus:Math.round(base*rnd(.85,1.15)/10)*10}));
 const ch=L.map(x=>({label:`${TEAM[x.team].name} 계약 (${x.div||TEAM[x.team].div})`,sub:`사이닝 보너스 ${usd(x.bonus)} · ${LATIN.has(n.nat)?'도미니칸 서머리그':'애리조나 컴플렉스리그'}에서 시작`,act:'mIntlSign',arg:x}));
 if(!last)ch.push({label:'1년 더 기다린다',sub:'자국에서 한 시즌 더 뛰며 몸값을 올린다',act:'none'});
 return ev('scout',`MLB 국제 스카우트`,last?'마지막 국제 계약 기회':'국제 아마추어 계약 제의',`"${natOf(n).name} 무대에서 계속 지켜봤다. 자국 프로 대신 우리와 바로 계약하자. 빅리그로 가는 가장 빠른 길이다."\n${k}개 구단이 계약서를 내밀었다.${last?'\n만 18세 겨울, 이번이 국제 계약의 마지막 기회다.':''}`,ch)}
function mSignOrg(n,team,bonus,lv){n.phase='milb';n.grade=null;n.bonus=(n.bonus||0)+bonus;n.proStart=n.year+1;n.source=n.source||'hs';
 n.mlb={done:true,team,years:0,seasons:(n.mlb&&n.mlb.seasons)||0,annual:0,yrs0:0,str:pick(['contend','mid','rebuild']),mv:false,tv:false,oo:false,optUsed:true};
 n.milb={lv,yrs:0,lvYrs:0,rk:LATIN.has(n.nat)?'도미니칸 서머리그':'애리조나 컴플렉스리그'};n.salary=LC('MLB').salary.milb[lv];n.svc=n.svc||0;n.mc=n.mc||{arb:0};
 n.queue.unshift(numberEvent(n,team,'mlb','입단 · 등번호 선택'))}

// ---- 마이너리그 ----
function milbPre(n){const q=[];
 if(n.route==='intl'&&n.flags.interp==null){q.push(ev('front',`${TEAM[n.mlb.team].name} 국제 담당`,'낯선 땅, 낯선 언어',`${n.milb.rk} 첫 스프링 트레이닝. 클럽하우스에서 들리는 말의 절반도 알아듣지 못했다.\n코치의 지시, 식당 메뉴, 버스 시간표까지 모든 게 시험이다.\n"통역을 붙여 줄 수도 있다. 대신 네가 직접 부딪쳐 배우는 게 더 빠를 수도 있지."`,[
  {label:'구단에 통역사를 요청한다',sub:'타지 적응 페널티 절반 · 코칭을 정확히 흡수한다',act:'mInterp',arg:1},
  {label:'혼자 부딪쳐 본다',sub:'클러치 +2 · 적응 페널티는 그대로',act:'mInterp',arg:0}]))}
 if(chance(.35))q.push(pick([
  ()=>ev('coach','룸메이트','12시간 버스 원정',`밤새 달리는 마이너리그 원정 버스. 좌석은 좁고 에어컨은 고장 났다.\n룸메이트가 이어폰 한쪽을 건넸다. "빅리그 가면 전세기 탄다. 그 생각만 해."`,[
   {label:'영상 분석을 한다',sub:'선구안/제구 소폭 상승',act:'fx',arg:{r:n.p.type==='P'?{ctrl:1}:{eye:1},text:'휴대폰 화면 속 투구/타격 영상을 수십 번 돌려 봤다.'}},
   {label:'푹 잔다',sub:'클러치 소폭 상승',act:'fx',arg:{r:{clutch:1},text:'도착하자마자 바로 경기. 그래도 몸은 가볍다.'}}]),
  ()=>ev('family','호스트 패밀리','호스트 패밀리의 저녁 식사',`마이너리그 연봉으로는 월세도 빠듯하다. 구장 근처 호스트 패밀리 집에서 지내게 됐다.\n"우리 집 냉장고는 네 거야. 꼭 빅리그 가서 우리 아이들한테 사인해 줘."`,[
   {label:'고마움을 잊지 않는다',sub:'클러치 +1 · 인기 상승',act:'fx',arg:{r:{clutch:1},pop:1,text:'아이들이 마당에서 내 투구폼/타격폼을 따라 한다.'}}]),
  ()=>ev('coach','타격·투수 코디네이터','데이터 피드백',`구단 육성 코디네이터가 태블릿을 내밀었다. 회전수, 발사각, 무브먼트 그래프가 빼곡하다.\n"네 장점은 이 숫자다. 이 숫자만 키우면 된다."`,[
   {label:'장점을 더 키운다',sub:'주요 능력 상승',act:'fx',arg:{main:1,text:'장점 하나를 무기로 만들기로 했다.'}},
   {label:'약점을 메운다',sub:'모든 능력 고르게 소폭 상승',act:'fx',arg:{all:1,risk:{p:.4,text:'욕심이 과했다. 밸런스가 잠시 흔들렸다.',r:{clutch:-1}},text:'약점 보완 드릴을 매일 반복했다.'}}])])());
 return q}
function milbSeason(n,st,share){const yd=n.yd,lv=yd.level,o=ovr(n.p),pf=seasonPerf(n),M=n.milb;M.yrs=(M.yrs||0)+1;M.lvYrs=(M.lvYrs||0)+1;
 yd.notes.unshift(`${lv==='rookie'?M.rk:LV[lv].name} 시즌 · ${teamName(n.mlb.team)} 산하 팀에서 ${st.G}경기 출전`);
 intlYear(n,st,false);intlYear(n,st,true);
 if(pf===2){yd.awards.push({name:`${LV[lv].name} 올스타`,k:'milb'});yd.notes.push(`7월 · ${LV[lv].name} 올스타 선정`)}
 if(pf===2&&chance(.35)){yd.awards.push({name:`${LV[lv].name} 시즌 MVP`,k:'milb'});n.buzz+=1}
 if(o>=58&&n.age<=24&&!n.flags.top100){n.flags.top100=n.year;n.popularity+=1;yd.notes.push('MLB 파이프라인 유망주 Top 100 진입 · 현지 팬들이 이름을 외우기 시작했다')}
 const next=MILB[MILB.indexOf(lv)+1]||'mlb',thr=LC('MLB').promote[lv];if(thr&&o>=thr+4&&share>=.6)yd.notes.push(`시즌 막판 ${next==='mlb'?'빅리그 콜업 대기 명단':LV[next].name+' 승격 대상자'}로 분류됐다`)}
function mOffMilb(n,q){const PR=LC('MLB').promote,ORD=[...MILB,'mlb'],lv=n.milb.lv,o=ovr(n.p),pf=seasonPerf(n);
 let to=lv;for(let j=0;j<2;j++){const t=PR[to];if(!t)break;if(o>=t||(j===0&&o>=t-3&&pf===2))to=ORD[ORD.indexOf(to)+1];else break;if(to==='mlb')break}
 if(to==='mlb'){q.push(mCallupEvent(n));return}
 if(to!==lv){q.push(ev('front',`${TEAM[n.mlb.team].name} 육성팀`,`${LV[to].name} 승격`,`"${LV[lv].name}에서 할 건 다 했다. 다음 시즌은 ${LV[to].name}에서 시작한다."\n한 계단 올라섰다. 빅리그 콜업 기준까지 OVR ${Math.max(0,PR.tripleA-o)} 남았다.`,[{label:`${LV[to].name}로 간다`,sub:`연봉 ${usd(LC('MLB').salary.milb[to])}`,act:'mPromote',arg:to}]));return}
 const lim={rookie:21,singleA:24,doubleA:27,tripleA:31}[lv];
 if(n.age>=lim){q.push(mReleaseEvent(n,'milb'));return}
 news(n,`${LV[lv].name} 잔류 · 다음 승격 기준 OVR ${PR[lv]}`)}
function mCallupEvent(n){const tm=TEAM[n.mlb.team].name,first=!n.flags.mDebut;
 return ev('gm',`${tm} 단장`,first?'빅리그 콜업!':'다시 빅리그로',first?`트리플A 클럽하우스. 감독이 문을 열고 들어와 이름을 불렀다.\n"짐 싸라. 내일부터 ${tm} 유니폼이다."\n동료들이 맥주 샤워를 퍼부었다. 메이저리그 40인 로스터 등록, 서비스 타임 시계가 돌기 시작한다.`:`"다시 올라와라. 이번엔 내려가지 않게 해."`,[
  {label:first?'빅리그 데뷔를 준비한다':'빅리그로 돌아간다',sub:`최저 연봉 ${usd(LC('MLB').salary.min)} · 서비스 타임 누적 시작`,act:'mCallup'}])}
function mReleaseEvent(n,kind){const tm=TEAM[n.mlb.team].name;
 return ev('gm',`${tm} 단장`,kind==='mlb'?'지명할당(DFA) · 방출':'마이너리그 방출',kind==='mlb'?`"로스터 자리가 필요하다. 오늘부로 지명할당(DFA) 처리됐다. 웨이버를 통과하면 자유의 몸이다."`:`"더는 자리를 보장할 수 없다. 미안하다."\n${LV[n.milb.lv].name}에서 ${n.age}세. 유니폼을 반납했다.`,[
  {label:'다른 구단 마이너 계약에 도전',sub:'스프링 트레이닝 초청 선수로 다시 증명한다',act:'mTryout',arg:kind},
  {label:'독립리그로 간다',sub:'다시 스카우트 눈에 들기를 기다린다',act:'goIndie'},
  {label:'현역 은퇴를 선언한다',act:'retire',arg:'retire'}])}

// ---- 빅리그 서비스 타임 4단계 계약 ----
// ① 마이너: $30K~$50K · 서비스 타임 없음  ② 1~2년 차: 최저 연봉 $760K~ (슈퍼 투)  ③ 3~5년 차: 연봉 조정 · 논텐더 · 조기 연장  ④ 6년+: FA · 퀄리파잉 오퍼 · 10-and-5
const mStage=n=>{if(n.phase==='milb')return '마이너리그 (서비스 타임 미누적)';const s=n.svc||0,M=n.mlb;
 if(M&&M.years>0)return `다년 계약 잔여 ${M.years}년`;if(s>=6)return 'FA 자격 (서비스 타임 6년+)';if(s>=3||(n.mc&&n.mc.superTwo))return `연봉 조정 ${(n.mc&&n.mc.arb||0)+1}년 차 대상`;return '구단 통제기 · 최저 연봉'};
function mArbValue(n){const w3=Math.max(0,avgWar(n,'mlb',3)),w=Math.max(0,n.yd&&n.yd.stats?n.yd.stats.war:w3),k=(n.mc.arb||0)+1,prev=Math.max(n.salary||0,LC('MLB').salary.min);
 const v=k===1?700+w3*1100+w*500:prev*1.15+w*1700;return clamp(Math.round(v/50)*50,prev,32000)}
function mArbEvent(n,st2){const v=mArbValue(n),off=Math.round(v*rnd(.84,.92)/50)*50,ask=Math.round(v*rnd(1.08,1.2)/50)*50,mid=Math.round((off+ask)/100)*50;
 return ev('front',`${TEAM[n.mlb.team].name} 단장실`,'연봉 조정 협상',`${st2?'2년 차 성적 최상위권. "슈퍼 투(Super Two)" 자격으로 1년 일찍 연봉 조정에 들어갔다.\n':''}연봉 조정 ${(n.mc.arb||0)+1}년 차 겨울. 양측이 금액을 써냈다.\n· 구단 제시액 ${usd(off)}\n· 선수 요구액 ${usd(ask)}\n청문회까지 가면 조정위원 3명이 둘 중 하나만 고른다.`,[
  {label:'구단 제시액에 사인',sub:`${usd(off)} · 구단과 관계 유지`,act:'mArb',arg:{v:off,k:'off'}},
  {label:'중간 금액으로 합의',sub:`${usd(mid)} · 청문회 없이 마무리`,act:'mArb',arg:{v:mid,k:'mid'}},
  {label:'연봉 조정 청문회로 간다',sub:`이기면 ${usd(ask)}, 지면 ${usd(off)} · 법정 공방은 감정이 상한다`,act:'mArb',arg:{v:ask,off,k:'hear'}}])}
function mExtEvent(n){const pre=(n.svc||0)<3,w3=Math.max(0,avgWar(n,'mlb',3)),yrs=pre?ri(6,8):ri(5,7);
 const ann=Math.round(clamp((3000+w3*3200)*(pre?.75:1)*payMul(n,'fa')*rnd(.92,1.08),5000,34000)/100)*100;
 return ev('gm',`${TEAM[n.mlb.team].name} 단장`,'조기 다년 연장 계약 제안',`"FA까지 기다릴 필요 없다. 지금 평생 쓸 돈을 보장하겠다."\n구단이 FA 전까지 묶어 두려는 선제안이다. 사인하면 연봉 조정 해마다 겪을 줄다리기도, FA 대박의 꿈도 함께 사라진다.`,[
  {label:`${yrs}년 ${usd(ann*yrs)} 연장 계약`,sub:`연평균 ${usd(ann)} · 장기 안정 · 원클럽맨의 길`,act:'mExtend',arg:{team:n.mlb.team,yrs,annual:ann}},
  {label:'거절하고 해마다 증명한다',sub:pre?'최저 연봉을 받으며 연봉 조정·FA를 노린다':'연봉 조정으로 간다',act:'mExtNo'}])}
function mPreArbSalary(n){const w=n.yd&&n.yd.stats?n.yd.stats.war:0;n.salary=Math.max(n.salary||0,LC('MLB').salary.min+Math.round(n.svc||0)*20+(w>=3?40:w>=1.5?20:0));news(n,`구단 통제기 연봉 ${usd(n.salary)}`)}
const MFA=[{min:8,t:'S+',ann:[45000,70000],yrs:[10,12]},{min:6,t:'S',ann:[30000,45000],yrs:[9,11]},{min:4.2,t:'A',ann:[20000,32000],yrs:[5,8]},{min:2.5,t:'B',ann:[10000,20000],yrs:[3,5]},{min:1,t:'C',ann:[3000,10000],yrs:[1,3]},{min:-99,t:'D',ann:[1000,3000],yrs:[1,1]}];
function mFaMarket(n){const w=avgWar(n,'mlb',3),T=MFA.find(x=>w>=x.min),a=n.age;let ann=T.ann[0]+(T.ann[1]-T.ann[0])*clamp(rnd(0,1)*.6+clamp((w-T.min)/3,0,1)*.4,0,1),yrs=ri(T.yrs[0],T.yrs[1]);
 if(a>=36){ann*=.6;yrs=Math.min(yrs,2)}else if(a>=33){ann*=.8;yrs=Math.min(yrs,4)}else if(a>=31)yrs=Math.min(yrs,7);
 return {ann:Math.round(ann*payMul(n,'fa')/100)*100,yrs,tier:T.t,w}}
function mFaEvent(n,kind){const M=mFaMarket(n),top=['S+','S','A'].includes(M.tier),nt=kind==='nt',from=n.mlb.team;
 const k=nt?2:top?4:3,tiers=shuffle(['contend','mid','rebuild',pick(['contend','mid'])]);
 const L=shuffle(MLB.filter(t=>t.id!==from)).slice(0,k).map((t,i)=>{const s=tiers[i%4],P={contend:[1,1.12],mid:[.95,1.08],rebuild:[.9,1.05]}[s];
  return {team:t.id,name:t.name,div:t.div,str:s,annual:Math.round(M.ann*rnd(P[0],P[1])*(nt?.7:1)/100)*100,yrs:nt?1:clamp(M.yrs+(chance(.3)?ri(-1,1):0),1,12),mv:(n.svc||0)>=5,tv:top&&chance(.5),oo:false}});
 const ch=L.map(x=>offerChoice(x,'mFaSign'));
 if(!nt){const T=TEAM[from],home={team:from,name:T.name,div:T.div,str:n.mlb.str||'mid',annual:Math.round(M.ann*rnd(.94,1.02)/100)*100,yrs:M.yrs,mv:(n.svc||0)>=5,tv:top,oo:false};
  ch.unshift(Object.assign(offerChoice(home,'mFaSign'),{label:`${T.name} 잔류 (${T.div})`}));
  if(['S+','S','A','B'].includes(M.tier)&&!n.mc.qoGot)ch.push({label:`퀄리파잉 오퍼 수락 (1년 ${usd(LC('MLB').salary.qo)})`,sub:'원소속팀과 1년 계약 · 내년에 다시 FA (퀄리파잉 오퍼는 커리어에 한 번)',act:'mQO'})}
 if(n.age>=35||nt)ch.push({label:'현역 은퇴를 선언한다',act:'retire',arg:'retire'});
 const head=nt?'논텐더로 풀려났다. 시장의 평가는 냉정하다.':M.tier==='S+'||M.tier==='S'?`역대급 FA 시장이 열렸다. 30개 구단 단장들이 에이전트에게 전화를 건다.\n"10년 이상 초대형 계약도 테이블에 올라와 있습니다."`:`서비스 타임 6년. 드디어 FA다.\n"여러 구단이 관심을 보였어요. 조건을 비교해 보세요."`;
 return {id:uid(),type:'offers',who:'front',speaker:'에이전트',title:nt?'논텐더 FA · 새 팀 찾기':'MLB FA 시장 개방',text:head,choices:ch}}

function mOffMlb(n,q){const w=n.yd&&n.yd.stats?n.yd.stats.war:0,o=ovr(n.p),M=n.mlb,svc=n.svc||0;n.mc=n.mc||{arb:0};
 {const tr=twoRecheck(n);if(tr)q.push(tr)}
 if(n.age>=43){q.push(ev('news','세월','마지막 시즌','몸이 먼저 신호를 보낸다. 이제는 내려놓을 때다.',[{label:'유니폼을 벗는다',act:'retire',arg:'age'}]));return}
 const TF=LC('MLB').service.tenFive;if(!M.tv&&svc>=TF[0]&&n.year-(n.mc.joinY||n.year)+1>=TF[1]){M.tv=true;n.mc.tenFive=true;news(n,'10-and-5 권리 획득 · 전 구단 트레이드 거부권');
  q.push(notice('10-and-5 권리 해금',`빅리그 서비스 타임 ${Math.floor(svc)}년, ${TEAM[M.team].name}에서만 5시즌 연속.\n노사협약에 따라 '10-and-5' 권리가 자동으로 생겼다. 이제 어떤 트레이드도 본인 동의 없이는 불가능하다.`,'front','MLB 선수노조'))}
 if(M.years>0){M.years--;if(M.years>0){if(!M.tv&&chance(.06))q.push(mlbTradeEvent(n));return}news(n,`${TEAM[M.team].name} 계약 만료`);M.annual=0}
 if(svc>=LC('MLB').service.fa){q.push(mFaEvent(n));return}
 if(n.age>=35&&(o<62||w<0)){q.push(mReleaseEvent(n,'mlb'));return}
 const st2=svc>=2&&svc<3&&!n.mc.st2&&avgWar(n,'mlb',2)>=3.2;if(st2){n.mc.st2=true;n.mc.superTwo=true}
 if(svc<3&&!n.mc.superTwo){
  if(w<0&&o<78&&chance(.5)){q.push(ev('gm',`${TEAM[M.team].name} 단장`,'트리플A 아웃라이트',`"40인 로스터 자리가 필요하다. 지명할당(DFA) 후 트리플A로 보낸다. 다시 올라올 기회는 있다."`,[
   {label:'트리플A에서 다시 시작한다',sub:'콜업 기준 OVR 70을 다시 넘어야 한다',act:'mOutright'},{label:'FA 선언 · 다른 구단 마이너 계약',sub:'새 팀 스프링 트레이닝 초청 선수로 도전',act:'mTryout',arg:'mlb'}]));return}
  mPreArbSalary(n);if(!n.mc.extY&&avgWar(n,'mlb',2)>=4&&chance(.4))q.push(mExtEvent(n));
  else if(!M.tv&&chance(.04))q.push(mlbTradeEvent(n));return}
 if(w<.3&&o<80&&chance(.5)){q.push(ev('gm',`${TEAM[M.team].name} 단장`,'논텐더(Non-tender) 방출',`연봉 조정 마감일. 구단은 계약을 제시하지 않았다.\n"연봉 조정으로 오를 금액만큼의 활약을 기대하기 어렵다." 논텐더, 자유의 몸이 됐다.`,[{label:'FA 시장에서 새 팀을 찾는다',act:'mNonTender'}]));return}
 if(!n.mc.extY&&avgWar(n,'mlb',3)>=3.5&&n.age<=31&&chance(.5))q.push(mExtEvent(n));else q.push(mArbEvent(n,st2))}

// ---- MLB 모드 비시즌 분기 (buildOff에서 호출) ----
function mOff(n,q){const o=ovr(n.p);
 if(n.phase==='hs'){if(n.route==='intl'){const e=mIntlOfferEvent(n);if(e)q.push(e)}else if(n.grade===3)q.push(mPathEvent(n))}
 else if(n.phase==='univ'){if(n.grade>=3){q.push(notice('MLB 드래프트 자격',`${n.univ} 3학년 시즌이 끝났다. 만 21세, 드디어 대졸 드래프트 자격이다.`,'news','NCAA'));q.push(mDraftEvent(n,'univ'))}}
 else if(n.phase==='indie'){
  if(o>=48||chance(.15)){const t=pick(MLB),lv=o>=60?'doubleA':'singleA';q.push(ev('scout',`${t.name} 스카우트`,'마이너리그 계약 제안',`"독립리그에서 뛰는 모습 계속 지켜봤어. ${LV[lv].name}부터 시작하자. 보너스는 없지만 기회는 있다."`,[
   {label:'마이너 계약에 사인한다',sub:`${t.name} 산하 ${LV[lv].name} · 연봉 ${usd(LC('MLB').salary.milb[lv])}`,act:'mIndieSign',arg:{team:t.id,lv}},{label:'1년 더 독립리그에서',act:'none'}]))}
  else if(n.age>=26)q.push(ev('family','동료','독립리그의 겨울','"우리 나이도 이제…" 동료의 말끝이 흐려졌다.',[{label:'1년만 더 버틴다',act:'none'},{label:'꿈을 내려놓는다',act:'retire',arg:'early'}]))}
 else if(n.phase==='milb')mOffMilb(n,q);
 else if(n.phase==='mlb')mOffMlb(n,q);
 else if(n.phase==='kwait'){keysOf(n.p).forEach(k=>n.p.r[k]=clamp(n.p.r[k]-ri(0,2),1,100));if(n.year>=n.kw.until)q.push(mKboDraftEvent(n));else q.push(notice('KBO 복귀 유예',`해외 직행 선수 규정에 따라 ${n.kw.until}년까지는 KBO 구단과 계약할 수 없다.\n개인 훈련으로 감각을 유지한다.`,'news','KBO'))}
 else if(n.phase==='kbo'&&!n.contract)q.push(mKboRenew(n));
 mMilCheck(n,q)}
// ---- 해외 진출 시 마무리 보직 초기화 · 현지 활약 시 탈환 ----
function abroadRole(n,big){const p=n.p;if(p.type!=='P'||p.pos!=='CL')return;p.pos=big?'SU':'RP';n.flags.clReg={y:n.year};news(n,`새 리그에서는 ${big?'필승조(셋업)':'불펜'}부터 다시 시작한다`)}
function clRegainEvent(n){const f=n.flags,p=n.p;if(!f.clReg||p.type!=='P'||!['SU','RP'].includes(p.pos)||!['mlb','npb','cpbl'].includes(n.phase))return null;
 const st=n.yd&&n.yd.stats;if(!st||!st.outs||st.outs<120)return null;const era=st.ER*27/st.outs;if(era>3)return null;
 return ev('manager','감독','마무리 보직 제안',`"평균자책점 ${era.toFixed(2)}. 올 시즌 불펜에서 네가 제일 믿음직했다.\n내년부터 9회를 맡아 줄 수 있겠나?"`,[
  {label:'마무리를 맡는다',sub:'9회의 주인 · 세이브 기록 시작',act:'clRegain'},{label:'지금 보직이 편하다',act:'none'}])}
ACT.clRegain=n=>{n.p.pos='CL';n.flags.clReg=null;news(n,'마무리 보직 탈환');return '감독의 호출에 답했다. 다시 9회의 마운드에 선다.'};
{const W=(k,big)=>{const f=ACT[k];ACT[k]=(n,a)=>{const cl=n.p.type==='P'&&n.p.pos==='CL';const r=f(n,a);if(cl)abroadRole(n,big(n,a||{}));return r}};
 W('mlbGo',(n,a)=>(a.annual||0)>=80000);W('mlbGoN',(n,a)=>(a.annual||0)>=80000);W('npbGo',(n,a)=>(a.annual||0)>=50000)}
// ---- MLB 모드 KBO 복귀 (한국 국적): 해외 직행 선수 규정 · 퇴단 후 2년 유예 → KBO 신인 드래프트 ----
function mKboOpt(n,e){if(!e||!isM(n)||n.nat!=='kor'||n.age<30||!e.choices)return e;if(e.choices.some(c=>c.act==='mKboWait'))return e;
 const i=e.choices.findIndex(c=>c.act==='retire'),c={label:'KBO 복귀를 추진한다',sub:'해외 직행 선수 규정 · 2년 유예 후 KBO 신인 드래프트',act:'mKboWait'};
 if(i>=0)e.choices.splice(i,0,c);else e.choices.push(c);return e}
{const _f=mFaEvent;mFaEvent=(n,k)=>mKboOpt(n,_f(n,k));const _r=mReleaseEvent;mReleaseEvent=(n,k)=>mKboOpt(n,_r(n,k))}
function mKboDraftEvent(n){const o=ovr(n.p);
 if(o<52)return ev('news','KBO','신인 드래프트 미지명',`2년을 기다려 KBO 신인 드래프트에 나섰지만 끝내 이름이 불리지 않았다.\n"공백이 너무 길었다"는 평가가 이어졌다.`,[{label:'유니폼을 벗는다',act:'retire',arg:'retire'}]);
 const T=shuffle(TEAMS.slice()).slice(0,o>=70?3:1),rd=o>=75?1:o>=65?ri(2,3):ri(4,9);
 const ch=T.map(t=>({label:`${t.name} 입단`,sub:`${rd}라운드 지명 · 첫해 연봉 ${usd(mny(n,o>=75?10000:3000))}`,act:'mKboJoin',arg:{team:t.id,sal:o>=75?10000:3000}}));
 ch.push({label:'유니폼을 벗는다',act:'retire',arg:'retire'});
 return ev('front','KBO','KBO 신인 드래프트',`2년 유예 기간이 끝났다. 해외 직행 선수도 KBO에 오려면 신인 드래프트를 거쳐야 한다.\n${T.length>1?'여러 구단이 지명권 행사를 검토하고 있다.':'한 구단이 지명 의사를 밝혔다.'}`,ch)}
function mKboRenew(n){const w=n.history.length?(n.history[n.history.length-1].stats||{}).war||0:0,o=ovr(n.p);
 if(n.age>=41){return ev('news','세월','마지막 시즌','몸이 먼저 신호를 보낸다. 이제는 내려놓을 때다.',[{label:'유니폼을 벗는다',act:'retire',arg:'age'}])}
 if(o<55||(n.age>=37&&w<0))return ev('gm',`${TEAM[n.team].name} 단장`,'재계약 불가',`"구단은 세대교체를 택했다. 그동안 고마웠다."`,[{label:'유니폼을 벗는다',act:'retire',arg:'retire'}]);
 const sal=Math.round(clamp(5000+w*30000,5000,270000)/1000)*1000;
 return ev('gm',`${TEAM[n.team].name} 단장`,'KBO 연봉 계약',`"올해 활약을 반영했다. 1년 더 함께하자."`,[{label:'1년 재계약',sub:`연봉 ${usd(mny(n,sal))}`,act:'mKboRe',arg:sal},{label:'유니폼을 벗는다',act:'retire',arg:'retire'}])}
Object.assign(ACT,{
 mKboWait:n=>{if(n.mlb&&n.mlb.team)leftTeam(n,n.mlb.team,'kbo');if(n.mlb){n.mlb.years=0;n.mlb.annual=0}n.phase='kwait';n.kw={until:n.year+2};n.salary=0;news(n,'KBO 복귀 추진 · 2년 유예');
  return '귀국을 결심했다.\n해외 직행 선수는 해외 구단을 떠난 뒤 2년이 지나야 KBO 신인 드래프트에 나설 수 있다. 2년 동안 개인 훈련으로 몸을 만든다.'},
 mKboJoin:(n,a)=>{n.phase='kbo';n.team=a.team;n.kboStart=n.year+1;n.salary=mny(n,a.sal);n.contract={years:1,annual:n.salary,total:n.salary,yrs0:1};n.kw=null;
  n.teams.push({id:a.team,league:'kbo',no:n.p.no,seasons:0,from:n.year+1});news(n,`KBO ${TEAM[a.team].name} 입단 · 신인 드래프트 지명`);
  return `${TEAM[a.team].name}에 입단했다. 빅리그를 거쳐 고국 무대에 선다.\n팬들은 벌써 "그 선수가 온다"며 들떠 있다.`},
 mKboRe:(n,sal)=>{n.salary=mny(n,sal);n.contract={years:1,annual:n.salary,total:n.salary,yrs0:1};news(n,`${TEAM[n.team].name} 재계약 · 연봉 ${usd(n.salary)}`);return `${TEAM[n.team].name}과 1년 재계약. 연봉 ${usd(n.salary)}.`},
});
// ---- MLB 모드 병역: 한국 국적만 · 만 26~28세 · 아시안게임 금/올림픽 메달 시 특례 ----
function mMilCheck(n,q){if(n.nat!=='kor'||!n.mil||n.mil.status!=='none'||!['mlb','milb'].includes(n.phase)||n.phase==='ended')return;
 if(q.some(e=>e&&e.choices&&e.choices.some(c=>c.act==='retire'||c.act==='mTryout'||c.act==='mNonTender')))return;
 const B=n.flags.milBet;if(B){if(n.year>=B.year){n.flags.milBet=null;q.push(mMilFailEvent(n,B))}return}
 if(n.age>=26&&n.age<=28)q.push(mMilEvent(n))}
function mMilEvent(n){const forced=n.age>=28,U=milIntl(n),lv=n.phase==='mlb'?'빅리그':'마이너리그';
 const ch=[{label:'현역 입대',sub:`2년간 ${lv} 공백 · 능력치 하락`,act:'mActive'}];
 U.filter(u=>u.age<=29).forEach(u=>ch.push({label:`${u.d===1?'내년':'2년 뒤'} ${u.name}까지 입대를 미룬다`,sub:`${u.cond} 시 병역 특례 · 실패하면 바로 현역 입대`,act:'milBet',arg:{year:u.y,k:u.k,name:u.name}}));
 if(!forced)ch.push({label:'한 해 더 미룬다',sub:`국외여행 허가를 연장하고 올해도 ${lv}에서 뛴다`,act:'none'});
 const info=U.length?U.map(u=>`${u.y}년 ${u.month} ${u.name} (${u.d===1?'내년':'2년 뒤'}) · ${u.cond} 시 병역 특례 · 대표 발탁 ${u.ok?'유력':'불투명'}`):['1~2년 안에 병역 특례가 걸린 국제대회(아시안게임·올림픽)가 없다'];
 return ev('front','에이전트','병역 문제',forced?`"국외여행 허가 연장은 올해가 마지막입니다. 올겨울 입대하든지, 국제대회에 모든 걸 걸든지 정해야 합니다."`:`"한국 국적인 이상 병역은 피할 수 없습니다. 해외 구단 소속이라 상무 지원은 어렵고, 만 28세 전후로는 현역으로 들어가야 하죠.${U.length?` ${U[0].d===1?'내년':'2년 뒤'}엔 ${jo(U[0].name,'이','가')} 있긴 합니다.`:''}"`,ch,{info,infoTitle:'다가오는 국제대회'})}
function mMilFailEvent(n,B){const T=INTL[B.k],yd=n.yd||{},nt=(yd.notes||[]).join('\n');
 const why=(yd.intlDrop||[]).includes(T.name)?`부상으로 ${T.name} 대표팀에서 낙마했다.`:(yd.declined||[]).includes(T.name)?`${T.name} 차출을 스스로 고사했다.`:nt.includes(`${T.name} 국가대표 합류`)?`${T.name}에서 ${B.k==='ag'?'금메달':'메달'}을 따내지 못했다.`:`${T.name} 최종 엔트리에 이름이 없었다.`;
 news(n,`${T.name} 병역 특례 무산 · 현역 입대 확정`);
 const cm=pick(['"빅리그까지 갔는데 여기서 멈추다니… 너무 가혹하다"','"현역 가서 몸 잘 만들고 와라. 기다린다"','"2년이면 금방이다. 꼭 다시 빅리그로 돌아와라"','"이래서 미리 상무 가라고 했잖아ㅠㅠ"']);
 return ev('front','에이전트','병역 특례 무산',`${why}\n국외여행 허가 기한도 끝났다. 이번 겨울, 귀국해 현역으로 입대해야 한다.\n\n커뮤니티 반응: ${cm}`,[{label:'현역 입대',sub:'2년간 MLB 공백 · 능력치 하락',act:'mActive'}])}
ACT.mSangmu=n=>{const pass=chance(clamp((ovr(n.p)-45)/30,.25,.92)),bk=n.phase;
 if(pass){n.mil={status:'sangmu',left:3,back:bk};n.phase='military';news(n,'상무 피닉스 입대');return '상무 피닉스 야구단 합격!\n소속 구단은 계약을 보류하고 기다려 주기로 했다. 2년 동안 퓨처스리그에서 칼을 간다.'}
 if(n.age>=28){n.mil={status:'active',left:3,back:bk};n.phase='military';news(n,'현역 입대');return '상무에 떨어졌다. 더는 미룰 수 없어 귀국해 현역으로 입대한다.'}
 return '상무 서류 전형 탈락… 내년에 다시 도전해야 한다.'};
ACT.mActive=n=>{const bk=n.phase;n.mil={status:'active',left:3,back:bk};n.phase='military';news(n,'현역 입대');return '귀국해 현역으로 입대했다. 소속 구단은 계약을 보류하고 기다린다.\n2년 뒤, 더 단단해져서 빅리그 마운드와 타석으로 돌아오자.'};

Object.assign(ACT,{
 mEnterDraft:(n,src)=>{n.queue.unshift(mDraftEvent(n,src));return null},
 mChooseNcaa:(n)=>{n.queue.unshift(mNcaaEvent());return null},
 mEnrollNcaa:(n,u)=>{n.phase='univ';n.univ=u;n.grade=0;n.source='univ';news(n,`${u} 야구부 입학`);return `${u} 야구부에 입학했다. 3학년을 마치면 만 21세에 다시 드래프트에 도전한다.`},
 mIntlSign:(n,a)=>{n.source='intl';news(n,`국제 아마추어 계약 · ${TEAM[a.team].name} (보너스 ${usd(a.bonus)})`);mSignOrg(n,a.team,a.bonus,'rookie');
  return `${TEAM[a.team].name}과 국제 아마추어 계약을 맺었다.\n사이닝 보너스 ${usd(a.bonus)}. ${n.milb.rk}에서 마이너리그 생존기가 시작된다.`},
 mIndieSign:(n,a)=>{news(n,`${TEAM[a.team].name} 마이너 계약`);mSignOrg(n,a.team,0,a.lv);return `${TEAM[a.team].name} 산하 ${LV[a.lv].name}에 입단했다. 다시 꿈의 사다리 위에 섰다.`},
 mInterp:(n,v)=>{n.flags.interp=!!v;if(!v){n.p.r.clutch=clamp(n.p.r.clutch+2,1,100);return '사전 한 권을 들고 다녔다. 몸짓 발짓으로 버티다 보니 동료들이 먼저 말을 걸어왔다. (클러치 +2)'}
  return '구단이 통역사를 붙여 줬다. 코치의 말이 그대로 귀에 들어온다. 적응 속도가 확실히 빠르다.'},
 mPromote:(n,to)=>{const from=n.milb.lv;n.milb.lv=to;n.milb.lvYrs=0;n.salary=LC('MLB').salary.milb[to];news(n,`${LV[from].name} → ${LV[to].name} 승격`);return null},
 mCallup:(n)=>{const first=!n.flags.mDebut;n.phase='mlb';n.salary=Math.max(n.salary||0,LC('MLB').salary.min);n.flags.mDebut=n.flags.mDebut||n.year+1;n.mc=n.mc||{arb:0};if(!n.mc.joinY)n.mc.joinY=n.year+1;
  news(n,first?`${TEAM[n.mlb.team].name} 빅리그 콜업`:`${TEAM[n.mlb.team].name} 빅리그 복귀`);
  n.queue.unshift(...[numberEvent(n,n.mlb.team,'mlb',first?'빅리그 콜업 · 등번호 선택':'빅리그 복귀 · 등번호 선택'),...(first?[lbIntro(n)]:[])]);return null},
 mOutright:(n)=>{n.phase='milb';n.milb=Object.assign(n.milb||{rk:'애리조나 컴플렉스리그',yrs:0},{lv:'tripleA',lvYrs:0});n.salary=Math.max(LC('MLB').salary.milb.tripleA,Math.round((n.salary||0)*.3));news(n,'지명할당(DFA) · 트리플A 아웃라이트');return '트리플A 구단 버스에 다시 올랐다. 빅리그 라커룸의 이름표가 떼어지는 걸 봤다. 반드시 돌아간다.'},
 mTryout:(n,kind)=>{const pass=chance(clamp((ovr(n.p)-40)/30,.12,.85));
  if(!pass){endCareer(n,'release');return null}
  const t=pick(MLB.filter(x=>x.id!==n.mlb.team)).id,lv=kind==='mlb'||n.milb&&n.milb.lv==='tripleA'?'tripleA':(n.milb&&n.milb.lv)||'doubleA';leftTeam(n,n.mlb.team,'release');
  n.mlb.team=t;n.mlb.years=0;n.mlb.annual=0;n.phase='milb';n.milb=Object.assign(n.milb||{rk:'애리조나 컴플렉스리그',yrs:0},{lv,lvYrs:0});n.salary=LC('MLB').salary.milb[lv];n.mc.joinY=0;n.flags.flame=(n.flags.flame||0)+1;
  news(n,`${TEAM[t].name} 마이너 계약 · 스프링 트레이닝 초청`);n.queue.unshift(numberEvent(n,t,'mlb','마이너 계약 · 등번호 선택'));return `${TEAM[t].name}이 마이너 계약을 내밀었다. ${LV[lv].name}에서 다시 시작이다.`},
 mArb:(n,a)=>{const was=n.salary;n.mc.arb=(n.mc.arb||0)+1;let v=a.v,t='';
  if(a.k==='hear'){const pf=seasonPerf(n),p=clamp(.45+(pf===2?.25:pf===1?.05:-.2),.15,.85);if(chance(p)){t='조정위원회가 선수 측 손을 들어줬다!';moraleAdd(n,.6)}else{v=a.off;t='조정위원회는 구단 금액을 골랐다. 청문회에서 들은 단점 지적이 귓가에 맴돈다.';moraleAdd(n,-.8);n.p.r.clutch=clamp(n.p.r.clutch-1,1,100)}}
  else if(a.k==='off')n.flags.salTrust=Math.min(2,salTrust(n)+.5);
  n.salary=v;news(n,`연봉 조정 ${n.mc.arb}년 차 · ${usd(v)}`);return `${t?t+'\n':''}올해 연봉 ${usd(was)} → ${usd(v)}.`},
 mExtend:(n,a)=>{Object.assign(n.mlb,{years:a.yrs,annual:a.annual,yrs0:a.yrs});n.salary=a.annual;n.mc.extY=n.year;n.mc.ext=true;n.legacyBonus+=1;news(n,`${TEAM[a.team].name} 연장 계약 ${a.yrs}년 ${usd(a.annual*a.yrs)}`);
  return `${a.yrs}년 총액 ${usd(a.annual*a.yrs)}. 구단이 프랜차이즈의 얼굴로 나를 택했다.`},
 mExtNo:(n)=>{n.mc.extY=n.year;if((n.svc||0)>=3||n.mc.superTwo)n.queue.unshift(mArbEvent(n,false));else mPreArbSalary(n);return '"제 가치는 제가 증명하겠습니다." 계약서를 돌려보냈다.'},
 mNonTender:(n)=>{leftTeam(n,n.mlb.team,'release');news(n,'논텐더 방출');n.queue.unshift(mFaEvent(n,'nt'));return null},
 mQO:(n)=>{n.mc.qoGot=true;Object.assign(n.mlb,{years:1,annual:LC('MLB').salary.qo,yrs0:1});n.salary=LC('MLB').salary.qo;news(n,`퀄리파잉 오퍼 수락 · 1년 ${usd(LC('MLB').salary.qo)}`);return '1년 더 같은 유니폼. 내년 겨울, 다시 시장의 평가를 받는다.'},
 mFaSign:(n,a)=>{const from=n.mlb.team;if(a.team!==from){leftTeam(n,from,'fa');n.mc.joinY=n.year+1}
  Object.assign(n.mlb,{team:a.team,years:a.yrs,annual:a.annual,yrs0:a.yrs,str:a.str,mv:!!a.mv,tv:!!a.tv||!!(a.team===from&&n.mc.tenFive),oo:false,optUsed:true});n.salary=a.annual;n.mc.qoGot=n.mc.qoGot||false;
  news(n,`FA ${a.team===from?'잔류':'이적'} ${TEAM[a.team].name} ${a.yrs}년 ${usd(a.annual*a.yrs)}`);if(a.team!==from)n.queue.unshift(numberEvent(n,a.team,'mlb','FA 입단 · 등번호 선택'));
  if(n.phase!=='mlb'){n.phase='mlb'}
  return `${TEAM[a.team].name}과 ${a.yrs}년 총액 ${usd(a.annual*a.yrs)}에 사인했다.${a.yrs>=10?'\n10년 넘는 초대형 계약. 이 도시의 얼굴이 됐다.':''}`},
});
// 트레이드 시 10-and-5 연속 재직 기간 초기화
{const _t=ACT.mlbTrade;ACT.mlbTrade=(n,a)=>{const r=_t(n,a);if(isM(n)){n.mc=n.mc||{arb:0};n.mc.joinY=n.year+1;leftTeam(n,n.mlb.team,'trade')}return r}}

// ---- MLB 모드 시즌 마무리: 서비스 타임 · 타이틀 · 시상식 · 은퇴 투어 ----
const TOUR_GIFTS=['카우보이 부츠와 모자','현지 와이너리 빈티지 와인','흔들의자','서핑보드','낚싯대 세트','구장 좌석 기념판','기념 동판','클래식 기타','기념 번호판','홈구장 흙을 담은 유리병','팀 마스코트 인형 특대형','현지 화가의 초상화','명예 시민증','바비큐 그릴 세트'];
function mSeasonExtra(n,st,share){const yd=n.yd,p=n.p,w=st.war,lg=mLg(n),A=(nm,k)=>yd.awards.push({name:nm,k});
 const sh=share/Math.max(.3,yd.avail||1);n.svc=+((n.svc||0)+(sh>=.6?1:Math.round(sh/.6*10)/10)).toFixed(1);yd.notes.push(`서비스 타임 ${n.svc}년 · ${mStage(n)}`);
 const T=[];if(p.type==='H'){if(st.PA>=502&&st.H/st.AB>=rnd(.325,.35))T.push('타격왕');if(st.HR>=ri(40,52))T.push('홈런왕');if(st.RBI>=ri(115,135))T.push('타점왕');if(st.SB>=ri(40,60))T.push('도루왕')}
 else{const era=st.outs?st.ER*27/st.outs:9;if(st.outs>=486&&era<=rnd(2.1,2.6))T.push('평균자책점왕');if(st.W>=ri(17,20))T.push('다승왕');if(st.SO>=ri(230,270))T.push('탈삼진왕');if(st.SV>=ri(38,45))T.push('세이브왕')}
 T.forEach(t=>A(`${lg} ${t}`,'title'));
 if(n.flags.farewell===n.year&&(franchise(n)||(legacyNow(n)||{legacy:0}).legacy>=60)){const gifts=shuffle(MLB.filter(t=>t.id!==n.mlb.team)).slice(0,5).map((t,i)=>`· ${t.name}: ${TOUR_GIFTS[(i+ri(0,9))%TOUR_GIFTS.length]}`);
  if(!yd.awards.some(a=>a.k==='mlbstar')){A('MLB 올스타 (커미셔너 특별 선정)','mlbstar');yd.notes.push('7월 · 커미셔너 특별 선정으로 마지막 올스타전 출전')}
  n.popularity+=2;n.legacyBonus+=1;
  n.queue.push(notice('MLB 은퇴 투어',`마지막 시즌, 원정 구장마다 상대 구단이 경기 전 기념식을 열었다.\n${gifts.join('\n')}\n\n7월에는 커미셔너가 직접 올스타 명단에 이름을 올렸다. 덕아웃의 후배 올스타들이 기립박수를 보냈다.`,'news','MLB 사무국'))}
 // KBO와 동일하게 시즌 시상식 목록(다른 선수 임의 이름)은 띄우지 않는다 · 내 수상은 수상 화면으로만
}
function mCeremony(n){const yd=n.yd,lg=mLg(n),mine=yd.awards,has=k=>mine.some(a=>a.k===k),pool=MLB.filter(t=>(t.div||'').startsWith(lg)),rows=[];
 const R=(award,me)=>rows.push(me?{award,name:n.p.name,team:n.mlb.team,me:true}:{award,name:randNameM(),team:pick(pool).id,me:false});
 R(`${lg} MVP`,has('mlbmvp'));R(`${lg} 사이영상`,has('cy'));R(`${lg} 신인왕`,has('mlbroy'));
 mine.filter(a=>a.k==='ss'||a.k==='mlbgg'||a.k==='title').forEach(a=>rows.push({award:a.name,name:n.p.name,team:n.mlb.team,me:true}));
 return {id:uid(),type:'ceremony',who:'news',speaker:'BBWAA 어워즈',title:`${n.year} MLB 어워즈`,data:{rows,mine:mine.filter(a=>['mlbmvp','cy','mlbroy','ss','mlbgg','title'].includes(a.k)).length},choices:[{label:'확인'}]}}

// ---- 국가대표 (WBC · 올림픽): 출신 국적 대표팀 ----
const IKn=n=>natM(n)?(n.nat==='kor'?['wbc','oly','ag']:['wbc','oly']):IK;
function mIntlPick(n,k,o){if(k==='ag')return n.mil.status==='none'&&(n.phase==='mlb'?o>=64:n.phase==='milb'&&o>=60);const S=natOf(n).str,thr=58+S*4-(k==='oly'?2:0);if(n.phase==='milb'&&S>3)return false;return o>=thr}
function intlT(n,k){if(!natM(n)||n.nat==='kor')return INTL[k];n.intlTc=n.intlTc||{};const key=k+n.year;if(n.intlTc[key])return Object.assign({},INTL[k],n.intlTc[key]);
 const me=natOf(n),S=id=>(NAT_BY[id]||{str:3}).str,others=WBC_NATS.map(x=>x[0]).filter(x=>x!==n.nat),P=o=>+clamp(.5+(me.str-S(o))*.11,.08,.9).toFixed(2);
 const strong=shuffle(others.filter(o=>S(o)>=4)),rest=shuffle(others);let X;
 if(k==='wbc'){const pool=rest.slice(0,2),qf=rest[2],sf=strong.find(o=>o!==qf&&!pool.includes(o))||rest[3],fin=strong.find(o=>o!==sf&&o!==qf&&!pool.includes(o))||rest[4];
  X={stages:[{n:'1라운드',o:pool[0],p:P(pool[0])},{n:'1라운드',o:pool[1],p:P(pool[1])},{n:'8강',o:qf,p:P(qf),ko:1},{n:'준결승',o:sf,p:P(sf),ko:1}],reach:+clamp(P(qf)*P(sf),.02,.8).toFixed(2),final:{n:'결승',o:fin,p:P(fin)}}}
 else{const g=rest.slice(0,2),sm=strong[0]||rest[2],fin=strong[1]||rest[3],br=rest.find(o=>![...g,sm,fin].includes(o));
  X={stages:[{n:'조별리그',o:g[0],p:P(g[0])},{n:'조별리그',o:g[1],p:P(g[1])}],semi:{n:'준결승',o:sm,p:P(sm)},final:{n:'결승',o:fin,p:P(fin)},bronze:{n:'동메달 결정전',o:br,p:P(br)}}}
 n.intlTc[key]=X;return Object.assign({},INTL[k],X)}

// ---- MLB 커뮤니티 (r/baseball · MLB 트위터) 영어 댓글 ----
const M_CH={rb:'r/baseball',tw:'MLB Twitter',sub:'팀 서브레딧'};
Object.assign(CHN_C,{'r/baseball':'#ff6b3d','MLB Twitter':'#8cc8ff','팀 서브레딧':'#c9a7ff'});

function mUser(c){return c==='tw'?'@'+pick(['DingerDan','SpinRateSZN','BackwardK','WalkoffWalt','PineTarPete','LaunchAngleLarry','BullpenCart'])+ri(1,99):'u/'+pick(['dingerdan','bullpen_guy','launchangle','cheesesteak_fan','pinetarpete','spinrateszn','backwardK','walkoffwalt','sabermetric_steve','baseball_dad'])+ri(1,999)}
function mlbComments(n,perf){const yd=n.yd,st=yd.stats,P=st.type==='P',nm=n.p.name,tm=n.mlb&&TEAM[n.mlb.team]?TEAM[n.mlb.team].name:'',f=t=>t.replace(/\{nm\}/g,nm).replace(/\{tm\}/g,tm);
 const minor=MILB.includes(yd.level),dfa=n.queue.some(e=>/DFA|논텐더|아웃라이트/.test(e.title||''))||(yd.notes||[]).some(t=>/강등/.test(t));
 let bad=[...M_POOL.bad,...(P?M_POOL.badP:[])],good=[...M_POOL.good,...(P?M_POOL.goodP:[])];
 const ctx=[];if(!P&&st.HR>=30)ctx.push([`${st.HR} bombs this year. Absolute unit.`,true]);if(P&&st.SO>=200)ctx.push([`${st.SO} Ks?! Strikeout machine.`,true]);
 if(yd.awards.some(a=>a.k==='mlbmvp'))ctx.push(['MVP! MVP! MVP!',true]);if(yd.awards.some(a=>a.k==='cy'))ctx.push(['Cy Young. Called it in April.',true]);if(yd.awards.some(a=>a.k==='ws'))ctx.push(['WORLD SERIES CHAMPS!!! I\'m crying.',true]);
 if(n.flags.farewell===yd.year)ctx.push(['Thank you for everything. Legend.',true]);
 const base=minor?(perf===2?[...shuffle(M_POOL.milb).slice(0,3),...shuffle(good).slice(0,1)].map(t=>[t,true]):perf===0?shuffle(bad).slice(0,2).map(t=>[t,false]).concat(shuffle(M_POOL.mid).slice(0,1).map(t=>[t,true])):shuffle(M_POOL.milb).slice(0,2).map(t=>[t,true]).concat(shuffle(M_POOL.mid).slice(0,1).map(t=>[t,true])))
  :perf===-1?shuffle(M_POOL.bench).slice(0,3).map(t=>[t,true]):perf===2?shuffle(good).slice(0,4).map(t=>[t,true]):perf===1?[...shuffle(M_POOL.mid).slice(0,2).map(t=>[t,true]),...shuffle(good).slice(0,1).map(t=>[t,true]),...shuffle(bad).slice(0,1).map(t=>[t,false])]:shuffle(bad).slice(0,4).map(t=>[t,false]);
 if(dfa)base.unshift(['DFA this bum immediately!',false],['Send him back to Triple-A before I lose my mind.',false]);
 const seen=new Set(),out=[];[...shuffle(ctx).slice(0,2),...base].forEach(([t,g])=>{t=f(t);if(seen.has(t)||out.length>=6)return;seen.add(t);const c=pick(['rb','tw','sub']);
  const o={u:mUser(c),t,like:c==='tw'?ri(300,24000):ri(20,6000),good:g,ch:M_CH[c]};if(out.length<2&&chance(.6))o.re=[{u:mUser(c),t:pick(M_POOL.rep[g?'good':'bad']),like:ri(5,900)}];out.push(o)});
 return out}
LEAGUE_CONFIG.KBO.comments={channels:CHN,build:(n,perf)=>snsComments(n,perf)};
LEAGUE_CONFIG.MLB.comments={channels:M_CH,pools:M_POOL,build:mlbComments};

// ---- 쿠퍼스타운 명예의 전당 투표 · MLB 영구결번 ----
function mCoopVote(n,E,lv){lv=lv||'mlb';const seasons=n.history.filter(h=>h.level===lv&&h.stats&&h.stats.G).length;if(seasons<10)return {elig:false,seasons};
 const votes=[];let pct=clamp(((E.career!=null?E.career:E.legacy)-50)*.9+rnd(-4,4),.4,99.4);
 for(let y=1;y<=10;y++){votes.push(+pct.toFixed(1));if(pct>=75||pct<5)break;pct=clamp(pct+rnd(1,4.5),0,98.8)}
 const last=votes[votes.length-1],pass=last>=75,caps=[...new Set(n.teams.filter(t=>t.league===lv).map(t=>t.id))];
 return {elig:true,seasons,votes,pass,ballot:votes.length,year:E.year+5+votes.length-1,first:pass&&votes.length===1,caps,cap:E.best?E.best.id:caps[0]||null}}
function mRetJudge(n,best){const R={need:12,tenure:0,dq:null,score:0,T:200,ok:false,mlb:true};if(!best)return R;R.tenure=best.seasons;
 const ys=new Set();n.teams.filter(t=>t.league==='mlb'&&t.id===best.id).forEach(t=>{for(let y=t.from;y<t.from+t.seasons;y++)ys.add(y)});
 const tw=n.history.filter(h=>h.level==='mlb'&&ys.has(h.year)&&h.stats).reduce((a,h)=>a+(h.stats.war||0),0),ta=n.awards.filter(a=>ys.has(a.year)).reduce((a,x)=>a+(AW_W[x.k]||0),0);
 R.tw=Math.round(tw*10)/10;R.ta=Math.round(ta*10)/10;R.mul=n.p.type!=='P'?1:n.p.pos==='SP'?RET.sp:RET.rp;R.score=Math.round((tw+ta)*R.mul+RET.k*R.tenure);
 R.ok=R.tenure>=R.need&&R.score>=R.T;return R}
function setHofCap(cid,cap){const h=loadHall();const x=h.hof.find(e=>e.cid===cid);if(x){x.cap=cap;saveHall(h)}}

// 상점: MLB 모드에서는 달러 스케일 가격·현지 품목명으로 보인다 (CUR_LG 기준)
const SHOP_M_NAME={pent:'할리우드 힐스 대저택',drive:'드라이브라인 베이스볼 집중 캠프',school:'모교 야구부 훈련 용품 기부'};
SHOP.forEach(it=>{const pk=it.price,nk=it.name;Object.defineProperty(it,'price',{get:()=>CUR_LG==='MLB'?Math.max(1,Math.round(pk*USDF)):pk,enumerable:true,configurable:true});
 Object.defineProperty(it,'name',{get:()=>CUR_LG==='MLB'&&SHOP_M_NAME[it.id]?SHOP_M_NAME[it.id]:nk,enumerable:true,configurable:true})});
const AD_BRAND_M={cf:['스포츠 음료','패스트푸드 체인','이동통신사','스포츠 브랜드 의류','픽업트럭','시리얼'],gear:['배트 브랜드','글러브 공방','스파이크 브랜드','보호장비 업체'],amb:['연고지 시청','유소년 야구 재단','어린이 병원 캠페인','지역 관광청']};

// ---- 국적별 문구 (MLB 모드) ----
const HOST_CITY={kor:/서울|부산|인천/,usa:/휴스턴|마이애미|뉴욕|로스앤젤레스|LA|라스베이거스|피닉스|애틀랜타|시카고|보스턴|샌디에이고|시애틀/,jpn:/도쿄|오사카|나고야|삿포로|후쿠오카/,twn:/타이중|타이베이|가오슝/,
 aus:/브리즈번|시드니|멜버른/,mex:/멕시코시티|몬테레이|에르모시요/,pur:/산후안/,dom:/산토도밍고/,can:/토론토|밴쿠버|몬트리올/,ita:/로마|밀라노/,ned:/암스테르담|로테르담/,gbr:/런던/,cze:/프라하|브르노/,isr:/텔아비브|예루살렘/,ven:/카라카스/,cub:/아바나/,pan:/파나마시티/,col:/카르타헤나|바랑키야/,nic:/마나과/,bra:/상파울루|리우/};
function mHomeHost(n,h){const re=HOST_CITY[n.nat];return !!re&&re.test(h)}
function mHsTourneys(n){const N=natOf(n);
 if(N.route==='draft')return N.id==='usa'?['주 플레이오프','퍼펙트 게임 쇼케이스','전미 고교 토너먼트','고교 올스타 클래식']:N.id==='can'?['캐나다 프리미어 베이스볼 리그','퍼펙트 게임 쇼케이스','전미 고교 토너먼트','고교 올스타 클래식']:['푸에르토리코 고교 리그','퍼펙트 게임 쇼케이스','전미 고교 토너먼트','고교 올스타 클래식'];
 if(N.id==='kor')return ['황금사자기','청룡기','대통령배','MLB 국제 쇼케이스'];
 if(N.id==='jpn')return ['봄 고시엔','여름 고시엔','국민체육대회','MLB 국제 쇼케이스'];
 if(N.id==='twn')return ['흑표기','옥산배','대만 고교 리그','MLB 국제 쇼케이스'];
 return [`${N.name} 유소년 리그`,'MLB 국제 쇼케이스','트라이아웃 캠프','아카데미 리그 결승']}
// 댓글 반응: 외국 국적 → r/baseball·MLB Twitter 영어 댓글 / 한국 국적 → 해외야구 갤러리
CHN_C['해외야구 갤러리']=CHN_C['크보 갤러리'];CHN_C['MLB 커뮤니티']='#ff6b3d';CHN_C['유튜브 댓글']='#ff5a5a';
function mLocFeed(n){if(isLH(n)&&n.queue){lLocFeed(n);return}if(!isM(n)||!n.queue)return;const MC=new Set(Object.values(M_CH)),P=n.p.type==='P',nm=n.p.name,tm=n.mlb&&TEAM[n.mlb.team]?TEAM[n.mlb.team].name:'',f=t=>t.replace(/\{nm\}/g,nm).replace(/\{tm\}/g,tm);
 n.queue.forEach(e=>{if(!e||e.type!=='snsfeed'||e._loc||!e.data||!e.data.cs)return;e._loc=1;
  if(n.nat==='kor'){if(n.phase!=='kbo')e.data.cs.forEach(c=>{if(c&&c.ch==='크보 갤러리')c.ch='해외야구 갤러리'});return}
  if(e.data.cs.every(c=>!c||MC.has(c.ch)))return;
  const G=shuffle([...M_POOL.good,...(P?M_POOL.goodP:[])]),B=shuffle([...M_POOL.bad,...(P?M_POOL.badP:[])]);let gi=0,bi=0;
  e.data.cs=e.data.cs.filter(Boolean).map(c=>{if(MC.has(c.ch))return c;const k=pick(['rb','tw','sub']),good=c.good!==false;
   const t=f(good?G[gi++%G.length]:B[bi++%B.length]);
   return Object.assign({},c,{u:mUser(k),ch:M_CH[k],t,re:c.re?c.re.slice(0,1).map(r=>({u:mUser(k),t:pick(M_POOL.rep[good?'good':'bad']),like:r.like})):c.re})})})}
// 화면 진행 함수 뒤에 댓글을 국적에 맞게 정리 (KBO 커리어는 그대로)
{const _r=resolve,_s=startYear,_p=reportNext,_c=doCamp,_a=askRetire,_cl=clutchApply,_as=allstarPick;
 resolve=function(n){const r=_r.apply(this,arguments);mLocFeed(n);return r};startYear=function(n){const r=_s.apply(this,arguments);mLocFeed(n);return r};
 reportNext=function(n){const r=_p.apply(this,arguments);mLocFeed(n);return r};doCamp=function(n){const r=_c.apply(this,arguments);mLocFeed(n);return r};
 askRetire=function(n){const r=_a.apply(this,arguments);mLocFeed(n);return r};clutchApply=function(n){const r=_cl.apply(this,arguments);mLocFeed(n);return r};
 allstarPick=function(n){const r=_as.apply(this,arguments);mLocFeed(n);return r}}


// ================= 🇯🇵 NPB · 🇹🇼 CPBL 독립 플레이 모드 (정식 오픈) =================
// 금액 내부 단위는 KBO와 같은 '만원'이고, 화면에는 엔(¥)·대만 달러(NT$)로 표기한다 (won()이 CUR_LG를 본다)
// NPB 성적 밸런스: 1군 LV.npb (NPB 모드 -14) · 니군 LV.npb2 (-4) / CPBL: 1군 LV.cpbl (-8) · 2군 LV.cpbl2 (+2)

CPBL.forEach(t=>TEAM[t.id]=t);
const isN=n=>!!n&&n.league==='NPB',isC=n=>!!n&&n.league==='CPBL',isLH=n=>isN(n)||isC(n),natM=n=>isM(n)||isLH(n);
LEAGUE_CONFIG.NPB={id:'NPB',name:'NPB',full:'일본 프로야구',country:'JP',status:'open',teamCount:12,teams:NPB,
 currency:{code:'JPY',unit:'만원 환산 → 엔 표기'},season:{games:143,starts:25,relief:58},military:{required:false},
 fa:{dom:8,domUniv:7,intl:9},posting:{minSvc:5},farm:{name:'니군',min:60},draft:{rounds:7,perRound:12}};
LEAGUE_CONFIG.CPBL={id:'CPBL',name:'CPBL',full:'대만 프로야구',country:'TW',status:'open',teamCount:6,teams:CPBL,
 currency:{code:'TWD',unit:'만원 환산 → NT$ 표기'},season:{games:120,starts:24,relief:50},military:{required:false},
 fa:{dom:9},abroad:{minSvc:3},farm:{name:'2군',min:52},draft:{rounds:8,perRound:6}};
Object.assign(LV,{npb2:{off:-4,adj:.5,games:100,starts:20,relief:40,name:'니군 (이스턴·웨스턴 리그)'},
 cpbl:{pro:1,off:-8,games:120,starts:24,relief:50,name:'CPBL 1군'},cpbl2:{off:2,adj:.25,games:90,starts:18,relief:35,name:'CPBL 2군'}});
{const o=LV.npb.off;Object.defineProperty(LV.npb,'off',{get:()=>CUR_LG==='NPB'?-14:o,enumerable:true,configurable:true})} // KBO 모드에서 일본 진출한 선수는 기존 값 그대로
Object.assign(AW_W,{sawamura:6,nroy:3,tsring:2,cpblmvp:5,cpblstar:.5,cpblgg:1.5,ctitle:1.2,croy:2,cpen:.8});
// 연봉 (만원): NPB 니군 신인 600만엔 ≈ 5,400만원 · 슈퍼스타 5~6억엔 / CPBL 신인 월 NT$4만 · 스타 월 NT$50만 이상
const nSal=(n,w)=>Math.round(clamp((5400+Math.max(0,w)*25000)*(1+Math.min(n.lsvc||0,12)*.07),5400,600000)/100)*100;
const cSal=(n,w)=>Math.round(clamp((2100+Math.max(0,w)*5200)*(1+Math.min(n.lsvc||0,12)*.06),2100,52000)/100)*100;
const lSal=(n,w)=>isN(n)?nSal(n,w):cSal(n,w);
const ntdSal=v=>{const x=Math.round(v*.02326);return `NT$${x.toLocaleString('ko-KR')}만 (월 NT$${+(x/12).toFixed(1)}만)`};
const lMy=n=>isN(n)?n.npb:n.cpbl;
const lTeam=n=>{const M=lMy(n);return M?M.team:null};
const lPhase=n=>isN(n)?'npb':'cpbl';
const lFarmName=n=>isN(n)?'니군':'2군';
const lNm=n=>isN(n)?'NPB':'CPBL';
const JP_SUR=['사토','스즈키','다카하시','다나카','와타나베','이토','야마모토','나카무라','고바야시','가토','요시다','야마다','사사키','마쓰모토','이노우에','기무라','하야시','시미즈','야마구치','모리','오카모토','무라카미','곤도','야나기타'];
const JP_GIV=['쇼타','하루토','유키','다이키','렌','소타','유토','가이토','료','겐타','다쿠미','히로토','슌','요스케','고타','다이치','하야토','쓰바사'];
const TW_SUR=['천','린','황','장','리','왕','우','류','차이','양','쉬','정','셰','궈','훙','쩡'];
const TW_GIV=['보원','즈셴','위안하오','청웨이','쥔제','지아하오','쯔하오','관위','팅위','젠밍','즈웨이','정한','위청','핀제'];
const randNameL=lg=>lg==='NPB'?pick(JP_SUR)+' '+pick(JP_GIV):pick(TW_SUR)+pick(TW_GIV);
const L_UNIV={NPB:['아오야마가쿠인대','도카이대','아시아대','고쿠가쿠인대','메이지대','와세다대','게이오대','호세이대','도요대','고마자와대','긴키대','도호쿠후쿠시대'],
 CPBL:['국립체육대','중국문화대','푸런대','타이베이시립대','국립대만사범대','카이난대','국립대만체육운동대','중원대']};
const L_HS_T={NPB:['봄 고시엔 (선발대회)','여름 고시엔 (선수권대회)','국민체육대회','메이지 진구대회'],CPBL:['흑표기','옥산배','대만 고교 리그','청룡기 (대만)']};
const L_UNIV_T={NPB:['도쿄6대학 리그','전일본 대학야구선수권','메이지 진구대회'],CPBL:['대학 리그','전국 대학야구선수권','대학 왕중왕전']};

// ---- 새 커리어 ----
function lgStart(f,mode,lg){const N=lg==='NPB',nat=N?'jpn':'twn',L=mSchools(nat,'');
 const hs=f.school&&L.includes(f.school)?f.school:pick(L);
 const n=newGame(Object.assign({},f,{school:hs}));
 Object.assign(n,{league:lg,nat,route:mode===2?'first':'draft',tier:2,mil:{status:'na',left:0},fa:{service:0,need:99,count:0},lsvc:0,farm:false});
 const T0=`${hs} 야구부 입단 · 등번호 ${f.no}번`;n.news=[`2027 ${T0}`];n.log=[{y:2027,t:T0}];
 if(mode===2){
  for(let g=1;g<=3;g++){n.grade=g;if(n.p.two)twoGrowth(n,'hs',1);else growth(n,'hs',1);for(let c=0;c<2;c++)applyCamp(n,campInfo(n).rec,0)}
  const tg=ri(56,64)-(n.p.two?6:0);let it=0;while(ovr(n.p)<tg&&it++<60)applyCamp(n,pick(campInfo(n).keys.filter(k=>k!==campInfo(n).mis)),0);
  n.year=2029;n.age=18;n.grade=3;n.stage='offs';n.flags.quick=true;
  n.news=[`2029 ${hs} 졸업반. ${N?'고시엔을 평정하고':'고교 무대를 평정하고'} 드래프트를 기다린다.`];n.log=[{y:2029,t:`${hs} 졸업반 · 드래프트 1순위 후보`}];
  n.queue=[lDraftEvent(n,'hs',{team:f.team,slot:ri(1,N?12:6)})]}
 return n}
// ---- 신인 드래프트 (NPB: 12구단 · CPBL: 6구단) ----
function lDraftEvent(n,source,force){const lg=n.league,T=lg==='NPB'?NPB:CPBL,PER=T.length,TOT=PER*(lg==='NPB'?7:8),o=ovr(n.p);
 let v=source==='hs'?o+Math.min(12,cnt(n,'amateur')*3)+n.buzz+rnd(-4,4):o+Math.min(12,cnt(n,'amateur')*2.5)-3+rnd(-4,4);if(n.flags.surgYear===n.year)v-=rnd(6,12);
 const top=lg==='NPB'?(source==='hs'?70:75):(source==='hs'?62:66);
 let pk=Math.round((top-v)*(lg==='NPB'?5:3))+1+ri(-3,3);if(v>=top)pk=ri(1,PER);pk=Math.max(1,pk);
 let my=pk<=TOT?pk:null;const order=shuffle(T.map(t=>t.id));
 if(force){my=force.slot;order.splice(order.indexOf(force.team),1);order.splice(force.slot-1,0,force.team)}
 const from=source==='hs'?n.school:n.univ,picks=[],HS=mSchools(n.nat,''),UN=L_UNIV[lg];
 for(let i=1;i<=TOT;i++){const team=order[(i-1)%PER];
  if(i===my)picks.push({i,team,name:n.p.name,school:from,pos:mDraftPos(n.p),me:true});
  else picks.push({i,team,name:randNameL(lg),school:chance(.5)?pick(HS):pick(UN),pos:pick(['우완 투수','우완 투수','좌완 투수','포수','내야수','내야수','외야수'])})}
 const bonus=my?lBonus(lg,my,PER):0;
 return {id:uid(),type:'draft',who:'news',speaker:lg,title:`${n.year+1} ${lg} 신인 드래프트`,
  data:{picks,my,source,lg,per:PER,bonus,salTxt:`${lg==='NPB'?'첫해 연봉':'첫해 연봉'} ${lg==='NPB'?won(5400):ntdSal(2100)}`},choices:[{act:'draftDone'}]}}
function lBonus(lg,i,per){const r=Math.ceil(i/per);return lg==='NPB'?(r===1?90000:r===2?63000:r===3?45000:27000):(r===1?21500:r===2?9000:4300)}
function lDraftDone(n,e){const {my,picks,per,bonus}=e.data;
 if(my){const pk=picks[my-1],r=Math.ceil(my/per),s=(my-1)%per+1;n.flags.draft={round:r,slot:s,team:pk.team,year:n.year+1};
  news(n,`${n.league} 드래프트 ${r}라운드 ${s}순위 ${TEAM[pk.team].name} 지명`);lSignPro(n,pk.team,bonus);
  n.queue.splice(1,0,interviewEvent(n,'draft',{round:r,slot:s,team:pk.team}));
  return `${teamName(pk.team)} 입단 계약 완료.\n계약금 ${won(bonus)}${n.farm?`\n${lFarmName(n)}에서 프로 생활을 시작한다.`:'\n개막부터 1군 엔트리에 이름을 올린다.'}`}
 if(n.phase==='hs'){n.queue.unshift(ev('family','부모님','지명 실패 · 다음 길',`끝내 이름이 불리지 않았다.\n"대학에서 4년 더 다듬으면 다시 기회가 온다."`,[
  {label:'대학에 진학한다',sub:'4학년을 마치면 다시 드래프트에 나선다',act:'lUniv'},{label:'야구를 그만둔다',act:'retire',arg:'early'}]));return null}
 n.queue.unshift(ev('family','부모님','마지막 드래프트',`대학 4년을 마쳤지만 끝내 지명받지 못했다.`,[{label:'유니폼을 벗는다',act:'retire',arg:'early'}]));return null}
function lSignPro(n,team,bonus){const N=isN(n);n.grade=null;n.bonus=(n.bonus||0)+bonus;n.proStart=n.year+1;n.lsvc=n.lsvc||0;
 if(N)n.npb=Object.assign(n.npb||{},{done:true,team,years:0,annual:5400,seasons:0,yrs0:0,mode:'home',big:0});else n.cpbl={team,years:0,annual:2100,seasons:0};
 n.phase=lPhase(n);n.salary=N?5400:2100;n.farm=ovr(n.p)<LC(n.league).farm.min;
 n.queue.unshift(numberEvent(n,team,lPhase(n),'입단 · 등번호 선택'));makeRival(n)}
Object.assign(ACT,{
 lUniv:n=>{const u=pick(L_UNIV[n.league]);n.phase='univ';n.univ=u;n.grade=0;n.source='univ';news(n,`${u} 야구부 입학`);return `${u} 야구부에 입학했다. 4학년을 마치면 다시 드래프트에 도전한다.`},
 lEnterDraft:(n,src)=>{n.queue.unshift(lDraftEvent(n,src));return null},
});
function lPathEvent(n){const o=ovr(n.p),N=isN(n),hot=o>=(N?62:55);
 return ev('scout',N?'NPB 스카우트':'CPBL 스카우트','진로 결정',`${n.school} 3학년 시즌이 끝났다.${hot?`\n"드래프트 상위 지명 후보로 거론되고 있습니다."`:`\n"지명 여부는 장담할 수 없습니다."`}`,[
  {label:`${n.league} 신인 드래프트에 나선다`,sub:'프로 지명을 기다린다',act:'lEnterDraft',arg:'hs'},{label:'대학에 진학한다',sub:'4년 뒤 다시 드래프트에 나선다',act:'lUniv'}])}

// ---- 비시즌 (buildOff에서 호출) ----
function lOff(n,q){const o=ovr(n.p),N=isN(n),C=LC(n.league),M=lMy(n);
 if(n.phase==='hs'){if(n.grade===3&&!n.flags.quick)q.push(lPathEvent(n));return}
 if(n.phase==='univ'){if(n.grade>=4)q.push(lDraftEvent(n,'univ'));return}
 if(n.phase==='mlb'||n.phase==='milb')return;
 if(n.phase!==lPhase(n)||!M)return;
 {const tr=twoRecheck(n);if(tr)q.push(tr)}
 if(n.age>=42){q.push(ev('news','세월','마지막 시즌','몸이 먼저 신호를 보낸다. 이제는 내려놓을 때다.',[{label:'유니폼을 벗는다',act:'retire',arg:'age'}]));return}
 const w=n.yd&&n.yd.stats?n.yd.stats.war||0:0,min=C.farm.min,T=TEAM[M.team].name;
 if(M.years>0)M.years--;
 // 니군·2군: 승격 / 전력외 통고
 if(n.farm){if(o>=min){n.farm=false;q.push(ev('manager',`${T} 감독`,'1군 승격',`"${lFarmName(n)}에서 할 만큼 했다. 내년엔 1군에서 보자."\n${lFarmName(n)} 생활이 끝났다.`,[{label:'1군에서 증명한다',act:'none'}]))}
  else if(n.age>=25&&(n.year-(n.proStart||n.year))>=4&&o<min-5){q.push(lReleaseEvent(n));return}
  else news(n,`${lFarmName(n)} 잔류 · 1군 승격 기준 OVR ${min}`);
  lRenew(n,q,w,true);return}
 if(o<min-6&&chance(.6)&&(!n.yd||!n.yd.stats||poorSt(n.yd.stats,n.yd.level))){n.farm=true;q.push(notice(`${lFarmName(n)} 강등`,`"지금 상태로는 1군 엔트리에 자리가 없다. ${lFarmName(n)}에서 다시 만들어 와라."\n내년은 ${lFarmName(n)}에서 시작한다.`,'manager',`${T} 감독`))}
 if(n.age>=35&&(o<min||w<0)&&chance(.5)){q.push(lReleaseEvent(n));return}
 // FA · 해외 진출
 const sv=n.lsvc||0;
 if(N){const need=n.source==='univ'?C.fa.domUniv:C.fa.dom;
  if(sv>=C.fa.intl&&!n.flags.lIntlFA&&!n.flags.natRetired&&o>=72&&n.age<=35){n.flags.lIntlFA=true;n.flags.lDomFA=true;q.push(lFaEvent(n,true));return}
  if(sv>=need&&!n.flags.lDomFA){n.flags.lDomFA=true;q.push(lFaEvent(n,false));return}
  if(sv>=C.posting.minSvc&&sv<C.fa.intl&&o>=76&&n.age<=31&&!n.flags.lIntlFA&&n.flags.postAsk!==n.year&&M.years<=0)q.push(lPostAskEvent(n))}
 else{if(sv>=C.fa.dom&&!n.flags.lDomFA){n.flags.lDomFA=true;q.push(lFaEvent(n,o>=74&&n.age<=34));return}
  if(sv>=C.abroad.minSvc&&o>=70&&n.age<=32&&n.flags.postAsk!==n.year&&M.years<=0)q.push(lPostAskEvent(n))}
 lRenew(n,q,w,false)}
// 연봉 재계약 (계약 갱신): 다년 계약이 없으면 해마다 성적으로 다시 정한다 · 감액 제한 25%
function lRenew(n,q,w,farm){const M=lMy(n);if(M.years>0)return;const prev=n.salary||M.annual||0;let to=Math.round((prev*.4+lSal(n,farm?0:w)*.6)/100)*100;to=Math.max(to,Math.round(prev*.75/100)*100,isN(n)?5400:2100);
 M.annual=to;const d=to-prev;n.salary=to;
 q.push(tagTeam(n,notice(isN(n)?'계약 갱신 (연봉 협상)':'연봉 재계약',`${TEAM[M.team].name} 구단 사무실. 내년 연봉이 정해졌다.\n${won(prev)} → ${isC(n)?ntdSal(to):won(to)} (${d>=0?'+':'-'}${won(Math.abs(d))})`,'front',`${TEAM[M.team].name} 구단`)))}
function lReleaseEvent(n){const N=isN(n),T=TEAM[lTeam(n)].name;
 return ev('gm',`${T} 단장`,N?'전력외 통고':'방출 통보',`"내년 구상에서 빠졌다. 그동안 고생 많았다."\n${N?'12구단 합동 트라이아웃':'공개 입단 테스트'}이 남아 있다.`,[
  {label:N?'12구단 합동 트라이아웃에 나선다':'입단 테스트에 도전한다',sub:'다른 구단의 부름을 기다린다',act:'lTryout'},{label:'유니폼을 벗는다',act:'retire',arg:'release'}])}
ACT.lTryout=n=>{const pass=chance(clamp((ovr(n.p)-42)/30,.1,.7)),M=lMy(n);leftTeam(n,M.team,'release');
 if(!pass){endCareer(n,'release');return null}
 const t=pick((isN(n)?NPB:CPBL).filter(x=>x.id!==M.team)).id;M.team=t;M.years=0;n.salary=isN(n)?5400:2100;M.annual=n.salary;n.flags.flame=(n.flags.flame||0)+1;news(n,`${TEAM[t].name} 입단 · 트라이아웃 합격`);
 n.queue.unshift(numberEvent(n,t,lPhase(n),'입단 · 등번호 선택'));return `${teamName(t)}의 부름을 받았다. 불꽃은 아직 꺼지지 않았다.`};
// FA: intl=true면 해외 FA (MLB 오퍼 포함)
function lFaEvent(n,intl){const N=isN(n),M=lMy(n),o=ovr(n.p),w=avgWar(n,lPhase(n),2),base=lSal(n,w)*1.15,cur=M.team,T=TEAM[cur].name;
 const yrs=clamp(Math.round((36-n.age)/2),1,5),ch=[];
 ch.push({label:`${T} 잔류`,sub:`${yrs}년 · 연봉 ${N?won(base):ntdSal(base)}`,act:'lStay',arg:{yrs,annual:Math.round(base/100)*100}});
 shuffle((N?NPB:CPBL).filter(t=>t.id!==cur)).slice(0,o>=70?3:1).forEach(t=>{const an=Math.round(base*rnd(1,1.2)/100)*100,y=clamp(yrs+(chance(.4)?1:0),1,6);
  ch.push({label:`${teamName(t.id)} 이적`,sub:`${y}년 · 연봉 ${N?won(an):ntdSal(an)}`,act:'lMove',arg:{team:t.id,yrs:y,annual:an}})});
 if(intl)lAbroadChoices(n).forEach(c=>ch.push(c));
 if(n.age>=35)ch.push({label:'현역 은퇴를 선언한다',act:'retire',arg:'retire'});
 return {id:uid(),type:'offers',who:'front',speaker:'에이전트',title:intl?(N?'해외 FA 권리 획득':'FA · 해외 진출 기회'):`${n.league} FA 권리 획득`,
  text:intl?(N?`1군 등록일수 9시즌. 해외 FA 권리가 생겼다.\n"메이저리그 구단에서도 연락이 왔습니다."`:`FA 자격을 얻었다. 해외 구단에서도 문의가 들어왔다.`):`1군 등록일수를 채워 국내 FA 권리가 생겼다.\n"남을지, 떠날지. 조건을 비교해 보세요."`,choices:ch}}
Object.assign(ACT,{
 lStay:(n,a)=>{const M=lMy(n);M.years=a.yrs;M.annual=a.annual;n.salary=a.annual;news(n,`${TEAM[M.team].name} 잔류 ${a.yrs}년`);return `${TEAM[M.team].name}에 남았다. ${a.yrs}년 · 연봉 ${isC(n)?ntdSal(a.annual):won(a.annual)}.`},
 lMove:(n,a)=>{const M=lMy(n);leftTeam(n,M.team,'fa');n.flags.traitor=true;M.team=a.team;M.years=a.yrs;M.annual=a.annual;n.salary=a.annual;news(n,`FA 이적 · ${TEAM[a.team].name} ${a.yrs}년`);
  n.queue.unshift(numberEvent(n,a.team,lPhase(n),'FA 이적 · 등번호 선택'));return `${teamName(a.team)}로 이적했다. ${a.yrs}년 · 연봉 ${isC(n)?ntdSal(a.annual):won(a.annual)}.`},
});
// 해외 진출 선택지: NPB → MLB / CPBL → NPB 또는 MLB
function lAbroadChoices(n){const o=ovr(n.p),ch=[];
 if(isC(n)){shuffle(NPB).slice(0,o>=74?2:1).forEach(t=>{const an=Math.round(clamp((o-60)*3000,9000,60000)/100)*100;ch.push({label:`일본 ${teamName(t.id)} 입단`,sub:`NPB 진출 · 2년 · 연봉 ${yen(an)}`,act:'lToNpb',arg:{team:t.id,yrs:2,annual:an}})})}
 const big=o>=(isN(n)?82:84);
 shuffle(MLB).slice(0,big?2:1).forEach(t=>{const an=big?Math.round(clamp((o-72)*900,2000,32000)/100)*100:Math.round(rnd(900,1500));const yrs=big?(o>=88?ri(4,6):ri(2,3)):1;
  ch.push(big?{label:`MLB ${t.name} 입단`,sub:`빅리그 보장 계약 · ${yrs}년 총액 ${usd(an*yrs)}`,act:'lToMlb',arg:{team:t.id,yrs,annual:an}}
   :{label:`MLB ${t.name} 마이너 계약`,sub:'스프링캠프 초청 · 트리플A에서 빅리그 콜업에 도전',act:'lToMlb',arg:{team:t.id,minor:true}})});
 return ch}
function lPostAskEvent(n){const N=isN(n),T=TEAM[lTeam(n)].name;n.flags.postAsk=n.year;
 return ev('front','에이전트',N?'포스팅 신청':'해외 진출 요청',`"${N?'해외 FA까지 기다리지 않고 포스팅 시스템으로 메이저리그에 도전할 수 있습니다.':'3시즌 넘게 뛰었으니 구단 허락을 받으면 해외 무대에 도전할 수 있습니다.'} 단, ${T} 구단이 허락해야 합니다."`,[
  {label:N?'구단에 포스팅을 요청한다':'구단에 해외 진출을 요청한다',sub:'허락하면 해외 구단 오퍼를 받는다 · 거절당하면 사기 하락',act:'lPostReq'},{label:'올해는 팀에 남는다',act:'none'}])}
ACT.lPostReq=n=>{const o=ovr(n.p),N=isN(n),p=clamp(.3+(o-76)*.04+(n.age>=27?.15:0)+((n.lsvc||0)>=7?.15:0),.15,.85),T=TEAM[lTeam(n)].name;
 if(!chance(p)){moraleAdd(n,-1);news(n,`${N?'포스팅':'해외 진출'} 요청 · 구단 불허`);return `${T} 구단이 요청을 받아들이지 않았다.\n"아직 팀에 네가 필요하다." 내년을 기약한다.`}
 news(n,`${T} ${N?'포스팅 허락':'해외 진출 허락'}`);
 n.queue.unshift({id:uid(),type:'offers',who:'front',speaker:'에이전트',title:N?'포스팅: 빅리그 오퍼':'해외 진출 오퍼',text:N?'구단이 포스팅을 허락했다. 협상 기간 안에 메이저리그 구단과 계약해야 한다.':'구단이 해외 진출을 허락했다. 행선지를 고르자.',
  choices:[...lAbroadChoices(n),{label:`${T}에 남는다`,sub:'올해는 해외 진출을 미룬다',act:'none'}]});return null};
// NPB·CPBL → MLB: MLB 독립 모드로 넘어간다 (마이너 단계·서비스 타임·FA 규정 그대로). 나중에 고국 리그 복귀 가능
ACT.lToMlb=(n,a)=>{const from=n.league,cur=lTeam(n),wasCL=n.p.type==='P'&&n.p.pos==='CL',ps=n.proStart;
 n.home=from;n.homeTeam=cur;n.homeNo=n.p.no;if(n.shop&&n.shop.cash)n.shop.cash=Math.round(n.shop.cash*USDF);
 n.league='MLB';setCurLg(n);n.mil={status:'na',left:0};n.fa={service:0,need:99,count:0};n.svc=0;n.mc={arb:0,joinY:n.year+1};n.farm=false;
 if(a.minor){mSignOrg(n,a.team,0,'tripleA');n.proStart=ps;news(n,`${TEAM[a.team].name} 마이너 계약 · 스프링캠프 초청`)}
 else{n.phase='mlb';n.mlb=Object.assign(n.mlb||{},{done:true,team:a.team,years:a.yrs,annual:a.annual,yrs0:a.yrs,seasons:(n.mlb&&n.mlb.seasons)||0,str:pick(['contend','mid','rebuild']),mv:false,tv:false,oo:false,optUsed:false});
  n.salary=a.annual;n.flags.mDebut=n.flags.mDebut||n.year+1;news(n,`${from} → MLB ${TEAM[a.team].name} ${a.yrs}년 ${usd(a.annual*a.yrs)}`);n.queue.unshift(numberEvent(n,a.team,'mlb','입단 · 등번호 선택'),lbIntro(n))}
 if(wasCL)abroadRole(n,!a.minor&&a.annual>=12000);
 return a.minor?`${TEAM[a.team].name}과 마이너 계약을 맺었다. 스프링캠프 초청 선수. 빅리그 로스터는 스스로 따내야 한다.`:`${TEAM[a.team].name}과 ${a.yrs}년 총액 ${usd(a.annual*a.yrs)} 계약!\n${from==='NPB'?'일본':'대만'}을 떠나 꿈의 무대로 간다.`};
// CPBL → NPB
ACT.lToNpb=(n,a)=>{const cur=lTeam(n),wasCL=n.p.type==='P'&&n.p.pos==='CL';n.home='CPBL';n.homeTeam=cur;n.homeNo=n.p.no;
 n.league='NPB';setCurLg(n);n.cpblSvc=n.lsvc;n.lsvc=0;n.flags.lDomFA=false;n.flags.lIntlFA=false;n.farm=false;
 n.phase='npb';n.npb=Object.assign(n.npb||{},{done:true,team:a.team,years:a.yrs,annual:a.annual,yrs0:a.yrs,seasons:(n.npb&&n.npb.seasons)||0,mode:'home',big:0});n.salary=a.annual;
 news(n,`CPBL → NPB ${TEAM[a.team].name} ${a.yrs}년`);n.queue.unshift(numberEvent(n,a.team,'npb','입단 · 등번호 선택'));if(wasCL)abroadRole(n,a.annual>=50000);
 return `일본 ${teamName(a.team)}과 ${a.yrs}년 계약. 연봉 ${yen(a.annual)}.\n대만을 넘어 더 큰 무대에 선다.`};
// MLB에서 고국 리그로 복귀 (n.home: 'NPB' | 'CPBL')
function mHomeOpt(n,e){if(!e||!isM(n)||!n.home||n.age<30||!e.choices||e.choices.some(c=>c.act==='mHomeRet'))return e;
 const nm=n.home==='NPB'?'일본 NPB':'대만 CPBL',i=e.choices.findIndex(c=>c.act==='retire'),c={label:`${nm}로 돌아간다`,sub:`${n.homeTeam&&TEAM[n.homeTeam]?`친정 ${TEAM[n.homeTeam].name} 우선 협상`:'고국 리그 복귀'} · 2년 계약`,act:'mHomeRet'};
 if(i>=0)e.choices.splice(i,0,c);else e.choices.push(c);return e}
{const _f=mFaEvent;mFaEvent=(n,k)=>mHomeOpt(n,_f(n,k));const _r=mReleaseEvent;mReleaseEvent=(n,k)=>mHomeOpt(n,_r(n,k))}
ACT.mHomeRet=n=>{const H=n.home,N=H==='NPB',w=avgWar(n,'mlb',2);if(n.mlb){n.mlb.years=0;n.mlb.annual=0}
 if(n.shop&&n.shop.cash)n.shop.cash=Math.round(n.shop.cash/USDF);n.league=H;setCurLg(n);
 const T=n.homeTeam&&TEAM[n.homeTeam]&&String(n.homeTeam).startsWith(N?'n_':'c_')?n.homeTeam:pick(N?NPB:CPBL).id,sal=Math.round(lSal(n,Math.max(w,1.5)+1)/100)*100;
 if(N){n.phase='npb';n.npb=Object.assign(n.npb||{},{done:true,team:T,years:2,annual:sal,mode:'home'})}else{n.phase='cpbl';n.cpbl=Object.assign(n.cpbl||{seasons:0},{team:T,years:2,annual:sal})}
 n.salary=sal;n.farm=false;n.flags.homecoming=n.year;news(n,`${H} 복귀 · ${TEAM[T].name} 2년`);
 if(T===n.homeTeam&&n.homeNo)n.queue.unshift(numberEvent(n,T,lPhase(n),'복귀 · 등번호 선택'));else n.queue.unshift(numberEvent(n,T,lPhase(n),'입단 · 등번호 선택'));
 return `${N?'일본':'대만'}으로 돌아왔다. ${teamName(T)}과 2년 계약 · 연봉 ${N?won(sal):ntdSal(sal)}.\n홈 팬들의 기립박수가 쏟아졌다.`};

// ---- 시즌 마무리 ----
function lFarmSeason(n,st,share){const yd=n.yd,lv=yd.level,s=lastStint(n);if(s)s.seasons++;
 yd.notes.unshift(`${LV[lv].name} 시즌 · ${teamName(lTeam(n))} ${lFarmName(n)}에서 ${st.G}경기 출전`);
 const pf=seasonPerf(n);if(pf===2){yd.awards.push({name:`${isN(n)?'이스턴·웨스턴 리그':'CPBL 2군'} 올스타`,k:'milb'});yd.notes.push(`${lFarmName(n)} 무대를 압도했다 · 1군 콜업 후보 1순위`)}}
function lSvc(n,share){const yd=n.yd,sh=share/Math.max(.3,yd.avail||1);n.lsvc=+((n.lsvc||0)+(sh>=.6?1:Math.round(sh/.6*10)/10)).toFixed(1);yd.notes.push(`1군 등록 ${n.lsvc}시즌 누적`)}
function nSeasonExtra(n,st,share){const yd=n.yd,p=n.p,w=st.war,T=TEAM[n.npb.team],A=(nm,k)=>yd.awards.push({name:nm,k});lSvc(n,share);
 if(!n.flags.lRoy&&n.year-(n.proStart||n.year)<=4){if(w>=2.5+rnd(-.4,.4)&&share>=.5){A(`${T.lg}리그 신인왕`,'nroy');n.flags.lRoy=n.year}else if(share>=.6)n.flags.lRoy=-1}
 if(p.type==='P'&&p.pos==='SP'){const era=st.outs?st.ER*27/st.outs:9;if(st.outs>=500&&st.W>=ri(14,17)&&era<=rnd(2.1,2.6)&&st.SO>=ri(150,190)){A('사와무라상','sawamura');yd.notes.push('11월 · 사와무라상 수상 · 일본 최고의 선발 투수')}}}
function cpblSeason(n,st,share){const yd=n.yd,p=n.p,o=ovr(p),w=st.war,A=(nm,k)=>yd.awards.push({name:nm,k});
 const s=lastStint(n);if(s)s.seasons++;n.cpbl.seasons=(n.cpbl.seasons||0)+1;lSvc(n,share);
 if(n.flags.farewell===n.year){yd.notes.push('은퇴 투어 · 원정 구장마다 꽃다발과 박수가 이어졌다');n.legacyBonus+=2}
 if(share>=.45&&chance(clamp((o-66)*.07+.2+n.popularity*.03,0,.9))){A('CPBL 올스타','cpblstar');yd.notes.push('7월 · CPBL 올스타전 출전')}
 intlYear(n,st,false);intlYear(n,st,true);
 const pen=chance(clamp(.18+w*.03,.08,.55));if(pen){const h=chance(.5)?'상반기':'하반기';A(`CPBL ${h} 우승`,'cpen');yd.notes.push(`${h==='상반기'?'6월':'9월'} · ${h} 리그 우승! 대만시리즈 직행`)}
 if(pen||chance(.3+w*.02)){const plan=pen?{seed:1,start:1,exit:chance(.55)?-1:1}:{seed:2,start:0,exit:chance(.3)?-1:ri(0,1)};
  const en=psEntry(n,st,share);yd.psRole=en.in?en.role:null;n.queue.push(psEntryEv(n,en,'cpbl'));if(!en.in)yd.notes.push(en.how==='inj'?'10월 · 팀은 포스트시즌에 진출했지만 나는 부상 재활로 결장했다':'10월 · 팀은 포스트시즌에 진출했지만 나는 엔트리에서 제외됐다');
  else{const ps=lgPostseason(n,st,'cpbl',plan);n.queue.push(lgPostEvent(n,ps))}}
 else yd.notes.push('10월 · 포스트시즌 진출 실패');
 const L=[];
 if(p.type==='H'){if(st.PA>=372&&st.H/st.AB>=rnd(.34,.37))L.push('타격왕');if(st.HR>=ri(22,32))L.push('홈런왕');if(st.RBI>=ri(80,100))L.push('타점왕');if(st.SB>=ri(25,38))L.push('도루왕')}
 else{const era=st.outs?st.ER*27/st.outs:9;if(st.outs>=360&&era<=rnd(2.4,3.1))L.push('평균자책점왕');if(st.W>=ri(12,15))L.push('다승왕');if(st.SO>=ri(130,170))L.push('탈삼진왕');if(st.SV>=ri(24,32))L.push('세이브왕')}
 L.forEach(t=>A(`CPBL ${t}`,'ctitle'));
 if(!n.flags.lRoy&&n.year-(n.proStart||n.year)<=4){if(w>=2.3+rnd(-.4,.4)&&share>=.5){A('CPBL 신인왕','croy');n.flags.lRoy=n.year}else if(share>=.6)n.flags.lRoy=-1}
 if(p.type==='H'?(st.G>=70&&w>=3.8+rnd(-.5,.5)):(w>=4.2+rnd(-.5,.5)))A(`CPBL 골든글러브 (${p.type==='H'?POS[p.pos]:'투수'})`,'cpblgg');
 if(w>=6.2+rnd(-.6,.6))A('CPBL 연도 MVP','cpblmvp')}
PS_FMT.cpbl={name:'CPBL 포스트시즌',final:'대만시리즈',champ:{name:'대만시리즈 우승',k:'tsring'},m:'10월',
 rounds:[{name:'플레이오프',need:3,hh:[0,1,4]},{name:'대만시리즈',need:4,hh:[0,1,5,6]}]};
// NPB·CPBL 커뮤니티: KBO 댓글 모듈을 쓰되 채널 이름을 현지 리그용으로 바꾼다 (다른 표시 언어에서는 화면에서 현지 밈으로 교체)
{const relab=(lg)=>(n,perf)=>snsComments(n,perf).map(c=>c&&c.ch==='크보 갤러리'?Object.assign({},c,{ch:lg==='NPB'?'일본야구 갤러리':'대만야구 갤러리'}):c);
 LEAGUE_CONFIG.NPB.comments={channels:CHN,build:relab('NPB')};LEAGUE_CONFIG.CPBL.comments={channels:CHN,build:relab('CPBL')};
 CHN_C['일본야구 갤러리']=CHN_C['크보 갤러리'];CHN_C['대만야구 갤러리']=CHN_C['크보 갤러리']}

// NPB·CPBL 모드 영구결번·명예의 전당 기준 리그: 두 리그를 모두 뛰었다면 더 오래 뛴 쪽
function lHomeKey(n){const c=lg=>n.teams.filter(t=>t.league===lg).reduce((a,t)=>a+(t.seasons||0),0);const a=c('npb'),b=c('cpbl');return a===b?(isN(n)?'npb':'cpbl'):a>b?'npb':'cpbl'}

// NPB·CPBL 모드 댓글: 한국 커뮤니티 이름·태극마크 같은 한국 전용 표현을 현지에 맞게 바꾼다
function lLocFeed(n){const N=isN(n),G=N?'일본야구 갤러리':'대만야구 갤러리',CH={'크보 갤러리':G,'펨코 야구판':'야구 커뮤니티','엠팍 불펜':'야구 커뮤니티','해외야구 갤러리':G};
 const fx=t=>typeof t==='string'?t.replace(/태극마크/g,'대표팀 유니폼').replace(/크보/g,N?'NPB':'CPBL').replace(/펨코/g,'야구').replace(/한국 야구/g,N?'일본 야구':'대만 야구').replace(/한국사 능력검정/g,'자격증 공부나'):t;
 n.queue.forEach(e=>{if(!e||e.type!=='snsfeed'||e._loc||!e.data||!e.data.cs)return;e._loc=1;
  e.data.cs=e.data.cs.map(c=>{if(!c)return c;const o=Object.assign({},c,{ch:CH[c.ch]||c.ch,u:fx(c.u),t:fx(c.t)});if(o.re)o.re=o.re.map(r=>Object.assign({},r,{u:fx(r.u),t:fx(r.t)}));return o});
  if(e.data.quote)e.data.quote=fx(e.data.quote)})}
CHN_C['야구 커뮤니티']=CHN_C['펨코 야구판']||'#7fb3ff';


// ===== 화면 (React) =====
function _extends() {return _extends = Object.assign ? Object.assign.bind() : function (n) {for (var e = 1; e < arguments.length; e++) {var t = arguments[e];for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]);}return n;}, _extends.apply(null, arguments);}const { useState, useEffect, useRef } = React;

const Main = ({ children }) => /*#__PURE__*/React.createElement("main", { className: "max-w-md mx-auto px-4 pt-4 pb-44" }, children);
const WideMain = ({ children }) => /*#__PURE__*/React.createElement("main", { className: "max-w-5xl mx-auto px-3 pt-3 pb-44" }, children);
const BottomBar = ({ children }) => /*#__PURE__*/React.createElement("div", { className: "fixed bottom-0 inset-x-0 z-20 bbar" }, /*#__PURE__*/React.createElement("div", { className: "max-w-md mx-auto px-4 pt-6 flex flex-col gap-2", style: { paddingBottom: 'max(16px, env(safe-area-inset-bottom))' } }, children));
const Lock = ({ s = 12 }) => /*#__PURE__*/React.createElement("svg", { width: s, height: s, viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V11a1 1 0 0 1 1-1h1zm2 0h6V7a3 3 0 0 0-6 0v3z" }));
// ---------- 선수 아바타 공통 데이터 (파츠 이름 · 구단 영문 표기) ----------
// 피부색: 텍스트 없는 원형 팔레트 8톤 (저장값 'tone1'~'tone8') · [기본, 그늘, 진한 그늘]


// 머리색 팔레트: 검정 · 짙은 갈색 · 밝은 갈색 · 금발 · 은발 · 적갈색

const PX_TONE_N = ['아주 밝은 톤', '밝은 톤', '연한 톤', '표준 톤', '구릿빛 톤', '태닝 톤', '갈색 톤', '다크 톤'],PX_HCOL_N = ['검정', '흑갈색', '갈색', '금발', '은발', '적갈색'];



// 캐릭터 원정 유니폼만 실제 팀 컬러에 더 가깝게 (구단 대표색은 그대로)


const pxMix = (a, b, t) => {const p = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)),A = p(a),C = p(b);return '#' + A.map((v, i) => Math.round(v + (C[i] - v) * t).toString(16).padStart(2, '0')).join('');};
// 예전 아바타 데이터 → 파츠 4종 (얼굴형 · 덩치 · 피부색 · 머리스타일)
function pxSkinIdx(v, L) {if (typeof v === 'string') {const m = v.match(/^tone(\d)$/);if (m) return clamp(+m[1] - 1, 0, 7);const i = PX_TONE.indexOf(v.toLowerCase());if (i >= 0) return i;}
  if (typeof v === 'number') return clamp(v, 0, 3) * 2; // 예전 4톤 → 8톤 중 같은 색
  return ([0, 1, 1, 2, 2, 3][L && L.skin || 0] || 0) * 2;}
function pxLook(L) {L = L || {};const p = L.px || {};return { face: p.face != null ? p.face : (L.face || 0) % 3, build: p.build != null ? p.build : 1, skin: pxSkinIdx(p.skin, L), hair: p.hair != null ? p.hair : [0, 1, 0, 2, 3, 0, 1][L.hair || 0] || 0,
    hcol: p.hcol != null ? p.hcol : 0, beard: p.beard != null ? p.beard : 0, glasses: p.glasses != null ? p.glasses : 0, buildLock: !!p.buildLock };}
// 정규화된 파츠 → 저장 형식 (피부색은 'toneN')
const pxRaw = (P) => ({ face: P.face, build: P.build, skin: 'tone' + (P.skin + 1), hair: P.hair, hcol: P.hcol, beard: P.beard, glasses: P.glasses, buildLock: P.buildLock });
function pxTeam(tid, c1, c2) {const T = tid && TEAM[tid],en = tid && PX_EN[tid];if (tid === 'kor') return { c1: PX_KOR.c1, c2: PX_KOR.c2, ini: 'K', name: 'KOREA', ini2: '#ffffff' };
  const U = tid && PX_UNI[tid];return { c1: U ? U.c1 : T && T.c1 || c1 || '#2f6b4f', c2: U ? U.c2 : T && T.c2 || c2 || '#e9c25b', ini: en ? en[0] : '', name: en ? en[1] : '', ini2: '#ffffff', ml: !!tid && String(tid).startsWith('m_') };}
// ---------- 2등신 SD 벡터 캐릭터 (굵은 외곽선 + 단색 채우기) ----------
// 좌표계: 캐릭터 200 x 280 (머리 ≈ 전체 키의 절반) · 유니폼은 구단 색 원정 유니폼
const SD_INK = '#3d251e',SD_W = '#f7f6f0',SD_PANTS = '#ecebe3';
const SD_FW = [56, 60, 58]; // 얼굴 반폭: 계란형 · 둥근형 · 각진형
const SD_HW = [35, 41, 49]; // 몸통 반폭: 슬림 · 표준 · 거포
function sdFaceD(f) {return [
  'M44,100 C44,52 156,52 156,100 C156,136 130,158 100,158 C70,158 44,136 44,100 Z',
  'M40,102 C40,50 160,50 160,102 C160,140 136,156 100,156 C64,156 40,140 40,102 Z',
  'M42,98 C42,52 158,52 158,98 L158,128 C158,148 140,156 100,156 C60,156 42,148 42,128 Z'][f] || '';}
const sdArm = (a, b, c, sk, k) => {const d = `M${a[0]},${a[1]} Q${c[0]},${c[1]} ${b[0]},${b[1]}`;return /*#__PURE__*/React.createElement("g", { key: k }, /*#__PURE__*/React.createElement("path", { d: d, fill: "none", stroke: SD_INK, strokeWidth: "19", strokeLinecap: "round" }), /*#__PURE__*/React.createElement("path", { d: d, fill: "none", stroke: sk, strokeWidth: "12.5", strokeLinecap: "round" }));};
const sdHand = (x, y, sk, k, flip) => /*#__PURE__*/React.createElement("g", { key: k }, /*#__PURE__*/React.createElement("circle", { cx: x, cy: y, r: "9.5", fill: sk, stroke: SD_INK, strokeWidth: "3" }), /*#__PURE__*/React.createElement("path", { d: `M${x + (flip ? 4 : -4)},${y - 5} q${flip ? 3 : -3},4 0,8`, fill: "none", stroke: SD_INK, strokeWidth: "1.8", strokeLinecap: "round", opacity: ".55" }));
const sdSleeve = (x, side, tm, k) => /*#__PURE__*/React.createElement("g", { key: k }, /*#__PURE__*/React.createElement("path", { d: `M${x - side * 2},146 Q${x + side * 16},146 ${x + side * 16},166 L${x + side * 14},176 Q${x + side * 2},180 ${x - side * 6},172 Z`, fill: tm.c1, stroke: SD_INK, strokeWidth: "3", strokeLinejoin: "round" }), /*#__PURE__*/React.createElement("path", { d: `M${x + side * 15},170 L${x + side * 13},176 Q${x + side * 2},180 ${x - side * 5},173`, fill: "none", stroke: tm.c2, strokeWidth: "4" }));
const SD_MEDAL = { 금: ['#f6cf5a', '#b8862b'], 은: ['#e3e8ec', '#8e989f'], 동: ['#dc945a', '#8f5428'] };
// 몸통 · 다리 · 팔 (손은 hands=false면 생략 → 위 레이어에서 따로 그림)
function SdBody({ P, tm, no, arms, showHands = true, medal }) {const S = PX_SKIN[P.skin] || PX_SKIN[1],sk = S[0],hw = SD_HW[P.build] || 37,L = 100 - hw,R = 100 + hw;
  const JW = tm.c1,JD = pxMix(tm.c1, '#000000', .28),PANTS = '#c4c8c9',nm = tm.name || '',tl = Math.min(hw * 2 - 14, nm.length * 10.5);
  const shL = [L + 6, 158],shR = [R - 6, 158];
  return /*#__PURE__*/React.createElement("g", { strokeLinejoin: "round" }, /*#__PURE__*/

  React.createElement("path", { d: `M${L + 5},206 L${R - 5},206 L${R - 6},250 L104,250 L101,228 L99,228 L96,250 L${L + 6},250 Z`, fill: PANTS, stroke: SD_INK, strokeWidth: "3" }), /*#__PURE__*/
  React.createElement("rect", { x: L + 6, y: 244, width: 90 - L, height: 13, fill: tm.c1, stroke: SD_INK, strokeWidth: "3" }), /*#__PURE__*/React.createElement("rect", { x: 104, y: 244, width: R - 110, height: 13, fill: tm.c1, stroke: SD_INK, strokeWidth: "3" }), /*#__PURE__*/
  React.createElement("ellipse", { cx: (L + 96) / 2 - 3, cy: 262, rx: (96 - L) / 2 + 6, ry: 8.5, fill: "#232326", stroke: SD_INK, strokeWidth: "3" }), /*#__PURE__*/React.createElement("ellipse", { cx: (104 + R) / 2 + 3, cy: 262, rx: (R - 104) / 2 + 6, ry: 8.5, fill: "#232326", stroke: SD_INK, strokeWidth: "3" }),

  arms.map((a, i) => sdArm(i ? shR : shL, a.h, a.c || [(i ? shR : shL)[0], a.h[1]], sk, 'a' + i)), /*#__PURE__*/

  React.createElement("path", { d: `M${L - 5},162 Q${L - 4},146 ${L + 16},144 Q100,138 ${R - 16},144 Q${R + 4},146 ${R + 5},162 Q${R + 5},186 ${R - 3},210 L${L + 3},210 Q${L - 5},186 ${L - 5},162 Z`, fill: JW, stroke: SD_INK, strokeWidth: "3" }), /*#__PURE__*/
  React.createElement("path", { d: "M86,147 L100,163 L114,147 Z", fill: S[1] }), /*#__PURE__*/React.createElement("path", { d: "M85,146 L100,164 L115,146", fill: "none", stroke: tm.c2, strokeWidth: "4.5" }), /*#__PURE__*/React.createElement("path", { d: "M85,146 L100,164 L115,146", fill: "none", stroke: "#ffffff", strokeWidth: "1.4", opacity: ".85" }), /*#__PURE__*/
  React.createElement("line", { x1: "100", y1: "165", x2: "100", y2: "205", stroke: JD, strokeWidth: "1.8" }),
  nm && /*#__PURE__*/React.createElement("text", { x: "100", y: "187", textAnchor: "middle", fontFamily: "Oswald,Impact,'Arial Black',sans-serif", fontWeight: "700", fontSize: "15", fill: "#ffffff", stroke: tm.c2, strokeWidth: "1.6", paintOrder: "stroke", textLength: tl, lengthAdjust: "spacingAndGlyphs" }, nm), /*#__PURE__*/
  React.createElement("rect", { x: L + 3, y: 203, width: hw * 2 - 6, height: 8, rx: "2", fill: "#1d1d1f", stroke: SD_INK, strokeWidth: "2.5" }), /*#__PURE__*/React.createElement("rect", { x: 95, y: 203.5, width: 10, height: 7, rx: "1.5", fill: "#d9d9d4", stroke: SD_INK, strokeWidth: "1.5" }),
  sdSleeve(L + 6, -1, tm, 'sl'), sdSleeve(R - 6, 1, tm, 'sr'),
  medal && SD_MEDAL[medal] && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", { d: "M86,148 L97,196 M114,148 L103,196", stroke: "#1f4fae", strokeWidth: "5", strokeLinecap: "round" }), /*#__PURE__*/React.createElement("path", { d: "M88,149 L97.5,193 M112,149 L102.5,193", stroke: "#c8102e", strokeWidth: "2", strokeLinecap: "round" }), /*#__PURE__*/
  React.createElement("circle", { cx: "100", cy: "204", r: "14", fill: SD_MEDAL[medal][0], stroke: SD_INK, strokeWidth: "3" }), /*#__PURE__*/React.createElement("circle", { cx: "100", cy: "204", r: "9", fill: "none", stroke: SD_MEDAL[medal][1], strokeWidth: "2" }), /*#__PURE__*/React.createElement("path", { d: "M100,197.5 l2,4.2 4.6,.6 -3.4,3.2 .9,4.6 -4.1,-2.3 -4.1,2.3 .9,-4.6 -3.4,-3.2 4.6,-.6 Z", fill: SD_MEDAL[medal][1] }), /*#__PURE__*/React.createElement("path", { d: "M92,198 Q95,194 99,193.5", stroke: "#fff", strokeWidth: "2", fill: "none", strokeLinecap: "round", opacity: ".7" })),
  showHands && arms.map((a, i) => sdHand(a.h[0], a.h[1], sk, 'h' + i, i === 1))
  );}
// 머리 + 모자 (mood: calm 증명사진 · grin 활짝 웃음)
// ===== 확정 캐릭터 머리 (시안 1·3·5번 그림체) · 좌표: 얼굴 중심 (100,98) → 게임 좌표로 +7 =====
const SH_FACE = ['M47 100 C47 64 70 46 100 46 C130 46 153 64 153 100 C153 132 130 150 100 150 C70 150 47 132 47 100Z',
'M45 100 C45 62 70 46 100 46 C130 46 155 62 155 100 C155 134 132 151 100 151 C68 151 45 134 45 100Z',
'M47 98 C47 62 70 46 100 46 C130 46 153 62 153 98 L153 120 C153 142 132 150 100 150 C68 150 47 142 47 120Z'];
function shPerm() {let p = 'M48 108';const cx = 100,cy = 94,R = 56,n = 11;
  for (let i = 0; i <= n; i++) {const a = Math.PI * (1.06 - 1.12 * i / n),x = cx + R * Math.cos(a) * 1.02,y = cy - R * Math.sin(a);const am = Math.PI * (1.06 - 1.12 * (i - 0.5) / n),bx = cx + (R + 9) * Math.cos(am),by = cy - (R + 9) * Math.sin(am);
    p += i ? ` Q${bx.toFixed(1)} ${by.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}` : ` L${x.toFixed(1)} ${y.toFixed(1)}`;}
  return p + ' Q150 92 140 84 Q134 92 126 82 Q118 90 110 80 Q102 88 94 79 Q86 88 78 81 Q70 90 62 84 Q52 92 48 108Z';}
const SH_PERM = shPerm();
// 머리스타일 (PX_HAIR_N 순서): 0 스포츠 · 1 댄디 · 2 장발 · 3 펌 · 4 드레드락 · 5 포니테일 · 6 모히칸 · 7 삭발 · 8 투블럭
const SH_HAIR = {
  0: { front: 'M47 100 C43 60 68 38 100 38 C132 38 157 60 153 100 Q150 86 144 82 L138 70 L130 80 L121 66 L112 79 L103 64 L94 79 L85 66 L76 80 L68 70 L60 82 Q52 86 47 100Z', shade: 'M128 42 C148 52 157 70 153 100 Q150 86 144 82 L140 74 C146 62 140 50 128 42Z', lines: ['M88 46 Q94 54 94 62', 'M110 44 Q116 52 114 60'] },
  1: { front: 'M46 106 C40 58 70 35 102 35 C136 35 160 58 154 106 Q151 90 145 80 Q136 70 124 72 Q108 76 92 84 Q74 92 60 98 Q52 101 46 106Z', shade: 'M126 40 C150 50 160 76 154 106 Q151 90 145 80 C150 64 142 50 126 40Z', lines: ['M64 78 Q88 66 118 62', 'M80 56 Q100 48 124 52'] },
  2: { back: 'M46 96 C38 128 40 152 56 164 Q66 160 72 146 L60 110Z M154 96 C162 128 160 152 144 164 Q134 160 128 146 L140 110Z', front: 'M46 112 C40 60 70 36 100 36 C130 36 160 60 154 112 Q151 86 138 72 Q120 62 102 60 Q100 66 98 60 Q80 62 62 72 Q49 86 46 112Z', shade: 'M124 40 C150 50 160 80 154 112 Q151 86 138 72 C142 58 136 48 124 40Z', lines: ['M100 40 Q101 50 100 60', 'M70 60 Q58 76 54 100', 'M130 60 Q142 76 146 100'] },
  3: { front: SH_PERM, lines: ['M76 50 q4 6 0 12', 'M100 44 q4 6 0 12', 'M124 50 q4 6 0 12'], noShine: 1 },
  4: { locks: [[56, 76, 44, 118, 50, 158], [66, 70, 58, 116, 62, 160], [144, 76, 156, 118, 150, 158], [134, 70, 142, 116, 138, 160]], front: 'M47 104 C43 60 68 38 100 38 C132 38 157 60 153 104 Q148 88 140 84 Q120 78 100 80 Q80 78 60 84 Q52 88 47 104Z', shade: 'M128 42 C148 52 157 72 153 104 Q148 88 140 84 C146 66 140 52 128 42Z', lines: ['M76 48 Q72 62 74 80', 'M100 42 Q98 60 100 80', 'M124 48 Q128 62 126 80'] },
  5: { tail: 1, front: 'M46 106 C40 58 70 36 100 36 C130 36 160 58 154 106 Q150 88 140 78 Q122 70 100 74 Q78 70 60 78 Q50 88 46 106Z', shade: 'M124 40 C150 50 160 78 154 106 Q150 88 140 78 C144 62 138 50 124 40Z', lines: ['M70 56 Q86 46 100 46', 'M130 56 Q114 46 100 46'] },
  6: { side: 1, crest: 1, front: 'M88 82 Q82 40 100 14 Q118 40 112 82 Q100 76 88 82Z', lines: ['M100 22 L100 70'] },
  7: { buzz: 1 },
  8: { side: 1, front: 'M54 82 C50 48 74 32 102 32 C132 32 152 48 147 80 Q138 70 126 74 Q116 62 102 70 Q88 62 76 74 Q64 70 54 82Z', shade: 'M124 36 C144 44 152 60 147 80 Q140 74 134 73 C138 58 134 46 124 36Z', lines: ['M84 44 Q98 38 112 46', 'M92 54 Q104 48 118 56'] } };
function SdHead({ P, tm, age, mood = 'calm', cap = true }) {const S = PX_SKIN[P.skin] || PX_SKIN[1],sk = S[0],sh = S[1],fw = SD_FW[P.face] || 56,Lx = 100 - fw,Rx = 100 + fw;
  const hc0 = PX_HCOL[P.hcol] || PX_HCOL[0],grey = age >= 36 ? .68 : age >= 33 ? .34 : 0,hc = grey ? pxMix(hc0, '#d2cdc5', grey) : hc0,H = P.hair,HS = SH_HAIR[H] || SH_HAIR[0],hl = pxMix(hc, '#ffffff', .2);
  const capD = pxMix(tm.c1, '#000000', .32),capL = pxMix(tm.c1, '#ffffff', .18),happy = mood === 'grin',ey = 113,ink = SD_INK,W = { stroke: ink, strokeWidth: 3.4, strokeLinejoin: 'round', strokeLinecap: 'round' };
  const er = 8.2,face = SH_FACE[P.face] || SH_FACE[0];
  return /*#__PURE__*/React.createElement("g", { strokeLinejoin: "round", strokeLinecap: "round" },

  cap && P.hair === 2 && /*#__PURE__*/React.createElement("path", { d: `M${Lx - 6},86 L${Lx - 10},150 Q${Lx + 6},166 ${Lx + 22},156 L${Rx - 22},156 Q${Rx - 6},166 ${Rx + 10},150 L${Rx + 6},86 Z`, fill: hc, stroke: ink, strokeWidth: "3" }),
  cap && P.hair === 3 && /*#__PURE__*/React.createElement("g", { fill: hc, stroke: ink, strokeWidth: "3" }, [[-6, 90], [-10, 106], [-8, 122], [-2, 136]].flatMap(([dx, y], i) => [/*#__PURE__*/React.createElement("circle", { key: 'l' + i, cx: Lx + dx, cy: y, r: "10" }), /*#__PURE__*/React.createElement("circle", { key: 'r' + i, cx: Rx - dx, cy: y, r: "10" })])),
  cap && H === 4 && /*#__PURE__*/React.createElement("g", { fill: hc, stroke: ink, strokeWidth: "2.6" }, [-8, -1, 6].flatMap((dx, i) => [/*#__PURE__*/React.createElement("rect", { key: 'l' + i, x: Lx + dx - 5, y: 84, width: "10", height: 70 - i * 6, rx: "5" }), /*#__PURE__*/React.createElement("rect", { key: 'r' + i, x: Rx - dx - 5, y: 84, width: "10", height: 70 - i * 6, rx: "5" })])),
  cap && H === 5 && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", { d: `M${Rx - 14},74 Q${Rx + 30},86 ${Rx + 20},150 Q${Rx + 12},160 ${Rx + 4},150 Q${Rx + 12},118 ${Rx - 6},96 Z`, fill: hc, stroke: ink, strokeWidth: "3" }), /*#__PURE__*/React.createElement("rect", { x: Rx + 2, y: 84, width: "12", height: "9", rx: "3", fill: tm.c2 || '#c8102e', stroke: ink, strokeWidth: "2.2", transform: `rotate(28 ${Rx + 8} 88)` })), /*#__PURE__*/
  React.createElement("g", { transform: "translate(0 7)" },

  !cap && HS.back && /*#__PURE__*/React.createElement("path", _extends({ d: HS.back, fill: hc }, W)),
  !cap && HS.locks && /*#__PURE__*/React.createElement("g", { fill: "none" }, HS.locks.map((q, i) => /*#__PURE__*/React.createElement("g", { key: i }, /*#__PURE__*/React.createElement("path", { d: `M${q[0]} ${q[1]} Q${q[2]} ${q[3]} ${q[4]} ${q[5]}`, stroke: ink, strokeWidth: "10" }), /*#__PURE__*/React.createElement("path", { d: `M${q[0]} ${q[1]} Q${q[2]} ${q[3]} ${q[4]} ${q[5]}`, stroke: hc, strokeWidth: "5.6" })))),
  !cap && HS.tail && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", _extends({ d: "M136 58 C176 64 174 122 160 152 Q153 148 153 138 C160 112 156 88 134 72Z", fill: hc }, W)), /*#__PURE__*/React.createElement("rect", _extends({ x: "134", y: "58", width: "13", height: "10", rx: "4", fill: tm.c2 || '#c8102e' }, W, { strokeWidth: "2.4", transform: "rotate(20 140 63)" }))), /*#__PURE__*/

  React.createElement("g", W, /*#__PURE__*/React.createElement("path", { d: "M51 112 C38 107 38 130 53 132", fill: sk }), /*#__PURE__*/React.createElement("path", { d: "M149 112 C162 107 162 130 147 132", fill: sk }), /*#__PURE__*/React.createElement("path", { d: face, fill: sk })), /*#__PURE__*/
  React.createElement("path", { d: "M153 102 C151 130 130 148 104 149 C126 140 142 124 145 102Z", fill: sh })
  ),

  P.beard === 1 && /*#__PURE__*/React.createElement("path", { d: `M${Lx + 10},122 Q${Lx + 16},156 100,157 Q${Rx - 16},156 ${Rx - 10},122 Q${Rx - 20},140 112,141 Q100,136 88,141 Q${Lx + 20},140 ${Lx + 10},122 Z`, fill: hc, opacity: ".26" }),
  P.beard === 2 && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", { d: `M${Lx + 6},116 Q${Lx + 8},162 100,170 Q${Rx - 8},162 ${Rx - 6},116 Q${Rx - 16},138 114,140 Q100,133 86,140 Q${Lx + 16},138 ${Lx + 6},116 Z`, fill: hc, stroke: ink, strokeWidth: "2.6" })), /*#__PURE__*/
  React.createElement("g", { transform: "translate(0 7)" }, /*#__PURE__*/

  React.createElement("ellipse", { cx: "68", cy: "121", rx: "10", ry: "6", fill: "#ff8f9a", opacity: happy ? .3 : .22 }), /*#__PURE__*/React.createElement("ellipse", { cx: "132", cy: "121", rx: "10", ry: "6", fill: "#ff8f9a", opacity: happy ? .3 : .22 }), /*#__PURE__*/
  React.createElement("g", { stroke: pxMix(hc, ink, .35), strokeLinecap: "round", fill: "none", strokeWidth: "3.8" }, /*#__PURE__*/React.createElement("path", { d: "M62 87 Q74 81 86 86" }), /*#__PURE__*/React.createElement("path", { d: "M114 86 Q126 81 138 87" })),
  [75, 125].map((x) => /*#__PURE__*/React.createElement("g", { key: x }, /*#__PURE__*/React.createElement("path", { d: `M${x - er} ${ey - 7} C${x - er} ${ey - 7 - er * 1.4} ${x + er} ${ey - 7 - er * 1.4} ${x + er} ${ey - 7} C${x + er} ${ey - 7 + er * 1.35} ${x - er} ${ey - 7 + er * 1.35} ${x - er} ${ey - 7}Z`, fill: "#2e1b13", stroke: ink, strokeWidth: "2.2" }), /*#__PURE__*/
  React.createElement("path", { d: `M${x - er * .68} ${ey - 2.5} C${x - er * .4} ${ey + 2.5} ${x + er * .4} ${ey + 2.5} ${x + er * .68} ${ey - 2.5} C${x + er * .4} ${ey - .3} ${x - er * .4} ${ey - .3} ${x - er * .68} ${ey - 2.5}Z`, fill: "#6b4a3a" }), /*#__PURE__*/
  React.createElement("circle", { cx: x - 2.8, cy: ey - 11.5, r: "3", fill: "#fff" }), /*#__PURE__*/React.createElement("circle", { cx: x + 3.2, cy: ey - 3.5, r: "1.4", fill: "#fff" }), /*#__PURE__*/
  React.createElement("path", { d: `M${x - er - 1.8} ${ey - 15.5} Q${x} ${ey - 22.5} ${x + er + 1.8} ${ey - 15.5}`, fill: "none", stroke: ink, strokeWidth: "3.2", strokeLinecap: "round" }))), /*#__PURE__*/
  React.createElement("path", { d: "M100 115.5 Q102.5 119 99 120.5", fill: "none", stroke: sh, strokeWidth: "2.8", strokeLinecap: "round" }), /*#__PURE__*/
  React.createElement("path", { d: happy ? 'M89 128 Q100 136 111 128' : 'M92 129 Q100 133.5 108 129', fill: "none", stroke: ink, strokeWidth: "3.2", strokeLinecap: "round" })
  ),

  P.glasses === 1 && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", { d: `M${Lx + 6},${101} Q100,${95} ${Rx - 6},${101} L${Rx - 8},${121} Q${Rx - 22},${127} 104,${119} Q100,${115} 96,${119} Q${Lx + 22},${127} ${Lx + 8},${121} Z`, fill: "#2f6aa8", opacity: ".82", stroke: ink, strokeWidth: "3" }), /*#__PURE__*/React.createElement("path", { d: `M${Lx + 16},105 Q${Lx + 30},101 ${Lx + 40},104`, stroke: "#ffffff", strokeWidth: "2.4", fill: "none", opacity: ".7" })),
  P.glasses === 2 && /*#__PURE__*/React.createElement("g", { fill: "#ffffff", fillOpacity: ".16", stroke: "#2b1a10", strokeWidth: "3" }, [75, 125].map((x) => /*#__PURE__*/React.createElement("rect", { key: x, x: x - 14, y: 102, width: "28", height: "22", rx: "8" })), /*#__PURE__*/React.createElement("path", { d: "M89,110 Q100,106 111,110", fill: "none" }), /*#__PURE__*/React.createElement("path", { d: `M${Lx + 3},108 L61,108 M${Rx - 3},108 L139,108`, fill: "none", strokeWidth: "3.4" })),

  age >= 34 && /*#__PURE__*/React.createElement("g", { stroke: pxMix(sk, '#000000', .28), strokeWidth: "1.8", fill: "none", opacity: ".8" }, /*#__PURE__*/React.createElement("path", { d: "M78,134 q2,5 7,6" }), /*#__PURE__*/React.createElement("path", { d: "M122,134 q-2,5 -7,6" }), age >= 37 && /*#__PURE__*/React.createElement("path", { d: "M62,116 q-3,2 -6,0 M138,116 q3,2 6,0" })),

  !cap && /*#__PURE__*/React.createElement("g", { transform: "translate(0 7)" },
  HS.buzz && /*#__PURE__*/React.createElement("path", { d: "M47 100 C44 58 70 40 100 40 C130 40 156 58 153 100 Q150 86 144 80 Q100 70 56 80 Q50 86 47 100Z", fill: hc, opacity: ".32" }),
  HS.side && /*#__PURE__*/React.createElement("g", _extends({}, W, { strokeWidth: "2.4" }), /*#__PURE__*/React.createElement("path", { d: "M48 104 C44 82 48 70 56 62 L58 84 Q52 92 52 104Z", fill: HS.crest ? pxMix(hc, sk, .6) : hl }), /*#__PURE__*/React.createElement("path", { d: "M152 104 C156 82 152 70 144 62 L142 84 Q148 92 148 104Z", fill: HS.crest ? pxMix(hc, sk, .6) : hl })),
  HS.crest && /*#__PURE__*/React.createElement("path", { d: "M54 84 C50 50 74 40 100 40 C126 40 150 50 146 84 Q100 74 54 84Z", fill: hc, opacity: ".25" }),
  HS.front && /*#__PURE__*/React.createElement("path", _extends({ d: HS.front, fill: hc }, W)),
  HS.shade && /*#__PURE__*/React.createElement("path", { d: HS.shade, fill: hl }),
  HS.front && /*#__PURE__*/React.createElement("path", _extends({ d: HS.front, fill: "none" }, W)),
  HS.lines && /*#__PURE__*/React.createElement("g", { fill: "none", stroke: hl, strokeWidth: "2.2", strokeLinecap: "round", opacity: ".9" }, HS.lines.map((d) => /*#__PURE__*/React.createElement("path", { key: d, d: d }))),
  !HS.noShine && !HS.buzz && /*#__PURE__*/React.createElement("path", { d: H === 8 ? 'M78 42 Q96 34 116 38' : 'M78 46 Q96 38 116 42', fill: "none", stroke: "#fff", strokeOpacity: ".28", strokeWidth: "3.5", strokeLinecap: "round" })
  ),

  cap && (H === 0 || H === 8) && /*#__PURE__*/React.createElement("g", { fill: hc }, /*#__PURE__*/React.createElement("path", { d: `M${Lx + 2},88 L${Lx + 12},88 L${Lx + 10},104 L${Lx + 3},106 Z` }), /*#__PURE__*/React.createElement("path", { d: `M${Rx - 2},88 L${Rx - 12},88 L${Rx - 10},104 L${Rx - 3},106 Z` })),
  cap && H === 1 && /*#__PURE__*/React.createElement("g", { fill: hc }, /*#__PURE__*/React.createElement("path", { d: `M${Lx + 1},88 L${Lx + 15},88 L${Lx + 12},110 L${Lx + 3},112 Z` }), /*#__PURE__*/React.createElement("path", { d: `M${Rx - 1},88 L${Rx - 15},88 L${Rx - 12},110 L${Rx - 3},112 Z` })),
  cap && H === 2 && /*#__PURE__*/React.createElement("g", { fill: hc }, /*#__PURE__*/React.createElement("path", { d: `M${Lx + 1},88 L${Lx + 16},88 L${Lx + 12},120 L${Lx + 2},128 Z` }), /*#__PURE__*/React.createElement("path", { d: `M${Rx - 1},88 L${Rx - 16},88 L${Rx - 12},120 L${Rx - 2},128 Z` })),
  cap && H === 3 && /*#__PURE__*/React.createElement("g", { fill: hc }, /*#__PURE__*/React.createElement("circle", { cx: Lx + 9, cy: 96, r: "8" }), /*#__PURE__*/React.createElement("circle", { cx: Rx - 9, cy: 96, r: "8" })),
  cap && H === 4 && /*#__PURE__*/React.createElement("g", { fill: hc }, /*#__PURE__*/React.createElement("path", { d: `M${Lx + 1},88 L${Lx + 14},88 L${Lx + 11},116 L${Lx + 2},120 Z` }), /*#__PURE__*/React.createElement("path", { d: `M${Rx - 1},88 L${Rx - 14},88 L${Rx - 11},116 L${Rx - 2},120 Z` })),
  cap && H === 5 && /*#__PURE__*/React.createElement("g", { fill: hc }, /*#__PURE__*/React.createElement("path", { d: `M${Lx + 2},88 L${Lx + 12},88 L${Lx + 10},102 L${Lx + 3},104 Z` }), /*#__PURE__*/React.createElement("path", { d: `M${Rx - 2},88 L${Rx - 12},88 L${Rx - 10},102 L${Rx - 3},104 Z` })),
  cap && (H === 6 || H === 7) && /*#__PURE__*/React.createElement("g", { fill: hc, opacity: ".22" }, /*#__PURE__*/React.createElement("path", { d: `M${Lx + 2},88 L${Lx + 12},88 L${Lx + 10},102 L${Lx + 3},104 Z` }), /*#__PURE__*/React.createElement("path", { d: `M${Rx - 2},88 L${Rx - 12},88 L${Rx - 10},102 L${Rx - 3},104 Z` })),
  cap && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/
  React.createElement("path", { d: `M${Lx - 4},90 C${Lx - 6},26 ${Rx + 6},26 ${Rx + 4},90 Z`, fill: tm.c1, stroke: ink, strokeWidth: "3.2" }), /*#__PURE__*/
  React.createElement("path", { d: `M${Rx - 12},84 C${Rx - 10},56 ${Rx - 22},44 ${Rx - 36},40`, stroke: capD, strokeWidth: "5", fill: "none", opacity: ".6" }), /*#__PURE__*/
  React.createElement("path", { d: `M${Lx + 14},72 C${Lx + 12},56 ${Lx + 22},46 ${Lx + 36},42`, stroke: capL, strokeWidth: "5", fill: "none", opacity: ".55" }), /*#__PURE__*/
  React.createElement("circle", { cx: "100", cy: "35", r: "5", fill: tm.c1, stroke: ink, strokeWidth: "2.6" }),
  tm.ini && /*#__PURE__*/React.createElement("text", { x: "100", y: tm.ml ? tm.ini.length > 2 ? 76 : tm.ini.length > 1 ? 78 : 79 : 81, textAnchor: "middle", fontFamily: "Oswald,Impact,'Arial Black',sans-serif", fontWeight: "700", fontSize: tm.ml ? tm.ini.length > 2 ? 19 : tm.ini.length > 1 ? 25 : 30 : tm.ini.length > 2 ? 24 : tm.ini.length > 1 ? 31 : 38, textLength: tm.ini.length > 1 ? tm.ml ? tm.ini.length > 2 ? 38 : 34 : tm.ini.length > 2 ? 50 : 44 : undefined, lengthAdjust: "spacingAndGlyphs", fill: tm.ini2 || '#ffffff', stroke: tm.c2, strokeWidth: "2.2", paintOrder: "stroke" }, tm.ini), /*#__PURE__*/
  React.createElement("path", { d: `M${Lx - 12},88 Q100,74 ${Rx + 12},88 Q${Rx + 16},100 ${Rx - 2},100 Q100,90 ${Lx + 2},100 Q${Lx - 16},100 ${Lx - 12},88 Z`, fill: capD, stroke: ink, strokeWidth: "3.2" }), /*#__PURE__*/
  React.createElement("path", { d: `M${Lx - 4},88.5 Q100,77 ${Rx + 4},88.5`, stroke: capL, strokeWidth: "2", fill: "none", opacity: ".7" }))
  );}
// 모자를 벗은 정수리 머리 (헤어스타일별)
function sdWavy(cx, cy, rx, ry, a0, a1, n, k) {let d = '';const P = (t) => {const a = (a0 + (a1 - a0) * t) * Math.PI / 180;return [cx + rx * Math.cos(a), cy - ry * Math.sin(a)];};const p0 = P(0);d += `M${p0[0].toFixed(1)},${p0[1].toFixed(1)}`;for (let i = 1; i <= n; i++) {const m = P((i - .5) / n),e = P(i / n);d += ` Q${(cx + (m[0] - cx) * k).toFixed(1)},${(cy + (m[1] - cy) * k).toFixed(1)} ${e[0].toFixed(1)},${e[1].toFixed(1)}`;}return d;}
// 모자를 벗었을 때 뒷머리 (얼굴 뒤 · 어깨선을 따라 흐른다)
function SdHairBack({ H, hc, Lx, Rx }) {const st = { fill: hc, stroke: SD_INK, strokeWidth: 3, strokeLinejoin: 'round' };
  if (H === 2) return /*#__PURE__*/React.createElement("path", _extends({}, st, { d: `M${Lx},88 C${Lx - 8},124 ${Lx - 8},150 ${Lx + 2},164 Q${Lx + 10},160 ${Lx + 14},154 L${Rx - 14},154 Q${Rx - 10},160 ${Rx - 2},164 C${Rx + 8},150 ${Rx + 8},124 ${Rx},88 Z` }));
  if (H === 3) return /*#__PURE__*/React.createElement("path", _extends({}, st, { d: sdWavy(100, 100, Rx - 100 + 7, 46, -24, 204, 17, 1.08) + ` Q100,146 ${(100 + (Rx - 100 + 7) * Math.cos(-24 * Math.PI / 180)).toFixed(1)},${(100 + 46 * Math.sin(24 * Math.PI / 180)).toFixed(1)} Z` }));
  if (H === 4) return /*#__PURE__*/React.createElement("g", { strokeLinecap: "round", fill: "none" }, [[Lx + 2, 90, Lx - 5, 124, Lx, 156], [Lx + 10, 84, Lx + 2, 120, Lx + 7, 160], [Rx - 2, 90, Rx + 5, 124, Rx, 156], [Rx - 10, 84, Rx - 2, 120, Rx - 7, 160]].map((q, i) => /*#__PURE__*/React.createElement("g", { key: i }, /*#__PURE__*/React.createElement("path", { d: `M${q[0]},${q[1]} Q${q[2]},${q[3]} ${q[4]},${q[5]}`, stroke: SD_INK, strokeWidth: "10" }), /*#__PURE__*/React.createElement("path", { d: `M${q[0]},${q[1]} Q${q[2]},${q[3]} ${q[4]},${q[5]}`, stroke: hc, strokeWidth: "5.6" }))));
  if (H === 5) return /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", _extends({}, st, { d: `M${Rx - 10},78 C${Rx + 20},80 ${Rx + 20},124 ${Rx + 8},156 Q${Rx + 3},150 ${Rx + 4},140 C${Rx + 8},116 ${Rx + 2},98 ${Rx - 14},90 Z` })), /*#__PURE__*/React.createElement("path", { d: `M${Rx + 10},98 Q${Rx + 18},120 ${Rx + 12},146`, stroke: pxMix(hc, '#ffffff', .3), strokeWidth: "2.6", fill: "none", strokeLinecap: "round", opacity: ".7" }), /*#__PURE__*/React.createElement("rect", { x: Rx - 2, y: 78, width: "13", height: "10", rx: "4", fill: "#c8102e", stroke: SD_INK, strokeWidth: "2.6", transform: `rotate(20 ${Rx + 4} 83)` }));
  return null;}
// 모자를 벗은 정수리 · 앞머리 (헤어스타일별 · 머리통에 밀착, 앞머리 끝은 곡선으로 갈라진다)
function SdCrown({ H, hc, Lx, Rx }) {const st = { fill: hc, stroke: SD_INK, strokeWidth: 3, strokeLinejoin: 'round' },hi = pxMix(hc, '#ffffff', .28);
  const top = (v) => `M${Lx - 1},110 C${Lx - 4},${v} ${Rx + 4},${v} ${Rx + 1},110`;
  const bangs = `Q${Rx - 2},102 ${Rx - 6},92 Q${Rx - 13},100 ${Rx - 20},89 Q${Rx - 29},101 ${Rx - 38},88 Q${100 + 6},101 100,88 Q${100 - 6},101 ${Lx + 38},88 Q${Lx + 29},101 ${Lx + 20},89 Q${Lx + 13},100 ${Lx + 6},92 Q${Lx + 2},102 ${Lx - 1},110 Z`;
  const shine = /*#__PURE__*/React.createElement("path", { d: `M${Lx + 26},76 Q100,64 ${Rx - 32},72`, stroke: hi, strokeWidth: "4", fill: "none", strokeLinecap: "round", opacity: ".55" });
  const short = `M${Lx},96 C${Lx - 3},42 ${Rx + 3},42 ${Rx},96 L${Rx - 7},94 Q${Rx - 12},84 ${Rx - 22},86 Q100,80 ${Lx + 22},86 Q${Lx + 12},84 ${Lx + 7},94 Z`;
  if (H === 7) return /*#__PURE__*/React.createElement("path", { d: short, fill: hc, opacity: ".24" });
  if (H === 6) return /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", { d: short, fill: hc, opacity: ".2" }), /*#__PURE__*/React.createElement("path", { d: "M88,90 Q84,46 100,22 Q116,46 112,90 Q100,84 88,90 Z", fill: hc, stroke: SD_INK, strokeWidth: "3" }));
  if (H === 0) return /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", _extends({}, st, { d: top(50) + ' ' + bangs })), shine);
  if (H === 1) return /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", _extends({}, st, { d: `${top(46)} Q${Rx - 2},102 ${Rx - 6},90 Q${Rx - 20},84 ${Rx - 32},92 Q${Rx - 46},80 ${Lx + 44},90 Q${Lx + 30},84 ${Lx + 16},104 Q${Lx + 14},94 ${Lx + 6},94 Q${Lx + 2},104 ${Lx - 1},110 Z` })), /*#__PURE__*/React.createElement("path", { d: `M${Rx - 30},68 Q${Lx + 50},68 ${Lx + 24},92`, stroke: pxMix(hc, SD_INK, .4), strokeWidth: "2.4", fill: "none", strokeLinecap: "round" }), shine);
  if (H === 2) return /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", _extends({}, st, { d: top(46) + ' ' + bangs })), /*#__PURE__*/React.createElement("path", _extends({}, st, { d: `M${Lx + 3},94 Q${Lx - 3},124 ${Lx + 5},146 Q${Lx + 10},132 ${Lx + 10},104 Z` })), /*#__PURE__*/React.createElement("path", _extends({}, st, { d: `M${Rx - 3},94 Q${Rx + 3},124 ${Rx - 5},146 Q${Rx - 10},132 ${Rx - 10},104 Z` })), shine);
  if (H === 3) return /*#__PURE__*/React.createElement("path", _extends({}, st, { d: sdWavy(100, 100, Rx - 100 + 5, 44, -12, 192, 16, 1.08) + ` Q${Lx + 6},104 ${Lx + 12},96 Q${Lx + 22},104 ${Lx + 30},92 Q${Lx + 40},102 ${Lx + 48},92 Q100,102 ${Rx - 48},92 Q${Rx - 40},102 ${Rx - 30},92 Q${Rx - 22},104 ${Rx - 12},96 Q${Rx - 6},104 ${(100 + (Rx - 100 + 5) * Math.cos(-12 * Math.PI / 180)).toFixed(1)},${(100 + 44 * Math.sin(12 * Math.PI / 180)).toFixed(1)} Z` }));
  if (H === 4) return /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", _extends({}, st, { d: top(48) + ' ' + bangs })), /*#__PURE__*/React.createElement("g", { stroke: pxMix(hc, SD_INK, .45), strokeWidth: "2.6", fill: "none", strokeLinecap: "round" }, [-30, -15, 0, 15, 30].map((dx) => /*#__PURE__*/React.createElement("path", { key: dx, d: `M${100 + dx},${70 + Math.abs(dx) / 3} Q${100 + dx * 1.12},80 ${100 + dx * 1.2},90` }))));
  if (H === 5) return /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", _extends({}, st, { d: `${top(48)} Q${Rx - 2},100 ${Rx - 8},90 Q${Rx - 24},84 ${Rx - 34},90 Q100,82 ${Lx + 34},90 Q${Lx + 24},86 ${Lx + 12},94 Q${Lx + 4},100 ${Lx - 3},112 Z` })), shine);
  return /*#__PURE__*/React.createElement("path", _extends({}, st, { d: top(48) + ' ' + bangs }));}
// ===== 확정 그림체: 증명사진 몸통 · 전신 몸통 · 상 아이템 12종 =====
const AI_L = '#3d251e',AI_G = '#f6cf4a',AI_GD = '#d49a22',AI_GL = '#fff3b0',AI_SV = '#e3e8ee',AI_SVD = '#a7b1bd';
const AI_W = `stroke="${AI_L}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const aiBase = (t, w = 56) => `<g ${AI_W}><rect x="${50 - w / 2 - 4}" y="100" width="${w + 8}" height="16" rx="3" fill="#7a4e2c"/><path d="M${50 - w / 2} 104 L${50 + w / 2} 104" stroke="#a8724a" stroke-width="2"/><rect x="${50 - w / 2 + 6}" y="91" width="${w - 12}" height="10" rx="2" fill="#5a3a22"/></g>${t ? `<rect x="${50 - Math.max(14, t.length * 2.3 + 3)}" y="104.5" width="${Math.max(28, t.length * 4.6 + 6)}" height="8" rx="1.5" fill="${AI_GL}" stroke="${AI_L}" stroke-width="1.6"/><text x="50" y="111" font-family="Oswald,Impact,sans-serif" font-weight="700" font-size="6" fill="${AI_L}" text-anchor="middle">${t}</text>` : ''}`;
const aiHandle = (d, c = AI_G) => `<path d="${d}" fill="none" stroke="${AI_L}" stroke-width="8" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="3.6" stroke-linecap="round"/>`;
const aiStar = (x, y, r, f) => {let p = '';for (let k = 0; k < 10; k++) {const a = -Math.PI / 2 + k * Math.PI / 5,rr = k % 2 ? r * .45 : r;p += (k ? 'L' : 'M') + (x + rr * Math.cos(a)).toFixed(1) + ' ' + (y + rr * Math.sin(a)).toFixed(1);}return `<path d="${p}Z" fill="${f}" ${AI_W} stroke-width="2"/>`;};
const aiGlove = (m) => `<g transform="${m ? 'translate(100 0) scale(-1 1)' : ''}"><g ${AI_W}><path d="M30 90 C20 70 16 50 20 34 C22 25 31 25 33 33 L36 48 L37 21 C38 12 47 12 48 21 L50 46 L52 16 C53 7 62 7 63 16 L64 46 L67 25 C68 16 77 17 77 26 L75 56 L81 46 C87 37 96 43 92 52 L80 80 C76 90 66 96 52 96 C42 96 35 94 30 90Z" fill="${AI_G}"/><path d="M75 56 C78 64 78 72 74 80 C72 70 70 62 75 56Z" fill="${AI_GD}" stroke-width="2"/><path d="M36 48 L37 60 M50 46 L50 60 M64 46 L63 60" fill="none" stroke-width="2"/><path d="M30 70 Q52 78 72 68" fill="none" stroke="${AI_GD}" stroke-width="2.4" stroke-dasharray="3 3"/></g><path d="M40 24 L40 40 M54 18 L54 36" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".75"/></g>`;
const aiBall = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fbf7ee"/><path d="M${x - r * .7} ${y - r * .6} Q${x - r * .2} ${y} ${x - r * .7} ${y + r * .6} M${x + r * .7} ${y - r * .6} Q${x + r * .2} ${y} ${x + r * .7} ${y + r * .6}" fill="none" stroke="#d8343f" stroke-width="2" stroke-dasharray="2.6 2"/>`;
const aiMedal = (c, cd) => `<g ${AI_W}><path d="M34 6 L50 52 L66 6" fill="none" stroke="${AI_L}" stroke-width="12"/><path d="M34 6 L50 52 L66 6" fill="none" stroke="#2a5bd7" stroke-width="7"/><path d="M34 6 L50 52 L66 6" fill="none" stroke="#d8343f" stroke-width="2.4"/><circle cx="50" cy="76" r="30" fill="${c}"/><circle cx="50" cy="76" r="21" fill="none" stroke="${cd}" stroke-width="3"/></g>${aiStar(50, 76, 12, cd)}<path d="M30 66 Q34 54 46 50" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>`;
const AI_ITEM = {
  mvp: () => `${aiBase('MVP')}${aiHandle('M28 34 C12 34 12 56 32 60')}${aiHandle('M72 34 C88 34 88 56 68 60')}<g ${AI_W}><path d="M26 28 L74 28 C74 56 64 70 50 72 C36 70 26 56 26 28Z" fill="${AI_G}"/><path d="M74 28 C74 56 64 70 50 72 C60 64 66 50 66 28Z" fill="${AI_GD}" stroke="none"/><path d="M26 28 L74 28 C74 56 64 70 50 72 C36 70 26 56 26 28Z" fill="none"/><ellipse cx="50" cy="28" rx="24" ry="5" fill="${AI_GL}"/><path d="M45 72 L55 72 L57 84 L43 84Z" fill="${AI_GD}"/><rect x="36" y="84" width="28" height="7" rx="2" fill="${AI_G}"/></g>${aiStar(50, 48, 11, AI_GL)}<path d="M32 36 Q33 50 40 60" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`,
  champ: () => `${aiBase('CHAMP', 64)}${aiHandle('M22 22 C2 20 4 54 30 54')}${aiHandle('M78 22 C98 20 96 54 70 54')}<g ${AI_W}><path d="M20 14 L80 14 C80 50 66 66 50 68 C34 66 20 50 20 14Z" fill="${AI_G}"/><path d="M80 14 C80 50 66 66 50 68 C62 58 70 42 70 14Z" fill="${AI_GD}" stroke="none"/><path d="M20 14 L80 14 C80 50 66 66 50 68 C34 66 20 50 20 14Z" fill="none"/><ellipse cx="50" cy="14" rx="30" ry="6" fill="${AI_GL}"/><path d="M44 68 L56 68 L58 78 L42 78Z" fill="${AI_GD}"/><rect x="32" y="78" width="36" height="13" rx="3" fill="${AI_G}"/><path d="M24 30 L76 30" stroke="#d8343f" stroke-width="5"/><path d="M24 30 L76 30" fill="none"/></g>${aiStar(50, 46, 10, AI_GL)}<path d="M27 20 Q28 40 36 52" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`,
  ggR: () => `${aiBase('G.GLOVE')}<rect x="42" y="80" width="16" height="13" rx="2" fill="${AI_GD}" ${AI_W}/><g transform="translate(4 0) scale(.92)">${aiGlove(0)}</g>`,
  ggL: () => `${aiBase('G.GLOVE')}<rect x="42" y="80" width="16" height="13" rx="2" fill="${AI_GD}" ${AI_W}/><g transform="translate(4 0) scale(.92)">${aiGlove(1)}</g>`,
  roy: () => `${aiBase('ROOKIE')}<g ${AI_W}><path d="M40 92 L43 84 L57 84 L60 92Z" fill="${AI_SVD}"/><path d="M44 84 L46.5 40 L53.5 40 L56 84Z" fill="${AI_SV}"/><path d="M53.5 40 L56 84 L51.5 84 L50.5 40Z" fill="${AI_SVD}" stroke="none"/><path d="M44 84 L46.5 40 L53.5 40 L56 84Z" fill="none"/><path d="M38 34 L62 34 Q60 42 50 42 Q40 42 38 34Z" fill="${AI_SV}"/><ellipse cx="50" cy="34" rx="12" ry="3" fill="${AI_SVD}"/>${aiBall(50, 22, 13)}</g><path d="M47.5 46 L46.5 80" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/><path d="M43 17 Q45 13 49 12" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  ss: () => {const P0 = [38, 88],U = [.4, -.917],N = [.917, .4],Ln = 84,hw = (t) => t < .38 ? 2.6 : t < .8 ? 2.6 + (t - .38) / .42 * 5.4 : 8,at = (t, s) => [P0[0] + U[0] * Ln * t + s * N[0] * hw(t), P0[1] + U[1] * Ln * t + s * N[1] * hw(t)],f = (q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1);
    const a = [],b = [];for (let k = 0; k <= 20; k++) {a.push(f(at(k / 20, 1)));b.unshift(f(at(k / 20, -1)));}const tip = [P0[0] + U[0] * (Ln + 9), P0[1] + U[1] * (Ln + 9)];
    return `${aiBase('SLUGGER', 60)}<g ${AI_W}><path d="M${a.join(' L')} Q${f(tip)} ${b[0]} L${b.join(' L')}Z" fill="${AI_SV}"/><ellipse cx="${P0[0] - U[0] * 2}" cy="${P0[1] - U[1] * 2}" rx="7" ry="4.5" transform="rotate(-66 ${P0[0] - U[0] * 2} ${P0[1] - U[1] * 2})" fill="${AI_SVD}"/></g><path d="M${f(at(.71, .4))} L${f(at(.95, .5))}" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`;},
  cy: () => {let lv = '';for (let k = 0; k < 6; k++) {const a = (165 + k * 19) * Math.PI / 180,x = 50 + 19 * Math.cos(a),y = 44 - 19 * Math.sin(a);lv += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="5" ry="2.6" transform="rotate(${k * 19 + 75} ${x.toFixed(1)} ${y.toFixed(1)})" fill="#7fb24a"/><ellipse cx="${(100 - x).toFixed(1)}" cy="${y.toFixed(1)}" rx="5" ry="2.6" transform="rotate(${-(k * 19 + 75)} ${(100 - x).toFixed(1)} ${y.toFixed(1)})" fill="#7fb24a"/>`;}
    return `${aiBase('CY YOUNG', 60)}<g ${AI_W}><path d="M18 8 L82 8 L82 50 C82 74 66 86 50 94 C34 86 18 74 18 50Z" fill="#c98a4a"/><path d="M26 15 L74 15 L74 50 C74 69 62 79 50 86 C38 79 26 69 26 50Z" fill="${AI_G}"/><path d="M74 15 L74 50 C74 69 62 79 50 86 C58 76 64 64 64 50 L64 15Z" fill="${AI_GD}" stroke="none"/><path d="M26 15 L74 15 L74 50 C74 69 62 79 50 86 C38 79 26 69 26 50Z" fill="none"/><g stroke-width="1.4">${lv}</g>${aiBall(50, 44, 13)}</g><path d="M30 20 L30 48" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".6"/>`;},
  plaque: () => `<g ${AI_W}><path d="M18 10 L82 10 L82 96 Q50 116 18 96Z" fill="#8a5a34"/><path d="M28 20 L72 20 L72 88 Q50 102 28 88Z" fill="${AI_G}"/><path d="M72 20 L72 88 Q66 92 62 94 L62 20Z" fill="${AI_GD}" stroke="none"/><path d="M28 20 L72 20 L72 88 Q50 102 28 88Z" fill="none"/>${aiBall(50, 46, 13)}<rect x="34" y="66" width="32" height="12" rx="2" fill="${AI_GL}"/></g><text x="50" y="75" font-family="Oswald,Impact,sans-serif" font-weight="700" font-size="7" fill="${AI_L}" text-anchor="middle">BEST 9</text><path d="M24 16 L24 60" stroke="#c08850" stroke-width="2.4" stroke-linecap="round"/>`,
  ring: () => `<g ${AI_W}><ellipse cx="50" cy="76" rx="30" ry="26" fill="none" stroke="${AI_L}" stroke-width="15"/><ellipse cx="50" cy="76" rx="30" ry="26" fill="none" stroke="${AI_G}" stroke-width="9"/><path d="M24 40 L76 40 L72 66 L28 66Z" fill="${AI_G}"/><path d="M76 40 L72 66 L62 66 L66 40Z" fill="${AI_GD}" stroke="none"/><path d="M24 40 L76 40 L72 66 L28 66Z" fill="none"/><path d="M38 44 L62 44 L58 62 L42 62Z" fill="#2a5bd7"/></g>${aiStar(50, 53, 7, AI_GL)}`,
  gold: () => aiMedal('#f6cf4a', '#c28a1c'), silver: () => aiMedal('#e3e8ee', '#8e989f'), bronze: () => aiMedal('#e0a06a', '#8f5428') };
// 20261202m: 정규리그 MVP는 신인왕과 같은 '봉 + 야구공' 계열 (금색 · 월계수 + 별) · 우승 트로피(CHAMP 컵) 은색
const aiLaurel = (cx, cy, r, f = '#7fb24a', from = 200, n = 7, step = 20) => {let lv = '';for (let k = 0; k < n; k++) {const a = (from + k * step) * Math.PI / 180,x = cx + r * Math.cos(a),y = cy - r * Math.sin(a),x2 = 2 * cx - x;lv += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="6" ry="3" transform="rotate(${(-(from + k * step) + 90).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${f}"/><ellipse cx="${x2.toFixed(1)}" cy="${y.toFixed(1)}" rx="6" ry="3" transform="rotate(${((from + k * step) - 90).toFixed(0)} ${x2.toFixed(1)} ${y.toFixed(1)})" fill="${f}"/>`;}return `<g ${AI_W} stroke-width="1.4">${lv}</g>`;};
const AI_NEW = {
  mvpPole: () => `${aiBase('MVP', 60)}<g ${AI_W}><path d="M34 92 L38 82 L62 82 L66 92Z" fill="${AI_GD}"/><path d="M40 82 L42 76 L58 76 L60 82Z" fill="${AI_G}"/><path d="M43 76 L46 44 L54 44 L57 76Z" fill="${AI_G}"/><path d="M54 44 L57 76 L51.5 76 L50.5 44Z" fill="${AI_GD}" stroke="none"/><path d="M43 76 L46 44 L54 44 L57 76Z" fill="none"/><rect x="42" y="58" width="16" height="5" rx="1.5" fill="${AI_GD}"/><path d="M34 40 L66 40 Q63 49 50 49 Q37 49 34 40Z" fill="${AI_G}"/><ellipse cx="50" cy="40" rx="16" ry="3.6" fill="${AI_GD}"/></g>${aiLaurel(50, 27, 20, AI_G, 262, 7, -17)}<g ${AI_W}>${aiBall(50, 25, 15)}</g>${aiStar(50, 3, 7, AI_GL)}<path d="M47.5 50 L46.5 72" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/><path d="M42 19 Q44 14 49 13" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
};
const aiChampSilver = () => AI_ITEM.champGold().split(AI_GL).join('#ffffff').split(AI_GD).join(AI_SVD).split(AI_G).join(AI_SV);
Object.assign(AI_ITEM, { mvpPole: AI_NEW.mvpPole, champGold: AI_ITEM.champ, champ: aiChampSilver });
// 게임의 상 키 → 새 아이템 (우투수: 왼손 글러브, 좌투수: 오른손 글러브) · 정규리그 MVP(mvp·mlbmvp·npbmvp)는 봉 트로피, 한국시리즈 MVP 등은 컵
const aiKey = (k, lefty) => {const t = TRO_KIND(k);return t === 'glove' ? lefty ? 'ggR' : 'ggL' : t === 'bat' ? 'ss' : t === 'crystal' ? 'roy' : t === 'cy' ? 'cy' : t === 'plaque' ? 'plaque' : k === 'mvp' || k === 'mlbmvp' || k === 'npbmvp' ? 'mvpPole' : 'mvp';};
const AwardItemG = ({ k, lefty, x = 0, y = 0, s = 1 }) => /*#__PURE__*/React.createElement("g", { transform: `translate(${x} ${y}) scale(${s})`, dangerouslySetInnerHTML: { __html: (AI_ITEM[aiKey(k, lefty)] || AI_ITEM.mvp)() } });
function AwardItem({ k, lefty, item }) {return /*#__PURE__*/React.createElement("svg", { viewBox: "-8 -4 116 126", width: "100%", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("g", { dangerouslySetInnerHTML: { __html: (AI_ITEM[item || aiKey(k, lefty)] || AI_ITEM.mvp)() } }));}
// 증명사진 몸통 (흰 유니폼 + 구단 색 래글런 소매 + 등번호)
function SdBustBody({ P, tm, no }) {const S = PX_SKIN[P.skin] || PX_SKIN[1],sk = S[0],c = tm.c1,W = { stroke: SD_INK, strokeWidth: 3.4, strokeLinejoin: 'round', strokeLinecap: 'round' },k = (SD_HW[P.build] || 41) / 41;
  return /*#__PURE__*/React.createElement("g", { transform: `translate(100 105) scale(${(.8333 * k).toFixed(3)} .8333) translate(-100 -101)` }, /*#__PURE__*/
  React.createElement("g", W, /*#__PURE__*/React.createElement("path", { d: "M85 140 L85 172 Q100 178 115 172 L115 140Z", fill: sk, strokeWidth: 3.4 / k }), /*#__PURE__*/React.createElement("path", { d: "M85 148 Q100 172 115 148 L115 158 Q100 180 85 158Z", fill: S[1], stroke: "none" }), /*#__PURE__*/
  React.createElement("g", { transform: "translate(0 13)" }, /*#__PURE__*/React.createElement("path", { d: "M4 330 L4 240 C4 196 30 166 78 156 Q100 166 122 156 C170 166 196 196 196 240 L196 330Z", fill: "#f6f8fc" }), /*#__PURE__*/
  React.createElement("path", { d: "M4 330 L4 240 C4 196 30 166 70 158 C52 176 44 206 46 240 L46 330Z", fill: c }), /*#__PURE__*/React.createElement("path", { d: "M196 330 L196 240 C196 196 170 166 130 158 C148 176 156 206 154 240 L154 330Z", fill: c }), /*#__PURE__*/
  React.createElement("path", { d: "M78 156 Q100 168 122 156 L124 164 Q100 176 76 164Z", fill: c }), /*#__PURE__*/React.createElement("path", { d: "M100 170 L100 330", fill: "none", stroke: c, strokeWidth: "3" }),
  no != null && no !== '' && /*#__PURE__*/React.createElement("text", { x: "128", y: "216", fontFamily: "Oswald,Impact,'Arial Black',sans-serif", fontWeight: "700", fontSize: "26", fill: c, stroke: "none", textAnchor: "middle" }, no))));}
// 전신 몸통 (약 2.8등신, 반팔 소매 끝단 아래로 팔이 나온다). 좌표: 머리를 0.8배로 줄여 올린 전신 기준
function sdFullArms(pose, hold) {
  if (pose === 'trophy' || pose === 'glove') return [[78, 174], [122, 174]];
  if (pose === 'hold' && hold) return hold.map((h) => [h[0], h[1] + 6]);
  return [[52, 184], [148, 184]];}
function SdFullFigure({ look, tm, age, pose, mood, medal, hold, showHands = true, cap = true, award, lefty }) {const P = pxLook(look),S = PX_SKIN[P.skin] || PX_SKIN[1],sk = S[0],c = tm.c1,k = (SD_HW[P.build] || 41) / 41,X = (x) => 100 + (x - 100) * k,Xl = (x) => 100 + (x - 100) * Math.sqrt(k);
  const W = { stroke: SD_INK, strokeWidth: 2.8, strokeLinejoin: 'round', strokeLinecap: 'round' },PANTS = '#eef0f3',hands = sdFullArms(pose, hold),nm = tm.name || '';
  const arm = (s, h, i) => {const sx = X(100 + s * 44),d = `M${sx} 150 Q${sx + s * 8} ${Math.max(h[1] - 4, 162)} ${h[0]} ${h[1]}`;return /*#__PURE__*/React.createElement("g", { key: 'a' + i }, /*#__PURE__*/React.createElement("path", { d: d, fill: "none", stroke: SD_INK, strokeWidth: "18", strokeLinecap: "round" }), /*#__PURE__*/React.createElement("path", { d: d, fill: "none", stroke: sk, strokeWidth: "12.4", strokeLinecap: "round" }));};
  const front = pose === 'trophy' || pose === 'glove' || pose === 'hold' && !!hold && Math.abs(hold[0][0] - 100) < 30; // 꽃다발처럼 몸 앞 가운데서 들 때도 같은 팔 · 상을 들 때: 팔이 소매 끝에서 몸 옆으로 내려와 팔꿈치를 굽혀 가슴 앞에서 잡는다
  const armF = (s, h, i) => {const sx = X(100 + s * 38),ex = X(100 + s * 43),d = `M${sx} 150 Q${ex} 160 ${ex} 168 Q${ex} 176 ${h[0]} ${h[1]}`;return /*#__PURE__*/React.createElement("g", { key: 'f' + i }, /*#__PURE__*/React.createElement("path", { d: d, fill: "none", stroke: SD_INK, strokeWidth: "18", strokeLinecap: "round", strokeLinejoin: "round" }), /*#__PURE__*/React.createElement("path", { d: d, fill: "none", stroke: sk, strokeWidth: "12.4", strokeLinecap: "round", strokeLinejoin: "round" }));};
  const sleeve = (s) => {const x = (v) => X(100 + s * (v - 100));return /*#__PURE__*/React.createElement("g", { key: 's' + s }, /*#__PURE__*/React.createElement("path", _extends({ d: `M${x(86)} 123 C${x(72)} 125 ${x(62)} 130 ${x(58)} 138 L${x(48)} 158 Q${x(58)} 164 ${x(70)} 162 L${x(72)} 146 Z`, fill: c }, W)), /*#__PURE__*/React.createElement("path", { d: `M${x(49.5)} 155 Q${x(59)} 160.5 ${x(69.5)} 158.5`, fill: "none", stroke: tm.c2 || '#fff', strokeWidth: "2.2" }));};
  return /*#__PURE__*/React.createElement("g", { transform: "translate(0 -6)" }, /*#__PURE__*/
  React.createElement("g", W, /*#__PURE__*/
  React.createElement("path", { d: `M${Xl(68)} 262 C${Xl(62)} 262 ${Xl(58)} 268 ${Xl(60)} 273 Q${Xl(64)} 278 ${Xl(76)} 278 L97 278 Q99 270 96 262Z`, fill: "#232326" }), /*#__PURE__*/React.createElement("path", { d: `M${Xl(132)} 262 C${Xl(138)} 262 ${Xl(142)} 268 ${Xl(140)} 273 Q${Xl(136)} 278 ${Xl(124)} 278 L103 278 Q101 270 104 262Z`, fill: "#232326" }), /*#__PURE__*/
  React.createElement("path", { d: `M${Xl(68)} 242 L${Xl(68)} 264 L96 264 L96 242Z`, fill: c }), /*#__PURE__*/React.createElement("path", { d: `M${Xl(132)} 242 L${Xl(132)} 264 L104 264 L104 242Z`, fill: c }), /*#__PURE__*/
  React.createElement("path", { d: `M${X(64)} 188 L${Xl(66)} 246 L97 246 L99 208 L101 208 L103 246 L${Xl(134)} 246 L${X(136)} 188Z`, fill: PANTS }), /*#__PURE__*/
  React.createElement("path", { d: `M${Xl(70)} 194 L${Xl(70)} 244 M${Xl(130)} 194 L${Xl(130)} 244`, fill: "none", stroke: c, strokeWidth: "3" }), /*#__PURE__*/
  React.createElement("path", { d: "M91 108 L91 128 Q100 133 109 128 L109 108Z", fill: sk }), /*#__PURE__*/React.createElement("path", { d: "M91 116 Q100 132 109 116 L109 122 Q100 136 91 122Z", fill: S[1], stroke: "none" }),
  !front && hands.map((h, i) => arm(i ? 1 : -1, h, i)), /*#__PURE__*/
  React.createElement("path", { d: `M${X(64)} 190 C${X(61)} 172 ${X(62)} 150 ${X(66)} 138 C${X(72)} 128 ${X(80)} 124 88 123 Q100 131 112 123 C${X(120)} 124 ${X(128)} 128 ${X(134)} 138 C${X(138)} 150 ${X(139)} 172 ${X(136)} 190Z`, fill: "#f6f8fc" }), /*#__PURE__*/
  React.createElement("path", { d: "M88 123 Q100 133 112 123 L113 128 Q100 139 87 128Z", fill: c }), /*#__PURE__*/React.createElement("path", { d: "M100 136 L100 184", fill: "none", stroke: c, strokeWidth: "2.4" }),
  nm && /*#__PURE__*/React.createElement("text", { x: "100", y: "160", textAnchor: "middle", fontFamily: "Oswald,Impact,'Arial Black',sans-serif", fontWeight: "700", fontSize: "11", fill: c, stroke: "none", textLength: Math.min(48 * k, nm.length * 7), lengthAdjust: "spacingAndGlyphs" }, nm), /*#__PURE__*/
  React.createElement("rect", { x: X(62), y: "182", width: X(138) - X(62), height: "9", rx: "3.5", fill: "#2a2a33" }), /*#__PURE__*/React.createElement("rect", { x: "95", y: "182", width: "10", height: "9", fill: "#d9b44a", strokeWidth: "1.6" }),
  front && hands.map((h, i) => armF(i ? 1 : -1, h, i)),
  sleeve(-1), sleeve(1)
  ), /*#__PURE__*/
  React.createElement("g", { transform: "translate(100 111.6) scale(.8) translate(-100 -158)" }, /*#__PURE__*/React.createElement(SdHead, { P: P, tm: tm, age: age, mood: mood, cap: cap })),
  medal && SD_MEDAL[medal] && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", { d: "M90 126 L99 150 M110 126 L101 150", stroke: "#1f4fae", strokeWidth: "4", strokeLinecap: "round" }), /*#__PURE__*/React.createElement("circle", { cx: "100", cy: "158", r: "10", fill: SD_MEDAL[medal][0], stroke: SD_INK, strokeWidth: "2.6" }), /*#__PURE__*/React.createElement("circle", { cx: "100", cy: "158", r: "6", fill: "none", stroke: SD_MEDAL[medal][1], strokeWidth: "1.8" })),
  award && /*#__PURE__*/React.createElement(AwardItemG, { k: award, lefty: lefty, x: 66, y: 106, s: .68 }),
  showHands && hands.map((h, i) => sdHand(h[0], h[1], sk, 'h' + i, i === 1))
  );}
// 포즈별 팔 · 손 위치
function sdArms(pose, P, hold) {const hw = SD_HW[P.build] || 37,L = 100 - hw,R = 100 + hw;
  if (pose === 'medal') return [{ h: [86, 206], c: [L - 6, 196] }, { h: [114, 206], c: [R + 6, 196] }];
  if (pose === 'trophy' || pose === 'glove') return [{ h: [75, 222], c: [L - 10, 206] }, { h: [125, 222], c: [R + 10, 206] }]; // 가슴 앞에서 양손으로 받침대를 잡는다
  if (pose === 'hold' && hold) return [{ h: hold[0], c: [L - 8, hold[0][1] + 8] }, { h: hold[1], c: [R + 8, hold[1][1] + 8] }];
  return [{ h: [L - 8, 204], c: [L - 10, 184] }, { h: [R + 8, 204], c: [R + 10, 184] }];}
function SdFigure({ look, tm, age, pose, mood, medal, no, hold, showHands = true, cap = true, frame, award, lefty }) {const P = pxLook(look);
  if (frame === 'bust') return /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement(SdBustBody, { P: P, tm: tm, no: no }), /*#__PURE__*/React.createElement(SdHead, { P: P, tm: tm, age: age, mood: mood, cap: cap }));
  if (frame !== 'old') return /*#__PURE__*/React.createElement(SdFullFigure, { look: look, tm: tm, age: age, pose: pose, mood: mood, medal: pose === 'medal' ? medal : null, hold: hold, showHands: showHands, cap: cap, award: award, lefty: lefty });
  return /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement(SdBody, { P: P, tm: tm, no: no, arms: sdArms(pose, P, hold), showHands: showHands, medal: pose === 'medal' ? medal : null }), /*#__PURE__*/React.createElement(SdHead, { P: P, tm: tm, age: age, mood: mood, cap: cap }));}
const sdHands = (look, pose, hold) => {const P = pxLook(look),sk = (PX_SKIN[P.skin] || PX_SKIN[1])[0];return /*#__PURE__*/React.createElement("g", { transform: "translate(0 -6)" }, sdFullArms(pose, hold).map((h, i) => sdHand(h[0], h[1], sk, 'H' + i, i === 1)));};
// 증명사진 (반신)
function PixelBust({ look, tid, c1, c2, age = 22, size = 96, round = false, bg = true, className = '', no, cap = true }) {const tm = pxTeam(tid, c1, c2);
  return /*#__PURE__*/React.createElement("svg", { viewBox: "10 10 180 225", width: size, height: size * 1.25, className: className, "aria-hidden": "true", style: { display: 'block', borderRadius: round ? '50%' : Math.max(4, size / 12) } },
  bg && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("rect", { x: "10", y: "10", width: "180", height: "225", fill: "#d9e4ea" }), /*#__PURE__*/React.createElement("path", { d: "M10,200 L190,200 L190,235 L10,235 Z", fill: "#c9d6de" })), /*#__PURE__*/
  React.createElement(SdFigure, { look: look, tm: tm, age: age, pose: "bust", mood: "calm", no: no, cap: cap, frame: "bust" }));}
// 전신 (서 있는 모습)
function PixelFull({ look, tid, c1, c2, age = 22, pose = 'bust', medal, width = 160, mood = 'grin' }) {const tm = pxTeam(tid, c1, c2);
  return /*#__PURE__*/React.createElement("svg", { viewBox: "0 0 200 280", width: width, height: width * 1.4, "aria-hidden": "true", style: { display: 'block', overflow: 'visible' } }, /*#__PURE__*/React.createElement(SdFigure, { look: look, tm: tm, age: age, pose: pose, mood: mood, medal: medal }));}
// 스포트라이트 무대 · 시상대
function SdStage({ podium }) {const H = podium ? 320 : 300;
  return /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("rect", { x: "0", y: "0", width: "240", height: H, fill: "#0f2419" }), /*#__PURE__*/
  React.createElement("path", { d: "M96,0 L144,0 L232,282 L8,282 Z", fill: "#1b4430" }), /*#__PURE__*/React.createElement("path", { d: "M106,0 L134,0 L196,282 L44,282 Z", fill: "#245a3f" }), /*#__PURE__*/React.createElement("path", { d: "M113,0 L127,0 L160,200 L80,200 Z", fill: "#2f6e4e", opacity: ".7" }), /*#__PURE__*/
  React.createElement("rect", { x: "0", y: "282", width: "240", height: H - 282, fill: "#0a1610" }), /*#__PURE__*/React.createElement("ellipse", { cx: "120", cy: "284", rx: "86", ry: "11", fill: "#1f4a34" }),
  podium ? /*#__PURE__*/React.createElement("g", { fontFamily: "Oswald,Impact,sans-serif", fontWeight: "700", textAnchor: "middle" }, (() => {const blk = (x, y, w, n, c) => /*#__PURE__*/React.createElement("g", { key: n }, /*#__PURE__*/React.createElement("rect", { x: x, y: y, width: w, height: H - y, fill: c, stroke: SD_INK, strokeWidth: "3" }), /*#__PURE__*/React.createElement("rect", { x: x, y: y, width: w, height: "5", fill: "#dfe5ea" }), /*#__PURE__*/React.createElement("text", { x: x + w / 2, y: y + 30, fontSize: "22", fill: n === 1 ? '#f2c14e' : '#c9d1d6' }, n));
    return [blk(66, 276, 108, podium, '#1c2a42')];})()) : null,
  [[22, 40], [214, 62], [18, 170], [222, 190], [176, 22]].map(([x, y], i) => /*#__PURE__*/React.createElement("path", { key: i, d: `M${x},${y - 6} L${x + 1.6},${y - 1.6} L${x + 6},${y} L${x + 1.6},${y + 1.6} L${x},${y + 6} L${x - 1.6},${y + 1.6} L${x - 6},${y} L${x - 1.6},${y - 1.6} Z`, fill: i % 2 ? '#ffffff' : '#ffe9a8', opacity: ".85" }))
  );}
// 시상 단독샷: 무대 + 캐릭터 + (트로피) + 손
// k: 상 종류(TRO_KIND용) · pose: trophy | glove | medal
function PixelScene({ look, tid, c1, c2, age = 26, pose, medal, width = 300, k, lefty }) {const tm = pxTeam(tid, c1, c2),podium = pose === 'medal' ? medal === '은' ? 2 : medal === '동' ? 3 : 1 : 0;
  const H = podium ? 320 : 300,oy = podium ? 4 : 12,big = pose === 'trophy' || pose === 'glove',tk = k || (pose === "glove" ? "gg" : "mvp");
  return /*#__PURE__*/React.createElement("div", { className: "relative mx-auto", style: { width } }, /*#__PURE__*/
  React.createElement("svg", { viewBox: `0 0 240 ${H}`, width: width, height: width * H / 240, "aria-hidden": "true", style: { display: 'block', borderRadius: 16 } }, /*#__PURE__*/React.createElement(SdStage, { podium: podium }), /*#__PURE__*/React.createElement("g", { transform: `translate(20,${oy})` }, /*#__PURE__*/React.createElement(SdFigure, { look: look, tm: tm, age: age, pose: pose, mood: "grin", medal: medal, award: big ? tk : null, lefty: lefty }))), /*#__PURE__*/
  React.createElement("div", { className: "pxshine absolute inset-0 pointer-events-none rounded-2xl", "aria-hidden": "true" }));}
// 전신 기념사진: 두 손으로 물건(item)을 들고 서 있다 (grip: 손 위치 = 물건 폭·높이 비율)
function AvatarStand({ look, tid, c1, c2, age = 22, height = 260, item = null, itemW = 96, itemTop, itemH = .95, grip = [.42, .3], no }) {const w = height * 200 / 280,sc = w / 200,tm = pxTeam(tid, c1, c2);
  const iw = itemW / sc,ih = iw * itemH,iy = itemTop != null ? itemTop : 166,hold = item ? [[100 - iw * grip[0], iy + ih * grip[1]], [100 + iw * grip[0], iy + ih * grip[1]]] : null;
  return /*#__PURE__*/React.createElement("div", { className: "relative mx-auto", style: { width: w, height } }, /*#__PURE__*/
  React.createElement("svg", { viewBox: "0 0 200 280", width: w, height: height, "aria-hidden": "true", style: { display: 'block' } }, /*#__PURE__*/React.createElement(SdFigure, { look: look, tm: tm, age: age, pose: item ? 'hold' : 'bust', mood: "grin", no: item ? null : no, hold: hold, showHands: !item })),
  item && /*#__PURE__*/React.createElement("div", { className: "absolute left-1/2 -translate-x-1/2", style: { top: `${iy / 280 * 100}%`, width: itemW } }, item),
  item && /*#__PURE__*/React.createElement("svg", { viewBox: "0 0 200 280", className: "absolute inset-0 pointer-events-none", width: "100%", height: "100%", "aria-hidden": "true" }, sdHands(look, 'hold', hold)));}
// ---------- 선수 아바타 (반신 증명사진 · 전신 기념사진) ----------




function avHash(s) {let h = 7;String(s || '').split('').forEach((c) => h = h * 31 + c.charCodeAt(0) >>> 0);return h;}
function avDefault(seed) {const h = avHash(seed),o = {};let x = h;Object.keys(AV_OPTS).forEach((k) => {o[k] = x % AV_OPTS[k];x = Math.floor(x / AV_OPTS[k]) + h % 97;});o.skin = Math.min(o.skin, 3);o.hc = Math.min(o.hc, 2);o.beard = o.beard === 3 ? 0 : o.beard;return o;}
const avShade = (hex, f) => {const n = parseInt(hex.slice(1), 16),c = [n >> 16, n >> 8 & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f))));return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');};
// 머리 (cx 60 기준 좌표계) · age로 흰머리·주름
function AvHead({ L, age }) {
  const sk = AV_SKIN[L.skin] || AV_SKIN[1],sk2 = avShade(sk, .88),grey = age >= 36 ? .7 : age >= 33 ? .35 : 0;
  const hcBase = AV_HAIRC[L.hc] || AV_HAIRC[0],hc = grey ? mix(hcBase, '#c9c6c0', grey) : hcBase;
  const w = [23, 25.5, 24.5][L.face] || 23,Lx = 60 - w,Rx = 60 + w,jaw = [[76, 68, 93], [74, 70, 91], [82, 71, 92]][L.face] || [76, 68, 93];
  const head = `M${Lx},58 C${Lx},29 ${Rx},29 ${Rx},58 C${Rx},${jaw[0]} ${jaw[1]},${jaw[2]} 60,${jaw[2]} C${120 - jaw[1]},${jaw[2]} ${Lx},${jaw[0]} ${Lx},58 Z`;
  const hairs = [
  `M${Lx - 1},60 C${Lx - 3},26 ${Rx + 3},26 ${Rx + 1},60 C${Rx - 2},47 ${Rx - 10},42 60,41 C${Lx + 10},42 ${Lx + 2},47 ${Lx - 1},60 Z`,
  `M${Lx + .5},55 C${Lx},30 ${Rx},30 ${Rx - .5},55 C${Rx - 4},44 ${Rx - 12},40 60,40 C${Lx + 12},40 ${Lx + 4},44 ${Lx + .5},55 Z`,
  `M${Lx - 2},63 C${Lx - 5},24 ${Rx + 4},24 ${Rx + 2},60 C${Rx},48 ${Rx - 6},42 ${Rx - 14},41 C${Rx - 24},40 ${Lx + 14},46 ${Lx + 6},48 C${Lx + 2},52 ${Lx},57 ${Lx - 2},63 Z`,
  `M${Lx - 3},74 C${Lx - 8},22 ${Rx + 8},22 ${Rx + 3},74 C${Rx + 1},60 ${Rx - 2},48 ${Rx - 8},45 C${Rx - 20},40 ${Lx + 20},40 ${Lx + 8},45 C${Lx + 2},48 ${Lx - 1},60 ${Lx - 3},74 Z`,
  null,
  null,
  `M${Lx},58 L${Lx + 1},40 L${Lx + 8},36 L${Lx + 11},27 L${Lx + 18},33 L${Lx + 23},24 L${Lx + 29},32 L${Lx + 35},26 L${Lx + 38},35 L${Rx - 1},39 L${Rx},58 C${Rx - 4},46 ${Rx - 12},42 60,42 C${Lx + 12},42 ${Lx + 4},46 ${Lx},58 Z`];

  const ey = 61,ex = [49, 71];
  const brows = [[`M44,52.5 Q49,50 54,51.5`, `M66,51.5 Q71,50 76,52.5`, 2.4], [`M43.5,52 L54.5,51`, `M65.5,51 L76.5,52`, 3.4], [`M44,53.5 Q49,49 54,50.5`, `M66,50.5 Q71,49 76,53.5`, 2.2]][L.brow] || [];
  const mouths = [`M53.5,80.5 Q60,82.5 66.5,80.5`, `M52.5,79.5 Q60,86 67.5,79.5`, null][L.mouth];
  return /*#__PURE__*/React.createElement("g", null,
  L.hair !== 3 && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("path", { d: `M${Lx + 1},61 C${Lx - 6},57 ${Lx - 7},70 ${Lx + 2},72 Z`, fill: sk2 }), /*#__PURE__*/React.createElement("path", { d: `M${Rx - 1},61 C${Rx + 6},57 ${Rx + 7},70 ${Rx - 2},72 Z`, fill: sk2 })),
  L.hair === 3 && /*#__PURE__*/React.createElement("path", { d: `M${Lx - 4},56 L${Lx - 5},88 Q60,96 ${Rx + 5},88 L${Rx + 4},56 Z`, fill: avShade(hc, .8) }), /*#__PURE__*/
  React.createElement("path", { d: head, fill: sk }),
  L.beard === 1 && /*#__PURE__*/React.createElement("path", { d: `M${Lx + 2},70 C${Lx + 4},${jaw[2] - 2} 52,${jaw[2] - .5} 60,${jaw[2] - .5} C68,${jaw[2] - .5} ${Rx - 4},${jaw[2] - 2} ${Rx - 2},70 C${Rx - 6},80 68,86 60,86 C52,86 ${Lx + 6},80 ${Lx + 2},70 Z`, fill: hc, opacity: ".22" }),
  L.beard === 2 && /*#__PURE__*/React.createElement("path", { d: `M54,86 Q60,${jaw[2] + 3} 66,86 Q63,89 60,89 Q57,89 54,86 Z M53,77.5 Q60,74.5 67,77.5 Q60,76.5 53,77.5 Z`, fill: hc, opacity: ".85" }),
  L.beard === 3 && /*#__PURE__*/React.createElement("path", { d: `M${Lx + 1},66 C${Lx + 2},${jaw[2] + 2} 50,${jaw[2] + 3} 60,${jaw[2] + 3} C70,${jaw[2] + 3} ${Rx - 2},${jaw[2] + 2} ${Rx - 1},66 C${Rx - 5},74 68,76 60,76 C52,76 ${Lx + 5},74 ${Lx + 1},66 Z`, fill: hc, opacity: ".9" }),
  hairs[L.hair] && /*#__PURE__*/React.createElement("path", { d: hairs[L.hair], fill: hc }),
  L.hair === 4 && /*#__PURE__*/React.createElement("g", { fill: hc }, [[40, 48, 7], [46, 39, 8], [55, 34, 8], [65, 34, 8], [74, 39, 8], [80, 48, 7], [60, 40, 7], [50, 44, 6], [70, 44, 6]].map(([x, y, r], i) => /*#__PURE__*/React.createElement("circle", { key: i, cx: x, cy: y, r: r }))),
  L.hair === 5 && /*#__PURE__*/React.createElement("path", { d: `M${Lx + 2},50 C${Lx + 6},33 ${Rx - 6},33 ${Rx - 2},50`, fill: "none", stroke: sk2, strokeWidth: "1.4", opacity: ".5" }),
  L.hair === 2 && /*#__PURE__*/React.createElement("path", { d: `M${Lx + 8},47 Q${Lx + 14},41 ${Lx + 19},40`, stroke: avShade(hc, 1.6), strokeWidth: ".8", fill: "none", opacity: ".6" }), /*#__PURE__*/
  React.createElement("g", { stroke: hc, strokeLinecap: "round", fill: "none" }, /*#__PURE__*/React.createElement("path", { d: brows[0], strokeWidth: brows[2] }), /*#__PURE__*/React.createElement("path", { d: brows[1], strokeWidth: brows[2] })),
  L.eye === 2 ? /*#__PURE__*/React.createElement("g", { stroke: "#2a201b", strokeWidth: "1.8", strokeLinecap: "round", fill: "none" }, ex.map((x) => /*#__PURE__*/React.createElement("path", { key: x, d: `M${x - 4},${ey} Q${x},${ey + 1.4} ${x + 4},${ey}` }))) : /*#__PURE__*/
  React.createElement("g", null, ex.map((x) => /*#__PURE__*/React.createElement("g", { key: x }, /*#__PURE__*/React.createElement("ellipse", { cx: x, cy: ey, rx: L.eye === 1 ? 4.2 : 3.7, ry: L.eye === 1 ? 2.9 : 2.4, fill: "#fff" }), /*#__PURE__*/React.createElement("circle", { cx: x, cy: ey + .2, r: L.eye === 1 ? 2.1 : 1.8, fill: "#2a201b" }), /*#__PURE__*/React.createElement("circle", { cx: x + .7, cy: ey - .5, r: ".5", fill: "#fff" }), /*#__PURE__*/React.createElement("path", { d: `M${x - 4.2},${ey - 1.6} Q${x},${ey - 3.6} ${x + 4.2},${ey - 1.6}`, stroke: "#2a201b", strokeWidth: "1.1", fill: "none" })))), /*#__PURE__*/
  React.createElement("path", { d: "M60,63 Q57,71 59.5,72.5 Q61.5,73 63,72", fill: "none", stroke: avShade(sk, .72), strokeWidth: "1.3", strokeLinecap: "round" }),
  mouths ? /*#__PURE__*/React.createElement("path", { d: mouths, fill: "none", stroke: "#8a4b3c", strokeWidth: "1.8", strokeLinecap: "round" }) : /*#__PURE__*/
  React.createElement("g", null, /*#__PURE__*/React.createElement("path", { d: "M52.5,79 Q60,87 67.5,79 Z", fill: "#7a3328" }), /*#__PURE__*/React.createElement("path", { d: "M53.6,79.6 L66.4,79.6 L65.4,81.4 L54.6,81.4 Z", fill: "#fff" })),
  age >= 34 && /*#__PURE__*/React.createElement("g", { stroke: avShade(sk, .78), strokeWidth: ".8", fill: "none", opacity: ".8" }, /*#__PURE__*/React.createElement("path", { d: "M42,67 Q43,69 45,69.5" }), /*#__PURE__*/React.createElement("path", { d: "M78,67 Q77,69 75,69.5" }), age >= 37 && /*#__PURE__*/React.createElement("path", { d: "M51,46 Q60,44.5 69,46" }))
  );}
function mix(a, b, t) {const p = (x) => [parseInt(x.slice(1, 3), 16), parseInt(x.slice(3, 5), 16), parseInt(x.slice(5, 7), 16)],A = p(a),B = p(b);return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');}
// 반신 증명사진
function AvatarBust(props) {return /*#__PURE__*/React.createElement(PixelBust, props);}
function AvatarBustSvg({ look, c1 = '#1f5c3d', c2 = '#e9c25b', no, age = 22, size = 96, round = false, bg = true, className = '' }) {
  const L = look || avDefault('x'),sk = AV_SKIN[L.skin] || AV_SKIN[1],id = 'avb' + avHash(JSON.stringify(L) + c1 + size);
  return /*#__PURE__*/React.createElement("svg", { viewBox: "12 20 96 120", width: size, height: size * 120 / 96, className: className, "aria-hidden": "true", style: round ? { borderRadius: '50%' } : { borderRadius: 12 } }, /*#__PURE__*/
  React.createElement("defs", null, /*#__PURE__*/React.createElement("linearGradient", { id: id, x1: "0", y1: "0", x2: "0", y2: "1" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#dfe8ee" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#b9c8d3" }))),
  bg && /*#__PURE__*/React.createElement("rect", { x: "12", y: "20", width: "96", height: "120", fill: `url(#${id})` }), /*#__PURE__*/
  React.createElement("path", { d: "M49,84 L49,106 Q60,113 71,106 L71,84 Z", fill: avShade(sk, .85) }), /*#__PURE__*/
  React.createElement("path", { d: "M4,140 C6,116 26,106 46,102 L74,102 C94,106 114,116 116,140 Z", fill: c1 }), /*#__PURE__*/
  React.createElement("path", { d: "M46,102 L60,121 L74,102", fill: avShade(sk, .85) }), /*#__PURE__*/React.createElement("path", { d: "M45,101.5 L60,121 L75,101.5", fill: "none", stroke: c2, strokeWidth: "3.2", strokeLinejoin: "round" }), /*#__PURE__*/
  React.createElement("path", { d: "M60,121 L60,140", stroke: avShade(c1, .7), strokeWidth: "1.4" }), [127, 135].map((y) => /*#__PURE__*/React.createElement("circle", { key: y, cx: "62.6", cy: y, r: "1", fill: c2 })), /*#__PURE__*/
  React.createElement("path", { d: "M26,112 Q30,126 28,140", stroke: c2, strokeWidth: "1.6", fill: "none", opacity: ".7" }), /*#__PURE__*/React.createElement("path", { d: "M94,112 Q90,126 92,140", stroke: c2, strokeWidth: "1.6", fill: "none", opacity: ".7" }),
  no != null && /*#__PURE__*/React.createElement("text", { x: "88", y: "131", textAnchor: "middle", fontSize: "11", fontWeight: "800", fill: c2, fontFamily: "Oswald,Impact,sans-serif" }, no), /*#__PURE__*/
  React.createElement("g", { transform: "translate(0,6)" }, /*#__PURE__*/React.createElement(AvHead, { L: L, age: age }))
  );}
function LookEditor({ look, onChange, c, no, age, tid }) {const L = look,P = pxLook(L);const [capOn, setCap] = useState(false);
  const setP = (k, v) => onChange({ ...L, px: { ...pxRaw(P), [k]: v } });
  const Opt = ({ k, names }) => /*#__PURE__*/React.createElement("div", { className: "mt-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mb-1.5" }, PX_LABEL[k]), /*#__PURE__*/React.createElement("div", { className: `grid gap-1.5 ${names.length === 4 || names.length === 8 ? 'grid-cols-2' : 'grid-cols-3'}` }, names.map((n, i) => /*#__PURE__*/React.createElement("button", { key: i, onClick: () => setP(k, i), className: `chip h-10 text-[13px] px-1 ${P[k] === i ? 'on' : ''}` }, n))));
  // 원형 색상 팔레트 (텍스트 없음 · 선택 시 테두리 강조)
  const Sw = ({ k, cols, names, val, put }) => /*#__PURE__*/React.createElement("div", { className: "mt-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mb-1.5" }, PX_LABEL[k]), /*#__PURE__*/React.createElement("div", { className: "flex flex-wrap gap-[7px]" }, cols.map((col, i) => /*#__PURE__*/React.createElement("button", { key: i, "aria-label": `${k} ${i + 1}`, onClick: () => put(i),
    className: "rounded-full shrink-0 transition-transform", style: { width: 30, height: 30, background: col, border: val === i ? '3px solid #e9c25b' : '2px solid rgba(255,255,255,.18)', boxShadow: val === i ? '0 0 0 2px #10201a, 0 0 10px rgba(233,194,91,.55)' : 'none', transform: val === i ? 'scale(1.08)' : 'none' } }))));
  const rnd = () => onChange({ ...L, px: { face: ri(0, 2), build: ri(0, 2), skin: 'tone' + ri(1, 8), hair: ri(0, 8), hcol: ri(0, 5), beard: chance(.7) ? 0 : ri(1, 2), glasses: chance(.8) ? 0 : ri(1, 2), buildLock: P.buildLock } });
  return /*#__PURE__*/React.createElement(Section, { title: "\uC678\uBAA8", hint: "\uC99D\uBA85\uC0AC\uC9C4\uC5D0 \uB4E4\uC5B4\uAC08 \uBAA8\uC2B5\uC744 \uACE8\uB77C \uBCF4\uC790. \uB098\uC774\uAC00 \uB4E4\uBA74 \uC870\uAE08\uC529 \uBCC0\uD55C\uB2E4." }, /*#__PURE__*/React.createElement("div", { className: "card p-4" }, /*#__PURE__*/React.createElement("div", { className: "flex flex-col items-center" }, /*#__PURE__*/
  React.createElement("div", { className: "w-[132px] relative" }, /*#__PURE__*/React.createElement(PixelBust, { look: L, tid: tid, c1: c.c1, c2: c.c2, age: age, size: 132, cap: capOn }), /*#__PURE__*/
  React.createElement("button", { onClick: () => setCap((x) => !x), "aria-label": "cap", className: `absolute top-1 right-1 w-8 h-8 rounded-full grid place-items-center text-[16px] border ${capOn ? 'bg-black/55 border-white/30' : 'bg-black/30 border-white/15 opacity-70'}` }, /*#__PURE__*/React.createElement("span", { style: capOn ? undefined : { filter: 'grayscale(1)' } }, "\uD83E\uDDE2")), /*#__PURE__*/
  React.createElement("button", { onClick: rnd, className: "mt-2 w-full h-9 rounded-full border border-line text-[13px] font-bold" }, "\uD83C\uDFB2 \uBB34\uC791\uC704"))), /*#__PURE__*/
  React.createElement(Opt, { k: "face", names: PX_FACE_N }), /*#__PURE__*/
  React.createElement(Opt, { k: "build", names: PX_BUILD_N }), /*#__PURE__*/
  React.createElement("button", { onClick: () => setP('buildLock', !P.buildLock), className: `chip mt-2 w-full h-10 text-[13px] flex items-center justify-center gap-2 ${P.buildLock ? 'on' : ''}` }, /*#__PURE__*/React.createElement("span", null, P.buildLock ? '🔒' : '🔓'), /*#__PURE__*/React.createElement("span", null, "\uCCB4\uD615 \uACE0\uC815")), /*#__PURE__*/
  React.createElement("p", { className: "text-[12px] text-mute mt-1" }, P.buildLock ? '웨이트 훈련을 해도 체형이 바뀌지 않는다.' : '웨이트 훈련이 쌓이면 슬림형 → 표준형 → 건장형으로 자연스럽게 벌크업된다.'), /*#__PURE__*/
  React.createElement(Sw, { k: "skin", cols: PX_TONE, names: PX_TONE_N, val: P.skin, put: (i) => setP('skin', 'tone' + (i + 1)) }), /*#__PURE__*/
  React.createElement(Opt, { k: "hair", names: PX_HAIR_N }), /*#__PURE__*/
  React.createElement(Sw, { k: "hcol", cols: PX_HCOL, names: PX_HCOL_N, val: P.hcol, put: (i) => setP('hcol', i) }), /*#__PURE__*/
  React.createElement(Opt, { k: "beard", names: PX_BEARD_N }), /*#__PURE__*/React.createElement(Opt, { k: "glasses", names: PX_GLASS_N })));}

const curTeamId = (g) => g.phase === 'kbo' ? g.team : g.phase === 'mlb' || g.phase === 'milb' ? g.mlb.team : g.phase === 'npb' ? g.npb.team : g.phase === 'cpbl' ? g.cpbl.team : null;
// 소속 리그 배지: 상단 헤더·선수 프로필의 팀명 왼쪽 (KBO·MLB·NPB)
const LG_TAG = { kbo: ['KBO', '#1d4f91'], mlb: ['MLB', '#b3123a'], npb: ['NPB', '#3a3a3a'] };
// 팀 내 입지 배지 (상단바): 주전 / 1군 백업 / 2군 — 리그별 용어
const ROLE_TAG = { reg: ['주전', '#2e8b57'], bench: ['1군 백업', '#b07d12'], fut: ['퓨처스', '#6b7680'] };
const ROLE_LG = { mlb: { bench: '빅리그 백업', fut: '마이너' }, npb: { fut: '니군' }, cpbl: { fut: '2군' } };
function RoleTag({ g }) {const k = squadRole(g);if (!k) return null;const [l, c] = ROLE_TAG[k],lb = ROLE_LG[g.phase] && ROLE_LG[g.phase][k] || l;
  return /*#__PURE__*/React.createElement("span", { className: "inline-block whitespace-nowrap text-[10px] font-bold leading-none px-1 py-[3px] rounded-[3px] text-white", style: { background: c } }, lb);}
function TeamWithLg({ g, role }) {const L = LG_TAG[g.phase],id = curTeamId(g);if (!L || !id || !TEAM[id]) return /*#__PURE__*/React.createElement(React.Fragment, null, teamLabel(g));
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("span", { translate: "no", className: "inline-block whitespace-nowrap font-num text-[11px] font-bold leading-none px-1.5 py-[3px] rounded mr-1.5 align-[2px] text-white", style: { background: L[1] } }, L[0]), TEAM[id].name, role && /*#__PURE__*/React.createElement(RoleTag, { g: g }));}
const lookOf = (g) => g && g.p && g.p.look || avDefault(g && g.p ? g.p.name : 'x');
function FlowerProp() {return /*#__PURE__*/React.createElement("svg", { viewBox: "0 0 100 100", width: "100%", "aria-hidden": "true" }, /*#__PURE__*/React.createElement("path", { d: "M38,58 L50,98 L62,58 Z", fill: "#f3efe6", stroke: "#d8cfbb" }), /*#__PURE__*/React.createElement("path", { d: "M44,80 L56,80", stroke: "#c0392b", strokeWidth: "5" }),
  [[50, 34, '#e74c3c'], [34, 40, '#f5b7c5'], [66, 40, '#f7d774'], [42, 24, '#f7d774'], [58, 24, '#f5b7c5'], [30, 54, '#e74c3c'], [70, 54, '#e74c3c'], [50, 50, '#f5b7c5']].map(([x, y, c], i) => /*#__PURE__*/React.createElement("g", { key: i }, /*#__PURE__*/React.createElement("circle", { cx: x, cy: y, r: "10", fill: c }), /*#__PURE__*/React.createElement("circle", { cx: x, cy: y, r: "3.5", fill: "#fff", opacity: ".6" }))),
  [[22, 46], [78, 46], [50, 14]].map(([x, y], i) => /*#__PURE__*/React.createElement("ellipse", { key: i, cx: x, cy: y, rx: "6", ry: "3", fill: "#4f9a5b" })));}
// 입단식에서 들어 보이는 유니폼
function JerseyProp({ c1, c2, no, name }) {return /*#__PURE__*/React.createElement("svg", { viewBox: "0 0 100 90", width: "100%", "aria-hidden": "true" }, /*#__PURE__*/
  React.createElement("path", { d: "M30,6 L42,2 Q50,9 58,2 L70,6 L96,22 L86,40 L76,34 L76,88 L24,88 L24,34 L14,40 L4,22 Z", fill: c1, stroke: c2, strokeWidth: "2.4", strokeLinejoin: "round" }), /*#__PURE__*/
  React.createElement("text", { x: "50", y: "30", textAnchor: "middle", fontSize: "9", fontWeight: "700", fill: c2, fontFamily: "sans-serif" }, String(name || '').slice(0, 8)), /*#__PURE__*/
  React.createElement("text", { x: "50", y: "72", textAnchor: "middle", fontSize: "36", fontWeight: "800", fill: "#fff", stroke: c2, strokeWidth: "1.2", fontFamily: "Oswald,Impact,sans-serif" }, no));}
const WHO = { coach: ['코치', '#2d7d5a'], manager: ['감독', '#b8892e'], scout: ['스카우트', '#3f6fb5'], front: ['구단', '#6b4fa3'], gm: ['단장', '#a33b3b'], family: ['가족', '#8a6d5a'], media: ['미디어', '#c0567f'], news: ['소식', '#4d6b5c'] };
const gradeColor = (v) => v >= 90 ? '#e9c25b' : v >= 80 ? '#e5483f' : v >= 70 ? '#e98c3a' : v >= 55 ? '#7fbf7a' : v >= 40 ? '#6aa6d6' : '#8fa596';

function Seg({ opts, value, onChange }) {return /*#__PURE__*/React.createElement("div", { className: "grid gap-2", style: { gridTemplateColumns: `repeat(${opts.length},minmax(0,1fr))` } }, opts.map(([v, l]) => /*#__PURE__*/React.createElement("button", { key: v, onClick: () => onChange(v), className: `chip h-12 ${value === v ? 'on' : ''}` }, l)));}
function Section({ title, hint, children }) {return /*#__PURE__*/React.createElement("section", { className: "mt-6" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold text-[17px]" }, title), hint && /*#__PURE__*/React.createElement("p", { className: "text-mute text-sm mt-0.5" }, hint), /*#__PURE__*/React.createElement("div", { className: "mt-3" }, children));}

function NumberGrid({ value, onChange, locks = [] }) {
  return /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-8 gap-1.5" }, Array.from({ length: 99 }, (_, i) => i + 1).map((x) => {const L = locks.includes(x);
    return /*#__PURE__*/React.createElement("button", { key: x, disabled: L, onClick: () => onChange(x), "aria-label": L ? `${x}번 영구결번, 선택 불가` : `${x}번`, className: `numcell ${value === x ? 'on' : ''} ${L ? 'locked' : ''}` },
    L ? /*#__PURE__*/React.createElement("span", { className: "flex flex-col items-center leading-none gap-0.5" }, /*#__PURE__*/React.createElement(Lock, { s: 11 }), /*#__PURE__*/React.createElement("span", { className: "text-[11px]" }, x)) : x);}));}

// ---------- 타이틀 ----------
// 메인 화면 게임 로고 (360px WebP, 배포 파일 수를 늘리지 않도록 인라인)
const GAME_LOGO = "data:image/webp;base64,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";
function Plaque({ no = '?', c1 = '#2f6b4f', big }) {
  return /*#__PURE__*/React.createElement("svg", { viewBox: "0 0 320 200", className: "w-full", role: "img", "aria-label": "\uC601\uAD6C\uACB0\uBC88 \uC6D0\uD615 \uBA85\uD310" }, /*#__PURE__*/
  React.createElement("defs", null, /*#__PURE__*/React.createElement("radialGradient", { id: "rim", cx: "40%", cy: "35%" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#fff1c2" }), /*#__PURE__*/React.createElement("stop", { offset: ".5", stopColor: "#e9c25b" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#8a6420" })), /*#__PURE__*/
  React.createElement("pattern", { id: "wall", width: "40", height: "200", patternUnits: "userSpaceOnUse" }, /*#__PURE__*/React.createElement("rect", { width: "40", height: "200", fill: "#102a1d" }), /*#__PURE__*/React.createElement("rect", { x: "39", width: "1", height: "200", fill: "#0a1a12" }))), /*#__PURE__*/
  React.createElement("rect", { width: "320", height: "200", rx: "18", fill: "url(#wall)" }), /*#__PURE__*/
  React.createElement("rect", { y: "168", width: "320", height: "32", fill: "#c9a15a", opacity: ".18" }), /*#__PURE__*/
  React.createElement("ellipse", { cx: "160", cy: "176", rx: "90", ry: "10", fill: "#000", opacity: ".35" }), /*#__PURE__*/
  React.createElement("circle", { cx: "160", cy: "94", r: "80", fill: "url(#rim)" }), /*#__PURE__*/
  React.createElement("circle", { cx: "160", cy: "94", r: "68", fill: c1 }), /*#__PURE__*/
  React.createElement("circle", { cx: "160", cy: "94", r: "68", fill: "#000", opacity: ".25" }), /*#__PURE__*/
  React.createElement("path", { d: "M112 50 Q160 80 208 50", fill: "none", stroke: "#e5483f", strokeWidth: "2.5", strokeDasharray: "5 5", opacity: ".9" }), /*#__PURE__*/
  React.createElement("path", { d: "M112 138 Q160 108 208 138", fill: "none", stroke: "#e5483f", strokeWidth: "2.5", strokeDasharray: "5 5", opacity: ".9" }), /*#__PURE__*/
  React.createElement("text", { x: "160", y: "122", textAnchor: "middle", fontFamily: "Oswald", fontWeight: "700", fontSize: String(no).length > 1 ? 78 : 88, fill: "#f6f2e6" }, no)
  );}
function Title({ onNew, onLoad, hasSave, hall, onImported }) {
  const [open, setOpen] = useState(-1);
  return /*#__PURE__*/React.createElement("div", { className: "min-h-screen" }, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("div", { className: "mt-6" }, /*#__PURE__*/React.createElement("img", { src: GAME_LOGO, alt: "\uBE45\uC774\uB2DD \uB77C\uC774\uD504", width: 360, height: 360, decoding: "async", className: "game-logo block mx-auto h-auto w-[min(52vw,200px)]" })), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[clamp(30px,10.5vw,46px)] leading-[1.05] mt-6 whitespace-nowrap game-title" }, "\uBE45\uC774\uB2DD \uB77C\uC774\uD504"), /*#__PURE__*/
  React.createElement("p", { className: "mt-4 text-[16px] leading-relaxed" }, "\uB9CC 16\uC138 \uACE0\uAD50 1\uD559\uB144 \uBD04\uBD80\uD130 \uC740\uD1F4\uC2DD\uAE4C\uC9C0.", /*#__PURE__*/React.createElement("br", null), "1\uB144\uC5D0 \uD55C \uBC88\uC758 \uC120\uD0DD\uC73C\uB85C \uC368 \uB0B4\uB824\uAC00\uB294", /*#__PURE__*/React.createElement("br", null), "\uD55C\uAD6D \uD504\uB85C\uC57C\uAD6C \uC120\uC218\uC758 \uC77C\uB300\uAE30.", /*#__PURE__*/React.createElement("br", null), /*#__PURE__*/React.createElement("span", { className: "block mt-2 text-gold" }, "\uB9C8\uC9C0\uB9C9 \uC7A5\uBA74\uC5D0\uC11C", /*#__PURE__*/React.createElement("br", null), "\uB124 \uB4F1\uBC88\uD638\uB294 \uC5B4\uB514\uC5D0 \uAC78\uB824 \uC788\uC744\uAE4C?")), /*#__PURE__*/
  React.createElement("div", { className: "grid grid-cols-4 gap-2 mt-5 text-center text-[13px] text-mute" }, ['시즌', '결산', '캠프', '준비'].map((s, i) => /*#__PURE__*/React.createElement("div", { key: s, className: "rounded-xl border border-line py-2" }, /*#__PURE__*/React.createElement("div", { className: "font-num text-chalk text-lg" }, i + 1), s))),
  hall.hof.length > 0 && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-6" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, "\uB098\uC758 \uBA85\uC608\uC758 \uC804\uB2F9"), /*#__PURE__*/React.createElement("ul", { className: "mt-2 space-y-1.5 text-[15px]" }, hall.hof.slice(-6).reverse().map((h, i) => /*#__PURE__*/React.createElement("li", { key: i }, /*#__PURE__*/React.createElement("button", { className: "w-full flex justify-between gap-2 text-left", onClick: () => setOpen(open === i ? -1 : i) }, /*#__PURE__*/React.createElement("span", { className: "truncate flex items-center gap-2" }, /*#__PURE__*/React.createElement(AvatarBust, { look: h.look || avDefault(h.name), tid: h.team, c1: h.team && TEAM[h.team] ? TEAM[h.team].c1 : '#2f6b4f', c2: h.team && TEAM[h.team] ? TEAM[h.team].c2 : '#e9c25b', age: h.age || 36, size: 30, round: true }), /*#__PURE__*/React.createElement("span", { className: "truncate flex items-center gap-2" }, /*#__PURE__*/React.createElement(AvatarBust, { look: h.look || avDefault(h.name), tid: h.team, c1: h.team && TEAM[h.team] ? TEAM[h.team].c1 : '#2f6b4f', c2: h.team && TEAM[h.team] ? TEAM[h.team].c2 : '#e9c25b', age: h.age || 36, size: 30, round: true }), /*#__PURE__*/React.createElement("span", { className: "truncate" }, h.name, " ", /*#__PURE__*/React.createElement("span", { className: "text-mute" }, "\"", h.nick, "\"")))), /*#__PURE__*/React.createElement("span", { className: "font-num shrink-0" }, h.team ? teamName(h.team) : '', " #", h.no, " \xB7 ", h.legacy, "\uC810 ", open === i ? '▴' : '▾')),
  open === i && /*#__PURE__*/React.createElement("div", { className: "card p-3 mt-1.5" }, h.parts ? /*#__PURE__*/React.createElement(LegacyParts, { parts: h.parts, total: h.legacy }) : /*#__PURE__*/React.createElement("p", { className: "text-[13px] text-mute" }, "\uC774 \uAE30\uB85D\uC740 \uC0C1\uC138 \uB0B4\uC5ED \uAE30\uB2A5 \uC774\uC804\uC5D0 \uC800\uC7A5\uB3FC \uCD1D\uC810 ", h.legacy, "\uC810\uB9CC \uB0A8\uC544 \uC788\uC5B4\uC694."))))), /*#__PURE__*/React.createElement("p", { className: "text-[12px] text-mute mt-2" }, "\uC774\uB984\uC744 \uB204\uB974\uBA74 \uB808\uAC70\uC2DC \uC0C1\uC138 \uB0B4\uC5ED\uC774 \uBCF4\uC5EC\uC694.")), /*#__PURE__*/
  React.createElement(RankBoard, null)
  ), /*#__PURE__*/
  React.createElement(BottomBar, null, hasSave && /*#__PURE__*/React.createElement("button", { className: "btn btn-g", onClick: onLoad }, "\uC774\uC5B4\uD558\uAE30"), /*#__PURE__*/React.createElement("button", { className: "btn btn-p", onClick: onNew }, "\uC0C8 \uCEE4\uB9AC\uC5B4 \uC2DC\uC791")));}

// ---------- 캐릭터 생성 ----------
// ---------- 주간 랭킹: Firebase Firestore 전체 랭킹만 사용 (연결이 안 되면 등록 실패 안내) ----------
// 설정값은 head.html 맨 위 FIREBASE_CONFIG 에만 붙여넣으면 된다. 저장 위치: weekly_rankings/{weekId}/entries/{커리어 고유번호}
function weekKey(d) {d = new Date((d || new Date()).getTime() + 9 * 3600e3);const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));const day = t.getUTCDay() || 7;t.setUTCDate(t.getUTCDate() + 4 - day);const y = t.getUTCFullYear(),w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);return `${y}-W${String(w).padStart(2, '0')}`;} // KST 월요일 00:00 기준 ISO 주차
const RK_MAX = 1000,RK_TOP = 50,FB_VER = '10.14.1';
const FB = { p: null };
const fbCfg = () => {const c = window.FIREBASE_CONFIG;return c && typeof c === 'object' && c.apiKey && c.projectId ? c : null;};
const rkTO = (pr, ms) => Promise.race([pr, new Promise((_, j) => setTimeout(() => j(new Error('timeout')), ms || 6000))]);
function fbScript(src) {return new Promise((ok, no) => {if (document.querySelector(`script[src="${src}"]`) && window.firebase) {ok();return;}const s = document.createElement('script');s.src = src;s.async = true;s.onload = () => ok();s.onerror = () => no(new Error('load'));document.head.appendChild(s);});}
async function fbInit() {const cfg = fbCfg();if (!cfg) return null;
  const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
  if (!(window.firebase && window.firebase.firestore)) {await rkTO(fbScript(base + 'firebase-app-compat.js'), 8000);await rkTO(fbScript(base + 'firebase-firestore-compat.js'), 8000);}
  const fb = window.firebase;if (!fb || !fb.firestore) return null;
  const app = fb.apps && fb.apps.length ? fb.app() : fb.initializeApp(cfg);return { fs: app.firestore(), fv: fb.firestore.FieldValue };}
async function fbDB() {if (!fbCfg()) return null;if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  if (!FB.p) FB.p = fbInit().catch(() => null);const r = await FB.p;if (!r) FB.p = null;return r;} // 실패하면 다음 번에 다시 시도
const rkCol = (F, wk) => F.fs.collection('weekly_rankings').doc(wk).collection('entries');
const rkSort = (a, b) => b.score - a.score || (b.ovr || 0) - (a.ovr || 0) || (a.at || 0) - (b.at || 0); // 커리어 점수 → 커리어 최고 오버롤 → 먼저 등록한 순
const rkNorm = (e) => e && { cid: e.cid, week: e.weekId || e.week, name: String(e.name || '').slice(0, 8), nick: String(e.nick || '').slice(0, 24), score: (e.score != null ? e.score : e.legacy) | 0, ovr: e.ovr | 0, team: String(e.team || ''), no: e.no | 0, league: e.league || LEAGUE_DEFAULT, ret: !!e.ret, hof: !!e.hof, at: e.at || (e.createdAt && e.createdAt.toMillis ? e.createdAt.toMillis() : 0) };
function rkLocal() {try {return (JSON.parse(localStorage.getItem('mdrn_rank')) || []).map(rkNorm).filter(Boolean);} catch (e) {return [];}}
function rkRegSet() {try {return new Set(JSON.parse(localStorage.getItem('mdrn_rank_reg')) || []);} catch (e) {return new Set();}}
function rkMark(cid) {const s = rkRegSet();s.add(cid);try {localStorage.setItem('mdrn_rank_reg', JSON.stringify([...s].slice(-300)));} catch (e) {}}
const rkCid = (E) => String(E.cid || ('o' + [E.name, E.legacy, E.year, E.age, E.no].join('_')).replace(/[^A-Za-z0-9_-]/g, '')).slice(0, 40); // 예전 커리어는 고정값으로 대신
const rkLocalBoard = () => {const wk = weekKey();return { src: 'local', list: rkLocal().filter((e) => e.week === wk).sort(rkSort).slice(0, RK_TOP) };};
async function rkGlobal(lg) {const F = await fbDB();if (!F) return null;
  try {const q = await rkTO(rkCol(F, weekKey()).orderBy('score', 'desc').limit(400).get(), 8000);const L = [];q.forEach((d) => {const v = rkNorm(Object.assign({ cid: d.id }, d.data()));if (v && v.league === lg) L.push(v);});return { src: 'all', list: L.sort(rkSort).slice(0, RK_TOP) };} catch (e) {return null;}} // 리그별 랭킹 (KBO·NPB·MLB·CPBL 따로)
async function rkBoard(lg) {const g = await rkGlobal(lg || LEAGUE_DEFAULT);return g || { src: 'none', list: [] };} // 전체 랭킹만 사용 (이 기기 랭킹 없음)
function rkCheck(E) {if (E.legend) return 'legend';const s = E.legacy;if (!Number.isInteger(s) || s < 0 || s > RK_MAX) return 'bad';if (rkRegSet().has(rkCid(E))) return 'dup';return null;}
// ---- 로비 실시간 누적 전광판: global_stats/main {plays, legends, hof} (increment(1)) ----
function gsSeen(k) {try {const S = JSON.parse(localStorage.getItem('mdrn_gs') || '[]');if (S.includes(k)) return true;S.push(k);localStorage.setItem('mdrn_gs', JSON.stringify(S.slice(-500)));return false;} catch (e) {return false;}}
async function gsInc(fields) {const F = await fbDB();if (!F || !fields.length) return;const o = {};fields.forEach((f) => o[f] = F.fv.increment(1));
  try {await rkTO(F.fs.collection('global_stats').doc('main').set(o, { merge: true }), 8000);} catch (e) {}}
function gsCareerStart(n) {if (n && n.cid && !gsSeen('s' + n.cid)) gsInc(['plays']);}
function gsCareerEnd(E, cid) {if (!E || E.legend) return;const k = 'e' + (cid || rkCid(E));if (gsSeen(k)) return;const f = [];if (E.retired || E.hof) f.push('legends');if (E.hof) f.push('hof');gsInc(f);}
function LiveBoard() {const [d, setD] = useState(null);
  useEffect(() => {let off = null,dead = false;fbDB().then((F) => {if (!F || dead) return;try {off = F.fs.collection('global_stats').doc('main').onSnapshot((s) => {const v = s.data() || {};setD({ plays: v.plays | 0, legends: v.legends | 0, hof: v.hof | 0 });}, () => {});} catch (e) {}});return () => {dead = true;off && off();};}, []);
  if (!d) return null;const L = LANG === 'ko' ? 'ko-KR' : LANG === 'ja' ? 'ja-JP' : LANG === 'zh' ? 'zh-TW' : LANG === 'es' ? 'es-ES' : 'en-US';
  return /*#__PURE__*/React.createElement("section", { className: "board mt-6 rounded-2xl p-3 grid grid-cols-3 gap-2 text-center", "aria-label": "\uC2E4\uC2DC\uAC04 \uB204\uC801 \uC804\uAD11\uD310" }, [['🌍', '누적 플레이', d.plays], ['⚾', '탄생한 레전드', d.legends], ['🏛', '명예의 전당', d.hof]].map(([ic, t, v]) => /*#__PURE__*/React.createElement("div", { key: t, className: "rounded-xl bg-black/40 py-2" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, /*#__PURE__*/React.createElement("span", { "aria-hidden": "true" }, ic, " "), t), /*#__PURE__*/React.createElement("div", { className: "font-num text-[22px] text-gold", translate: "no" }, v.toLocaleString(L)))));}
async function rkRegister(E) {const why = rkCheck(E);if (why) return why;
  const wk = weekKey(),cid = rkCid(E),en = { weekId: wk, name: String(E.name || '').slice(0, 8) || '?', nick: String(E.nick || '').slice(0, 24), score: clamp(E.legacy | 0, 0, 1000), ovr: clamp(E.peakOvr | 0, 0, 99), team: String(E.best ? E.best.id : '').slice(0, 12), no: clamp(E.no | 0, 0, 99), league: String(E.league || LEAGUE_DEFAULT).slice(0, 8), ret: !!E.retired, hof: !!E.hof };
  let res = 'fail';const F = await fbDB();
  if (F) {try {await rkTO(rkCol(F, wk).doc(cid).set(Object.assign({}, en, { createdAt: F.fv.serverTimestamp() })), 8000);res = 'all';} catch (e) {if (e && e.code === 'permission-denied') res = 'dup';}}
  if (res !== 'fail') rkMark(cid);return res;}
function RankList({ b, me, n }) {if (!b) return /*#__PURE__*/React.createElement("p", { className: "text-mute text-[14px] mt-2" }, "\uB7AD\uD0B9 \uBD88\uB7EC\uC624\uB294 \uC911\u2026");const list = n ? b.list.slice(0, n) : b.list;if (!list.length) return /*#__PURE__*/React.createElement("p", { className: "text-mute text-[14px] mt-2" }, "\uC774\uBC88 \uC8FC \uB4F1\uB85D\uB41C \uAE30\uB85D\uC774 \uC544\uC9C1 \uC5C6\uC5B4\uC694.", '\n', "\uCCAB \uBC88\uC9F8 \uC8FC\uC778\uACF5\uC774 \uB418\uC5B4 \uBCF4\uC138\uC694.");
  return /*#__PURE__*/React.createElement("ol", { className: "mt-2 space-y-1.5" }, list.map((e, i) => /*#__PURE__*/React.createElement("li", { key: e.cid || i, className: `flex justify-between gap-2 text-[15px] ${me && e.cid === me ? 'text-gold font-bold' : ''}` }, /*#__PURE__*/React.createElement("span", { className: "truncate" }, /*#__PURE__*/React.createElement("span", { className: "font-num w-7 inline-block" }, i + 1), e.name, " ", /*#__PURE__*/React.createElement("span", { className: "text-mute text-[13px]" }, e.team && TEAM[e.team] ? `${TEAM[e.team].name} #${e.no}` : '', e.ret ? ' · 영구결번' : '')), /*#__PURE__*/React.createElement("span", { className: "font-num shrink-0" }, e.score, "\uC810"))));}
function useRank(key, lg) {const [b, setB] = useState(null);useEffect(() => {let ok = true;setB(null);const t = setTimeout(() => ok && setB((x) => x || { src: 'none', list: [] }), 10000);rkBoard(lg).then((r) => {if (ok) {clearTimeout(t);setB(r);}});return () => {ok = false;clearTimeout(t);};}, [key, lg]);return b;}
const RK_LGS = ['KBO', 'NPB', 'MLB', 'CPBL'];
const RankFail = ({ b }) => b && b.src === 'none' ? /*#__PURE__*/React.createElement("p", { className: "text-[12px] text-mute mt-2" }, "\uB7AD\uD0B9\uC744 \uBD88\uB7EC\uC624\uC9C0 \uBABB\uD588\uC5B4\uC694.", '\n', "\uC7A0\uC2DC \uD6C4 \uB2E4\uC2DC \uC2DC\uB3C4\uD574 \uC8FC\uC138\uC694.") : null;
function RankBoard({ me, k, lg }) {const [L, setL] = useState(lg || (typeof CUR_LG !== 'undefined' && RK_LGS.includes(CUR_LG) ? CUR_LG : LEAGUE_DEFAULT));const b = useRank(k, L);
  return /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("div", { className: "flex justify-between items-baseline" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, "\uC8FC\uAC04 \uB808\uAC70\uC2DC \uB7AD\uD0B9"), /*#__PURE__*/React.createElement("span", { className: "text-[12px] text-mute" }, weekKey())), /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-4 gap-1.5 mt-2" }, RK_LGS.map((x) => /*#__PURE__*/React.createElement("button", { key: x, onClick: () => setL(x), className: `chip h-9 ${L === x ? 'on' : ''}` }, x))), /*#__PURE__*/React.createElement(RankFail, { b: b }), !(b && b.src === 'none') && /*#__PURE__*/React.createElement(RankList, { b: b, me: me }));}
function RankStep({ E, done, setDone }) {const [busy, setBusy] = useState(false),[src, setSrc] = useState(null),[k, setK] = useState(0);const pre = rkCheck(E),LG = E.league || LEAGUE_DEFAULT;const b = useRank(k, LG);
  useEffect(() => {if (pre === 'legend' && !done) setDone('skip');}, []);
  const reg = async () => {setBusy(true);const r = await rkRegister(E);setSrc(r);setK((x) => x + 1);setBusy(false);if (r !== 'fail') setDone(r === 'bad' || r === 'dup' ? 'skip' : 'reg');};
  const rank = b ? b.list.filter((x) => x.score > E.legacy).length + 1 : null;
  return /*#__PURE__*/React.createElement("div", { className: "rise" }, /*#__PURE__*/React.createElement("h1", { className: "font-head text-[34px] leading-tight" }, "\uC8FC\uAC04 \uB7AD\uD0B9 \uB4F1\uB85D"), pre !== 'legend' && /*#__PURE__*/React.createElement("p", { className: "text-[15px] mt-1" }, "\uC774 \uCEE4\uB9AC\uC5B4\uC758 \uB808\uAC70\uC2DC ", /*#__PURE__*/React.createElement("b", { className: "text-gold" }, E.legacy, "\uC810"), `을 이번 주(${weekKey()}) ${LG} 랭킹에 올릴까요?`, !done && !pre && rank ? /*#__PURE__*/React.createElement("span", null, ` 등록하면 현재 ${rank}위예요.`) : null),
  pre === 'legend' && /*#__PURE__*/React.createElement("p", { className: "text-[14px] mt-3 text-mute" }, "\uB808\uC804\uB4DC \uD0A4\uC6B0\uAE30 \uAE30\uB85D\uC740 \uC8FC\uAC04 \uB7AD\uD0B9\uC5D0 \uB4F1\uB85D\uB418\uC9C0 \uC54A\uC544\uC694.", '\n', "\uB7AD\uD0B9\uC740 \uC77C\uBC18 \uCEE4\uB9AC\uC5B4 \uAE30\uB85D\uC73C\uB85C\uB9CC \uACA8\uB904\uC694."),
  !done && pre === 'dup' && /*#__PURE__*/React.createElement("p", { className: "text-[14px] mt-3 text-mute" }, "\uC774\uBBF8 \uB7AD\uD0B9\uC5D0 \uB4F1\uB85D\uD55C \uCEE4\uB9AC\uC5B4\uC608\uC694."),
  !done && pre === 'bad' && /*#__PURE__*/React.createElement("p", { className: "text-[14px] mt-3 text-mute" }, "\uC815\uC0C1 \uBC94\uC704\uB97C \uBC97\uC5B4\uB09C \uC810\uC218\uB77C \uB7AD\uD0B9\uC5D0 \uB4F1\uB85D\uD560 \uC218 \uC5C6\uC5B4\uC694."),
  !done && /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-2 gap-2 mt-4" }, /*#__PURE__*/React.createElement("button", { className: "btn btn-g", disabled: busy, onClick: () => setDone('skip') }, "\uB4F1\uB85D\uD558\uC9C0 \uC54A\uAE30"), /*#__PURE__*/React.createElement("button", { className: "btn btn-p", disabled: busy || !!pre, onClick: reg }, busy ? '등록 중…' : src === 'fail' ? '다시 시도' : '랭킹에 등록')),
  !done && src === 'fail' && /*#__PURE__*/React.createElement("p", { className: "text-[14px] mt-3 text-[#e5a29c]" }, "\uC804\uCCB4 \uB7AD\uD0B9\uC5D0 \uC5F0\uACB0\uD558\uC9C0 \uBABB\uD574 \uB4F1\uB85D\uD558\uC9C0 \uBABB\uD588\uC5B4\uC694.", '\n', "\uC7A0\uC2DC \uD6C4 \uB2E4\uC2DC \uC2DC\uB3C4\uD574 \uC8FC\uC138\uC694."),
  done === 'reg' && /*#__PURE__*/React.createElement("p", { className: "text-[14px] mt-3 text-[#c9d6cc]" }, "\uC804\uCCB4 \uC8FC\uAC04 \uB7AD\uD0B9\uC5D0 \uB4F1\uB85D\uD588\uC5B4\uC694."),
  done === 'skip' && src === 'dup' && /*#__PURE__*/React.createElement("p", { className: "text-[14px] mt-3 text-mute" }, "\uC774\uBBF8 \uB7AD\uD0B9\uC5D0 \uB4F1\uB85D\uD55C \uCEE4\uB9AC\uC5B4\uC608\uC694."),
  done === 'skip' && src === 'bad' && /*#__PURE__*/React.createElement("p", { className: "text-[14px] mt-3 text-mute" }, "\uC815\uC0C1 \uBC94\uC704\uB97C \uBC97\uC5B4\uB09C \uC810\uC218\uB77C \uB7AD\uD0B9\uC5D0 \uB4F1\uB85D\uD560 \uC218 \uC5C6\uC5B4\uC694."),
  done === 'skip' && !src && pre !== 'legend' && /*#__PURE__*/React.createElement("p", { className: "text-[14px] mt-3 text-mute" }, "\uB4F1\uB85D\uD558\uC9C0 \uC54A\uC558\uC5B4\uC694.", '\n', "\uC0C8 \uCEE4\uB9AC\uC5B4\uB97C \uC2DC\uC791\uD558\uBA74 \uC774 \uCEE4\uB9AC\uC5B4 \uACB0\uACFC\uB294 \uC0AC\uB77C\uC838\uC694."), /*#__PURE__*/
  React.createElement(RankBoard, { me: done === 'reg' ? rkCid(E) : null, k: k, lg: E.league || LEAGUE_DEFAULT }));}
function LegacyParts({ parts, total }) {if (!parts) return null;const rows = [['KBO WAR 기여도', parts.kbo], ['MLB WAR 기여도 (×1.3)', parts.mlb], ...(parts.npb ? [['NPB WAR 기여도 (×1.1)', parts.npb]] : []), ...(parts.cpbl ? [['CPBL WAR 기여도 (×0.9)', parts.cpbl]] : []), ['수상 보너스', parts.award], ['원클럽맨·이벤트 보너스', parts.bonus], ...(parts.shop ? [['상점 기부·플렉스 보너스', parts.shop]] : [])];const extra = [...(parts.ret ? [['영구결번 보너스', parts.ret]] : []), ...(parts.hof ? [['명예의 전당 보너스', parts.hof]] : [])];
  return /*#__PURE__*/React.createElement("div", { className: "mt-2 space-y-1.5 text-[14px]" }, rows.map(([k, v]) => /*#__PURE__*/React.createElement("div", { key: k, className: "flex justify-between" }, /*#__PURE__*/React.createElement("span", { className: "text-mute" }, k), /*#__PURE__*/React.createElement("span", { className: "font-num" }, v > 0 ? '+' : '', v))),
  parts.career != null && /*#__PURE__*/React.createElement("div", { className: "flex justify-between border-t border-line pt-1.5" }, /*#__PURE__*/React.createElement("span", null, "\uCEE4\uB9AC\uC5B4 \uC810\uC218"), /*#__PURE__*/React.createElement("span", { className: "font-num" }, parts.career)), extra.map(([k, v]) => /*#__PURE__*/React.createElement("div", { key: k, className: "flex justify-between" }, /*#__PURE__*/React.createElement("span", { className: "text-mute" }, k), /*#__PURE__*/React.createElement("span", { className: "font-num" }, "+", v))), /*#__PURE__*/
  React.createElement("div", { className: "flex justify-between border-t border-line pt-1.5 font-bold" }, /*#__PURE__*/React.createElement("span", null, "\uB808\uAC70\uC2DC \uC810\uC218"), /*#__PURE__*/React.createElement("span", { className: "font-num text-gold" }, total)));}
function BackupBox({ onImported }) {
  const [code, setCode] = useState(''),[msg, setMsg] = useState(''),[show, setShow] = useState('');
  const copy = async () => {const c = await makeSaveCode();try {await navigator.clipboard.writeText(c);setMsg('백업 코드를 복사했어요.\n메모장 같은 곳에 보관해 두세요.');setShow('');} catch (e) {setShow(c);setMsg('자동 복사가 막혀 있어요.\n아래 코드를 길게 눌러 직접 복사해 주세요.');}};
  const load = async () => {try {const d = await readSaveCode(code);setMsg(`불러왔어요.\n명예의 전당 ${d.hall.hof.length}명${d.save ? ' · 진행 중 커리어 1개' : ''}`);setCode('');onImported && onImported(d);} catch (e) {setMsg('코드가 올바르지 않아요.\n처음부터 끝까지 빠짐없이 붙여넣어 주세요.');}};
  return /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, "\uB370\uC774\uD130 \uBC31\uC5C5"), /*#__PURE__*/React.createElement("p", { className: "text-[13px] text-mute mt-1" }, "\uBA85\uC608\uC758 \uC804\uB2F9, \uC601\uAD6C\uACB0\uBC88, \uC9C4\uD589 \uC911\uC778 \uCEE4\uB9AC\uC5B4\uB97C \uCF54\uB4DC \uD55C \uC904\uB85C \uC62E\uACA8\uC694.", '\n', "\uBE0C\uB77C\uC6B0\uC800 \uAE30\uB85D\uC744 \uC9C0\uC6B0\uAE30 \uC804\uC5D0 \uBCF5\uC0AC\uD574 \uB450\uC138\uC694."), /*#__PURE__*/
  React.createElement("button", { className: "btn btn-g mt-3", onClick: copy }, "\uB370\uC774\uD130 \uBC31\uC5C5 \uCF54\uB4DC \uBCF5\uC0AC"),
  show && /*#__PURE__*/React.createElement("textarea", { readOnly: true, value: show, className: "w-full h-20 mt-2 rounded-xl bg-panel border border-line p-2 text-[12px] font-num", onFocus: (e) => e.target.select() }), /*#__PURE__*/
  React.createElement("textarea", { value: code, onChange: (e) => setCode(e.target.value), placeholder: "\uBC31\uC5C5 \uCF54\uB4DC\uB97C \uC5EC\uAE30\uC5D0 \uBD99\uC5EC\uB123\uAE30", className: "w-full h-20 mt-3 rounded-xl bg-panel border border-line p-2 text-[13px] outline-none focus:border-stitch" }), /*#__PURE__*/
  React.createElement("button", { className: "btn btn-g mt-2", disabled: !code.trim(), onClick: load }, "\uCF54\uB4DC \uBD99\uC5EC\uB123\uAE30\uB85C \uBD88\uB7EC\uC624\uAE30"),
  msg && /*#__PURE__*/React.createElement("p", { className: "text-[13px] mt-2 text-[#c9d6cc]" }, msg));}
function StatRoll({ f, roll, rolls, onRoll }) {
  const P = f.type !== 'H',keys = P ? P_KEYS : H_KEYS,a = ARCH[f.arch],o = ovr({ type: P ? 'P' : 'H', r: roll.r });
  const Bars = ({ r, ks, main, title }) => /*#__PURE__*/React.createElement("div", { className: "mt-2" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mb-1" }, title), /*#__PURE__*/React.createElement(CatList, { type: ks === H_KEYS ? 'H' : 'P', r: r, open: "all", cols: 3, item: (k) => {const v = r[k],m = main.includes(k),t = roll.talent && roll.talent.k === k && title.includes(P ? '투수' : '타자');
      return /*#__PURE__*/React.createElement("div", { key: k }, /*#__PURE__*/React.createElement("div", { className: "flex justify-between text-[12px] gap-1" }, /*#__PURE__*/React.createElement("span", { className: `truncate ${m ? 'font-bold text-chalk' : 'text-mute'}` }, LABEL[k], m ? ' ★' : '', t ? ' ✦' : ''), /*#__PURE__*/React.createElement("span", { className: "font-num" }, v)), /*#__PURE__*/
      React.createElement("div", { className: "h-2 rounded-full bg-black/40 mt-1 overflow-hidden" }, /*#__PURE__*/React.createElement("div", { className: "h-full rounded-full", style: { width: `${Math.min(100, v / 55 * 100)}%`, background: t ? '#e9c25b' : m ? '#7fd18a' : '#5f7d6c' } })));} }));
  return /*#__PURE__*/React.createElement(Section, { title: "\uCD08\uAE30 \uB2A5\uB825\uCE58", hint: `★ ${a.name} 강점 · 다시 굴려 더 좋은 출발을 노려 보자` }, /*#__PURE__*/
  React.createElement("div", { className: "card p-4" }, /*#__PURE__*/React.createElement("div", { className: "flex items-center justify-between" }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uC2DC\uC791 OVR"), /*#__PURE__*/React.createElement("div", { className: "font-num text-[30px] leading-none" }, o)), /*#__PURE__*/
  React.createElement("button", { className: "btn btn-g !w-auto px-5", onClick: onRoll }, "\uD83C\uDFB2 \uB2E4\uC2DC \uAD74\uB9AC\uAE30", rolls > 0 ? ` (${rolls}회 굴림)` : '')),
  roll.talent && /*#__PURE__*/React.createElement("div", { className: "mt-3 text-[14px] font-bold text-gold" }, "\u2726 \uD0C0\uACE0\uB09C \uC7AC\uB2A5 \xB7 ", LABEL[roll.talent.k], " +", roll.talent.b), /*#__PURE__*/
  React.createElement(Bars, { r: roll.r, ks: keys, main: a.main, title: f.type === 'TW' ? '투수 능력치' : P ? '투수 능력치' : '타자 능력치' }),
  f.type === 'TW' && roll.hr && /*#__PURE__*/React.createElement(Bars, { r: roll.hr, ks: H_KEYS, main: ARCH[f.harch].main, title: "\uD0C0\uC790 \uB2A5\uB825\uCE58" }), /*#__PURE__*/
  React.createElement("div", { className: "text-[12px] text-mute mt-3" }, "\uB2E4\uC2DC \uAD74\uB9AC\uAE30\uB294 3\uBC88\uAE4C\uC9C0 \xB7 \uC720\uD615\uC774\uB098 \uC2A4\uD0C0\uC77C\uC744 \uBC14\uAFD4\uB3C4 \uAD74\uB9B0 \uACB0\uACFC\uB294 \uADF8\uB300\uB85C \uC801\uC6A9\uB41C\uB2E4")));}
function Create({ onDone, onBack, league }) {
  const [mode, setMode] = useState(null);const M = league === 'MLB',LL = league === 'NPB' || league === 'CPBL',JN = league === 'NPB';
  const [f, setF] = useState(() => ({ name: '', no: null, school: null, throws: 'R', bats: 'R', type: 'H', pos: 'SS', arch: 'five', team: null, look: avDefault(String(Math.random())), nat: league === 'NPB' ? 'jpn' : league === 'CPBL' ? 'twn' : 'usa', mroute: 'hs' }));
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const [roll, setRoll] = useState(null),[rolls, setRolls] = useState(0);
  const rkey = `${f.type}|${f.arch}|${f.harch || ''}`;
  useEffect(() => {if (!roll || roll.key !== rkey) setRoll(rollStats(f, roll && roll.dev));}, [rkey]); // 유형을 바꿔도 같은 주사위 결과를 유지
  const setType = (t) => setF((s) => ({ ...s, type: t, pos: t === 'H' ? 'SS' : 'SP', arch: t === 'H' ? 'five' : 'fire', hpos: 'RF', harch: 'slug' }));
  const ok = f.name.trim() && !!f.school && (mode === 2 ? !!f.team : !!f.no);
  if (!mode && M) return /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("button", { onClick: onBack, className: "text-mute text-sm h-11" }, "\u2190 \uCC98\uC74C\uC73C\uB85C"), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[34px] leading-tight" }, "\uD83C\uDDFA\uD83C\uDDF8 MLB \xB7 \uC2DC\uC791 \uC2DC\uC810 \uC120\uD0DD"), /*#__PURE__*/
  React.createElement("p", { className: "text-mute" }, "\uC5B4\uB5A4 \uAE38\uB85C \uBE45\uB9AC\uADF8\uC5D0 \uB3C4\uC804\uD560\uAE4C?"), /*#__PURE__*/
  React.createElement("div", { className: "space-y-3 mt-5" }, /*#__PURE__*/React.createElement("button", { className: "choice", onClick: () => setMode(1) }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[17px]" }, "\uBAA8\uB4DC 1 \xB7 \uCD9C\uC2E0 \uAD6D\uC801\uBCC4 \uC785\uB2E8 \uB8E8\uD2B8 (\uB9CC 16\uC138)"), /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mt-1" }, "\uBBF8\uAD6D\xB7\uCE90\uB098\uB2E4\xB7\uD478\uC5D0\uB974\uD1A0\uB9AC\uCF54\uB294 MLB \uC2E0\uC778 \uB4DC\uB798\uD504\uD2B8(\uACE0\uAD50 \uB610\uB294 NCAA),", '\n', "\uADF8 \uC678 17\uAC1C\uAD6D\uC740 \uAD6D\uC81C \uC544\uB9C8\uCD94\uC5B4 \uC790\uC720\uACC4\uC57D\uC73C\uB85C \uB9C8\uC774\uB108\uB9AC\uADF8\uBD80\uD130 \uC2DC\uC791\uD55C\uB2E4.")), /*#__PURE__*/
  React.createElement("button", { className: "choice", onClick: () => setMode(2) }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[17px]" }, "\uBAA8\uB4DC 2 \xB7 MLB 1\uB77C\uC6B4\uB354 Top 10 \uD53D \uB370\uBDD4 (\uB9CC 18\uC138)"), /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mt-1" }, "30\uAC1C \uAD6C\uB2E8 \uC911 \uD55C \uACF3\uC744 \uACE8\uB77C \uB4DC\uB798\uD504\uD2B8 Top 10\uC73C\uB85C \uC9C0\uBA85\uB41C\uB2E4.", '\n', "\uC218\uBC31\uB9CC \uB2EC\uB7EC \uC0AC\uC774\uB2DD \uBCF4\uB108\uC2A4\uB97C \uBC1B\uACE0 \uD2B8\uB9AC\uD50CA\uC5D0\uC11C \uC2DC\uC791\uD574 \uCD08\uACE0\uC18D \uCF5C\uC5C5\uC5D0 \uB3C4\uC804\uD55C\uB2E4.")))
  );
  if (!mode && LL) return /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("button", { onClick: onBack, className: "text-mute text-sm h-11" }, "\u2190 \uCC98\uC74C\uC73C\uB85C"), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[34px] leading-tight" }, JN ? '🇯🇵 NPB' : '🇹🇼 CPBL', " \xB7 \uC2DC\uC791 \uC2DC\uC810 \uC120\uD0DD"), /*#__PURE__*/
  React.createElement("p", { className: "text-mute" }, "\uC5B4\uB514\uC11C\uBD80\uD130 \uCEE4\uB9AC\uC5B4\uB97C \uC2DC\uC791\uD560\uAE4C?"), /*#__PURE__*/
  React.createElement("div", { className: "space-y-3 mt-5" }, /*#__PURE__*/React.createElement("button", { className: "choice", onClick: () => setMode(1) }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[17px]" }, "\uBAA8\uB4DC 1 \xB7 \uACE0\uAD50 1\uD559\uB144\uBD80\uD130 \uC2DC\uC791 (\uB9CC 16\uC138)"), /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mt-1" }, JN ? '봄·여름 고시엔에 도전하고 3학년 가을 NPB 드래프트를 기다린다.\n지명받지 못하면 대학 4년 뒤 다시 도전한다.' : '흑표기·옥산배에 도전하고 3학년 가을 CPBL 드래프트를 기다린다.\n지명받지 못하면 대학 4년 뒤 다시 도전한다.')), /*#__PURE__*/
  React.createElement("button", { className: "choice", onClick: () => setMode(2) }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[17px]" }, "\uBAA8\uB4DC 2 \xB7 \uC6D0\uD558\uB294 \uAD6C\uB2E8 ", JN ? '드래프트 1순위' : '드래프트 1라운드', " \uC9C0\uBA85 (\uB9CC 18\uC138)"), /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mt-1" }, "\uACE0\uAD50 \uC2DC\uC808\uC740 \uAC74\uB108\uB6F4\uB2E4.", '\n', "\uB4DC\uB798\uD504\uD2B8 \uC911\uACC4\uC5D0\uC11C \uB0B4\uAC00 \uACE0\uB978 \uAD6C\uB2E8\uC758 1\uB77C\uC6B4\uB4DC \uC9C0\uBA85\uC744 \uBC1B\uACE0 \uD504\uB85C\uC5D0 \uC785\uB2E8\uD55C\uB2E4.")))
  );
  if (!mode) return /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("button", { onClick: onBack, className: "text-mute text-sm h-11" }, "\u2190 \uCC98\uC74C\uC73C\uB85C"), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[34px] leading-tight" }, "\uC2DC\uC791 \uC2DC\uC810 \uC120\uD0DD"), /*#__PURE__*/
  React.createElement("p", { className: "text-mute" }, "\uC5B4\uB514\uC11C\uBD80\uD130 \uCEE4\uB9AC\uC5B4\uB97C \uC2DC\uC791\uD560\uAE4C?"), /*#__PURE__*/
  React.createElement("div", { className: "space-y-3 mt-5" }, /*#__PURE__*/React.createElement("button", { className: "choice", onClick: () => setMode(1) }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[17px]" }, "\uBAA8\uB4DC 1 \xB7 \uACE0\uAD50 1\uD559\uB144\uBD80\uD130 \uC2DC\uC791 (\uB9CC 16\uC138)"), /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mt-1" }, "\uACE0\uAD50 3\uB144\uC744 \uC9C1\uC811 \uBCF4\uB0B4\uACE0 \uB4DC\uB798\uD504\uD2B8, \uB300\uD559, \uB3C5\uB9BD\uB9AC\uADF8\uAE4C\uC9C0 \uBAA8\uB4E0 \uAC08\uB9BC\uAE38\uC744 \uACAA\uB294\uB2E4.")), /*#__PURE__*/
  React.createElement("button", { className: "choice", onClick: () => setMode(2) }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[17px]" }, "\uBAA8\uB4DC 2 \xB7 \uC6D0\uD558\uB294 \uAD6C\uB2E8 1\uB77C\uC6B4\uB354 \uB370\uBDD4 (\uB9CC 18\uC138)"), /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mt-1" }, "\uACE0\uAD50 \uC2DC\uC808\uC740 \uAC74\uB108\uB6F4\uB2E4.", '\n', "\uC2E0\uC778 \uB4DC\uB798\uD504\uD2B8 \uC911\uACC4\uC5D0\uC11C \uB0B4\uAC00 \uACE0\uB978 \uAD6C\uB2E8\uC758 1\uB77C\uC6B4\uB4DC \uC9C0\uBA85\uC744 \uBC1B\uACE0 \uD504\uB85C 1\uB144 \uCC28\uB97C \uC2DC\uC791\uD55C\uB2E4.")))
  );
  const archs = Object.entries(ARCH).filter(([, a]) => a.type === (f.type === 'H' ? 'H' : 'P')),harchs = Object.entries(ARCH).filter(([, a]) => a.type === 'H');
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("button", { onClick: onBack, className: "text-mute text-sm h-11" }, "\u2190 \uCC98\uC74C\uC73C\uB85C"), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[34px] leading-tight" }, "\uC120\uC218 \uB4F1\uB85D"), /*#__PURE__*/
  React.createElement("button", { onClick: () => setMode(null), className: "text-mute text-sm h-11 ml-4" }, "\u2190 \uBAA8\uB4DC \uB2E4\uC2DC \uACE0\uB974\uAE30"), /*#__PURE__*/
  React.createElement("p", { className: "text-mute" }, LL ? mode === 2 ? `만 18세, ${league} 드래프트 당일.\n희망 구단이 1라운드에서 내 이름을 부른다.` : `만 16세, ${JN ? '일본' : '대만'} 고등학교 1학년 봄.\n모든 전설은 여기서 시작된다.` : M ? mode === 2 ? '만 18세, MLB 드래프트 당일.\n희망 구단이 Top 10 픽으로 내 이름을 부른다.' : '출신 국적에 따라 빅리그로 가는 길이 달라진다.\n꿈의 무대까지, 계단을 하나씩 오르자.' : mode === 2 ? '만 18세, 신인 드래프트 당일.\n희망 구단이 1라운드에서 내 이름을 부른다.' : '만 16세, 고등학교 1학년 봄.\n모든 전설은 여기서 시작된다.'),
  M && mode === 2 && /*#__PURE__*/React.createElement(Section, { title: "\uD76C\uB9DD \uAD6C\uB2E8", hint: "\uB4DC\uB798\uD504\uD2B8 1\uB77C\uC6B4\uB4DC 1~10\uC21C\uC704 \uC911 \uD55C \uC790\uB9AC\uC5D0\uC11C \uC774 \uAD6C\uB2E8\uC774 \uB098\uB97C \uC9C0\uBA85\uD55C\uB2E4." }, /*#__PURE__*/React.createElement("div", { className: "space-y-3" }, ['AL 동부', 'AL 중부', 'AL 서부', 'NL 동부', 'NL 중부', 'NL 서부'].map((dv) => /*#__PURE__*/React.createElement("div", { key: dv }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mb-1.5" }, dv), /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-2 gap-2" }, MLB.filter((t) => t.div === dv).map((t) => /*#__PURE__*/React.createElement("button", { key: t.id, onClick: () => set('team', t.id), className: `chip h-11 ${f.team === t.id ? 'on' : ''}`, style: f.team === t.id ? { background: t.c1, borderColor: t.c2, color: '#fff' } : {} }, t.name))))))),
  LL && mode === 2 && /*#__PURE__*/React.createElement(Section, { title: "\uD76C\uB9DD \uAD6C\uB2E8", hint: JN ? '드래프트 1라운드에서 이 구단이 나를 지명한다.' : '드래프트 1라운드에서 이 구단이 나를 지명한다.' }, /*#__PURE__*/React.createElement("div", { className: "space-y-3" }, (JN ? ['센트럴', '퍼시픽'] : ['CPBL']).map((dv) => /*#__PURE__*/React.createElement("div", { key: dv }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mb-1.5" }, JN ? dv + ' 리그' : '6개 구단'), /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-2 gap-2" }, (JN ? NPB.filter((t) => t.lg === dv) : CPBL).map((t) => /*#__PURE__*/React.createElement("button", { key: t.id, onClick: () => set('team', t.id), className: `chip h-11 ${f.team === t.id ? 'on' : ''}`, style: f.team === t.id ? { background: t.c1, borderColor: t.c2, color: '#fff' } : {} }, t.name))))))),
  M && /*#__PURE__*/React.createElement(MlbNatPick, { f: f, set: set, mode: mode }),
  (M || LL) && /*#__PURE__*/React.createElement(MlbSchoolPick, { f: f, set: set, mode: mode }),
  !M && !LL && mode === 2 && /*#__PURE__*/React.createElement(Section, { title: "\uD76C\uB9DD \uAD6C\uB2E8", hint: "1\uB77C\uC6B4\uB4DC 1~10\uC21C\uC704 \uC911 \uD55C \uC790\uB9AC\uC5D0\uC11C \uC774 \uAD6C\uB2E8\uC774 \uB098\uB97C \uC9C0\uBA85\uD55C\uB2E4." }, /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-2 gap-2" }, TEAMS.slice().sort((x, y) => x.name.localeCompare(y.name, 'ko')).map((t) => /*#__PURE__*/React.createElement("button", { key: t.id, onClick: () => set('team', t.id), className: `chip h-11 ${f.team === t.id ? 'on' : ''}`, style: f.team === t.id ? { background: t.c1, borderColor: t.c2, color: '#fff' } : {} }, t.name)))), /*#__PURE__*/
  React.createElement(Section, { title: "\uC774\uB984" }, /*#__PURE__*/React.createElement("input", { value: f.name, maxLength: 8, onChange: (e) => set('name', e.target.value), placeholder: "\uC774\uB984 \uB610\uB294 \uB2C9\uB124\uC784 (\uCD5C\uB300 8\uC790)", className: "w-full h-12 rounded-xl bg-panel border border-line px-4 text-[16px] outline-none focus:border-stitch" })), /*#__PURE__*/
  React.createElement(LookEditor, { look: f.look, tid: mode === 2 ? f.team : null, onChange: (v) => set('look', v), c: mode === 2 && f.team ? TEAM[f.team] : { c1: '#2f6b4f', c2: '#e9c25b' }, no: mode === 2 ? null : f.no, age: mode === 2 ? 18 : 16 }),
  !M && !LL && /*#__PURE__*/React.createElement(Section, { title: "\uCD9C\uC2E0 \uACE0\uB4F1\uD559\uAD50", hint: '어느 학교를 골라도 출발선은 같다.\n그다음은 너의 몫.' }, /*#__PURE__*/
  React.createElement("div", { className: "space-y-3" }, REGIONS.map((r) => /*#__PURE__*/React.createElement("div", { key: r.r }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mb-1.5" }, r.r === '경기' ? '경기도' : r.r), /*#__PURE__*/React.createElement("div", { className: "flex flex-wrap gap-2" }, r.s.map((s) => /*#__PURE__*/React.createElement("button", { key: s, onClick: () => set('school', s), className: `chip px-4 h-11 ${f.school === s ? 'on' : ''}` }, s))))))), /*#__PURE__*/
  React.createElement(Section, { title: "\uD3EC\uC9C0\uC158 \uC720\uD615" }, /*#__PURE__*/React.createElement(Seg, { opts: [['P', '투수'], ['H', '타자'], ['TW', '투타겸업']], value: f.type, onChange: setType }), f.type === 'TW' && /*#__PURE__*/React.createElement("p", { className: "text-[13px] text-mute mt-2" }, "\uD22C\uC218\uC640 \uD0C0\uC790 \uB2A5\uB825\uCE58\uB97C \uD568\uAED8 \uD0A4\uC6B4\uB2E4.", '\n', "\uC131\uC7A5\uC740 \uB098\uB258\uC5B4 \uB354\uB514\uACE0, \uD504\uB85C\uC5D0\uC11C \uB458 \uB2E4 \uC0B4\uC544\uB0A8\uC744 \uD655\uB960\uC740 \uADF9\uD788 \uB0AE\uB2E4.")), /*#__PURE__*/
  React.createElement(Section, { title: f.type === 'H' ? '초기 포지션' : f.type === 'TW' ? '투수 보직' : '초기 보직' }, f.type !== 'H' ? /*#__PURE__*/React.createElement(Seg, { opts: [['SP', '선발'], ['RP', '불펜']], value: f.pos, onChange: (v) => set('pos', v) }) : /*#__PURE__*/
  React.createElement("div", { className: "grid grid-cols-4 gap-2" }, H_POS.map((p) => /*#__PURE__*/React.createElement("button", { key: p, onClick: () => set('pos', p), className: `chip h-11 ${f.pos === p ? 'on' : ''}` }, POS[p])))), /*#__PURE__*/
  React.createElement(Section, { title: f.type === 'TW' ? '투수 스타일' : '플레이 스타일' }, /*#__PURE__*/React.createElement("div", { className: "space-y-2" }, archs.map(([k, a]) => /*#__PURE__*/React.createElement("button", { key: k, onClick: () => set('arch', k), className: `choice ${f.arch === k ? 'on' : ''}` }, /*#__PURE__*/React.createElement("div", { className: "font-bold" }, a.name), /*#__PURE__*/React.createElement("div", { className: "text-sm text-mute" }, a.desc, '\n', "\uAC15\uC810 ", a.main.map((x) => LABEL[x]).join('·'), a.fast ? `\n기본 패스트볼 ${a.fast}` : '', a.util ? '\n내야 전 포지션 소화' : ''))))),
  f.type === 'TW' && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Section, { title: "\uD0C0\uC790 \uD3EC\uC9C0\uC158" }, /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-4 gap-2" }, H_POS.map((p) => /*#__PURE__*/React.createElement("button", { key: p, onClick: () => set('hpos', p), className: `chip h-11 ${f.hpos === p ? 'on' : ''}` }, POS[p])))), /*#__PURE__*/
  React.createElement(Section, { title: "\uD0C0\uC790 \uC2A4\uD0C0\uC77C" }, /*#__PURE__*/React.createElement("div", { className: "space-y-2" }, harchs.map(([k, a]) => /*#__PURE__*/React.createElement("button", { key: k, onClick: () => set('harch', k), className: `choice ${f.harch === k ? 'on' : ''}` }, /*#__PURE__*/React.createElement("div", { className: "font-bold" }, a.name), /*#__PURE__*/React.createElement("div", { className: "text-sm text-mute" }, a.desc, '\n', "\uAC15\uC810 ", a.main.map((x) => LABEL[x]).join('·'), a.fast ? `\n기본 패스트볼 ${a.fast}` : '', a.util ? '\n내야 전 포지션 소화' : '')))))),
  roll && roll.key === rkey && /*#__PURE__*/React.createElement(StatRoll, { f: f, roll: roll, rolls: rolls, onRoll: () => {setRoll(rollStats(f));setRolls((x) => x + 1);} }), /*#__PURE__*/
  React.createElement(Section, { title: "\uD22C\uAD6C \uC190" }, /*#__PURE__*/React.createElement(Seg, { opts: [['R', '우투'], ['L', '좌투']], value: f.throws, onChange: (v) => set('throws', v) })), /*#__PURE__*/
  React.createElement(Section, { title: "\uD0C0\uACA9 \uC190" }, /*#__PURE__*/React.createElement(Seg, { opts: [['R', '우타'], ['L', '좌타'], ['S', '양타']], value: f.bats, onChange: (v) => set('bats', v) })),
  mode === 1 && /*#__PURE__*/React.createElement(Section, { title: M ? '아마추어 시절 등번호' : '고교 등번호', hint: f.no ? `선택: ${f.no}번` : '1~99번 중 자유롭게' }, /*#__PURE__*/React.createElement(NumberGrid, { value: f.no, onChange: (v) => set('no', v) }))
  ), /*#__PURE__*/
  React.createElement(BottomBar, null, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", disabled: !ok, onClick: () => onDone({ ...f, name: f.name.trim(), no: f.no || ri(1, 99), roll }, mode) }, LL ? ok ? mode === 2 ? `${TEAM[f.team].name} 1라운드 지명 중계 보기` : `${f.school} 입학하기` : mode === 2 ? '이름 · 학교 · 희망 구단을 정해 주세요' : '이름 · 학교 · 등번호를 정해 주세요' : M ? ok ? mode === 2 ? `${TEAM[f.team].name} Top 10 지명 중계 보기` : '커리어 시작하기' : mode === 2 ? '이름 · 국적 · 학교 · 희망 구단을 정해 주세요' : '이름 · 국적 · 학교 · 등번호를 정해 주세요' : ok ? mode === 2 ? `${TEAM[f.team].name} 1라운드 지명 중계 보기` : `${f.school} 입학하기` : mode === 2 ? '이름 · 학교 · 희망 구단을 정해 주세요' : '이름 · 학교 · 등번호를 정해 주세요')));}

// MLB 모드: WBC 20개국 국적 선택 + 국적별 입단 루트 안내
function MlbNatPick({ f, set, mode }) {const N = NAT_BY[f.nat] || NAT_BY.usa,draft = N.route === 'draft',rk = LATIN.has(N.id) ? '도미니칸 서머리그' : '애리조나 컴플렉스리그';
  return /*#__PURE__*/React.createElement(Section, { title: "\uCD9C\uC2E0 \uAD6D\uC801", hint: "WBC \uCC38\uAC00 20\uAC1C\uAD6D \uC911\uC5D0\uC11C \uACE0\uB978\uB2E4. \uAD6D\uAC00\uB300\uD45C\uB85C WBC\xB7\uC62C\uB9BC\uD53D\uC5D0 \uB098\uC120\uB2E4." }, /*#__PURE__*/
  React.createElement("select", { value: f.nat, onChange: (e) => {set('nat', e.target.value);set('school', null);}, className: "w-full h-12 rounded-xl bg-panel border border-line px-3 text-[16px] text-chalk outline-none focus:border-stitch" }, WBC_NATS.map(([id, fl, nm]) => /*#__PURE__*/React.createElement("option", { key: id, value: id }, fl, " ", nm))),
  mode === 2 ? /*#__PURE__*/React.createElement("div", { className: "card p-4 mt-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uC785\uB2E8 \uB8E8\uD2B8 \xB7 MLB 1\uB77C\uC6B4\uB354 Top 10 \uD53D"), /*#__PURE__*/React.createElement("p", { className: "text-[14px] mt-1" }, "\uB9CC 18\uC138 \uD2B9\uAE09 \uC720\uB9DD\uC8FC\uB85C \uC218\uBC31\uB9CC \uB2EC\uB7EC \uC0AC\uC774\uB2DD \uBCF4\uB108\uC2A4\uB97C \uBC1B\uACE0 \uC785\uB2E8\uD55C\uB2E4.", '\n', "\uD2B8\uB9AC\uD50CA\uC5D0\uC11C \uC2DC\uC791\uD574 \uCD08\uACE0\uC18D \uBE45\uB9AC\uADF8 \uCF5C\uC5C5\uC5D0 \uB3C4\uC804\uD55C\uB2E4.")) :
  draft ? /*#__PURE__*/React.createElement("div", { className: "card p-4 mt-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uC785\uB2E8 \uB8E8\uD2B8 \xB7 MLB \uC2E0\uC778 \uB4DC\uB798\uD504\uD2B8"), /*#__PURE__*/
  React.createElement("div", { className: "mt-2" }, /*#__PURE__*/React.createElement(Seg, { opts: [['hs', '고교 시니어 루트'], ['ncaa', 'NCAA 대학 루트']], value: f.mroute, onChange: (v) => {set('mroute', v);set('school', null);} })), /*#__PURE__*/
  React.createElement("p", { className: "text-[14px] mt-2" }, f.mroute === 'ncaa' ? '만 18세 NCAA 대학 입학 → 3학년 종료 후 만 21세 MLB 드래프트 → 싱글A부터 시작' : '만 16세 고교 입학 → 만 18세 시니어 시즌 후 MLB 드래프트 → 루키/싱글A → 더블A → 트리플A')) : /*#__PURE__*/
  React.createElement("div", { className: "card p-4 mt-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uC785\uB2E8 \uB8E8\uD2B8 \xB7 \uAD6D\uC81C \uC544\uB9C8\uCD94\uC5B4 \uC790\uC720\uACC4\uC57D (International Signing)"), /*#__PURE__*/React.createElement("p", { className: "text-[14px] mt-1" }, `만 16세 ${N.name} 아마추어로 시작한다. 만 16~18세 겨울에 자국 프로 대신 MLB 구단과 직접 계약한다.`, '\n', `${rk} → 싱글A → 더블A → 트리플A를 뚫어야 하는 마이너리그 생존기. 낯선 언어와 문화에도 적응해야 한다.`))
  );}
// MLB 모드: 국적별 출신 학교 선택 (대한민국은 KBO와 같은 지역별 고교 목록, NCAA 루트는 대학 선택)
function MlbSchoolPick({ f, set, mode }) {const N = NAT_BY[f.nat] || NAT_BY.usa,nc = mode !== 2 && N.route === 'draft' && f.mroute === 'ncaa',L = mSchools(N.id, nc ? 'ncaa' : '');
  const chip = (s) => /*#__PURE__*/React.createElement("button", { key: s, onClick: () => set('school', s), className: `chip px-4 h-11 ${f.school === s ? 'on' : ''}` }, s);
  return /*#__PURE__*/React.createElement(Section, { title: nc ? '진학할 NCAA 대학' : '출신 학교', hint: '어느 학교를 골라도 출발선은 같다.\n그다음은 너의 몫.' },
  (N.id === 'kor' || M_REG[N.id]) && !nc ? /*#__PURE__*/React.createElement("div", { className: "space-y-3" }, (N.id === 'kor' ? REGIONS : M_REG[N.id]).map((r) => /*#__PURE__*/React.createElement("div", { key: r.r }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mb-1.5" }, r.r === '경기' ? '경기도' : r.r), /*#__PURE__*/React.createElement("div", { className: "flex flex-wrap gap-2" }, r.s.map(chip))))) : /*#__PURE__*/
  React.createElement("div", { className: "flex flex-wrap gap-2" }, L.map(chip)));}
// [새로 시작] → 리그 선택
function LeaguePick({ onPick, onBack }) {
  return /*#__PURE__*/React.createElement("div", { className: "min-h-screen" }, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("button", { className: "text-mute mt-12", onClick: onBack }, "\u2190 \uB85C\uBE44\uB85C"), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[34px] mt-2" }, "\uB9AC\uADF8 \uC120\uD0DD"), /*#__PURE__*/React.createElement("p", { className: "text-mute" }, "\uC5B4\uB290 \uBB34\uB300\uC5D0\uC11C \uCEE4\uB9AC\uC5B4\uB97C \uC2DC\uC791\uD560\uAE4C?"), /*#__PURE__*/
  React.createElement("div", { className: "space-y-3 mt-5" }, /*#__PURE__*/
  React.createElement("button", { className: "choice !p-5", onClick: () => onPick('KBO') }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uD55C\uAD6D \uD504\uB85C\uC57C\uAD6C"), /*#__PURE__*/React.createElement("div", { className: "font-bold text-[22px] mt-0.5" }, "\uD83C\uDDF0\uD83C\uDDF7 KBO \uB9AC\uADF8"), /*#__PURE__*/
  React.createElement("div", { className: "text-[14px] text-mute mt-1.5" }, "10\uAC1C \uAD6C\uB2E8 \xB7 \uACE0\uAD50 1\uD559\uB144(\uB9CC 16\uC138) \uB610\uB294 KBO 1\uB77C\uC6B4\uB354\uB85C \uC2DC\uC791\uD55C\uB2E4.", '\n', "\uBCD1\uC5ED, FA, \uD3EC\uC2A4\uD305 \uD574\uC678 \uC9C4\uCD9C\uAE4C\uC9C0 \uACAA\uB294\uB2E4.")), /*#__PURE__*/
  React.createElement("button", { className: "choice !p-5", onClick: () => onPick('MLB') }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uBA54\uC774\uC800\uB9AC\uADF8"), /*#__PURE__*/React.createElement("div", { className: "font-bold text-[22px] mt-0.5" }, "\uD83C\uDDFA\uD83C\uDDF8 MLB"), /*#__PURE__*/
  React.createElement("div", { className: "text-[14px] text-mute mt-1.5" }, "30\uAC1C \uAD6C\uB2E8 \xB7 WBC 20\uAC1C\uAD6D \uAD6D\uC801 \uC911 \uD558\uB098\uB85C \uC2DC\uC791\uD55C\uB2E4.", '\n', "\uB9C8\uC774\uB108\uB9AC\uADF8\uB97C \uB6AB\uACE0 \uC11C\uBE44\uC2A4 \uD0C0\uC784, \uC5F0\uBD09 \uC870\uC815, FA, \uCFE0\uD37C\uC2A4\uD0C0\uC6B4\uAE4C\uC9C0 \uB3C4\uC804\uD55C\uB2E4.")), /*#__PURE__*/
  React.createElement("button", { className: "choice !p-5", onClick: () => onPick('NPB') }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uC77C\uBCF8 \uD504\uB85C\uC57C\uAD6C"), /*#__PURE__*/React.createElement("div", { className: "font-bold text-[22px] mt-0.5" }, "\uD83C\uDDEF\uD83C\uDDF5 NPB"), /*#__PURE__*/
  React.createElement("div", { className: "text-[14px] text-mute mt-1.5" }, "12\uAC1C \uAD6C\uB2E8 \xB7 \uC77C\uBCF8 \uAD6D\uC801 \xB7 \uACE0\uC2DC\uC5D4 \uCD9C\uC2E0(\uB9CC 16\uC138) \uB610\uB294 \uB4DC\uB798\uD504\uD2B8 1\uC21C\uC704\uB85C \uC2DC\uC791\uD55C\uB2E4.", '\n', "\uB2C8\uAD70\uC744 \uB6AB\uACE0 \uAD6D\uB0B4 FA, \uD3EC\uC2A4\uD305\xB7\uD574\uC678 FA\uB85C \uBA54\uC774\uC800\uB9AC\uADF8, \uC0AC\uC640\uBB34\uB77C\uC0C1, \uC57C\uAD6C\uC804\uB2F9\uAE4C\uC9C0 \uB3C4\uC804\uD55C\uB2E4.")), /*#__PURE__*/
  React.createElement("button", { className: "choice !p-5", onClick: () => onPick('CPBL') }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uB300\uB9CC \uD504\uB85C\uC57C\uAD6C"), /*#__PURE__*/React.createElement("div", { className: "font-bold text-[22px] mt-0.5" }, "\uD83C\uDDF9\uD83C\uDDFC CPBL"), /*#__PURE__*/
  React.createElement("div", { className: "text-[14px] text-mute mt-1.5" }, "6\uAC1C \uAD6C\uB2E8 \xB7 \uB300\uB9CC \uAD6D\uC801 \xB7 \uACE0\uAD50 1\uD559\uB144(\uB9CC 16\uC138) \uB610\uB294 \uB4DC\uB798\uD504\uD2B8 1\uB77C\uC6B4\uB354\uB85C \uC2DC\uC791\uD55C\uB2E4.", '\n', "\uD0C0\uACA9\uC804 \uBB34\uB300\uC5D0\uC11C 3\uC2DC\uC98C \uC774\uC0C1 \uD65C\uC57D\uD558\uBA74 \uAD6C\uB2E8 \uD5C8\uB77D\uC744 \uBC1B\uC544 \uC77C\uBCF8\xB7\uBBF8\uAD6D \uC9C4\uCD9C\uC5D0 \uB3C4\uC804\uD55C\uB2E4.")))
  ));}
// MLB 레전드 키우기: 은퇴 레전드 업데이트 전까지 잠금
function MlbLegendLocked({ onBack, league }) {const LN = league || 'MLB';
  return /*#__PURE__*/React.createElement("div", { className: "min-h-screen" }, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("button", { className: "text-mute mt-12", onClick: onBack }, "\u2190 \uD50C\uB808\uC774 \uBC29\uC2DD \uB2E4\uC2DC \uACE0\uB974\uAE30"), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[34px] mt-2" }, "\uD83D\uDC51 \uB808\uC804\uB4DC \uD0A4\uC6B0\uAE30 \xB7 ", LN), /*#__PURE__*/
  React.createElement("section", { className: "card p-5 mt-4 text-center" }, /*#__PURE__*/React.createElement("div", { className: "text-[40px]", "aria-hidden": "true" }, "\uD83D\uDD12"), /*#__PURE__*/React.createElement("div", { className: "font-bold text-[20px] mt-1" }, "\uACF5\uAC1C \uC608\uC815"), /*#__PURE__*/React.createElement("p", { className: "text-[14px] text-mute mt-1" }, "\uC740\uD1F4 \uB808\uC804\uB4DC \uC5C5\uB370\uC774\uD2B8 \uC900\uBE44 \uC911"), /*#__PURE__*/
  React.createElement("p", { className: "text-[14px] mt-3" }, LN, " \uB808\uC804\uB4DC \uD0A4\uC6B0\uAE30\uB294 \uD604\uC5ED \uC120\uC218\uB97C \uC81C\uC678\uD558\uACE0, \uC740\uD1F4\uD55C \uB808\uC804\uB4DC \uC120\uC218 \uC704\uC8FC\uB85C \uC5C5\uB370\uC774\uD2B8\uB420 \uC608\uC815\uC774\uC5D0\uC694.", '\n', "\uC9C0\uAE08\uC740 \uCEE4\uB9AC\uC5B4 \uBAA8\uB4DC\uB85C ", LN, "\uC5D0 \uB3C4\uC804\uD574 \uC8FC\uC138\uC694.")), /*#__PURE__*/
  React.createElement("div", { className: "grid grid-cols-3 gap-2 mt-4" }, [0, 1, 2].map((i) => /*#__PURE__*/React.createElement("div", { key: i, className: "card h-28 grid place-items-center opacity-50" }, /*#__PURE__*/React.createElement("div", { className: "text-center" }, /*#__PURE__*/React.createElement(Lock, { s: 18 }), /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute mt-1" }, "\uACF5\uAC1C \uC608\uC815")))))
  ));}

// ---------- 공통 헤더 ----------
function stageIdx(g) {if (g.stage === 'season') return 0;if (g.stage === 'report') return 1;if (g.stage === 'camp') return 2;return 3;}
// 언어 · 화면 모드 선택 (우측 상단) · 선택은 브라우저에 저장
const THEMES = [['system', '시스템 모드', '◐'], ['light', '라이트 모드', '☀️'], ['dark', '다크 모드', '🌙']];
// ☰ 메뉴: 언어 · 화면 모드 · 홈으로 · 세이브 코드 생성 (기기 간 이어하기)
function MenuBtn({ fixed, onHome, getSave, onQuit }) {const [open, setOpen] = useState(false),[view, setView] = useState(''),[l, setL] = useState(LANG),[t, setT] = useState(typeof THEME !== 'undefined' ? THEME : 'dark'),[code, setCode] = useState(''),[msg, setMsg] = useState(''),ta = useRef(null),[cid, setCid] = useState(csGet()),[cmsg, setCmsg] = useState(''),[cbusy, setCbusy] = useState(false);
  const close = () => {setOpen(false);setView('');setCode('');setMsg('');setCmsg('');};
  const curSave = () => {const s = getSave ? getSave() : undefined;return s && s.phase !== 'ended' ? s : s ? null : undefined;};
  const cloudSave = async (id) => {setCbusy(true);setCmsg('');try {await csPush(id, curSave());setCmsg('서버에 저장했어요. 이제 진행할 때마다 자동으로 저장돼요.');} catch (e) {CS.st = 'fail';setCmsg(csErr(e));}setCbusy(false);};
  const cloudNew = () => {const id = csNew();csSet(id);setCid(id);cloudSave(id);};
  const cloudCopy = async () => {try {await navigator.clipboard.writeText(csFmt(cid));setCmsg('코드를 복사했어요. 카톡 나와의 채팅 등에 꼭 적어 두세요.');} catch (e) {setCmsg('자동 복사가 막혀 있어요. 위 코드를 직접 적어 두세요.');}};
  const cloudOff = () => {csSet('');setCid('');setCmsg('이 브라우저에서 연결을 해제했어요. 서버의 기록은 코드로 다시 불러올 수 있어요.');};
  const gen = async () => {setView('code');setCode('');setMsg('');try {const s = getSave ? getSave() : undefined;setCode(await makeSaveCode(s && s.phase !== 'ended' ? s : s ? null : undefined));} catch (e) {setMsg('코드를 만들지 못했어요. 다시 시도해 주세요.');}};
  const copy = async () => {try {await navigator.clipboard.writeText(code);setMsg('복사했어요. 다른 기기의 [게임 시작 → 코드 붙여넣기]에 넣으면 이 시점부터 이어져요.');} catch (e) {if (ta.current) {ta.current.focus();ta.current.select();}setMsg('자동 복사가 막혀 있어요. 위 코드를 길게 눌러 직접 복사해 주세요.');}};
  const Row = ({ ic, label, onClick, on, sub }) => /*#__PURE__*/React.createElement("button", { onClick: onClick, className: `w-full flex items-center gap-3 px-4 h-12 text-left text-[15px] font-bold ${on ? 'bg-black/20' : ''}` }, /*#__PURE__*/React.createElement("span", { "aria-hidden": "true", className: "w-6 text-center" }, ic), /*#__PURE__*/React.createElement("span", { className: "flex-1" }, label), sub && /*#__PURE__*/React.createElement("span", { translate: "no", className: "text-[12px] text-mute font-normal" }, sub), /*#__PURE__*/React.createElement("span", { "aria-hidden": "true", className: "text-mute text-[12px]" }, on ? '▴' : '▾'));
  const th = THEMES.find((x) => x[0] === t) || THEMES[0];
  return /*#__PURE__*/React.createElement("div", { className: fixed ? 'fixed top-3 right-3 z-40' : 'relative shrink-0' }, /*#__PURE__*/
  React.createElement("button", { onClick: () => open ? close() : setOpen(true), "aria-label": "\uBA54\uB274", "aria-expanded": open, className: `h-10 px-3 rounded-full border border-line ${fixed ? 'bg-panel/90 backdrop-blur' : 'bg-panel'} flex items-center gap-1.5 text-[14px] font-bold` }, /*#__PURE__*/React.createElement("span", { "aria-hidden": "true", className: "text-[18px] leading-none" }, "\u2630"), fixed && /*#__PURE__*/React.createElement("span", null, "\uBA54\uB274")),
  open && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", { className: "fixed inset-0 z-40", onClick: close, "aria-hidden": "true" }), /*#__PURE__*/
  React.createElement("div", { role: "menu", className: "absolute right-0 top-12 z-50 w-[min(300px,calc(100vw-24px))] card overflow-hidden shadow-2xl rise" }, /*#__PURE__*/
  React.createElement(Row, { ic: "\uD83C\uDF10", label: "\uC5B8\uC5B4 \uC120\uD0DD", sub: (LANGS.find((x) => x[0] === l) || [])[1], on: view === 'lang', onClick: () => setView(view === 'lang' ? '' : 'lang') }),
  view === 'lang' && /*#__PURE__*/React.createElement("div", { translate: "no", className: "px-4 pb-3 grid grid-cols-2 gap-1.5" }, LANGS.map(([k, nm]) => /*#__PURE__*/React.createElement("button", { key: k, onClick: () => {setLang(k);setL(k);}, className: `chip h-9 text-[13px] ${l === k ? 'on' : ''}` }, nm))), /*#__PURE__*/
  React.createElement("div", { className: "h-px bg-line" }), /*#__PURE__*/
  React.createElement(Row, { ic: th[2], label: "\uD654\uBA74 \uBAA8\uB4DC \uC120\uD0DD", on: view === 'theme', onClick: () => setView(view === 'theme' ? '' : 'theme') }),
  view === 'theme' && /*#__PURE__*/React.createElement("div", { className: "px-4 pb-3 grid grid-cols-3 gap-1.5" }, THEMES.map(([k, nm, ic]) => /*#__PURE__*/React.createElement("button", { key: k, onClick: () => {setTheme(k);setT(k);}, className: `chip h-9 text-[13px] ${t === k ? 'on' : ''}` }, ic, " ", nm))), /*#__PURE__*/
  React.createElement("div", { className: "h-px bg-line" }), /*#__PURE__*/
  React.createElement("button", { disabled: !onHome, onClick: () => {close();onHome && onHome();}, className: "w-full flex items-center gap-3 px-4 h-12 text-left text-[15px] font-bold disabled:opacity-40" }, /*#__PURE__*/React.createElement("span", { "aria-hidden": "true", className: "w-6 text-center" }, "\uD83C\uDFE0"), /*#__PURE__*/React.createElement("span", { className: "flex-1" }, "\uD648 \uD654\uBA74\uC73C\uB85C \uC774\uB3D9")), /*#__PURE__*/
  React.createElement("div", { className: "h-px bg-line" }), /*#__PURE__*/
  React.createElement(Row, { ic: "\u2601\uFE0F", label: "\uC774\uC5B4\uD558\uAE30 \uCF54\uB4DC", sub: cid ? csFmt(cid) : '', on: view === 'cloud', onClick: () => {setCmsg('');setView(view === 'cloud' ? '' : 'cloud');} }),
  view === 'cloud' && /*#__PURE__*/React.createElement("div", { className: "px-4 pb-4" }, /*#__PURE__*/React.createElement("p", { className: "text-[12px] text-mute" }, '진행 상황을 서버에 자동 저장해요. 카톡·크롬·사파리·다른 기기 어디서든 [게임 시작 → 코드로 이어하기]에 이 코드를 넣으면 이어져요.'),
  cid ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", { translate: "no", className: "mt-2 rounded-xl bg-black/20 border border-line py-3 text-center font-num text-[24px] tracking-widest select-all" }, csFmt(cid)),
    /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-2 gap-2 mt-2" }, /*#__PURE__*/React.createElement("button", { onClick: cloudCopy, className: "btn btn-g !h-11" }, '📋 복사'), /*#__PURE__*/React.createElement("button", { disabled: cbusy, onClick: () => cloudSave(cid), className: "btn btn-p !h-11" }, cbusy ? '저장 중…' : '지금 저장')),
    /*#__PURE__*/React.createElement("p", { className: "text-[11px] text-mute mt-2" }, CS.st === 'fail' ? '⚠️ 마지막 서버 저장에 실패했어요.' : CS.last ? '마지막 서버 저장: ' + new Date(CS.last).toLocaleTimeString() : '', ' ', /*#__PURE__*/React.createElement("button", { onClick: cloudOff, className: "underline" }, '이 브라우저에서 연결 해제'))) :
  /*#__PURE__*/React.createElement("button", { disabled: cbusy, onClick: cloudNew, className: "btn btn-p mt-2 !h-11" }, cbusy ? '만드는 중…' : '☁️ 이어하기 코드 만들기'),
  cmsg && /*#__PURE__*/React.createElement("p", { className: "text-[12px] mt-2" }, cmsg), /*#__PURE__*/React.createElement("p", { className: "text-[11px] text-mute mt-1" }, '코드를 아는 사람은 누구나 이 기록을 불러올 수 있으니 남에게 알려 주지 마세요.')), /*#__PURE__*/
  React.createElement("div", { className: "h-px bg-line" }), /*#__PURE__*/
  React.createElement(Row, { ic: "\uD83D\uDCBE", label: "\uC138\uC774\uBE0C \uCF54\uB4DC \uC0DD\uC131", on: view === 'code', onClick: () => view === 'code' ? setView('') : gen() }),
  view === 'code' && /*#__PURE__*/React.createElement("div", { className: "px-4 pb-4" }, /*#__PURE__*/React.createElement("p", { className: "text-[12px] text-mute" }, "\uC9C4\uD589 \uC911\uC778 \uCEE4\uB9AC\uC5B4\uC640 \uBA85\uC608\uC758 \uC804\uB2F9\uC744 \uC554\uD638\uD654\uB41C \uCF54\uB4DC \uD55C \uC904\uB85C \uB9CC\uB4E4\uC5B4\uC694. PC \u2194 \uC2A4\uB9C8\uD2B8\uD3F0 \uC774\uB3D9\uD560 \uB54C \uC368 \uC8FC\uC138\uC694."),
  code ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("textarea", { ref: ta, readOnly: true, value: code, onFocus: (e) => e.target.select(), className: "w-full h-20 mt-2 rounded-xl bg-black/20 border border-line p-2 text-[11px] font-num break-all" }), /*#__PURE__*/React.createElement("button", { onClick: copy, className: "btn btn-p mt-2 !h-11" }, "\uD83D\uDCCB \uCF54\uB4DC \uBCF5\uC0AC")) : !msg && /*#__PURE__*/React.createElement("p", { className: "text-[13px] mt-2" }, "\uCF54\uB4DC\uB97C \uB9CC\uB4DC\uB294 \uC911\u2026"),
  msg && /*#__PURE__*/React.createElement("p", { className: "text-[12px] mt-2" }, msg)),
  onQuit && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", { className: "h-1.5 bg-black/25 border-t border-line" }), /*#__PURE__*/
  React.createElement("button", { onClick: () => {close();onQuit();}, className: "w-full flex items-center gap-3 px-4 h-12 text-left text-[14px] text-[#ff9a8f]" }, /*#__PURE__*/React.createElement("span", { "aria-hidden": "true", className: "w-6 text-center" }, "\uD83C\uDFF3\uFE0F"), /*#__PURE__*/React.createElement("span", { className: "flex-1" }, "\uC9C0\uAE08 \uC740\uD1F4\uD558\uACE0 \uC0C8\uB85C \uC2DC\uC791\uD558\uAE30")))
  )));}
function Header({ g, onProfile, onShop, onHome, getSave, onQuit }) {
  const c = colorsOf(g),si = stageIdx(g);
  return /*#__PURE__*/React.createElement("header", { className: "sticky top-0 z-30 hdr border-b border-line" }, /*#__PURE__*/
  React.createElement("div", { className: "h-1", style: { background: `linear-gradient(90deg,${c.c1},${c.c2})` } }), /*#__PURE__*/
  React.createElement("div", { className: "max-w-md mx-auto px-3 h-14 flex items-center gap-2" }, /*#__PURE__*/
  React.createElement("div", { className: "shrink-0 flex flex-col items-center gap-1" }, /*#__PURE__*/React.createElement("div", { className: "font-num text-[22px] leading-none" }, g.year), g.phase !== 'ended' && /*#__PURE__*/React.createElement(RoleTag, { g: g })), /*#__PURE__*/
  React.createElement("div", { className: "flex-1 min-w-0" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute truncate" }, g.phase === 'ended' ? '커리어 종료' : phaseLabel(g), " \xB7 ", g.age, "\uC138"), /*#__PURE__*/React.createElement("div", { className: "font-bold truncate whitespace-nowrap" }, g.phase === 'ended' ? g.p.name : /*#__PURE__*/React.createElement(TeamWithLg, { g: g }))),
  onShop && g.phase !== 'ended' && (isPro(g.phase) || g.phase === 'military' || g.shop && g.shop.cash > 0) && /*#__PURE__*/React.createElement("button", { onClick: onShop, "aria-label": "\uC2A4\uD1A0\uBE0C\uB9AC\uADF8 \uC0C1\uC810", className: "h-9 w-9 rounded-full border border-gold/60 text-gold text-[15px] shrink-0 grid place-items-center" }, "\uD83D\uDED2"), /*#__PURE__*/
  React.createElement("button", { onClick: onProfile, className: "h-11 px-2 rounded-xl border border-line bg-panel flex items-center gap-1.5 shrink-0", "aria-label": "\uB2A5\uB825\uCE58 \uBCF4\uAE30" }, /*#__PURE__*/React.createElement("span", { className: "font-num text-lg px-1.5 rounded", style: { background: c.c1, color: '#fff' } }, "#", g.p.no), /*#__PURE__*/React.createElement("span", { className: "text-[12px] leading-tight text-center" }, /*#__PURE__*/React.createElement("span", { className: "block text-mute" }, "OVR"), /*#__PURE__*/React.createElement("b", { className: "font-num text-[15px]" }, ovr(g.p)))), /*#__PURE__*/React.createElement(MenuBtn, { onHome: onHome, getSave: getSave, onQuit: g.phase !== 'ended' ? onQuit : null })
  ),
  g.phase !== 'ended' && /*#__PURE__*/React.createElement("div", { className: "max-w-md mx-auto px-4 pb-2 grid grid-cols-4 gap-1" }, ['시즌', '결산', '캠프', '다음 시즌 준비'].map((s, i) => /*#__PURE__*/React.createElement("div", { key: s, className: `text-center text-[12px] rounded-md py-1 ${i === si ? 'bg-chalk text-board font-bold' : 'text-mute bg-panel'}` }, s)))
  );}

function MiniBars({ p }) {return /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-3 gap-x-4 gap-y-2" }, catsOf(p).map((c) => {const v = Math.round(catAvg(p.r, c));return /*#__PURE__*/React.createElement("div", { key: c.id }, /*#__PURE__*/React.createElement("div", { className: "flex justify-between text-[13px] gap-1" }, /*#__PURE__*/React.createElement("span", { className: "text-mute truncate" }, c.name), /*#__PURE__*/React.createElement("span", { className: "font-num" }, v)), /*#__PURE__*/React.createElement("div", { className: "h-1.5 rounded bg-black/40 mt-1" }, /*#__PURE__*/React.createElement("div", { className: "h-full rounded", style: { width: `${v}%`, background: gradeColor(v) } })));}));}
// ---------- 2단 계층 능력치 (대분류 3 → 세부 3) ----------
// 대분류 헤더(평균 점수, 접기/펼치기) + 세부 스탯. before가 있으면 대분류 점수 변화도 표시
function CatList({ type, r, before, item, open: op, hot = [], cols = 1 }) {const cats = type === 'P' ? CATS.P : CATS.H;
  const [open, setOpen] = useState(() => op === 'all' ? cats.map((c) => c.id) : op === 'hot' ? cats.filter((c) => c.ks.some((k) => hot.includes(k))).map((c) => c.id) : []);
  const tog = (id) => setOpen((x) => x.includes(id) ? x.filter((y) => y !== id) : [...x, id]);const all = open.length === cats.length;
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", { className: "flex justify-end -mt-1 mb-1" }, /*#__PURE__*/React.createElement("button", { onClick: () => setOpen(all ? [] : cats.map((c) => c.id)), className: "text-[12px] text-mute underline underline-offset-2" }, all ? '모두 접기' : '모두 펼치기')), /*#__PURE__*/
  React.createElement("div", { className: "divide-y divide-[#22382b]" }, cats.map((c) => {const v = Math.round(catAvg(r, c)),b = before ? Math.round(catAvg(before, c)) : null,d = b == null ? 0 : v - b,on = open.includes(c.id);
    return /*#__PURE__*/React.createElement("div", { key: c.id, className: "py-2" }, /*#__PURE__*/React.createElement("button", { onClick: () => tog(c.id), "aria-expanded": on, className: "w-full flex items-center gap-2 text-left" }, /*#__PURE__*/
    React.createElement("span", { className: "font-bold text-[14px]" }, c.name), /*#__PURE__*/
    React.createElement("span", { className: "ml-auto font-num text-[18px]" }, b != null && b !== v ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("span", { className: "text-mute text-[14px]" }, b, " \u2192 "), v) : v),
    d !== 0 && /*#__PURE__*/React.createElement("span", { className: "font-num text-[13px]", style: { color: d > 0 ? '#7fd18a' : '#ff7a6e' } }, d > 0 ? `+${d}` : d), /*#__PURE__*/React.createElement("span", { className: "text-mute text-[12px] w-3" }, on ? '▴' : '▾')),
    on && /*#__PURE__*/React.createElement("div", { className: `mt-1.5 rise ${cols > 1 ? 'grid grid-cols-3 gap-2' : 'space-y-0.5'}` }, c.ks.map((k) => item(k, c))));})));}
const KEY_FX = { fb: '탈삼진 · 피안타 억제', brk: '탈삼진 · 변화구 구종 가치', arsenal: '탈삼진 · 타자 혼란 (신구종 장착 시 상승)', ctrl: '볼넷 억제', crisis: '주자 있을 때 실점 억제 · 병살', gb: '병살 유도 · 장타 억제',
  con: '타율', pow: '홈런 · 장타', eye: '볼넷 · 출루율', spd: '도루 · 3루타 · 호수비', rng: '수비 기여 · 골든글러브 · 호수비', arm: '수비 기여 · 보살 · 골든글러브', clutch: '득점권 · 승부처 미니게임 · 사기 안정' };
const keyFx = (k, P) => k === 'wt' ? P ? '구속 · 부상 저항' : '장타 · 타구 속도 · 부상 저항' : k === 'sta' ? P ? '선발 이닝 소화 · QS · 완투 (불펜은 1이닝 승부라 영향 적음)' : '전 경기 출장 · 시즌 후반 체력 유지' : KEY_FX[k];
function StatTree({ p, r, main = [], rec, prev, title }) {const P = p.type === 'P',cats = catsOf(p);const [open, setOpen] = useState([]);const all = open.length === cats.length;
  const tog = (id) => setOpen((x) => x.includes(id) ? x.filter((y) => y !== id) : [...x, id]);
  return /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("div", { className: "flex items-center justify-between gap-2" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, title || '능력치'), /*#__PURE__*/
  React.createElement("button", { onClick: () => setOpen(all ? [] : cats.map((c) => c.id)), className: "h-9 px-3 rounded-full border border-line text-[13px] font-bold bg-black/30 shrink-0" }, all ? '세부 스탯 접기 ▴' : '세부 스탯 펼치기 ▾')), /*#__PURE__*/
  React.createElement("div", { className: "mt-2 divide-y divide-[#22382b]" }, cats.map((c) => {const v = Math.round(catAvg(r, c)),on = open.includes(c.id);
    return /*#__PURE__*/React.createElement("div", { key: c.id, className: "py-2.5" }, /*#__PURE__*/React.createElement("button", { onClick: () => tog(c.id), "aria-expanded": on, className: "w-full text-left flex items-center gap-3" }, /*#__PURE__*/
    React.createElement("span", { className: "w-[86px] shrink-0" }, /*#__PURE__*/React.createElement("span", { className: "block font-bold text-[15px] leading-tight" }, c.name)), /*#__PURE__*/
    React.createElement("span", { className: "flex-1 h-3 rounded bg-black/40" }, /*#__PURE__*/React.createElement("span", { className: "block h-full rounded", style: { width: `${v}%`, background: gradeColor(v) } })), /*#__PURE__*/
    React.createElement("span", { className: "font-num w-9 text-right text-[22px]" }, v), /*#__PURE__*/React.createElement("span", { className: "text-mute text-[12px] w-3" }, on ? '▴' : '▾')),
    on && /*#__PURE__*/React.createElement("div", { className: "mt-2 ml-1 pl-3 border-l-2 border-line space-y-2.5 rise" }, c.ks.map((k) => {const x = r[k],d = prev && prev[k] != null ? x - prev[k] : null,m = main.includes(k);
      return /*#__PURE__*/React.createElement("div", { key: k }, /*#__PURE__*/React.createElement("div", { className: "flex items-center gap-2" }, /*#__PURE__*/React.createElement("span", { className: `w-[108px] shrink-0 text-[14px] whitespace-nowrap ${m ? 'font-bold' : ''}` }, LABEL[k], m ? ' ★' : ''), /*#__PURE__*/
      React.createElement("span", { className: "flex-1 h-2 rounded bg-black/40" }, /*#__PURE__*/React.createElement("span", { className: "block h-full rounded", style: { width: `${x}%`, background: gradeColor(x) } })), /*#__PURE__*/
      React.createElement("span", { className: "font-num w-8 text-right text-[18px]" }, x), /*#__PURE__*/
      React.createElement("span", { className: "w-10 text-right text-[12px] font-num", style: { color: d > 0 ? '#7fd18a' : d < 0 ? '#ff7a6e' : '#8fa596' } }, d == null ? '' : d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : '–')), /*#__PURE__*/
      React.createElement("div", { className: "text-[12px] text-mute mt-0.5 flex flex-wrap gap-x-2" }, keyFx(k, P), rec === k && /*#__PURE__*/React.createElement("span", { className: "text-gold font-bold" }, "\xB7 \uCF54\uCE58 \uCD94\uCC9C \uD6C8\uB828")));})));})),
  open.length > 0 && /*#__PURE__*/React.createElement("p", { className: "text-[12px] text-mute mt-2" }, "\uBE44\uC2DC\uC98C \uCEA0\uD504\uC5D0\uC11C \uC138\uBD80 \uC2A4\uD0EF\uC744 \uACE8\uB77C \uC9D1\uC911 \uD6C8\uB828\uD560 \uC218 \uC788\uB2E4.", '\n', "\uAC19\uC740 \uB300\uBD84\uB958\uC758 \uB2E4\uB978 \uC138\uBD80 \uC2A4\uD0EF\uB3C4 \uC870\uAE08\uC529 \uD568\uAED8 \uC624\uB978\uB2E4. \u25B2\u25BC\uB294 \uC9C0\uB09C \uC2DC\uC98C \uB300\uBE44 \uBCC0\uD654."));}
function BaseballCard({ g, onClick }) {
  const p = g.p,c = colorsOf(g);
  return /*#__PURE__*/React.createElement("button", { onClick: onClick, className: "keep-dark block w-full text-left rounded-3xl overflow-hidden border border-line shadow-xl", style: { background: `linear-gradient(155deg, ${c.c1} 0%, #10201a 62%)` } }, /*#__PURE__*/
  React.createElement("div", { className: "p-5 flex gap-3" }, /*#__PURE__*/
  React.createElement("div", { className: "shrink-0" }, /*#__PURE__*/React.createElement(AvatarBust, { look: lookOf(g), tid: curTeamId(g) || (g.ending && g.ending.best ? g.ending.best.id : null), c1: c.c1, c2: c.c2, no: p.no, age: g.age, size: 72 })), /*#__PURE__*/
  React.createElement("div", { className: "flex-1 min-w-0" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] opacity-80 truncate" }, /*#__PURE__*/React.createElement(TeamWithLg, { g: g })), /*#__PURE__*/React.createElement("div", { className: "font-head text-[32px] leading-tight truncate" }, p.name), /*#__PURE__*/
  React.createElement("div", { className: "text-[14px] mt-1 opacity-90" }, posLabel(p), " \xB7 ", handLabel(p), " \xB7 ", ARCH[p.arch].name), /*#__PURE__*/React.createElement("div", { className: "text-[14px] opacity-80" }, g.age, "\uC138 \xB7 ", phaseLabel(g))), /*#__PURE__*/
  React.createElement("div", { className: "text-right shrink-0" }, /*#__PURE__*/React.createElement("div", { className: "font-num text-[64px] leading-[.9]" }, "#", p.no), /*#__PURE__*/React.createElement("div", { className: "mt-1.5 inline-flex items-baseline gap-1 rounded-lg bg-black/45 px-2 py-0.5" }, /*#__PURE__*/React.createElement("span", { className: "text-[12px] text-mute" }, "OVR"), /*#__PURE__*/React.createElement("b", { className: "font-num text-[24px]", style: { color: gradeColor(ovr(p)) } }, ovr(p))))
  ), /*#__PURE__*/
  React.createElement("div", { className: "bg-black/35 px-5 py-4" }, p.two && /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute mb-1.5" }, "\uD22C\uC218 \uB2A5\uB825\uCE58"), /*#__PURE__*/React.createElement(MiniBars, { p: p }), p.two && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute mt-3 mb-1.5" }, "\uD0C0\uC790 \uB2A5\uB825\uCE58 \xB7 OVR ", ovr(hView(p))), /*#__PURE__*/React.createElement(MiniBars, { p: hView(p) }))), /*#__PURE__*/
  React.createElement("div", { className: "px-5 py-2.5 text-[13px] text-mute bg-black/50 flex justify-between" }, /*#__PURE__*/React.createElement("span", null, "\uD0ED\uD574\uC11C \uB2A5\uB825\uCE58 \uBCF4\uAE30"), /*#__PURE__*/React.createElement("span", null, g.salary ? won(g.salary) : ''))
  );}

// ---------- 사기 ----------
const moColor = (m) => m >= 6.5 ? '#7fd18a' : m >= 4 ? '#e9c25b' : '#ff7a6e';
function MoraleBar({ m, title, hint }) {m = typeof m === 'number' ? m : 5;return /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("div", { className: "flex justify-between items-baseline" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, title || '현재 사기'), /*#__PURE__*/React.createElement("span", { className: "text-[14px]" }, /*#__PURE__*/React.createElement("b", { className: "font-num text-[24px]", style: { color: moColor(m) } }, m.toFixed(1)), /*#__PURE__*/React.createElement("span", { className: "text-mute" }, " / 10 \xB7 ", moLabel(m)))), /*#__PURE__*/
  React.createElement("div", { className: "relative h-2.5 rounded bg-black/40 mt-2" }, /*#__PURE__*/React.createElement("div", { className: "h-full rounded", style: { width: `${m * 10}%`, background: moColor(m) } }), /*#__PURE__*/React.createElement("div", { className: "absolute top-[-3px] bottom-[-3px] w-0.5 bg-chalk/60", style: { left: '50%' } })), /*#__PURE__*/
  React.createElement("p", { className: "text-[13px] text-mute mt-2" }, hint || '사기가 낮으면 제 실력을 내지 못한다.\n클러치(강심장)가 높을수록 덜 흔들린다.'));}
function MoLine({ mo }) {if (!mo) return null;const d = mo.a - mo.b;return /*#__PURE__*/React.createElement("div", { className: "mt-3 rounded-xl bg-black/25 px-3 py-2 flex items-center justify-between text-[14px] pop" }, /*#__PURE__*/React.createElement("span", { className: "text-mute" }, "\uC0AC\uAE30"), /*#__PURE__*/React.createElement("span", { className: "font-num" }, mo.b.toFixed(1), " \u2192 ", /*#__PURE__*/React.createElement("b", { style: { color: moColor(mo.a) } }, mo.a.toFixed(1)), " ", /*#__PURE__*/React.createElement("span", { style: { color: d > 0 ? '#7fd18a' : '#ff7a6e' } }, d > 0 ? '▲' : '▼')));}

// ---------- 스토브리그 상점 ----------
const upMark = (v) => v >= 3 ? '대폭 상승' : v === 2 ? '상승' : '소폭 상승';
function shopFx(it, P) {const r = it.r && it.r[P],out = [];if (r) Object.entries(r).forEach(([k, v]) => out.push(`${LABEL[k]} ${upMark(v)}`));if (it.leg) out.push(`커리어 점수 +${it.leg}`);if (it.note) out.push(it.note);return out.join(' · ');}
function Shop({ g, onBuy, onClose, msg, page, onHome }) {const locked = !(isPro(g.phase) || g.phase === 'military' || g.shop && g.shop.cash > 0);
  const S = g.shop || { cash: 0, own: {}, season: { y: g.year, c: 0, ids: [] } },sea = S.season && S.season.y === g.year ? S.season : { c: 0, ids: [] },P = g.p.type === 'P' ? 'P' : 'H';
  const [cart, setCart] = useState({});const cn = Object.values(cart).reduce((a, b) => a + b, 0),cost = Object.entries(cart).reduce((t, [k, c]) => t + SHOP_BY[k].price * c, 0),left = SHOP_MAX - sea.c - cn;
  const st = (it) => locked ? 'lock' : it.once === 'perm' && S.own[it.id] ? 'own' : it.once === 'season' && sea.ids.includes(it.id) ? 'done' : it.once && cart[it.id] ? 'incart' : left <= 0 ? 'limit' : S.cash - cost < it.price ? 'poor' : 'ok';
  const add = (id) => setCart((c) => Object.assign({}, c, { [id]: (c[id] || 0) + 1 })),sub = (id) => setCart((c) => {const o = Object.assign({}, c);o[id]--;if (o[id] <= 0) delete o[id];return o;});
  const sumFx = () => {const t = {};let leg = 0;Object.entries(cart).forEach(([k, c]) => {const it = SHOP_BY[k],r = it.r && it.r[P];if (r) Object.entries(r).forEach(([x, v]) => t[x] = (t[x] || 0) + v * c);leg += (it.leg || 0) * c;});
    return [...Object.entries(t).map(([x, v]) => `${LABEL[x]} ${upMark(v)}`), ...(leg ? [`커리어 점수 +${leg}`] : [])].join(' · ');};
  const pay = () => {const ids = [];Object.entries(cart).forEach(([k, c]) => {for (let i = 0; i < c; i++) ids.push(k);});setCart({});onBuy(ids);};
  const wc = ['w1', 'w2', 'w3', 'w4'].filter((k) => S.own[k]).length;
  return /*#__PURE__*/React.createElement("div", { className: page ? '' : 'fixed inset-0 z-50 bg-board overflow-y-auto' }, /*#__PURE__*/React.createElement("div", { className: `max-w-md mx-auto p-4 ${cn ? 'pb-72' : 'pb-28'}` }, /*#__PURE__*/
  React.createElement("div", { className: "flex items-center justify-between" }, /*#__PURE__*/React.createElement("h2", { className: "font-head text-[26px]" }, "\uD83D\uDED2 \uC2A4\uD1A0\uBE0C\uB9AC\uADF8 \uC0C1\uC810"), onClose && /*#__PURE__*/React.createElement("button", { onClick: onClose, className: "h-10 px-4 rounded-full bg-chalk text-board font-bold text-[14px]" }, "\uB2EB\uAE30")),
  locked && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-3 text-[15px]" }, "\uD504\uB85C \uBB34\uB300\uC5D0 \uB370\uBDD4\uD558\uBA74 \uC0C1\uC810\uC774 \uC5F4\uB9B0\uB2E4.", '\n', "\uC9C0\uAE08\uC740 \uB458\uB7EC\uBCF4\uAE30\uB9CC \uD560 \uC218 \uC788\uB2E4."), /*#__PURE__*/
  React.createElement("section", { className: "card p-4 mt-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uBCF4\uC720 \uC790\uC0B0"), /*#__PURE__*/React.createElement("div", { className: "font-num text-[26px] text-gold" }, moneyTxt(S.cash)), /*#__PURE__*/
  React.createElement("div", { className: "mt-2 flex items-center justify-between text-[14px]" }, /*#__PURE__*/React.createElement("span", null, "\uC774\uBC88 \uC2DC\uC98C \uAD6C\uB9E4 \uAC00\uB2A5 \uD69F\uC218"), /*#__PURE__*/React.createElement("b", { className: "font-num text-[18px]", style: { color: SHOP_MAX - sea.c ? '#7fd18a' : '#ff7a6e' } }, SHOP_MAX - sea.c, " / ", SHOP_MAX, "\uD68C"))
  ),
  msg && /*#__PURE__*/React.createElement("div", { className: "mt-3 rounded-xl border border-gold/50 bg-gold/10 p-3 pop flex items-center justify-between gap-3" }, /*#__PURE__*/React.createElement("span", { className: "font-bold text-[15px]" }, msg), onHome && /*#__PURE__*/React.createElement("button", { onClick: onHome, className: "shrink-0 h-10 px-4 rounded-xl font-bold text-[14px] text-white", style: { background: '#1f5c3d' } }, "\uD648\uC73C\uB85C \uAC00\uAE30")),
  SHOP_CAT.map(([c, label]) => /*#__PURE__*/React.createElement("section", { key: c, className: "mt-4" }, /*#__PURE__*/React.createElement("div", { className: "flex items-baseline justify-between px-1" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold text-[16px]" }, label),
  c === 'watch' && /*#__PURE__*/React.createElement("span", { className: "text-[13px]" }, "\uD604\uC7AC \uBCF4\uC720 ", /*#__PURE__*/React.createElement("b", { className: "text-gold font-num" }, wc, "/4"), "\uC885 ", /*#__PURE__*/React.createElement("span", { className: "ml-1" }, ['w1', 'w2', 'w3', 'w4'].map((k) => /*#__PURE__*/React.createElement("span", { key: k, style: { opacity: S.own[k] ? 1 : .25 } }, "\u231A"))))),
  c === 'watch' && /*#__PURE__*/React.createElement("p", { className: "text-[12px] text-mute px-1 mt-0.5" }, "4\uC885\uC744 \uBAA8\uB450 \uBAA8\uC73C\uBA74 '\uD83C\uDFC6 \uC2DC\uACC4 \uCEEC\uB809\uD130 \uB9C8\uC2A4\uD130' \uCE6D\uD638 \xB7 \uBAA8\uB4E0 \uB2A5\uB825\uCE58 +1"), /*#__PURE__*/
  React.createElement("div", { className: "space-y-2 mt-2" }, SHOP.filter((x) => x.cat === c).map((it) => {const s0 = st(it),q = cart[it.id] || 0;return /*#__PURE__*/React.createElement("div", { key: it.id, className: "card p-3 flex items-center gap-3" }, /*#__PURE__*/
    React.createElement("div", { className: "min-w-0 flex-1" }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[15px]" }, it.name, it.once === 'perm' ? /*#__PURE__*/React.createElement("span", { className: "ml-1.5 text-[11px] text-mute font-normal" }, "\uC601\uAD6C \uBCF4\uC720") : it.once === 'season' ? /*#__PURE__*/React.createElement("span", { className: "ml-1.5 text-[11px] text-mute font-normal" }, "\uC2DC\uC98C\uB2F9 1\uD68C") : null), /*#__PURE__*/
    React.createElement("div", { className: "text-[13px] text-[#c9d6cc] mt-0.5" }, shopFx(it, P)), /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-num mt-0.5" }, moneyTxt(it.price))),
    s0 === 'own' ? /*#__PURE__*/React.createElement("span", { className: "shrink-0 text-[12px] px-2.5 py-1 rounded-full border border-gold text-gold font-bold" }, "\uBCF4\uC720 \uC911") :
    s0 === 'done' ? /*#__PURE__*/React.createElement("span", { className: "shrink-0 text-[12px] px-2.5 py-1 rounded-full border border-line text-mute" }, "\uC774\uBC88 \uC2DC\uC98C \uC644\uB8CC") : /*#__PURE__*/
    React.createElement("div", { className: "shrink-0 flex items-center gap-1.5" }, q > 0 && /*#__PURE__*/React.createElement("span", { className: "font-num text-[15px] text-gold" }, "\xD7", q), /*#__PURE__*/React.createElement("button", { disabled: s0 !== 'ok', onClick: () => add(it.id), className: "h-10 px-3.5 rounded-xl font-bold text-[14px] text-white disabled:opacity-35", style: { background: '#1f5c3d' } }, s0 === 'lock' ? '프로 데뷔 후' : s0 === 'incart' ? '담김' : s0 === 'poor' ? '자산 부족' : s0 === 'limit' ? '횟수 소진' : q ? '+ 더 담기' : '담기')));}))))
  ),
  cn > 0 && /*#__PURE__*/React.createElement("div", { className: "fixed inset-x-0 bottom-16 z-40 pt-6", style: { background: 'linear-gradient(to bottom,transparent,rgba(0,0,0,.45) 40%)' } }, /*#__PURE__*/React.createElement("div", { className: "max-w-md mx-auto px-3 pb-2" }, /*#__PURE__*/React.createElement("div", { className: "keep-dark rounded-2xl overflow-hidden text-chalk", style: { background: '#0f1f17', border: '2px solid #e9c25b', boxShadow: '0 -6px 28px rgba(0,0,0,.55)' } }, /*#__PURE__*/
  React.createElement("div", { className: "flex items-center justify-between px-3 py-2", style: { background: '#e9c25b', color: '#10201a' } }, /*#__PURE__*/React.createElement("b", { className: "text-[15px]" }, "\uD83D\uDED2 \uC7A5\uBC14\uAD6C\uB2C8 ", cn, "\uAC1C"), /*#__PURE__*/React.createElement("span", { className: "text-[13px] font-bold" }, "\uB0A8\uC740 \uAD6C\uB9E4 \uD69F\uC218 ", left, "\uD68C")), /*#__PURE__*/React.createElement("div", { className: "p-3 pt-2" }, /*#__PURE__*/
  React.createElement("div", { className: "mt-1.5 space-y-1 max-h-[120px] overflow-y-auto" }, Object.entries(cart).map(([k, c]) => /*#__PURE__*/React.createElement("div", { key: k, className: "flex items-center justify-between text-[14px]" }, /*#__PURE__*/React.createElement("span", { className: "truncate" }, SHOP_BY[k].name, c > 1 ? ` ×${c}` : ''), /*#__PURE__*/React.createElement("span", { className: "flex items-center gap-2 shrink-0" }, /*#__PURE__*/React.createElement("span", { className: "font-num text-gold" }, moneyTxt(SHOP_BY[k].price * c)), /*#__PURE__*/React.createElement("button", { onClick: () => sub(k), "aria-label": "\uD558\uB098 \uBE7C\uAE30", className: "w-7 h-7 rounded-full border text-[15px] leading-none text-chalk", style: { borderColor: '#5b7a68' } }, "\u2212"))))), /*#__PURE__*/
  React.createElement("div", { className: "text-[13px] text-[#7fd18a] mt-1.5" }, sumFx()), /*#__PURE__*/
  React.createElement("div", { className: "flex gap-2 mt-2" }, /*#__PURE__*/React.createElement("button", { onClick: () => setCart({}), className: "h-11 px-4 rounded-xl border text-[14px] text-chalk", style: { borderColor: '#5b7a68' } }, "\uBE44\uC6B0\uAE30"), /*#__PURE__*/React.createElement("button", { onClick: pay, className: "flex-1 h-11 rounded-xl font-bold text-white", style: { background: '#2f8a57' } }, "\uACB0\uC81C \xB7 ", moneyTxt(cost)))))))
  );}
// 다음 시즌 준비 화면의 스토브리그 추천 물품 (약한 능력치를 채워 주는 살 수 있는 물건 3개)
function ShopPick({ g, onShop, onBuy }) {const S = g.shop || { cash: 0, own: {}, season: { y: g.year, c: 0, ids: [] } },sea = S.season && S.season.y === g.year ? S.season : { c: 0, ids: [] },P = g.p.type === 'P' ? 'P' : 'H',left = SHOP_MAX - sea.c;
  const ok = (it) => !(it.once === 'perm' && S.own[it.id]) && !(it.once === 'season' && sea.ids.includes(it.id)) && S.cash >= it.price;
  const need = (it) => {const r = it.r && it.r[P];if (!r) return 0;return Object.keys(r).reduce((t, k) => t + Math.max(0, 90 - (g.p.r[k] || 90)), 0);};
  const picks = left > 0 ? SHOP.filter(ok).filter((it) => it.r).sort((a, b) => need(b) - need(a) || a.price - b.price).slice(0, 3) : [];
  return /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4", "data-shop-pick": "1" }, /*#__PURE__*/React.createElement("div", { className: "flex items-center justify-between" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold text-[16px]" }, "\uD83D\uDED2 \uC2A4\uD1A0\uBE0C\uB9AC\uADF8 \uC0C1\uC810"), /*#__PURE__*/React.createElement("span", { className: "text-[13px] text-gold font-num" }, "\uBCF4\uC720 \uC790\uC0B0 ", moneyTxt(S.cash))),
  picks.length > 0 ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute mt-1" }, "\uC774\uBC88 \uACA8\uC6B8 \uCD94\uCC9C"), /*#__PURE__*/React.createElement("div", { className: "mt-1.5 space-y-1.5" }, picks.map((it) => /*#__PURE__*/React.createElement("div", { key: it.id, className: "rounded-xl bg-black/25 px-3 py-2 flex items-center justify-between gap-2" }, /*#__PURE__*/React.createElement("div", { className: "min-w-0" }, /*#__PURE__*/React.createElement("div", { className: "text-[14px] font-bold truncate" }, it.name), /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-[#c9d6cc]" }, shopFx(it, P))), /*#__PURE__*/React.createElement("span", { className: "shrink-0 flex flex-col items-end gap-1" }, /*#__PURE__*/React.createElement("span", { className: "text-[12px] text-gold font-num" }, moneyTxt(it.price)), onBuy && /*#__PURE__*/React.createElement("button", { onClick: () => onBuy([it.id]), className: "h-8 px-3 rounded-lg font-bold text-[13px] text-white", style: { background: '#1f5c3d' } }, "\uBC14\uB85C \uAD6C\uB9E4")))))) : /*#__PURE__*/
  React.createElement("p", { className: "text-[13px] text-mute mt-1" }, left <= 0 ? '이번 겨울 구매 횟수를 모두 썼다.' : '지금 자산으로 살 수 있는 추천 물품이 없다.'), /*#__PURE__*/
  React.createElement("button", { onClick: onShop, className: "w-full h-11 mt-3 rounded-xl font-bold text-[15px] text-white", style: { background: '#1f5c3d' } }, "\uC0C1\uC810 \uAC00\uAE30"));}
function StoveCall({ g, onGo, onLater }) {const S = g.shop || { cash: 0 };
  return /*#__PURE__*/React.createElement("div", { className: "fixed inset-0 z-50 bg-black/75 grid place-items-center p-4" }, /*#__PURE__*/React.createElement("div", { role: "dialog", "aria-modal": "true", className: "card w-full max-w-sm p-5 rise text-center" }, /*#__PURE__*/
  React.createElement("div", { className: "text-[13px] text-gold font-bold" }, g.year, " \uC2A4\uD1A0\uBE0C\uB9AC\uADF8 \uAC1C\uB9C9"), /*#__PURE__*/React.createElement("h2", { className: "font-head text-[26px] mt-1" }, "\uD83D\uDED2 \uC0C1\uC810\uC774 \uC5F4\uB838\uB2E4"), /*#__PURE__*/
  React.createElement("p", { className: "text-[15px] mt-2" }, "\uC9C0\uB09C \uC2DC\uC98C \uC218\uC785\uC774 \uB4E4\uC5B4\uC654\uB2E4.", '\n', "\uC0C8 \uC2DC\uC98C\uC744 \uC55E\uB450\uACE0 \uC7A5\uBE44\uB97C \uBC14\uAFB8\uAC70\uB098, \uB098\uC5D0\uAC8C \uD22C\uC790\uD558\uAC70\uB098, \uB9C8\uC74C\uAECF \uC368 \uBCF4\uC790."), /*#__PURE__*/
  React.createElement("div", { className: "mt-3 rounded-xl bg-black/30 py-2.5" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, "\uBCF4\uC720 \uC790\uC0B0"), /*#__PURE__*/React.createElement("div", { className: "font-num text-[24px] text-gold" }, moneyTxt(S.cash)), /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, "\uC774\uBC88 \uC2DC\uC98C \uAD6C\uB9E4 \uAC00\uB2A5 ", SHOP_MAX, "\uD68C")), /*#__PURE__*/
  React.createElement("button", { onClick: onGo, className: "btn btn-p mt-4" }, "\uD83D\uDED2 \uC0C1\uC810 \uAC00\uAE30"), /*#__PURE__*/React.createElement("button", { onClick: onLater, className: "w-full h-11 mt-1 text-[14px] text-mute" }, "\uB098\uC911\uC5D0 \uB458\uB7EC\uBCF4\uAE30")));}
// ---------- 커리어 점수 현황 카드 (통산기록 탭) ----------
function LegacyNow({ g }) {const E = legacyNow(g);if (!E) return null;const G = legacyGrade(E),pt = E.parts;
  const war = Math.round((pt.kbo + pt.mlb + (pt.npb || 0)) * 10) / 10,story = Math.round(((pt.bonus || 0) + (pt.pen || 0)) * 10) / 10;
  const B = [['통산 기록(WAR)', war, '#7fd18a'], ['타이틀·수상', pt.award, '#e9c25b'], ['스토리 보너스', story, '#9fc6ff'], ...(pt.shop ? [['상점 기부·플렉스', pt.shop, '#f0a8ff']] : []), ...(pt.pen ? [['스캔들 감점', -pt.pen, '#ff7a6e']] : [])];
  const pct = Math.min(100, E.legacy / 196 * 100);
  return /*#__PURE__*/React.createElement("section", { className: "card p-4 mb-3 award-glow" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uD83C\uDFC6 \uD604\uC7AC \uCEE4\uB9AC\uC5B4 \uC810\uC218 & \uB4F1\uAE09 \uD604\uD669"), /*#__PURE__*/
  React.createElement("div", { className: "flex items-baseline justify-between mt-1" }, /*#__PURE__*/React.createElement("div", { className: "font-num text-[34px] leading-none" }, E.legacy, /*#__PURE__*/React.createElement("span", { className: "text-[16px] text-mute ml-1" }, "pt")), /*#__PURE__*/React.createElement("div", { className: "text-[15px] font-bold text-gold text-right" }, G.grade)), /*#__PURE__*/
  React.createElement("div", { className: "relative h-2.5 rounded bg-black/40 mt-3" }, /*#__PURE__*/React.createElement("div", { className: "h-full rounded", style: { width: `${pct}%`, background: 'linear-gradient(90deg,#7fd18a,#e9c25b)' } }), [60, 120].map((v) => /*#__PURE__*/React.createElement("div", { key: v, className: "absolute top-[-3px] bottom-[-3px] w-0.5 bg-chalk/60", style: { left: `${v / 196 * 100}%` } }))), /*#__PURE__*/
  React.createElement("div", { className: "flex justify-between text-[11px] text-mute mt-1" }, /*#__PURE__*/React.createElement("span", null, "0"), /*#__PURE__*/React.createElement("span", null, "\uC740\uD1F4 \uD22C\uC5B4 60"), /*#__PURE__*/React.createElement("span", null, "\uBA85\uC608\uC758 \uC804\uB2F9 120"), /*#__PURE__*/React.createElement("span", null, "\uB808\uC804\uB4DC 196")), /*#__PURE__*/
  React.createElement("p", { className: "text-[14px] mt-2" }, G.next ? /*#__PURE__*/React.createElement(React.Fragment, null, "\uB2E4\uC74C \uBAA9\uD45C ", /*#__PURE__*/React.createElement("b", { className: "text-gold" }, G.next.name), "\uAE4C\uC9C0 ", /*#__PURE__*/React.createElement("b", { className: "font-num" }, Math.round(G.next.need)), "\uC810 \uB0A8\uC558\uB2E4.") : '모든 엔딩 칭호 점수를 넘어섰다.\n이제 커리어를 마무리하는 일만 남았다.'), /*#__PURE__*/
  React.createElement("div", { className: "flex flex-wrap gap-1.5 mt-2" }, B.map(([l, v, c]) => /*#__PURE__*/React.createElement("span", { key: l, className: "text-[12px] px-2 py-1 rounded-full border", style: { borderColor: c, color: c } }, l, " ", v > 0 ? '+' : '', v))), /*#__PURE__*/React.createElement(RetJudge, { E: E }));}
function RetJudge({ E }) {const R = E.ret;if (!R) return null;const T = E.best && TEAM[E.best.id];const ten = Math.min(100, R.tenure / R.need * 100),sc = Math.min(100, R.score / R.T * 100);
  return /*#__PURE__*/React.createElement("div", { className: "mt-4 pt-3 border-t border-chalk/10" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] font-bold text-gold" }, "\uD83C\uDFBD \uC601\uAD6C\uACB0\uBC88 \uC2EC\uC0AC", T ? ` · ${T.name}` : ''),
  R.dq ? /*#__PURE__*/React.createElement("p", { className: "text-[14px] mt-1.5", style: { color: '#ff7a6e' } }, "\uC790\uACA9 \uC0C1\uC2E4 \xB7 ", R.dq, '\n', "\uC601\uAD6C\uACB0\uBC88\uC740 \uD55C \uD300\uC744 \uC9C0\uD0A8 \uC120\uC218\uC5D0\uAC8C\uB9CC \uC8FC\uC5B4\uC9C4\uB2E4.") : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/
  React.createElement("div", { className: "flex justify-between text-[13px] mt-2" }, /*#__PURE__*/React.createElement("span", null, "1\uB2E8\uACC4 \xB7 \uD55C \uD300 \uADFC\uC18D"), /*#__PURE__*/React.createElement("span", { className: "font-num" }, R.tenure, " / ", R.need, "\uC2DC\uC98C")), /*#__PURE__*/
  React.createElement("div", { className: "h-2 rounded bg-black/40 mt-1" }, /*#__PURE__*/React.createElement("div", { className: "h-full rounded", style: { width: `${ten}%`, background: '#9fc6ff' } })), /*#__PURE__*/
  React.createElement("div", { className: "flex justify-between text-[13px] mt-2" }, /*#__PURE__*/React.createElement("span", null, "2\uB2E8\uACC4 \xB7 \uD504\uB79C\uCC28\uC774\uC988 \uACF5\uD5CC\uB3C4"), /*#__PURE__*/React.createElement("span", { className: "font-num" }, R.score, " / ", R.T)), /*#__PURE__*/
  React.createElement("div", { className: "h-2 rounded bg-black/40 mt-1" }, /*#__PURE__*/React.createElement("div", { className: "h-full rounded", style: { width: `${sc}%`, background: '#e9c25b' } })), /*#__PURE__*/
  React.createElement("p", { className: "text-[12px] text-mute mt-1.5" }, R.mlb ? '공헌도는 이 팀에서 쌓은 WAR·수상과 근속 연수로 매긴다.\nMLB는 이적 이력과 관계없이 한 팀에서 남긴 업적으로 심사한다.' : '공헌도는 이 팀에서 쌓은 WAR·수상과 근속 연수로 매긴다.\nFA 이적은 탈락, 해외 진출과 만 22세 이전 트레이드만 인정된다.')));}
function LegacyToast({ t }) {if (!t) return null;return /*#__PURE__*/React.createElement("div", { key: t.k, className: "fixed top-3 right-3 z-[60] rounded-xl px-4 py-2.5 font-bold text-[15px] shadow-lg pop", style: { background: t.d > 0 ? '#e9c25b' : '#7a3a3a', color: t.d > 0 ? '#10201a' : '#fff' } }, t.d > 0 ? `🏆 커리어 점수 +${t.d}!` : `📉 커리어 점수 ${t.d}`);}
// 문장 단위로 줄을 나눠 긴 문장이 화면 끝에서 어색하게 끊기지 않게 한다
const SENT = /(?<=[.!?…]["”'’)]?)\s+(?=\S)/;
function Lines({ t }) {return String(t || '').split('\n').map((pa, i) => pa.trim() === '' ? /*#__PURE__*/React.createElement("span", { key: i, className: "block h-3" }) : /*#__PURE__*/React.createElement("span", { key: i, className: "block", "data-i18n-para": "1" }, pa.split(SENT).map((x, j) => /*#__PURE__*/React.createElement("span", { key: j, className: "block" }, x))));}
// ---------- 허브 ----------
const SEASON_TXT_M = { hs: (g) => g.route === 'intl' ? `${mHsTourneys(g)[0]} · MLB 국제 쇼케이스 · 겨울마다 국제 계약 제의` : '주 플레이오프 · 퍼펙트 게임 쇼케이스 · 시니어 시즌 후 MLB 드래프트',
  univ: () => 'NCAA 컨퍼런스 리그 · 칼리지 월드시리즈 · 3학년 종료 후 MLB 드래프트', indie: () => '독립리그에서 MLB 구단의 마이너 계약을 노린다',
  milb: (g) => `${g.milb.lv === 'rookie' ? g.milb.rk : LV[g.milb.lv].name} 시즌 · 시즌 후 승격 심사 · 빅리그 콜업 기준 OVR ${LC('MLB').promote.tripleA}`, mlb: () => '162경기 · 7월 올스타 · 월드시리즈와 BBWAA 어워즈 도전', military: () => '병역 의무를 수행하는 해 · 소속 구단은 계약을 보류하고 복귀를 기다린다', kwait: () => 'KBO 복귀 유예 기간 · 개인 훈련으로 몸을 만든다' };
const SEASON_TXT_L = {
  NPB: { hs: () => '봄·여름 고시엔 · 국민체육대회 · 3학년 시즌 후 NPB 드래프트', univ: () => '도쿄6대학 리그 · 전일본 대학야구선수권 · 4학년 후 NPB 드래프트',
    npb: (g) => g.farm ? `니군(이스턴·웨스턴 리그) 시즌 · 1군 승격 기준 OVR ${LC('NPB').farm.min}` : '143경기 · 7월 올스타 · 클라이맥스 시리즈와 재팬시리즈 도전' },
  CPBL: { hs: () => '흑표기 · 옥산배 · 3학년 시즌 후 CPBL 드래프트', univ: () => '대학 리그 · 전국 대학야구선수권 · 4학년 후 CPBL 드래프트',
    cpbl: (g) => g.farm ? `CPBL 2군 시즌 · 1군 승격 기준 OVR ${LC('CPBL').farm.min}` : '120경기 · 상·하반기 우승 경쟁 · 대만시리즈 도전' } };
const SEASON_TXT = { hs: '4대 메이저 대회: 황금사자기 · 청룡기 · 대통령배 · 봉황대기', univ: '대학리그와 전국대회에서 스카우트의 눈도장을 받자', indie: '독립리그에서 프로의 문을 두드린다', kbo: '정규시즌 144경기 · 7월 올스타 · 12월 시상식', mlb: '162경기 · 월드시리즈와 빅리그 시상식 도전', npb: '143경기 · 외국인 1군 엔트리 4명 경쟁 · 재팬시리즈 도전', military: '병역 의무를 수행하는 해' };
// 스크롤 게이트 (20261202l): 화면의 핵심 마지막 블록(ref)이 하단 버튼 바 위로 다 보이면 버튼이 눌린다.
// 꼭 맨 끝까지 내리지 않아도 된다. 스크롤할 내용이 없으면 바로 눌림. 한 번 열린 화면(key)은 다른 탭을 다녀와도 다시 잠기지 않는다.
const GATE_SEEN = {};
function gateLim() {const b = document.querySelector('.bbar');return b ? b.getBoundingClientRect().top + 24 : window.innerHeight;}
function useScrollGate(key, on = true) {const ref = useRef(null);const [ok, setOk] = useState(!on || !!GATE_SEEN[key]);
  useEffect(() => {if (!on || GATE_SEEN[key]) {GATE_SEEN[key] = 1;if (!ok) setOk(true);return;}if (ok) setOk(false);
    const chk = () => {const el = ref.current,end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
      if (end || el && el.getBoundingClientRect().bottom <= gateLim() + 12) {GATE_SEEN[key] = 1;setOk(true);}};
    const t = setTimeout(chk, 250),t2 = setTimeout(chk, 1200);window.addEventListener('scroll', chk, { passive: true });window.addEventListener('resize', chk);
    return () => {clearTimeout(t);clearTimeout(t2);window.removeEventListener('scroll', chk);window.removeEventListener('resize', chk);};}, [key, on]);
  const jump = () => {const el = ref.current,de = document.documentElement;const y = el ? el.getBoundingClientRect().bottom + window.scrollY - gateLim() + 16 : de.scrollHeight;
    window.scrollTo({ top: Math.min(Math.max(0, y), de.scrollHeight), behavior: 'smooth' });};
  return [ok, ref, jump];}
// 게이트 버튼 바로 위의 작은 ▼ (누르면 핵심 블록까지 부드럽게 내려간다 · 게이트가 열리면 사라진다)
const GateJump = ({ ok, onJump }) => ok ? null : /*#__PURE__*/React.createElement("button", { type: "button", onClick: onJump, "aria-label": "맨 아래로 이동", className: "gate-jump self-center h-8 w-11 -mb-1 rounded-full border border-line bg-panel/90 text-mute text-[13px] leading-none grid place-items-center shadow" }, /*#__PURE__*/React.createElement("span", { "aria-hidden": "true" }, "▼"));
function Hub({ g, onStart, onRetire, onProfile, onQuit, onShop, onBuy }) {
  const fw = g.flags.farewell === g.year,canRetire = isPro(g.phase) && g.age >= 33 && !fw,MM = isM(g);
  const shopOn = !!((isPro(g.phase) || g.phase === 'military' || g.shop && g.shop.cash > 0) && onShop),[seen, gRef, gJump] = useScrollGate('hub|' + g.year + '|' + g.phase, shopOn);
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement(BaseballCard, { g: g, onClick: onProfile }),
  fw && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4 award-glow" }, /*#__PURE__*/React.createElement("h3", { className: "font-head text-[22px] text-gold" }, "\uC740\uD1F4 \uD22C\uC5B4 \uC2DC\uC98C"), /*#__PURE__*/React.createElement("p", { className: "text-[15px] mt-1" }, "\uC62C \uC2DC\uC98C\uC774 \uD604\uC5ED \uB9C8\uC9C0\uB9C9 \uD574\uB2E4.", '\n', "\uAD6C\uB2E8\uC774 \uB9AC\uADF8 \uBAA8\uB4E0 \uAD6C\uC7A5\uC5D0\uC11C \uC740\uD1F4 \uD22C\uC5B4\uB97C \uC900\uBE44\uD588\uB2E4.")), /*#__PURE__*/
  React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uB2E4\uC74C \uC2DC\uC98C"), /*#__PURE__*/React.createElement("h2", { className: "font-head text-[24px]" }, g.year, " \uC2DC\uC98C \xB7 ", phaseLabel(g)), /*#__PURE__*/React.createElement("p", { className: "text-[15px] mt-1" }, isLH(g) && SEASON_TXT_L[g.league] && SEASON_TXT_L[g.league][g.phase] ? SEASON_TXT_L[g.league][g.phase](g) : MM && SEASON_TXT_M[g.phase] ? SEASON_TXT_M[g.phase](g) : SEASON_TXT[g.phase]),
  MM && (g.phase === 'mlb' || g.phase === 'milb') && /*#__PURE__*/React.createElement("p", { className: "text-[13px] text-mute mt-2" }, g.phase === 'milb' ? `${LV[g.milb.lv].name} · 연봉 ${won(g.salary)} · 승격 기준 OVR ${LC('MLB').promote[g.milb.lv]}` : `서비스 타임 ${g.svc || 0}년 · ${mStage(g)} · 연봉 ${won(g.salary)}${g.mlb.years > 0 ? ` · 계약 총액 ${won(g.mlb.annual * (g.mlb.yrs0 || g.mlb.years))}` : ''}`),
  MM && g.phase === 'mlb' && g.mlb.tv && /*#__PURE__*/React.createElement("p", { className: "text-[13px] text-gold mt-1" }, g.mc && g.mc.tenFive ? '10-and-5 권리 · 전 구단 트레이드 거부권' : '트레이드 거부권 보유'),
  g.contract && /*#__PURE__*/React.createElement("p", { className: "text-[13px] text-mute mt-2" }, `${g.contract.yrs0 ? `${g.contract.yrs0}년 총액 ${won(g.contract.total)} · ` : ''}잔여 ${g.contract.years}년 · 연봉 ${won(g.contract.annual)}`),
  g.phase === 'npb' && g.npb && /*#__PURE__*/React.createElement("p", { className: "text-[13px] text-mute mt-2" }, "NPB \uACC4\uC57D \uC794\uC5EC ", Math.max(0, g.npb.years), "\uB144", g.npb.opt ? ' (1+1 옵션)' : '', " \xB7 \uC5F0\uBD09 ", yen(g.npb.annual), " (\uC57D ", won(g.npb.annual), ")"),
  !MM && g.phase === 'mlb' && g.mlb.annual && g.mlb.years > 0 && /*#__PURE__*/React.createElement("p", { className: "text-[13px] text-mute mt-2" }, "\uBE45\uB9AC\uADF8 \uACC4\uC57D \uC794\uC5EC ", g.mlb.years, "\uB144 \xB7 \uC5F0\uBD09 ", won(g.mlb.annual)),
  g.phase === 'kbo' && !g.contract && /*#__PURE__*/React.createElement("p", { className: "text-[13px] text-mute mt-2" }, "FA\uAE4C\uC9C0 ", Math.max(0, g.fa.need - g.fa.service), "\uC2DC\uC98C \xB7 \uBCD1\uC5ED ", { none: '미필', exempt: '특례 면제', done: '필' }[g.mil.status] || '복무 중')),
  (isPro(g.phase) || g.phase === 'military') && /*#__PURE__*/React.createElement(MoraleBar, { m: g.morale }),
  (isPro(g.phase) || g.phase === 'military' || g.shop && g.shop.cash > 0) && onShop && /*#__PURE__*/React.createElement(ShopPick, { g: g, onShop: onShop, onBuy: onBuy }), /*#__PURE__*/
  React.createElement("section", { ref: gRef, className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, "\uCD5C\uADFC \uC18C\uC2DD"), /*#__PURE__*/React.createElement("ul", { className: "mt-2 space-y-1.5 text-[15px]" }, g.news.slice(0, 6).map((t, i) => /*#__PURE__*/React.createElement("li", { key: i, className: "flex gap-2" }, /*#__PURE__*/React.createElement("span", { className: "font-num text-mute shrink-0" }, t.slice(0, 4)), /*#__PURE__*/React.createElement("span", null, t.slice(5)))))), /*#__PURE__*/
  React.createElement("button", { onClick: onQuit, className: "w-full h-11 mt-4 text-[14px] text-mute underline underline-offset-4" }, "\uC9C0\uAE08 \uC740\uD1F4\uD558\uACE0 \uC0C8\uB85C \uC2DC\uC791\uD558\uAE30")
  ), /*#__PURE__*/
  React.createElement(BottomBar, null, /*#__PURE__*/React.createElement(GateJump, { ok: seen, onJump: gJump }), canRetire && /*#__PURE__*/React.createElement("button", { className: "btn btn-g", onClick: onRetire }, "\uC740\uD1F4 \uC120\uC5B8"), /*#__PURE__*/React.createElement("button", { className: "btn btn-p", disabled: !seen, onClick: () => {if (seen) onStart();} }, g.year, " \uC2DC\uC98C \uC2DC\uC791")));}

// ---------- 이벤트 ----------
function EventCard({ e, onChoose }) {
  const [l, col] = WHO[e.who] || WHO.news;
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/React.createElement("div", { key: e.id, className: "card p-5 rise" }, /*#__PURE__*/
  React.createElement("div", { className: "flex items-center gap-3 mb-3" }, /*#__PURE__*/React.createElement("div", { className: "w-11 h-11 rounded-full grid place-items-center text-[13px] font-bold shrink-0", style: { background: col } }, l), /*#__PURE__*/React.createElement("div", { className: "min-w-0" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute truncate" }, e.speaker), /*#__PURE__*/React.createElement("h2", { className: "font-head text-[26px] leading-tight" }, e.title))), /*#__PURE__*/
  React.createElement("p", { className: "leading-relaxed text-[16px]" }, /*#__PURE__*/React.createElement(Lines, { t: e.text })),
  e.info && /*#__PURE__*/React.createElement("div", { className: "mt-4 rounded-xl border border-gold/40 bg-black/25 p-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] font-bold text-gold mb-1.5" }, "\uD83D\uDCC5 ", e.infoTitle || '참고'), /*#__PURE__*/React.createElement("ul", { className: "space-y-1 text-[14px]" }, e.info.map((x, i) => /*#__PURE__*/React.createElement("li", { key: i }, "\xB7 ", x)))), /*#__PURE__*/React.createElement(MoLine, { mo: e.mo })),
  e.type !== 'notice' && /*#__PURE__*/React.createElement("div", { className: "space-y-3 mt-4" }, e.choices.map((c, i) => /*#__PURE__*/React.createElement("button", { key: i, onClick: () => onChoose(i), className: "choice" }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[16px]" }, c.label), c.sub && /*#__PURE__*/React.createElement("div", { className: "text-[14px] text-mute mt-0.5" }, c.sub))))
  ), e.type === 'notice' && /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", onClick: () => onChoose(0) }, "\uD655\uC778")));}

// ---------- 드래프트 중계 ----------
function Draft({ e, onDone }) {
  const { picks, my } = e.data,target = my || picks.length;
  const [idx, setIdx] = useState(0);const box = useRef(null);
  useEffect(() => {if (idx >= target) return;const t = setTimeout(() => setIdx((i) => i + 1), 800);return () => clearTimeout(t);}, [idx, target]);
  useEffect(() => {if (box.current) box.current.scrollTop = box.current.scrollHeight;}, [idx]);
  const done = idx >= target,nx = picks[Math.min(idx, picks.length - 1)],mp = my ? picks[my - 1] : null,per = e.data.per || 10,M = !!e.data.lg && e.data.lg !== 'KBO';
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("div", { className: "board rounded-2xl border border-line overflow-hidden" }, /*#__PURE__*/
  React.createElement("div", { className: "px-4 py-3 flex items-center justify-between bg-black/40" }, /*#__PURE__*/React.createElement("h2", { className: "font-head text-[22px]" }, e.title), /*#__PURE__*/React.createElement("span", { className: "flex items-center gap-1.5 text-[13px]" }, /*#__PURE__*/React.createElement("span", { className: `w-2 h-2 rounded-full ${done ? 'bg-mute' : 'bg-stitch live'}` }), done ? '종료' : '생중계')), /*#__PURE__*/
  React.createElement("div", { className: "px-4 py-2 text-[14px] border-y border-line bg-black/20" }, done ? my ? '지명 완료' : '전체 지명 종료' : /*#__PURE__*/React.createElement(React.Fragment, null, "\uC9C0\uAE08 \uD638\uBA85: ", /*#__PURE__*/React.createElement("b", null, Math.ceil(nx.i / per), "\uB77C\uC6B4\uB4DC ", (nx.i - 1) % per + 1, "\uC21C\uC704"), " \xB7 ", TEAM[nx.team].name)), /*#__PURE__*/
  React.createElement("div", { ref: box, className: "h-[54vh] overflow-y-auto p-2 space-y-1.5" }, picks.slice(0, idx).map((pk) => /*#__PURE__*/React.createElement("div", { key: pk.i, className: `flex items-center gap-2 rounded-lg px-2.5 h-12 ${pk.me ? 'mepick' : 'bg-white/[.03]'}` }, /*#__PURE__*/
  React.createElement("span", { className: "font-num text-[15px] w-[54px] shrink-0 text-mute" }, Math.ceil(pk.i / per), "R ", (pk.i - 1) % per + 1), /*#__PURE__*/
  React.createElement("span", { className: "text-[13px] font-bold px-2 py-1 rounded shrink-0", style: { background: TEAM[pk.team].c1, color: '#fff' } }, TEAM[pk.team].name), /*#__PURE__*/
  React.createElement("span", { className: `font-bold truncate ${pk.me ? 'text-gold' : ''}` }, pk.name), /*#__PURE__*/React.createElement("span", { className: "text-[12px] text-mute truncate ml-auto shrink-0" }, pk.school, "\xB7", pk.pos))),
  idx === 0 && /*#__PURE__*/React.createElement("div", { className: "text-center text-mute py-16" }, "\uACE7 1\uB77C\uC6B4\uB4DC 1\uC21C\uC704 \uC9C0\uBA85\uC774 \uC2DC\uC791\uB429\uB2C8\uB2E4"))
  ),
  done && /*#__PURE__*/React.createElement("section", { className: "card p-5 mt-4 rise" }, mp ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, Math.ceil(my / per), "\uB77C\uC6B4\uB4DC ", (my - 1) % per + 1, "\uC21C\uC704 \xB7 \uC804\uCCB4 ", my, "\uBC88\uC9F8"), /*#__PURE__*/React.createElement("h2", { className: "font-head text-[30px] leading-tight", style: { color: '#f6f2e6' } }, TEAM[mp.team].name, " \uC9C0\uBA85!"), M ? /*#__PURE__*/React.createElement("p", { className: "mt-1" }, `사이닝 보너스 ${won(e.data.bonus)} · ${e.data.salTxt}`) : /*#__PURE__*/React.createElement("p", { className: "mt-1" }, "\uACC4\uC57D\uAE08 ", won(draftBonus(my)), " \xB7 \uC5F0\uBD09 3,000\uB9CC\uC6D0")) : /*#__PURE__*/
  React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("h2", { className: "font-head text-[28px]" }, "\uB05D\uB0B4 \uC774\uB984\uC774 \uBD88\uB9AC\uC9C0 \uC54A\uC558\uB2E4"), /*#__PURE__*/React.createElement("p", { className: "text-mute mt-1" }, M ? `${picks.length}명의 이름 중 내 이름은 없었다.` : '110명의 이름 중 내 이름은 없었다.')))
  ),
  !done && /*#__PURE__*/React.createElement("button", { onClick: () => setIdx(target), className: "skipbtn fixed right-4 z-40 h-12 px-5 rounded-full bg-chalk text-board font-bold shadow-xl" }, "\uBC14\uB85C \uACB0\uACFC\uBCF4\uAE30 \u203A"),
  done && /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", onClick: onDone }, mp ? '입단 계약하기' : '다음')));}

// ---------- 포스트시즌 중계 ----------
const innOf = (gm) => gm.inn || lineScore(gm.my, gm.op, gm.win);
const isHome = (gm) => innOf(gm).home !== false;
const nInn = (gm) => Math.max(9, innOf(gm).o.length),FHOf = (gm) => 2 * nInn(gm); // 연장 이닝 지원
const PARK = { giants: '사직', tigers: '챔피언스필드', twins: '잠실', lions: '라이온즈파크', landers: '랜더스필드', eagles: '대전 볼파크', bears: '잠실', wiz: '위즈파크', dinos: '창원', heroes: '고척' };
const venueOf = (e, r, gm) => {const t = isHome(gm) ? e.data.team : r.opp;return e.data.venue || PARK[t] || (TEAM[t] ? `${TEAM[t].name} 홈` : '');};
function LineScore({ gm, half, team: me, opp: them, live }) {
  const I = innOf(gm),L = nInn(gm),cols = [...Array(L).keys()],hm = isHome(gm),opp = hm ? them : me,team = hm ? me : them;
  const top = (i) => half >= 2 * i + 1,bot = (i) => half >= 2 * i + 2;
  const sum = (a, f) => a.reduce((t, v, i) => t + (f(i) ? v : 0), 0);
  const so = sum(I.o, top),sm = sum(I.m, (i) => bot(i) && !(i === L - 1 && I.x));
  const cell = (v, show, cur, k) => /*#__PURE__*/React.createElement("td", { key: k, className: `text-center font-num text-[15px] py-1 ${cur ? 'bg-gold/25' : ''}` }, show ? v : '');
  const curT = live ? Math.floor((half - 1) / 2) : -1,curTop = live && half % 2 === 1;
  return /*#__PURE__*/React.createElement("table", { className: "w-full table-fixed" }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", { className: "text-[11px] text-mute" }, /*#__PURE__*/React.createElement("th", { className: "w-[74px]" }), cols.map((i) => /*#__PURE__*/React.createElement("th", { key: i, className: "font-normal" }, i + 1)), /*#__PURE__*/React.createElement("th", { className: "w-9 font-normal text-chalk" }, "R"))), /*#__PURE__*/
  React.createElement("tbody", null, /*#__PURE__*/
  React.createElement("tr", { className: "border-t border-line" }, /*#__PURE__*/React.createElement("td", { className: "py-1" }, /*#__PURE__*/React.createElement("span", { className: "text-[12px] font-bold px-1.5 py-0.5 rounded", style: { background: opp.c1, color: '#fff' } }, opp.name)), cols.map((i) => cell(I.o[i], top(i), curTop && curT === i, i)), /*#__PURE__*/React.createElement("td", { className: "text-center font-num text-[18px] text-gold" }, so)), /*#__PURE__*/
  React.createElement("tr", { className: "border-t border-line" }, /*#__PURE__*/React.createElement("td", { className: "py-1" }, /*#__PURE__*/React.createElement("span", { className: "text-[12px] font-bold px-1.5 py-0.5 rounded", style: { background: team.c1, color: '#fff' } }, team.name)), cols.map((i) => i === L - 1 && I.x && bot(i) ? /*#__PURE__*/React.createElement("td", { key: i, className: "text-center font-num text-[15px] text-mute" }, "X") : cell(I.m[i], bot(i), live && !curTop && curT === i, i)), /*#__PURE__*/React.createElement("td", { className: "text-center font-num text-[18px] text-gold" }, sm))
  ));}
function leadMsg(gm, half) {// 직전 반 이닝에서 리드가 바뀌었는지
  const I = innOf(gm),L = nInn(gm);const score = (h) => {let o = 0,m = 0;for (let i = 0; i < L; i++) {if (h >= 2 * i + 1) o += I.o[i] || 0;if (h >= 2 * i + 2 && !(i === L - 1 && I.x)) m += I.m[i] || 0;}return [m, o];};
  const ld = ([m, o]) => m > o ? 1 : m < o ? -1 : 0;if (half < 2) return null;const hm = isHome(gm),fx = ([h, a]) => hm ? [h, a] : [a, h];
  const [a, b] = fx(score(half)),[c, d] = fx(score(half - 1));const now = ld([a, b]),was = ld([c, d]);
  if (now === was || a + b === c + d) return null;if (now === 0) return '동점!';if (was === 0) return now > 0 ? '리드를 잡았다!' : '리드를 내줬다…';return now > 0 ? '역전!' : '역전당했다…';}
function halfRuns(gm, h) {const I = innOf(gm),hm = isHome(gm),i = Math.floor((h - 1) / 2);if (h < 1) return { side: null, r: 0 };if (h % 2 === 1) return { side: hm ? 'op' : 'my', r: I.o[i] || 0 };return { side: hm ? 'my' : 'op', r: i === nInn(gm) - 1 && I.x ? 0 : I.m[i] || 0 };}
const MY_HIT = [['적시타! 주자가 홈을 밟는다', '희생플라이로 한 점', '상대 폭투 틈에 홈으로!', '밀어내기 볼넷으로 한 점', '솔로 홈런! 담장을 넘겼다'], ['2타점 적시 2루타!', '투런 홈런! 관중석이 뒤집혔다', '연속 안타로 두 점'], ['싹쓸이 3타점 2루타!', '스리런 홈런! 응원가가 울려 퍼진다'], ['만루 홈런! 그랜드슬램!', '빅이닝! 타선이 폭발했다']];
const OP_HIT = [['상대 적시타… 한 점을 내줬다', '상대 솔로 홈런. 침묵하는 홈 관중', '실책으로 한 점을 헌납했다'], ['상대 투런포… 분위기가 식는다', '적시 2루타로 두 점 허용'], ['상대 스리런. 덕아웃이 얼어붙었다'], ['대량 실점… 악몽 같은 이닝']];
function runMsg(gm, h) {const { side, r } = halfRuns(gm, h);if (!r) return null;const L = side === 'my' ? MY_HIT : OP_HIT,arr = L[Math.min(r, 4) - 1],t = arr[(gm.my * 7 + gm.op * 3 + h) % arr.length];return { side, t: r >= 5 ? side === 'my' ? `${r}점 빅이닝! 타선 대폭발` : `${r}점 대량 실점…` : t, r };}
// ---------- 9회 승부처 미니게임 ----------
const mSkill = (men) => clamp(.8 + (men - 50) / 150, .8, 1.15);
// 사기가 낮을수록 게이지가 빨라져 맞추기 어렵다
const moSpeed = (mo) => clamp(1 + (5 - (typeof mo === 'number' ? mo : 5)) * .09, .86, 1.45);
// 사기가 높을수록 판정 구간이 넓어지고, 낮을수록 좁아진다
const moWidth = (mo) => clamp(1 + ((typeof mo === 'number' ? mo : 5) - 5) * .07, .7, 1.3);
const MoTag = ({ mo }) => typeof mo === 'number' && mo < 4 ? /*#__PURE__*/React.createElement("div", { className: "text-center text-[12px] text-[#ff9a8f] mb-1" }, "\uC0AC\uAE30\uAC00 \uB5A8\uC5B4\uC838 \uC190\uC774 \uAD73\uC5C8\uB2E4\u2026 \uAC8C\uC774\uC9C0\uAC00 \uD3C9\uC18C\uBCF4\uB2E4 \uBE60\uB974\uB2E4") : typeof mo === 'number' && mo >= 7 ? /*#__PURE__*/React.createElement("div", { className: "text-center text-[12px] text-[#7fd18a] mb-1" }, "\uC0AC\uAE30 \uCDA9\uB9CC! \uACF5\uC774 \uD06C\uAC8C \uBCF4\uC778\uB2E4") : null;
function HitterGame({ men, mo, onResult, walk = true }) {const WO = !!walk;
  const [mode, setMode] = useState(null),[pos, setPos] = useState(0),[res, setRes] = useState(null),[fouls, setFouls] = useState(0),[msg, setMsg] = useState('');
  const zone = useRef(.3 + Math.random() * .4),raf = useRef(0),pr = useRef(0),lock = useRef(false);
  // 풀스윙: 빨간 구간만 (맞히면 홈런, 놓치면 삼진) · 컨택: 노란 구간(파울, 최대 2번) 안에 빨간 구간(안타·2루타)
  const sk = mSkill(men) * moWidth(mo),W = (mode === 'A' ? .024 : .024) * sk,NEAR = .06 * sk,per = (mode === 'A' ? 1000 : 1300) / moSpeed(mo);
  useEffect(() => {if (!mode || res) return;const t0 = performance.now();const loop = (t) => {const x = (t - t0) % (per * 2) / per,p = x <= 1 ? x : 2 - x;pr.current = p;setPos(p);raf.current = requestAnimationFrame(loop);};raf.current = requestAnimationFrame(loop);return () => cancelAnimationFrame(raf.current);}, [mode, res, fouls]);
  const done = (z) => {lock.current = true;cancelAnimationFrame(raf.current);setRes(z);setTimeout(() => onResult({ mode, z }), 1000);};
  const swing = () => {if (lock.current) return;const d = Math.abs(pr.current - zone.current);
    if (d <= W) done('hit');else if (mode === 'B' && d <= NEAR && fouls < 2) {setFouls(fouls + 1);setMsg(fouls === 0 ? '파울! 끈질기게 커트해냈다. 한 번 더!' : '또 파울! 이번이 마지막 기회다');zone.current = .3 + Math.random() * .4;} else done('miss');};
  if (!mode) return /*#__PURE__*/React.createElement("div", { className: "space-y-2.5 mt-2" }, /*#__PURE__*/
  React.createElement("button", { className: "choice", onClick: () => setMode('A') }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[16px]" }, "[\uB178\uB9BC\uC218 \uD480\uC2A4\uC719]"), /*#__PURE__*/React.createElement("div", { className: "text-[14px] text-mute mt-0.5" }, WO ? '빨간 구간이 아주 좁다 · 맞히면 끝내기 홈런, 놓치면 삼진' : '빨간 구간이 아주 좁다 · 맞히면 역전 홈런, 놓치면 삼진')), /*#__PURE__*/
  React.createElement("button", { className: "choice", onClick: () => setMode('B') }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[16px]" }, "[\uB048\uC9C8\uAE34 \uC2B9\uBD80 & \uCEE8\uD0DD]"), /*#__PURE__*/React.createElement("div", { className: "text-[14px] text-mute mt-0.5" }, "\uB178\uB780 \uAD6C\uAC04\uC740 \uD30C\uC6B8\uB85C \uD55C \uBC88 \uB354 (\uCD5C\uB300 2\uBC88) \xB7 \uC548\uCABD \uBE68\uAC04 \uAD6C\uAC04\uC744 \uB9DE\uD788\uBA74 \uC548\uD0C0\uB098 2\uB8E8\uD0C0 \xB7 \uBC97\uC5B4\uB098\uBA74 \uC544\uC6C3")));
  return /*#__PURE__*/React.createElement("div", { className: "mt-2 select-none" }, /*#__PURE__*/
  React.createElement(MoTag, { mo: mo }), /*#__PURE__*/React.createElement("div", { className: "text-[14px] text-center mb-2" }, res ? res === 'hit' ? /*#__PURE__*/React.createElement("b", { className: "text-gold pop inline-block" }, "\uD0C0\uC774\uBC0D \uC644\uBCBD!") : /*#__PURE__*/React.createElement("b", { className: "text-[#ff7a6e] pop inline-block" }, "\uD0C0\uC774\uBC0D\uC774 \uC5B4\uAE0B\uB0AC\uB2E4\u2026") : msg ? /*#__PURE__*/React.createElement("b", { className: "text-[#7fd18a]" }, msg) : '커서가 빨간 구간에 들어올 때 스윙!'), /*#__PURE__*/
  React.createElement("div", { onPointerDown: swing, className: "relative h-14 rounded-xl bg-black/50 border border-line overflow-hidden", style: { touchAction: 'none' } },
  mode === 'B' && /*#__PURE__*/React.createElement("div", { className: "absolute inset-y-0", style: { left: `${(zone.current - NEAR) * 100}%`, width: `${NEAR * 200}%`, background: '#d9b24a' } }), /*#__PURE__*/
  React.createElement("div", { className: "absolute inset-y-0", style: { left: `${(zone.current - W) * 100}%`, width: `${W * 200}%`, background: '#e5483f' } }), /*#__PURE__*/
  React.createElement("div", { className: "absolute inset-y-0 w-1.5 -ml-[3px] bg-chalk shadow-xl", style: { left: `${pos * 100}%` } })), /*#__PURE__*/
  React.createElement("button", { className: "btn btn-p mt-3", disabled: !!res, onClick: swing }, "\uC2A4\uC719!"));}
function PitcherGame({ men, mo, onResult }) {
  const [mode, setMode] = useState(null),[r, setR] = useState(1),[res, setRes] = useState(null),[holding, setHolding] = useState(false);const raf = useRef(0),rr = useRef(1),lock = useRef(false),on = useRef(false);
  // 내 공을 믿는다(own): 판정 구간 아주 좁음 · 성공=삼진, 실패=무조건 피홈런 / 포수 리드(lead): 구간 넓음 · 성공해도 안타 가능
  const sk = mSkill(men) * moWidth(mo),T = .24,B = (mode === 'own' ? .018 : .033) * sk,DUR = 1500 / moSpeed(mo),SZ = 210;
  const release = () => {if (lock.current || !on.current) return;on.current = false;lock.current = true;cancelAnimationFrame(raf.current);setHolding(false);
    const v = rr.current,z = Math.abs(v - T) <= B ? 'perfect' : v > T ? 'early' : 'late';setRes(z);setTimeout(() => onResult({ mode, z }), 1000);};
  const start = (e) => {if (e && e.preventDefault) e.preventDefault();if (lock.current || on.current) return;on.current = true;setHolding(true);const t0 = performance.now();
    const loop = (t) => {const v = Math.max(0, 1 - (t - t0) / DUR);rr.current = v;setR(v);if (v <= 0) {release();return;}raf.current = requestAnimationFrame(loop);};raf.current = requestAnimationFrame(loop);};
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const L = { perfect: ['완벽한 릴리스!', 'text-gold'], early: ['공이 일찍 빠졌다!', 'text-[#ff9a8f]'], late: ['너무 세게 쥐었다!', 'text-[#ff7a6e]'] };
  if (!mode) return /*#__PURE__*/React.createElement("div", { className: "space-y-2.5 mt-2" }, /*#__PURE__*/React.createElement("p", { className: "text-[14px] text-[#c9d6cc]" }, "\uD3EC\uC218\uAC00 \uC0AC\uC778\uC744 \uB0B8\uB2E4. \uADF8\uB7F0\uB370 \uB0B4\uAC00 \uB358\uC9C0\uACE0 \uC2F6\uC740 \uACF5\uC740 \uB530\uB85C \uC788\uB2E4."), /*#__PURE__*/
  React.createElement("button", { className: "choice", onClick: () => setMode('own') }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[16px]" }, "[\uB0B4 \uACF5\uC744 \uBBFF\uB294\uB2E4]"), /*#__PURE__*/React.createElement("div", { className: "text-[14px] text-mute mt-0.5" }, "\uACE0\uAC1C\uB97C \uC813\uACE0 \uB358\uC9C0\uACE0 \uC2F6\uC740 \uACF5\uC744 \uB358\uC9C4\uB2E4 \xB7 \uD310\uC815 \uAD6C\uAC04\uC774 \uC544\uC8FC \uC881\uB2E4 \xB7 \uC131\uACF5\uD558\uBA74 \uC0BC\uC9C4, \uC2E4\uD328\uD558\uBA74 \uBB34\uC870\uAC74 \uD53C\uD648\uB7F0")), /*#__PURE__*/
  React.createElement("button", { className: "choice", onClick: () => setMode('lead') }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[16px]" }, "[\uD3EC\uC218\uC758 \uB9AC\uB4DC\uB97C \uB530\uB978\uB2E4]"), /*#__PURE__*/React.createElement("div", { className: "text-[14px] text-mute mt-0.5" }, "\uC0AC\uC778\uB300\uB85C \uB358\uC9C4\uB2E4 \xB7 \uD310\uC815 \uAD6C\uAC04\uC774 \uB113\uB2E4 \xB7 \uC131\uACF5\uD574\uB3C4 \uC548\uD0C0\uB294 \uB9DE\uC744 \uC218 \uC788\uACE0, \uC2E4\uD328\uD558\uBA74 \uC801\uC2DC\uD0C0\uB97C \uB9DE\uB294\uB2E4")));
  return /*#__PURE__*/React.createElement("div", { className: "mt-2 select-none" }, /*#__PURE__*/
  React.createElement(MoTag, { mo: mo }), /*#__PURE__*/React.createElement("div", { className: "text-[14px] text-center mb-2" }, res ? /*#__PURE__*/React.createElement("b", { className: `pop inline-block ${L[res][1]}` }, L[res][0]) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("span", { className: "block" }, "\uBC84\uD2BC\uC744 \uB204\uB974\uACE0 \uC788\uC73C\uBA74 \uC6D0\uC774 \uC904\uC5B4\uB4E0\uB2E4."), /*#__PURE__*/React.createElement("span", { className: "block" }, "\uAE08\uC0C9 \uACE0\uB9AC\uC5D0 \uB2FF\uC744 \uB54C \uC190\uC744 \uB5BC\uB77C!"))), /*#__PURE__*/
  React.createElement("div", { className: "relative mx-auto", style: { width: SZ, height: SZ } }, /*#__PURE__*/
  React.createElement("div", { className: "absolute rounded-full border-gold/70", style: { width: (T + B) * SZ, height: (T + B) * SZ, left: (1 - T - B) * SZ / 2, top: (1 - T - B) * SZ / 2, borderWidth: B * SZ, borderStyle: 'solid' } }), /*#__PURE__*/
  React.createElement("div", { className: "absolute rounded-full border-4 border-chalk", style: { width: r * SZ, height: r * SZ, left: (1 - r) * SZ / 2, top: (1 - r) * SZ / 2, background: 'rgba(255,255,255,.06)' } }), /*#__PURE__*/
  React.createElement("div", { className: "absolute inset-0 grid place-items-center text-[30px]" }, "\u26BE")), /*#__PURE__*/
  React.createElement("button", { className: `btn btn-p mt-3 ${holding ? 'opacity-80' : ''}`, disabled: !!res, style: { touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }, onContextMenu: (e) => e.preventDefault(), onPointerDown: start, onPointerUp: release, onPointerLeave: release, onPointerCancel: release }, holding ? '손을 뗄 타이밍!' : '꾹 눌러서 와인드업'));}
function ClutchPlay({ gm, men, mo, onResult }) {const [sent, setSent] = useState(false);const go = (v) => {if (sent) return;setSent(true);onResult(v);};
  return /*#__PURE__*/React.createElement("div", { className: "mt-2 rounded-xl border border-gold/50 bg-black/30 p-3 text-left" }, /*#__PURE__*/
  React.createElement("div", { className: "text-[13px] font-bold text-gold" }, "\u26A1 ", gm.innTxt || '9회말', " \uC2B9\uBD80\uCC98"), /*#__PURE__*/React.createElement("p", { className: "text-[15px] mt-1" }, gm.sit || `${gm.label} · ${CLUTCH_SIT[gm.role]}`),
  gm.role === 'H' ? /*#__PURE__*/React.createElement(HitterGame, { men: men, mo: mo, onResult: go, walk: !!(gm.home && (gm.half || 18) >= 18 && (gm.half || 18) % 2 === 0) }) : /*#__PURE__*/React.createElement(PitcherGame, { men: men, mo: mo, onResult: go }));}
// ---------- 가로 2단 라이브 중계 (승부처 경기 전용) ----------
const BASES_OF = (rt) => ({ '1루': [1], '2루': [2], '1·3루': [1, 3], '2·3루': [2, 3], '1·2루': [1, 2], '만루': [1, 2, 3] })[rt] || [];
const castSeed = (gm, h) => Math.abs((gm.my * 7 + gm.op * 3 + h * 13 + (gm.half || 0) * 5) % 97) / 97;
function scoreAt(gm, half) {const I = innOf(gm),L = nInn(gm);let a = 0,hm = 0;for (let i = 0; i < L; i++) {if (half >= 2 * i + 1) a += I.o[i] || 0;if (half >= 2 * i + 2 && !(i === L - 1 && I.x)) hm += I.m[i] || 0;}return [a, hm];}
function castEvent(gm, h) {const B = gm.box,u = castSeed(gm, h),ang = u * 80 - 40;
  if (gm.clutch && h === gm.half) {const w = gm.clutch.how;return { type: w === 'hr' || w === 'phr' ? 'hr' : w === 'h2' ? 'dbl' : ['hit', 'pwl', 'psh', 'psl', 'pdf'].includes(w) ? 'hit' : ['hk', 'hkr', 'pk'].includes(w) ? 'k' : 'gb', ang, clutch: true };}
  const pa = B && B.kind === 'H' && B.pas.find((x) => x.h === h);if (pa) {const t = pa.res;return { type: t === 'HR' ? 'hr' : t === '2B' ? 'dbl' : t === '1B' ? 'hit' : t === 'K' ? 'k' : t === 'BB' ? 'bb' : 'out', ang };}
  const r = halfRuns(gm, h).r;if (r) {const m = runMsg(gm, h);return { type: m ? runKind(m.t) : 'hit', ang };}return { type: u < .35 ? 'k' : u < .7 ? 'gb' : 'out', ang };}
const FIELDERS = [['투', 100, 121], ['포', 100, 174], ['1', 134, 117], ['2', 121, 99], ['유', 79, 99], ['3', 66, 117], ['좌', 48, 62], ['중', 100, 38], ['우', 152, 62]];
// 득점 문구 → 연출 종류
const runKind = (t) => /밀어내기/.test(t) ? 'bbw' : /폭투/.test(t) ? 'wp' : /희생플라이/.test(t) ? 'sf' : /실책/.test(t) ? 'err' : /홈런|그랜드슬램|스리런|투런|솔로|런포/.test(t) ? 'hr' : /2루타|싹쓸이/.test(t) ? 'dbl' : 'hit';
// 실밥 그린 야구공 (자식으로 애니메이션을 받는다)
const Ball = ({ r = 2.7, children, hide }) => /*#__PURE__*/React.createElement("g", { opacity: hide ? 0 : 1 }, /*#__PURE__*/React.createElement("circle", { r: r, fill: "#fff", stroke: "#c9c9c0", strokeWidth: ".3" }), /*#__PURE__*/React.createElement("path", { d: `M${-r * .62} ${-r * .72} Q${-r * .2} 0 ${-r * .62} ${r * .72} M${r * .62} ${-r * .72} Q${r * .2} 0 ${r * .62} ${r * .72}`, stroke: "#d0342c", strokeWidth: ".5", fill: "none", strokeDasharray: ".7 .45" }), children);
const FTXT = ({ t, c, b, y = 22, s = 15 }) => /*#__PURE__*/React.createElement("text", { x: "100", y: y, textAnchor: "middle", fill: c, fontSize: s, fontWeight: "900", opacity: "0", stroke: "#0c2016", strokeWidth: ".6", paintOrder: "stroke" }, t, /*#__PURE__*/React.createElement("animate", { attributeName: "opacity", from: "0", to: "1", begin: b, dur: ".25s", fill: "freeze" }));
function Field({ ev, bases, k, score, myDef, dc }) {dc = dc || { c1: myDef ? '#e4e4dc' : '#1d1d1d', c2: '#000' };const H = [100, 165],P = [100, 128],BS = { 1: [138, 127], 2: [100, 89], 3: [62, 127] };
  const to = (d, a) => [H[0] + d * Math.sin(a * Math.PI / 180), H[1] - d * Math.cos(a * Math.PI / 180)];
  const t = ev && ev.type,ang = ev ? ev.ang : 0;
  const D = { hr: 158, dbl: 118, hit: 92, sf: 104, out: 100, gb: 48, err: 48 }[t] || 0,T = to(D, t === 'dbl' ? ang < 0 ? -28 : 28 : ang);
  const apex = { hr: -26, dbl: -8, hit: -5, sf: -34, out: -26, gb: -1, err: -1 }[t] || 0,C = [(H[0] + T[0]) / 2, (H[1] + T[1]) / 2 + apex];
  const fly = D ? `M${H[0]} ${H[1]} Q${C[0]} ${C[1]} ${T[0]} ${T[1]}` : null,fdur = { hr: '1.1s', dbl: '.75s', hit: '.55s', sf: '1.1s', out: '1s', gb: '.4s', err: '.4s' }[t] || '.6s';
  const errP = t === 'err' ? `M${T[0]} ${T[1]} L${to(82, ang + 8)[0]} ${to(82, ang + 8)[1]}` : null;
  const B0 = t === 'bbw' ? [1, 2, 3] : bases,pitchEnd = t === 'wp' ? '105 179' : `${H[0]} ${H[1] - 2}`;
  // 주자 경로
  const R3 = `M62 127 L100 165`,R2 = `M100 89 L62 127 L100 165`,R1 = `M138 127 L100 89 L62 127 L100 165`,CIR = `M100 165 L138 127 L100 89 L62 127 L100 165`;
  let runs = [],rb = '.6s';const sc = Math.max(0, score | 0);
  if (t === 'hr') {runs = [CIR, ...[R3, R2, R1].slice(0, Math.max(0, sc - 1))];rb = '.5s';} else
  if (t === 'dbl') runs = [R3, R2, R1].slice(0, Math.max(1, sc));else
  if (t === 'hit' || t === 'err') runs = [R3, R2].slice(0, Math.max(1, Math.min(2, sc)));else
  if (t === 'sf') {runs = [R3];rb = '1.45s';} else
  if (t === 'wp') {runs = [R3];rb = '.45s';} else
  if (t === 'bbw') {runs = [R3, 'M100 89 L62 127', 'M138 127 L100 89', 'M100 165 L138 127'];rb = '.55s';} else
  if (t === 'bb') {runs = ['M100 165 L138 127'];rb = '.55s';} else
  if (sc > 0) runs = [R3];
  const BH1 = 'M100 165 L138 127',BH2 = 'M100 165 L138 127 L100 89';if (t === 'hit' || t === 'err' || t === 'gb') runs = [...runs, BH1];else if (t === 'dbl') runs = [...runs, BH2];
  const rdur = (p) => p === CIR ? '1.8s' : p === R1 || p === 'M100 165 L138 127 L100 89' ? '1.4s' : p === R2 ? '1.1s' : '.8s';
  return /*#__PURE__*/React.createElement("svg", { key: k, viewBox: "0 0 200 180", className: "w-full h-auto block", role: "img", "aria-label": "\uC57C\uAD6C\uC7A5 \uD0D1\uBDF0" }, /*#__PURE__*/
  React.createElement("rect", { width: "200", height: "180", fill: "#0c2016" }), /*#__PURE__*/
  React.createElement("path", { d: "M100 165 L1 66 A140 140 0 0 1 199 66 Z", fill: "#1f5c34" }), /*#__PURE__*/
  React.createElement("path", { d: "M100 165 L1 66 A140 140 0 0 1 199 66 Z", fill: "none", stroke: "#e9c25b", strokeOpacity: ".55", strokeWidth: "1.2" }),
  [0, 1, 2, 3, 4].map((i) => /*#__PURE__*/React.createElement("path", { key: i, d: `M100 165 L${100 - 140 * Math.sin((45 - i * 22.5) * Math.PI / 180)} ${165 - 140 * Math.cos((45 - i * 22.5) * Math.PI / 180)}`, stroke: "#2a6e40", strokeWidth: "9", opacity: ".35" })), /*#__PURE__*/
  React.createElement("path", { d: "M100 172 L144 127 L100 80 L56 127 Z", fill: "#a8743f" }), /*#__PURE__*/React.createElement("path", { d: "M100 158 L131 127 L100 96 L69 127 Z", fill: "#2a7040" }), /*#__PURE__*/
  React.createElement("circle", { cx: "100", cy: "128", r: "6", fill: "#a8743f" }), /*#__PURE__*/React.createElement("circle", { cx: "100", cy: "128", r: "1.6", fill: "#eef3ea" }), /*#__PURE__*/
  React.createElement("path", { d: "M100 165 L1 66 M100 165 L199 66", stroke: "#eef3ea", strokeOpacity: ".7", strokeWidth: ".8" }),
  [1, 2, 3].map((b) => /*#__PURE__*/React.createElement("rect", { key: b, x: BS[b][0] - 3.5, y: BS[b][1] - 3.5, width: "7", height: "7", transform: `rotate(45 ${BS[b][0]} ${BS[b][1]})`, fill: B0.includes(b) ? '#e9c25b' : '#eef3ea', stroke: B0.includes(b) ? '#fff3c4' : 'none' })), /*#__PURE__*/
  React.createElement("path", { d: "M96 163 L104 163 L104 166 L100 169 L96 166 Z", fill: "#eef3ea" }), /*#__PURE__*/
  React.createElement("defs", null, /*#__PURE__*/React.createElement("radialGradient", { id: "stGl", cx: ".35", cy: ".3", r: ".8" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#fff", stopOpacity: ".75" }), /*#__PURE__*/React.createElement("stop", { offset: ".45", stopColor: "#fff", stopOpacity: ".08" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#000", stopOpacity: ".35" }))),
  FIELDERS.map(([n, x, y]) => /*#__PURE__*/React.createElement("g", { key: 'f' + n }, /*#__PURE__*/React.createElement("ellipse", { cx: x + .8, cy: y + 1.6, rx: "4.2", ry: "2.2", fill: "#000", opacity: ".35" }), /*#__PURE__*/React.createElement("circle", { cx: x, cy: y, r: "4.2", fill: dc.c1, stroke: dc.c2, strokeWidth: ".7" }), /*#__PURE__*/React.createElement("circle", { cx: x, cy: y, r: "4.2", fill: "url(#stGl)" }))),
  !runs.length && B0.map((b) => /*#__PURE__*/React.createElement("circle", { key: 'r' + b, cx: BS[b][0] + (b === 1 ? 5 : b === 3 ? -5 : 0), cy: BS[b][1] - 6, r: "3", fill: "#ff7a6e", stroke: "#fff", strokeWidth: ".6" })),
  runs.map((p, i) => /*#__PURE__*/React.createElement("circle", { key: 'm' + i, r: "3", fill: "#ff7a6e", stroke: "#fff", strokeWidth: ".6" }, /*#__PURE__*/React.createElement("animateMotion", { dur: rdur(p), begin: rb, fill: "freeze", path: p }))),
  t && /*#__PURE__*/React.createElement(Ball, { r: 2.3 }, /*#__PURE__*/React.createElement("animateMotion", { dur: t === 'wp' ? '.5s' : '.35s', fill: "freeze", path: `M${P[0]} ${P[1]} L${pitchEnd}` }), fly && /*#__PURE__*/React.createElement("set", { attributeName: "opacity", to: "0", begin: ".35s", fill: "freeze" })),
  fly && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", { d: fly, fill: "none", stroke: "#fff", strokeOpacity: "0", strokeDasharray: "2 3", strokeWidth: "1" }, /*#__PURE__*/React.createElement("animate", { attributeName: "stroke-opacity", from: "0", to: ".55", begin: ".35s", dur: ".3s", fill: "freeze" })), /*#__PURE__*/
  React.createElement("g", { opacity: "0" }, /*#__PURE__*/React.createElement("set", { attributeName: "opacity", to: "1", begin: ".35s", fill: "freeze" }), /*#__PURE__*/React.createElement(Ball, { r: 3 }, /*#__PURE__*/React.createElement("animateMotion", { dur: fdur, begin: ".35s", fill: "freeze", path: fly, rotate: "auto" })),
  errP && /*#__PURE__*/React.createElement(Ball, { r: 3 }, /*#__PURE__*/React.createElement("set", { attributeName: "opacity", to: "0", begin: "0s", dur: ".75s" }), /*#__PURE__*/React.createElement("animateMotion", { dur: ".5s", begin: ".75s", fill: "freeze", path: errP })))),
  t === 'hr' && /*#__PURE__*/React.createElement(FTXT, { t: "\uD648\uB7F0!", c: "#e9c25b", b: "1.3s" }),
  t === 'dbl' && /*#__PURE__*/React.createElement(FTXT, { t: "2\uB8E8\uD0C0!", c: "#7fd18a", b: "1s" }),
  t === 'hit' && /*#__PURE__*/React.createElement(FTXT, { t: "\uC801\uC2DC\uD0C0!", c: "#7fd18a", b: ".9s" }),
  t === 'sf' && /*#__PURE__*/React.createElement(FTXT, { t: "\uD76C\uC0DD\uD50C\uB77C\uC774", c: "#e9c25b", b: "1.4s" }),
  t === 'err' && /*#__PURE__*/React.createElement(FTXT, { t: "\uC2E4\uCC45!", c: "#ff9a8f", b: ".8s" }),
  t === 'wp' && /*#__PURE__*/React.createElement(FTXT, { t: "\uD3ED\uD22C!", c: "#ff9a8f", b: ".5s", y: 150 }),
  t === 'bbw' && /*#__PURE__*/React.createElement(FTXT, { t: "\uBC00\uC5B4\uB0B4\uAE30 \uBCFC\uB137", c: "#e9c25b", b: ".4s", y: 150, s: 13 }),
  t === 'bb' && /*#__PURE__*/React.createElement(FTXT, { t: "\uBCFC\uB137", c: "#7fd18a", b: ".4s", y: 150 }),
  t === 'k' && /*#__PURE__*/React.createElement(FTXT, { t: "K", c: "#ff7a6e", b: ".4s", y: 150, s: 16 })
  );}
function Lights({ n, max, c }) {return /*#__PURE__*/React.createElement("span", { className: "inline-flex gap-1 align-middle" }, [...Array(max)].map((_, i) => /*#__PURE__*/React.createElement("span", { key: i, className: "w-2.5 h-2.5 rounded-full inline-block", style: { background: i < n ? c : '#24372c' } })));}
function Scorebug({ gm, half, team, opp, count, at }) {const hm = isHome(gm),away = hm ? opp : team,home = hm ? team : opp,[a, h] = scoreAt(gm, half),L = nInn(gm),FH = FHOf(gm);
  const ih = at || Math.max(1, half),inn = Math.min(L, Math.ceil(ih / 2)),lbl = at ? `${inn}회${ih % 2 ? '초' : '말'}` : half === 0 ? '경기 전' : half >= FH ? '경기 종료' : `${inn}회${ih % 2 ? '초' : '말'}`;
  const row = (t, v, side) => /*#__PURE__*/React.createElement("div", { className: "flex items-center gap-2" }, /*#__PURE__*/React.createElement("span", { className: "w-1.5 h-6 rounded", style: { background: t.c1 } }), /*#__PURE__*/React.createElement("span", { className: "font-bold text-[15px] truncate flex-1" }, t.name, t.id === team.id && /*#__PURE__*/React.createElement("span", { className: "text-gold text-[11px] ml-1" }, "MY")), /*#__PURE__*/React.createElement("span", { className: "font-num text-[26px] leading-none w-8 text-right" }, v));
  return /*#__PURE__*/React.createElement("div", { className: "bg-black/70 px-3 py-2 flex gap-3 items-center border-b border-line" }, /*#__PURE__*/
  React.createElement("div", { className: "flex-1 space-y-1" }, row(away, a), row(home, h)), /*#__PURE__*/
  React.createElement("div", { className: "text-center px-2 border-l border-line" }, /*#__PURE__*/React.createElement("div", { className: "font-head text-[18px] leading-tight" }, lbl), /*#__PURE__*/
  React.createElement("div", { className: "text-[11px] mt-1 space-y-0.5 text-left" }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", { className: "inline-block w-3" }, "B"), /*#__PURE__*/React.createElement(Lights, { n: count.b, max: 3, c: "#7fd18a" })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", { className: "inline-block w-3" }, "S"), /*#__PURE__*/React.createElement(Lights, { n: count.s, max: 2, c: "#e9c25b" })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("b", { className: "inline-block w-3" }, "O"), /*#__PURE__*/React.createElement(Lights, { n: count.o, max: 2, c: "#ff7a6e" })))), /*#__PURE__*/
  React.createElement("svg", { viewBox: "0 0 40 30", className: "w-12 h-9 shrink-0", "aria-label": "\uC8FC\uC790 \uC0C1\uD669" }, [[2, 20, 6], [1, 32, 18], [3, 8, 18]].map(([b, x, y]) => /*#__PURE__*/React.createElement("rect", { key: b, x: x - 5, y: y - 5, width: "10", height: "10", transform: `rotate(45 ${x} ${y})`, fill: count.bases.includes(b) ? '#e9c25b' : '#24372c', stroke: "#3a5546" }))));}
function castBoxAt(gm, half) {const B = gm.box;if (!B) return null;const h0 = gm.half,fin = B.fin && half >= h0 ? [B.fin] : [];
  if (B.kind === 'H') {const L = B.pas.filter((x) => half >= x.h).concat(fin),c = (k) => L.filter((x) => x.res === k).length;
    const H = c('1B') + c('2B') + c('HR'),AB = L.length - c('BB'),RBI = L.reduce((s, x) => s + (x.rbi || 0), 0),R = L.reduce((s, x) => s + (x.r || 0), 0);
    return { kind: 'H', AB, H, HR: c('HR'), RBI, R, BB: c('BB'), SO: c('K'), L };}
  const L = B.inns.filter((x) => x.pre ? half >= h0 - 1 : half >= x.h).concat(fin),S = (k) => L.reduce((s, x) => s + (x[k] || 0), 0);
  return { kind: 'P', outs: S('outs'), H: S('H'), R: S('R'), K: S('K'), BB: S('BB'), P: S('P'), L };}
function badgeOf(gm, half) {const B = gm.box;if (!B) return '출전';if (B.kind === 'H') return `선발 출전 · ${B.order}번 타자 ${B.pos}`;
  if (B.role === 'SP') return `선발 투수 등판${half >= FHOf(gm) ? ' · 경기 종료' : ''}`;
  if (half < gm.half - 1) return B.role === 'CL' ? '불펜 대기 · 마무리 준비 중' : '불펜 대기 · 몸 푸는 중';
  return `${gm.innTxt} ${B.role === 'CL' ? '마무리' : B.role === 'SU' ? '셋업맨' : B.role === 'LR' ? '롱릴리프' : '중간계투'} 구원 등판`;}
function BoxCard({ gm, half }) {const x = castBoxAt(gm, half),B = gm.box,FH = FHOf(gm);if (!x) return null;
  const cells = x.kind === 'H' ? [['타수', x.AB], ['안타', x.H], ['홈런', x.HR], ['타점', x.RBI], ['득점', x.R], ['볼넷', x.BB], ['삼진', x.SO]] : [['이닝', ipStr(x.outs)], ['피안타', x.H], ['실점', x.R], ['자책', x.R], ['탈삼진', x.K], ['볼넷', x.BB], ['투구수', x.P]];
  const sum = x.kind === 'H' ? `${x.AB}타수 ${x.H}안타${x.HR ? ` ${x.HR}홈런` : ''}${x.RBI ? ` ${x.RBI}타점` : ''}${x.BB ? ` ${x.BB}볼넷` : ''}` : x.outs || x.P ? `${ipStr(x.outs)}이닝 ${x.H}피안타 ${x.R}자책 ${x.K}K` : '아직 등판 전';
  const st = x.kind === 'P' ? B.fin && half >= FH ? B.dec : half >= gm.half - 1 || B.role === 'SP' ? B.req : null : null;
  return /*#__PURE__*/React.createElement("div", { className: "card p-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute mb-1.5" }, "\uC624\uB298 \uACBD\uAE30 \uB0B4 \uAE30\uB85D \xB7 \uC2E4\uC2DC\uAC04"), /*#__PURE__*/
  React.createElement("div", { className: "grid grid-cols-7 gap-1" }, cells.map(([l, v]) => /*#__PURE__*/React.createElement("div", { key: l, className: "scorecell !px-1 !py-1.5 text-center" }, /*#__PURE__*/React.createElement("div", { className: "text-[10px] text-mute whitespace-nowrap tracking-tighter" }, l), /*#__PURE__*/React.createElement("div", { key: String(v), className: "font-num text-[18px] leading-tight pop" }, v)))), /*#__PURE__*/
  React.createElement("div", { className: "mt-2 text-[14px] font-bold" }, sum, st && /*#__PURE__*/React.createElement("span", { className: `ml-1.5 text-[12px] px-1.5 py-0.5 rounded ${/블론|패전/.test(st) ? 'bg-[#7a3a3a]' : 'bg-gold/20 text-gold'}` }, st)));}
function castLog(gm, half, name) {const out = [],B = gm.box,h0 = gm.half,FH = FHOf(gm);
  for (let h = 1; h <= Math.min(half, FH); h++) {if (gm.clutch && h === h0) {out.push({ h, t: `⚡ ${gm.clutch.txt}`, k: gm.win ? 'up' : 'down' });continue;}
    const rm = runMsg(gm, h),lm = leadMsg(gm, h),side = halfRuns(gm, h).side;const I = innOf(gm),L = nInn(gm);if (h === FH && I.x && h % 2 === 0) continue;
    out.push({ h, t: rm ? `${rm.side === 'my' ? '▲' : '▼'} ${rm.t}${lm ? ` · ${lm}` : ''}` : side === 'my' ? '우리 공격, 무득점' : '상대 공격, 실점 없이 막아냈다', k: rm ? rm.side === 'my' ? 'up' : 'down' : 'mute' });
    const pa = B && B.kind === 'H' && B.pas.find((x) => x.h === h);if (pa) out.push({ h, t: `${name} · ${pa.t}${pa.rbi ? ` (${pa.rbi}타점)` : ''}`, k: 'me' });
    const pi = B && B.kind === 'P' && B.inns.find((x) => x.h === h && !x.pre);if (pi) out.push({ h, t: `${name} · ${pi.R ? `${pi.R}실점` : '무실점'} · ${pi.K}K`, k: 'me' });}
  if (gm.pend && half >= h0 - 1) out.push({ h: h0, t: `⚡ 승부처 · ${gm.sit}`, k: 'gold' });
  return out;}
// 승부처: 풀스윙·컨택 같은 선택을 중계(야구장) 화면 위에 겹쳐 띄운다. 플레이가 끝나면 오버레이가 저절로 사라지고 야구장 중계가 이어진다
function CastStack({ children, over }) {const ref = useRef(null),on = !!over;
  useEffect(() => {if (on && ref.current && ref.current.scrollIntoView) ref.current.scrollIntoView({ behavior: 'smooth', block: 'end' });}, [on]);
  return /*#__PURE__*/React.createElement("div", { ref: ref, className: "mt-2 rounded-xl overflow-hidden border border-line grid", style: { scrollMarginBottom: 150 } }, /*#__PURE__*/
  React.createElement("div", { style: { gridArea: '1 / 1' } }, children),
  on && /*#__PURE__*/React.createElement("div", { className: "keep-dark cast-ovl rise", style: { gridArea: '1 / 1', alignSelf: 'end', position: 'relative', zIndex: 2, padding: '48px 10px 10px', background: 'linear-gradient(180deg,rgba(8,16,12,0),rgba(8,16,12,.86) 48px,rgba(8,16,12,.94))' } },  /*#__PURE__*/React.createElement("style", null, 'html[data-theme=light] .cast-ovl .choice{background:#16271e;border-color:#2c4a38;color:#eef3ea}'), over));}
function LiveCast({ gm, half, team, opp, title, venue, name, men, mo, onClutch, onSkip }) {const box = useRef(null),pend = !!gm.pend,h0 = gm.half || 18,FH = FHOf(gm);
  const atC = half >= h0 - 1 && half < h0,ev = half >= 1 && !atC ? castEvent(gm, half) : null,sc = ev ? halfRuns(gm, half).r : 0;
  const count = atC ? { b: 2, s: 2, o: gm.outs || 0, bases: BASES_OF(gm.rt) } : { b: 0, s: 0, o: half > 0 && half < FH ? 2 : 0, bases: [] };
  const log = castLog(gm, half, name);useEffect(() => {if (box.current) box.current.scrollTop = box.current.scrollHeight;}, [log.length]);
  const KC = { up: '#7fd18a', down: '#ff9a8f', mute: '#8fa596', me: '#eef3ea', gold: '#e9c25b' };
  return /*#__PURE__*/React.createElement("section", { className: "card overflow-hidden rise" }, /*#__PURE__*/
  React.createElement("div", { className: "flex items-center justify-between px-3 py-2 bg-black/60 border-b border-line" }, /*#__PURE__*/React.createElement("span", { className: "flex items-center gap-2 text-[13px] min-w-0" }, /*#__PURE__*/React.createElement("span", { className: `w-2 h-2 rounded-full shrink-0 ${half >= FH ? 'bg-mute' : 'bg-stitch live'}` }), /*#__PURE__*/React.createElement("b", { className: "truncate" }, half >= FH ? '중계 종료' : 'LIVE', " \xB7 ", title), /*#__PURE__*/React.createElement("span", { className: "text-mute truncate hidden sm:inline" }, venue)),
  half < FH && /*#__PURE__*/React.createElement("button", { onClick: onSkip, className: "h-9 px-3 rounded-full bg-chalk text-board text-[13px] font-bold shrink-0" }, "\uC2A4\uD0B5 \u226B")), /*#__PURE__*/
  React.createElement("div", { className: "cast-grid" }, /*#__PURE__*/
  React.createElement("div", { className: "cast-l" }, /*#__PURE__*/React.createElement(Scorebug, { gm: gm, half: half, team: team, opp: opp, count: count, at: atC ? h0 : 0 }), /*#__PURE__*/
  React.createElement("div", { className: "relative" }, /*#__PURE__*/React.createElement(Field, { k: `${half}-${pend ? 1 : 0}`, ev: ev, bases: count.bases, score: sc, dc: (() => {const hh = atC ? h0 : Math.max(1, Math.min(half, FH));return (isHome(gm) ? hh % 2 === 1 : hh % 2 === 0) ? team : opp;})() }),
  pend && atC && /*#__PURE__*/React.createElement("div", { className: "cast-ov rounded-xl", style: { background: 'rgba(8,16,12,.92)' } }, /*#__PURE__*/React.createElement(ClutchPlay, { gm: gm, men: men, mo: mo, onResult: onClutch })),
  !pend && half >= FH && /*#__PURE__*/React.createElement("div", { className: "absolute inset-x-0 top-1/3 text-center" }, /*#__PURE__*/React.createElement("span", { className: "font-head text-[28px] px-4 py-1 rounded-xl pop inline-block", style: { background: 'rgba(8,16,12,.85)', color: gm.win ? '#e9c25b' : '#ff7a6e' } }, gm.win ? gm.clutch && gm.clutch.walk ? '끝내기 승리!' : '승리!' : '패배')))), /*#__PURE__*/
  React.createElement("div", { className: "cast-r p-3 space-y-3 bg-black/20" }, /*#__PURE__*/
  React.createElement("div", { className: "rounded-xl border border-gold/50 bg-gold/10 px-3 py-2" }, /*#__PURE__*/React.createElement("div", { className: "text-[11px] text-gold" }, "\uCD9C\uC804 \uC815\uBCF4"), /*#__PURE__*/React.createElement("div", { className: "font-bold text-[15px]" }, badgeOf(gm, half))), /*#__PURE__*/
  React.createElement(BoxCard, { gm: gm, half: half }), /*#__PURE__*/
  React.createElement("div", null, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute mb-1" }, "\uBB38\uC790 \uC911\uACC4"), /*#__PURE__*/React.createElement("div", { ref: box, className: "cast-log overflow-y-auto space-y-1 pr-1" }, log.map((x, i) => /*#__PURE__*/React.createElement("div", { key: i, className: "text-[13px] leading-snug flex gap-2 rise" }, /*#__PURE__*/React.createElement("span", { className: "text-mute shrink-0 w-12" }, halfTxt(x.h)), /*#__PURE__*/React.createElement("span", { style: { color: KC[x.k] } }, x.t))), !log.length && /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uD50C\uB808\uC774\uBCFC \uC9C1\uC804")))
  )));}
function ClutchCard({ e, g, onClutch, onDone }) {const d = e.data,gm = d.g,team = TEAM[d.team],opp = TEAM[d.opp],done = !d.pend,h0 = gm.half || 18,FH = FHOf(gm);
  const [half, setHalf] = useState(done ? FH : 0);const atC = !done && half >= h0 - 1;
  useEffect(() => {if (half >= FH || atC) return;const sc = half > 0 && halfRuns(gm, half).r > 0;const t = setTimeout(() => setHalf((h) => Math.min(FH, h + 1)), half === 0 ? 1200 : done && half === h0 - 1 ? 600 : sc || done && half === h0 ? 2300 : 700);return () => clearTimeout(t);}, [done, half]);
  const fin = done && half >= FH,rm = half > 0 && half < FH && !atC ? gm.clutch && half === h0 ? { side: gm.win === (gm.role === 'H') ? 'my' : 'op', t: gm.clutch.txt } : runMsg(gm, half) : null,msg = !atC && half < FH ? leadMsg(gm, half) : null;
  const hv = atC ? h0 : half,inning = Math.min(nInn(gm), Math.ceil(Math.max(1, hv) / 2)),nm = d.kind === 'ws' ? '월드시리즈' : '재팬시리즈';
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/React.createElement("div", { className: "board rounded-2xl border border-line overflow-hidden" }, /*#__PURE__*/
  React.createElement("div", { className: "px-4 py-3 flex items-center justify-between bg-black/40" }, /*#__PURE__*/React.createElement("h2", { className: "font-head text-[22px]" }, e.title), /*#__PURE__*/React.createElement("span", { className: "flex items-center gap-1.5 text-[13px]" }, /*#__PURE__*/React.createElement("span", { className: `w-2 h-2 rounded-full ${fin ? 'bg-mute' : 'bg-stitch live'}` }), fin ? '종료' : '생중계')), /*#__PURE__*/
  React.createElement("div", { className: "px-3 py-3 border-y border-line bg-black/30" },
  half === 0 && !done && /*#__PURE__*/React.createElement("p", { className: "text-[14px] whitespace-pre-line mb-2" }, e.text.split('\n')[0]), /*#__PURE__*/
  React.createElement("div", { className: "flex items-center justify-between px-1 mb-1.5 text-[14px]" }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("b", null, nm, " 7\uCC28\uC804")), /*#__PURE__*/React.createElement("span", { className: "flex items-center gap-2" }, /*#__PURE__*/React.createElement("span", { className: "text-mute" }, e.speaker, " \xB7 ", half === 0 ? '플레이볼 직전' : half >= FH ? '경기 종료' : `${inning}회${hv % 2 ? '초' : '말'}`), half < FH && !atC && /*#__PURE__*/React.createElement("button", { onClick: () => setHalf(done ? FH : h0 - 1), className: "h-8 px-3 rounded-full bg-chalk text-board text-[12px] font-bold" }, "\uC2A4\uD0B5 \u226B"))), /*#__PURE__*/
  React.createElement(LineScore, { gm: gm, half: atC ? h0 - 1 : half, team: team, opp: opp, live: half > 0 && half < FH }), /*#__PURE__*/
  React.createElement(CastStack, { over: atC ? /*#__PURE__*/React.createElement(ClutchPlay, { gm: gm, men: g.p.r.clutch, mo: g.morale, onResult: onClutch }) : null }, /*#__PURE__*/React.createElement(Field, { k: `c-${half}-${done ? 1 : 0}`, ev: half >= 1 && half < FH && !atC ? castEvent(gm, half) : null, bases: atC ? BASES_OF(gm.rt) : [], score: half > 0 && half < FH && !atC ? halfRuns(gm, half).r : 0, dc: (() => {const hh = atC ? h0 : Math.max(1, Math.min(half, FH));return (isHome(gm) ? hh % 2 === 1 : hh % 2 === 0) ? team : opp;})() })), /*#__PURE__*/
  React.createElement("div", { key: half, className: "min-h-[56px] mt-1.5 text-center" },
  atC ? null : fin ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("p", { className: "text-[15px] font-bold pop" }, gm.line), /*#__PURE__*/React.createElement("div", { className: "font-head text-[28px] pop mt-1", style: { color: gm.win ? '#e9c25b' : '#ff7a6e', animationDelay: '.3s' } }, gm.win ? `${nm} 우승!` : '준우승…')) : /*#__PURE__*/React.createElement(React.Fragment, null,
  rm && /*#__PURE__*/React.createElement("div", { className: `text-[16px] font-bold pop ${rm.side === 'my' ? 'text-[#7fd18a]' : 'text-[#ff9a8f]'}` }, rm.side === 'my' ? '▲ ' : '▼ ', rm.t),
  msg && /*#__PURE__*/React.createElement("div", { className: "font-head text-[24px] pop", style: { color: msg.startsWith('역전당') || msg === '리드를 내줬다…' ? '#ff7a6e' : '#e9c25b', animationDelay: '.25s' } }, msg),
  !rm && !msg && half > 0 && /*#__PURE__*/React.createElement("div", { className: "text-[14px] text-mute" }, halfRuns(gm, half).side === 'my' ? '우리 공격, 무득점' : '상대 공격, 실점 없이 막아냈다')))
  ))
  ), fin && /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", onClick: onDone }, "\uD655\uC778")));}
// 포스트시즌·국제대회 시리즈 내 성적
function gameStat(gm, T) {const B = gm.box;
  if (B && B.fin) {const x = castBoxAt(gm, FHOf(gm));if (!x) return null;if (x.kind === 'H') return { t: 'H', AB: x.AB, H: x.H, HR: x.HR, RBI: x.RBI, SB: 0, BB: x.BB };
    const dec = /세이브/.test(B.dec || '') && !/블론/.test(B.dec) ? 'SV' : /승리/.test(B.dec || '') ? 'W' : /홀드/.test(B.dec || '') ? 'HLD' : /패전/.test(B.dec || '') ? 'L' : '';return { t: 'P', outs: x.outs, ER: x.R, K: x.K, dec };}
  if (gm.ps) return gm.ps;const L = gm.line || '';let m;
  if (T === 'H' && (m = L.match(/(\d+)타수 (\d+)안타/))) {const n = (re) => {const q = L.match(re);return q ? +q[1] : 0;};return { t: 'H', AB: +m[1], H: +m[2], HR: n(/(\d+)홈런/), RBI: n(/(\d+)타점/), SB: n(/(\d+)도루/) };}
  if (T === 'P' && (m = L.match(/선발 (\d+)이닝 (\d+)실점 (\d+)탈삼진/))) return { t: 'P', outs: +m[1] * 3, ER: +m[2], K: +m[3], dec: /승리투수/.test(L) ? 'W' : /패전투수/.test(L) ? 'L' : '' };
  if (T === 'P' && (m = L.match(/구원 1이닝 (\d+)실점/))) return { t: 'P', outs: 3, ER: +m[1], K: 0, dec: /세이브/.test(L) ? 'SV' : /홀드/.test(L) ? 'HLD' : '' };
  return null;}
// 진행 중인 경기의 기록: 타자는 타석마다, 투수는 이닝마다 쌓인다 (경기 종료 시 최종 기록과 일치)
function liveStat(gm, T, half) {const FH = FHOf(gm);if (half >= FH) return gameStat(gm, T);
  if (gm.box) {const x = castBoxAt(gm, half);if (!x || x.kind !== T || half < 1) return null;return x.kind === 'H' ? x.AB || x.BB ? { t: 'H', AB: x.AB, H: x.H, HR: x.HR, RBI: x.RBI, SB: 0, BB: x.BB } : null : x.outs ? { t: 'P', outs: x.outs, ER: x.R, K: x.K, dec: '' } : null;}
  const F = gameStat(gm, T);if (!F || half < 1) return null;const hm = isHome(gm),myH = (i) => hm ? 2 * i : 2 * i - 1,opH = (i) => hm ? 2 * i - 1 : 2 * i,I = innOf(gm),seed = (gm.my * 7 + gm.op * 3) % 97;
  if (F.t === 'H') {const n = F.AB + (F.BB || 0);if (!n) return null;const inn = Array.from({ length: n }, (_, i) => 1 + Math.floor(i * 8 / n)),runs = inn.map((i) => (hm ? I.m : I.o)[i - 1] || 0);
    const ord = inn.map((_, i) => i).sort((a, b) => runs[b] - runs[a] || (a * 31 + seed) % 7 - (b * 31 + seed) % 7);const kind = Array(n).fill('O');let h = F.H,hr = F.HR,bb = F.BB || 0;
    ord.forEach((i) => {if (hr > 0) {kind[i] = 'HR';hr--;h--;} else if (h > 0) {kind[i] = 'H';h--;}});ord.slice().reverse().forEach((i) => {if (bb > 0 && kind[i] === 'O') {kind[i] = 'BB';bb--;}});
    let rbi = F.RBI;const rb = Array(n).fill(0);ord.forEach((i) => {if (rbi > 0 && kind[i] !== 'O') {const k = kind[i] === 'HR' ? Math.min(rbi, Math.max(1, runs[i])) : Math.min(rbi, runs[i]);rb[i] = k;rbi -= k;}});if (rbi > 0) {const j = ord.find((i) => kind[i] !== 'O');if (j !== undefined) rb[j] += rbi;}
    const S = { t: 'H', AB: 0, H: 0, HR: 0, RBI: 0, SB: 0, BB: 0 };inn.forEach((v, i) => {if (half < myH(v)) return;if (kind[i] === 'BB') S.BB++;else S.AB++;if (kind[i] === 'H' || kind[i] === 'HR') S.H++;if (kind[i] === 'HR') S.HR++;S.RBI += rb[i];});return S;}
  const ip = Math.max(1, Math.round(F.outs / 3)),st = F.outs > 3 || /선발/.test(gm.line || '') ? 1 : Math.min(8, 7 + seed % 2),inns = Array.from({ length: ip }, (_, i) => st + i),opR = inns.map((i) => (hm ? I.o : I.m)[i - 1] || 0);
  let er = F.ER;const ers = opR.map((r) => {const k = Math.min(er, r);er -= k;return k;});if (er > 0) ers[ers.length - 1] += er;
  const S = { t: 'P', outs: 0, ER: 0, K: 0, dec: '' };inns.forEach((v, i) => {if (half < opH(v)) return;S.outs += Math.min(3, F.outs - 3 * i);S.ER += ers[i];S.K += Math.round(F.K * (i + 1) / ip) - Math.round(F.K * i / ip);});return S.outs ? S : null;}
function seriesLine(games, T, cur) {const L = games.map((gm) => gameStat(gm, T)).concat(cur ? [cur] : []).filter((x) => x && x.t === T);if (!L.length) return '';const S = (k) => L.reduce((t, x) => t + (x[k] || 0), 0);
  if (T === 'H') {const AB = S('AB'),H = S('H'),HR = S('HR'),RBI = S('RBI'),SB = S('SB'),BB = S('BB');return `${L.length}경기 타율 ${AB ? f3(H / AB) : '-'} (${AB}타수 ${H}안타)${HR ? ` ${HR}홈런` : ''}${RBI ? ` ${RBI}타점` : ''}${SB ? ` ${SB}도루` : ''}${BB ? ` ${BB}볼넷` : ''}`;}
  const outs = S('outs'),ER = S('ER'),K = S('K'),c = (d) => L.filter((x) => x.dec === d).length,W = c('W'),Lo = c('L'),SV = c('SV'),HLD = c('HLD');
  return `${L.length}경기 ${ipStr(outs)}이닝 평균자책 ${outs ? (ER * 27 / outs).toFixed(2) : '-'} · ${K}탈삼진${W || Lo ? ` · ${W}승 ${Lo}패` : ''}${SV ? ` · ${SV}세이브` : ''}${HLD ? ` · ${HLD}홀드` : ''}`;}
// 경기 번호: 포스트시즌은 항상 N차전, 국제대회는 같은 이름의 라운드(조별리그 등)가 여러 경기일 때만 N차전, 단판(준결승·결승 등)은 번호 없음
function gNo(e, rounds, ri, gi) {const r = rounds[ri];if (!e.intl) return `${gi + 1}차전`;const same = rounds.filter((x) => x.name === r.name);return same.length > 1 ? `${same.indexOf(r) + 1}차전` : '';}
function gLab(e, rounds, ri, gi) {const k = gNo(e, rounds, ri, gi);return k ? `${rounds[ri].name} ${k}` : rounds[ri].name;}
function Post({ e, onDone, g, onClutch }) {
  const { rounds, champ, rank } = e.data,team = TEAM[e.data.team];
  const flat = [];rounds.forEach((r, ri) => r.games.forEach((x, gi) => flat.push({ ri, gi })));
  const [idx, setIdx] = useState(0),[half, setHalf] = useState(0);const box = useRef(null);
  const gOf = (x) => x && rounds[x.ri].games[x.gi],pkey = idx < flat.length && gOf(flat[idx]).pend ? 1 : 0,pIdx = flat.findIndex((x) => gOf(x).pend);
  useEffect(() => {if (idx >= flat.length) return;const gm0 = flat[idx] && rounds[flat[idx].ri].games[flat[idx].gi];if (pkey && half >= (gm0.half || 18) - 1) return;const FH = gm0 ? FHOf(gm0) : 18;const scored = gm0 && half > 0 && halfRuns(gm0, half).r > 0;
    const qk = flat[idx] && false;
    const t = qk ? setTimeout(() => {setIdx((i) => i + 1);setHalf(0);}, 1100) : half < FH ? setTimeout(() => setHalf((h) => h + 1), half === 0 ? 1200 : scored || gm0.clutch && half + 1 === gm0.half ? 2300 : 700) : setTimeout(() => {setIdx((i) => i + 1);setHalf(0);}, 2200);return () => clearTimeout(t);}, [idx, half, pkey]);
  useEffect(() => {if (box.current) box.current.scrollTop = 0;}, [idx]);
  const done = idx >= flat.length,last = rounds[rounds.length - 1],cur = done ? null : flat[idx],cg = cur && rounds[cur.ri].games[cur.gi],FH = cg ? FHOf(cg) : 18,msg = cg && leadMsg(cg, half),rm = cg && half < FH ? cg.clutch && half === cg.half ? { side: cg.win === (cg.role === 'H') ? 'my' : 'op', t: cg.clutch.txt, r: 1 } : runMsg(cg, half) : null;
  const hv = cg && cg.pend && half >= (cg.half || 18) - 1 ? cg.half || 18 : half,inning = cur ? Math.min(nInn(rounds[cur.ri].games[cur.gi]), Math.ceil(Math.max(1, hv) / 2)) : 0;
  const cast = false,skipCur = () => setHalf(pkey ? (cg.half || 18) - 1 : FH);
  const Wrap = cast ? WideMain : Main;
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Wrap, null, /*#__PURE__*/
  React.createElement("div", { className: "board rounded-2xl border border-line overflow-hidden" }, /*#__PURE__*/
  React.createElement("div", { className: "px-4 py-3 flex items-center justify-between bg-black/40" }, /*#__PURE__*/React.createElement("h2", { className: "font-head text-[22px]" }, e.title), /*#__PURE__*/React.createElement("span", { className: "flex items-center gap-1.5 text-[13px]" }, /*#__PURE__*/React.createElement("span", { className: `w-2 h-2 rounded-full ${done ? 'bg-mute' : 'bg-stitch live'}` }), done ? '종료' : '생중계')),
  cur && false && /*#__PURE__*/React.createElement("div", { className: "px-4 py-6 border-y border-line bg-black/30 text-center" }, /*#__PURE__*/React.createElement("div", { className: "font-bold" }, rounds[cur.ri].name, " vs ", TEAM[rounds[cur.ri].opp].name), /*#__PURE__*/React.createElement("div", { className: "text-mute text-[14px] mt-1 live" }, "\uACBD\uAE30 \uC9C4\uD589 \uC911\u2026")),
  cast && /*#__PURE__*/React.createElement("div", { className: "p-2.5 border-y border-line bg-black/30" }, /*#__PURE__*/React.createElement(LiveCast, { key: idx, gm: cg, half: half, team: team, opp: TEAM[rounds[cur.ri].opp], title: gLab(e, rounds, cur.ri, cur.gi), venue: venueOf(e, rounds[cur.ri], cg), name: g.p.name, men: g.p.r.clutch, mo: g.morale, onClutch: (v) => onClutch && onClutch(v), onSkip: skipCur })),
  cur && !cast && !false && /*#__PURE__*/React.createElement("div", { className: "px-3 py-3 border-y border-line bg-black/30" }, /*#__PURE__*/
  React.createElement("div", { className: "flex items-center justify-between px-1 mb-1.5 text-[14px]" }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("b", null, gLab(e, rounds, cur.ri, cur.gi))), /*#__PURE__*/React.createElement("span", { className: "text-mute" }, venueOf(e, rounds[cur.ri], cg), " \xB7 ", half === 0 ? '플레이볼 직전' : half >= FH ? '경기 종료' : `${inning}회${hv % 2 ? '초' : '말'}`)), /*#__PURE__*/
  React.createElement(LineScore, { gm: cg, half: half, team: team, opp: TEAM[rounds[cur.ri].opp], live: half > 0 && half < FH }), /*#__PURE__*/
  React.createElement(CastStack, { over: cg.pend && half >= (cg.half || 18) - 1 ? /*#__PURE__*/React.createElement(ClutchPlay, { gm: cg, men: g.p.r.clutch, mo: g.morale, onResult: (v) => onClutch && onClutch(v) }) : null }, /*#__PURE__*/React.createElement(Field, { k: `${idx}-${half}`, ev: half >= 1 && half < FH && !(cg.pend && half >= (cg.half || 18) - 1) ? castEvent(cg, half) : null, bases: cg.pend && half >= (cg.half || 18) - 1 ? BASES_OF(cg.rt) : [], score: half > 0 && half < FH ? halfRuns(cg, half).r : 0, dc: (() => {const hh = Math.max(1, Math.min(half, FH));return (isHome(cg) ? hh % 2 === 1 : hh % 2 === 0) ? team : TEAM[rounds[cur.ri].opp];})() })), /*#__PURE__*/
  React.createElement("div", { key: `${idx}-${half}`, className: "min-h-[56px] mt-1.5 text-center" },
  cg.pend && half >= (cg.half || 18) - 1 ? null : half >= FH ? /*#__PURE__*/React.createElement(React.Fragment, null, cg.clutch && /*#__PURE__*/React.createElement("p", { className: "text-[15px] font-bold pop mb-1" }, cg.clutch.txt), /*#__PURE__*/React.createElement("div", { className: "font-head text-[26px] pop", style: { color: cg.win ? '#e9c25b' : '#ff7a6e', animationDelay: cg.clutch ? '.35s' : '0s' } }, cg.win ? cg.clutch && cg.clutch.walk ? '끝내기! 경기 종료, 승리!' : '경기 종료, 승리!' : cg.clutch && !cg.home && !cg.win && (cg.endH || 18) % 2 === 0 ? '끝내기 패배…' : '경기 종료, 패배')) : /*#__PURE__*/React.createElement(React.Fragment, null,
  rm && /*#__PURE__*/React.createElement("div", { className: `text-[16px] font-bold pop ${rm.side === 'my' ? 'text-[#7fd18a]' : 'text-[#ff9a8f]'}` }, rm.side === 'my' ? '▲ ' : '▼ ', rm.t),
  msg && /*#__PURE__*/React.createElement("div", { className: "font-head text-[24px] pop", style: { color: msg.startsWith('역전당') || msg === '리드를 내줬다…' ? '#ff7a6e' : '#e9c25b', animationDelay: '.25s' } }, msg),
  !rm && !msg && half > 0 && /*#__PURE__*/React.createElement("div", { className: "text-[14px] text-mute" }, halfRuns(cg, half).side === 'my' ? '우리 공격, 무득점' : '상대 공격, 실점 없이 막아냈다')))
  ), /*#__PURE__*/
  React.createElement("div", { ref: box, className: "max-h-[38vh] overflow-y-auto p-2.5 space-y-1.5" },
  (() => {const played = flat.slice(0, idx);
    const liv = cur && cg ? liveStat(cg, g.p.type, half) : null;
    if (e.intl) {const nm = e.title.replace(/^\d+\s*/, ''),sl = seriesLine(played.map((x) => rounds[x.ri].games[x.gi]), g.p.type, liv);
      return /*#__PURE__*/React.createElement("div", { className: "rounded-xl border border-gold/50 bg-gold/10 px-3 py-2.5" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-gold" }, g.p.name, " \xB7 ", nm, " \uB300\uD68C \uC131\uC801"), /*#__PURE__*/React.createElement("div", { className: "font-bold text-[15px] mt-0.5" }, sl || '아직 출전 기록 없음'));}
    const ri0 = done ? rounds.length - 1 : cur.ri,rows = rounds.map((r, ri) => ({ r, ri, sl: seriesLine(played.filter((x) => x.ri === ri).map((x) => r.games[x.gi]), g.p.type, cur && cur.ri === ri ? liv : null) })).filter((x) => x.ri <= ri0).reverse();
    return /*#__PURE__*/React.createElement("div", { className: "rounded-xl border border-gold/50 bg-gold/10 px-3 py-2.5 space-y-1.5" }, rows.map(({ r, ri, sl }, k) => /*#__PURE__*/React.createElement("div", { key: ri, className: k ? 'pt-1.5 border-t border-gold/20' : '' }, /*#__PURE__*/React.createElement("div", { className: `text-[12px] ${k ? 'text-mute' : 'text-gold'}` }, g.p.name, " \xB7 ", r.name, " \uC131\uC801"), /*#__PURE__*/React.createElement("div", { className: `font-bold mt-0.5 ${k ? 'text-[13px] text-[#c9d6cc]' : 'text-[15px]'}` }, sl || '아직 출전 기록 없음'))));})(), /*#__PURE__*/
  React.createElement("div", { className: "px-1 pt-1 text-[13px] text-mute" }, e.data.head || `정규시즌 ${rank}위 ${team.name}`, " \xB7 \uACBD\uAE30 \uACB0\uACFC"),
  rounds.map((r, ri) => ({ r, ri })).reverse().map(({ r, ri }) => {const gs = flat.slice(0, idx).filter((x) => x.ri === ri);if (!gs.length) return null;const fin = gs.length === r.games.length;let w = 0,l = 0;gs.forEach((x) => r.games[x.gi].win ? w++ : l++);
    return /*#__PURE__*/React.createElement("div", { key: ri, className: "mb-2" }, /*#__PURE__*/React.createElement("div", { className: "flex items-center justify-between px-1 py-1" }, /*#__PURE__*/React.createElement("span", { className: "font-bold text-[15px]" }, r.name, " ", /*#__PURE__*/React.createElement("span", { className: "text-mute text-[13px] font-normal" }, "vs ", TEAM[r.opp].name, r.adv ? ` · ${r.adv}` : '')), /*#__PURE__*/React.createElement("span", { className: "font-num text-[18px]" }, w, "-", l)),
    fin && /*#__PURE__*/React.createElement("div", { className: `text-center text-[14px] font-bold py-1 ${r.won ? 'text-gold' : 'text-mute'}` }, r.won ? r.wonText || (ri === rounds.length - 1 && champ ? e.data.champText || '한국시리즈 우승!' : `${r.name} 통과`) : r.lostText || (r.quick ? '패배' : `${r.name} 탈락`)),
    fin && r.mvp && r.mvp.me && /*#__PURE__*/React.createElement("div", { className: "mx-1 mb-1 rounded-lg px-3 py-2 text-[14px] flex justify-between pop award-glow bg-white/[.06]" }, /*#__PURE__*/React.createElement("span", { className: "text-gold font-bold" }, "\uD83C\uDFC5 ", r.name, " MVP"), /*#__PURE__*/React.createElement("span", { className: "text-gold font-bold" }, r.mvp.name, " ", /*#__PURE__*/React.createElement("span", { className: "text-[12px] text-mute" }, TEAM[r.mvp.team].name))), /*#__PURE__*/
    React.createElement("div", { className: "space-y-1.5" }, gs.slice().reverse().map((x) => {const gm = r.games[x.gi];return /*#__PURE__*/React.createElement("div", { key: x.gi, className: `rounded-lg px-3 py-2 rise ${gm.win ? 'bg-white/[.05]' : 'bg-black/25'}` }, /*#__PURE__*/
      React.createElement("div", { className: "flex items-center gap-2 text-[14px]" }, gNo(e, rounds, ri, x.gi) && /*#__PURE__*/React.createElement("span", { className: "text-mute w-11 shrink-0" }, gNo(e, rounds, ri, x.gi)), /*#__PURE__*/React.createElement("span", { className: "text-[12px] text-mute shrink-0" }, venueOf(e, r, gm)), /*#__PURE__*/React.createElement("span", { className: "font-num text-[18px]" }, gm.my, " : ", gm.op), /*#__PURE__*/React.createElement("span", { className: `ml-auto font-bold ${gm.win ? 'text-gold' : 'text-mute'}` }, gm.win ? '승' : '패')), /*#__PURE__*/
      React.createElement("div", { className: "text-[13px] mt-0.5 text-[#c9d6cc]" }, g.p.name, ": ", gm.line));})));})
  )),
  done && e.data.summary && /*#__PURE__*/React.createElement("section", { className: `card p-5 mt-4 rise ${e.data.summary.good ? 'award-glow' : ''}` }, e.data.medal && /*#__PURE__*/React.createElement("div", { className: "keep-dark mb-4" }, /*#__PURE__*/React.createElement(PixelScene, { look: lookOf(g), tid: "kor", age: g.age, pose: "medal", medal: e.data.medal, width: 280 })), /*#__PURE__*/React.createElement("h2", { className: `font-head text-[28px] leading-tight ${e.data.summary.good ? 'text-gold' : ''}` }, e.data.summary.title), /*#__PURE__*/React.createElement("p", { className: "mt-1" }, e.data.summary.text)),
  done && !e.data.summary && /*#__PURE__*/React.createElement("section", { className: `card p-5 mt-4 rise ${champ ? 'award-glow' : ''}` }, champ ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("h2", { className: "font-head text-[30px] leading-tight text-gold" }, team.name, ", ", e.data.champText || '한국시리즈 우승!'), /*#__PURE__*/React.createElement("p", { className: "mt-1" }, "\uB9C8\uC9C0\uB9C9 \uC544\uC6C3\uCE74\uC6B4\uD2B8\uC640 \uD568\uAED8 \uADF8\uB77C\uC6B4\uB4DC\uB85C \uB6F0\uCCD0\uB098\uAC14\uB2E4.", '\n', "\uC6B0\uC2B9 \uBC18\uC9C0 \uD68D\uB4DD.")) : /*#__PURE__*/
  React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("h2", { className: "font-head text-[26px] leading-tight" }, last.name, "\uC5D0\uC11C \uBA48\uCDC4\uB2E4"), /*#__PURE__*/React.createElement("p", { className: "text-mute mt-1" }, TEAM[last.opp].name, "\uC5D0 ", last.w, "\uC2B9 ", last.l, "\uD328", last.adv ? ` (${last.adv})` : '', ". \uB0B4\uB144 \uAC00\uC744\uC5D4 \uB354 \uB192\uC774.")))
  ),
  !done && /*#__PURE__*/React.createElement("div", { className: "skipbtn fixed right-4 z-40 flex gap-2" }, /*#__PURE__*/React.createElement("button", { onClick: skipCur, className: "h-12 px-4 rounded-full bg-panel border border-line font-bold" }, "\uC774 \uACBD\uAE30 \uACB0\uACFC"), /*#__PURE__*/React.createElement("button", { onClick: () => {if (pIdx >= 0) {setIdx(pIdx);setHalf((rounds[flat[pIdx].ri].games[flat[pIdx].gi].half || 18) - 1);} else setIdx(flat.length);}, className: "h-12 px-5 rounded-full bg-chalk text-board font-bold shadow-xl" }, "\uBC14\uB85C \uACB0\uACFC\uBCF4\uAE30 \u203A")),
  done && /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", onClick: onDone }, e.data.done || '연말 결산으로')));}

// ---------- 시상식 트로피 (상 종류별) ----------
const TRO_KIND = (k) => k === 'gg' || k === 'mlbgg' ? 'glove' : k === 'ss' ? 'bat' : k === 'roy' || k === 'mlbroy' ? 'crystal' : k === 'cy' ? 'cy' : k === 'title' || k === 'ntitle' || k === 'b9' ? 'plaque' : 'mvp';
function TroBase({ w = 96, y = 150, plate = true }) {const x = (180 - w) / 2;return /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/
  React.createElement("rect", { x: x - 10, y: y + 16, width: w + 20, height: "14", rx: "2", fill: "url(#tWood2)" }), /*#__PURE__*/React.createElement("rect", { x: x - 10, y: y + 16, width: w + 20, height: "2", fill: "#fff", opacity: ".08" }), /*#__PURE__*/
  React.createElement("rect", { x: x, y: y, width: w, height: "18", rx: "2", fill: "url(#tWood)" }), /*#__PURE__*/React.createElement("rect", { x: x, y: y, width: w, height: "2", fill: "#fff", opacity: ".12" }),
  plate && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("rect", { x: 90 - w * .3, y: y + 4, width: w * .6, height: "10", rx: "1.5", fill: "url(#tBrass)", stroke: "#6b4c16", strokeWidth: ".6" }), /*#__PURE__*/React.createElement("path", { d: `M${90 - w * .22} ${y + 8} H${90 + w * .22} M${90 - w * .16} ${y + 11} H${90 + w * .16}`, stroke: "#6b4c16", strokeWidth: ".7", opacity: ".7" })));}
function TroDefs() {return /*#__PURE__*/React.createElement("defs", null, /*#__PURE__*/
  React.createElement("linearGradient", { id: "tGold", x1: "0", y1: "0", x2: "1", y2: "1" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#fff6cf" }), /*#__PURE__*/React.createElement("stop", { offset: ".35", stopColor: "#f0cd63" }), /*#__PURE__*/React.createElement("stop", { offset: ".6", stopColor: "#c99a2e" }), /*#__PURE__*/React.createElement("stop", { offset: ".8", stopColor: "#f6dd8a" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#8a6420" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "tGoldV", x1: "0", y1: "0", x2: "1", y2: "0" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#8a6420" }), /*#__PURE__*/React.createElement("stop", { offset: ".3", stopColor: "#f6dd8a" }), /*#__PURE__*/React.createElement("stop", { offset: ".5", stopColor: "#fff6cf" }), /*#__PURE__*/React.createElement("stop", { offset: ".75", stopColor: "#d4a537" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#7a5718" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "tSilver", x1: "0", y1: "0", x2: "1", y2: "0" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#6d747b" }), /*#__PURE__*/React.createElement("stop", { offset: ".3", stopColor: "#e9eef2" }), /*#__PURE__*/React.createElement("stop", { offset: ".5", stopColor: "#ffffff" }), /*#__PURE__*/React.createElement("stop", { offset: ".7", stopColor: "#b8c1c8" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#5b6168" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "tBronze", x1: "0", y1: "0", x2: "1", y2: "1" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#f3c9a0" }), /*#__PURE__*/React.createElement("stop", { offset: ".4", stopColor: "#b87333" }), /*#__PURE__*/React.createElement("stop", { offset: ".75", stopColor: "#d9955a" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#5e3517" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "tWood", x1: "0", y1: "0", x2: "0", y2: "1" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#6a3d1e" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#3a1f0d" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "tWood2", x1: "0", y1: "0", x2: "0", y2: "1" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#4a2a12" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#241206" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "tBrass", x1: "0", y1: "0", x2: "1", y2: "0" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#b8892e" }), /*#__PURE__*/React.createElement("stop", { offset: ".5", stopColor: "#f3d88a" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#a8792a" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "tGlass", x1: "0", y1: "0", x2: "1", y2: "1" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#ffffff", stopOpacity: ".95" }), /*#__PURE__*/React.createElement("stop", { offset: ".35", stopColor: "#cfe9ff", stopOpacity: ".55" }), /*#__PURE__*/React.createElement("stop", { offset: ".7", stopColor: "#8fc2e8", stopOpacity: ".35" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#e6f4ff", stopOpacity: ".8" })), /*#__PURE__*/
  React.createElement("radialGradient", { id: "tBall", cx: ".35", cy: ".3", r: ".8" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#fff6cf" }), /*#__PURE__*/React.createElement("stop", { offset: ".5", stopColor: "#e9c25b" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#8a6420" })), /*#__PURE__*/
  React.createElement("radialGradient", { id: "tBallS", cx: ".35", cy: ".3", r: ".8" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#ffffff" }), /*#__PURE__*/React.createElement("stop", { offset: ".55", stopColor: "#cfd6db" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#6d747b" })), /*#__PURE__*/
  React.createElement("radialGradient", { id: "tBallB", cx: ".35", cy: ".3", r: ".8" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#f3c9a0" }), /*#__PURE__*/React.createElement("stop", { offset: ".55", stopColor: "#b87333" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#4e2b12" })));}
const Seams = ({ cx, cy, r, c = '#8a6420' }) => /*#__PURE__*/React.createElement("path", { d: `M${cx - r * .55} ${cy - r * .8} Q${cx - r * .15} ${cy} ${cx - r * .55} ${cy + r * .8} M${cx + r * .55} ${cy - r * .8} Q${cx + r * .15} ${cy} ${cx + r * .55} ${cy + r * .8}`, fill: "none", stroke: c, strokeWidth: "1.3", strokeDasharray: "2.2 2" });
function Trophy({ k }) {const t = TRO_KIND(k);
  return /*#__PURE__*/React.createElement("svg", { viewBox: "0 0 180 190", "aria-hidden": "true" }, /*#__PURE__*/React.createElement(TroDefs, null),
  t === 'glove' && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/
  React.createElement("ellipse", { cx: "90", cy: "148", rx: "44", ry: "5", fill: "#000", opacity: ".35" }), /*#__PURE__*/
  React.createElement("path", { d: "M52 140 C40 118 36 84 42 58 C45 46 56 46 57 58 L60 80 L61 34 C62 21 76 21 76 34 L77 74 L82 26 C83 13 98 14 97 27 L95 74 L104 36 C107 24 121 27 118 40 L110 86 C118 72 134 72 136 84 C134 104 124 124 112 140 Z", fill: "url(#tGold)", stroke: "#7a5718", strokeWidth: "1.6" }), /*#__PURE__*/
  React.createElement("path", { d: "M112 42 C118 52 124 64 130 76 L112 86 L104 74 Z", fill: "url(#tGoldV)", stroke: "#7a5718", strokeWidth: "1.2" }), /*#__PURE__*/
  React.createElement("path", { d: "M110 50 L122 58 M108 60 L126 68 M106 70 L128 76 M112 46 L108 80 M118 54 L114 84 M124 64 L120 84", stroke: "#7a5718", strokeWidth: ".9", opacity: ".75" }), /*#__PURE__*/
  React.createElement("path", { d: "M61 34 L60 80 M77 74 L77 36 M95 74 L96 30", stroke: "#7a5718", strokeWidth: "1", opacity: ".55", fill: "none" }), /*#__PURE__*/
  React.createElement("path", { d: "M58 40 Q58 36 61 34 M74 32 Q76 28 78 30 M92 26 Q95 22 97 26", stroke: "#5a3f10", strokeWidth: "1.4", strokeDasharray: "1.5 1.5", fill: "none" }), /*#__PURE__*/
  React.createElement("path", { d: "M54 132 Q86 146 112 136 L112 140 Q84 150 52 140 Z", fill: "#7a5718", opacity: ".55" }), /*#__PURE__*/
  React.createElement("path", { d: "M110 86 C116 96 118 108 114 120", stroke: "#7a5718", strokeWidth: "1.2", fill: "none", opacity: ".7" }), /*#__PURE__*/
  React.createElement("path", { d: "M60 106 Q86 94 110 104", fill: "none", stroke: "#5a3f10", strokeWidth: "2.2", strokeDasharray: "3 3" }), /*#__PURE__*/
  React.createElement("path", { d: "M58 124 Q86 116 110 124", fill: "none", stroke: "#fff6cf", strokeWidth: "1", opacity: ".5" }), /*#__PURE__*/
  React.createElement("circle", { cx: "70", cy: "128", r: "3", fill: "#fff3c4", opacity: ".7" }), /*#__PURE__*/
  React.createElement(TroBase, { w: 100, y: 146 })),
  t === 'bat' && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/
  React.createElement("ellipse", { cx: "90", cy: "148", rx: "34", ry: "4", fill: "#000", opacity: ".35" }), /*#__PURE__*/
  React.createElement("path", { d: "M86 146 L84 120 Q83 80 80 44 Q78 18 90 12 Q102 18 100 44 Q97 80 96 120 L94 146 Z", fill: "url(#tSilver)", stroke: "#4a5056", strokeWidth: "1.2" }), /*#__PURE__*/
  React.createElement("ellipse", { cx: "90", cy: "146", rx: "9", ry: "3", fill: "url(#tSilver)", stroke: "#4a5056", strokeWidth: "1" }), /*#__PURE__*/
  React.createElement("path", { d: "M85 128 H95 M85 133 H95 M85 138 H95", stroke: "#4a5056", strokeWidth: "1", opacity: ".6" }), /*#__PURE__*/
  React.createElement("path", { d: "M86 30 Q88 70 88 110", stroke: "#fff", strokeWidth: "2", opacity: ".6", fill: "none" }), /*#__PURE__*/
  React.createElement(TroBase, { w: 84, y: 146 })),
  t === 'crystal' && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/
  React.createElement("ellipse", { cx: "90", cy: "148", rx: "34", ry: "4", fill: "#000", opacity: ".3" }), /*#__PURE__*/
  React.createElement("path", { d: "M90 10 C116 34 122 70 116 104 C112 126 104 140 100 146 H80 C76 140 68 126 64 104 C58 70 64 34 90 10 Z", fill: "url(#tGlass)", stroke: "#e6f4ff", strokeWidth: "1.2" }), /*#__PURE__*/
  React.createElement("path", { d: "M90 10 L90 146 M64 104 L116 104", stroke: "#ffffff", strokeOpacity: ".35", strokeWidth: "1" }), /*#__PURE__*/
  React.createElement("path", { d: "M74 30 Q70 70 76 120", stroke: "#fff", strokeWidth: "3", opacity: ".55", fill: "none" }), /*#__PURE__*/
  React.createElement("circle", { cx: "90", cy: "72", r: "17", fill: "none", stroke: "#ffffff", strokeOpacity: ".75", strokeWidth: "1.3" }), /*#__PURE__*/React.createElement(Seams, { cx: 90, cy: 72, r: 17, c: "#ffffff" }), /*#__PURE__*/
  React.createElement(TroBase, { w: 84, y: 146 })),
  (t === 'mvp' || t === 'cy') && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/
  React.createElement("ellipse", { cx: "90", cy: "148", rx: "40", ry: "5", fill: "#000", opacity: ".35" }), /*#__PURE__*/
  React.createElement("path", { d: "M70 146 L74 128 H106 L110 146 Z", fill: t === 'cy' ? 'url(#tBronze)' : 'url(#tGoldV)', stroke: t === 'cy' ? '#4e2b12' : '#7a5718' }), /*#__PURE__*/
  React.createElement("path", { d: "M80 128 L83 74 H97 L100 128 Z", fill: t === 'cy' ? 'url(#tBronze)' : 'url(#tGoldV)', stroke: t === 'cy' ? '#4e2b12' : '#7a5718' }), /*#__PURE__*/
  React.createElement("path", { d: "M86 80 V124 M90 78 V126 M94 80 V124", stroke: t === 'cy' ? '#4e2b12' : '#7a5718', strokeWidth: ".8", opacity: ".5" }), /*#__PURE__*/
  React.createElement("path", { d: "M70 74 H110 L104 64 H76 Z", fill: t === 'cy' ? 'url(#tBronze)' : 'url(#tGoldV)', stroke: t === 'cy' ? '#4e2b12' : '#7a5718' }),
  t === 'mvp' ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/
  React.createElement("path", { d: "M66 62 C58 40 68 22 78 20 M114 62 C122 40 112 22 102 20", fill: "none", stroke: "url(#tGold)", strokeWidth: "4", strokeLinecap: "round" }),
  [0, 1, 2, 3].map((i) => /*#__PURE__*/React.createElement("ellipse", { key: 'l' + i, cx: 66 + i * 2.4, cy: 52 - i * 9, rx: "4", ry: "2", transform: `rotate(-50 ${66 + i * 2.4} ${52 - i * 9})`, fill: "url(#tGold)" })),
  [0, 1, 2, 3].map((i) => /*#__PURE__*/React.createElement("ellipse", { key: 'r' + i, cx: 114 - i * 2.4, cy: 52 - i * 9, rx: "4", ry: "2", transform: `rotate(50 ${114 - i * 2.4} ${52 - i * 9})`, fill: "url(#tGold)" })), /*#__PURE__*/
  React.createElement("circle", { cx: "90", cy: "42", r: "21", fill: "url(#tBall)", stroke: "#7a5718", strokeWidth: "1.2" }), /*#__PURE__*/React.createElement(Seams, { cx: 90, cy: 42, r: 21 })) : /*#__PURE__*/
  React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("path", { d: "M70 62 Q90 50 110 62", fill: "none", stroke: "url(#tBronze)", strokeWidth: "5" }), /*#__PURE__*/
  React.createElement("circle", { cx: "90", cy: "40", r: "20", fill: "url(#tBallB)", stroke: "#4e2b12", strokeWidth: "1.2" }), /*#__PURE__*/React.createElement(Seams, { cx: 90, cy: 40, r: 20, c: "#4e2b12" }), /*#__PURE__*/
  React.createElement("path", { d: "M66 66 C74 58 82 60 86 62 M114 66 C106 58 98 60 94 62", fill: "none", stroke: "url(#tBronze)", strokeWidth: "5", strokeLinecap: "round" })), /*#__PURE__*/
  React.createElement("circle", { cx: t === 'cy' ? 83 : 82, cy: t === 'cy' ? 33 : 34, r: "5", fill: "#fff", opacity: ".45" }), /*#__PURE__*/
  React.createElement(TroBase, { w: 100, y: 146 })),
  t === 'plaque' && /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/
  React.createElement("ellipse", { cx: "90", cy: "148", rx: "40", ry: "5", fill: "#000", opacity: ".35" }), /*#__PURE__*/
  React.createElement("path", { d: "M48 18 H132 V120 Q132 136 90 146 Q48 136 48 120 Z", fill: "url(#tWood)", stroke: "#241206", strokeWidth: "1.5" }), /*#__PURE__*/
  React.createElement("path", { d: "M56 26 H124 V116 Q124 128 90 136 Q56 128 56 116 Z", fill: "url(#tGold)", stroke: "#7a5718", strokeWidth: "1.2" }), /*#__PURE__*/
  React.createElement("circle", { cx: "90", cy: "64", r: "20", fill: "url(#tBallS)", stroke: "#4a5056", strokeWidth: "1.2" }), /*#__PURE__*/React.createElement(Seams, { cx: 90, cy: 64, r: 20, c: "#c0392b" }), /*#__PURE__*/
  React.createElement("path", { d: "M66 98 H114 M72 106 H108 M78 114 H102", stroke: "#7a5718", strokeWidth: "1.5", opacity: ".7" }), /*#__PURE__*/
  React.createElement(TroBase, { w: 96, y: 146, plate: false }))
  );}
// ---------- 시상식 단독샷 전용 고급 트로피 (MVP · 골든글러브 · 신인왕 · 개인 타이틀) ----------
function AtDefs() {return /*#__PURE__*/React.createElement("defs", null, /*#__PURE__*/
  React.createElement("linearGradient", { id: "atGold", x1: "0", y1: "0", x2: "1", y2: "1" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#fff8d6" }), /*#__PURE__*/React.createElement("stop", { offset: ".22", stopColor: "#f5d778" }), /*#__PURE__*/React.createElement("stop", { offset: ".48", stopColor: "#c8952b" }), /*#__PURE__*/React.createElement("stop", { offset: ".62", stopColor: "#8a5f17" }), /*#__PURE__*/React.createElement("stop", { offset: ".8", stopColor: "#f2cf6a" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#9a6c1e" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "atGoldH", x1: "0", y1: "0", x2: "1", y2: "0" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#7a5414" }), /*#__PURE__*/React.createElement("stop", { offset: ".25", stopColor: "#e9bf55" }), /*#__PURE__*/React.createElement("stop", { offset: ".45", stopColor: "#fff4c8" }), /*#__PURE__*/React.createElement("stop", { offset: ".6", stopColor: "#e2b148" }), /*#__PURE__*/React.createElement("stop", { offset: ".85", stopColor: "#a4761f" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#6b4810" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "atSilver", x1: "0", y1: "0", x2: "1", y2: "0" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#5f666d" }), /*#__PURE__*/React.createElement("stop", { offset: ".3", stopColor: "#dfe5ea" }), /*#__PURE__*/React.createElement("stop", { offset: ".48", stopColor: "#ffffff" }), /*#__PURE__*/React.createElement("stop", { offset: ".7", stopColor: "#a9b3bb" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#4f565c" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "atWood", x1: "0", y1: "0", x2: "0", y2: "1" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#5a2f14" }), /*#__PURE__*/React.createElement("stop", { offset: ".5", stopColor: "#3b1d0b" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#1f0e04" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "atWoodF", x1: "0", y1: "0", x2: "1", y2: "0" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#2a1407" }), /*#__PURE__*/React.createElement("stop", { offset: ".35", stopColor: "#6b3a1a" }), /*#__PURE__*/React.createElement("stop", { offset: ".55", stopColor: "#7d4521" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#2a1407" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "atMarble", x1: "0", y1: "0", x2: "1", y2: "1" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#3a3f44" }), /*#__PURE__*/React.createElement("stop", { offset: ".4", stopColor: "#1b1e21" }), /*#__PURE__*/React.createElement("stop", { offset: ".55", stopColor: "#4a5056" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#101214" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "atBlack", x1: "0", y1: "0", x2: "1", y2: "0" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#050505" }), /*#__PURE__*/React.createElement("stop", { offset: ".4", stopColor: "#2b2b2b" }), /*#__PURE__*/React.createElement("stop", { offset: ".55", stopColor: "#3a3a3a" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#060606" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "atVelvet", x1: "0", y1: "0", x2: "1", y2: "1" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#7a1020" }), /*#__PURE__*/React.createElement("stop", { offset: ".6", stopColor: "#4a0812" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#2c040a" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "atGlass", x1: "0", y1: "0", x2: "1", y2: "1" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#ffffff", stopOpacity: ".9" }), /*#__PURE__*/React.createElement("stop", { offset: ".3", stopColor: "#d7ecff", stopOpacity: ".45" }), /*#__PURE__*/React.createElement("stop", { offset: ".6", stopColor: "#9cc9ea", stopOpacity: ".3" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#e9f6ff", stopOpacity: ".75" })), /*#__PURE__*/
  React.createElement("radialGradient", { id: "atBall", cx: ".35", cy: ".3", r: ".85" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#fffbe6" }), /*#__PURE__*/React.createElement("stop", { offset: ".35", stopColor: "#f3d06a" }), /*#__PURE__*/React.createElement("stop", { offset: ".75", stopColor: "#b5841f" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#5e3f0c" })), /*#__PURE__*/
  React.createElement("radialGradient", { id: "atMedal", cx: ".38", cy: ".32", r: ".8" }, /*#__PURE__*/React.createElement("stop", { offset: "0", stopColor: "#fff4c8" }), /*#__PURE__*/React.createElement("stop", { offset: ".45", stopColor: "#e2b34a" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#7a5414" })), /*#__PURE__*/
  React.createElement("linearGradient", { id: "atShine", x1: "0", y1: "0", x2: "1", y2: "0", gradientUnits: "objectBoundingBox", gradientTransform: "rotate(20)" }, /*#__PURE__*/
  React.createElement("stop", { offset: "0", stopColor: "#fff", stopOpacity: "0" }), /*#__PURE__*/React.createElement("stop", { offset: ".42", stopColor: "#fff", stopOpacity: "0" }), /*#__PURE__*/React.createElement("stop", { offset: ".5", stopColor: "#fff", stopOpacity: ".75" }), /*#__PURE__*/React.createElement("stop", { offset: ".58", stopColor: "#fff", stopOpacity: "0" }), /*#__PURE__*/React.createElement("stop", { offset: "1", stopColor: "#fff", stopOpacity: "0" }), /*#__PURE__*/
  React.createElement("animate", { attributeName: "x1", values: "-1.2;1", dur: "2.8s", repeatCount: "indefinite" }), /*#__PURE__*/React.createElement("animate", { attributeName: "x2", values: "0;2.2", dur: "2.8s", repeatCount: "indefinite" })), /*#__PURE__*/
  React.createElement("filter", { id: "atShadow", x: "-20%", y: "-20%", width: "140%", height: "150%" }, /*#__PURE__*/React.createElement("feDropShadow", { dx: "0", dy: "3", stdDeviation: "2.4", floodColor: "#000", floodOpacity: ".55" })), /*#__PURE__*/
  React.createElement("filter", { id: "atGlow", x: "-50%", y: "-50%", width: "200%", height: "200%" }, /*#__PURE__*/React.createElement("feGaussianBlur", { stdDeviation: "3" })));}
const AtSeams = ({ cx, cy, r, c }) => /*#__PURE__*/React.createElement("path", { d: `M${cx - r * .55} ${cy - r * .82} Q${cx - r * .12} ${cy} ${cx - r * .55} ${cy + r * .82} M${cx + r * .55} ${cy - r * .82} Q${cx + r * .12} ${cy} ${cx + r * .55} ${cy + r * .82}`, fill: "none", stroke: c, strokeWidth: "1.4", strokeDasharray: "2.2 1.6" });
const AtSpark = ({ x, y, s = 1, d = 0 }) => /*#__PURE__*/React.createElement("path", { d: `M${x},${y - 6 * s} L${x + 1.4 * s},${y - 1.4 * s} L${x + 6 * s},${y} L${x + 1.4 * s},${y + 1.4 * s} L${x},${y + 6 * s} L${x - 1.4 * s},${y + 1.4 * s} L${x - 6 * s},${y} L${x - 1.4 * s},${y - 1.4 * s} Z`, fill: "#fff" }, /*#__PURE__*/React.createElement("animate", { attributeName: "opacity", values: "0;1;0", dur: "2.2s", begin: `${d}s`, repeatCount: "indefinite" }));
const AtPlate = ({ x, y, w, h, t }) => /*#__PURE__*/React.createElement("g", null, /*#__PURE__*/React.createElement("rect", { x: x, y: y, width: w, height: h, rx: "1.5", fill: "url(#atGoldH)", stroke: "#5e3f0c", strokeWidth: ".8" }), /*#__PURE__*/React.createElement("rect", { x: x + 2, y: y + 2, width: w - 4, height: h - 4, rx: "1", fill: "none", stroke: "#fff4c8", strokeWidth: ".5", opacity: ".7" }),
t && /*#__PURE__*/React.createElement("text", { x: x + w / 2, y: y + h / 2 + 3, textAnchor: "middle", fontSize: "8", fontWeight: "800", fill: "#4a300a", fontFamily: "Oswald,Impact,sans-serif", letterSpacing: ".5" }, t));
// lefty: 좌투 선수는 오른손 글러브(원본 그림), 우투 선수는 좌우를 뒤집은 왼손 글러브
function AwardTrophy({ k, label, lefty }) {const t = TRO_KIND(k);
  const two = (shape) => /*#__PURE__*/React.createElement(React.Fragment, null, shape('m'), shape('s')); // 금속 본체 + 광택(shimmer) 덧칠
  return /*#__PURE__*/React.createElement("svg", { viewBox: "0 0 180 220", width: "100%", "aria-hidden": "true", style: { overflow: 'visible' } }, /*#__PURE__*/React.createElement(AtDefs, null),
  t === 'mvp' && /*#__PURE__*/React.createElement("g", { filter: "url(#atShadow)" }, /*#__PURE__*/

  React.createElement("path", { d: "M26 196 L154 196 L150 214 L30 214 Z", fill: "url(#atMarble)" }), /*#__PURE__*/React.createElement("rect", { x: "26", y: "194", width: "128", height: "3", fill: "url(#atGoldH)" }), /*#__PURE__*/React.createElement("path", { d: "M30 214 L150 214", stroke: "#fff", strokeOpacity: ".15" }), /*#__PURE__*/
  React.createElement("path", { d: "M40 166 L140 166 L136 194 L44 194 Z", fill: "url(#atWoodF)" }), /*#__PURE__*/React.createElement("rect", { x: "40", y: "164", width: "100", height: "3", fill: "url(#atGoldH)" }), /*#__PURE__*/React.createElement("path", { d: "M48 170 L54 190 M132 170 L126 190", stroke: "#fff", strokeOpacity: ".07", strokeWidth: "3" }), /*#__PURE__*/
  React.createElement(AtPlate, { x: 62, y: 172, w: 56, h: 15, t: k === 'ksmvp' ? 'SERIES MVP' : 'MVP' }),

  two((m) => /*#__PURE__*/React.createElement("path", { key: m, d: "M80 164 L84 132 Q76 128 78 122 L102 122 Q104 128 96 132 L100 164 Z", fill: m === 'm' ? 'url(#atGoldH)' : 'url(#atShine)' })), /*#__PURE__*/
  React.createElement("ellipse", { cx: "90", cy: "122", rx: "15", ry: "4", fill: "url(#atGold)" }),

  two((m) => /*#__PURE__*/React.createElement("g", { key: m, fill: m === 'm' ? 'url(#atGoldH)' : 'url(#atShine)' }, /*#__PURE__*/React.createElement("path", { d: "M50 128 L54 132 L122 38 Q126 30 120 28 Q114 28 112 36 Z" }), /*#__PURE__*/React.createElement("path", { d: "M130 128 L126 132 L58 38 Q54 30 60 28 Q66 28 68 36 Z" }))), /*#__PURE__*/
  React.createElement("circle", { cx: "51", cy: "130", r: "3.2", fill: "url(#atGold)" }), /*#__PURE__*/React.createElement("circle", { cx: "129", cy: "130", r: "3.2", fill: "url(#atGold)" }),

  [-1, 1].map((sd) => /*#__PURE__*/React.createElement("g", { key: sd, transform: sd < 0 ? '' : 'translate(180,0) scale(-1,1)' }, two((m) => /*#__PURE__*/React.createElement("path", { key: m, d: "M66 84 C48 82 30 70 22 50 C34 56 42 56 48 54 C38 50 32 42 30 32 C42 40 50 42 58 42 C52 36 50 30 50 22 C60 34 68 40 74 50 Z", fill: m === 'm' ? 'url(#atGold)' : 'url(#atShine)', stroke: "#7a5414", strokeWidth: ".9" })), /*#__PURE__*/
  React.createElement("path", { d: "M64 80 C50 76 38 66 30 54 M64 70 C54 64 44 56 38 44 M66 60 C60 52 56 44 54 34", fill: "none", stroke: "#7a5414", strokeWidth: ".8", opacity: ".7" }))), /*#__PURE__*/

  React.createElement("path", { d: "M68 104 Q90 118 112 104 L108 112 Q90 124 72 112 Z", fill: "url(#atGoldH)" }),
  two((m) => /*#__PURE__*/React.createElement("circle", { key: m, cx: "90", cy: "76", r: "28", fill: m === 'm' ? 'url(#atBall)' : 'url(#atShine)', stroke: m === 'm' ? '#7a5414' : 'none', strokeWidth: "1.2" })), /*#__PURE__*/
  React.createElement(AtSeams, { cx: 90, cy: 76, r: 28, c: "#8a5f17" }), /*#__PURE__*/React.createElement("ellipse", { cx: "80", cy: "64", rx: "8", ry: "5", fill: "#fff", opacity: ".55", transform: "rotate(-30 80 64)" }), /*#__PURE__*/
  React.createElement("path", { d: "M90 36 L93 44 L101 44 L95 49 L97 57 L90 52 L83 57 L85 49 L79 44 L87 44 Z", fill: "url(#atGold)", stroke: "#7a5414", strokeWidth: ".6", transform: "translate(0,-14)" }), /*#__PURE__*/
  React.createElement(AtSpark, { x: 70, y: 60, d: 0 }), /*#__PURE__*/React.createElement(AtSpark, { x: 112, y: 92, s: .8, d: 1.1 }), /*#__PURE__*/React.createElement(AtSpark, { x: 140, y: 40, s: .7, d: .5 })),
  t === 'glove' && /*#__PURE__*/React.createElement("g", { filter: "url(#atShadow)" }, /*#__PURE__*/

  React.createElement("path", { d: "M40 176 L140 176 L140 212 L40 212 Z", fill: "url(#atBlack)" }), /*#__PURE__*/React.createElement("path", { d: "M36 210 L144 210 L144 216 L36 216 Z", fill: "#000" }), /*#__PURE__*/React.createElement("rect", { x: "40", y: "176", width: "100", height: "2.5", fill: "#555" }), /*#__PURE__*/React.createElement("path", { d: "M44 180 L56 208", stroke: "#fff", strokeOpacity: ".08", strokeWidth: "6" }), /*#__PURE__*/
  React.createElement(AtPlate, { x: 56, y: 188, w: 68, h: 14, t: "GOLDEN GLOVE" }), /*#__PURE__*/
  React.createElement("g", { transform: lefty ? undefined : 'translate(172,0) scale(-1,1)' }, /*#__PURE__*/React.createElement("g", { transform: "translate(-2,26)" },
  two((m) => /*#__PURE__*/React.createElement("path", { key: m, d: "M52 140 C40 118 36 84 42 58 C45 46 56 46 57 58 L60 80 L61 34 C62 21 76 21 76 34 L77 74 L82 26 C83 13 98 14 97 27 L95 74 L104 36 C107 24 121 27 118 40 L110 86 C118 72 134 72 136 84 C134 104 124 124 112 140 Z", fill: m === 'm' ? 'url(#atGold)' : 'url(#atShine)', stroke: m === 'm' ? '#6b4810' : 'none', strokeWidth: "1.6" })),
  two((m) => /*#__PURE__*/React.createElement("path", { key: m, d: "M112 42 C118 52 124 64 130 76 L112 86 L104 74 Z", fill: m === 'm' ? 'url(#atGoldH)' : 'url(#atShine)', stroke: m === 'm' ? '#6b4810' : 'none', strokeWidth: "1.1" })), /*#__PURE__*/
  React.createElement("path", { d: "M110 50 L122 58 M108 60 L126 68 M106 70 L128 76 M112 46 L108 80 M118 54 L114 84 M124 64 L120 84", stroke: "#6b4810", strokeWidth: "1", opacity: ".8" }), /*#__PURE__*/

  React.createElement("path", { d: "M61 36 Q58 58 60 80 M77 34 Q74 54 77 74 M96 28 Q93 50 95 74", stroke: "#6b4810", strokeWidth: "1.2", fill: "none", opacity: ".7" }), /*#__PURE__*/
  React.createElement("path", { d: "M66 30 Q68 50 68 76 M86 22 Q88 46 86 74", stroke: "#fff6cf", strokeWidth: "1.1", fill: "none", opacity: ".55" }),
  [[61, 34], [76, 32], [97, 26], [118, 40]].map(([x, y], i) => /*#__PURE__*/React.createElement("g", { key: i }, /*#__PURE__*/React.createElement("path", { d: `M${x - 6},${y + 3} Q${x},${y - 4} ${x + 6},${y + 3}`, stroke: "#4a300a", strokeWidth: "1.8", strokeDasharray: "2 1.8", fill: "none" }), /*#__PURE__*/React.createElement("circle", { cx: x, cy: y - 1, r: "1.4", fill: "#4a300a" }))), /*#__PURE__*/
  React.createElement("path", { d: "M60 106 Q86 94 110 104", fill: "none", stroke: "#4a300a", strokeWidth: "2.4", strokeDasharray: "3.2 2.6" }), /*#__PURE__*/
  React.createElement("path", { d: "M54 132 Q86 146 112 136 L112 140 Q84 150 52 140 Z", fill: "#6b4810", opacity: ".6" }), /*#__PURE__*/
  React.createElement("path", { d: "M66 112 Q86 104 104 112 Q100 128 86 130 Q70 128 66 112 Z", fill: "#8a5f17", opacity: ".35" }), /*#__PURE__*/
  React.createElement("text", { x: "86", y: "124", textAnchor: "middle", fontSize: "7", fontWeight: "800", fill: "#5e3f0c", fontFamily: "Oswald,Impact,sans-serif", opacity: ".8", transform: lefty ? undefined : 'translate(172,0) scale(-1,1)' }, "GOLD"))), /*#__PURE__*/
  React.createElement(AtSpark, { x: 58, y: 60, d: .3 }), /*#__PURE__*/React.createElement(AtSpark, { x: 126, y: 110, s: .8, d: 1.3 })),
  t === 'crystal' && /*#__PURE__*/React.createElement("g", { filter: "url(#atShadow)" }, /*#__PURE__*/

  React.createElement("path", { d: "M46 186 L134 186 L140 214 L40 214 Z", fill: "url(#atSilver)" }), /*#__PURE__*/React.createElement("rect", { x: "44", y: "184", width: "92", height: "4", fill: "url(#atGoldH)" }), /*#__PURE__*/React.createElement("rect", { x: "42", y: "204", width: "96", height: "3", fill: "url(#atGoldH)" }), /*#__PURE__*/
  React.createElement(AtPlate, { x: 62, y: 190, w: 56, h: 12, t: "ROOKIE OF THE YEAR" }), /*#__PURE__*/

  React.createElement("path", { d: "M60 184 L56 70 L90 40 L124 70 L120 184 Z", fill: "url(#atGlass)", stroke: "#e9f6ff", strokeWidth: "1.2" }), /*#__PURE__*/
  React.createElement("path", { d: "M90 40 L90 184 M56 70 L90 92 L124 70 M60 184 L90 92 L120 184", stroke: "#ffffff", strokeOpacity: ".45", strokeWidth: ".8", fill: "none" }), /*#__PURE__*/
  React.createElement("path", { d: "M64 176 L62 76 L72 68", stroke: "#fff", strokeWidth: "2.4", strokeOpacity: ".7", fill: "none", strokeLinecap: "round" }), /*#__PURE__*/

  React.createElement("path", { d: "M66 172 C76 150 92 128 104 98", fill: "none", stroke: "url(#atSilver)", strokeWidth: "2.2", strokeDasharray: "1 5", strokeLinecap: "round" }), /*#__PURE__*/
  React.createElement("path", { d: "M70 168 C80 146 94 126 104 98", fill: "none", stroke: "#fff", strokeOpacity: ".5", strokeWidth: "1" }), /*#__PURE__*/
  React.createElement("circle", { cx: "106", cy: "94", r: "9", fill: "url(#atBall)", stroke: "#7a5414" }), /*#__PURE__*/React.createElement(AtSeams, { cx: 106, cy: 94, r: 9, c: "#8a5f17" }),

  two((m) => /*#__PURE__*/React.createElement("path", { key: m, d: "M90 4 L98 24 L120 25 L103 38 L109 60 L90 47 L71 60 L77 38 L60 25 L82 24 Z", fill: m === 'm' ? 'url(#atGold)' : 'url(#atShine)', stroke: m === 'm' ? '#7a5414' : 'none', strokeWidth: "1" })), /*#__PURE__*/
  React.createElement("path", { d: "M90 16 L94 27 L105 28 L96 34 L99 45 L90 39 L81 45 L84 34 L75 28 L86 27 Z", fill: "url(#atSilver)" }),
  two((m) => /*#__PURE__*/React.createElement("path", { key: m, d: "M60 184 L56 70 L90 40 L124 70 L120 184 Z", fill: m === 'm' ? 'none' : 'url(#atShine)', opacity: ".6" })), /*#__PURE__*/
  React.createElement(AtSpark, { x: 66, y: 92, d: 0 }), /*#__PURE__*/React.createElement(AtSpark, { x: 118, y: 130, s: .8, d: 1 }), /*#__PURE__*/React.createElement(AtSpark, { x: 124, y: 22, s: .7, d: 1.6 })),
  t === 'plaque' && /*#__PURE__*/React.createElement("g", { filter: "url(#atShadow)" }, /*#__PURE__*/

  React.createElement("path", { d: "M40 202 L140 202 L146 216 L34 216 Z", fill: "url(#atWood)" }), /*#__PURE__*/
  React.createElement("rect", { x: "30", y: "16", width: "120", height: "188", rx: "10", fill: "url(#atWoodF)" }), /*#__PURE__*/
  React.createElement("rect", { x: "30", y: "16", width: "120", height: "188", rx: "10", fill: "none", stroke: "url(#atGoldH)", strokeWidth: "4" }), /*#__PURE__*/
  React.createElement("rect", { x: "40", y: "26", width: "100", height: "168", rx: "6", fill: "url(#atVelvet)", stroke: "url(#atGoldH)", strokeWidth: "1.6" }), /*#__PURE__*/
  React.createElement("path", { d: "M44 30 L136 30", stroke: "#fff", strokeOpacity: ".12", strokeWidth: "2" }),
  [[40, 26], [140, 26], [40, 194], [140, 194]].map(([x, y], i) => /*#__PURE__*/React.createElement("circle", { key: i, cx: x, cy: y, r: "3.4", fill: "url(#atGold)", stroke: "#5e3f0c", strokeWidth: ".6" })),

  two((m) => /*#__PURE__*/React.createElement("circle", { key: m, cx: "90", cy: "88", r: "40", fill: m === 'm' ? 'url(#atMedal)' : 'url(#atShine)', stroke: m === 'm' ? '#6b4810' : 'none', strokeWidth: "1.4" })), /*#__PURE__*/
  React.createElement("circle", { cx: "90", cy: "88", r: "33", fill: "none", stroke: "#fff4c8", strokeWidth: "1", opacity: ".7" }), /*#__PURE__*/React.createElement("circle", { cx: "90", cy: "88", r: "31", fill: "none", stroke: "#6b4810", strokeWidth: ".8", strokeDasharray: "1.5 2" }), /*#__PURE__*/
  React.createElement("g", { fill: "#8a5f17", opacity: ".85" }, /*#__PURE__*/React.createElement("path", { d: "M70 110 L74 113 L110 64 Q112 60 109 59 Q106 59 105 62 Z" }), /*#__PURE__*/React.createElement("circle", { cx: "104", cy: "104", r: "7", fill: "none", stroke: "#8a5f17", strokeWidth: "2" })), /*#__PURE__*/
  React.createElement("g", { fill: "#fff4c8", opacity: ".55" }, /*#__PURE__*/React.createElement("path", { d: "M71 108 L106 61 L107 62 L72 109 Z" })),
  [-1, 1].map((sd) => /*#__PURE__*/React.createElement("path", { key: sd, d: `M${90 + sd * 24},120 Q${90 + sd * 34},100 ${90 + sd * 30},76`, fill: "none", stroke: "#6b4810", strokeWidth: "2", strokeDasharray: "4 2" })), /*#__PURE__*/
  React.createElement("path", { d: "M50 136 L130 136 L124 146 L130 156 L50 156 L56 146 Z", fill: "url(#atGoldH)", stroke: "#5e3f0c", strokeWidth: ".8" }), /*#__PURE__*/
  React.createElement("text", { x: "90", y: "150", textAnchor: "middle", fontSize: "10", fontWeight: "800", fill: "#4a300a" }, label || 'TITLE'), /*#__PURE__*/
  React.createElement(AtPlate, { x: 52, y: 166, w: 76, h: 16, t: "KBO AWARDS" }), /*#__PURE__*/
  React.createElement(AtSpark, { x: 62, y: 62, d: .2 }), /*#__PURE__*/React.createElement(AtSpark, { x: 122, y: 112, s: .8, d: 1.2 }))
  );}
// ---------- 시상식 단독샷 ----------
function AwardShot({ e, g, onDone }) {
  const d = e.data,p = g.p,c = colorsOf(g),glove = d.k === 'gg' || d.k === 'mlbgg',s = d.stats;
  const line = s ? p.type === 'H' ? (() => {const r = rates(s);return `타율 ${f3(r.avg)} · ${s.HR}홈런 · ${s.RBI}타점 · ${s.SB}도루 · OPS ${f3(r.ops)}`;})() : `${s.W}승 ${s.L}패 ${s.SV ? `${s.SV}세이브 · ` : ''}${s.HLD ? `${s.HLD}홀드 · ` : ''}ERA ${eraStr(s)} · ${s.SO}탈삼진` : '';
  // 휴대폰 한 화면에 단독샷 + 수상명 + 수상자 이름이 모두 보이도록, 남는 높이에 맞춰 장면 크기를 줄인다
  const card = useRef(null),below = useRef(null),[sw, setSw] = useState(300);
  React.useLayoutEffect(() => {const fit = () => {const el = card.current,b = below.current;if (!el || !b) return;let bot = window.innerHeight;
      document.querySelectorAll('.bbar,.tabbar').forEach((x) => {const r = x.getBoundingClientRect();if (r.height) bot = Math.min(bot, r.top + (x.classList.contains('bbar') ? 16 : 0));});
      const avail = bot - (el.getBoundingClientRect().top + window.scrollY) - b.offsetHeight - 20 - 6;setSw(clamp(Math.floor(avail / 1.25), 120, 300));};
    fit();window.addEventListener('resize', fit);const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;if (ro && below.current) ro.observe(below.current);
    return () => {window.removeEventListener('resize', fit);if (ro) ro.disconnect();};}, []);
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", { className: "spot fixed inset-0 z-[15] pointer-events-none" }), /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("div", { className: "relative z-[16] text-center pt-1" }, /*#__PURE__*/
  React.createElement("div", { className: "text-[13px] text-mute rise" }, d.year, " \uC2DC\uC0C1\uC2DD \xB7 ", e.speaker), /*#__PURE__*/
  React.createElement("div", { ref: card, className: "keep-dark relative mx-auto mt-2 rounded-3xl overflow-hidden pt-3 pb-2", style: { maxWidth: Math.min(340, sw + 40) } }, /*#__PURE__*/React.createElement("div", { className: "awardwall", "aria-hidden": "true" }), /*#__PURE__*/React.createElement("div", { className: "awardbeam", "aria-hidden": "true" }), /*#__PURE__*/
  React.createElement("div", { className: "trophy relative" }, /*#__PURE__*/React.createElement(PixelScene, { look: lookOf(g), tid: curTeamId(g), c1: c.c1, c2: c.c2, age: g.age, pose: TRO_KIND(d.k) === 'glove' ? 'glove' : 'trophy', k: d.k, lefty: p.throws === 'L', width: sw }))), /*#__PURE__*/
  React.createElement("div", { ref: below }, /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[30px] leading-tight mt-2 text-gold awardname" }, d.name), /*#__PURE__*/
  React.createElement("div", { className: "keep-dark mt-2 inline-flex items-center gap-3 rounded-2xl px-4 py-2 border border-line rise", style: { background: `linear-gradient(135deg,${c.c1},#10201a 75%)`, animationDelay: '.9s' } }, /*#__PURE__*/
  React.createElement("span", { className: "font-num text-[34px] leading-none" }, "#", p.no), /*#__PURE__*/React.createElement("div", { className: "text-left" }, /*#__PURE__*/React.createElement("div", { className: "font-head text-[22px] leading-tight" }, p.name), /*#__PURE__*/React.createElement("div", { className: "text-[13px] opacity-85" }, d.team, " \xB7 ", posLabel(p))))),
  line && /*#__PURE__*/React.createElement("p", { className: "mt-4 text-[15px] text-[#d7e2d9] rise", style: { animationDelay: '1.2s' } }, line), /*#__PURE__*/
  React.createElement("p", { className: "mt-3 text-[15px] text-mute rise", style: { animationDelay: '1.5s' } }, d.k === 'mvp' || d.k === 'mlbmvp' ? '"이 상은 함께 뛴 동료들과 팬 여러분 덕분입니다."' : d.k === 'cy' ? '빅리그 최고의 투수로 공인받았다.' : '그 포지션에서 올 시즌 가장 빛난 선수.')
  )
  ), /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", onClick: onDone }, "\uC2DC\uC0C1\uB300\uC5D0\uC11C \uB0B4\uB824\uC628\uB2E4")));}

// ---------- 인터뷰 ----------
function OfferList({ e, onChoose }) {
  const B = ({ on, t }) => /*#__PURE__*/React.createElement("span", { className: "text-[12px] px-2 py-0.5 rounded-full border", style: { borderColor: on ? '#7fd18a' : '#5a6a60', color: on ? '#7fd18a' : '#8fa596' } }, t, " ", on ? '✓' : '✗');
  const SC = { contend: '#e9c25b', mid: '#9fb8d8', rebuild: '#c99a7a' };
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("div", { className: "text-[13px] text-mute" }, e.speaker), /*#__PURE__*/React.createElement("h1", { className: "font-head text-[30px] leading-tight" }, e.title), /*#__PURE__*/
  React.createElement("p", { className: "text-[15px] mt-2" }, /*#__PURE__*/React.createElement(Lines, { t: e.text })), /*#__PURE__*/
  React.createElement("div", { className: "space-y-3 mt-4" }, e.choices.map((c, i) => {const o = c.offer;if (!o) return /*#__PURE__*/React.createElement("button", { key: i, onClick: () => onChoose(i), className: "choice" }, /*#__PURE__*/React.createElement("div", { className: "font-bold" }, c.label), c.sub && /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mt-1" }, c.sub));
    const T = TEAM[o.team];return /*#__PURE__*/React.createElement("button", { key: i, onClick: () => onChoose(i), className: "w-full text-left rounded-2xl border border-line overflow-hidden rise" }, /*#__PURE__*/
    React.createElement("div", { className: "keep-dark px-4 py-3 flex items-center justify-between", style: { background: `linear-gradient(120deg,${T.c1},#10201a 80%)` } }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", { className: "font-head text-[22px] leading-tight" }, T.name), /*#__PURE__*/React.createElement("div", { className: "text-[12px] opacity-80" }, o.div)), /*#__PURE__*/
    React.createElement("span", { className: "text-[12px] font-bold px-2.5 py-1 rounded-full bg-black/40", style: { color: SC[o.str] } }, STR_TXT[o.str])), /*#__PURE__*/
    React.createElement("div", { className: "p-4 bg-panel" }, /*#__PURE__*/React.createElement("div", { className: "flex justify-between items-end" }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, "\uACC4\uC57D"), /*#__PURE__*/React.createElement("div", { className: "font-num text-[20px]" }, o.yrs, "\uB144 \uCD1D\uC561 ", won(o.annual * o.yrs))), /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uC5F0 ", won(o.annual))), /*#__PURE__*/
    React.createElement("div", { className: "flex flex-wrap gap-1.5 mt-3" }, /*#__PURE__*/React.createElement(B, { on: o.mv, t: "\uB9C8\uC774\uB108\uB9AC\uADF8 \uAC70\uBD80\uAD8C" }), /*#__PURE__*/React.createElement(B, { on: o.tv, t: "\uD2B8\uB808\uC774\uB4DC \uAC70\uBD80\uAD8C" }), /*#__PURE__*/React.createElement(B, { on: o.oo, t: "\uC635\uD2B8\uC544\uC6C3(2\uB144 \uD6C4)" }))));}))
  ));}
function Interview({ e, onChoose }) {
  const yt = e.speaker.includes('유튜브');
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("div", { className: "rounded-2xl overflow-hidden border border-line rise" }, /*#__PURE__*/
  React.createElement("div", { className: "px-4 py-2.5 flex items-center justify-between", style: { background: yt ? '#7a1d1d' : '#1d2f4f' } }, /*#__PURE__*/React.createElement("span", { className: "text-[13px] font-bold" }, e.speaker), /*#__PURE__*/React.createElement("span", { className: "flex items-center gap-1.5 text-[12px]" }, /*#__PURE__*/React.createElement("span", { className: "w-2 h-2 rounded-full bg-stitch live" }), yt ? 'LIVE 스트리밍' : 'ON AIR')), /*#__PURE__*/
  React.createElement("div", { className: "p-5 bg-panel" }, /*#__PURE__*/React.createElement("h2", { className: "font-head text-[26px] leading-tight" }, e.title), /*#__PURE__*/
  React.createElement("div", { className: "flex gap-3 mt-3" }, /*#__PURE__*/React.createElement("svg", { width: "28", height: "44", viewBox: "0 0 28 44", "aria-hidden": "true", className: "shrink-0" }, /*#__PURE__*/React.createElement("rect", { x: "6", y: "0", width: "16", height: "22", rx: "8", fill: "#c9ced6" }), /*#__PURE__*/React.createElement("rect", { x: "8", y: "2", width: "12", height: "18", rx: "6", fill: "#2b3440" }), /*#__PURE__*/React.createElement("rect", { x: "12", y: "22", width: "4", height: "16", fill: "#8fa596" }), /*#__PURE__*/React.createElement("rect", { x: "5", y: "38", width: "18", height: "5", rx: "2", fill: "#8fa596" })), /*#__PURE__*/
  React.createElement("p", { className: "text-[16px] leading-relaxed" }, /*#__PURE__*/React.createElement("span", { className: "text-mute text-[13px] block" }, "\uAE30\uC790"), /*#__PURE__*/React.createElement(Lines, { t: e.text }))))
  ), /*#__PURE__*/
  React.createElement("div", { className: "text-[13px] text-mute mt-4 mb-2" }, "\uC5B4\uB5BB\uAC8C \uB2F5\uD560\uAE4C?"), /*#__PURE__*/
  React.createElement("div", { className: "space-y-3" }, e.choices.map((c, i) => /*#__PURE__*/React.createElement("button", { key: i, onClick: () => onChoose(i), className: "choice" }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[16px]" }, c.label), c.sub && /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mt-1" }, c.sub))))
  ));}

// ---------- 시즌 타임라인 ----------
// 시즌 중계 상단 전광판: 주요 누적 기록을 크게, 월이 바뀔 때 증가분을 강조
function StatBoard({ ms, groups }) {const [top, setTop] = useState(64);useEffect(() => {const h = document.querySelector && document.querySelector('header');if (h) setTop(h.offsetHeight + 6);}, []);if (!groups.length) return null;const idx = groups.length - 1,cur = ms.find((x) => x.m === groups[idx].m),prv = idx > 0 ? ms.find((x) => x.m === groups[idx - 1].m) : null;
  if (!cur || !cur.cs) return null;
  const row = (cs, pc, P, label) => {const L = P ? [['W', '승'], ['L', '패'], ['SV', '세이브'], ['HLD', '홀드']] : [['avg', '타율'], ['HR', '홈런'], ['H', '안타'], ['SB', '도루']];
    return /*#__PURE__*/React.createElement("div", null, label && /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute mb-1" }, label), /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-4 gap-2" }, L.filter(([k]) => cs[k] !== undefined).map(([k, l]) => {const v = cs[k],pv = pc ? pc[k] : undefined,d = pv === undefined ? 0 : v - pv,up = k === 'avg' ? d > 0.0005 : d > 0,dn = k === 'avg' ? d < -0.0005 : false;
      return /*#__PURE__*/React.createElement("div", { key: k, className: "scorecell text-center !py-2" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, l), /*#__PURE__*/React.createElement("div", { key: String(v), className: `font-num text-[30px] leading-none mt-0.5 ${up || dn ? 'pop' : ''}`, style: { color: up ? k === 'L' ? '#ff7a6e' : '#7fd18a' : dn ? '#ff7a6e' : undefined } }, k === 'avg' ? f3(v) : v), /*#__PURE__*/
      React.createElement("div", { className: "font-num text-[12px] h-4 mt-0.5", style: { color: k === 'L' ? '#ff7a6e' : up ? '#7fd18a' : dn ? '#ff7a6e' : '#8fa596' } }, k === 'avg' ? up || dn ? (d > 0 ? '▲' : '▼') + f3(Math.abs(d)).replace(/^0/, '') : '' : d > 0 ? `+${d}` : ''));})));};
  return /*#__PURE__*/React.createElement("section", { className: "card p-3 mt-3 sticky z-20", style: { top, background: 'rgba(16,32,26,.96)' } }, /*#__PURE__*/
  React.createElement("div", { className: "flex justify-between items-baseline mb-1.5" }, /*#__PURE__*/React.createElement("span", { className: "font-bold text-[14px]" }, "\uC2DC\uC98C \uB204\uC801"), /*#__PURE__*/React.createElement("span", { className: "text-[12px] text-mute" }, cur.m, "\uC6D4\uAE4C\uC9C0")),
  row(cur.cs, prv && prv.cs, cur.P, cur.cs2 ? '투수' : null), cur.cs2 && /*#__PURE__*/React.createElement("div", { className: "mt-2" }, row(cur.cs2, prv && prv.cs2, false, '타자')));}
function Ticker({ e, onDone, g, onClutch, onPick }) {
  const ms = e.data.months;const flat = [];ms.forEach((mo, mi) => {flat.push({ h: true, mi });mo.items.forEach((it, ii) => flat.push(it.pause ? { mi, pause: it.post } : { mi, it }));});
  const [n, setN] = useState(0);const end = useRef(null);const done = n >= flat.length;
  useEffect(() => {if (done) return;const cur = flat[n];if (cur && cur.pause) return;const t = setTimeout(() => setN((x) => x + 1), cur && cur.h ? 380 : cur && (cur.it.k === 'big' || cur.it.k === 'mile') ? 520 : 300);return () => clearTimeout(t);}, [n]);
  useEffect(() => {if (end.current) end.current.scrollIntoView({ behavior: 'smooth', block: 'end' });}, [n]);
  const shown = flat.slice(0, n);
  const KC = { mile: '#f2c14e', big: '#ff9f43', down: '#ff7a6e', up: '#7fd18a', inj: '#ff7a6e', note: '#cfe3d6', sum: '#8fa596' };
  const KI = { mile: '★', big: '🏆', down: '▼', up: '▲', inj: '✚', note: '·', sum: '' };
  const groups = [];shown.forEach((x) => {if (x.h) groups.push({ m: ms[x.mi].m, items: [] });else if (!x.pause) groups[groups.length - 1].items.push(x.it);});
  const pz = !done && flat[n] && flat[n].pause;if (pz) {if (pz.type === 'post') return /*#__PURE__*/React.createElement(Post, { key: 'pz' + n, e: pz, g: g, onClutch: (v) => onClutch && onClutch(pz.id, v), onDone: () => setN((x) => x + 1) });const d = pz.data || {};if (d.allstar && d.picked != null) return /*#__PURE__*/React.createElement(EventCard, { key: 'pr' + n, e: { ...pz, type: 'notice', text: d.res[d.picked], mo: null }, onChoose: () => setN((x) => x + 1) });return /*#__PURE__*/React.createElement(EventCard, { key: 'pz' + n, e: pz, onChoose: (i) => {if (d.allstar && onPick) onPick(pz.id, i);else setN((x) => x + 1);} });}
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("div", { className: "text-[13px] text-mute" }, e.data.label, " \xB7 ", e.data.team), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[30px] leading-tight" }, e.title),
  !done && /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-stitch live mt-1" }, "\u25CF \uC2DC\uC98C \uC9C4\uD589 \uC911"), /*#__PURE__*/
  React.createElement(StatBoard, { ms: ms, groups: groups }), /*#__PURE__*/
  React.createElement("div", { className: "mt-3 space-y-3" }, groups.map((g, gi) => /*#__PURE__*/React.createElement("div", { key: gi, className: "rise" }, /*#__PURE__*/
  React.createElement("div", { className: "font-head text-[22px] text-chalk" }, g.m, "\uC6D4"), /*#__PURE__*/
  React.createElement("div", { className: "mt-1 space-y-1.5 border-l-2 border-line pl-3" }, g.items.map((it, ii) => /*#__PURE__*/React.createElement("div", { key: ii, className: `rise text-[15px] ${it.k === 'big' || it.k === 'mile' ? 'font-bold' : ''} ${it.k === 'sum' ? 'text-[13px]' : ''}`, style: { color: KC[it.k] } }, KI[it.k] && /*#__PURE__*/React.createElement("span", { className: "mr-1.5" }, KI[it.k]), it.t)), (gi < groups.length - 1 || done) && ms.find((x) => x.m === g.m).cum && /*#__PURE__*/React.createElement("div", { className: "font-num text-[13px] text-mute pt-0.5" }, "\uB204\uC801 ", ms.find((x) => x.m === g.m).cum, ms.find((x) => x.m === g.m).cum2 && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("br", null), "\uB204\uC801 ", ms.find((x) => x.m === g.m).cum2)))))), /*#__PURE__*/
  React.createElement("div", { ref: end, className: "h-24" })
  ), done ? /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", onClick: onDone }, e.data.done || '다음')) : /*#__PURE__*/React.createElement("button", { onClick: () => {const i = flat.findIndex((x, j) => j >= n && x.pause && x.pause.data && x.pause.data.allstar && x.pause.data.picked == null);setN(i >= 0 ? i : flat.length);}, className: "skipbtn fixed right-4 z-40 h-12 px-5 rounded-full bg-chalk text-board font-bold shadow-xl" }, "\uAC74\uB108\uB6F0\uAE30 \u203A"));}

// ---------- 정규시즌 순위 ----------
function Standings({ e, onDone, g }) {
  const { rows, rank, team, stats: st, post } = e.data,T = TEAM[team],P = st.type === 'P',r = P ? null : rates(st);const [ok, gRef, gJump] = useScrollGate('st|' + e.id);
  const line = P ? [[`${st.W}-${st.L}`, '승-패'], [eraStr(st), 'ERA'], [ipStr(st.outs), '이닝'], [st.SO, '탈삼진'], ...(st.SV ? [[st.SV, '세이브']] : st.HLD ? [[st.HLD, '홀드']] : []), [st.war, 'WAR']] :
  [[f3(r.avg), '타율'], [st.HR, '홈런'], [st.RBI, '타점'], [f3(r.ops), 'OPS'], [st.SB, '도루'], [st.war, 'WAR']];
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("div", { className: "text-[13px] text-mute" }, "144\uACBD\uAE30 \uC885\uB8CC"), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[30px] leading-tight" }, e.title), /*#__PURE__*/
  React.createElement("section", { className: "card mt-3 overflow-hidden" }, /*#__PURE__*/React.createElement("table", { className: "w-full text-[14px]" }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", { className: "text-[12px] text-mute border-b border-line" }, /*#__PURE__*/React.createElement("th", { className: "py-2 w-10" }, "\uC21C\uC704"), /*#__PURE__*/React.createElement("th", { className: "text-left" }, "\uD300"), /*#__PURE__*/React.createElement("th", null, "\uC2B9"), /*#__PURE__*/React.createElement("th", null, "\uD328"), /*#__PURE__*/React.createElement("th", null, "\uBB34"), /*#__PURE__*/React.createElement("th", { className: "pr-3" }, "\uC2B9\uCC28"))), /*#__PURE__*/
  React.createElement("tbody", null, rows.map((x, i) => /*#__PURE__*/React.createElement("tr", { key: x.team, className: `border-b border-line/60 ${x.team === team ? 'myrow font-bold' : ''} ${i === 4 ? 'border-b-2 border-b-gold/60' : ''}` }, /*#__PURE__*/
  React.createElement("td", { className: "text-center py-2 font-num" }, i + 1), /*#__PURE__*/React.createElement("td", null, /*#__PURE__*/React.createElement("span", { className: "inline-block w-2.5 h-2.5 rounded-full mr-2 align-middle", style: { background: TEAM[x.team].c1 } }), TEAM[x.team].name), /*#__PURE__*/
  React.createElement("td", { className: "text-center font-num" }, x.W), /*#__PURE__*/React.createElement("td", { className: "text-center font-num" }, x.L), /*#__PURE__*/React.createElement("td", { className: "text-center font-num" }, x.T), /*#__PURE__*/React.createElement("td", { className: "text-center font-num pr-3" }, x.gb ? x.gb.toFixed(1) : '-'))))), /*#__PURE__*/
  React.createElement("div", { className: "px-3 py-2 text-[12px] text-mute" }, "\uAE08\uC0C9 \uC120 \uC704 5\uAC1C \uD300\uC774 \uAC00\uC744\uC57C\uAD6C\uC5D0 \uC9C4\uCD9C\uD55C\uB2E4")), /*#__PURE__*/
  React.createElement("section", { className: `card p-4 mt-3 rise ${post ? 'award-glow' : ''}` }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, T.name, " \xB7 \uC815\uADDC\uC2DC\uC98C ", rank, "\uC704"), /*#__PURE__*/
  React.createElement("h2", { className: "font-head text-[24px] mt-0.5", style: { color: post ? '#e9c25b' : undefined } }, rank === 1 ? '정규시즌 1위! 한국시리즈 직행' : rank <= 3 ? `${rank}위로 가을야구 진출` : rank <= 5 ? `${rank}위, 와일드카드 결정전으로` : '가을야구 진출 실패')), /*#__PURE__*/
  /*#__PURE__*/React.createElement("div", { ref: gRef }, React.createElement("section", { className: "card p-4 mt-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mb-2" }, g.p.name, " \uC815\uADDC\uC2DC\uC98C ", g.yd && g.yd.stats2 ? '투구 ' : '', "\uC131\uC801 \xB7 ", P ? `${st.G}경기` : `${st.G}경기 ${st.PA}타석`), /*#__PURE__*/
  React.createElement("div", { className: "grid grid-cols-3 gap-2" }, line.map(([v, k]) => /*#__PURE__*/React.createElement("div", { key: k, className: "rounded-xl bg-black/30 py-2 text-center" }, /*#__PURE__*/React.createElement("div", { className: "font-num text-[22px]" }, v), /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, k))))),
  g.yd && g.yd.stats2 && g.yd.stats2.AB > 0 && (() => {const s2 = g.yd.stats2,r2 = rates(s2);return /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mb-2" }, "\uD0C0\uACA9 \uC131\uC801 (\uD22C\uD0C0\uACB8\uC5C5) \xB7 ", s2.G, "\uACBD\uAE30 ", s2.PA, "\uD0C0\uC11D"), /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-3 gap-2" }, [[f3(r2.avg), '타율'], [s2.HR, '홈런'], [s2.RBI, '타점'], [f3(r2.ops), 'OPS'], [s2.SB, '도루'], [s2.war, 'WAR']].map(([v, k]) => /*#__PURE__*/React.createElement("div", { key: k, className: "rounded-xl bg-black/30 py-2 text-center" }, /*#__PURE__*/React.createElement("div", { className: "font-num text-[22px]" }, v), /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, k)))));})())
  ), /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement(GateJump, { ok: ok, onJump: gJump }), /*#__PURE__*/React.createElement("button", { className: "btn btn-p", disabled: !ok, onClick: () => {if (ok) onDone();} }, post ? '포스트시즌 시작' : '시즌 시상식으로')));}

// ---------- 시상식 ----------
function Ceremony({ e, onDone }) {
  const rows = e.data.rows;const [n, setN] = useState(0);
  useEffect(() => {if (n >= rows.length) return;const t = setTimeout(() => setN((x) => x + 1), rows[n] && rows[n].me ? 1100 : 450);return () => clearTimeout(t);}, [n]);
  const done = n >= rows.length;
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("div", { className: "text-[13px] text-mute" }, "11\uC6D4 \xB7 \uC2DC\uC98C \uC2DC\uC0C1\uC2DD"), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[30px] leading-tight" }, e.title), /*#__PURE__*/
  React.createElement("div", { className: "mt-3 space-y-2" }, rows.slice(0, n).map((r, i) => /*#__PURE__*/React.createElement("div", { key: i, className: `card px-4 py-3 rise flex items-center justify-between ${r.me ? 'award-glow' : ''}` }, /*#__PURE__*/
  React.createElement("span", { className: `text-[14px] ${r.me ? 'text-gold font-bold' : 'text-mute'}` }, r.award), /*#__PURE__*/
  React.createElement("span", { className: `text-[15px] ${r.me ? 'font-bold text-gold' : ''}` }, r.name, " ", /*#__PURE__*/React.createElement("span", { className: "text-[12px] text-mute" }, TEAM[r.team].name))))),
  done && /*#__PURE__*/React.createElement("p", { className: "text-mute text-[14px] mt-3" }, e.data.mine ? '무대 위에서 이름이 불렸다.\n잊지 못할 밤이다.' : '객석에서 박수를 쳤다.\n내년엔 저 무대에 서고 싶다.')
  ), done ? /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", onClick: onDone }, "\uD655\uC778")) : /*#__PURE__*/React.createElement("button", { onClick: () => setN(rows.length), className: "skipbtn fixed right-4 z-40 h-12 px-5 rounded-full bg-chalk text-board font-bold shadow-xl" }, "\uAC74\uB108\uB6F0\uAE30 \u203A"));}

// ---------- SNS 피드 ----------
// 댓글은 4개만 보여주고, 그중 1~2개에 원댓글 내용에 맞는 답글을 단다
// [정규식, 칭찬댓글용 반말, 칭찬댓글용 존댓말, 비판댓글용 반말, 비판댓글용 존댓말]
const RE_RULES = [
[/박제/, ['나도 박제함ㅋㅋ', '캡처 완료'], ['기억해 두겠습니다'], ['캡처 박제 완료ㅋㅋ', '이건 평생 간다ㅋㅋ'], ['오래 회자되겠네요']],
[/배 아프|부들|떨고|긴장|경계/, ['ㅋㅋㅋ 라이벌 팬들 표정 궁금하다', '부들부들 ㅋㅋ 꿀잼'], ['라이벌 팬들 반응이 흥미롭네요'], [], []],
[/공약|말하는 대로|말한 대로|한다며|이러더니|말이 너무 앞|기억하는 사람|약속/, ['말한 대로 해내는 거 ㄹㅇ 멋있다', '이 인터뷰 박제해 둔다'], ['말과 결과가 일치하는 선수네요'], ['캡처 박제 완료ㅋㅋ', '말은 쉽지ㅋㅋ', '내년엔 말 말고 기록으로'], ['말보다 결과가 중요하죠']],
[/병살|장인|땅볼|패턴/, [], [], ['아씨 누구지?', '아니 이거 완전 그 선수잖아ㅋㅋ', '병살 얘기 하지 마라 트라우마 온다', '찬스 때마다 기도 메타 ㄹㅇ'], ['찬스에서 결과가 아쉬운 건 사실이네요']],
[/삼진|헛스윙|초구/, [], [], ['아씨 누구지?', '선구안 학원 등록 시급', 'ㄹㅇ 초구 참는 법부터 배우자'], ['볼카운트 싸움이 아쉬운 시즌이었습니다']],
[/불 지르|방화|볼넷|제구|화장실|블론|심장이 떨/, [], [], ['아씨 누구지?', '소방차 대기시켜라ㅋㅋ', '화장실 메이트 여기 있음', 'ㄹㅇ 9회 되면 손에 땀남'], ['제구만 잡히면 달라질 선수입니다']],
[/가성비|값 한|값은 하|값 톡톡|이득/, ['가성비 甲 ㅇㅈ', '이 연봉에 이 성적이면 혜자다'], ['몸값 이상을 해 주고 있습니다'], [], []],
[/먹튀|연봉|루팡|FA|계약/, ['FA 대박 각', '연봉 협상 테이블 볼만하겠다'], ['몸값이 더 오르겠네요'], ['연봉 얘기 나오면 할 말 없음ㅋㅋ', '계약서 다시 보고 싶다', '내년에 증명하면 됨 ㄱㄷ'], ['계약 첫해는 적응 기간이 필요합니다']],
[/2군|퓨처스|정신 좀/, [], [], ['2군 다녀와서 각성하는 경우 많음', 'ㄹㅇ 리셋 한 번 필요해 보임'], ['퓨처스에서 재정비하는 것도 방법입니다']],
[/부상|재활|아프지|아파|몸 |혹사|다치지/, ['몸 관리 잘하는 것도 실력임', '건강한 게 최고다 진짜'], ['건강하게 시즌을 치러서 다행입니다'], ['아프지만 마라 제발ㅠ', '몸이 먼저다 진짜'], ['부상 회복이 최우선입니다']],
[/병역|병무청|군면제|특례|군대|망언|청원|반납|선 넘|태극마크 달고 할/, ['이제 야구만 하면 된다ㅠㅠ', '특례 축하 22222'], ['병역 걱정 없이 뛰게 되어 다행입니다'], ['ㄹㅇ 이건 좀 아니었다', '인터뷰 연습 좀 하자ㅠ', '당분간 댓글창 닫아야 할 듯'], ['발언이 아쉬웠던 건 사실입니다']],
[/솔직하|속으로는/, ['ㅋㅋㅋ 솔직한 건 인정', '속마음은 다 똑같지 뭐'], ['솔직함도 매력이죠'], [], []],
[/교과서|트레이닝|모범 답안/, ['모범 답안 ㅇㅈ', '이래서 인성 갑 소리 듣지'], ['선수의 품격이 느껴지는 답변입니다'], ['ㅇㅈ 매번 듣던 멘트ㅋㅋ', '그래도 사고 치는 것보단 낫지', '기자들도 하품했을 듯ㅋㅋ'], ['무난한 답변이긴 했죠']],
[/너무 겸손|자신감 좀/, [], [], ['ㄹㅇ 좀 더 당당해도 됨', '겸손도 지나치면 독이다'], ['조금 더 자신감을 보여도 좋겠습니다']],
[/멘트는 좋은데|팬서비스만|실력으로도/, [], [], ['ㅇㅈ 결국 성적이 답임', '말보다 기록으로 ㄱㄱ'], ['결국 성적으로 증명해야겠죠']],
[/건방|입만|캡처해/, [], [], ['캡처 박제 완료ㅋㅋ', '말은 쉽지ㅋㅋ', '그래도 패기 하나는 인정'], ['말보다 결과로 보여주길 바랍니다']],
[/고마웠|고생 많|수고 많|감사드|감사합니다|고맙습니다|이제 못 본다|저물|기립박수|행복했/, ['나도 고마웠다ㅠㅠ', '이제 누구 보고 야구 보냐ㅠ'], ['저도 같은 마음입니다. 고생 많으셨습니다'], [], []],
[/혼자|소년가장|프런트|고군분투|전력 보강/, ['소년가장 ㅠㅠ 누가 좀 도와줘라', '프런트 보고 있냐'], ['구단의 전력 보강이 시급합니다'], ['프런트 보고 있냐'], ['구단의 전력 보강이 시급합니다']],
[/팬들만 신났|고맙다고 함/, [], [], ['라이벌 팬들 웃는 거 제일 열받음', '이건 진짜 뼈아프다ㅋㅋ'], ['라이벌 팬들 반응이 제일 아프네요']],
[/어디 갔|실종|예전 같지/, [], [], ['겨울에 찾아와라 제발', 'ㄹㅇ 작년이 그립다'], ['원인 분석이 꼭 필요해 보입니다']],
[/끝이다|플랜 B/, [], [], ['아직 끝 아님 진정해', '내년이 진짜 마지막 기회다'], ['구단도 고민이 깊겠네요']],
[/피로|출전 관리|관리만/, ['쉬엄쉬엄 해라 제발', '관리 잘해서 오래 보자'], ['체력 관리가 정말 중요하겠네요'], ['쉬엄쉬엄 해라 제발'], ['체력 관리가 정말 중요하겠네요']],
[/부담/, ['부담 따위 신경 안 쓰는 듯ㅋㅋ'], ['부담을 이겨내는 것도 실력이죠'], ['ㅇㅈ 부담 많이 될 듯ㅠ'], ['부담을 이겨내는 것도 실력이죠']],
[/겸손|인성|모범 ?답|동료/, ['인성 ㅇㅈ', '겸손한 게 제일 멋있다', '이래서 다들 좋아하지'], ['선수의 품격이 느껴집니다'], [], []],
[/팬서비스|팬 마음|낭만|사인/, ['팬서비스 장인 ㅇㅈ', '이런 선수 덕에 야구장 간다'], ['팬을 아끼는 마음이 느껴집니다'], [], []],
[/인터뷰|소감|멘트|입담|말 한마디|패기|마인드|표정/, ['인터뷰 클립 무한재생 중', '이 인터뷰로 팬 하나 늘었다', '말도 잘하네 ㄹㅇ'], ['인터뷰에서도 선수의 품격이 느껴집니다'], ['인터뷰는 인터뷰고 성적은 성적', '말보다 기록으로 ㄱㄱ'], ['결국 성적으로 증명해야겠죠']],
[/눈물|울었|펑펑/, ['나도 울었다ㅠㅠ', '눈물 버튼 누르지 마라'], ['보는 사람도 뭉클했습니다'], [], []],
[/나이는|녹슬|레전드|은퇴|에이징|베테랑/, ['레전드는 레전드ㅠ', '클래스는 영원하다'], ['베테랑의 품격이네요'], ['아직 은퇴 얘기는 이르지', '레전드한테 그러는 거 아니다'], ['베테랑은 몸 관리가 관건이죠']],
[/성장|어린|젊|아직 \d+|포텐|유망/, ['아직 보여줄 게 많음', '포텐 터지면 무섭다'], ['성장 속도가 정말 기대됩니다'], ['아직 어리다 기다려 보자'], ['성장할 시간은 충분합니다']],
[/새 팀|영입|이적/, ['새 유니폼도 잘 어울림', '프런트 일했다 ㄹㅇ'], ['새 팀에서도 잘 적응할 겁니다'], ['이적 첫해는 원래 적응기임'], ['새 팀 적응에 시간이 필요해 보입니다']],
[/빅리그|메이저/, ['빅리그 클래스 ㄷㄷ', '물 먹고 오니 다르다 ㄹㅇ'], ['빅리그 경험이 큰 자산이 될 겁니다'], [], []],
[/MVP|글러브|사이영|신인왕|축하/, ['축하축하 ㅠㅠ', 'ㅇㅈ 받을 만했다', '캡처 완료 박제각'], ['진심으로 축하합니다', '받을 자격이 충분했습니다'], [], []],
[/우승|반지|눈물/, ['우승 눈물 아직도 안 멈춤ㅠㅠ', '이 맛에 야구 본다'], ['정말 감동적인 시즌이었습니다'], ['가을 얘기는 하지 마라ㅠ'], ['큰 경기 경험이 쌓이면 나아질 겁니다']],
[/가을|포스트|탈락|끝나다니|정규시즌만/, [], [], ['가을만 되면 작아지는 거 실화냐', '내년 가을엔 다르겠지ㅠ'], ['큰 경기 경험이 쌓이면 나아질 겁니다']],
[/국대|태극|금메달|대표|한국 야구/, ['국뽕 차오른다ㅠ', '태극마크 잘 어울림 ㄹㅇ'], ['국가대표 활약도 기대하겠습니다'], [], []],
[/감독|기회|주전 줌|밀어/, ['감독 안목 ㅇㅈ', '기회 잡은 거 진짜 대단함'], ['기회를 잘 살렸습니다'], ['감독도 지분 있음 ㄹㅇ', '기회 줄 때 잡았어야 했는데ㅠ'], ['기용 방식도 돌아볼 필요가 있습니다']],
[/홈런|타율|OPS|출루율|타점|도루|3할|타석/, ['스탯 보고 눈 비볐다', 'ㅇㅈ 기록이 말해줌', '이게 사람이냐 22222'], ['기록이 모든 걸 말해주네요'], ['기록 보니까 할 말이 없다…', '타격감 빨리 찾자ㅠ'], ['타격 밸런스를 찾는 게 급해 보입니다']],
[/ERA|탈삼진|승 |에이스|세이브|홀드|뒷문|공 끝|마음 편|마운드|퇴근/, ['ㄹㅇ 등판하면 마음 편함', '에이스 대우 해줘라', '퇴근 준비 메타 ㅇㅈ'], ['안정감이 리그 최상급입니다'], ['ERA 보고 눈 감았다', '등판할 때마다 기도함'], ['투구 밸런스를 다시 잡아야겠네요']],
[/영구결번|보물|트레이드 금지|10년|미래|수확/, ['영결 예약 22222', '트레이드하면 프런트 찾아간다'], ['팀의 미래를 책임질 선수입니다'], [], []],
[/엄마/, ['ㅋㅋㅋ 우리 엄마도 팬 됨', '온 가족이 팬 되는 선수'], ['가족 팬이 많은 선수죠'], [], []],
[/마킹/, ['나도 마킹 바꿈ㅋㅋ', '유니폼 품절 각'], ['유니폼 판매량이 말해 주네요'], ['마킹 지우는 법 아는 사람'], ['팬들 마음도 이해가 됩니다']],
[/응원가|직관|시즌권|치킨|채널|리모컨|연차/, ['직관 메이트 구함', '나도 간다 직관', '이 맛에 직관 감'], ['직관 갈 맛 나는 선수죠'], ['ㅋㅋㅋ 리모컨 무사하냐', '응원가 부를 맛이 안 남ㅠ'], ['팬들 마음도 이해가 됩니다']],
[/친정|고향|복귀|금의환향|돌아/, ['이게 낭만이지ㅠㅠ', '눈물 버튼 누르지 마라'], ['낭만이 있는 복귀네요'], ['돌아온 건 좋은데 성적이…'], ['복귀 시즌이라 적응이 필요합니다']],
[/최대어|스카우트|프로 가면|고교|프로는/, ['드래프트 상위픽 가자', '프로 가서도 이대로만'], ['프로에서의 활약이 기대됩니다'], ['아직 고등학생이다 살살 해라', '프로는 가 봐야 앎'], ['아직 성장할 시간이 충분합니다']],
[/나이는|녹슬|레전드|은퇴|에이징|베테랑/, ['레전드는 레전드ㅠ', '클래스는 영원하다'], ['베테랑의 품격이네요'], ['아직 은퇴 얘기는 이르지', '레전드한테 그러는 거 아니다'], ['베테랑은 몸 관리가 관건이죠']],
[/하위권|저평가|팀은|팀만/, ['팀만 잘했으면 MVP 각', 'ㄹㅇ 팀 성적이 아쉽다ㅠ'], ['팀 성적에 가려진 시즌이라 아쉽습니다'], ['팀 성적도 개인 성적도…ㅠ'], ['팀 전체의 반등이 필요합니다']],
[/직캠|클립|피지컬|조회수/, ['클립 저장 완료', '피지컬부터 남다름 ㄹㅇ'], ['영상만 봐도 클래스가 느껴집니다'], [], []],
[/멘탈/, ['멘탈 갑 ㅇㅈ', '강심장 그 자체'], ['강한 멘탈이 장점인 선수죠'], ['멘탈 관리가 먼저다', '표정 보면 다 보임ㅠ'], ['심리적인 부담이 커 보입니다']],
[/유니폼|#\d|\d+번|단다/, ['나도 유니폼 바로 삼', '등번호 간지 미쳤다'], ['등번호에 담긴 의미가 크네요'], ['나도 환불 각 보는 중ㅋㅋ', '마킹 지우는 법 아는 사람'], ['팬들 마음도 이해가 됩니다']],
[/악플/, ['악플러들 내년에 보자', '신경 쓰지 마 진짜'], ['응원하는 팬이 훨씬 많습니다'], [], []],
[/내년|반등|믿|응원|기죽지|젊다|성실|칼 갈|흔들리지|독하게|시간은 충분|기대합니다/, ['ㅇㅈ 내년엔 진짜 터진다', '믿음의 야구 간다'], ['내년에는 분명 반등할 겁니다'], ['ㅇㅈ 겨울에 칼 갈고 오자', '내년엔 다를 거임 믿는다'], ['저도 내년 반등을 기대합니다']],
[/경솔/, [], [], ['ㅇㅈ 말 한마디가 무섭다', '인터뷰 연습 좀 하자ㅠ'], ['발언에는 늘 신중해야죠']],
[/운도|운이|운 아니/, ['운도 실력 ㅇㅈ', '운이라기엔 너무 잘함'], ['운만으로는 설명이 안 되는 기록입니다'], ['운도 실력이지 뭐'], ['운도 실력의 일부죠']],
[/세리머니/, ['세리머니가 뭐 어때서ㅋㅋ', '세리머니 맛집 ㅇㅈ'], ['세리머니도 볼거리죠'], ['세리머니가 뭐 어때서ㅋㅋ'], ['세리머니도 볼거리죠']],
[/조용|태도|다른 팀/, ['그건 좀 ㅇㅈ'], ['일리 있는 지적입니다'], ['그건 좀 ㅇㅈ'], ['일리 있는 지적입니다']],

[/"|“/, ['인터뷰 클립 무한재생 중', '말 한마디에 팬 됨'], ['인터뷰 내용이 인상적이네요'], ['인터뷰는 인터뷰고 성적은 성적', '말보다 기록으로 ㄱㄱ'], ['결국 성적으로 증명해야겠죠']]];

const RE_FB = { g: ['ㅇㅈㅇㅈ', '22222', '이건 인정이지'], gf: ['공감합니다', '저도 같은 생각입니다'], b: ['ㄹㅇ 보는 내가 다 답답함', '내년엔 진짜 잘하자ㅠ', '그래도 응원은 한다'], bf: ['아쉬운 시즌이었던 건 사실입니다', '내년에는 달라지길 바랍니다'] };
function replyPool(c, formal) {const g = !!c.good;for (const [re, gc, gf, bc, bf] of RE_RULES) {if (!re.test(c.t)) continue;const P = g ? formal ? gf : gc : formal ? bf : bc;if (P && P.length) return P;}
  return g ? formal ? RE_FB.gf : RE_FB.g : formal ? RE_FB.bf : RE_FB.b;}
// ---- 커뮤니티 댓글: 표시 언어(LANG) 기준 '기본(base) + 최신 밈(trend)' 풀 ----
// 최신화할 때는 각 언어의 trend 배열만 바꾸면 된다. good=칭찬 · bad=비난 · badH=타자에게만 쓰는 비난
// 치환: {nm}=선수 이름 · {lo}=현재 리그의 하위 리그(2군/트리플A/니군…)



function commLo(g) {const ph = g && g.phase,lg = ph === 'mlb' || ph === 'milb' ? 'MLB' : ph === 'npb' ? 'NPB' : ph === 'cpbl' ? 'CPBL' : ph === 'kbo' ? 'KBO' : g && g.league || 'KBO';
  return { ko: { KBO: '2군', MLB: '트리플A', NPB: '니군', CPBL: '2군' }, en: { KBO: 'the Futures League', MLB: 'Triple-A', NPB: 'the farm', CPBL: 'the farm' }, ja: { KBO: '二軍', MLB: '3A', NPB: '二軍', CPBL: '二軍' }, zh: { KBO: '二軍', MLB: '3A', NPB: '二軍', CPBL: '二軍' }, es: { KBO: 'las menores', MLB: 'Triple-A', NPB: 'las menores', CPBL: 'las menores' } }[LANG][lg];}
function commPick(g, good, used) {const P = COMM_POOL[LANG] || COMM_POOL.ko,H = g && g.p && (g.p.type !== 'P' || g.p.two),k = good ? 'good' : 'bad',ML = LANG === 'en' && g && (g.phase === 'mlb' || g.phase === 'milb') && typeof M_POOL !== 'undefined';
  const L0 = [...(P.base[k] || []), ...(P.trend[k] || []), ...(ML ? M_POOL[k].map((t) => t.replace(/\{nm\}/g, g.p.name)) : []), ...(!good && H ? [...(P.base.badH || []), ...(P.trend.badH || [])] : [])],L1 = used ? L0.filter((t) => !used.has(t)) : L0,L = L1.length ? L1 : L0;if (!L.length) return null;
  const t0 = pick(L);if (used) used.add(t0);return t0.replace(/\{nm\}/g, g && g.p ? g.p.name : '').replace(/\{lo\}/g, commLo(g));}

function locComments(cs, g) {const used = new Set(),nm = g && g.p ? g.p.name : '';
  if (LANG === 'ko') return cs.map((c) => {if (!c) return c;
    if (COMM_EN_CH.has(c.ch)) {const M = COMM_POOL.ko.mlb,L0 = c.good ? M.good : M.bad,L1 = L0.filter((t) => !used.has(t)),L = L1.length ? L1 : L0,t = chance(.7) ? pick(L) : commPick(g, !!c.good, used) || pick(L);used.add(t);
      return Object.assign({}, c, { t: t.replace(/\{nm\}/g, nm).replace(/\{lo\}/g, commLo(g)), ch: pick(['해외야구 갤러리', 'MLB 커뮤니티', '유튜브 댓글']), u: chUser('fm'), re: null });}
    if (!chance(.3)) return c;const t = commPick(g, !!c.good, used);return t ? Object.assign({}, c, { t, re: null }) : c;});
  const CH = COMM_CH[LANG] || COMM_CH.en,U = COMM_U[LANG] || COMM_U.en;
  return cs.filter(Boolean).map((c) => {const t = commPick(g, !!c.good, used);if (!t) return c;return Object.assign({}, c, { t, ch: pick(CH), u: '@' + pick(U) + ri(1, 99), re: null, loc: 1 });});}
function slimFeed(cs) {if (cs.length <= 4 && cs.some((c) => c.re)) return cs;let L = cs.slice(0, 4);
  const g = cs.find((c) => c.good),b = cs.find((c) => !c.good);if (L.every((c) => c.good) && b) L[3] = b;else if (L.every((c) => !c.good) && g) L[3] = g;
  const rev = {};Object.keys(CHN).forEach((k) => rev[CHN[k]] = k);const idx = shuffle(L.map((_, i) => i)).slice(0, chance(.5) ? 1 : 2);
  return L.map((c, i) => {if (!idx.includes(i)) return c;const k = rev[c.ch] || 'fm';
    const fm = k === 'town' || k === 'news',P0 = replyPool(c, fm),P1 = P0.filter((t) => !c.t.includes(t.replace(/[ㅋㅠ?!.~]/g, '').slice(0, 4))),P = P1.length ? P1 : P0,us = new Set([c.u]);const re = shuffle(P).slice(0, chance(.3) ? 2 : 1).map((t) => {let u = chUser(k);for (let z = 0; z < 5 && us.has(u); z++) u = chUser(k);us.add(u);return { u, t, like: ri(1, Math.max(3, Math.round((c.like || 50) * .4))) };});return Object.assign({}, c, { re });});}
function SnsFeed({ e, g, onDone }) {
  const { d, before, after } = e.data;const [cs] = useState(() => locComments(slimFeed(e.data.cs || []), g));const [n, setN] = useState(0);
  useEffect(() => {if (n >= cs.length) return;const t = setTimeout(() => setN((x) => x + 1), n === 0 ? 400 : 750);return () => clearTimeout(t);}, [n]);
  const done = n >= cs.length;
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[30px] leading-tight" }, e.title),
  e.data.quote && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, e.speaker, " \xB7 ", e.data.qtitle), /*#__PURE__*/React.createElement("p", { className: "text-[17px] mt-1 font-bold" }, "\"", e.data.quote, "\"")), /*#__PURE__*/
  React.createElement("div", { className: "mt-3 space-y-2.5" }, cs.slice(0, n).map((c, i) => /*#__PURE__*/React.createElement("div", { key: i, className: "card p-3.5 rise flex gap-3" }, /*#__PURE__*/
  React.createElement("div", { className: "w-9 h-9 rounded-full shrink-0 grid place-items-center text-[13px] font-bold", style: { background: c.good ? '#2d7d5a' : '#7a3a3a' } }, c.u.slice(1, 2)), /*#__PURE__*/
  React.createElement("div", { className: "min-w-0 flex-1" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, c.ch && /*#__PURE__*/React.createElement("span", { className: "font-bold mr-1.5", style: { color: CHN_C[c.ch] || '#cfd8d2' } }, "[", c.ch, "]"), /*#__PURE__*/React.createElement("span", { translate: c.loc ? 'no' : undefined }, c.u)), /*#__PURE__*/React.createElement("p", { className: "text-[15px] mt-0.5", translate: c.loc ? 'no' : undefined }, c.t), /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute mt-1" }, "\uC88B\uC544\uC694 ", c.like, c.re && c.re.length ? ` · 답글 ${c.re.length}` : ''),
  c.re && c.re.map((r, j) => /*#__PURE__*/React.createElement("div", { key: j, className: "mt-2 pl-3 border-l-2 border-line" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, "\u21B3 ", r.u), /*#__PURE__*/React.createElement("p", { className: "text-[14px] mt-0.5" }, r.t), /*#__PURE__*/React.createElement("div", { className: "text-[11px] text-mute" }, "\uC88B\uC544\uC694 ", r.like)))))),
  !done && /*#__PURE__*/React.createElement("div", { className: "text-center text-mute text-[14px] py-2" }, "\uB313\uAE00 \uBD88\uB7EC\uC624\uB294 \uC911\u2026")),
  done && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4 pop flex items-center justify-between" }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, e.data.quote ? '클러치' : '사기'), /*#__PURE__*/React.createElement("div", { className: "font-num text-[26px]" }, before, " \u2192 ", after)), /*#__PURE__*/
  React.createElement("div", { className: "font-num text-[28px]", style: { color: d > 0 ? '#7fd18a' : d < 0 ? '#ff7a6e' : '#8fa596' } }, d > 0 ? `▲ +${d}` : d < 0 ? `▼ ${d}` : '±0')),
  done && /*#__PURE__*/React.createElement(MoLine, { mo: e.mo }),
  done && e.data.fx && e.data.fx.length > 0 && /*#__PURE__*/React.createElement("div", { className: "flex flex-wrap gap-2 mt-2" }, e.data.fx.map((t) => /*#__PURE__*/React.createElement("span", { key: t, className: "badge !text-[13px]" }, t))),
  done && !e.data.quote && /*#__PURE__*/React.createElement("p", { className: "text-mute text-[14px] mt-2" }, e.data.perf === -1 ? '칭찬도 욕도 없다.\n관심 밖이라는 게 제일 아프다.' : d > 0 ? '칭찬 댓글에 어깨가 으쓱해졌다.' : d < 0 ? '악플 몇 줄이 밤새 머릿속을 맴돌았다.' : '좋은 말도, 나쁜 말도 있었다.\n그냥 그런 밤.')
  ), done ? /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", onClick: onDone }, e.data.quote ? '확인' : '휴대폰을 내려놓는다')) : /*#__PURE__*/React.createElement("button", { onClick: () => setN(cs.length), className: "skipbtn fixed right-4 z-40 h-12 px-5 rounded-full bg-chalk text-board font-bold shadow-xl" }, "\uC804\uBD80 \uBCF4\uAE30 \u203A"));}

// ---------- 등번호 ----------
function NumberPick({ e, onPick }) {
  const { team, league } = e.data,all = (league === 'kbo' || e.data.mlbLock) && !e.data.noLock ? lockedNumbers(team) : [];const [v, setV] = useState(e.data.preset || null),[unl, setUnl] = useState(false);const locks = unl ? [] : all;const T = TEAM[team];const hall = loadHall().retired[team] || [];
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("div", { className: "keep-dark rounded-2xl p-5 border border-line", style: { background: `linear-gradient(150deg,${T.c1},#10201a 70%)` } }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] opacity-80" }, e.speaker), /*#__PURE__*/React.createElement("h2", { className: "font-head text-[28px] leading-tight" }, e.title), /*#__PURE__*/React.createElement("p", { className: "mt-1 text-[15px] opacity-90" }, /*#__PURE__*/React.createElement(Lines, { t: e.text })),
  (league === 'kbo' || e.data.mlbLock) && !e.data.noLock && /*#__PURE__*/React.createElement("div", { className: "mt-3 flex flex-wrap gap-2 text-[13px]" }, locks.length ? locks.map((x) => {const h = hall.find((y) => y.no === x);return /*#__PURE__*/React.createElement("span", { key: x, className: "flex items-center gap-1 rounded-full bg-black/40 px-2.5 py-1" }, /*#__PURE__*/React.createElement(Lock, { s: 11 }), x, h ? ` · ${h.name}` : '');}) : /*#__PURE__*/React.createElement("span", { className: "opacity-80" }, "\uC774 \uAD6C\uB2E8\uC740 \uC601\uAD6C\uACB0\uBC88\uC774 \uC5C6\uB2E4. 1~99\uBC88 \uBAA8\uB450 \uC120\uD0DD \uAC00\uB2A5."))),
  all.length > 0 && /*#__PURE__*/React.createElement("div", { className: "mt-3 flex items-center justify-between gap-2" }, /*#__PURE__*/React.createElement("span", { className: "text-[12px] text-mute" }, unl ? '영구결번 번호도 고를 수 있다.' : '원하면 영구결번 번호도 달 수 있다.'), /*#__PURE__*/React.createElement("button", { onClick: () => {if (unl && all.includes(v)) setV(null);setUnl(!unl);}, className: `shrink-0 h-8 px-3 rounded-full border font-bold text-[12px] inline-flex items-center gap-1 ${unl ? 'border-gold text-gold bg-gold/10' : 'border-line text-chalk bg-black/30'}` }, /*#__PURE__*/React.createElement(Lock, { s: 11 }), unl ? '영구결번 다시 잠그기' : '영구결번 잠금 해제')), /*#__PURE__*/
  React.createElement("div", { className: "mt-3" }, /*#__PURE__*/React.createElement(NumberGrid, { value: v, onChange: setV, locks: locks }))
  ), /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", disabled: !v, onClick: () => onPick(v) }, v ? `등번호 ${v}번으로 결정` : '등번호를 골라 주세요')));}

// ---------- 기록 표시 ----------
// 은퇴 화면 통산 기록: 해외 리그에서 뛰었다면 프로 통산 / KBO / NPB / MLB 통산을 탭으로 골라 본다
function CareerTotalsTabs({ E, type }) {const has = (x) => x && x.G > 0;const T = [['all', '프로 통산', E.ALL], ['kbo', 'KBO 통산', E.K], ['npb', 'NPB 통산', E.N], ['mlb', 'MLB 통산', E.M]].filter(([k,, s]) => k === 'all' || has(s));
  const [tab, setTab] = useState('all');const cur = T.find((x) => x[0] === tab) || T[0];
  return /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, T.length > 2 && /*#__PURE__*/React.createElement("div", { className: "grid gap-1 mb-3", style: { gridTemplateColumns: `repeat(${T.length},minmax(0,1fr))` } }, T.map(([k, l]) => /*#__PURE__*/React.createElement("button", { key: k, onClick: () => setTab(k), className: `h-10 rounded-lg text-[13px] font-bold ${cur[0] === k ? 'bg-chalk text-board' : 'border border-line text-mute'}` }, l))), /*#__PURE__*/
  React.createElement(StatGrid, { s: cur[2], type: type, label: cur[1] }));}
function StatGrid({ s, type, label }) {
  if (!s) return /*#__PURE__*/React.createElement("p", { className: "text-mute" }, "\uAE30\uB85D \uC5C6\uC74C");
  const items = type === 'H' ? (() => {const r = rates(s);return [['타율', f3(r.avg), 1], ['출루율', f3(r.obp), 1], ['장타율', f3(r.slg), 1], ['OPS', f3(r.ops), 1], ['경기', s.G], ['타석', s.PA], ['안타', s.H], ['2루타', s.D], ['홈런', s.HR], ['타점', s.RBI], ['도루', s.SB], ['볼넷', s.BB], ['삼진', s.SO], ['3루타', s.T], ['타수', s.AB], ['WAR', s.war]];})() :
  [['승', s.W, 1], ['패', s.L, 1], ['세이브', s.SV, 1], ['홀드', s.HLD, 1], ['ERA', eraStr(s)], ['경기', s.G], ['선발', s.GS], ['이닝', ipStr(s.outs)], ['탈삼진', s.SO], ['볼넷', s.BB], ['WHIP', whipStr(s)], ['K/9', s.outs ? (s.SO * 27 / s.outs).toFixed(1) : '-'], ['피안타', s.HA == null ? '-' : s.HA], ['자책점', s.ER], ['승률', s.W + s.L ? f3(s.W / (s.W + s.L)) : '-'], ['QS', s.QS == null ? '-' : s.QS], ['완투', s.CG == null ? '-' : s.CG], ['병살 유도', s.DP == null ? '-' : s.DP], ['WAR', s.war]];
  return /*#__PURE__*/React.createElement("div", null, label && /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mb-2" }, label), /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-4 gap-1.5" }, items.map(([k, v, hi]) => /*#__PURE__*/React.createElement("div", { key: k, className: `scorecell ${hi ? 'hi' : ''}` }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, k), /*#__PURE__*/React.createElement("div", { className: "font-num text-[21px] leading-tight" }, v)))));}
const whipStr = (s) => s.outs && s.HA != null ? ((s.HA + s.BB) * 3 / s.outs).toFixed(2) : '-';
function Deltas({ before, p }) {return /*#__PURE__*/React.createElement(CatList, { type: p.type, r: p.r, before: before, cols: 3, item: (k) => {const d = p.r[k] - before[k];return /*#__PURE__*/React.createElement("div", { key: k, className: "scorecell" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute whitespace-nowrap tracking-tighter" }, LABEL[k]), /*#__PURE__*/React.createElement("div", { className: "font-num text-[20px]" }, p.r[k], " ", /*#__PURE__*/React.createElement("span", { className: "text-[14px]", style: { color: d > 0 ? '#7fd18a' : d < 0 ? '#ff7a6e' : '#8fa596' } }, d > 0 ? `+${d}` : d < 0 ? d : '±0')));} });}

// ---------- 연말 결산 ----------
function Report({ g, onNext }) {
  const y = g.yd,p = g.p;const lvName = y.level ? LV[y.level].name : '';const [ok, gRef, gJump] = useScrollGate('rep|' + y.year + '|' + g.cid);
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("div", { className: "text-[13px] text-mute" }, y.team, " \xB7 ", y.label), /*#__PURE__*/React.createElement("h1", { className: "font-head text-[32px] leading-tight" }, y.year, " \uC5F0\uB9D0 \uACB0\uC0B0 \uB9AC\uD3EC\uD2B8"),
  y.tourneys && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold mb-2" }, "\uC804\uAD6D\uB300\uD68C \uACB0\uACFC"), /*#__PURE__*/React.createElement("ul", { className: "space-y-1.5" }, y.tourneys.map((t) => /*#__PURE__*/React.createElement("li", { key: t.name, className: "flex items-center gap-2 text-[15px]" }, /*#__PURE__*/React.createElement("span", { className: "text-mute w-9 shrink-0 text-[13px]" }, t.month), /*#__PURE__*/React.createElement("span", { className: "flex-1" }, t.name), /*#__PURE__*/React.createElement("span", { className: `font-bold ${t.result === '우승' ? 'text-gold' : ''}` }, t.ban ? '출전 정지' : t.result))))),
  typeof y.morale === 'number' && /*#__PURE__*/React.createElement(MoraleBar, { m: y.morale, title: "\uC774\uBC88 \uC2DC\uC98C \uC0AC\uAE30", hint: y.morale < 4 ? '사기가 떨어진 채 시즌을 치러 능력치만큼의 성적이 나오지 않았다.' : y.morale >= 6.5 ? '자신감 넘치는 시즌이었다.' : '평소 컨디션으로 시즌을 치렀다.' }),
  y.notes.length > 0 && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold mb-2" }, "\uC2DC\uC98C \uD0C0\uC784\uB77C\uC778"), /*#__PURE__*/React.createElement("ul", { className: "space-y-1.5 text-[15px]" }, y.notes.map((t, i) => /*#__PURE__*/React.createElement("li", { key: i }, t)))),
  y.stats && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement(StatGrid, { s: y.stats, type: y.stats.type, label: `${lvName} 시즌 ${y.stats2 ? '투구' : '주요'} 기록${y.level === 'kbo' ? ' (최대 144경기)' : ''}` }), y.stats.type === 'P' && /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mt-2" }, "\uBCF4\uC9C1: ", posLabel(p), " \xB7 WAR ", y.stats.war)),
  y.stats2 && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement(StatGrid, { s: y.stats2, type: "H", label: `${lvName} 시즌 타격 기록 (투타겸업)` })), /*#__PURE__*/
  React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("div", { className: "flex justify-between items-baseline mb-2" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, "\uB2A5\uB825\uCE58 \uBCC0\uD654"), /*#__PURE__*/React.createElement("span", { className: "text-[14px]" }, "OVR ", /*#__PURE__*/React.createElement("b", { className: "font-num text-[20px]" }, ovr({ ...p, r: y.before }), " \u2192 ", ovr(p)))), /*#__PURE__*/React.createElement(Deltas, { before: y.before, p: p }), y.before2 && p.two && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", { className: "flex justify-between items-baseline mt-4 mb-2" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, "\uD0C0\uC790 \uB2A5\uB825\uCE58 \uBCC0\uD654"), /*#__PURE__*/React.createElement("span", { className: "text-[14px]" }, "OVR ", /*#__PURE__*/React.createElement("b", { className: "font-num text-[20px]" }, ovr({ ...hView(p), r: y.before2 }), " \u2192 ", ovr(hView(p))))), /*#__PURE__*/React.createElement(Deltas, { before: y.before2, p: hView(p) }))),
  y.awards.length > 0 && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4 award-glow" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold mb-2" }, "12\uC6D4 \uC2DC\uC0C1\uC2DD \xB7 \uC218\uC0C1"), /*#__PURE__*/React.createElement("div", { className: "flex flex-wrap gap-2" }, y.awards.map((a, i) => /*#__PURE__*/React.createElement("span", { key: i, className: "badge" }, a.name)))),
  isPro(y.level) && (() => {const so = g.salOffer && g.salOffer.y === y.year ? g.salOffer : null,ns = so ? so.offer : g.salary;return /*#__PURE__*/React.createElement("section", { ref: gRef, className: "card p-4 mt-4 flex items-center justify-between" }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, so ? '구단 제시 연봉 · 스토브리그에서 협상' : '연봉 변화'), /*#__PURE__*/React.createElement("div", { className: "font-num text-[20px]" }, won(y.salBefore), " \u2192 ", won(ns))), /*#__PURE__*/React.createElement("div", { className: "font-num text-[20px]", style: { color: ns >= y.salBefore ? '#7fd18a' : '#ff7a6e' } }, ns >= y.salBefore ? '▲' : '▼', " ", y.salBefore ? Math.round((ns / y.salBefore - 1) * 100) : 0, "%"));})(),
  !isPro(y.level) && /*#__PURE__*/React.createElement("div", { ref: gRef, "aria-hidden": "true" })
  ), /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement(GateJump, { ok: ok, onJump: gJump }), /*#__PURE__*/React.createElement("button", { className: "btn btn-p", disabled: !ok, onClick: () => {if (ok) onNext();} }, levelKey(g) ? '비시즌 캠프로' : '다음')));}

// ---------- 캠프 ----------
// 비시즌 휴식 선택지 (프로만): 사기 = 컨디션
function RestOpt({ g, onPick }) {if (!isPro(g.phase)) return null;const st = g.flags && g.flags.campStreak || 0,old = g.age >= 30;
  return /*#__PURE__*/React.createElement("div", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("div", { className: "flex items-center justify-between gap-2" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, "\uB610\uB294, \uC774\uBC88 \uACA8\uC6B8\uC740 \uC270\uB2E4"), st >= 2 && /*#__PURE__*/React.createElement("span", { className: "text-[12px] font-bold px-2 py-0.5 rounded-full", style: { background: '#ff7a6e', color: '#10201a' } }, st, "\uB144 \uC5F0\uC18D \uD6C8\uB828 \uC911")), /*#__PURE__*/
  React.createElement("p", { className: "text-[13px] text-mute mt-1" }, "\uD6C8\uB828\uC744 \uD558\uBA74 \uB2A5\uB825\uCE58\uAC00 \uC624\uB974\uC9C0\uB9CC \uC0AC\uAE30(\uCEE8\uB514\uC158)\uAC00 \uC870\uAE08\uC529 \uAE4E\uC774\uACE0, \uC26C\uC9C0 \uC54A\uACE0 \uC774\uC5B4\uAC08\uC218\uB85D \uB354 \uD06C\uAC8C \uAE4E\uC778\uB2E4. \uC0AC\uAE30\uAC00 \uB0AE\uC73C\uBA74 \uBD80\uC0C1\uACFC \uC62C\uC2A4\uD0C0 \uD53C\uB85C \uC704\uD5D8\uC774 \uCEE4\uC9C4\uB2E4."), /*#__PURE__*/
  React.createElement("button", { onClick: () => onPick('rest'), className: "choice mt-3" }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[16px]" }, "\uD83D\uDECC \uD734\uC2DD \xB7 \uBAB8\uACFC \uB9C8\uC74C \uC7AC\uC815\uBE44"), /*#__PURE__*/React.createElement("div", { className: "text-[14px] text-mute mt-0.5" }, "\uB2A5\uB825\uCE58 \uC131\uC7A5 \uC5C6\uC74C \xB7 \uC0AC\uAE30 \uD68C\uBCF5 \xB7 \uB2E4\uC74C \uC2DC\uC98C \uBD80\uC0C1 \uC704\uD5D8 \uAC10\uC18C", old ? ' · 노쇠화 완화' : '')));}
function Camp({ g, onPick }) {
  if (g.p.two) return /*#__PURE__*/React.createElement(CampTwo, { g: g, onPick: onPick });
  const [sel, setSel] = useState([]);const p = g.p,keys = keysOf(p),{ rec } = campInfo(g);
  const tog = (k) => setSel((x) => {const c = x.filter((y) => y === k).length;return c === 2 ? [] : c === 1 ? [k, k] : x.length >= 2 ? [x[1], k] : [...x, k];}); // 같은 스탯을 한 번 더 누르면 두 개 모두 몰아주기
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[32px] leading-tight" }, "\uBE44\uC2DC\uC98C \uC9D1\uC911 \uD6C8\uB828 \uCEA0\uD504"), /*#__PURE__*/
  React.createElement("p", { className: "text-mute mt-1" }, "\uC774\uBC88 \uACA8\uC6B8 \uB540\uC744 \uC3DF\uC744 \uC138\uBD80 \uC2A4\uD0EF \uB450 \uAC1C\uB97C \uACE0\uB978\uB2E4.", '\n', "\uAC19\uC740 \uB300\uBD84\uB958\uC758 \uB098\uBA38\uC9C0 \uC2A4\uD0EF\uB3C4 \uC870\uAE08\uC529 \uD568\uAED8 \uC624\uB978\uB2E4."), /*#__PURE__*/
  React.createElement("p", { className: "text-mute text-[14px] mt-1" }, "\uAC19\uC740 \uC2A4\uD0EF\uC744 \uD55C \uBC88 \uB354 \uB204\uB974\uBA74 \uB450 \uAC1C\uB97C \uBAA8\uB450 \uD55C \uACF3\uC5D0 \uBAB0\uC544\uC900\uB2E4."), /*#__PURE__*/
  React.createElement("div", { className: "card p-4 mt-4 flex items-center gap-3" }, /*#__PURE__*/React.createElement("div", { className: "w-10 h-10 rounded-full grid place-items-center text-[12px] font-bold shrink-0", style: { background: WHO.coach[1] } }, "\uCF54\uCE58"), /*#__PURE__*/React.createElement("p", { className: "text-[15px]" }, "\"\uB0B4\uAC00 \uBCF4\uAE30\uC5D4 ", /*#__PURE__*/React.createElement("b", { className: "text-gold" }, LABEL[rec]), jo(LABEL[rec], '이', '가').slice(-1) + ' 제일 급해.\n선택은 네 몫이다."')), /*#__PURE__*/
  React.createElement("div", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement(CatList, { type: p.type, r: p.r, open: "all", cols: 3, item: (k) => {const on = sel.includes(k),cp = k === rec;return /*#__PURE__*/React.createElement("button", { key: k, onClick: () => tog(k), className: `choice !p-3 relative ${on ? 'on' : ''}`, style: cp && !on ? { borderColor: '#e9c25b' } : undefined },
      cp && /*#__PURE__*/React.createElement("span", { className: "absolute -top-2 right-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full", style: { background: '#e9c25b', color: '#10201a' } }, "\uCF54\uCE58 \uCD94\uCC9C"), sel.filter((y) => y === k).length === 2 && /*#__PURE__*/React.createElement("span", { className: "absolute -top-2 left-1 text-[11px] font-bold px-1.5 py-0.5 rounded-full font-num", style: { background: '#7fd18a', color: '#10201a' } }, "\xD72"), /*#__PURE__*/
      React.createElement("div", { className: `font-bold text-[13px] leading-tight whitespace-nowrap tracking-tighter ${cp ? 'text-gold' : ''}` }, LABEL[k]), /*#__PURE__*/React.createElement("div", { className: "font-num text-[22px] leading-tight mt-0.5" }, p.r[k]), /*#__PURE__*/
      React.createElement("div", { className: "h-1.5 rounded bg-black/40 mt-1.5" }, /*#__PURE__*/React.createElement("div", { className: "h-full rounded", style: { width: `${p.r[k]}%`, background: gradeColor(p.r[k]) } })));} })), /*#__PURE__*/
  React.createElement(RestOpt, { g: g, onPick: onPick })), /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", disabled: sel.length < 2, onClick: () => onPick(sel.join('+')) }, sel.length === 2 ? sel[0] === sel[1] ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("span", null, LABEL[sel[0]]), /*#__PURE__*/React.createElement("span", null, " \uC9D1\uC911 \uD6C8\uB828 \uC2DC\uC791")) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("span", null, LABEL[sel[0]]), /*#__PURE__*/React.createElement("span", null, " + "), /*#__PURE__*/React.createElement("span", null, LABEL[sel[1]]), /*#__PURE__*/React.createElement("span", null, " \uD6C8\uB828 \uC2DC\uC791")) : `훈련 파트를 ${2 - sel.length}개 더 골라 주세요`)));}
function CampTwo({ g, onPick }) {
  const p = g.p,hv = hView(p),{ rec } = campInfo(g),hrec0 = campInfoH(clone(g)).rec,hrec = hrec0 === 'clutch' ? 'pow' : hrec0;
  const [sel, setSel] = useState([]);const id = (s, k) => s + ':' + k;
  const tog = (v) => setSel((x) => x.includes(v) ? x.filter((y) => y !== v) : x.length >= 2 ? [x[1], v] : [...x, v]);
  const Grid = ({ side, keys, r, cp }) => /*#__PURE__*/React.createElement("div", { className: "card p-3 mt-2" }, /*#__PURE__*/React.createElement(CatList, { type: side === 'p' ? 'P' : 'H', r: r, open: "all", cols: 3, item: (k) => {if (!keys.includes(k)) return /*#__PURE__*/React.createElement("div", { key: k, className: "choice !p-3 opacity-40" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] font-bold" }, LABEL[k]), /*#__PURE__*/React.createElement("div", { className: "font-num text-[22px]" }, r[k]));const v = id(side, k),on = sel.includes(v),c = k === cp;return /*#__PURE__*/React.createElement("button", { key: k, onClick: () => tog(v), className: `choice !p-4 relative ${on ? 'on' : ''}`, style: c && !on ? { borderColor: '#e9c25b' } : undefined }, c && /*#__PURE__*/React.createElement("span", { className: "absolute -top-2 right-2 text-[11px] font-bold px-2 py-0.5 rounded-full", style: { background: '#e9c25b', color: '#10201a' } }, "\uCF54\uCE58 \uCD94\uCC9C"), /*#__PURE__*/React.createElement("div", { className: `font-bold text-[13px] leading-tight whitespace-nowrap tracking-tighter ${c ? 'text-gold' : ''}` }, LABEL[k]), /*#__PURE__*/React.createElement("div", { className: "font-num text-[22px]" }, r[k]));} }));
  const P = sel.filter((v) => v[0] === 'p').map((v) => v.slice(2)),H = sel.filter((v) => v[0] === 'h').map((v) => v.slice(2)),split = P.length && H.length;
  const nm = (v) => (v[0] === 'p' ? '투수 ' : '타자 ') + LABEL[v.slice(2)];
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[32px] leading-tight" }, "\uBE44\uC2DC\uC98C \uC9D1\uC911 \uD6C8\uB828 \uCEA0\uD504"), /*#__PURE__*/
  React.createElement("p", { className: "text-mute mt-1" }, "\uD22C\uC218\xB7\uD0C0\uC790 \uAD6C\uBD84 \uC5C6\uC774 \uB450 \uD30C\uD2B8\uB97C \uACE0\uB978\uB2E4.", '\n', "\uAE08\uC0C9 \uD14C\uB450\uB9AC\uB294 \uC804\uB2F4 \uCF54\uCE58\uC758 \uCD94\uCC9C \uD30C\uD2B8\uB2E4."), /*#__PURE__*/
  React.createElement("h3", { className: "font-bold mt-4" }, "\uD22C\uC218 \uD30C\uD2B8"), /*#__PURE__*/React.createElement(Grid, { side: "p", keys: keysOf(p), r: p.r, cp: rec }), /*#__PURE__*/
  React.createElement("h3", { className: "font-bold mt-5" }, "\uD0C0\uC790 \uD30C\uD2B8"), /*#__PURE__*/React.createElement(Grid, { side: "h", keys: H_KEYS.filter((k) => k !== 'clutch'), r: hv.r, cp: hrec }), /*#__PURE__*/
  React.createElement(RestOpt, { g: g, onPick: onPick })), /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", disabled: sel.length < 2, onClick: () => onPick(P.join('+') + '|' + H.join('+')) }, sel.length === 2 ? `${sel.map(nm).join(' + ')} 훈련 시작` : `훈련 파트를 ${2 - sel.length}개 더 골라 주세요`)));}
function CampResult({ e, g, onDone }) {
  const { key, before, after, metric } = e.data,keys = e.data.keys || [key],p = g.p,ks = keysOf(p),ob = ovr({ ...p, r: before }),oa = ovr({ ...p, r: after }),d = after[keys[0]] - before[keys[0]];
  const [go, setGo] = useState(false);useEffect(() => {const t = setTimeout(() => setGo(true), 120);return () => clearTimeout(t);}, []);const [ok, gRef, gJump] = useScrollGate('cr|' + e.id);
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null,
  metric ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, e.speaker), /*#__PURE__*/React.createElement("h1", { className: "font-head text-[34px] leading-tight text-gold pop" }, e.title, "!"), /*#__PURE__*/React.createElement("p", { className: "text-[17px] font-bold mt-1" }, e.data.head), /*#__PURE__*/React.createElement("p", { className: "text-[15px] text-[#c9d6cc] mt-2 leading-relaxed" }, e.data.story), /*#__PURE__*/
  React.createElement("section", { className: "card p-5 mt-4 award-glow rise" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, metric.label), /*#__PURE__*/React.createElement("div", { className: "flex items-baseline justify-between" }, /*#__PURE__*/React.createElement("div", { className: "font-num text-[40px] leading-none" }, metric.from, " \u2192 ", /*#__PURE__*/React.createElement("span", { className: "text-gold" }, metric.to), /*#__PURE__*/React.createElement("span", { className: "text-[15px]" }, " ", metric.unit)), /*#__PURE__*/React.createElement("div", { className: "font-num text-[30px] text-[#7fd18a]" }, "+", metric.to - metric.from)))) : /*#__PURE__*/
  React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uBE44\uC2DC\uC98C \uCEA0\uD504 \uC885\uB8CC"), /*#__PURE__*/React.createElement("h1", { className: "font-head text-[32px] leading-tight" }, [...keys.filter(Boolean), ...(e.data.keys2 || (e.data.key2 ? [e.data.key2] : []))].map((k) => LABEL[k]).join(' + '), " \uC9D1\uC911 \uD6C8\uB828 \uACB0\uACFC"),
  keys.filter(Boolean).map((k) => {const dk = after[k] - before[k];return /*#__PURE__*/React.createElement("section", { key: k, className: "card p-5 mt-3 flex items-center justify-between rise" }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, e.data.before2 ? '투수 · ' : '', LABEL[k]), /*#__PURE__*/React.createElement("div", { className: "font-num text-[34px] leading-none" }, before[k], " \u2192 ", after[k])), /*#__PURE__*/React.createElement("div", { className: "font-num text-[34px]", style: { color: dk > 0 ? '#7fd18a' : '#8fa596' } }, dk > 0 ? `+${dk}` : '±0'));}),
  e.data.before2 && (e.data.keys2 || (e.data.key2 ? [e.data.key2] : [])).map((k2) => {const b2 = e.data.before2[k2],a2 = e.data.after2[k2],d2 = a2 - b2;return /*#__PURE__*/React.createElement("section", { key: k2, className: "card p-5 mt-3 flex items-center justify-between rise" }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uD0C0\uC790 \xB7 ", LABEL[k2]), /*#__PURE__*/React.createElement("div", { className: "font-num text-[34px] leading-none" }, b2, " \u2192 ", a2)), /*#__PURE__*/React.createElement("div", { className: "font-num text-[34px]", style: { color: d2 > 0 ? '#7fd18a' : '#8fa596' } }, d2 > 0 ? `+${d2}` : '±0'));})), /*#__PURE__*/
  React.createElement("section", { ref: gRef, className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("div", { className: "flex justify-between items-baseline mb-3" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, "\uB2A5\uB825\uCE58 \uBCC0\uB3D9"), /*#__PURE__*/React.createElement("span", { className: "text-[14px]" }, "OVR ", /*#__PURE__*/React.createElement("b", { className: "font-num text-[20px]" }, ob, " \u2192 ", oa), oa > ob && /*#__PURE__*/React.createElement("span", { className: "font-num text-[#7fd18a] ml-1" }, "+", oa - ob))), /*#__PURE__*/
  React.createElement(CatList, { type: p.type, r: after, before: before, open: "hot", hot: keys, item: (k) => {const b = before[k],a = after[k],dd = a - b,on = keys.includes(k);return /*#__PURE__*/React.createElement("div", { key: k, className: `flex items-center gap-3 py-1.5 ${on ? '' : 'opacity-70'}` }, /*#__PURE__*/
      React.createElement("span", { className: `w-[92px] shrink-0 text-[13px] whitespace-nowrap ${on ? 'font-bold' : 'text-mute'}` }, LABEL[k]), /*#__PURE__*/
      React.createElement("div", { className: "flex-1 h-4 rounded bg-black/45 overflow-hidden flex" }, /*#__PURE__*/React.createElement("div", { className: "h-full", style: { width: `${b}%`, background: gradeColor(b), opacity: .85 } }), dd > 0 && /*#__PURE__*/React.createElement("div", { className: "h-full bg-[#7fd18a]", style: { width: go ? `${dd}%` : '0%', transition: 'width .9s cubic-bezier(.2,.8,.2,1)' } })), /*#__PURE__*/
      React.createElement("span", { className: "font-num w-20 text-right text-[16px]" }, a, dd > 0 ? /*#__PURE__*/React.createElement("span", { className: "text-[#7fd18a] text-[14px]" }, " +", dd) : /*#__PURE__*/React.createElement("span", { className: "text-mute text-[14px]" }, " \xB10")));} })),
  e.data.key2 && e.data.before2 && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("div", { className: "flex justify-between items-baseline mb-2" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, "\uD0C0\uC790 \uB2A5\uB825\uCE58", e.data.key2 ? ` · ${(e.data.keys2 || [e.data.key2]).map((k) => LABEL[k]).join(' + ')} 집중` : ''), /*#__PURE__*/React.createElement("span", { className: "text-[14px]" }, "OVR ", /*#__PURE__*/React.createElement("b", { className: "font-num text-[20px]" }, ovr({ type: 'H', r: e.data.before2 }), " \u2192 ", ovr({ type: 'H', r: e.data.after2 })))), /*#__PURE__*/
  React.createElement(CatList, { type: "H", r: e.data.after2, before: e.data.before2, open: "hot", hot: e.data.keys2 || [e.data.key2], item: (k) => {const b = e.data.before2[k],a = e.data.after2[k],dd = a - b,on = (e.data.keys2 || [e.data.key2]).includes(k);return /*#__PURE__*/React.createElement("div", { key: k, className: `flex items-center gap-3 py-1.5 ${on ? '' : 'opacity-70'}` }, /*#__PURE__*/React.createElement("span", { className: `w-[92px] shrink-0 text-[13px] whitespace-nowrap ${on ? 'font-bold' : 'text-mute'}` }, LABEL[k]), /*#__PURE__*/React.createElement("div", { className: "flex-1 h-2.5 rounded bg-black/40" }, /*#__PURE__*/React.createElement("div", { className: "h-full rounded", style: { width: `${a}%`, background: gradeColor(a) } })), /*#__PURE__*/React.createElement("span", { className: "font-num text-[18px] w-16 text-right" }, a, dd > 0 && /*#__PURE__*/React.createElement("span", { className: "text-[#7fd18a] text-[14px]" }, " +", dd)));} }))
  ), /*#__PURE__*/React.createElement(BottomBar, null, /*#__PURE__*/React.createElement(GateJump, { ok: ok, onJump: gJump }), /*#__PURE__*/React.createElement("button", { className: "btn btn-p", disabled: !ok, onClick: () => {if (ok) onDone();} }, "\uD655\uC778")));}

// ---------- 능력치 탭 ----------
// 속도 표기: MLB 모드는 마일(mph) 병기 · 예) 99 mph (159 km/h)
const Velo = ({ v, m }) => m ? /*#__PURE__*/React.createElement("div", { className: "font-num text-[24px]" }, mph(v), /*#__PURE__*/React.createElement("span", { className: "text-[13px]" }, " mph"), /*#__PURE__*/React.createElement("span", { className: "text-[13px] text-mute" }, " (", v, " km/h)")) : /*#__PURE__*/React.createElement("div", { className: "font-num text-[24px]" }, v, /*#__PURE__*/React.createElement("span", { className: "text-[13px]" }, " km/h"));
function StatsView({ g, onQuit, onLock }) {
  const p = g.p,o = ovr(p),prev = (() => {const h = (g.history || []).slice().reverse().find((x) => x.r);return h ? { r: dispMap(h.r), r2: h.r2 ? dispMap(h.r2) : null } : null;})();let rec = null;try {rec = campInfo(g).rec;} catch (e) {}
  return /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[30px] leading-tight" }, "\uB2A5\uB825\uCE58"), /*#__PURE__*/
  React.createElement("section", { className: "card p-5 mt-3 flex items-center gap-4" }, /*#__PURE__*/React.createElement("div", { className: "w-24 h-24 rounded-full grid place-items-center border-4 shrink-0", style: { borderColor: gradeColor(o) } }, /*#__PURE__*/React.createElement("div", { className: "text-center" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute leading-none" }, "OVR"), /*#__PURE__*/React.createElement("div", { className: "font-num text-[40px] leading-none", style: { color: gradeColor(o) } }, o))), /*#__PURE__*/
  React.createElement("div", { className: "min-w-0" }, /*#__PURE__*/React.createElement("div", { className: "font-head text-[24px] truncate" }, p.name, " ", /*#__PURE__*/React.createElement("span", { className: "font-num" }, "#", p.no)), /*#__PURE__*/React.createElement("div", { className: "text-[14px] text-mute" }, posLabel(p), " \xB7 ", handLabel(p), " \xB7 ", ARCH[p.arch].name), /*#__PURE__*/React.createElement("div", { className: "text-[14px] text-mute" }, g.age, "\uC138 \xB7 ", teamLabel(g)), /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute mt-1" }, "OVR = \uB300\uBD84\uB958 3\uAC1C \uD3C9\uADE0 (0~99)"))),
  onLock && (() => {const P = pxLook(p.look);return /*#__PURE__*/React.createElement("div", { className: "card px-4 py-3 mt-3 flex items-center gap-3" }, /*#__PURE__*/React.createElement("div", { className: "flex-1 min-w-0" }, /*#__PURE__*/React.createElement("div", { className: "text-[14px] font-bold" }, "\uCCB4\uD615 \xB7 ", PX_BUILD_N[P.build]), /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, P.buildLock ? '웨이트 훈련을 해도 체형이 바뀌지 않는다.' : '웨이트 훈련이 쌓이면 슬림형 → 표준형 → 건장형으로 자연스럽게 벌크업된다.')), /*#__PURE__*/
    React.createElement("button", { onClick: onLock, className: `h-9 px-3 rounded-full border text-[13px] font-bold shrink-0 flex items-center gap-1 ${P.buildLock ? 'border-gold text-gold' : 'border-line text-mute'}` }, /*#__PURE__*/React.createElement("span", null, P.buildLock ? '🔒' : '🔓'), /*#__PURE__*/React.createElement("span", null, "\uCCB4\uD615 \uACE0\uC815")));})(), /*#__PURE__*/
  React.createElement(StatTree, { p: p, r: p.r, main: ARCH[p.arch].main, rec: rec, prev: prev && prev.r, title: p.two ? '투수 능력치' : '능력치' }),
  p.two && /*#__PURE__*/React.createElement(StatTree, { p: hView(p), r: p.two.r, main: ARCH[p.two.arch].main, prev: prev && prev.r2, title: `타자 능력치 · ${POS[p.two.pos]} · OVR ${ovr(hView(p))}` }), /*#__PURE__*/
  React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold mb-2" }, "\uB370\uC774\uD130 \uC9C0\uD45C"), p.type === 'P' ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/
  React.createElement("div", { className: "grid grid-cols-2 gap-2" }, /*#__PURE__*/React.createElement("div", { className: "scorecell" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, "\uCD5C\uACE0 \uAD6C\uC18D"), /*#__PURE__*/React.createElement(Velo, { v: p.vMax ?? maxVelo(p), m: isM(g) })), /*#__PURE__*/React.createElement("div", { className: "scorecell" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, "\uD3C9\uADE0 \uAD6C\uC18D"), /*#__PURE__*/React.createElement(Velo, { v: p.vAvg ?? avgVelo(p), m: isM(g) }))), /*#__PURE__*/
  React.createElement("div", { className: "text-[13px] text-mute mt-3 mb-1.5" }, "\uBCF4\uC720 \uAD6C\uC885 \xB7 \uAD6C\uC885 \uAC00\uCE58"), /*#__PURE__*/React.createElement("div", { className: "flex flex-wrap gap-2" }, p.pitches.map((x) => {const gr = gradeOf(pitchVal(p, x));return /*#__PURE__*/React.createElement("span", { key: x.n, className: "rounded-lg border border-line px-3 py-1.5 text-[14px]" }, x.n, " ", /*#__PURE__*/React.createElement("b", { className: "font-num ml-1", style: { color: { S: '#e9c25b', A: '#e5483f', B: '#e98c3a', C: '#7fbf7a', D: '#8fa596' }[gr] } }, gr));}))) : /*#__PURE__*/
  React.createElement("div", { className: "grid grid-cols-2 gap-2" }, /*#__PURE__*/React.createElement("div", { className: "scorecell" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, "\uCD5C\uACE0 \uD0C0\uAD6C \uC18D\uB3C4"), /*#__PURE__*/React.createElement(Velo, { v: maxEV(p), m: isM(g) })), /*#__PURE__*/React.createElement("div", { className: "scorecell" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, "\uCD5C\uC7A5 \uD648\uB7F0 \uBE44\uAC70\uB9AC"), /*#__PURE__*/React.createElement("div", { className: "font-num text-[24px]" }, p.bestHR ? /*#__PURE__*/React.createElement(React.Fragment, null, p.bestHR, /*#__PURE__*/React.createElement("span", { className: "text-[13px]" }, " m")) : '—'))), /*#__PURE__*/
  React.createElement("p", { className: "text-[13px] text-mute mt-3" }, "\uACE0\uAD50 \uB4F1\uBC88\uD638 ", p.hsNo, "\uBC88")), /*#__PURE__*/
  React.createElement(FeedbackLink, { className: "btn btn-g mt-6 grid place-items-center" }),
  g.phase !== 'ended' && /*#__PURE__*/React.createElement("button", { onClick: onQuit, className: "btn btn-g mt-3 !text-[#ff9a8f]" }, "\uC9C0\uAE08 \uC740\uD1F4\uD558\uAE30")
  );}
// ---------- 기록 탭 ----------
function RecordsView({ g, onImported }) {
  const [tab, setTab] = useState('season');const p = g.p;
  const lvls = ['kbo', 'mlb', 'tripleA', 'doubleA', 'singleA', 'rookie', 'npb', 'npb2', 'cpbl', 'cpbl2', 'sangmu', 'indie', 'univ', 'hs'].filter((l) => g.history.some((h) => h.level === l && h.stats));
  const counts = {};g.awards.forEach((a) => counts[a.k] = (counts[a.k] || 0) + 1);
  const cur = g.yd && g.yd.stats ? g.yd : null;
  const rowsP = g.history.flatMap((h) => [h.stats, h.stats2].filter((s) => s && s.type === 'P').map((s) => ({ h, s }))),rowsH = g.history.flatMap((h) => [h.stats, h.stats2].filter((s) => s && s.type === 'H').map((s) => ({ h, s }))),both = rowsP.length > 0 && rowsH.length > 0;
  return /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[30px] leading-tight" }, "\uAE30\uB85D"), /*#__PURE__*/
  React.createElement("div", { className: "grid grid-cols-3 gap-1 mt-3" }, [['season', '올시즌 기록'], ['career', '통산 기록'], ['awards', '수상']].map(([k, l]) => /*#__PURE__*/React.createElement("button", { key: k, onClick: () => setTab(k), className: `h-11 rounded-lg text-[14px] ${tab === k ? 'bg-chalk text-board font-bold' : 'bg-panel text-mute'}` }, l))), /*#__PURE__*/
  React.createElement("div", { className: "mt-4" },
  tab === 'season' && (cur ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("section", { className: "card p-4" }, /*#__PURE__*/React.createElement("div", { className: "font-bold mb-2" }, cur.year, " \xB7 ", cur.team, " ", /*#__PURE__*/React.createElement("span", { className: "text-mute font-normal" }, "(", cur.label, ")")), /*#__PURE__*/React.createElement(StatGrid, { s: cur.stats, type: cur.stats.type, label: cur.stats2 ? '투구 기록' : undefined })), cur.stats2 && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-3" }, /*#__PURE__*/React.createElement(StatGrid, { s: cur.stats2, type: "H", label: "\uD0C0\uACA9 \uAE30\uB85D (\uD22C\uD0C0\uACB8\uC5C5)" })),
  cur.post && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-3" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold mb-1" }, "\uD3EC\uC2A4\uD2B8\uC2DC\uC98C"), /*#__PURE__*/React.createElement("ul", { className: "text-[14px] space-y-1" }, cur.post.rounds.map((r) => /*#__PURE__*/React.createElement("li", { key: r.name, className: "flex justify-between" }, /*#__PURE__*/React.createElement("span", null, r.name, " vs ", TEAM[r.opp].name), /*#__PURE__*/React.createElement("span", { className: r.won ? 'text-gold font-bold' : 'text-mute' }, r.w, "\uC2B9 ", r.l, "\uD328 ", r.won ? '통과' : '탈락'))))),
  cur.awards.length > 0 && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-3" }, /*#__PURE__*/React.createElement("div", { className: "flex flex-wrap gap-2" }, cur.awards.map((a, i) => /*#__PURE__*/React.createElement("span", { key: i, className: "badge" }, a.name))))) : /*#__PURE__*/
  React.createElement("p", { className: "text-mute" }, "\uC544\uC9C1 \uC774\uBC88 \uCEE4\uB9AC\uC5B4\uC758 \uC2DC\uC98C \uAE30\uB85D\uC774 \uC5C6\uB2E4.", '\n', "\uCCAB \uC2DC\uC98C\uC744 \uCE58\uB974\uBA74 \uC5EC\uAE30\uC5D0 \uD45C\uC2DC\uB41C\uB2E4.")),
  tab === 'career' && /*#__PURE__*/React.createElement(React.Fragment, null, g.phase !== 'ended' && /*#__PURE__*/React.createElement(LegacyNow, { g: g }), lvls.length === 0 && /*#__PURE__*/React.createElement("p", { className: "text-mute" }, "\uC544\uC9C1 \uB204\uC801 \uAE30\uB85D\uC774 \uC5C6\uB2E4."),
  lvls.flatMap((l) => ['P', 'H'].map((t) => {const ls = linesOf(g, l, t);if (!ls.length) return null;return /*#__PURE__*/React.createElement("section", { key: l + t, className: "card p-4 mb-3" }, /*#__PURE__*/React.createElement(StatGrid, { s: sumLines(ls, t), type: t, label: `${LV[l].name} 통산${both ? t === 'P' ? ' · 투구' : ' · 타격' : ''}` }));})),
  [['P', rowsP], ['H', rowsH]].filter(([, rs]) => rs.length).map(([t, rs]) => /*#__PURE__*/React.createElement("section", { key: t, className: "card p-3 mt-2" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold mb-2 px-1" }, "\uC5F0\uB3C4\uBCC4 \uAE30\uB85D", both ? t === 'P' ? ' · 투구' : ' · 타격' : ''), /*#__PURE__*/React.createElement("div", { className: "overflow-x-auto" }, /*#__PURE__*/React.createElement("table", { className: "w-full text-[13px] font-num whitespace-nowrap" }, /*#__PURE__*/React.createElement("thead", { className: "text-mute" }, /*#__PURE__*/React.createElement("tr", null, (t === 'H' ? ['연도', '소속', 'G', '타율', '출루율', '장타율', 'OPS', 'HR', '타점', '도루', 'WAR'] : ['연도', '소속', 'G', '이닝', '승', '패', 'SV', 'HLD', 'ERA', 'K', 'WHIP', 'WAR']).map((x, j) => /*#__PURE__*/React.createElement("th", { key: x, className: `px-1.5 py-1 font-normal ${j < 2 ? 'text-left' : 'text-right'}` }, x)))), /*#__PURE__*/
  React.createElement("tbody", null, rs.map(({ h, s }, i) => {const r = rates(s);return /*#__PURE__*/React.createElement("tr", { key: i, className: "border-t border-line" }, (t === 'H' ? [h.year, h.team, s.G, f3(r.avg), f3(r.obp), f3(r.slg), f3(r.ops), s.HR, s.RBI, s.SB, s.war] : [h.year, h.team, s.G, ipStr(s.outs), s.W, s.L, s.SV, s.HLD, eraStr(s), s.SO, whipStr(s), s.war]).map((v, j) => /*#__PURE__*/React.createElement("td", { key: j, className: `px-1.5 py-1.5 ${j < 2 ? 'text-left' : 'text-right'} ${j === 1 ? 'font-body max-w-[96px] truncate' : ''}` }, v)));}))))))),
  tab === 'awards' && /*#__PURE__*/React.createElement(React.Fragment, null, Object.keys(counts).length > 0 && /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-3 gap-2" }, Object.entries(counts).map(([k, v]) => /*#__PURE__*/React.createElement("div", { key: k, className: "scorecell text-center" }, /*#__PURE__*/React.createElement("div", { className: "font-num text-[26px] text-gold" }, v), /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, AW_NAME[k])))),
  g.awards.length === 0 ? /*#__PURE__*/React.createElement("p", { className: "text-mute" }, "\uC544\uC9C1 \uC218\uC0C1 \uAE30\uB85D\uC774 \uC5C6\uB2E4.") : /*#__PURE__*/React.createElement("ul", { className: "card p-4 mt-4 space-y-1.5 text-[14px]" }, g.awards.slice().reverse().map((a, i) => /*#__PURE__*/React.createElement("li", { key: i, className: "flex gap-2" }, /*#__PURE__*/React.createElement("span", { className: "font-num text-mute" }, a.year), /*#__PURE__*/React.createElement("span", null, a.name)))))
  )
  );}
const TabIcon = ({ t }) => t === 'shop' ? /*#__PURE__*/React.createElement("path", { d: "M3 4h2.2l2.4 10.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.4-1.1L21 8H7.1M9.5 20.5a1.5 1.5 0 1 1 0-.1zm8 0a1.5 1.5 0 1 1 0-.1z", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round" }) : t === 'home' ? /*#__PURE__*/React.createElement("path", { d: "M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" }) : t === 'rec' ? /*#__PURE__*/React.createElement("path", { d: "M4 20V10h3v10zm6.5 0V4h3v16zM17 20v-7h3v7z" }) : /*#__PURE__*/React.createElement("path", { d: "M12 2 4 6v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V6zm0 5 1.6 3.3 3.6.5-2.6 2.5.6 3.6L12 15.2 8.8 16.9l.6-3.6-2.6-2.5 3.6-.5z" });
function TabBar({ tab, setTab }) {
  return /*#__PURE__*/React.createElement("nav", { className: "tabbar fixed bottom-0 inset-x-0 z-40 border-t border-line", "aria-label": "\uBA54\uB274" }, /*#__PURE__*/React.createElement("div", { className: "max-w-md mx-auto grid grid-cols-4" }, [['home', '홈'], ['stat', '능력치'], ['rec', '기록'], ['shop', '상점']].map(([k, l]) => /*#__PURE__*/React.createElement("button", { key: k, onClick: () => {setTab(k);window.scrollTo(0, 0);}, "aria-current": tab === k ? 'page' : undefined, className: `h-16 flex flex-col items-center justify-center gap-0.5 text-[12px] ${tab === k ? 'text-chalk font-bold' : 'text-mute'}` }, /*#__PURE__*/
  React.createElement("svg", { width: "22", height: "22", viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": "true" }, /*#__PURE__*/React.createElement(TabIcon, { t: k })), l, tab === k && /*#__PURE__*/React.createElement("span", { className: "absolute" })))));}

// ---------- 엔딩 ----------
const KIND_TXT = { now: '스스로 유니폼을 벗고 새로운 인생을 택했다', farewell: '예고한 대로 마지막 시즌을 완주하고, 구단이 마련한 은퇴 투어와 은퇴식 속에 유니폼을 벗었다', retire: '현역 은퇴를 선언했다', coach: '플레잉코치로 후배들과 마지막 시즌을 보내고 지도자의 길로', release: '입단 테스트의 문턱을 넘지 못하고 유니폼을 벗었다', age: '불혹을 훌쩍 넘겨서까지 그라운드를 지켰다', early: '프로의 꿈을 내려놓고 새로운 인생을 시작했다' };
function CareerCard({ g, cardRef }) {
  const E = g.ending,p = g.p,c = E.best ? TEAM[E.best.id] : { c1: '#2f6b4f', c2: '#e9c25b' },S = E.ALL,LG = legacyGrade(E);
  const stamps = [E.retired && '영구결번', E.hof && (E.league === 'MLB' ? '쿠퍼스타운' : E.league === 'NPB' ? '야구전당' : E.league === 'CPBL' ? '대만 야구 명인당' : '명예의 전당'), E.tour && '은퇴 투어', E.oneClub && '원클럽맨'].filter(Boolean);
  const line = p.type === 'H' ? (() => {const r = rates(S);return [['경기', S.G], ['안타', S.H], ['홈런', S.HR], ['타점', S.RBI], ['도루', S.SB], ['타율', f3(r.avg)], ['OPS', f3(r.ops)], ['WAR', S.war]];})() : [['경기', S.G], ['이닝', ipStr(S.outs)], ['승', S.W], ['세이브', S.SV], ['홀드', S.HLD], ['탈삼진', S.SO], ['ERA', eraStr(S)], ['WAR', S.war]];
  return /*#__PURE__*/React.createElement("div", { ref: cardRef, "data-c1": c.c1, className: "keep-dark careercard rounded-3xl overflow-hidden border-2 shadow-2xl", style: { color: '#eef3ea', borderColor: '#e9c25b', background: `linear-gradient(165deg,${c.c1},#0d1a14 58%)` } }, /*#__PURE__*/
  React.createElement("div", { className: "px-5 py-2.5 bg-black/40 text-[13px] flex justify-between" }, /*#__PURE__*/React.createElement("span", { "data-k": "hdr", className: "min-w-0 leading-snug" }, "\uBE45\uC774\uB2DD\xA0\uB77C\uC774\uD504\xA0\xB7 \uCEE4\uB9AC\uC5B4 \uACB0\uACFC \uCE74\uB4DC"), /*#__PURE__*/React.createElement("span", { "data-k": "yr", className: "font-num shrink-0 ml-3" }, E.year)), /*#__PURE__*/
  React.createElement("div", { className: "p-5 flex gap-3 items-center" }, /*#__PURE__*/React.createElement("div", { className: "shrink-0 w-[84px]", "data-k": "av" }, /*#__PURE__*/React.createElement(AvatarBust, { look: lookOf(g), tid: E.best ? E.best.id : null, c1: c.c1, c2: c.c2, age: E.age, size: 84 })), /*#__PURE__*/
  React.createElement("div", { className: "flex-1 min-w-0" }, /*#__PURE__*/React.createElement("div", { "data-k": "nick", className: "text-gold text-[15px] font-bold" }, "\"", E.nick, "\""), /*#__PURE__*/React.createElement("div", { "data-k": "name", className: "font-head text-[32px] leading-tight truncate" }, E.name), /*#__PURE__*/React.createElement("div", { "data-k": "sub", className: "text-[14px]", style: { color: '#d7e2d9' } }, posLabel(p), " \xB7 ", handLabel(p), " \xB7 ", E.age, "\uC138 \uC740\uD1F4")), /*#__PURE__*/React.createElement("div", { "data-k": "no", className: "font-num text-[56px] leading-[.9] shrink-0" }, "#", E.no)),
  stamps.length > 0 && /*#__PURE__*/React.createElement("div", { className: "px-5 flex flex-wrap gap-2" }, stamps.map((s) => /*#__PURE__*/React.createElement("span", { key: s, "data-k": "stamp", className: "stamp" }, s))), /*#__PURE__*/
  React.createElement("div", { className: "px-5 pt-4" }, /*#__PURE__*/React.createElement("div", { "data-k": "total", className: "text-[12px] text-[#b9c9bd] mb-1.5" }, E.league === 'MLB' ? 'MLB 통산' : /*#__PURE__*/React.createElement(React.Fragment, null, "\uD504\uB85C \uD1B5\uC0B0 ", E.M.G || E.N && E.N.G ? `(KBO${E.M.G ? '+MLB' : ''}${E.N && E.N.G ? '+NPB' : ''})` : '')), /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-4 gap-1.5" }, line.map(([k, v]) => /*#__PURE__*/React.createElement("div", { key: k, "data-k": "cell", className: "scorecell !bg-black/35 !border-white/10" }, /*#__PURE__*/React.createElement("div", { "data-k": "ck", className: "text-[11px]", style: { color: '#b9c9bd' } }, k), /*#__PURE__*/React.createElement("div", { "data-k": "cv", className: "font-num text-[19px]", style: { color: '#eef3ea' } }, v))))),
  Object.keys(E.counts).length > 0 && /*#__PURE__*/React.createElement("div", { className: "px-5 pt-4 flex flex-wrap gap-1.5" }, Object.entries(E.counts).filter(([k]) => k !== 'amateur').map(([k, v]) => /*#__PURE__*/React.createElement("span", { key: k, "data-k": "badge", className: "badge !text-[13px]" }, AW_NAME[k], " \xD7", v))), /*#__PURE__*/
  React.createElement("div", { "data-k": "path", className: "px-5 py-4 text-[13px]", style: { color: '#b9c9bd' } }, E.path.join(' → ')), /*#__PURE__*/
  React.createElement("div", { className: "px-5 py-3 bg-black/40 flex justify-between items-center gap-3" }, /*#__PURE__*/React.createElement("div", { className: "min-w-0" }, /*#__PURE__*/React.createElement("div", { "data-k": "lgl", className: "text-[12px]", style: { color: '#b9c9bd' } }, "\uB808\uAC70\uC2DC \uB4F1\uAE09"), /*#__PURE__*/React.createElement("div", { "data-k": "grade", className: "text-[15px] font-bold text-gold truncate" }, LG.grade)), /*#__PURE__*/React.createElement("div", { className: "text-right" }, /*#__PURE__*/React.createElement("div", { "data-k": "lsl", className: "text-[12px]", style: { color: '#b9c9bd' } }, "\uB808\uAC70\uC2DC \uC810\uC218"), /*#__PURE__*/React.createElement("div", { "data-k": "leg", className: "font-num text-[24px] text-gold leading-tight" }, E.legacy)))
  );}
// 은퇴 카드 → 고화질 PNG (화면에 표시된(번역된) 글자를 그대로 캔버스에 다시 그린다)
async function cardToPng(el) {if (!el) throw new Error('no card');try {if (document.fonts && document.fonts.ready) await document.fonts.ready;} catch (e) {}
  const q = (k) => {const x = el.querySelector(`[data-k="${k}"]`);return x ? x.textContent.trim() : '';},qa = (k) => [...el.querySelectorAll(`[data-k="${k}"]`)];
  const W = 540,SC = 2.5,PAD = 22,BODY = '"Noto Sans KR",sans-serif',NUM = 'Oswald,"Noto Sans KR",sans-serif',HEAD = getComputedStyle(el.querySelector('[data-k="name"]')).fontFamily || BODY;
  const c1 = el.getAttribute('data-c1') || '#2f6b4f',WH = '#eef3ea',MU = '#b9c9bd',GD = '#e9c25b';
  // 아바타 SVG → 이미지
  let av = null;{const sv = el.querySelector('[data-k="av"] svg');if (sv) {const s = new XMLSerializer().serializeToString(sv);av = await new Promise((r) => {const im = new Image();im.onload = () => r(im);im.onerror = () => r(null);im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);});}}
  const rr = (x, y, w, h, r, ctx) => {ctx.beginPath();ctx.moveTo(x + r, y);ctx.arcTo(x + w, y, x + w, y + h, r);ctx.arcTo(x + w, y + h, x, y + h, r);ctx.arcTo(x, y + h, x, y, r);ctx.arcTo(x, y, x + w, y, r);ctx.closePath();};
  const wrap = (ctx, txt, maxW) => {const out = [];let cur = '';for (const ch of txt.split(/(\s+)/)) {const tryS = cur + ch;if (ctx.measureText(tryS).width > maxW && cur.trim()) {out.push(cur.trim());cur = ch.trimStart();} else cur = tryS;}if (cur.trim()) out.push(cur.trim());
    return out.flatMap((l) => {if (ctx.measureText(l).width <= maxW) return [l];const a = [];let s = '';for (const ch of l) {if (ctx.measureText(s + ch).width > maxW) {a.push(s);s = ch;} else s += ch;}if (s) a.push(s);return a;});};
  const draw = (ctx, real) => {let y = 0;
    if (real) {const gr = ctx.createLinearGradient(0, 0, W * .55, ctx.canvas.height / SC);gr.addColorStop(0, c1);gr.addColorStop(.58, '#0d1a14');gr.addColorStop(1, '#0d1a14');rr(0, 0, W, ctx.canvas.height / SC, 28, ctx);ctx.fillStyle = gr;ctx.fill();ctx.save();rr(0, 0, W, ctx.canvas.height / SC, 28, ctx);ctx.clip();}
    // 머리띠
    if (real) {ctx.fillStyle = 'rgba(0,0,0,.4)';ctx.fillRect(0, 0, W, 40);ctx.fillStyle = WH;ctx.font = `500 13px ${BODY}`;ctx.textBaseline = 'middle';ctx.fillText(q('hdr'), PAD, 20);ctx.textAlign = 'right';ctx.font = `500 14px ${NUM}`;ctx.fillText(q('yr'), W - PAD, 20);ctx.textAlign = 'left';}
    y = 58;const AW = 104,AH = 130;if (real && av) {ctx.save();rr(PAD, y, AW, AH, 12, ctx);ctx.clip();ctx.drawImage(av, PAD, y, AW, AH);ctx.restore();ctx.strokeStyle = 'rgba(255,255,255,.25)';ctx.lineWidth = 1.5;rr(PAD, y, AW, AH, 12, ctx);ctx.stroke();}
    ctx.font = `500 58px ${NUM}`;const noW = ctx.measureText(q('no')).width,nx = PAD + AW + 14,nmW = W - PAD - noW - 12 - nx;
    if (real) {ctx.textBaseline = 'alphabetic';ctx.fillStyle = WH;ctx.textAlign = 'right';ctx.fillText(q('no'), W - PAD, y + AH / 2 + 22);ctx.textAlign = 'left';
      ctx.fillStyle = GD;ctx.font = `700 15px ${BODY}`;ctx.fillText(q('nick'), nx, y + AH / 2 - 30, nmW);
      let fs = 32;ctx.font = `400 ${fs}px ${HEAD}`;while (ctx.measureText(q('name')).width > nmW && fs > 18) {fs--;ctx.font = `400 ${fs}px ${HEAD}`;}ctx.fillStyle = WH;ctx.fillText(q('name'), nx, y + AH / 2 + 8);
      ctx.font = `400 14px ${BODY}`;ctx.fillStyle = '#d7e2d9';wrap(ctx, q('sub'), nmW + noW).slice(0, 2).forEach((l, i) => ctx.fillText(l, nx, y + AH / 2 + 32 + i * 18));}
    y += AH + 18;
    // 도장
    const st = qa('stamp').map((x) => x.textContent.trim());if (st.length) {ctx.font = `900 14px ${BODY}`;let x = PAD,row = 0;st.forEach((s) => {const w = ctx.measureText(s).width + 22;if (x + w > W - PAD) {x = PAD;row++;}if (real) {ctx.save();ctx.translate(x + w / 2, y + row * 36 + 15);ctx.rotate(-3 * Math.PI / 180);ctx.strokeStyle = GD;ctx.lineWidth = 2;rr(-w / 2, -14, w, 28, 7, ctx);ctx.stroke();ctx.fillStyle = GD;ctx.textAlign = 'center';ctx.textBaseline = 'middle';ctx.fillText(s, 0, 1);ctx.restore();}x += w + 10;});y += (row + 1) * 36 + 6;}
    // 통산 기록
    if (real) {ctx.textAlign = 'left';ctx.textBaseline = 'alphabetic';ctx.fillStyle = MU;ctx.font = `400 12px ${BODY}`;ctx.fillText(q('total'), PAD, y + 12);}y += 20;
    const cells = qa('cell'),cw = (W - PAD * 2 - 6 * 3) / 4,ch = 56;cells.forEach((cel, i) => {const cx = PAD + i % 4 * (cw + 6),cy = y + Math.floor(i / 4) * (ch + 6);if (!real) return;ctx.fillStyle = 'rgba(0,0,0,.35)';rr(cx, cy, cw, ch, 10, ctx);ctx.fill();ctx.strokeStyle = 'rgba(255,255,255,.1)';ctx.lineWidth = 1;ctx.stroke();
      ctx.textAlign = 'center';ctx.fillStyle = MU;ctx.font = `400 11px ${BODY}`;ctx.fillText(cel.querySelector('[data-k="ck"]').textContent, cx + cw / 2, cy + 19, cw - 6);ctx.fillStyle = WH;ctx.font = `500 20px ${NUM}`;ctx.fillText(cel.querySelector('[data-k="cv"]').textContent, cx + cw / 2, cy + 44, cw - 6);});
    y += Math.ceil(cells.length / 4) * (ch + 6) + 8;
    // 수상 배지
    const bd = qa('badge').map((x) => x.textContent.trim());if (bd.length) {ctx.font = `700 13px ${BODY}`;let x = PAD,row = 0;bd.forEach((s) => {const w = Math.min(W - PAD * 2, ctx.measureText(s).width + 24);if (x + w > W - PAD) {x = PAD;row++;}if (real) {const by = y + row * 34;ctx.fillStyle = 'rgba(233,194,91,.1)';rr(x, by, w, 28, 14, ctx);ctx.fill();ctx.strokeStyle = GD;ctx.lineWidth = 1;ctx.stroke();ctx.fillStyle = '#f3dc95';ctx.textAlign = 'center';ctx.textBaseline = 'middle';ctx.fillText(s, x + w / 2, by + 14.5, w - 12);}x += w + 6;});y += (row + 1) * 34 + 6;}
    // 경로
    ctx.font = `400 13px ${BODY}`;const pl = wrap(ctx, q('path'), W - PAD * 2);if (real) {ctx.textAlign = 'left';ctx.textBaseline = 'alphabetic';ctx.fillStyle = MU;pl.forEach((l, i) => ctx.fillText(l, PAD, y + 16 + i * 19));}y += pl.length * 19 + 18;
    // 커리어 점수
    if (real) {ctx.fillStyle = 'rgba(0,0,0,.4)';ctx.fillRect(0, y, W, 64);ctx.textBaseline = 'alphabetic';ctx.textAlign = 'left';ctx.fillStyle = MU;ctx.font = `400 12px ${BODY}`;ctx.fillText(q('lgl'), PAD, y + 24);ctx.fillStyle = GD;ctx.font = `700 16px ${BODY}`;ctx.fillText(q('grade'), PAD, y + 46, W - PAD * 2 - 130);
      ctx.textAlign = 'right';ctx.fillStyle = MU;ctx.font = `400 12px ${BODY}`;ctx.fillText(q('lsl'), W - PAD, y + 22);ctx.fillStyle = GD;ctx.font = `500 28px ${NUM}`;ctx.fillText(q('leg'), W - PAD, y + 52);}
    y += 64;if (real) {ctx.restore();ctx.strokeStyle = GD;ctx.lineWidth = 4;rr(2, 2, W - 4, ctx.canvas.height / SC - 4, 27, ctx);ctx.stroke();}return y;};
  const m = document.createElement('canvas').getContext('2d');const H = Math.ceil(draw(m, false));
  const cv = document.createElement('canvas');cv.width = W * SC;cv.height = H * SC;const ctx = cv.getContext('2d');ctx.scale(SC, SC);draw(ctx, true);return cv;}
function CardSave({ cardRef, name }) {const [img, setImg] = useState(''),[msg, setMsg] = useState(''),[busy, setBusy] = useState(false);
  const save = async () => {setBusy(true);setMsg('');try {const cv = await cardToPng(cardRef.current),url = cv.toDataURL('image/png');setImg(url);
      const blob = await new Promise((r) => cv.toBlob(r, 'image/png')),fn = `road-to-legend_${String(name || 'card').replace(/[\\/:*?"<>|\s]+/g, '_')}.png`;
      // 아티팩트 뷰어 안에서는 downloads 기능으로 저장, 그 밖에서는 일반 다운로드 링크
      let dl = null;try {dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;} catch (e) {dl = null;}
      if (dl && blob) {try {await dl.save({ filename: fn, data: blob });setMsg('이미지를 저장했어요.');} catch (e) {setMsg(e && e.code === 'declined' ? '저장을 취소했어요. 아래 이미지를 길게 눌러(또는 우클릭해) 저장할 수도 있어요.' : '여기서는 바로 저장할 수 없어요. 아래 이미지를 길게 눌러(또는 우클릭해) 저장해 주세요.');}} else
      {const a = document.createElement('a');a.href = blob ? URL.createObjectURL(blob) : url;a.download = fn;document.body.appendChild(a);a.click();a.remove();
        setMsg('이미지를 저장했어요. 다운로드가 안 되면 아래 이미지를 길게 눌러(또는 우클릭해) 저장해 주세요.');}} catch (e) {setMsg('이미지를 만들지 못했어요. 다시 시도해 주세요.');}setBusy(false);};
  return /*#__PURE__*/React.createElement("div", { className: "mt-4" }, /*#__PURE__*/React.createElement("button", { onClick: save, disabled: busy, className: "btn btn-p" }, busy ? '이미지 만드는 중…' : '🖼 은퇴 카드 이미지 저장'), msg && /*#__PURE__*/React.createElement("p", { className: "text-[13px] text-mute mt-2" }, msg), img && /*#__PURE__*/React.createElement("img", { src: img, alt: "\uC740\uD1F4 \uCE74\uB4DC \uC774\uBBF8\uC9C0", className: "mt-3 w-full rounded-2xl border border-line" }));}
function AssetSummary({ g }) {const S = g.shop;if (!S || !S.earned && !S.log.length) return null;const own = SHOP.filter((x) => x.once === 'perm' && S.own[x.id]),give = S.log.filter((x) => SHOP_BY[x.id] && SHOP_BY[x.id].cat === 'give');
  const flex = own.filter((x) => x.cat === 'flex' || x.cat === 'watch'),wc = ['w1', 'w2', 'w3', 'w4'].filter((k) => S.own[k]).length;
  return /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uD1B5\uC0B0 \uB204\uC801 \uC790\uC0B0"), /*#__PURE__*/React.createElement("div", { className: "font-num text-[24px] text-gold" }, moneyTxt(S.earned)), /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uC740\uD1F4 \uC2DC\uC810 \uBCF4\uC720 \uC790\uC0B0 ", moneyTxt(S.cash)),
  S.titles && S.titles.length > 0 && /*#__PURE__*/React.createElement("div", { className: "flex flex-wrap gap-1.5 mt-2" }, S.titles.map((t) => /*#__PURE__*/React.createElement("span", { key: t, className: "text-[13px] px-2.5 py-1 rounded-full border border-gold text-gold font-bold" }, t))),
  flex.length > 0 && /*#__PURE__*/React.createElement("div", { className: "mt-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uB300\uD45C \uD50C\uB809\uC2A4"), /*#__PURE__*/React.createElement("div", { className: "text-[15px] mt-0.5" }, flex.map((x) => x.name).join(' · '), wc ? ` (시계 컬렉션 ${wc}/4)` : '')),
  give.length > 0 && /*#__PURE__*/React.createElement("div", { className: "mt-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uAE30\uBD80 \uB0B4\uC5ED"), /*#__PURE__*/React.createElement("div", { className: "text-[15px] mt-0.5" }, Object.entries(give.reduce((a, x) => {a[x.id] = (a[x.id] || 0) + 1;return a;}, {})).map(([k, c]) => `${SHOP_BY[k].name}${c > 1 ? ` ${c}회` : ''}`).join(' · '), " \xB7 \uCD1D ", moneyTxt(give.reduce((t, x) => t + x.price, 0)))));}
// 쿠퍼스타운 명예의 전당: 득표율 75% 연출 + 동판 모자 로고 선택
function Cooperstown({ g, E, T }) {const C = E.coop || { elig: false },LG = E.league || 'MLB',HN = { MLB: '쿠퍼스타운 명예의 전당', NPB: '일본 야구전당', CPBL: '대만 야구 명인당' }[LG] || '명예의 전당',[shown, setShown] = useState(0),[cap, setCap] = useState(C.cap || null);
  useEffect(() => {if (!C.elig || shown >= C.votes.length) return;const t = setTimeout(() => setShown((s) => s + 1), shown === 0 ? 500 : 700);return () => clearTimeout(t);}, [shown]);
  const v = shown ? C.votes[shown - 1] : 0,done = C.elig && shown >= C.votes.length,CT = cap && TEAM[cap];
  return /*#__PURE__*/React.createElement("div", { className: "rise" }, /*#__PURE__*/React.createElement("h1", { className: "font-head text-[34px] leading-tight" }, HN),
  !C.elig ? /*#__PURE__*/React.createElement("section", { className: "card p-5 mt-4" }, /*#__PURE__*/React.createElement("p", { className: "text-[16px]" }, LG === 'MLB' ? `빅리그 ${C.seasons || 0}시즌. 명예의 전당 투표 자격(빅리그 10시즌)에는 닿지 못했다.` : `${LG} 1군 ${C.seasons || 0}시즌. ${HN} 투표 자격(1군 10시즌)에는 닿지 못했다.`, '\n', "\uADF8\uB798\uB3C4 \uB204\uAD70\uAC00\uC758 \uAE30\uC5B5 \uC18D\uC5D4 \uBD84\uBA85 \uB0A8\uC544 \uC788\uB2E4.")) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/
  React.createElement("section", { className: "card p-5 mt-4" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, LG === 'MLB' ? 'BBWAA 기자단 투표 · 은퇴 5년 후부터 최대 10번' : '기자단·야구계 투표인단 투표 · 은퇴 5년 후부터 최대 10번'), /*#__PURE__*/
  React.createElement("div", { className: "flex items-baseline justify-between mt-2" }, /*#__PURE__*/React.createElement("span", { className: "text-[15px]" }, shown ? `${shown}번째 투표` : '개표 중…'), /*#__PURE__*/React.createElement("span", { className: "font-num text-[34px]", style: { color: v >= 75 ? '#e9c25b' : '#eef3ea' } }, v.toFixed(1), "%")), /*#__PURE__*/
  React.createElement("div", { className: "relative h-3 rounded bg-black/40 mt-2" }, /*#__PURE__*/React.createElement("div", { className: "h-full rounded transition-all duration-500", style: { width: `${Math.min(100, v)}%`, background: v >= 75 ? 'linear-gradient(90deg,#e9c25b,#f3d27a)' : '#7fd18a' } }), /*#__PURE__*/React.createElement("div", { className: "absolute top-[-4px] bottom-[-4px] w-0.5 bg-stitch", style: { left: '75%' } })), /*#__PURE__*/
  React.createElement("div", { className: "flex justify-between text-[11px] text-mute mt-1" }, /*#__PURE__*/React.createElement("span", null, "0%"), /*#__PURE__*/React.createElement("span", null, "\uC785\uC131 \uAE30\uC900 75%"), /*#__PURE__*/React.createElement("span", null, "100%")),
  done && /*#__PURE__*/React.createElement("p", { className: "text-[16px] mt-3 rise" }, C.pass ? C.first ? `첫 투표 ${v.toFixed(1)}%. 첫 턴 입성(First Ballot)!` : `${C.ballot}번째 투표에서 ${v.toFixed(1)}%로 입성했다.` : C.votes[C.votes.length - 1] < 5 ? '득표율 5%에 못 미쳐 후보 명단에서 제외됐다.' : '10번의 투표 끝에 75%의 벽을 넘지 못했다.')),
  done && C.pass && LG !== 'MLB' && /*#__PURE__*/React.createElement("section", { className: "card p-5 mt-4 award-glow rise" }, /*#__PURE__*/React.createElement("div", { className: "w-[120px] mx-auto mb-3 rounded-xl p-1", style: { background: 'linear-gradient(135deg,#f3d27a,#a87b2a)' } }, /*#__PURE__*/React.createElement(AvatarBust, { look: lookOf(g), tid: T ? T.id : null, c1: T ? T.c1 : '#2f6b4f', c2: T ? T.c2 : '#e9c25b', no: E.no, age: E.age, size: 112 })), /*#__PURE__*/React.createElement("p", { className: "text-[17px]" }, /*#__PURE__*/React.createElement("b", { className: "text-gold" }, "\uD5CC\uC561."), ` ${E.name}의 이름과 등번호 ${E.no}번이 ${HN}에 새겨졌다.`)),
  done && C.pass && LG === 'MLB' && /*#__PURE__*/React.createElement("section", { className: "card p-5 mt-4 award-glow rise" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uB3D9\uD310 \uBAA8\uC790 \uB85C\uACE0 \uC120\uD0DD"), /*#__PURE__*/React.createElement("p", { className: "text-[14px] mt-1" }, "\uBA85\uC608\uC758 \uC804\uB2F9 \uB3D9\uD310\uC5D0 \uC0C8\uAE38 \uBAA8\uC790 \uB85C\uACE0\uB97C \uACE0\uB978\uB2E4."), /*#__PURE__*/
  React.createElement("div", { className: "grid grid-cols-2 gap-2 mt-3" }, [...C.caps, 'none'].map((id) => {const tm = TEAM[id];return /*#__PURE__*/React.createElement("button", { key: id, onClick: () => {setCap(id);setHofCap(E.cid, id);}, className: `chip h-11 ${cap === id ? 'on' : ''}`, style: cap === id && tm ? { background: tm.c1, borderColor: tm.c2, color: '#fff' } : {} }, tm ? tm.name : '로고 없음');})), /*#__PURE__*/
  React.createElement("div", { className: "mt-4 mx-auto w-[220px] rounded-2xl p-4 text-center", style: { background: 'linear-gradient(145deg,#c9a14a,#7a5a1e)', color: '#2a1d08' } }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] font-bold tracking-widest" }, "NATIONAL BASEBALL HALL OF FAME"), /*#__PURE__*/
  React.createElement("div", { className: "w-[96px] mx-auto my-2 rounded-xl p-1", style: { background: 'rgba(0,0,0,.15)' } }, /*#__PURE__*/React.createElement(AvatarBust, { look: lookOf(g), tid: CT ? CT.id : null, c1: CT ? CT.c1 : '#6b5320', c2: CT ? CT.c2 : '#c9a14a', no: E.no, age: E.age, size: 88 })), /*#__PURE__*/
  React.createElement("div", { className: "font-head text-[22px]" }, E.name), /*#__PURE__*/React.createElement("div", { className: "text-[12px]" }, CT ? CT.name : '로고 없음', " \xB7 #", E.no, " \xB7 ", C.year)))), /*#__PURE__*/
  React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uB808\uAC70\uC2DC \uC810\uC218 \uC0C1\uC138 \uB0B4\uC5ED"), /*#__PURE__*/React.createElement(LegacyParts, { parts: E.parts, total: E.legacy })),
  !E.retired && LG === 'MLB' && /*#__PURE__*/React.createElement("p", { className: "text-mute text-[14px] mt-3" }, `MLB 영구결번 기준: 한 팀 ${E.ret ? E.ret.need : 12}시즌 이상 + 프랜차이즈 공헌도 ${E.ret ? E.ret.T : 200}점`));}
function Ending({ g, onRestart }) {
  const E = g.ending,[step, setStep] = useState(0),[copied, setCopied] = useState(false);const cardRef = useRef(null);useEffect(() => {gsCareerEnd(E, g.cid);}, []);
  const steps = ['ceremony', ...(E.retired ? ['number'] : []), 'hof', 'timeline', 'card', 'rank'],cur = steps[step];const [rk, setRk] = useState(null);const TL = careerTimeline(g);
  const T = E.best ? TEAM[E.best.id] : null;
  const ML = E.league === 'MLB',list = T ? [...(BASE_RETIRED[T.id] || (String(T.id).startsWith('m_') ? MLB_RETIRED_ALL : [])).map((x) => ({ no: x })), ...(loadHall().retired[T.id] || [])] : [];
  const copy = async () => {const t = `[${tr('빅이닝 라이프')}] ${E.name} "${E.nick}" #${E.no} · 레거시 점수 ${E.legacy}${E.retired ? ` · ${T.name} 영구결번` : ''}${E.hof ? ' · 명예의 전당' : ''}`;try {await navigator.clipboard.writeText(t);setCopied(true);} catch (e) {setCopied(false);}};
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null,
  cur === 'ceremony' && /*#__PURE__*/React.createElement("div", { className: "rise" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, E.year, " \xB7 ", E.age, "\uC138"), /*#__PURE__*/React.createElement("h1", { className: "font-head text-[34px] leading-tight" }, E.kind === 'farewell' ? '은퇴 투어와 은퇴식' : E.tour ? '은퇴 투어' : '마지막 인사'), /*#__PURE__*/
  React.createElement("p", { className: "mt-2 text-[16px]" }, E.name, ", ", KIND_TXT[E.kind], "."), /*#__PURE__*/
  React.createElement("div", { className: "mt-3" }, /*#__PURE__*/React.createElement(AvatarStand, { look: lookOf(g), tid: T ? T.id : null, c1: T ? T.c1 : '#2f6b4f', c2: T ? T.c2 : '#e9c25b', no: E.no, age: E.age, height: 260, item: /*#__PURE__*/React.createElement(FlowerProp, null), itemW: 84, itemH: 1, itemTop: 124, grip: [.14, .66] })),
  E.tour ? /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("p", { className: "text-[15px]" }, E.kind === 'farewell' ? '은퇴를 예고한 마지막 시즌, 구단이 준비한 은퇴 투어가 리그 모든 구장을 돌았다.\n원정 구장마다 상대 구단이 기념 선물과 헌정 영상으로 그를 배웅했다.' : '시즌 마지막 원정마다 상대 구단이 기념 선물과 기립박수로 그를 배웅했다.'), /*#__PURE__*/React.createElement("div", { className: "flex flex-wrap gap-2 mt-3" }, (ML ? MLB : TEAMS).filter((t) => !E.best || t.id !== E.best.id).map((t) => /*#__PURE__*/React.createElement("span", { key: t.id, className: "text-[13px] font-bold px-2.5 py-1 rounded", style: { background: t.c1, color: '#fff' } }, t.name)))) : /*#__PURE__*/
  React.createElement("section", { className: "card p-4 mt-4 text-[15px]" }, "\uC870\uC6A9\uD55C \uAE30\uC790\uD68C\uACAC.", '\n', "\uBA87 \uB300\uC758 \uCE74\uBA54\uB77C, \uADF8\uB9AC\uACE0 \uC624\uB798 \uD568\uAED8\uD55C \uB3D9\uB8CC\uB4E4\uC758 \uBC15\uC218."), /*#__PURE__*/
  React.createElement(CareerTotalsTabs, { E: E, type: g.p.type }), /*#__PURE__*/React.createElement(AssetSummary, { g: g })),
  cur === 'number' && /*#__PURE__*/React.createElement("div", { className: "rise" }, /*#__PURE__*/React.createElement("h1", { className: "font-head text-[34px] leading-tight" }, T.name, " \uC601\uAD6C\uACB0\uBC88"), /*#__PURE__*/React.createElement("p", { className: "mt-1 text-[16px]" }, "\"\uC774\uC81C ", T.name, "\uC5D0\uC11C ", E.no, "\uBC88\uC740 \uB204\uAD6C\uB3C4 \uB2EC \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.\""),
  E.homecoming && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-3 award-glow" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uD574\uC678 \uC9C4\uCD9C \uD6C4 \uAE08\uC758\uD658\uD5A5\uD55C \uAD6C\uB2E8 \uC804\uC124"), /*#__PURE__*/React.createElement("p", { className: "text-[15px] mt-1" }, "\uD0DC\uD3C9\uC591\uC744 \uAC74\uB108 \uBE45\uB9AC\uADF8\uB97C \uB204\uBE44\uACE0, \uC57D\uC18D\uCC98\uB7FC \uCE5C\uC815\uC73C\uB85C \uB3CC\uC544\uC654\uB2E4.", '\n', "\uAD6C\uB2E8\uC774 \uBE44\uC6CC \uB450\uC5C8\uB358 ", E.no, "\uBC88\uC740 \uC774\uC81C \uC601\uC6D0\uD788 \uADF8\uC758 \uBC88\uD638\uAC00 \uB410\uB2E4.")), /*#__PURE__*/
  React.createElement("div", { className: "max-w-[300px] mx-auto mt-4 plaque-in" }, /*#__PURE__*/React.createElement(Plaque, { no: E.no, c1: T.c1 })), /*#__PURE__*/
  React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mb-2" }, T.name, " \uC601\uAD6C\uACB0\uBC88 \uBA85\uB2E8"), /*#__PURE__*/React.createElement("div", { className: "flex flex-wrap gap-2" }, list.map((x, i) => {const me = x.name === E.name && x.no === E.no && x.year === E.year;return /*#__PURE__*/React.createElement("span", { key: i, className: `font-num text-[20px] w-14 h-14 rounded-full grid place-items-center border-2 ${me ? 'newno' : ''}`, style: { borderColor: me ? '#e9c25b' : T.c1, background: '#0e1a14' } }, x.no);})))),
  cur === 'hof' && E.coop && /*#__PURE__*/React.createElement(Cooperstown, { g: g, E: E, T: T }),
  cur === 'hof' && !E.coop && /*#__PURE__*/React.createElement("div", { className: "rise" }, /*#__PURE__*/React.createElement("h1", { className: "font-head text-[34px] leading-tight" }, "\uB808\uAC70\uC2DC \uC810\uC218"),
  false ? /*#__PURE__*/React.createElement("section", { className: "card p-5 mt-4 award-glow" }, /*#__PURE__*/React.createElement("div", { className: "w-[120px] mx-auto mb-3 rounded-xl p-1", style: { background: 'linear-gradient(135deg,#f3d27a,#a87b2a)' } }, /*#__PURE__*/React.createElement(AvatarBust, { look: lookOf(g), tid: T ? T.id : null, c1: T ? T.c1 : '#2f6b4f', c2: T ? T.c2 : '#e9c25b', no: E.no, age: E.age, size: 112 })), /*#__PURE__*/React.createElement("p", { className: "text-[17px]" }, /*#__PURE__*/React.createElement("b", { className: "text-gold" }, "\uD5CC\uC561."), ` ${E.name}의 이름과 등번호 ${E.no}번이 명예의 전당 벽에 새겨졌다.`)) : /*#__PURE__*/
  React.createElement("section", { className: "card p-5 mt-4" }, /*#__PURE__*/React.createElement("p", { className: "text-[16px]" }, "KBO\uC5D0\uB294 \uC544\uC9C1 \uACF5\uC2DD \uBA85\uC608\uC758 \uC804\uB2F9\uC774 \uC5C6\uB2E4.", '\n', "\uCEE4\uB9AC\uC5B4 \uC810\uC218\uC5D0 \uC601\uAD6C\uACB0\uBC88 \uBCF4\uB108\uC2A4\uB97C \uB354\uD55C \uB808\uAC70\uC2DC \uC810\uC218\uB85C \uB9AC\uADF8 \uB7AD\uD0B9\uC5D0\uC11C \uACA8\uB8EC\uB2E4.")), /*#__PURE__*/
  React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uB808\uAC70\uC2DC \uC810\uC218 \uC0C1\uC138 \uB0B4\uC5ED"), /*#__PURE__*/React.createElement(LegacyParts, { parts: E.parts, total: E.legacy })),
  !E.retired && /*#__PURE__*/React.createElement("p", { className: "text-mute text-[14px] mt-3" }, E.ret && E.ret.dq ? `영구결번 자격 상실 · ${E.ret.dq}` : `영구결번 기준: 한 팀 ${RET.S}시즌 이상 + 프랜차이즈 공헌도 ${RET.T}점`, '\n', "FA \uC774\uC801\uC740 \uD0C8\uB77D, \uD574\uC678 \uC9C4\uCD9C\uACFC \uB9CC 22\uC138 \uC774\uC804 \uD2B8\uB808\uC774\uB4DC\uB9CC \uC778\uC815\uB41C\uB2E4.")),
  cur === 'timeline' && /*#__PURE__*/React.createElement("div", { className: "rise" }, /*#__PURE__*/React.createElement("h1", { className: "font-head text-[34px] leading-tight" }, "\uCEE4\uB9AC\uC5B4 \uC5F0\uB300\uAE30"), /*#__PURE__*/React.createElement("p", { className: "text-mute text-[14px] mt-1" }, TL.length ? `${TL[0].year} ${TL[0].age}세부터 ${E.year} ${E.age}세까지` : ''), /*#__PURE__*/
  React.createElement("div", { className: "mt-4 space-y-3 border-l-2 border-line pl-4" }, TL.map((y) => /*#__PURE__*/React.createElement("div", { key: y.year, className: "relative" }, /*#__PURE__*/React.createElement("span", { className: "absolute -left-[23px] top-1.5 w-3 h-3 rounded-full bg-stitch" }), /*#__PURE__*/
  React.createElement("div", { className: "flex items-baseline gap-2" }, /*#__PURE__*/React.createElement("span", { className: "font-num text-[20px]" }, y.year), /*#__PURE__*/React.createElement("span", { className: "text-[13px] text-mute" }, y.age, "\uC138", y.team ? ` · ${y.team}` : '')),
  y.lines.map((t, i) => /*#__PURE__*/React.createElement("div", { key: i, className: "text-[14px] font-num text-[#cfe3d6]" }, t)),
  y.awards.length > 0 && /*#__PURE__*/React.createElement("div", { className: "flex flex-wrap gap-1.5 mt-1" }, y.awards.map((a, i) => /*#__PURE__*/React.createElement("span", { key: i, className: "text-[12px] px-2 py-0.5 rounded-full border border-gold text-gold" }, a))),
  y.events.map((t, i) => /*#__PURE__*/React.createElement("div", { key: i, className: "text-[13px] text-mute" }, "\xB7 ", t)))))),
  cur === 'rank' && /*#__PURE__*/React.createElement(RankStep, { E: E, done: rk, setDone: setRk }),
  cur === 'card' && /*#__PURE__*/React.createElement("div", { className: "rise" }, /*#__PURE__*/React.createElement(CareerCard, { g: g, cardRef: cardRef }), /*#__PURE__*/React.createElement(CardSave, { cardRef: cardRef, name: E.name }), /*#__PURE__*/
  React.createElement("button", { onClick: copy, className: "btn btn-g mt-4" }, copied ? '복사했다' : '결과 텍스트 복사'), /*#__PURE__*/
  React.createElement("div", { className: "mt-5 h-[100px] rounded-xl border border-dashed border-line grid place-items-center text-mute text-[13px]", "aria-label": "\uAD11\uACE0 \uBC30\uB108 \uC2AC\uB86F" }, "\uAD11\uACE0 \uBC30\uB108 \uC601\uC5ED \xB7 320\xD7100"))
  ), /*#__PURE__*/React.createElement(BottomBar, null, step < steps.length - 1 ? /*#__PURE__*/React.createElement("button", { className: "btn btn-p", onClick: () => setStep(step + 1) }, "\uB2E4\uC74C") : /*#__PURE__*/React.createElement("button", { className: "btn btn-p", disabled: !rk, onClick: onRestart }, rk ? '새 커리어 시작' : '랭킹 등록 여부를 골라 주세요')));}

// ---------- 계약서 서명 ----------
const CONTRACT_ACTS = ['faStay', 'faMove', 'mlbStay', 'kboReturn', 'mlbSign', 'ikseong', 'npbGo', 'npbStay', 'mIntlSign', 'mExtend', 'mIndieSign'];
function contractOf(c, g) {if (!(c.offer || CONTRACT_ACTS.includes(c.act))) return null;const a = c.arg || {};
  const team = c.offer && c.offer.team || (c.act === 'ikseong' ? a : a.team) || (c.act === 'faStay' ? g.team : c.act === 'mlbStay' ? g.mlb.team : c.act === 'npbStay' ? g.npb.team : null);
  return { team, title: c.act === 'mIntlSign' ? '국제 아마추어 계약' : c.act === 'mExtend' ? '다년 연장 계약' : c.act === 'mIndieSign' ? '마이너리그 계약' : c.act === 'ikseong' ? '육성선수 계약' : c.offer || c.act === 'mlbStay' ? '메이저리그 계약' : c.act === 'kboReturn' ? 'KBO 복귀 계약' : c.act === 'npbGo' || c.act === 'npbStay' ? 'NPB 계약' : 'FA 계약', terms: c.sub || c.label };}
function SignPad({ s, name, sig, onCancel, onDone, look, age, no }) {
  const cv = useRef(null),drawing = useRef(false),[ink, setInk] = useState(0),[photo, setPhoto] = useState(undefined);const T = s.team && TEAM[s.team];
  useEffect(() => {const c = cv.current;if (!c) return;const r = c.getBoundingClientRect(),d = window.devicePixelRatio || 1;c.width = r.width * d;c.height = r.height * d;const x = c.getContext('2d');x.scale(d, d);x.lineWidth = 2.6;x.lineCap = 'round';x.lineJoin = 'round';x.strokeStyle = '#10201a';
    if (sig) {const im = new Image();im.onload = () => {x.drawImage(im, 0, 0, r.width, r.height);setInk(99);};im.src = sig;}}, []);
  if (photo !== undefined) {const c = T || { c1: '#2f6b4f', c2: '#e9c25b' };return /*#__PURE__*/React.createElement("div", { className: "fixed inset-0 z-50 bg-black/80 grid place-items-center p-4" }, /*#__PURE__*/React.createElement("div", { role: "dialog", "aria-modal": "true", className: "keep-dark w-full max-w-md rounded-2xl overflow-hidden rise border border-line", style: { background: `linear-gradient(160deg,${c.c1},#10201a 72%)` } }, /*#__PURE__*/
    React.createElement("div", { className: "px-5 pt-5 text-center" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] tracking-widest opacity-80" }, "\uACC4\uC57D \uAE30\uB150 \uCD2C\uC601"), /*#__PURE__*/React.createElement("h2", { className: "font-head text-[26px] leading-tight mt-1" }, T ? T.name : '', " ", s.title)), /*#__PURE__*/
    React.createElement("div", { className: "mt-3 flash-in" }, /*#__PURE__*/React.createElement(AvatarStand, { look: look, tid: s.team, c1: c.c1, c2: c.c2, age: age, height: 280, item: /*#__PURE__*/React.createElement(JerseyProp, { c1: c.c1, c2: c.c2, no: no, name: name }), itemW: 104, itemH: .9, grip: [.2, .06] })), /*#__PURE__*/
    React.createElement("p", { className: "text-center text-[15px] px-5 mt-1" }, "\uD50C\uB798\uC2DC \uC138\uB840 \uC18D\uC5D0\uC11C ", name, jo(name, '이', '가').slice(-1), " \uC720\uB2C8\uD3FC\uC744 \uB4E4\uC5B4 \uBCF4\uC600\uB2E4."), /*#__PURE__*/
    React.createElement("div", { className: "p-5" }, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", onClick: () => onDone(photo) }, "\uD655\uC778"))));}
  const pos = (ev) => {const r = cv.current.getBoundingClientRect();return [ev.clientX - r.left, ev.clientY - r.top];};
  const down = (ev) => {ev.preventDefault();cv.current.setPointerCapture && cv.current.setPointerCapture(ev.pointerId);drawing.current = true;const x = cv.current.getContext('2d'),[a, b] = pos(ev);x.beginPath();x.moveTo(a, b);x.lineTo(a + .1, b + .1);x.stroke();};
  const move = (ev) => {if (!drawing.current) return;ev.preventDefault();const x = cv.current.getContext('2d'),[a, b] = pos(ev);x.lineTo(a, b);x.stroke();setInk((v) => v + 1);};
  const up = () => {drawing.current = false;};
  const clear = () => {const c = cv.current,x = c.getContext('2d');x.save();x.setTransform(1, 0, 0, 1, 0, 0);x.clearRect(0, 0, c.width, c.height);x.restore();setInk(0);};
  return /*#__PURE__*/React.createElement("div", { className: "fixed inset-0 z-50 bg-black/75 grid place-items-center p-4" }, /*#__PURE__*/React.createElement("div", { role: "dialog", "aria-modal": "true", className: "w-full max-w-md rounded-2xl overflow-hidden rise", style: { background: '#f4efe3', color: '#10201a' } }, /*#__PURE__*/
  React.createElement("div", { className: "px-5 pt-5 pb-3 border-b border-[#d8cfbb]" }, /*#__PURE__*/React.createElement("div", { className: "text-[12px] tracking-widest text-[#7a6f58]" }, "\uACC4\uC57D\uC11C"), /*#__PURE__*/React.createElement("h2", { className: "font-head text-[26px] leading-tight" }, T ? T.name : '', " ", s.title), /*#__PURE__*/
  React.createElement("p", { className: "text-[15px] mt-2 leading-relaxed" }, "\uC120\uC218 ", /*#__PURE__*/React.createElement("b", null, name), jo(name, '은', '는').slice(-1) + ' 아래 조건에 동의하며 구단과 계약을 체결한다.'), /*#__PURE__*/
  React.createElement("p", { className: "text-[15px] mt-1 font-bold" }, s.terms)), /*#__PURE__*/
  React.createElement("div", { className: "px-5 pt-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-[#7a6f58] mb-1" }, "\uC120\uC218 \uC11C\uBA85"), /*#__PURE__*/
  React.createElement("canvas", { ref: cv, className: "w-full h-[160px] rounded-xl bg-white border-2 border-dashed border-[#c9bfa8]", style: { touchAction: 'none' }, onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerLeave: up, onPointerCancel: up }), /*#__PURE__*/
  React.createElement("div", { className: "text-[12px] text-[#7a6f58] mt-1" }, sig ? '저장된 서명이에요.\n바꾸려면 지우기를 누르고 다시 서명해 주세요' : '손가락이나 마우스로 서명해 주세요')), /*#__PURE__*/
  React.createElement("div", { className: "grid grid-cols-2 gap-2 p-5" }, /*#__PURE__*/React.createElement("button", { className: "h-12 rounded-xl border border-[#bfb49b] font-bold", onClick: clear }, "\uC9C0\uC6B0\uAE30"), /*#__PURE__*/React.createElement("button", { className: "h-12 rounded-xl font-bold text-white disabled:opacity-40", style: { background: '#1f5c3d' }, disabled: ink < 3, onClick: () => {let u = null;try {u = cv.current.toDataURL('image/png');} catch (_) {}setPhoto(u);} }, sig && ink === 99 ? '이 서명으로 확인' : '서명완료')),
  !s.noCancel && /*#__PURE__*/React.createElement("button", { className: "w-full pb-4 text-[13px] text-[#7a6f58]", onClick: onCancel }, "\uB2E4\uC2DC \uC0DD\uAC01\uD574 \uBCF8\uB2E4")));}

// ---------- 앱 ----------
// ---------- 메인 로비 ----------
const LOBBY_GUIDE = [
'빅이닝 라이프는 한 명의 야구 선수가 되어 만 16세 고교 1학년 봄부터 은퇴식까지의 일생을 직접 써 내려가는 텍스트 기반 야구 커리어 시뮬레이션이에요.',
'한 시즌은 시즌 진행, 연말 결산, 비시즌 캠프, 다음 시즌 준비의 네 단계로 흘러가요. 시즌이 끝나면 성적표와 수상 결과, 연봉 협상, 팬 커뮤니티 반응이 차례로 도착하고, 겨울 캠프에서 집중적으로 키울 세부 능력치 두 가지를 골라요.',
'능력치는 투수라면 구위·제구·피지컬·멘탈, 타자라면 타격·주루·수비·피지컬·멘탈의 세 대분류로 나뉘고, 각 대분류 안에 세부 스탯 세 개가 있어요. 세부 스탯이 오르면 대분류 점수와 OVR이 함께 올라요.',
'중요한 경기의 8회 이후 승부처에서는 타이밍을 맞추는 미니게임이 열려요. 사기가 낮으면 게이지가 빨라지고, 클러치가 높을수록 덜 흔들려요.',
'드래프트, 병역, FA, 해외 진출, 부상과 재활, 사생활 이슈까지 실제 프로 선수가 마주하는 갈림길이 1년에 한 번씩 찾아와요. 정답은 없어요. 어떤 선택을 하느냐에 따라 같은 재능도 전혀 다른 커리어로 이어져요.',
'은퇴하는 순간 통산 WAR와 수상, 스토리 보너스를 합친 커리어 점수가 매겨져요. 여기에 영구결번(+10)과 명예의 전당 헌액(+15) 보너스를 더한 레거시 점수로 주간 랭킹에서 겨뤄요. 랭킹은 KBO·NPB·MLB·CPBL 리그별로 따로 매겨져요. 나만의 선택으로 레거시를 쌓아 랭킹 꼭대기에 도전해 보세요.'];

// [운영자에게] 피드백: 언어별 구글 폼 (zh는 번체 zh-TW 폼)
const FEEDBACK_FORMS = {
  ko: 'https://docs.google.com/forms/d/e/1FAIpQLSdtQY-NCDmMyNj2fJ0Gm3Ah3h7oJCcsV9z0Q8liKL8ox6oGAA/viewform?usp=header',
  en: 'https://docs.google.com/forms/d/e/1FAIpQLSc_WUqrzoAKokL5JvvCv7JPCQqRWauWEwo4uN1JM5arOs4N4Q/viewform?usp=publish-editor',
  es: 'https://docs.google.com/forms/d/e/1FAIpQLSeDUO9UPQ8mUzLSfyrxUu02ng8M36mzxMymAnYwXHPAIscTqg/viewform?usp=publish-editor',
  ja: 'https://docs.google.com/forms/d/e/1FAIpQLSe79_566opDBcqZ7fhoKkNem8VQOBot9WJI3kJwODKz4H_kDg/viewform?usp=publish-editor',
  zh: 'https://docs.google.com/forms/d/e/1FAIpQLScRDVA09eM78EVmcjiPBlScpNlxT3ET-V6LPiJqbyBGJnKAcA/viewform?usp=publish-editor' };
const feedbackUrl = () => FEEDBACK_FORMS[typeof LANG !== 'undefined' ? LANG : 'ko'] || FEEDBACK_FORMS.ko;
// 누르는 순간의 언어로 주소를 정해 새 창으로 연다
function FeedbackLink({ className }) {return /*#__PURE__*/React.createElement("a", { href: feedbackUrl(), target: "_blank", rel: "noopener noreferrer", onClick: (e) => {e.currentTarget.href = feedbackUrl();}, className: className }, "\uC6B4\uC601\uC790\uC5D0\uAC8C");}
const LEGAL = {
  terms: { title: '이용약관', body: [
    '제1조 (목적) 이 약관은 빅이닝 라이프(이하 "서비스")를 이용하는 조건과 절차, 이용자와 운영자의 권리·의무를 정하는 것을 목적으로 한다.',
    '제2조 (서비스의 내용) 서비스는 웹 브라우저에서 무료로 즐기는 텍스트 기반 야구 커리어 시뮬레이션 게임이다. 게임 속 구단은 애칭만 사용하며 실제 구단·선수와 공식적인 관계가 없다. 게임 속 인물과 사건은 모두 허구다.',
    '제3조 (이용 계약) 이용자는 별도의 회원가입 없이 서비스를 이용할 수 있으며, 서비스를 이용하는 것으로 이 약관에 동의한 것으로 본다.',
    '제4조 (게임 데이터) 진행 중인 커리어, 명예의 전당, 설정 값은 이용자의 브라우저 저장소(로컬스토리지)에만 저장된다. 브라우저 데이터를 지우면 기록이 사라질 수 있으므로, 이용자는 백업 코드 기능으로 직접 보관해야 한다.',
    '제5조 (이용자의 의무) 이용자는 주간 랭킹에 타인을 비방하거나 불쾌감을 주는 이름을 등록해서는 안 되며, 서비스의 정상적인 운영을 방해하는 행위를 해서는 안 된다. 운영자는 부적절한 랭킹 기록을 삭제할 수 있다.',
    '제6조 (서비스의 변경과 중단) 운영자는 게임 밸런스 조정, 기능 추가, 점검 등을 위해 서비스 내용을 변경하거나 일시 중단할 수 있다.',
    '제7조 (광고) 서비스에는 운영을 위한 광고가 게재될 수 있다.',
    '제8조 (책임의 제한) 서비스는 무료로 제공되며, 운영자는 브라우저 환경이나 이용자의 기기 문제로 인한 데이터 손실에 대해 책임을 지지 않는다.',
    '부칙 이 약관은 2026년 11월 29일부터 적용한다.'] },
  privacy: { title: '개인정보처리방침', body: [
    '1. 수집하는 개인정보 서비스는 회원가입이 없으며 이름, 연락처, 이메일 같은 개인정보를 수집하지 않는다.',
    '2. 브라우저 저장소(로컬스토리지) 이용 게임 진행 상황, 명예의 전당, 언어·화면 모드 설정은 이용자의 기기 브라우저에만 저장되고 운영자 서버로 전송되지 않는다. 이 정보는 브라우저 설정에서 사이트 데이터를 삭제하면 지워진다.',
    '3. 주간 랭킹 이용자가 직접 랭킹 등록을 선택한 경우에만 선수 이름(최대 8자), 별명, 레거시 점수, 커리어 최고 오버롤, 구단과 등번호, 등록 시각이 Google Firebase(Cloud Firestore) 공용 저장소에 저장되어 다른 이용자에게 공개된다. 실명 대신 닉네임 사용을 권장한다.',
    '4. 백업 코드 백업 코드는 이용자의 기기에서만 만들어지며 운영자에게 전송되지 않는다.',
    '5. 광고와 쿠키 서비스에는 Google AdSense 등 제3자 광고가 게재될 수 있다. 광고 제공자는 쿠키를 사용해 이용자의 방문 기록을 바탕으로 광고를 표시할 수 있으며, 이용자는 브라우저 설정이나 Google 광고 설정에서 맞춤 광고를 끌 수 있다.',
    '6. 아동의 개인정보 서비스는 개인정보를 수집하지 않으므로 별도로 아동의 개인정보를 처리하지 않는다.',
    '7. 피드백 [운영자에게] 버튼은 Google 설문지로 연결된다. 이용자가 그 설문지에 직접 적어 제출한 내용만 Google을 거쳐 운영자에게 전달되며, 게임 기록은 함께 전송되지 않는다.',
    '8. 방침의 변경 이 방침이 바뀌면 서비스 화면을 통해 알린다. 시행일: 2026년 11월 29일'] }
};
function Modal({ title, onClose, children }) {useEffect(() => {const k = (e) => {if (e.key === 'Escape') onClose();};window.addEventListener('keydown', k);return () => window.removeEventListener('keydown', k);}, [onClose]);
  return /*#__PURE__*/React.createElement("div", { className: "fixed inset-0 z-[70] bg-black/70 grid place-items-center p-4", onClick: onClose }, /*#__PURE__*/React.createElement("div", { role: "dialog", "aria-modal": "true", "aria-label": title, className: "card w-full max-w-[26rem] max-h-[85vh] flex flex-col rise", onClick: (e) => e.stopPropagation() }, /*#__PURE__*/
  React.createElement("div", { className: "flex items-center justify-between px-5 py-4 border-b border-line" }, /*#__PURE__*/React.createElement("h2", { className: "font-bold text-[18px]" }, title), /*#__PURE__*/React.createElement("button", { onClick: onClose, className: "h-9 px-3 rounded-full border border-line text-[13px]" }, "\uB2EB\uAE30")), /*#__PURE__*/
  React.createElement("div", { className: "px-5 py-4 overflow-y-auto text-[14px] leading-relaxed space-y-3" }, children)));}
function Footer() {const [m, setM] = useState(null);
  return /*#__PURE__*/React.createElement("footer", { className: "max-w-md mx-auto px-4 pt-8 pb-36 text-center" }, /*#__PURE__*/React.createElement("div", { className: "flex flex-wrap justify-center gap-2" }, [['terms', '이용약관'], ['privacy', '개인정보처리방침']].map(([k, l]) => /*#__PURE__*/React.createElement("button", { key: k, onClick: () => setM(k), className: "h-9 px-3 rounded-full border border-line text-[13px] text-mute" }, l)), /*#__PURE__*/React.createElement(FeedbackLink, { className: "h-9 px-3 rounded-full border border-line text-[13px] text-mute grid place-items-center" })), /*#__PURE__*/
  React.createElement("p", { className: "text-[12px] text-mute mt-4" }, "\xA9 2026 \uBE45\uC774\uB2DD \uB77C\uC774\uD504 \xB7 \uAC8C\uC784 \uC18D \uAD6C\uB2E8\xB7\uC778\uBB3C\xB7\uC0AC\uAC74\uC740 \uBAA8\uB450 \uD5C8\uAD6C\uC774\uBA70 \uC2E4\uC81C\uC640 \uAD00\uACC4\uC5C6\uC2B5\uB2C8\uB2E4."),
  m && /*#__PURE__*/React.createElement(Modal, { title: LEGAL[m].title, onClose: () => setM(null) }, LEGAL[m].body.map((p, i) => /*#__PURE__*/React.createElement("p", { key: i }, p))));}
function Fold({ title, first, children }) {const [o, setO] = useState(false);
  return /*#__PURE__*/React.createElement("section", { className: `card ${first ? 'mt-8' : 'mt-3'}` }, /*#__PURE__*/React.createElement("button", { className: "w-full flex items-center justify-between gap-3 px-5 py-4 text-left", "aria-expanded": o, onClick: () => setO(!o) }, /*#__PURE__*/React.createElement("h2", { className: "font-bold text-[17px]" }, title), /*#__PURE__*/React.createElement("span", { className: "text-mute text-[13px] shrink-0" }, o ? '접기 ▴' : '펼치기 ▾')),
  o && /*#__PURE__*/React.createElement("div", { className: "px-5 pb-5 -mt-1" }, children));}
const LOBBY_FAQ = [
['진행 상황은 어디에 저장되나요?', '이 기기의 브라우저에 자동으로 저장돼요. 다른 기기나 브라우저로 옮기려면 명예의 전당 화면의 데이터 백업 코드를 복사해 붙여넣으면 돼요.'],
['명예의 전당에는 어떻게 오르나요?', '명예의 전당은 실제로 있는 MLB(쿠퍼스타운), NPB(야구전당), CPBL(대만 야구 명인당)에만 있어요. 그 리그 1군에서 10시즌 이상 뛰고 은퇴하면 5년 뒤부터 투표를 받고, 75% 이상 득표하면 헌액돼요. 헌액되면 레거시 점수 +15점이에요.'],
['영구결번을 받으려면 어떻게 해야 하나요?', '한 구단에서 15시즌 이상 뛰면서 큰 공헌을 남겨야 해요. FA 이적, 만 22세 이후 트레이드, 방출을 겪으면 그 구단의 영구결번 자격을 잃어요. 해외 진출과 만 22세 전 트레이드는 인정돼요.'],
['레전드 키우기 모드는 무엇이 다른가요?', '고교 과정 없이 전설적인 선수의 지명 당시 나이와 정해진 능력치로 시작해요. 지명 구단과 라운드, 순위를 직접 고르고 드래프트 중계에서 바로 프로에 데뷔해요. 이 모드에서는 영구결번 번호도 자유롭게 달 수 있어요.'],
['승부처 미니게임은 어떻게 하나요?', '게이지가 목표 구간에 들어왔을 때 버튼을 누르면 돼요. 사기가 낮으면 게이지가 빨라지고, 클러치가 높을수록 덜 흔들려요.'],
['초기 능력치는 몇 번까지 다시 굴릴 수 있나요?', '커리어 모드에서는 3번까지 다시 굴릴 수 있어요. 레전드 키우기 모드는 능력치가 잠겨 있어 다시 굴릴 수 없어요.'],
['MLB 모드는 어떻게 시작하나요?', '[게임 시작 → 새로 시작]에서 MLB를 고르면 돼요. WBC 20개국 중 출신 국적을 고르면 국적에 맞는 입단 루트(드래프트 또는 국제 아마추어 계약)가 자동으로 정해져요. 금액은 달러로, 구속은 마일(mph)로 함께 표기돼요.'],
['해외 무대에도 갈 수 있나요?', 'KBO에서 실력을 증명하면 포스팅이나 FA로 메이저리그와 일본 프로야구에 도전할 수 있어요. 해외 진출은 영구결번 자격을 잃지 않아요.'],
['언어나 화면 밝기는 어디서 바꾸나요?', '화면 오른쪽 위의 🌐 버튼에서 5개 언어 중 하나를 고르고, 옆의 버튼에서 시스템·라이트·다크 모드를 고를 수 있어요.']];

const LOBBY_NEWS = [['2026년 12월 2일', ['⚾ 빅이닝 라이프 정식 오픈']]];
function RankTop3({ onMore }) {const b = useRank(0);
  return /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-8" }, /*#__PURE__*/React.createElement("div", { className: "flex justify-between items-baseline" }, /*#__PURE__*/React.createElement("h2", { className: "font-bold text-[17px]" }, "\uD83C\uDFC5 \uC774\uBC88 \uC8FC \uB7AD\uD0B9 TOP 3")), /*#__PURE__*/
  React.createElement(RankFail, { b: b }), !(b && b.src === 'none') && /*#__PURE__*/React.createElement(RankList, { b: b, n: 3 }), /*#__PURE__*/
  React.createElement("button", { className: "mt-3 text-[13px] text-gold font-bold", onClick: onMore }, "\uC804\uCCB4 \uB7AD\uD0B9 \uBCF4\uAE30 \u203A"));}
// [⚾ 게임 시작] → 새로 시작 / 이어하기 / 코드 붙여넣기
function StartPick({ hasSave, onNew, onLoad, onCode, onClose }) {const [paste, setPaste] = useState(false),[code, setCode] = useState(''),[msg, setMsg] = useState(''),[busy, setBusy] = useState(false);
  const go = async () => {setBusy(true);setMsg('');try {const id = csParse(code);let d;
      if (id) {const x = await csPull(id);if (!x) {setMsg('이 코드로 저장된 기록을 찾지 못했어요. 코드를 다시 확인해 주세요.');setBusy(false);return;}d = await readSaveCode(x.d);csSet(id);try {localStorage.setItem('mdrn_save_ts', String(x.at || Date.now()));} catch (e) {}} else d = await readSaveCode(code);
      const r = onCode(d);if (r) setMsg(r);} catch (e) {setMsg(e && (e.message === 'nofb' || e.code) ? csErr(e) : e && e.message === 'nozip' ? '이 브라우저는 압축 코드를 풀 수 없어요. 최신 브라우저에서 다시 시도해 주세요.' : '코드가 올바르지 않아요. 처음부터 끝까지 빠짐없이 붙여넣어 주세요.');}setBusy(false);};
  const Opt = ({ ic, t, s, onClick, dis }) => /*#__PURE__*/React.createElement("button", { disabled: dis, onClick: onClick, className: "choice !flex items-center gap-3 disabled:opacity-40" }, /*#__PURE__*/React.createElement("span", { "aria-hidden": "true", className: "text-[26px] w-9 text-center" }, ic), /*#__PURE__*/React.createElement("span", { className: "flex-1 min-w-0" }, /*#__PURE__*/React.createElement("span", { className: "block font-bold text-[16px]" }, t), /*#__PURE__*/React.createElement("span", { className: "block text-[13px] text-mute mt-0.5" }, s)));
  return /*#__PURE__*/React.createElement(Modal, { title: "\uAC8C\uC784 \uC2DC\uC791", onClose: onClose },
  !paste ? /*#__PURE__*/React.createElement("div", { className: "space-y-2.5" }, /*#__PURE__*/React.createElement(Opt, { ic: "\uD83C\uDD95", t: "\uC0C8\uB85C \uC2DC\uC791", s: "\uBAA8\uB4DC\uB97C \uACE8\uB77C \uC0C8 \uCEE4\uB9AC\uC5B4\uB97C \uC2DC\uC791\uD574\uC694", onClick: onNew }), /*#__PURE__*/
  React.createElement(Opt, { ic: "\u25B6\uFE0F", t: "\uC774\uC5B4\uD558\uAE30", s: hasSave ? '이 기기에 저장된 커리어를 이어서 해요' : '이 기기에 저장된 커리어가 없어요', dis: !hasSave, onClick: onLoad }), /*#__PURE__*/
  React.createElement(Opt, { ic: "\uD83D\uDCCB", t: "\uCF54\uB4DC\uB85C \uC774\uC5B4\uD558\uAE30", s: "10\uC790\uB9AC \uC774\uC5B4\uD558\uAE30 \uCF54\uB4DC\uB098 \uC138\uC774\uBE0C \uCF54\uB4DC\uB85C \uB2E4\uB978 \uBE0C\uB77C\uC6B0\uC800\u00B7\uAE30\uAE30\uC758 \uCEE4\uB9AC\uC5B4\uB97C \uC774\uC5B4\uC694", onClick: () => setPaste(true) })) : /*#__PURE__*/
  React.createElement("div", null, /*#__PURE__*/React.createElement("p", { className: "text-[14px]" }, "[\u2630 \uBA54\uB274 \u2192 \uC774\uC5B4\uD558\uAE30 \uCF54\uB4DC]\uC758 10\uC790\uB9AC \uCF54\uB4DC(\uC608: ABCDE-23456)\uB098, [\uC138\uC774\uBE0C \uCF54\uB4DC \uC0DD\uC131]\uC73C\uB85C \uBCF5\uC0AC\uD55C \uAE34 \uCF54\uB4DC\uB97C \uB123\uC5B4 \uC8FC\uC138\uC694."), /*#__PURE__*/
  React.createElement("textarea", { autoFocus: true, value: code, onChange: (e) => setCode(e.target.value), placeholder: "\uC774\uC5B4\uD558\uAE30 \uCF54\uB4DC \uB610\uB294 \uC138\uC774\uBE0C \uCF54\uB4DC", className: "w-full h-28 mt-3 rounded-xl bg-black/20 border border-line p-2 text-[12px] font-num outline-none focus:border-stitch" }),
  msg && /*#__PURE__*/React.createElement("p", { className: "text-[13px] mt-2 text-[#ff9a8f]" }, msg), /*#__PURE__*/
  React.createElement("div", { className: "grid grid-cols-2 gap-2 mt-3" }, /*#__PURE__*/React.createElement("button", { className: "btn btn-g", onClick: () => {setPaste(false);setMsg('');} }, "\uB4A4\uB85C"), /*#__PURE__*/React.createElement("button", { className: "btn btn-p", disabled: !code.trim() || busy, onClick: go }, busy ? '불러오는 중…' : '이어서 플레이')))
  );}
function Lobby({ onStart, onHall, onLoad, hasSave, onCode, saveErr }) {const [pick, setPick] = useState(false);
  const H = Object.entries(ARCH).filter(([, a]) => a.type === 'H'),P = Object.entries(ARCH).filter(([, a]) => a.type === 'P');
  const Arch = ({ list, t }) => /*#__PURE__*/React.createElement("div", { className: "mt-3" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] font-bold text-gold" }, t), /*#__PURE__*/React.createElement("ul", { className: "mt-1.5 space-y-2" }, list.map(([k, a]) => /*#__PURE__*/React.createElement("li", { key: k, className: "rounded-xl bg-black/20 px-3 py-2" }, /*#__PURE__*/React.createElement("div", { className: "font-bold text-[14px]" }, a.name), /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, a.desc), /*#__PURE__*/React.createElement("div", { className: "text-[12px] text-mute" }, "\uAC15\uC810 ", a.main.map((x) => LABEL[x]).join('·'))))));
  return /*#__PURE__*/React.createElement("div", { className: "min-h-screen" }, pick && /*#__PURE__*/React.createElement(StartPick, { hasSave: hasSave, onClose: () => setPick(false), onNew: () => {setPick(false);onStart();}, onLoad: () => {setPick(false);onLoad();}, onCode: onCode }), /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement(LiveBoard, null), /*#__PURE__*/React.createElement(SaveNotice, { err: saveErr }), /*#__PURE__*/
  React.createElement("div", { className: "mt-8" }, /*#__PURE__*/React.createElement("img", { src: GAME_LOGO, alt: "\uBE45\uC774\uB2DD \uB77C\uC774\uD504", width: 360, height: 360, decoding: "async", className: "game-logo block mx-auto h-auto w-[min(52vw,200px)]" })), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[clamp(28px,10vw,46px)] leading-[1.05] mt-6 whitespace-nowrap text-center game-title" }, "\uBE45\uC774\uB2DD \uB77C\uC774\uD504"), /*#__PURE__*/
  React.createElement("p", { className: "mt-3 text-center leading-relaxed" }, /*#__PURE__*/React.createElement("span", { className: "block text-[16px] font-bold text-gold" }, "\uC778\uC0DD\uC758 \uBE45\uC774\uB2DD\uC744 \uB9CC\uB4E4\uC5B4\uB77C"), /*#__PURE__*/React.createElement("span", { className: "block mt-1 text-[15px] text-balance" }, "\uBB34\uBA85\uC758 \uC720\uB9DD\uC8FC\uC5D0\uC11C, \uB4F1\uBC88\uD638\uAC00 \uC601\uC6D0\uD788 \uB0A8\uB294 \uADF8\uB0A0\uAE4C\uC9C0.")), /*#__PURE__*/
  React.createElement("div", { className: "space-y-2.5 mt-6" }, /*#__PURE__*/
  hasSave && /*#__PURE__*/React.createElement("button", { className: "btn btn-p", onClick: onLoad }, "\u25B6\uFE0F \uC774\uC5B4\uD558\uAE30"), /*#__PURE__*/React.createElement("button", { className: hasSave ? "btn btn-g" : "btn btn-p", onClick: () => setPick(true) }, "\u26BE \uAC8C\uC784 \uC2DC\uC791"), /*#__PURE__*/
  React.createElement("button", { className: "btn btn-g", onClick: onHall }, "\uD83C\uDFC6 \uBA85\uC608\uC758 \uC804\uB2F9 \xB7 \uB7AD\uD0B9 \uBCF4\uAE30")), /*#__PURE__*/
  React.createElement(RankTop3, { onMore: onHall }), /*#__PURE__*/
  React.createElement(Fold, { title: "\uAC8C\uC784 \uC18C\uAC1C \uBC0F \uD50C\uB808\uC774 \uAC00\uC774\uB4DC" }, /*#__PURE__*/React.createElement("div", { className: "mt-2 space-y-2.5 text-[14px] leading-relaxed text-[#c9d6cc]" }, LOBBY_GUIDE.map((p, i) => /*#__PURE__*/React.createElement("p", { key: i }, p))), /*#__PURE__*/
  React.createElement("div", { className: "grid grid-cols-4 gap-2 mt-4 text-center text-[13px] text-mute" }, ['시즌', '결산', '캠프', '준비'].map((s, i) => /*#__PURE__*/React.createElement("div", { key: s, className: "rounded-xl border border-line py-2" }, /*#__PURE__*/React.createElement("div", { className: "font-num text-chalk text-lg" }, i + 1), s)))), /*#__PURE__*/
  React.createElement(Fold, { title: "\uD22C\uC218\xB7\uD0C0\uC790 8\uC885 \uC544\uD0A4\uD0C0\uC785 \uACF5\uB7B5 \uC694\uC57D" }, /*#__PURE__*/
  React.createElement("p", { className: "mt-2 text-[14px] leading-relaxed text-[#c9d6cc]" }, "\uD50C\uB808\uC774 \uC2A4\uD0C0\uC77C\uC740 \uD0C0\uC790 4\uC885, \uD22C\uC218 4\uC885\uC774\uC5D0\uC694. \uC720\uD615\uB9C8\uB2E4 \uAC15\uC810 \uC2A4\uD0EF \uC138 \uAC1C\uAC00 \uC815\uD574\uC838 \uC788\uACE0, \uBE44\uC2DC\uC98C \uCEA0\uD504\uC5D0\uC11C \uAC15\uC810 \uC2A4\uD0EF\uC744 \uD6C8\uB828\uD558\uBA74 \uCD94\uAC00 \uBCF4\uB108\uC2A4\uB97C \uBC1B\uC544\uC694. \uC57D\uC810 \uC2A4\uD0EF\uC740 \uD6C8\uB828 \uD6A8\uC728\uC774 \uB0AE\uC73C\uB2C8, \uAC15\uC810\uC744 \uD655\uC2E4\uD788 \uD0A4\uC6B0\uBA74\uC11C \uCF54\uCE58 \uCD94\uCC9C \uD30C\uD2B8\uB85C \uBE48\uD2C8\uC744 \uBA54\uC6B0\uB294 \uAC83\uC774 \uAE30\uBCF8 \uACF5\uB7B5\uC774\uC5D0\uC694."), /*#__PURE__*/
  React.createElement(Arch, { list: H, t: "\uD0C0\uC790" }), /*#__PURE__*/React.createElement(Arch, { list: P, t: "\uD22C\uC218" }), /*#__PURE__*/
  React.createElement("p", { className: "mt-3 text-[13px] leading-relaxed text-mute" }, "\uAC70\uD3EC\uB294 \uC0BC\uC9C4\uC774, \uD30C\uC774\uC5B4\uBCFC\uB7EC\uB294 \uBCFC\uB137\uC774 \uB298\uC5B4\uB098\uB294 \uB300\uC2E0 \uD55C \uBC29\uACFC \uD0C8\uC0BC\uC9C4\uC774 \uD655\uC2E4\uD574\uC694. \uC545\uBC14\uB9AC\uB294 \uB0B4\uC57C \uC5B4\uB290 \uC790\uB9AC\uB4E0 \uC18C\uD654\uD574 \uC8FC\uC804 \uACF5\uBC31\uB9C8\uB2E4 \uAE30\uD68C\uB97C \uC7A1\uACE0, \uB545\uBCFC \uBA38\uC2E0\uC740 \uD22C\uC2EC\uC73C\uB85C \uBCD1\uC0B4\uC744 \uB9CC\uB4E4\uC5B4 \uB0B4\uC694. \uD074\uB7EC\uCE58\uB294 \uBAA8\uB4E0 \uC720\uD615\uC758 \uACF5\uD1B5 \uC2A4\uD0EF\uC73C\uB85C, \uC2B9\uBD80\uCC98 \uBBF8\uB2C8\uAC8C\uC784\uACFC \uC0AC\uAE30 \uC548\uC815\uC5D0 \uC601\uD5A5\uC744 \uC918\uC694.")), /*#__PURE__*/
  React.createElement(Fold, { title: "\uC790\uC8FC \uBB3B\uB294 \uC9C8\uBB38" }, /*#__PURE__*/React.createElement("dl", { className: "space-y-3" }, LOBBY_FAQ.map(([q, a]) => /*#__PURE__*/React.createElement("div", { key: q }, /*#__PURE__*/React.createElement("dt", { className: "font-bold text-[14px]" }, "Q. ", q), /*#__PURE__*/React.createElement("dd", { className: "text-[14px] leading-relaxed text-[#c9d6cc] mt-0.5" }, a))))), /*#__PURE__*/
  React.createElement(Fold, { title: "\uC5C5\uB370\uC774\uD2B8 \uC18C\uC2DD" }, LOBBY_NEWS.map(([d, l]) => /*#__PURE__*/React.createElement("div", { key: d }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] font-bold text-gold" }, d), /*#__PURE__*/React.createElement("ul", { className: "mt-1.5 space-y-1 text-[14px] text-[#c9d6cc] list-disc pl-5" }, l.map((x) => /*#__PURE__*/React.createElement("li", { key: x }, x))))))

  ), /*#__PURE__*/React.createElement(Footer, null));}
function HallScreen({ hall, onBack, onImported }) {const [open, setOpen] = useState(-1);
  return /*#__PURE__*/React.createElement("div", { className: "min-h-screen" }, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("button", { className: "text-mute mt-12", onClick: onBack }, "\u2190 \uB85C\uBE44\uB85C"), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[34px] mt-2" }, "\uBA85\uC608\uC758 \uC804\uB2F9 \xB7 \uB7AD\uD0B9"),
  hall.hof.length > 0 ? /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, "\uB098\uC758 \uBA85\uC608\uC758 \uC804\uB2F9"), /*#__PURE__*/React.createElement("ul", { className: "mt-2 space-y-1.5 text-[15px]" }, hall.hof.slice().reverse().map((h, i) => /*#__PURE__*/React.createElement("li", { key: i }, /*#__PURE__*/React.createElement("button", { className: "w-full flex justify-between gap-2 text-left", onClick: () => setOpen(open === i ? -1 : i) }, /*#__PURE__*/React.createElement("span", { className: "truncate flex items-center gap-2" }, /*#__PURE__*/React.createElement(AvatarBust, { look: h.look || avDefault(h.name), tid: h.team, c1: h.team && TEAM[h.team] ? TEAM[h.team].c1 : '#2f6b4f', c2: h.team && TEAM[h.team] ? TEAM[h.team].c2 : '#e9c25b', age: h.age || 36, size: 30, round: true }), /*#__PURE__*/React.createElement("span", { className: "truncate" }, h.name, " ", /*#__PURE__*/React.createElement("span", { className: "text-mute" }, "\"", h.nick, "\""))), /*#__PURE__*/React.createElement("span", { className: "font-num shrink-0" }, h.team ? teamName(h.team) : '', " #", h.no, " \xB7 ", h.legacy, "\uC810 ", open === i ? '▴' : '▾')),
  open === i && /*#__PURE__*/React.createElement("div", { className: "card p-3 mt-1.5" }, h.parts ? /*#__PURE__*/React.createElement(LegacyParts, { parts: h.parts, total: h.legacy }) : /*#__PURE__*/React.createElement("p", { className: "text-[13px] text-mute" }, "\uC774 \uAE30\uB85D\uC740 \uC0C1\uC138 \uB0B4\uC5ED \uAE30\uB2A5 \uC774\uC804\uC5D0 \uC800\uC7A5\uB3FC \uCD1D\uC810 ", h.legacy, "\uC810\uB9CC \uB0A8\uC544 \uC788\uC5B4\uC694."))))), /*#__PURE__*/React.createElement("p", { className: "text-[12px] text-mute mt-2" }, "\uC774\uB984\uC744 \uB204\uB974\uBA74 \uB808\uAC70\uC2DC \uC0C1\uC138 \uB0B4\uC5ED\uC774 \uBCF4\uC5EC\uC694.")) : /*#__PURE__*/
  React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, "\uB098\uC758 \uBA85\uC608\uC758 \uC804\uB2F9"), /*#__PURE__*/React.createElement("p", { className: "text-[14px] text-mute mt-1" }, "\uC544\uC9C1 \uD5CC\uC561\uB41C \uC120\uC218\uAC00 \uC5C6\uC5B4\uC694.", '\n', "MLB\xB7NPB\xB7CPBL \uBA85\uC608\uC758 \uC804\uB2F9\uC5D0 \uD5CC\uC561\uB418\uBA74 \uC774\uACF3\uC5D0 \uC774\uB984\uC774 \uC0C8\uACA8\uC838\uC694.")),
  Object.keys(hall.retired).length > 0 && /*#__PURE__*/React.createElement("section", { className: "card p-4 mt-4" }, /*#__PURE__*/React.createElement("h3", { className: "font-bold" }, "\uAD6C\uB2E8\uBCC4 \uC601\uAD6C\uACB0\uBC88"), /*#__PURE__*/React.createElement("ul", { className: "mt-2 space-y-1 text-[14px]" }, Object.entries(hall.retired).map(([t, l]) => l.map((x, i) => /*#__PURE__*/React.createElement("li", { key: t + i, className: "flex justify-between" }, /*#__PURE__*/React.createElement("span", null, TEAM[t] ? teamName(t) : t), /*#__PURE__*/React.createElement("span", { className: "font-num" }, "#", x.no, " ", x.name, " \xB7 ", x.year)))))), /*#__PURE__*/
  React.createElement(RankBoard, null), /*#__PURE__*/
  React.createElement(BackupBox, { onImported: onImported })
  ), /*#__PURE__*/React.createElement(Footer, null));}
const LG_MODE = { MLB: { h: '🇺🇸 MLB · 플레이 방식 선택', s: '어떤 방식으로 빅리그 전설을 써 내려갈까요?', c: '나만의 선수를 만들고 WBC 20개국 중 출신 국적을 골라요.\n모드 1: 국적별 입단 루트 (만 16세)\n모드 2: MLB 1라운더 Top 10 픽 데뷔 (만 18세)' },
  NPB: { h: '🇯🇵 NPB · 플레이 방식 선택', s: '어떤 방식으로 일본 야구의 전설을 써 내려갈까요?', c: '일본 국적 선수를 만들어요.\n모드 1: 고교 1학년부터 고시엔 도전 → 드래프트 (만 16세)\n모드 2: 원하는 구단 드래프트 1순위 지명 (만 18세)' },
  CPBL: { h: '🇹🇼 CPBL · 플레이 방식 선택', s: '어떤 방식으로 대만 야구의 전설을 써 내려갈까요?', c: '대만 국적 선수를 만들어요.\n모드 1: 고교 1학년부터 시작 → 드래프트 (만 16세)\n모드 2: 원하는 구단 드래프트 1라운드 지명 (만 18세)' } };
function PlayModePick({ onCareer, onLegend, onBack, league }) {
  if (LG_MODE[league]) return /*#__PURE__*/React.createElement("div", { className: "min-h-screen" }, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("button", { className: "text-mute mt-12", onClick: onBack }, "\u2190 \uB9AC\uADF8 \uB2E4\uC2DC \uACE0\uB974\uAE30"), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[34px] mt-2" }, LG_MODE[league].h), /*#__PURE__*/React.createElement("p", { className: "text-mute" }, LG_MODE[league].s), /*#__PURE__*/
  React.createElement("div", { className: "space-y-3 mt-5" }, /*#__PURE__*/
  React.createElement("button", { className: "choice !p-5", onClick: onCareer }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uC815\uD1B5 \uCEE4\uB9AC\uC5B4"), /*#__PURE__*/React.createElement("div", { className: "font-bold text-[20px] mt-0.5" }, "\uCEE4\uB9AC\uC5B4 \uBAA8\uB4DC"), /*#__PURE__*/
  React.createElement("div", { className: "text-[14px] text-mute mt-1.5" }, LG_MODE[league].c)), /*#__PURE__*/
  React.createElement("button", { className: "choice !p-5 relative", onClick: onLegend }, /*#__PURE__*/React.createElement("span", { className: "absolute top-3 right-3 badge !py-0.5 !px-2 !text-[12px] inline-flex items-center gap-1" }, /*#__PURE__*/React.createElement(Lock, { s: 11 }), "\uACF5\uAC1C \uC608\uC815"), /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uC989\uC2DC \uB4DC\uB798\uD504\uD2B8"), /*#__PURE__*/React.createElement("div", { className: "font-bold text-[20px] mt-0.5" }, "\uD83D\uDC51 \uB808\uC804\uB4DC \uD0A4\uC6B0\uAE30 \uBAA8\uB4DC"), /*#__PURE__*/
  React.createElement("div", { className: "text-[14px] text-mute mt-1.5" }, "\uD83D\uDD12 \uACF5\uAC1C \uC608\uC815 (\uC740\uD1F4 \uB808\uC804\uB4DC \uC5C5\uB370\uC774\uD2B8 \uC900\uBE44 \uC911)")))
  ));
  return /*#__PURE__*/React.createElement("div", { className: "min-h-screen" }, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("button", { className: "text-mute mt-12", onClick: onBack }, "\u2190 \uB9AC\uADF8 \uB2E4\uC2DC \uACE0\uB974\uAE30"), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[34px] mt-2" }, "\uD50C\uB808\uC774 \uBC29\uC2DD \uC120\uD0DD"), /*#__PURE__*/React.createElement("p", { className: "text-mute" }, "\uC5B4\uB5A4 \uBC29\uC2DD\uC73C\uB85C \uC804\uC124\uC744 \uC368 \uB0B4\uB824\uAC08\uAE4C\uC694?"), /*#__PURE__*/
  React.createElement("div", { className: "space-y-3 mt-5" }, /*#__PURE__*/
  React.createElement("button", { className: "choice !p-5", onClick: onCareer }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uC815\uD1B5 \uCEE4\uB9AC\uC5B4"), /*#__PURE__*/React.createElement("div", { className: "font-bold text-[20px] mt-0.5" }, "\uCEE4\uB9AC\uC5B4 \uBAA8\uB4DC"), /*#__PURE__*/
  React.createElement("div", { className: "text-[14px] text-mute mt-1.5" }, "\uB098\uB9CC\uC758 \uC120\uC218\uB97C \uC9C1\uC811 \uB9CC\uB4E4\uACE0 \uC8FC\uC0AC\uC704\uB85C \uCD08\uAE30 \uB2A5\uB825\uCE58\uB97C \uAD74\uB824\uC694.", '\n', "\uBAA8\uB4DC 1: \uACE0\uAD50 1\uD559\uB144\uBD80\uD130 \uC2DC\uC791 (\uB9CC 16\uC138)", '\n', "\uBAA8\uB4DC 2: \uC6D0\uD558\uB294 \uAD6C\uB2E8 1\uB77C\uC6B4\uB354 \uB370\uBDD4 (\uB9CC 18\uC138)")), /*#__PURE__*/
  React.createElement("button", { className: "choice !p-5", onClick: onLegend }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-gold font-bold" }, "\uC989\uC2DC \uB4DC\uB798\uD504\uD2B8"), /*#__PURE__*/React.createElement("div", { className: "font-bold text-[20px] mt-0.5" }, "\uD83D\uDC51 \uB808\uC804\uB4DC \uD0A4\uC6B0\uAE30 \uBAA8\uB4DC"), /*#__PURE__*/
  React.createElement("div", { className: "text-[14px] text-mute mt-1.5" }, "\uACE0\uAD50 \uACFC\uC815\uC744 \uAC74\uB108\uB6F0\uACE0 \uC804\uC124\uC801\uC778 \uC120\uC218\uC758 \uC9C0\uBA85 \uB2F9\uC2DC \uB098\uC774\uC640 \uACE0\uC815 \uB2A5\uB825\uCE58\uB85C \uC2DC\uC791\uD574\uC694.", '\n', "\uC9C0\uBA85 \uAD6C\uB2E8\xB7\uB77C\uC6B4\uB4DC\xB7\uC21C\uC704\uB97C \uC9C1\uC811 \uC815\uD558\uACE0 \uB4DC\uB798\uD504\uD2B8 \uC911\uACC4\uC5D0\uC11C \uBC14\uB85C \uB370\uBDD4\uD574\uC694.")))
  ));}
function LegendPick({ onBack, onPick }) {const [ty, setTy] = useState(null);const legType = (x) => x.convert ? 'H' : x.type,list = LEGEND_PRESETS.filter((x) => legType(x) === ty);
  return /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("button", { className: "text-mute mt-12", onClick: ty ? () => setTy(null) : onBack }, ty ? '← 타자/투수 다시 고르기' : '← 플레이 방식 다시 고르기'), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[34px] mt-2" }, "\uD83D\uDC51 \uB808\uC804\uB4DC \uD0A4\uC6B0\uAE30"), /*#__PURE__*/React.createElement("p", { className: "text-mute" }, "\uC5B4\uB5A4 \uB808\uC804\uB4DC\uC758 \uCEE4\uB9AC\uC5B4\uB97C \uB2E4\uC2DC \uC368 \uBCFC\uAE4C\uC694?"),
  !ty ? /*#__PURE__*/React.createElement(Section, { title: "\uD0C0\uC790 / \uD22C\uC218 \uACE0\uB974\uAE30" }, /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-2 gap-2" }, [['H', /*#__PURE__*/React.createElement("span", { className: "inline-flex items-center justify-center gap-1.5" }, /*#__PURE__*/React.createElement(BatIcon, null), /*#__PURE__*/React.createElement("span", null, "타자 레전드"))], ['P', '⚾ 투수 레전드']].map(([k, lb]) => /*#__PURE__*/React.createElement("button", { key: k, onClick: () => setTy(k), className: "choice !py-5 text-center font-bold text-[19px]" }, lb)))) : /*#__PURE__*/
  React.createElement(Section, { title: ty === 'H' ? '타자 레전드' : '투수 레전드' }, /*#__PURE__*/React.createElement("div", { className: "space-y-2" }, list.map((x) => /*#__PURE__*/React.createElement("button", { key: x.id, onClick: () => onPick(x.id), className: "choice !py-4 flex items-center justify-between" }, /*#__PURE__*/React.createElement("span", { className: "font-bold text-[19px]" }, x.name), /*#__PURE__*/React.createElement("span", { className: "text-mute", "aria-hidden": "true" }, "\u203A")))))
  );}
function LegendSetup({ onBack, onDone }) {
  const [id, setId] = useState(null);
  if (!id) return /*#__PURE__*/React.createElement(LegendPick, { onBack: onBack, onPick: setId });
  return /*#__PURE__*/React.createElement(LegendSetup2, { key: id, id: id, onBack: () => setId(null), onDone: onDone });}
// 20261202n: 타자 레전드 아이콘 — 크리켓 배트 이모지(🏏) 대신 직접 그린 야구방망이 (원목 + 검정 그립, 손잡이 위)
function BatIcon() {
  const h = React.createElement;
  return h("svg", { viewBox: "0 0 64 64", width: "1.25em", height: "1.25em", "aria-hidden": "true", style: { display: "inline-block", flex: "none" } },
  h("defs", null, h("linearGradient", { id: "batWoodGrad", x1: "0", y1: "0", x2: "0", y2: "1" },
  h("stop", { offset: "0", stopColor: "#f6d6a0" }), h("stop", { offset: ".55", stopColor: "#d9a05a" }), h("stop", { offset: "1", stopColor: "#a8692c" }))),
  h("g", { transform: "rotate(135 32 32) translate(32 32) scale(1.42 -1.42) translate(-32 -32)" },
  h("path", { d: "M8.5,30.5 L23,30.3 C33,29.8 40,26.4 51.5,26.2 A5.8,5.8 0 0 1 51.5,37.8 C40,37.6 33,34.2 23,33.7 L8.5,33.5 Z", fill: "url(#batWoodGrad)", stroke: "#4a2a10", strokeWidth: "1.4", strokeLinejoin: "round" }),
  h("rect", { x: "8.5", y: "30.3", width: "12", height: "3.4", fill: "#222" }),
  h("path", { d: "M11 30.3v3.4M14 30.3v3.4M17 30.3v3.4", stroke: "#555", strokeWidth: ".8" }),
  h("ellipse", { cx: "7", cy: "32", rx: "2.6", ry: "4.2", fill: "#3a2410", stroke: "#4a2a10", strokeWidth: "1" }),
  h("path", { d: "M30 31.2 C38 30 44 28.4 52 28.4", stroke: "#fff", strokeOpacity: ".55", strokeWidth: "1.3", fill: "none", strokeLinecap: "round" })));
}
function LegendSetup2({ id, onBack, onDone }) {
  const L = LEGEND_BY[id],x = L;
  const [name, setName] = useState(L.name),[team, setTeam] = useState(null),[round, setRound] = useState(1),[slot, setSlot] = useState(1),[rec, setRec] = useState(false);
  const LR = dispMap(L.r),ov = ovr({ type: L.type, r: LR }),overall = (round - 1) * 10 + slot;
  const ok = name.trim() && team;const C = L.major || [];
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Main, null, /*#__PURE__*/
  React.createElement("button", { className: "text-mute mt-12", onClick: onBack }, "\u2190 \uB2E4\uB978 \uB808\uC804\uB4DC \uACE0\uB974\uAE30"), /*#__PURE__*/
  React.createElement("h1", { className: "font-head text-[34px] mt-2" }, "\uD83D\uDC51 \uB808\uC804\uB4DC \uD0A4\uC6B0\uAE30"), /*#__PURE__*/React.createElement("p", { className: "text-mute" }, "\uC804\uC124\uC758 \uCD9C\uBC1C\uC810\uC744 \uACE0\uB974\uACE0, \uB4DC\uB798\uD504\uD2B8 \uC870\uAC74\uC744 \uC815\uD55C\uB2E4."), /*#__PURE__*/React.createElement("p", { className: "text-[13px] text-gold mt-1" }, "\uB808\uC804\uB4DC \uD0A4\uC6B0\uAE30 \uAE30\uB85D\uC740 \uC8FC\uAC04 \uB7AD\uD0B9\uC5D0 \uB4F1\uB85D\uB418\uC9C0 \uC54A\uC544\uC694."), /*#__PURE__*/
  React.createElement(Section, { title: "\uB808\uC804\uB4DC \uC120\uC218" }, /*#__PURE__*/React.createElement("div", { className: "choice on relative" },
  C.length > 0 && /*#__PURE__*/React.createElement("button", { type: "button", onClick: () => setRec((v) => !v), "aria-expanded": rec, className: "absolute top-2.5 right-2.5 badge !py-0.5 !px-2 !text-[12px]" }, "\uD83D\uDCDC \uC8FC\uC694 \uAE30\uB85D ", rec ? '▴' : '▾'), /*#__PURE__*/
  React.createElement("div", { className: "flex gap-3" }, /*#__PURE__*/React.createElement("div", { className: "shrink-0" }, /*#__PURE__*/React.createElement(AvatarBust, { look: x.look, tid: team, c1: team ? TEAM[team].c1 : '#2f6b4f', c2: team ? TEAM[team].c2 : '#e9c25b', age: x.draftAge, size: 64 })), /*#__PURE__*/React.createElement("div", { className: "flex-1 min-w-0" }, /*#__PURE__*/
  React.createElement("div", { className: "font-bold text-[17px] pr-28" }, x.name), /*#__PURE__*/
  React.createElement("div", { className: "text-[13px] text-mute mt-0.5" }, x.desc), /*#__PURE__*/
  React.createElement("div", { className: "text-[13px] mt-1" }, `${x.draftType} 지명 · 만 ${x.draftAge}세 데뷔 · ${POS[x.pos]} · ${handLabel(x)} · ${ARCH[x.arch].name}`)
  )),
  rec && /*#__PURE__*/React.createElement("div", { className: "mt-3 rounded-xl bg-black/25 border border-line p-3 space-y-1" }, C.map((k) => /*#__PURE__*/React.createElement("div", { key: k, className: "text-[13px] font-bold" }, "\xB7 ", k)))
  )), /*#__PURE__*/
  React.createElement(Section, { title: "\uC774\uB984", hint: "\uC6D0\uD558\uBA74 \uC774\uB984\uC744 \uBC14\uAFC0 \uC218 \uC788\uB2E4." }, /*#__PURE__*/React.createElement("input", { value: name, maxLength: 8, onChange: (e) => setName(e.target.value), placeholder: "\uC774\uB984 \uB610\uB294 \uB2C9\uB124\uC784 (\uCD5C\uB300 8\uC790)", className: "w-full h-12 rounded-xl bg-panel border border-line px-4 text-[16px] text-chalk" })), /*#__PURE__*/
  React.createElement(Section, { title: "\uCD08\uAE30 \uB2A5\uB825\uCE58", hint: `★ ${ARCH[L.arch].name} 강점 · 레전드는 정해진 능력치로 시작한다` }, /*#__PURE__*/React.createElement("div", { className: "card p-4" }, /*#__PURE__*/React.createElement("div", { className: "flex items-center justify-between" }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute" }, "\uC2DC\uC791 OVR"), /*#__PURE__*/React.createElement("div", { className: "font-num text-[30px] leading-none" }, ov)), /*#__PURE__*/
  React.createElement("button", { className: "btn btn-g !w-auto px-5 inline-flex items-center gap-1.5 opacity-60 cursor-not-allowed", disabled: true, "aria-disabled": "true" }, /*#__PURE__*/React.createElement(Lock, { s: 13 }), "\uD83C\uDFB2 \uB2E4\uC2DC \uAD74\uB9AC\uAE30")), /*#__PURE__*/
  React.createElement(FixedBars, { r: LR, ks: L.type === 'P' ? P_KEYS : H_KEYS, main: ARCH[L.arch].main, title: L.type === 'P' ? '투수 능력치' : '타자 능력치' }), /*#__PURE__*/
  React.createElement("div", { className: "text-[12px] text-mute mt-3" }, "\uB808\uC804\uB4DC \uD0A4\uC6B0\uAE30 \uBAA8\uB4DC\uB294 \uB2A5\uB825\uCE58\uAC00 \uC7A0\uACA8 \uC788\uC5B4 \uB2E4\uC2DC \uAD74\uB9B4 \uC218 \uC5C6\uB2E4"))), /*#__PURE__*/
  React.createElement(Section, { title: "\u2460 \uC9C0\uBA85 \uAD6C\uB2E8" }, /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-2 gap-2" }, TEAMS.map((t) => /*#__PURE__*/React.createElement("button", { key: t.id, onClick: () => setTeam(t.id), className: `chip h-11 flex items-center gap-2 px-3 ${team === t.id ? 'on' : ''}`, style: team === t.id ? { background: t.c1, borderColor: t.c2, color: '#fff' } : {} }, /*#__PURE__*/React.createElement("span", { className: "w-3 h-3 rounded-full shrink-0", style: { background: t.c1 } }), t.name)))), /*#__PURE__*/
  React.createElement(Section, { title: "\u2461 \uC9C0\uBA85 \uB77C\uC6B4\uB4DC" }, /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-5 gap-2" }, Array.from({ length: 10 }, (_, i) => i + 1).map((r) => /*#__PURE__*/React.createElement("button", { key: r, onClick: () => setRound(r), className: `chip h-11 ${round === r ? 'on' : ''}` }, r, "R")))), /*#__PURE__*/
  React.createElement(Section, { title: "\u2462 \uC9C0\uBA85 \uC21C\uC704", hint: "\uB77C\uC6B4\uB4DC \uC548\uC5D0\uC11C \uBA87 \uBC88\uC9F8\uB85C \uC774\uB984\uC774 \uBD88\uB9B4\uC9C0 \uACE0\uB978\uB2E4. \uC21C\uC704\uAC00 \uB192\uC744\uC218\uB85D \uACC4\uC57D\uAE08\uC774 \uB9CE\uB2E4." }, /*#__PURE__*/React.createElement("div", { className: "grid grid-cols-5 gap-2" }, Array.from({ length: 10 }, (_, i) => i + 1).map((s) => /*#__PURE__*/React.createElement("button", { key: s, onClick: () => setSlot(s), className: `chip h-11 ${slot === s ? 'on' : ''}` }, s, "\uC21C\uC704"))), /*#__PURE__*/
  React.createElement("p", { className: "text-[14px] mt-3" }, round, "\uB77C\uC6B4\uB4DC ", slot, "\uC21C\uC704 \xB7 \uC804\uCCB4 ", overall, "\uBC88\uC9F8 \xB7 \uACC4\uC57D\uAE08 ", won(draftBonus(overall))))
  ), /*#__PURE__*/
  React.createElement(BottomBar, null, /*#__PURE__*/React.createElement("button", { className: "btn btn-p", disabled: !ok, onClick: () => onDone({ id, name: name.trim(), team, round, slot }) }, ok ? '드래프트 중계 시작' : '이름과 지명 구단을 정해 주세요')));}
function FixedBars({ r, ks, main, title }) {return /*#__PURE__*/React.createElement("div", { className: "mt-2" }, /*#__PURE__*/React.createElement("div", { className: "text-[13px] text-mute mb-1" }, title), /*#__PURE__*/React.createElement(CatList, { type: ks === H_KEYS ? 'H' : 'P', r: r, open: "all", cols: 3, item: (k) => {const v = r[k],m = main.includes(k);
      return /*#__PURE__*/React.createElement("div", { key: k }, /*#__PURE__*/React.createElement("div", { className: "flex justify-between text-[12px] gap-1" }, /*#__PURE__*/React.createElement("span", { className: `truncate ${m ? 'font-bold text-chalk' : 'text-mute'}` }, LABEL[k], m ? ' ★' : ''), /*#__PURE__*/React.createElement("span", { className: "font-num" }, v)), /*#__PURE__*/
      React.createElement("div", { className: "h-2 rounded-full bg-black/40 mt-1 overflow-hidden" }, /*#__PURE__*/React.createElement("div", { className: "h-full rounded-full", style: { width: `${Math.min(100, v / 100 * 100)}%`, background: m ? '#7fd18a' : '#5f7d6c' } })));} }));}
function App() {
  const [g, setG] = useState(null),[screen, setScreen] = useState('lobby'),[tab, setTab] = useState('home'),[quit, setQuit] = useState(false),[lg, setLg] = useState('KBO');
  setCurLg(g); // 금액 표기(원/달러)는 현재 커리어의 리그를 따른다
  const [save, setSave] = useState(() => {try {const s = JSON.parse(localStorage.getItem('mdrn_save'));return s && s.v === 1 && s.phase !== 'ended' ? migrateSave(s) : null;} catch (e) {return null;}});
  const [saveErr, setSaveErr] = useState(!STORE_OK),gRef = useRef(null);gRef.current = g;
  useEffect(() => {if (!g) return;try {localStorage.setItem('mdrn_save', JSON.stringify(g));localStorage.setItem('mdrn_save_ts', String(Date.now()));setSaveErr(false);} catch (e) {setSaveErr(true);}try {idbSet('save', JSON.stringify(g));idbSet('ts', Date.now());} catch (e) {}csQueue(g);}, [g]);
  useEffect(() => {const m = /^#move=(\d+)~([A-Z2-9]{10})?~(RTL2Z?-[0-9a-z]+-[A-Za-z0-9_-]+)$/.exec(location.hash || '');if (!m) return; // 옛 주소에서 옮겨 온 세이브
    try {history.replaceState(null, '', location.pathname + location.search);} catch (e) {}
    (async () => {const at = +m[1],d = await csDecode(m[3]);if (!d || gRef.current) return;if (m[2] && !csGet()) csSet(m[2]);
      let has = false;try {has = !!localStorage.getItem('mdrn_save');} catch (e) {}if (has && lsTs() >= at) return; // 이 주소의 세이브가 더 최신이면 그대로 둔다
      saveHall(d.hall);const s = d.save && d.save.v === 1 && d.save.phase !== 'ended' ? migrateSave(d.save) : null;if (!s) return;
      try {localStorage.setItem('mdrn_save', JSON.stringify(d.save));localStorage.setItem('mdrn_save_ts', String(at));} catch (e) {}idbSet('save', JSON.stringify(d.save));setSave(s);})().catch(() => {});}, []);
  useEffect(() => {let off = false; // localStorage가 비어 있으면 IndexedDB 사본(·이어하기 코드)으로 되살린다
    (async () => {let id = csGet();if (!id) {const c = await idbGet('cloud');if (c && /^[A-Z2-9]{10}$/.test(c)) {csSet(c);id = c;}}
      let has = false;try {has = !!localStorage.getItem('mdrn_save');} catch (e) {}if (has) return;const raw = await idbGet('save');if (off || gRef.current || !raw) return;
      try {const s0 = JSON.parse(raw);const s = s0 && s0.v === 1 && s0.phase !== 'ended' ? migrateSave(s0) : null;if (!s) return;try {localStorage.setItem('mdrn_save', raw);localStorage.setItem('mdrn_save_ts', String((await idbGet('ts')) || Date.now()));} catch (e) {}setSave((v) => v || s);} catch (e) {}})();
    return () => {off = true;};}, []);
  const [ready, setReady] = useState(() => !csGet()); // ready: 서버 세이브 확인이 끝났는지 (항상 메인화면부터 뜨고, 이어하기 버튼이 가장 최신 기록을 가리키게 한다)
  useEffect(() => {const id = csGet();if (!id) return;let off = false;const tm = setTimeout(() => setReady(true), 4000); // 이어하기 코드가 연결돼 있으면 서버 쪽이 더 최신일 때 그걸로 이어간다
    csPull(id).then(async (x) => {if (off || gRef.current || !x || !(x.at > lsTs())) return;const d = await csDecode(x.d);if (off || gRef.current || !d) return;
      saveHall(d.hall);const s = d.save && d.save.v === 1 && d.save.phase !== 'ended' ? migrateSave(d.save) : null;
      try {if (s) localStorage.setItem('mdrn_save', JSON.stringify(d.save));else localStorage.removeItem('mdrn_save');localStorage.setItem('mdrn_save_ts', String(x.at));} catch (e) {}idbSet('save', s ? JSON.stringify(d.save) : null);setSave(s);}).catch(() => {}).then(() => {clearTimeout(tm);setReady(true);});
    return () => {off = true;clearTimeout(tm);};}, []);
  useEffect(() => {if (g && g.phase !== 'ended') gsCareerStart(g);}, [g && g.cid]);
  const act = (fn) => {const n = clone(g);fn(n);setG(n);setTab('home');window.scrollTo(0, 0);};
  const actQ = (fn) => {const n = clone(g);fn(n);setG(n);}; // 화면 위치를 유지한 채 갱신 (승부처 미니게임)
  const [shopOpen, setShopOpen] = useState(false),[shopMsg, setShopMsg] = useState(''),[toast, setToast] = useState(null),legRef = useRef(null);
  useEffect(() => {if (!g || g.phase === 'ended') {legRef.current = null;return;}const E = legacyNow(g),L = E ? E.legacy : null;const prev = legRef.current;legRef.current = L;
    if (prev != null && L != null && L !== prev) {const t = { d: L - prev, k: Date.now() };setToast(t);const h = setTimeout(() => setToast((x) => x && x.k === t.k ? null : x), 2000);return () => clearTimeout(h);}}, [g]);
  const buy = (ids) => {const n = clone(g);const sum = {},extra = [];let ok = 0;ids.forEach((id) => {const fx = shopBuy(n, id);if (!fx) return;ok++;fx.forEach((t) => {const m = t.match(/^(.+) \+(\d+)$/);if (m && !/🏆/.test(t)) sum[m[1]] = (sum[m[1]] || 0) + +m[2];else if (!extra.includes(t)) extra.push(t);});});setG(n);
    setShopMsg(ok ? `${ok}개 구매 완료!` : '구매할 수 없다');window.scrollTo(0, 0);};
  const [sign, setSign] = useState(null);
  const onImported = (d) => {setSave(d.save && d.save.v === 1 && d.save.phase !== 'ended' ? migrateSave(d.save) : null);setG(null);setTab('home');setScreen('title');};
  const go = (sc) => {setScreen(sc);window.scrollTo(0, 0);};
  const onCode = (d) => {const s = d.save && d.save.v === 1 && d.save.phase !== 'ended' ? migrateSave(d.save) : null;if (!s) return '코드는 읽었지만 진행 중인 커리어가 없어요. 명예의 전당 기록만 옮겨졌어요.';setSave(s);setG(s);setTab('home');setScreen('game');window.scrollTo(0, 0);return null;};
  const home = /*#__PURE__*/React.createElement(MenuBtn, { fixed: true, onHome: screen === 'lobby' || screen === 'title' ? null : () => go('lobby') });
  if (screen === 'lobby' || screen === 'title') return /*#__PURE__*/React.createElement(React.Fragment, null, home, /*#__PURE__*/React.createElement(Lobby, { saveErr: saveErr, hasSave: !!save, onLoad: () => {setG(save);setScreen('game');}, onStart: () => go('league'), onHall: () => go('hall'), onCode: onCode }));
  if (screen === 'league') return /*#__PURE__*/React.createElement(React.Fragment, null, home, /*#__PURE__*/React.createElement(LeaguePick, { onBack: () => go('lobby'), onPick: (l) => {setLg(l);go('mode');} }));
  if (screen === 'legendM') return /*#__PURE__*/React.createElement(React.Fragment, null, home, /*#__PURE__*/React.createElement(MlbLegendLocked, { league: lg, onBack: () => go('mode') }));
  if (screen === 'hall') return /*#__PURE__*/React.createElement(React.Fragment, null, home, /*#__PURE__*/React.createElement(HallScreen, { hall: loadHall(), onBack: () => go('lobby'), onImported: onImported }));
  if (screen === 'mode') return /*#__PURE__*/React.createElement(React.Fragment, null, home, /*#__PURE__*/React.createElement(PlayModePick, { league: lg, onBack: () => go('league'), onCareer: () => go('create'), onLegend: () => go(lg !== 'KBO' ? 'legendM' : 'legend') }));
  if (screen === 'legend') return /*#__PURE__*/React.createElement(React.Fragment, null, home, /*#__PURE__*/React.createElement(LegendSetup, { onBack: () => go('mode'), onDone: (o) => {saveHall({ retired: {}, hof: [] });setG(legendStart(o));setTab('home');go('game');} }));
  if (screen === 'create') return /*#__PURE__*/React.createElement(React.Fragment, null, home, /*#__PURE__*/React.createElement(Create, { key: lg, league: lg, onBack: () => go('mode'), onDone: (f, mode) => {saveHall({ retired: {}, hof: [] });setG(lg === 'MLB' ? mlbStart(f, mode) : lg === 'NPB' || lg === 'CPBL' ? lgStart(f, mode, lg) : mode === 2 ? quickStart(f) : newGame(f));setScreen('game');window.scrollTo(0, 0);} }));
  const signOr = (e, i) => {const c = e.choices[i] || {},t = contractOf(c, g);if (t) setSign(Object.assign({ i }, t));else act((n) => resolve(n, i));};
  let body;const G = dispGame(g),e = G.queue[0]; // 화면 표시용 눈금 적용 사본
  if (g.phase === 'ended') body = /*#__PURE__*/React.createElement(Ending, { g: G, onRestart: () => {try {localStorage.removeItem('mdrn_save');} catch (x) {}idbSet('save', null);saveHall({ retired: {}, hof: [] });setSave(null);setG(null);setTab('home');setScreen('lobby');} });else
  if (e) body = e.type === 'interview' ? /*#__PURE__*/React.createElement(Interview, { key: e.id, e: e, onChoose: (i) => act((n) => resolve(n, i)) }) : e.type === 'offers' ? /*#__PURE__*/React.createElement(OfferList, { key: e.id, e: e, onChoose: (i) => signOr(e, i) }) : e.type === 'standings' ? /*#__PURE__*/React.createElement(Standings, { key: e.id, e: e, g: G, onDone: () => act((n) => resolve(n, 0)) }) : e.type === 'ceremony' ? /*#__PURE__*/React.createElement(Ceremony, { key: e.id, e: e, onDone: () => act((n) => resolve(n, 0)) }) : e.type === 'ticker' ? /*#__PURE__*/React.createElement(Ticker, { key: e.id, e: e, g: G, onClutch: (id, v) => actQ((n) => clutchApply(n, id, v)), onPick: (id, i) => actQ((n) => allstarPick(n, id, i)), onDone: () => act((n) => resolve(n, 0)) }) : e.type === 'clutch' ? /*#__PURE__*/React.createElement(ClutchCard, { key: e.id, e: e, g: G, onClutch: (v) => actQ((n) => clutchApply(n, e.id, v)), onDone: () => act((n) => resolve(n, 0)) }) : e.type === 'snsfeed' ? /*#__PURE__*/React.createElement(SnsFeed, { key: e.id, e: e, g: G, onDone: () => act((n) => resolve(n, 0)) }) : e.type === 'award' ? /*#__PURE__*/React.createElement(AwardShot, { key: e.id, e: e, g: G, onDone: () => act((n) => resolve(n, 0)) }) : e.type === 'camp' ? /*#__PURE__*/React.createElement(CampResult, { key: e.id, e: e, g: G, onDone: () => act((n) => resolve(n, 0)) }) : e.type === 'post' ? /*#__PURE__*/React.createElement(Post, { key: e.id, e: e, g: G, onClutch: (v) => actQ((n) => clutchApply(n, e.id, v)), onDone: () => act((n) => resolve(n, 0)) }) : e.type === 'draft' ? /*#__PURE__*/React.createElement(Draft, { key: e.id, e: e, onDone: () => {const my = e.data.my;if (my) {const pk = e.data.picks[my - 1],per = e.data.per || 10;setSign({ i: 0, team: pk.team, title: `${Math.ceil(my / per)}라운드 ${(my - 1) % per + 1}순위 신인 계약`, terms: e.data.lg === 'MLB' ? `사이닝 보너스 ${won(e.data.bonus)} · ${e.data.salTxt}` : `계약금 ${won(draftBonus(my))} · 연봉 ${won(3000)}`, noCancel: true });} else act((n) => resolve(n, 0));} }) : e.type === 'number' ? /*#__PURE__*/React.createElement(NumberPick, { key: e.id, e: e, onPick: (no) => act((n) => resolve(n, 0, no)) }) : /*#__PURE__*/React.createElement(EventCard, { key: e.id, e: e, onChoose: (i) => signOr(e, i) });else
  if (g.stage === 'report') body = /*#__PURE__*/React.createElement(Report, { g: G, onNext: () => act(reportNext) });else
  if (g.stage === 'camp') body = /*#__PURE__*/React.createElement(Camp, { key: g.year, g: G, onPick: (k) => act((n) => doCamp(n, k)) });else
  body = /*#__PURE__*/React.createElement(Hub, { g: G, onStart: () => act(startYear), onRetire: () => act(askRetire), onProfile: () => setTab('stat'), onQuit: () => setQuit(true), onShop: () => {setShopMsg('');setTab('shop');window.scrollTo(0, 0);}, onBuy: (ids) => {const n = clone(g);ids.forEach((id) => shopBuy(n, id));setG(n);} });
  return /*#__PURE__*/React.createElement("div", { className: "min-h-screen has-tabs" }, saveErr && !csGet() && /*#__PURE__*/React.createElement("div", { className: "sticky top-0 z-40 bg-[#7a2a22] text-white text-[12px] px-3 py-1.5 text-center" }, '⚠️ 이 브라우저에 저장되지 않고 있어요. ☰ 메뉴 → [이어하기 코드]를 만들어 주세요.'), /*#__PURE__*/React.createElement(Header, { g: G, onProfile: () => setTab('stat'), getSave: () => g, onQuit: () => setQuit(true), onHome: () => {setSave(g.phase !== 'ended' ? g : null);setG(null);setTab('home');setSign(null);setQuit(false);go('lobby');} }), /*#__PURE__*/React.createElement("div", { style: { display: tab === 'home' ? 'block' : 'none' } }, body), tab === 'rec' && /*#__PURE__*/React.createElement(RecordsView, { g: G, onImported: onImported }), tab === 'stat' && /*#__PURE__*/React.createElement(StatsView, { g: G, onQuit: () => setQuit(true), onLock: () => {const n = clone(g);const lk = n.p.look = n.p.look || {};const px = lk.px = lk.px || {};px.buildLock = !px.buildLock;setG(n);} }), tab === 'shop' && /*#__PURE__*/React.createElement(Shop, { page: true, g: G, msg: shopMsg, onBuy: buy, onHome: () => {setShopMsg('');setTab('home');window.scrollTo(0, 0);} }), /*#__PURE__*/React.createElement(TabBar, { tab: tab, setTab: (t) => {if (t === 'shop') setShopMsg('');setTab(t);} }),
  shopOpen && g.phase !== 'ended' && /*#__PURE__*/React.createElement(Shop, { g: G, msg: shopMsg, onBuy: buy, onClose: () => setShopOpen(false) }),
  sign && /*#__PURE__*/React.createElement(SignPad, { s: sign, name: g.p.name, sig: g.sig, look: lookOf(g), age: g.age, no: sign.team && sign.team === curTeamId(g) ? g.p.no : '', onCancel: () => setSign(null), onDone: (u) => {const i = sign.i;setSign(null);act((n) => {if (u) n.sig = u;resolve(n, i);});} }),
  quit && /*#__PURE__*/React.createElement("div", { className: "fixed inset-0 z-50 bg-black/70 grid place-items-center p-5", onClick: () => setQuit(false) }, /*#__PURE__*/React.createElement("div", { role: "dialog", "aria-modal": "true", className: "card p-5 w-full max-w-sm rise", onClick: (x) => x.stopPropagation() }, /*#__PURE__*/
  React.createElement("h2", { className: "font-head text-[26px]" }, "\uC9C0\uAE08 \uC740\uD1F4\uD560\uAE4C\uC694?"), /*#__PURE__*/React.createElement("p", { className: "text-[15px] mt-2 text-[#c9d6cc]" }, g.age, "\uC138, ", teamLabel(g), ". \uC9C0\uAE08\uAE4C\uC9C0\uC758 \uAE30\uB85D\uC73C\uB85C \uC740\uD1F4 \uC5D4\uB529\uACFC \uCEE4\uB9AC\uC5B4 \uACB0\uACFC \uCE74\uB4DC\uAC00 \uB9CC\uB4E4\uC5B4\uC838\uC694.", '\n', "\uC774 \uCEE4\uB9AC\uC5B4\uB294 \uB2E4\uC2DC \uC774\uC5B4\uD560 \uC218 \uC5C6\uC5B4\uC694."), /*#__PURE__*/
  React.createElement("div", { className: "grid grid-cols-2 gap-2 mt-5" }, /*#__PURE__*/React.createElement("button", { className: "btn btn-g", onClick: () => setQuit(false) }, "\uCDE8\uC18C"), /*#__PURE__*/React.createElement("button", { className: "btn btn-p", onClick: () => {setQuit(false);act((n) => endCareer(n, 'now'));} }, "\uC740\uD1F4\uD558\uAE30"))))
  );}

ReactDOM.createRoot(document.getElementById('root')).render(/*#__PURE__*/React.createElement(App, null));