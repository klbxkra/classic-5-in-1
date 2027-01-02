// Emberwild's beacon route. Map letters become one-tile landmarks. Coordinates
// never enter save data as lookup keys, so a trail can move without losing loot.
const note = (name, text, kind='sign') => ({kind,name,text});
const home = note('Lantern lodge','Rest here to heal the whole team and stock up for the trail.','healer');
const chest = {kind:'chest', name:'Supply crate'};
const link = (to, lock, hint) => ({kind:'portal',to,lock,hint});
const bar = lock => ({kind:'gate',lock,name:'Locked passage'});
const switchAt = (name,key,text) => ({kind:'shrine',name,key,text});
const fight = (kind,name,key,lineup,text,after) => ({
  kind,name,key,text,after,enemies:lineup.map(([id,level])=>({id,level}))
});
const maps = [];
function region(name,theme,plan,landmarks,wild) {
  const items=[];
  const rows=plan.split('\n').map((line,y)=>line.replace(/[a-zA-Z+@]/g,(ch,x)=>{
    if (ch!=='@') items.push({...landmarks[ch],x,y,mark:ch});
    return 'WEND'.includes(ch) && landmarks[ch]?.kind==='portal' ? '=' : '.';
  }));
  maps.push({name,theme,rows,items,wild});
}

region('Wickhaven','coast',`~~~~~~~~~~~^^^^^~~~~~~~
~~~~~:::..###...##~~~~~
~~~::...####.H...###~~~
~~::..h....#.....###::~
~::.......S...........~
~:...##...###..##...::~
~:.......+.....##.~~~~~
~:..V.....@....P=====E~
~::.....##......~.~~~~~
~~:...#####..c..::::~~~
~~~::...###....:::::~~~
~~~~~::::::::::::~~~~~~
~~~~~~~~~~~~~~~~~~~~~~~`,{
  H:note('Glassworks','The storm split the beacon lens. The three keepers carry its shards.','house'),
  h:note('Lookout','Our fishing fleet is still out in the fog. Only a light from Wick Spire can guide it home.','house'),
  S:note('Trail board','Walk into people and signs to talk. Red hearts mark a free rest for your whole team.'),
  '+':home, c:chest,
  V:note('Nella','My brother Pip has the fastest boat in town. He wants to race you to the lighthouse.','villager'),
  P:fight('rival','Pip','pip',[[3,4],[15,3]],'Race you to Wick Spire! Let’s see how you and your partner handle a duel.',
    'The fleet needs our light. Find Alder in Whistlewood for the first lens shard.'),
  E:link(1,'pip','Pip is waiting on the pier. Meet him before crossing.'),
});

region('Whistlewood','grove',`#############~~########
####..,,,####~~##,,.###
##..c.,,,..##~~#,,,,.##
##.#.....#..#~~..,,,,##
#..###.####.===..###..#
#.,,#..,,.###~~#...#..#
#.,,,,,,,..##~~##...K.#
W.,,,#......===.......E
###.##.##,,,~~##.##..##
##,,...#,,,,~~...###.##
##,,,,##.,,.~~.,T.,,,.#
###....#...~~~...,,,,.#
####.S...#~~~~~~.....##
######~~#~~~~~~~#######
####~~~~~~~~~~~~~######`,{
  W:link(0), E:link(2,'alder','Win the first shard from Keeper Alder beside the east bridge.'),
  c:chest,
  S:note('Field notes','The brush hides wild creatures. Weaken one, then cast a lantern. Paths are safe.'),
  T:fight('rival','Scout Kit','kit',[[9,5],[0,5]],'Can you follow my whistle through the woods?',
    'Wild partners join you at their current level. Look for new allies whenever the trail gets tough.'),
  K:fight('keeper','Keeper Alder','alder',[[6,6],[3,7]],'A lens needs a green edge to cut through the mist. Show me your roots run deep.',
    'The green shard is yours! Cross east to Gullmarket. Look for the blue shard in Tidevault.'),
}, {min:4,max:6,pool:[6,6,0,3,9,15]});

