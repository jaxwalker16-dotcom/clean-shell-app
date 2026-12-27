/* Good days engine: picks the best days for each hobby from the forecast, the sun and moon, and the time that is free.
   Used by the Ladder page and by the server that sends the phone alerts, so both always agree.
   X = { S: saved state, TD: "YYYY-MM-DD" today, HR: hour now, WX: forecast by place, JOBS: [{ id, date, s, e, t }], other: true when the jobs are someone else's } */
function GoodDaysEngine(X){
var MON=["January","February","March","April","May","June","July","August","September","October","November","December"],DN=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
function avg(a){return a.length?a.reduce(function(x,y){return x+y},0)/a.length:0}
function ymd(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function pd(s){var p=s.split("-");return new Date(+p[0],+p[1]-1,+p[2])}
function addD(s,n){var d=pd(s);d.setDate(d.getDate()+n);return ymd(d)}
function dd(a,b){return Math.round((pd(a)-pd(b))/864e5)}
function dowk(k){return (pd(k).getDay()+6)%7}
function walk(arr,f){(arr||[]).forEach(function(n){f(n);walk(n.kids,f)})}
function skill(id){return X.S.p.filter(function(s){return s.id==id})[0]}
function item(id){var r=skill(id)||null;if(r)return r;X.S.p.forEach(function(s){walk(s.goals,function(n){if(n.id==id)r=n})});return r}
function fms(k){var d=pd(k);return DN[d.getDay()].slice(0,3)+", "+MON[d.getMonth()].slice(0,3)+" "+d.getDate()}
var HOME=["Holly Springs, Georgia",34.174,-84.501,"America/New_York"];
function city(){return X.S.gs&&X.S.gs.loc||HOME}
var HZN=16;
/* metric: [label, unit, how far past the limit until it counts as zero, lowest-value field?, highest-value field?] */
var MET={cloud:["Clouds","%",35,1,1],rain:["Rain chance","%",30,0,1],wind:["Wind"," mph",10,1,1],temp:["Feels like","°F",15,1,1],moon:["Moonlight","%",50,0,1],hum:["Humidity (haze and dew)","%",15,0,1],mud:["Rain in the last 2 days"," in",.5,0,1],air:["Air quality index","",50,0,1],dull:["Gray or wet outside","%",40,1,0]};
var WIN={dawn:"Around sunrise",day:"Daylight",golden:"Around sunset",evening:"Evening",night:"After dark",any:"Any time"};
var ALLD=[0,1,2,3,4,5,6];
var LIB=[
["star","Stargazing","star","night",2,2,"month",{cloud:[null,25],moon:[null,30],rain:[null,10],hum:[null,85],wind:[null,12],temp:[25,85]},ALLD,"Clear, dark, moonless nights"],
["hike","Hiking","hill","day",3,2,"month",{rain:[null,20],temp:[35,82],wind:[null,18],mud:[null,.4],air:[null,100]},ALLD,"Dry trails and mild daylight"],
["read","Reading","book","any",1,1,"week",{dull:[55,null]},ALLD,"Gray or rainy days worth staying in for"],
["film","Films","film","evening",3,1,"week",{dull:[45,null]},[4,5,6],"Gray weekend evenings"],
["photo","Sunset photos","cam","golden",1,2,"month",{cloud:[20,65],rain:[null,20],hum:[null,85]},ALLD,"Some cloud to catch color"],
["bike","Cycling","bike","day",2,1,"week",{rain:[null,15],wind:[null,13],temp:[45,88]},ALLD,"Dry roads and light wind"],
["run","Running outside","sun","any",1,2,"week",{rain:[null,25],temp:[32,72],wind:[null,15],hum:[null,85]},ALLD,"Cool and dry"],
["kayak","Kayaking","wave","day",2,2,"month",{wind:[null,9],rain:[null,15],temp:[62,92]},[4,5,6],"Calm wind and warm air"],
["fish","Fishing","wave","dawn",2,2,"month",{wind:[null,12],rain:[null,30],temp:[40,88],cloud:[30,null]},ALLD,"Calm, overcast mornings"],
["camp","Camping","fire","night",3,1,"month",{rain:[null,15],temp:[42,75],wind:[null,12]},[4,5],"Dry, mild weekend nights"],
["garden","Gardening","leaf","day",1,1,"week",{rain:[null,30],temp:[50,85],wind:[null,15]},ALLD,"Mild and dry"],
["picnic","Picnic or park day","sun","day",2,1,"month",{rain:[null,10],temp:[62,84],wind:[null,12],cloud:[null,60]},[4,5,6],"Sunny, warm and calm"],
["golf","Golf","sun","day",3,2,"month",{rain:[null,15],temp:[50,90],wind:[null,14]},[4,5,6],"Dry with light wind"],
["drone","Drone flying","cam","day",1,2,"month",{wind:[null,10],rain:[null,5],cloud:[null,70]},ALLD,"Very light wind, no rain"]];
/* Meteor showers peak on about the same nights every year. */
var MET8={"01-03":"Quadrantid","04-22":"Lyrid","05-05":"Eta Aquariid","08-12":"Perseid","10-21":"Orionid","11-17":"Leonid","12-13":"Geminid","12-22":"Ursid"};

/* Sun and moon positions, worked out on the phone from the date and place. */
var RAD=Math.PI/180;
function tzo(ms,tz){var p={};new Intl.DateTimeFormat("en-US",{timeZone:tz,hourCycle:"h23",year:"numeric",month:"numeric",day:"numeric",hour:"numeric",minute:"numeric"}).formatToParts(new Date(ms)).forEach(function(x){p[x.type]=+x.value});return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-Math.floor(ms/6e4)*6e4}
var OFF={};
function utc(k,h){var ct=city(),q=k+ct[3],p=k.split("-"),b=Date.UTC(+p[0],+p[1]-1,+p[2]);if(OFF[q]==null)OFF[q]=tzo(b+18*36e5,ct[3]);return b+h*36e5-OFF[q]}
function eq(l,b){var e=23.4397*RAD;return[Math.atan2(Math.sin(l)*Math.cos(e)-Math.tan(b)*Math.sin(e),Math.cos(l)),Math.asin(Math.sin(b)*Math.cos(e)+Math.cos(b)*Math.sin(e)*Math.sin(l))]}
function sunL(d){var m=RAD*(357.5291+.98560028*d);return m+RAD*(1.9148*Math.sin(m)+.02*Math.sin(2*m)+.0003*Math.sin(3*m))+RAD*102.9372+Math.PI}
function moonL(d){var L=RAD*(218.316+13.176396*d),m=RAD*(134.963+13.064993*d),f=RAD*(93.272+13.22935*d);return[L+RAD*6.289*Math.sin(m),RAD*5.128*Math.sin(f)]}
function alt(q,d){var c=city(),H=RAD*(280.16+360.9856235*d)+RAD*c[2]-q[0],p=RAD*c[1];return Math.asin(Math.sin(p)*Math.sin(q[1])+Math.cos(p)*Math.cos(q[1])*Math.cos(H))/RAD}
function jd(k,h){return utc(k,h)/864e5+2440587.5-2451545}
function sunA(k,h){var d=jd(k,h);return alt(eq(sunL(d),0),d)}
function moonA(k,h){var d=jd(k,h),m=moonL(d);return alt(eq(m[0],m[1]),d)}
function moonI(k,h){var d=jd(k,h),m=moonL(d);return (1-Math.cos(m[1])*Math.cos(m[0]-sunL(d)))/2}
/* First time a height is crossed between two hours, going up or down. */
function cross(f,k,a,b,lvl,up){var p=f(k,a);for(var h=a+1/12;h<=b;h+=1/12){var q=f(k,h);if(up?p<lvl&&q>=lvl:p>=lvl&&q<lvl)return h;p=q}return null}
function clock(h){var m=Math.round(h*60);m=((m%1440)+1440)%1440;var q=Math.floor(m/60);return ((q+11)%12+1)+":"+String(m%60).padStart(2,"0")+(q<12?" AM":" PM")}
function hr(h){h=h%24;return ((h+11)%12+1)+(h<12?" AM":" PM")}
function span(a,b){var x=hr(a),y=hr(b);return (x.slice(-2)==y.slice(-2)?x.slice(0,-3):x)+" to "+y}

/* Nearby places: id, name, lat, lon, height in feet, points off for light glow when stargazing, note */
var PLACE=[["redtop","Red Top Mountain, Lake Allatoona",34.147,-84.707,1000,6,""],["kenn","Kennesaw Mountain",33.983,-84.579,1800,8,""],["amic","Amicalola Falls",34.567,-84.249,2600,3,""],["fort","Fort Mountain",34.76,-84.7,2800,2,""],["hog","Hogpen Gap overlook",34.726,-83.84,3450,0,"Stargaze by the car. Check for ice closures"],["brass","Brasstown Bald",34.874,-83.811,4780,0,"Lower lot is listed as open 24 hours"],["cland","Cloudland Canyon",34.834,-85.482,1900,0,"Best if you camp there"]];
function miles(a,b,c,d){var x=(a-c)*69,y=(b-d)*69*Math.cos(a*RAD);return Math.sqrt(x*x+y*y)}
function place(id){var c=city(),p=PLACE.filter(function(x){return x[0]==id})[0];if(!p)return{id:"home",n:c[0].replace(/,.*/,""),el:0,gl:8,dr:0,sd:0,note:""};
  return{id:id,n:p[1],lat:p[2],lon:p[3],el:p[4],gl:p[5],dr:Math.max(5,Math.round(miles(c[1],c[2],p[2],p[3])*1.7/5)*5),sd:PLACE.indexOf(p)+1,note:p[6]}}
function near(){return ["home"].concat(PLACE.map(function(p){return p[0]})).map(place).filter(function(p){return p.dr<=150})}
function drv(p){return p.dr?"about "+(p.dr<60?p.dr+" min":Math.floor(p.dr/60)+" hr"+(p.dr%60?" "+p.dr%60+" min":""))+" away":"close to home"}
var SPOT={star:["home","hog","brass","cland"],hike:["redtop","kenn","amic","fort"],photo:["home","redtop","kenn"],kayak:["redtop"],fish:["redtop"],camp:["redtop","amic","cland"]};

/* Holidays count as days off. */
function hol(k){var d=pd(k),m=d.getMonth(),q=d.getDate(),w=d.getDay(),n=Math.ceil(q/7),e=k.slice(5);
  return e=="01-01"?"New Year’s Day":e=="06-19"?"Juneteenth":e=="07-04"?"July 4th":e=="12-25"?"Christmas":w==1&&m==0&&n==3?"MLK Day":w==1&&m==1&&n==3?"Presidents’ Day":w==1&&m==4&&q>24?"Memorial Day":w==1&&m==8&&n==1?"Labor Day":w==4&&m==10&&n==4?"Thanksgiving":""}

/* Real events, looked up December 27, 2026: id, first day, last day, name, where and when, hobby ("" for none), place id, local?, link */
var DC="https://destinationcherokeega.com/cherokee-ga-events/events-calendar-2/e/",CH="https://cherokeehappenings.com/events/",GP0="https://explore.gastateparks.org/FirstDayHikes",NUM="https://www.the-numbers.com/movies/release-schedule/2027",BK="https://www.beyondthebookends.com/january-2027-book-releases/",SKY="https://starwalk.space/en/news/best-astronomical-events-2027",GAE="https://itsgeorgia.com/georgia-events-january-2027/";
var EVS=[
["lights","2026-12-27","2026-12-31","Holiday Lights of Canton","7345 Cumming Hwy, nightly from 6 PM","","",1,CH+"holiday-lights-of-canton/"],
["rink","2026-12-27","2027-01-18","Rink on the River ice skating","The Mill on Etowah, Canton. Closed Mondays","","",1,CH+"rink-on-the-river-ice-skating/"],
["garden","2026-12-27","2027-01-10","Garden Lights, Holiday Nights","Atlanta Botanical Garden","","",1,GAE],
["fdred","2027-01-01","2027-01-01","First Day Hike at Red Top","Lakeside Trail, morning and afternoon groups","hike","redtop",1,GP0],
["fdami","2027-01-01","2027-01-01","First Day Hike at Amicalola Falls","Groups at 9:30 AM and 12:30 PM","hike","amic",1,GP0],
["eagles","2027-01-01","2027-01-02","On the Border, Eagles tribute","MadLife, Woodstock, 7 and 9:30 PM","","",1,DC+"on-the-border---the-ultimate-eagles-tribute-madlife-fri-700-6a999ac4f001706ddcba4d95/"],
["quad","2027-01-03","2027-01-03","Quadrantid meteor shower peak","Anywhere dark, best after midnight","star","",0,SKY],
["bk5","2027-01-05","2027-01-05","New book: Pure Ox by Mateo Askaripour","Out today","read","",0,BK],
["boat","2027-01-07","2027-01-10","Atlanta Boat Show","Georgia World Congress Center","","",1,GAE],
["journal","2027-01-10","2027-01-10","Make an artful journal","FoxTale Book Shoppe, Woodstock, 1 to 4 PM","read","",1,DC+"create-an-artful-journal-with-lorraine-lai-6af846b909b5887727d09b36/"],
["bk12","2027-01-12","2027-01-12","New book: In One Brief Moment All Eternity by Elif Shafak","Historical fiction, out today","read","",0,BK],
["cobb","2027-01-15","2027-01-17","Opening weekend: Children of Blood and Bone","In theaters and IMAX","film","",0,NUM],
["bee2","2027-01-15","2027-01-17","Opening weekend: The Beekeeper 2","In theaters","film","",0,NUM],
["zine","2027-01-15","2027-03-06","Unbound: zine and book art show","Reeves House, Woodstock","read","",1,DC+"exhibition-unbound-zinebook-art-6af8469809b5887727d0806c/"],
["beat","2027-01-17","2027-01-17","The Return, Beatles tribute","MadLife, Woodstock, 2 and 5 PM","","",1,DC+"the-return---beatles-tribute-band-madlife-200-6ae9e94595bc3baede4a41f7/"],
["mlk","2027-01-18","2027-01-18","MLK Day at the Atlanta History Center","Free","","",1,GAE],
["bk19","2027-01-19","2027-01-19","New book: Emily Wilde’s History of Dark Faerie by Heather Fawcett","Fantasy, out today","read","",0,BK],
["mull","2027-01-29","2027-01-29","Shawn Mullins","Falany Performing Arts Center, Waleska, 7:30 PM","","",1,DC+"shawn-mullins-6a33c296fc98e33154fe9497/"],
["mkt","2027-01-30","2027-01-30","Market Mornings","Reformation Brewery, Woodstock, 10 AM to 2 PM","","",1,DC+"market-mornings-6adc9cdb3af2859a42a3198e/"],
["jup","2027-02-11","2027-02-11","Jupiter at its brightest","Up all night","star","",0,SKY],
["narn","2027-02-12","2027-02-14","Opening weekend: Narnia: The Magician’s Nephew","In theaters","film","",0,NUM],
["mars","2027-02-19","2027-02-19","Mars at its brightest","Up all night in Leo","star","",0,SKY]];
function isGA(){return miles(city()[1],city()[2],34.17,-84.5)<60}
function evs(){return EVS.filter(function(e){return e[2]>=X.TD&&(!e[7]||isGA())})}
function evFor(w,k,pid){return EVS.filter(function(e){return e[5]==w.lk&&e[1]<=k&&e[2]>=k&&dd(e[2],e[1])<4&&(!e[7]||isGA())&&(!e[6]||e[6]==pid)})[0]}


/* ---------- Forecast ----------
   X.WX.pts[place id] = { start: "YYYY-MM-DD", cloud: [..], rain, wind, temp, hum, inch, air: [..] }, one number per local hour. */
function wxAt(p,k,h){var w=X.WX&&X.WX.pts&&X.WX.pts[p.id];if(!w)return null;var i=dd(k,w.start)*24+h;if(i<0||w.cloud[i]==null||w.temp[i]==null)return null;
  var o={cloud:w.cloud[i],rain:w.rain[i],wind:w.wind[i],temp:w.temp[i],hum:w.hum[i],air:w.air?w.air[i]:null,i:i,w:w};
  if(o.rain==null)o.rain=w.inch&&w.inch[i]!=null?(w.inch[i]>.005?60:10):null;return o}
function hourAt(k,h,p){var kk=h>=24?addD(k,1):k,o=wxAt(p,kk,h%24);if(!o)return null;var wet=0;for(var j=Math.max(0,o.i-48);j<o.i;j++)wet+=(o.w.inch&&o.w.inch[j])||0;
  return{cloud:o.cloud,rain:o.rain,wind:o.wind,temp:o.temp,hum:o.hum,air:o.air,dull:Math.max(o.cloud*.85,o.rain||0),mud:Math.round(wet*100)/100,moon:moonA(k,h+.5)>0?Math.round(moonI(k,h+.5)*100):0}}

/* ---------- Time that is taken ----------
   Minutes from midnight. Jobs get half an hour on each side for driving and packing up. */
function repOn(m,k){return m.d==k||(m.rep=="week"&&m.d<k&&dd(k,m.d)%7==0&&(m.skip||[]).indexOf(k)<0)}
function jobsOn(k){return (X.JOBS||[]).filter(function(j){return j.date==k})}
function mineOn(k){return (X.S.my||[]).filter(function(m){return repOn(m,k)})}
function plansOn(k){var L=[],seen={};X.S.p.forEach(function(s){walk(s.goals,function(n){if((n.cal||[]).indexOf(k)>=0&&!seen[n.id]){seen[n.id]=1;L.push({n:n,s:s,t:n.calT&&n.calT[k]||null})}})});return L}
function busy(k,skip){var L=[];if(!X.other)jobsOn(k).forEach(function(j){L.push([j.s-30,j.e+30])});mineOn(k).forEach(function(m){if(m.a!=null)L.push([m.a,m.b])});plansOn(k).forEach(function(x){if(x.t&&x.n.id!=skip)L.push(x.t)});return L}
/* Hours that fit the hobby, the free time in settings and whatever is already on the calendar. */
function hours(w,k){var g=X.S.gs,dw=dowk(k),off=dw>4||hol(k),L=[],now=k==X.TD?X.HR+1:0;if(w.days.indexOf(hol(k)?5:dw)<0&&w.days.indexOf(dw)<0)return L;
  var nx=addD(k,1),to=dowk(nx)<5&&!hol(nx)?g.late:Math.max(25,g.late),B=busy(k,w.t);if(to>24)busy(nx,w.t).forEach(function(b){B.push([b[0]+1440,b[1]+1440])});
  for(var h=5;h<to;h++){if(h<now)continue;if(B.some(function(b){return b[0]<h*60+60&&b[1]>h*60}))continue;var a=sunA(k,h+.5),ok=w.win=="dawn"?h<12&&a>-6&&a<20:w.win=="day"?a>2:w.win=="golden"?h>=12&&a>-6&&a<9:w.win=="evening"?h>=17:w.win=="night"?h>=12&&a<-12:h>=7&&h<22;
    if(!ok)continue;if(w.win=="dawn"?(!off&&h>=8&&h<g.wk):h<(off?g.we:g.wk))continue;L.push(h)}
  return L}
/* 1 is ideal, .75 is right at the limit, 0 is far past it. */
function fit(m,v,b){var s=MET[m][2],lo=b[0],hi=b[1];if(lo!=null&&v<lo)return Math.max(0,.75-(lo-v)/s*.75);if(hi!=null&&v>hi)return Math.max(0,.75-(v-hi)/s*.75);
  if(lo!=null&&hi!=null)return hi>lo?1-.25*Math.abs(v-(lo+hi)/2)/((hi-lo)/2):1;if(hi!=null)return hi>0?1-.25*Math.max(0,v)/hi:1;return m=="dull"||m=="cloud"?.75+.25*Math.min(1,(v-lo)/Math.max(1,100-lo)):1}
var RK={};
function clear(){RK={}}
function rateAt(w,k,p,H){var best=null,ms=Object.keys(w.lim),n=Math.max(1,w.hrs),C={};
  function at(h){return h in C?C[h]:(C[h]=hourAt(k,h,p))}
  for(var i=0;i+n<=H.length;i++){if(H[i+n-1]-H[i]!=n-1)continue;var av={},miss=false;ms.forEach(function(m){av[m]=0});
    for(var j=0;j<n;j++){var o=at(H[i+j]);if(!o){miss=true;break}ms.forEach(function(m){av[m]=av[m]==null||o[m]==null?null:av[m]+o[m]/n})}
    if(miss)continue;
    /* A reading that is not out yet for that day (like air quality past a week) is left out, not guessed. */
    var f=ms.filter(function(m){return av[m]!=null}).map(function(m){return fit(m,av[m],w.lim[m])}),sc=f.length?100*(.5*avg(f)+.5*Math.min.apply(0,f)):75;
    if(!best||sc>best.s+2)best={s:sc,a:H[i],b:H[i+n-1]+1,av:av,p:p}}
  if(!best)return null;
  best.s-=Math.max(0,p.dr-20)/12+(w.win=="night"&&w.lim.moon?p.gl:0);
  var e=evFor(w,k,p.id);if(e){best.ev=e[3]+(e[5]=="hike"?": "+e[4].charAt(0).toLowerCase()+e[4].slice(1):"");if(best.s>=60)best.s+=6}
  else if(w.lk=="star"&&MET8[k.slice(5)]){best.ev=MET8[k.slice(5)]+" meteors peak around tonight";if(best.s>=60)best.s+=6}
  best.s=Math.max(0,Math.min(100,Math.round(best.s)));return best}
/* Tries every spot picked for the hobby that is close enough for that day, and keeps the best one. from/to (hours) limit it to one gap. */
function rate(w,k,from,to){var id=w.id+k+(from==null?"":"|"+from+"-"+to);if(RK[id])return RK[id];
  var H=hours(w,k).filter(function(h){return from==null||(h>=from&&h+1<=to)}),off=dowk(k)>4||hol(k),mx=off?X.S.gs.far:Math.min(45,X.S.gs.far),N=near(),L=N.filter(function(p){return w.spots.indexOf(p.id)>=0&&p.dr<=mx});
  if(!L.length)L=[N[0]];
  var R=L.map(function(p){return rateAt(w,k,p,H)}).filter(Boolean).sort(function(a,b){return b.s-a.s}),best=R[0]||{s:0,none:1,nowx:!L.some(function(p){return wxAt(p,k,12)})};best.all=R;return RK[id]=best}
function gname(s,none){return none?"No free time":s>=87?"Great":s>=75?"Good":s>=50?"Fair":"Poor"}
function gcls(s){return s>=87?"g3":s>=75?"g2":""}
function pstart(per,k){var d=pd(k);return per=="week"?addD(k,-((d.getDay()+6)%7)):per=="month"?k.slice(0,8)+"01":k.slice(0,4)+"-01-01"}
function pnm(per,st){return per=="week"?(st==pstart("week",X.TD)?"this week":st==addD(pstart("week",X.TD),7)?"next week":"the week of "+fms(st).replace(/^\w+, /,"")):per=="month"?MON[+st.slice(5,7)-1]:st.slice(0,4)}
function gds(){return X.S.gd.filter(function(w){return item(w.t)&&skill(w.sk)})}
function wname(w){var s=skill(w.sk);return s?s.name:""}
/* The best days for one hobby: never more than its number per week or month, counting days already done or planned. */
function picks(w){var n=item(w.t),L=[],by={},ks=[];
  for(var i=0;i<HZN;i++){var k=addD(X.TD,i),p=pstart(n.per,k);if(!by[p]){by[p]=[];ks.push(p)}by[p].push(k)}
  ks.forEach(function(p){var used={};(n.logs||[]).concat(n.cal||[]).forEach(function(d){if(pstart(n.per,d)==p&&((n.logs||[]).indexOf(d)>=0||d>=X.TD))used[d]=1});
    var need=n.goal-Object.keys(used).length;if(need<=0)return;
    by[p].filter(function(k){return !used[k]&&w.skip.indexOf(k)<0}).map(function(k){return{k:k,r:rate(w,k),w:w,p:p}}).filter(function(x){return x.r.s>=w.min})
      .sort(function(a,b){return b.r.s-dd(b.k,X.TD)*.4-(a.r.s-dd(a.k,X.TD)*.4)}).slice(0,need).forEach(function(x){L.push(x)})});
  return L.sort(function(a,b){return a.k<b.k?-1:1})}
function allPicks(){var L=[];gds().forEach(function(w){L=L.concat(picks(w))});return L.sort(function(a,b){return a.k<b.k?-1:a.k>b.k?1:0})}
function mval(m,v){return m=="moon"&&v<1?"no moon":m=="mud"?(v<.05?"dry ground":v.toFixed(1)+" in of rain lately"):m=="temp"?Math.round(v)+"°F":m=="wind"?Math.round(v)+" mph wind":m=="cloud"?Math.round(v)+"% clouds":m=="rain"?Math.round(v)+"% rain chance":m=="hum"?Math.round(v)+"% humidity":m=="air"?"air quality "+Math.round(v):m=="dull"?(v>=70?"a gray, wet one outside":v>=45?"a gray day outside":"nice out"):Math.round(v)+"% moonlight"}
function why(w,r,n){return Object.keys(w.lim).filter(function(m){return r.av[m]!=null}).slice(0,n||3).map(function(m){return mval(m,r.av[m])}).join(", ")}
function sendDay(x){var d=addD(x.k,-x.w.lead);return d<X.TD?X.TD:d}
function dayw(k){var n=dd(k,X.TD);return n==0?"Today":n==1?"Tomorrow":fms(k)}
function w0(w){return w.spots.length>1}

/* How many of a hobby's days in one week or month are already done or planned. */
function usedIn(n,p){var u={};(n.logs||[]).concat(n.cal||[]).forEach(function(d){if(pstart(n.per,d)==p&&((n.logs||[]).indexOf(d)>=0||d>=X.TD))u[d]=1});return Object.keys(u).length}
function alertTxt(x){return[wname(x.w)+": "+dayw(x.k)+" looks "+gname(x.r.s).toLowerCase(),span(x.r.a,x.r.b)+". "+(x.r.p.dr||w0(x.w)?x.r.p.n+", "+drv(x.r.p)+". ":"")+why(x.w,x.r).replace(/^./,function(c){return c.toUpperCase()})+"."+(x.r.ev?" "+x.r.ev+".":"")+(x.w.spot?" "+x.w.spot+".":"")]}
return{X:X,clear:clear,MET:MET,WIN:WIN,LIB:LIB,ALLD:ALLD,SPOT:SPOT,EVS:EVS,HZN:HZN,HOME:HOME,city:city,near:near,place:place,drv:drv,hol:hol,isGA:isGA,evs:evs,fit:fit,rate:rate,picks:picks,allPicks:allPicks,gds:gds,wname:wname,gname:gname,gcls:gcls,pstart:pstart,mval:mval,why:why,sendDay:sendDay,dayw:dayw,fms:fms,span:span,hr:hr,clock:clock,cross:cross,sunA:sunA,moonA:moonA,moonI:moonI,w0:w0,alertTxt:alertTxt,usedIn:usedIn,jobsOn:jobsOn,mineOn:mineOn,plansOn:plansOn,busy:busy,wxAt:wxAt,repOn:repOn}}
globalThis.GoodDaysEngine=GoodDaysEngine;
