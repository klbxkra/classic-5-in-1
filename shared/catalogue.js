export const GAMES = Object.freeze([
  { id: 'word-twister', icon: '🔤', accent: '#f59e0b', name: 'Word Twister', key: '1' },
  { id: 'penguin-plunge', icon: '🐧', accent: '#38bdf8', name: 'Penguin Plunge', key: '2' },
  { id: 'hangman', icon: '✏️', accent: '#34d399', name: 'Hangman', key: '3' },
  { id: 'minesweeper', icon: '💣', accent: '#60a5fa', name: 'Minesweeper', key: '4' },
  { id: 'iron-bastion', icon: '🛡️', accent: '#14b8a6', name: 'Iron Bastion', key: '5' },
  { id: 'five-guess', icon: '🟦', accent: '#a78bfa', name: 'Five Guess', key: '6' },
  { id: 'klondike', icon: '🃏', accent: '#4ade80', name: 'Klondike', key: '7' },
  { id: 'sudoku', icon: '🔢', accent: '#f472b6', name: 'Sudoku Daily', key: '8' },
  { id: 'freecell', icon: '♣', accent: '#5eead4', name: 'FreeCell', key: '9' },
  { id: 'pixel-picnic', icon: '🍓', accent: '#fbbf24', name: 'Pixel Picnic', key: '0' },
  { id: 'switchyard', icon: '🚂', accent: '#ffc566', name: 'Switchyard', key: 's' },
  { id: 'prism-break', icon: '💠', accent: '#6ef9ff', name: 'Prism Break', key: 'p' },
  { id: 'emberwild', icon: '🦊', accent: '#ffbb64', name: 'Emberwild', key: 'e' },
].map(g=>({...g, url:'./games/'+g.id+'/index.html'})));
export const GAME_META = Object.fromEntries(GAMES.map(g=>[g.id,g]));
export const GAME_IDS = Object.freeze(GAMES.map(g=>g.id));

export function resumable(storage) {
  const result=[];
  for (const game of GAMES) {
    const data=storage.get(game.id+':current');
    // Only look up the most recent card challenge, avoiding a scan of all deals.
    if (game.id==='freecell' || game.id==='klondike') {
      const last=storage.get(game.id+':lastStage');
      if (Number.isInteger(last?.seed) && Number.isInteger(last.number)) {
        const tour=game.id==='freecell';
        const save=storage.get(game.id+(tour?':stage:':':challenge:')+last.seed);
        const moves=tour ? save?.actions?.length : save?.moves;
        const active=data && !data.won && data.status!=='won' && (data.moves || data.actions?.length);
        if (moves && !save.won && save.status!=='won' && (!active || save.updated>=(data.updated||0))) {
          const url=game.url+(tour?'?stage='+last.number:'?challenge='+last.seed);
          const progress=(tour?'Stage ':'Challenge ')+last.number+' · '+moves+(moves===1?' move':' moves');
          result.push({...game,url,progress,updated:save.updated});
          continue;
        }
      }
    }
    if (!data || data.done || data.won || data.status && !['playing','round_won'].includes(data.status)) continue;
    let progress;
    if (game.id==='emberwild' && data.party?.length) progress=data.battle?'Battle in progress':Number(data.badges||0)+'/3 lenses · '+data.party.length+' allies';
    if (game.id==='prism-break' && data.state?.ticks) progress=(data.state.overdrive?'Overdrive ':'Arena ')+(Number(data.state.stage)+1)+' · '+Number(data.state.score).toLocaleString()+' pts';
    if (game.id==='switchyard' && data.moves) progress='Room '+(Number(data.index)+1);
    if (game.id==='freecell' && data.actions?.length) progress='Deal #'+Number(data.seed)+' · '+data.actions.length+' moves';
    if (game.id==='klondike' && data.moves && Array.isArray(data.foundations)) progress=data.foundations.flat().length+' home';
    if (game.id==='sudoku' && (data.values!==data.puzzle || data.notes?.some(Boolean))) progress=data.difficulty+' · '+Math.floor(data.elapsed/60)+'m';
    if (game.id==='five-guess' && data.guesses?.length) progress=data.guesses.length+'/6 guesses';
    if (game.id==='pixel-picnic' && data.moves) progress='Picture '+(Number(data.id)+1);
    if (game.id==='penguin-plunge' && data.round) progress='Round '+Number(data.round);
    if (progress) result.push({...game,progress,updated:data.updated||0});
  }
  return result.sort((a,b)=>b.updated-a.updated).slice(0,3);
}