region('Gullmarket','coast',`~~~~~~^^###N###^^~~~~~~
~~~:::....#.#....:::~~~
~~::..H.....#..h...::~~
~:...##....S....##...:~
~:.#....##...##....#.:~
~:.#..+.##...##.V..#.:~
~:...................:~
W==...:::::...::::..==E
~~:..::~~~~=~~~~::..:~~
~~~::~~~~~~=~~~~~:c:~~~
~~~~~~~~~~~D~~~~~~~~~~~
~~~~~~~~~~~~~~~~~~~~~~~
~~~~~~~~~~~~~~~~~~~~~~~`,{
  W:link(1), E:link(4,'brine','Find the blue shard in Tidevault, north of town.'), N:link(3),
  D:link(8,'champion','Ferries to Echo Atoll will resume when the beacon shines again.'),
  '+':home, c:chest, S:note('Old compass','North to Tidevault. East to Scoria Rise. The ferry leaves from the south pier.'),
  h:note('Ferry office','Sailors tell of giant creatures haunting the black grass of Echo Atoll.','house'),
  H:note('Lantern post','Too few lanterns? Rest at the lodge to replenish your basic kit.','house'),
  V:note('Old diver','The west winch opens the east sluice. The east winch lifts the vault door.','villager'),
});

region('Tidevault','cave',`^^^^^^^^^^^^^^^^^^^^^^^
^....c.^^^...^^^.B....^
^.^^^..^^..K..^^...^^.^
^.^^^..^^.....^^..^^^.^
^.^^^..^^^^Y^^^^..^^^.^
^..^^..~~~~=~~~~..^^..^
^..^^..^^^^=^^^^..^^..^
^.A^^......=...Z..^^..^
^..^^^.^^^^.^^^^^^^^^.^
^.,,...^.......^..,,..^
^.,,,..^.^...^.^..,,,.^
^..^..^^.^^.^^.^^.^^..^
^........S....X...,,..^
^^^^.^^^^.^.^^^..,,,.^^
^,,,,..^^...^^^,,,,..^^
^..,,......=..^^^^^^^^^
^^^^^^^^^^^W^^^^^^^^^^^`,{
  W:link(2), c:chest, X:bar('west'), Y:bar('east'), Z:bar('east'),
  A:switchAt('West winch','west','The bronze chain rattles. The east sluice is open! Cross the south hall to reach it.'),
  B:switchAt('East winch','east','The vault door rises above the central bridge. Keeper Brine is waiting.'),
  S:note('Flood marks','Turn both winches to open the vault. Start in the west passage.'),
  K:fight('keeper','Keeper Brine','brine',[[12,8],[4,10]],'The blue shard guided divers long before this vault flooded. Ready to dive?',
    'The blue shard is yours! Return south to Gullmarket and climb east to Scoria Rise.'),
}, {min:7,max:9,pool:[3,12,12,15,9]});

region('Scoria Rise','peak',`^^^^^^^^^^^N^^^^^^^^^^^
^^..,,,,...===...,,,..^
^..^.,,,.^^^^^^^..,,,.^
^.,^^^^..^^..c.^^.^,,.^
^.,,.^^.....^^..^.^^..^
^.,,...^^^^^^^..^..T.^^
^...^..^^^^^^....^.^..^
W==.^^.....^^.^^.^^^..^
^^..^^^^^^.^^.^^......^
^,,....^^..^^..^^^^^^.^
^,,,,..^^.^^^..,,,...,^
^^...^....S....,,,.^,,^
^^^..^..^^^^^^.^^^...,^
^^^^...^^^^^^^^^....^^^
^^^^^^^^^^^^^^^^^^^^^^^`,{
  W:link(2), N:link(5), c:chest,
  S:note('Song on a cairn','The bell of dusk rings first, followed by dawn. Noon always comes last.'),
  T:fight('rival','Miner Nell','nell',[[13,10],[1,10]],'Have a spar with us before you head inside?',
    'A stubborn crew! The mine entrance is on the north ridge.'),
}, {min:9,max:11,pool:[1,1,7,10,13]});

region('Belltone Mine','cave',`^^^^^^^^^^^^^^^^^^^^^^^
^^..,,,,....N....,,,..^
^..^,,,,..^..^^..,,,..^
^..^^^^^^...K...^^^^..^
^^^^~~~~~^^...^^~~~~^^^
^^^^~~~~~^^^D^^^~~~~~~^
^..^^...^^^...^^^..^^.^
^^.^^.B..^^.C.^^..F.^.^
^....___.._____..___..^
^,,^.^^^.^^^.^.^.^^^..^
^,,^.....,,...,,....c.^
^..^^^^^..,.S.,..^^^^.^
^...,,,,,.......,,,,..^
^^^.....^^^=^^^....^^^^
^^^^^^^^^^^W^^^^^^^^^^^`,{
  W:link(4), N:link(6,'flint','Keeper Flint carries the last shard.'), D:bar('tuned'),
  B:switchAt('West bell','dusk'), C:switchAt('Middle bell','noon'), F:switchAt('East bell','dawn'),
  S:note('Musical score','Ring west, east, then middle. Each wrong note restarts the song.'),
  c:chest, K:fight('keeper','Keeper Flint','flint',[[10,11],[13,12],[1,13]],
    'I heard the mine sing again. Now win the amber shard in a three-part harmony!',
    'The amber shard completes your lens! Head north to Highmoor to meet Pip.'),
}, {min:11,max:13,pool:[16,13,4,7,16]});

region('Highmoor','peak',`^^^^^^^^^^^N^^^^^^^^^^^
^^^....###...###....^^^
^^..h..##.....##.H...^^
^:...........P.......:^
^...^^^==.....==^^^...^
^..^^^^~~......~^^^^..^
^..##~~..+...V..~~##..^
^..##~~.........~~##..^
^...^^^==.....==^^^...^
^c..^^^.........^^^...^
^^.....^^^...^^^.....^^
^^^^..^^^^.=.^^^^..^^^^
^^^^^^^^^^^W^^^^^^^^^^^`,{
  W:link(5), N:link(7,'race','Finish your race with Pip in the village square.'),
  '+':home, c:chest,
  h:note('Signal hut','The lightkeeper will only trust a champion to turn the beacon.','house'),
  H:note('Workshop','A healthy team shares battle experience. A partner near evolution can turn a duel around.','house'),
  V:note('Gull watcher','All the gulls are flying west. The fleet is closer than you think.','villager'),
  P:fight('rival','Pip','race',[[4,13],[16,14],[7,14]],'We’re neck and neck! Whoever wins takes the lens up to Wick Spire.',
    'Take it! I’ll wait here and watch for the fleet. Rest up before the final ascent.'),
});

region('Wick Spire','night',`~~~~~~~~~~^^^~~~~~~~~~~
~~~~~~~^^^...^^^~~~~~~~
~~~~~~^....D....^~~~~~~
~~~~~^^.##...##.^^~~~~~
~~~~^...##...##...^~~~~
~~~~^.^^.._K_..^^.^~~~~
~~~~^.^^._____.^^.^~~~~
~~~~^..._______...^~~~~
~~~~~^^...___...^^~~~~~
~~~~~~^^^..=..^^^~~~~~~
~~~~~~~~~^^=^^~~~~~~~~~
~~~~~~~~~~~=~~~~~~~~~~~
~~~~~~~~~~~W~~~~~~~~~~~`,{
  W:link(6), D:link(8,'champion','Only the champion can sail the sky ferry.'),
  K:fight('champion','Champion Lux','champion',[[13,14],[10,15],[16,15],[2,16]],
    'One last test. If your team can outshine mine, you can light the beacon.',
    'Champion! The beacon flares and the fleet returns. A second light answers from Echo Atoll.'),
});

region('Echo Atoll','night',`~~~~~~~~~~~N~~~~~~~~~~~
~~~~~::::::=::::::~~~~~
~~~:::,,,.....,,,:::~~~
~~:A..,,,..^..,,,..B~~~
~::,,:...^^^...:,,::~~~
~:,,,.:~....c..~:,,,:~~
~:,,..:~~.###.~~:..,:~~
~::..,,..=...=..,,..::~
~~::,,,..#.+.#..,,,::~~
~~~::....#...#....::~~~
~~~~~===..S.....===~~~~
~~~~~~~~~:...:~~~~~~~~~
~~~~~~~~~W~~~D~~~~~~~~~`,{
  W:link(2), D:link(7), N:link(9,'twins','Defeat both wardens to open the Moonwell trail.'),
  '+':home, c:chest,
  A:fight('keeper','Warden Ash','ash',[[5,16],[8,17],[2,18]],'Our flare guided the ships between the reefs. Can your partners carry that flame?',
    'The island answers your call. My twin guards the eastern lantern.'),
  B:fight('keeper','Warden Rain','rain',[[11,17],[14,18],[17,19]],'The sea once drowned our lanterns. Our creatures kept the flame alive.',
    'The Moonwell calls. Find my twin in the west if you have yet to meet.'),
  S:note('Tide tables','West pier to Gullmarket. East pier to Wick Spire. Hunt rare forms in the brush.'),
}, {min:14,max:15,pool:[1,4,7,10,13,16],rare:[2,5,8,11,14,17]});

region('Moonwell','night',`^^^^^^^^^^^^^^^^^^^^^^^
^^^..,,,..~~~..,,,..^^^
^^^..,,,..~~~..,,,..^^^
^^.,,..^^.....^^..,,.^^
^....^^^.._K_..^^^....^
^..^^^~~._____.~~^^^..^
^..,,.~~.......~~.,,..^
^^.,,.~~^^.=.^^~~.,,.^^
^^^..,,,...=...,,,..^^^
^^^^^..,,.....,,..^^^^^
^^^^^^^^^..=..^^^^^^^^^
^^^^^^^^^^^W^^^^^^^^^^^`,{
  W:link(8),
  K:fight('champion','Pip of the Fleet','moon',[[5,19],[17,20],[8,20],[11,21]],
    'I lit that second beacon with the wardens. Now let’s race by moonlight!',
    'The two beacons shine together! Pip will rematch you with new teams.'),
}, {min:15,max:15,pool:[4,16,7,10,1,13],rare:[11,14,17,2,5,8]});

export const areas = maps.map(({name,theme,rows})=>({name,theme,rows}));
export const badges = w => ['alder','brine','flint'].filter(k=>w.flags[k]).length;
export const cleared = w => !!w.flags.champion;

export function start(seed=0x6d45f027) {
  return {area:0,x:10,y:7,steps:0,flags:{},home:0,seed,brush:0,chimes:0,rounds:0};
}

// Prefer a nearby exit leading to the next objective, even after backtracking.
const song = ['dusk','dawn','noon'];
function goal(w) {
  const f=w.flags;
  switch (w.area) {
    case 0: return f.pip ? ['E','East to Whistlewood'] : ['P','Meet Pip on the east pier'];
    case 1: return f.alder ? ['E','Cross east to Gullmarket'] : ['K','Face Alder by the east bridge'];
    case 2: return !f.brine ? ['N','North to Tidevault'] : f.champion ? ['D','South ferry to Echo Atoll'] : ['E','East to Scoria Rise'];
    case 3:
      if (!f.west) return ['A','Turn the west winch'];
      if (!f.east) return ['B','South hall → east winch'];
      return f.brine ? ['W','Return south to Gullmarket'] : ['K','Meet Brine on the center isle'];
    case 4: return ['N','Find the mine on the north rim'];
    case 5:
      if (!f.tuned) return [['B','F','C'][w.chimes],'Ring west, east, middle · '+w.chimes+'/3'];
      return f.flint ? ['N','North to Highmoor'] : ['K','Meet Flint beyond the bells'];
    case 6: return f.race ? ['N','North to Wick Spire'] : ['P','Race Pip in the north square'];
    case 7: return f.champion ? ['D','North ferry to Echo Atoll'] : ['K','Challenge Lux at the beacon'];
    case 8:
      if (!f.ash) return ['A','Find Warden Ash in the west'];
      if (!f.rain) return ['B','Find Warden Rain in the east'];
      return ['N','North to Moonwell'];
    case 9: return ['K',w.rounds ? 'Rematch Pip · '+w.rounds+(w.rounds===1?' win':' wins') : 'Meet Pip at the Moonwell'];
  }
}
export const objective = w => goal(w)[1];

const crateKey = w => 'crate'+w.area;
function visible(w,item) {
  if (item.kind==='chest') return !w.flags[crateKey(w)];
  if (item.kind==='gate') return !w.flags[item.lock];
  return true;
}

function describe(w,item) {
  const {x,y,mark,lock,key,to}=item;
  let {kind,name}=item;
  if (kind==='portal') {
    name=areas[to].name;
    if (lock && !w.flags[lock]) kind='gate';
  } else if (item.enemies && w.flags[key] && key!=='moon') kind='villager';
  const lit=kind==='shrine' && (!!w.flags[key] || song.indexOf(key)>=0 && song.indexOf(key)<w.chimes);
  return {x,y,kind,name,lit,focus:mark===goal(w)[0]};
}

export function objects(w) {
  return maps[w.area].items.filter(item=>visible(w,item)).map(item=>describe(w,item));
}

function at(w,x,y) {
  return maps[w.area].items.find(item=>item.x===x && item.y===y && visible(w,item));
}
export function walkable(w,x,y) {
  const tile=areas[w.area]?.rows[y]?.[x];
  return !!tile && !'#~^'.includes(tile) && !at(w,x,y);
}

const directions=[[0,-1],[1,0],[0,1],[-1,0]];
const text = text => ({type:'text',text});
function random(w,n) {
  w.seed=(Math.imul(w.seed,1664525)+1013904223)>>>0;
  return Math.floor(w.seed*n/4294967296);
}

function arrive(w,x,y) {
  const [dx,dy]=directions.find(([a,b])=>walkable(w,x+a,y+b));
  w.x=x+dx;
  w.y=y+dy;
  w.brush=0;
}

export function rescue(w) {
  w.area=w.home;
  const lodge=maps[w.area].items.find(p=>p.kind==='healer');
  arrive(w,lodge.x,lodge.y);
}

function travel(w,to) {
  const entry=maps[to].items.find(i=>i.to===w.area);
  w.area=to;
  arrive(w,entry.x,entry.y);
  if (maps[to].items.some(i=>i.kind==='healer')) w.home=to;
  const intro=[
    cleared(w) ? 'Fishing boats crowd the harbor. The whole village has come to welcome them.' : 'The harbor bell sounds through the fog.',
    'Wild creatures hide in the grass. Weaken them, then cast a lantern. Paths are safe.',
    cleared(w) ? 'The ferry sails for Echo Atoll from the south pier.' : w.flags.brine ? 'The route to Scoria Rise is open east of the market.' : 'The blue shard lies in Tidevault, north of the market.',
    'Two rusty winches control the sluices. The water stills when you step inside.',
    'Sparks dance over the scree. Look for strong allies in the brush.',
    'Three bells echo from the stone. A score is carved into the sign.',
    'There’s a lodge in the square. Give your partners a rest before the summit.',
    cleared(w) ? 'The beam sweeps across the sea. Echo Atoll glows on the horizon.' : 'The dark lens faces out to sea. Only the champion can relight it.',
    'The grass shimmers with rare creatures. Two wardens guard the Moonwell.',
    'A familiar whistle carries over the glassy water.',
  ];
  return {type:'travel',text:intro[to]};
}

function ring(w,key) {
  if (w.flags.tuned) return text('All three bells are ringing in harmony.');
  if (song[w.chimes]!==key) {
    w.chimes=0;
    return text('The echoes fade. Start again with the west bell.');
  }
  w.chimes++;
  if (w.chimes===3) {
    w.flags.tuned=true;
    return text('The chord shakes loose a stone door north of the bells.');
  }
  return text(w.chimes===1?'A low note hangs in the air. Answer with the east bell.':'A high chime joins the hum. Finish at the middle bell.');
}

// Repeated Moonwell victories rotate the opposing elements and raise the cap.
function rematch(w) {
  const teams=[[2,14,5,17],[8,11,17,2],[14,5,11,8]];
  return teams[(w.rounds-1)%teams.length].map((id,i)=>({id,level:Math.min(30,19+w.rounds*2+i)}));
}

function use(w,item) {
  const {kind,key,name,lock}=item;
  if (lock && !w.flags[lock]) return text(item.hint || objective(w));
  if (kind==='portal') return travel(w,item.to);
  if (kind==='healer') {
    w.home=w.area;
    return {type:'heal',text:'All partners rested. Basic supplies replenished.'};
  }
  if (kind==='chest') {
    w.flags[crateKey(w)]=true;
    return {type:'gift',tonics:3,lanterns:4,text:'Supply crate! +3 tonics and +4 lanterns.'};
  }
  if (kind==='shrine') {
    if (song.includes(key)) return ring(w,key);
    if (w.flags[key]) return text('This winch is already locked in place.');
    w.flags[key]=true;
  }
  if (item.enemies) {
    const repeat=key==='moon' && w.rounds>0;
    if (w.flags[key] && !repeat) return text(item.after);
    const team=repeat ? rematch(w) : item.enemies;
    return {type:'battle',wild:false,name,key,round:w.rounds,enemies:team.map(m=>({...m})),seed:random(w,2147483646)+1,
      text:repeat ? 'Another lap around the Moonwell? I brought a new team!' : item.text};
  }
  return text(item.text);
}

export function interact(w,dx,dy) {
  if (dx!=null || dy!=null) {
    if (Math.abs(dx)+Math.abs(dy)!==1) return null;
    const item=at(w,w.x+dx,w.y+dy);
    return item ? use(w,item) : null;
  }
  const adjacent=maps[w.area].items.filter(item=>visible(w,item) &&
    Math.abs(w.x-item.x)+Math.abs(w.y-item.y)===1);
  const item=adjacent.find(i=>i.mark===goal(w)[0]) || adjacent[0];
  return item ? use(w,item) : null;
}

export function step(w,dx,dy) {
  if (!Number.isInteger(dx) || !Number.isInteger(dy) || Math.abs(dx)+Math.abs(dy)!==1) return null;
  const x=w.x+dx, y=w.y+dy;
  if (!walkable(w,x,y)) return interact(w,dx,dy);
  w.x=x;
  w.y=y;
  w.steps++;
  const {rows,wild}=maps[w.area];
  if (!wild || rows[y][x]!==',') return null;
  // Two quiet brush steps between encounters. A seventh step guarantees one.
  w.brush++;
  if (w.brush<3 || w.flags.metWild && w.brush<7 && random(w,4)!==0) return null;
  w.flags.metWild=true;
  w.brush=0;
  const rare=wild.rare && random(w,w.area===9?3:6)===0;
  const ids=rare ? wild.rare : wild.pool;
  const id=ids[random(w,ids.length)];
  const level=rare ? 16+random(w,4) : wild.min+random(w,wild.max-wild.min+1);
  return {type:'battle',name:'Wild encounter',wild:true,seed:random(w,2147483646)+1,
    text:rare?'A rare silhouette rises from the brush!':'Weaken the creature to improve your lantern odds.',
    enemies:[{id:id+(id%3===0 && level>=9 ? 1 : 0),level}]};
}

export function victory(w,event) {
  const item=maps[w.area].items.find(i=>i.enemies && i.key===event.key);
  if (!item || w.flags[item.key] && (item.key!=='moon' || event.round!==w.rounds)) return null;
  w.flags[item.key]=true;
  if (w.flags.ash && w.flags.rain) w.flags.twins=true;
  if (item.key==='moon') w.rounds++;
  const reward=w.rounds>1 && item.key==='moon' ? 'Moonwell win '+w.rounds+'! Pip is already planning the next lineup.' : item.after;
  return {type:'gift',tonics:3,lanterns:3,text:reward};
}
