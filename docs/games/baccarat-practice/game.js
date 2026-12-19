'use strict';
const names = {player:'プレイヤー',banker:'バンカー',tie:'タイ'};
const outcomeMarks = {player:'P',banker:'B',tie:'T'};
const suits = [['♠','スペード'],['♥','ハート'],['♦','ダイヤ'],['♣','クラブ']];
const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const minimumStake = 10;
const courtRanks = {J:'jack',Q:'queen',K:'king'};
// Clockwise from an upward drag.
const peelDirections = [[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];
const pipPositions = {
  A:[[3,2]],2:[[1,2],[5,2]],3:[[1,2],[3,2],[5,2]],
  4:[[1,1],[1,3],[5,1],[5,3]],
  5:[[1,1],[1,3],[3,2],[5,1],[5,3]],
  6:[[1,1],[1,3],[3,1],[3,3],[5,1],[5,3]],
  7:[[1,1],[1,3],[2,2],[3,1],[3,3],[5,1],[5,3]],
  8:[[1,1],[1,3],[2,2],[3,1],[3,3],[4,2],[5,1],[5,3]],
  9:[[1,1],[1,3],[2,1],[2,3],[3,2],[4,1],[4,3],[5,1],[5,3]],
  10:[[1,1],[1,3],[2,1],[2,2],[2,3],[4,1],[4,2],[4,3],[5,1],[5,3]]
};
const number = new Intl.NumberFormat('ja-JP',{maximumFractionDigits:1});
const byId = id => document.getElementById(id);
const sideButtons = [...document.querySelectorAll('.choices button')];
const stakeButtons = [...document.querySelectorAll('.chips button')];
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
let shoe, balance, side, stake, history, dealing;

function shuffledShoe() {
  const cards = [];
  for (let deck = 0; deck < 8; deck++) {
    for (const [symbol,suit] of suits) {
      for (const [index,rank] of ranks.entries()) {
        cards.push({symbol,suit,rank,value:index < 9 ? index+1 : 0});
      }
    }
  }
  for (let index = cards.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [cards[index],cards[other]] = [cards[other],cards[index]];
  }
  return cards;
}

function score(cards) {
  return cards.reduce((sum,card) => sum + card.value,0) % 10;
}

function bankerDraws(total, third) {
  if (third === undefined) return total <= 5;
  if (total <= 2) return true;
  if (total === 3) return third !== 8;
  if (total === 4) return third >= 2 && third <= 7;
  if (total === 5) return third >= 4 && third <= 7;
  return total === 6 && (third === 6 || third === 7);
}

// Store balances as tenths of a chip so commission stays exact.
function netTenths(chosen, winner, amount) {
  if (winner === chosen) return amount * {player:10,banker:9.5,tie:80}[winner];
  return winner === 'tie' ? 0 : -amount * 10;
}

function courtPortrait(rank) {
  const portrait = document.createElement('span');
  portrait.className = 'court-portrait court-' + courtRanks[rank];
  portrait.setAttribute('aria-hidden','true');
  return portrait;
}

function faceDownCard(position) {
  const back = document.createElement('span');
  back.className = 'card face-down';
  back.setAttribute('role','img');
  back.setAttribute('aria-label','伏せた' + position + '枚目');
  return back;
}

function showHand(hand, cards, dealt = cards.length) {
  const row = byId(hand+'-cards');
  row.replaceChildren();
  for (const card of cards) {
    const element = document.createElement('span');
    element.className = 'card' + ('♥♦'.includes(card.symbol) ? ' red' : '');
    element.setAttribute('role','img');
    element.setAttribute('aria-label',card.suit+'の'+card.rank);
    if (courtRanks[card.rank]) {
      element.classList.add('court-card');
      const label = document.createElement('span');
      label.className = 'court-rank';
      label.textContent = card.rank + card.symbol;
      element.append(label,courtPortrait(card.rank));
    } else {
      element.append(card.rank,document.createElement('br'),card.symbol);
    }
    row.append(element);
  }
  for (let index = cards.length; index < dealt; index++) {
    row.append(faceDownCard(index + 1));
  }
  for (let index = dealt; index < 2; index++) {
    const placeholder = document.createElement('span');
    placeholder.className = 'card empty';
    placeholder.setAttribute('aria-hidden','true');
    row.append(placeholder);
  }
  byId(hand+'-score').textContent = cards.length ? score(cards) : '–';
}

// Keep only the part of the card back that each drag has yet to uncover.
function coveredPolygon(progress, width, height) {
  let polygon = [[0,0],[1,0],[1,1],[0,1]];
  for (const [direction,amount] of progress.entries()) {
    if (amount === 0 || polygon.length === 0) continue;
    const [x,y] = peelDirections[direction];
    const limit = Math.min(0,x * width) + Math.min(0,y * height) +
      amount / 100 * (Math.abs(x) * width + Math.abs(y) * height);
    const distance = point => point[0] * x * width + point[1] * y * height - limit;
    const remaining = [];
    for (const [index,point] of polygon.entries()) {
      const next = polygon[(index + 1) % polygon.length];
      const from = distance(point);
      const to = distance(next);
      if (from >= 0) remaining.push(point);
      if ((from > 0 && to < 0) || (from < 0 && to > 0)) {
        const fraction = from / (from - to);
        remaining.push([
          point[0] + fraction * (next[0] - point[0]),
          point[1] + fraction * (next[1] - point[1])
        ]);
      }
    }
    polygon = remaining;
  }
  return polygon;
}

function squeeze(card, hand, position, focus) {
  const panel = byId('squeeze');
  const pad = byId('squeeze-pad');
  const surface = byId('squeeze-card');
  const face = byId('squeeze-face');
  const back = surface.querySelector('.squeeze-back');
  const pips = byId('squeeze-pips');
  const peel = byId('peel-card');
  const open = byId('open-card');
  surface.classList.remove('is-peeking','has-peeked');

  byId('squeeze-title').textContent = names[hand] + 'の' + position + '枚目';
  face.classList.toggle('red','♥♦'.includes(card.symbol));
  const positions = pipPositions[card.rank];
  face.querySelector('.court-portrait')?.remove();
  pips.replaceChildren();
  if (positions) {
    for (const [row,column] of positions) {
      const pip = document.createElement('span');
      pip.style.gridArea = row + ' / ' + column;
      pip.textContent = card.symbol;
      pip.classList.toggle('large',card.rank === 'A');
      pips.append(pip);
    }
  } else {
    face.append(courtPortrait(card.rank));
  }

  const progress = Array(peelDirections.length).fill(0);
  let direction = 0;
  let gesture;
  back.style.webkitClipPath = back.style.clipPath = '';
  panel.hidden = false;
  const {width,height} = surface.getBoundingClientRect();
  if (focus) peel.focus({preventScroll:true});

  return new Promise(resolve => {
    const listeners = new AbortController();
    const options = {signal:listeners.signal};
    function finish() {
      listeners.abort();
      if (gesture?.type === 'pointer' && pad.hasPointerCapture(gesture.id)) pad.releasePointerCapture(gesture.id);
      resolve();
    }

    function reveal(percent) {
      const previous = progress[direction];
      let limit = Math.max(0,Math.min(85,percent));
      progress[direction] = limit;
      let polygon = coveredPolygon(progress,width,height);
      const coverArea = points => Math.abs(points.reduce((twiceArea,[x,y],index) => {
        const [nextX,nextY] = points[(index+1) % points.length];
        return twiceArea + x*nextY - y*nextX;
      },0)) / 2;
      // Stop a fast swipe at the last covered sliver instead of dropping the swipe.
      if (coverArea(polygon) < 0.04) {
        let allowed = previous;
        for (let step = 0; step < 10; step++) {
          const amount = (allowed + limit) / 2;
          progress[direction] = amount;
          if (coverArea(coveredPolygon(progress,width,height)) >= 0.04) allowed = amount;
          else limit = amount;
        }
        progress[direction] = allowed;
        polygon = coveredPolygon(progress,width,height);
      }
      const shape = 'polygon(' + polygon.map(([x,y]) =>
        (x*100).toFixed(3) + '% ' + (y*100).toFixed(3) + '%'
      ).join(',') + ')';
      back.style.webkitClipPath = back.style.clipPath = shape;
      const peeking = progress.some(amount => amount > 0);
      surface.classList.toggle('is-peeking',peeking);
      // Keep the squeeze hints off for this card once it has been peeled, even if the drag returns to zero.
      if (peeking) surface.classList.add('has-peeked');
    }

    function moveGesture(x,y) {
      const dx = x - gesture.x;
      const dy = y - gesture.y;
      if (gesture.start === undefined) {
        if (Math.hypot(dx,dy) < 5) return;
        const octant = Math.round(Math.atan2(dx,-dy) / (Math.PI / 4));
        direction = (octant + 8) % 8;
        gesture.start = progress[direction];
      }
      const [axisX,axisY] = peelDirections[direction];
      const travel = dx * axisX + dy * axisY;
      const span = width * Math.abs(axisX) + height * Math.abs(axisY);
      reveal(gesture.start + 70 * travel / span);
    }

    peel.addEventListener('click',() => reveal(progress[direction] + 18),options);
    open.addEventListener('click',finish,options);

    // Route touch directly so each lift and new contact gets a fresh direction.
    const touchOptions = {...options,passive:false};
    pad.addEventListener('touchstart',event => {
      if (event.touches.length !== 1) return;
      event.preventDefault();
      const touch = event.changedTouches[0];
      gesture = {type:'touch',id:touch.identifier,x:touch.clientX,y:touch.clientY};
    },touchOptions);
    pad.addEventListener('touchmove',event => {
      if (gesture?.type !== 'touch') return;
      const touch = Array.from(event.changedTouches).find(item => item.identifier === gesture.id);
      if (!touch) return;
      event.preventDefault();
      moveGesture(touch.clientX,touch.clientY);
    },touchOptions);
    function endTouch(event) {
      if (gesture?.type === 'touch' && Array.from(event.changedTouches).some(touch => touch.identifier === gesture.id)) {
        gesture = undefined;
      }
    }
    pad.addEventListener('touchend',endTouch,options);
    pad.addEventListener('touchcancel',endTouch,options);

    pad.addEventListener('pointerdown',event => {
      if (event.pointerType === 'touch' || !event.isPrimary || event.button !== 0) return;
      gesture = {type:'pointer',id:event.pointerId,x:event.clientX,y:event.clientY};
      pad.setPointerCapture(event.pointerId);
    },options);
    pad.addEventListener('pointermove',event => {
      if (gesture?.type === 'pointer' && gesture.id === event.pointerId) moveGesture(event.clientX,event.clientY);
    },options);
    function endPointer(event) {
      if (gesture?.type === 'pointer' && gesture.id === event.pointerId) gesture = undefined;
    }
    pad.addEventListener('pointerup',endPointer,options);
    pad.addEventListener('pointercancel',endPointer,options);
    pad.addEventListener('lostpointercapture',endPointer,options);
  });
}

function updateControls() {
  byId('balance').textContent = number.format(balance/10);
  for (const button of sideButtons) {
    button.setAttribute('aria-pressed',button.dataset.side === side);
    button.disabled = dealing;
  }
  for (const button of stakeButtons) {
    const amount = Number(button.dataset.stake);
    button.setAttribute('aria-pressed',amount === stake);
    button.disabled = dealing || amount*10 > balance;
  }
  byId('squeeze-mode').disabled = dealing || side === 'tie';
  byId('mode-note').textContent = side === 'tie' ? '両方の札を依頼で開く' : '相手側はオープンを依頼';
  byId('reset').disabled = dealing;
  byId('deal').disabled = dealing || balance < stake*10;
  byId('deal').textContent = dealing ? '配札中…' : balance < minimumStake*10 ? 'チップ不足' : stake+'チップで配る';
}

function showHistory() {
  const board = byId('history');
  const empty = history.length === 0;
  byId('history-empty').hidden = !empty;
  byId('history-key').hidden = empty;
  board.hidden = empty;
  board.replaceChildren();

  let previous, streak;
  for (const winner of history) {
    if (winner !== previous) {
      const column = document.createElement('li');
      streak = document.createElement('ol');
      streak.setAttribute('aria-label',names[winner]+'の列');
      column.append(streak);
      board.append(column);
      previous = winner;
    }
    const mark = document.createElement('li');
    mark.className = 'history-mark';
    mark.dataset.side = winner;
    mark.textContent = outcomeMarks[winner];
    mark.setAttribute('aria-label',names[winner]);
    streak.append(mark);
  }
  board.scrollLeft = board.scrollWidth;
}

function requestOpen(hand, position, focus) {
  const panel = byId('request-panel');
  const button = byId('request-open');
  const cardName = names[hand] + 'の' + position + '枚目';
  byId('request-title').textContent = cardName;
  button.setAttribute('aria-label',cardName + 'のオープンを依頼');
  panel.hidden = false;
  if (focus) button.focus({preventScroll:true});

  return new Promise(resolve => {
    button.addEventListener('click',() => {
      panel.hidden = true;
      resolve();
    },{once:true});
  });
}

function chooseOpeningSide(focus) {
  const panel = byId('opening-panel');
  const own = byId('open-own');
  const other = byId('open-other');
  const first = side === 'banker' ? 'banker' : 'player';
  const second = first === 'player' ? 'banker' : 'player';
  own.textContent = side === 'tie' ? 'プレイヤー側を先に開く' : '自分側を先に開く';
  other.textContent = side === 'tie' ? 'バンカー側を先に開く' : '相手側に先に開いてもらう';
  panel.hidden = false;
  panel.scrollIntoView({block:'nearest'});
  if (focus) own.focus({preventScroll:true});

  return new Promise(resolve => {
    const listeners = new AbortController();
    function choose(hand) {
      listeners.abort();
      panel.hidden = true;
      resolve(hand);
    }
    own.addEventListener('click',() => choose(first),{signal:listeners.signal});
    other.addEventListener('click',() => choose(second),{signal:listeners.signal});
  });
}

async function play() {
  if (dealing || balance < stake*10) return;
  const squeezeMode = byId('squeeze-mode').checked;
  const squeezePanel = byId('squeeze');
  const returnFocus = document.activeElement === byId('deal');
  dealing = true;
  updateControls();
  if (shoe.length < 6) shoe = shuffledShoe();
  const hands = {player:[],banker:[]};
  const shown = {player:[],banker:[]};
  showHand('player',[]);
  showHand('banker',[]);
  const status = byId('result');
  status.textContent = '配札中…';
  const interval = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 165;
  async function dealFaceDown(hand) {
    if (interval) await delay(interval);
    const position = hands[hand].push(shoe.pop());
    const row = byId(hand+'-cards');
    const back = faceDownCard(position);
    back.classList.add('fresh-deal');
    const slot = row.children[position - 1];
    if (slot) slot.replaceWith(back);
    else row.append(back);
  }
  async function revealNext(hand, {opponentAlreadyRequested = false} = {}) {
    const position = shown[hand].length + 1;
    const card = hands[hand][position - 1];
    if (hand !== side && !opponentAlreadyRequested) {
      await requestOpen(hand,position,returnFocus);
    } else if (hand === side && squeezeMode) {
      await squeeze(card,hand,position,returnFocus);
      squeezePanel.hidden = true;
    } else if (interval) {
      await delay(interval);
    }
    shown[hand].push(card);
    showHand(hand,shown[hand],hands[hand].length);
  }

  for (const hand of ['player','banker','player','banker']) await dealFaceDown(hand);
  status.textContent = '両側に2枚ずつ配りました';
  const first = await chooseOpeningSide(returnFocus);
  const second = first === 'player' ? 'banker' : 'player';
  status.textContent = 'カードをオープンしています';
  const firstOpening = {opponentAlreadyRequested: side !== 'tie' && first !== side};
  await revealNext(first,firstOpening);
  await revealNext(first,firstOpening);
  await revealNext(second);
  await revealNext(second);

  const playerTotal = score(hands.player);
  const bankerTotal = score(hands.banker);
  if (playerTotal < 8 && bankerTotal < 8) {
    let playerThird;
    if (playerTotal <= 5) {
      await dealFaceDown('player');
      await revealNext('player');
      playerThird = hands.player[2].value;
    }
    if (bankerDraws(bankerTotal,playerThird)) {
      await dealFaceDown('banker');
      await revealNext('banker');
    }
  }

  const difference = score(hands.player) - score(hands.banker);
  const winner = difference > 0 ? 'player' : difference < 0 ? 'banker' : 'tie';
  const net = netTenths(side,winner,stake);
  balance += net;
  history.push(winner);
  if (history.length > 12) history.shift();
  showHistory();
  if (stake*10 > balance) stake = minimumStake;
  dealing = false;
  updateControls();
  const title = document.createElement('strong');
  title.textContent = winner === 'tie' ? 'タイ（引き分け）' : names[winner]+'の勝ち';
  let change = net === 0 ? '賭けチップ返却' : (net > 0 ? '+' : '−')+number.format(Math.abs(net)/10)+' チップ';
  if (balance < minimumStake*10) change += '。やり直しボタンで再開できます。';
  const changeLine = document.createElement('span');
  changeLine.textContent = change;
  status.replaceChildren(title,changeLine);
  if (returnFocus) byId(balance < minimumStake*10 ? 'reset' : 'deal').focus({preventScroll:true});
}

function reset() {
  shoe = shuffledShoe();
  balance = 10000;
  side = 'player';
  stake = 50;
  history = [];
  dealing = false;
  showHand('player',[]);
  showHand('banker',[]);
  showHistory();
  updateControls();
  byId('result').textContent = '賭け先とチップを選んで、カードを配る';
}
for (const button of sideButtons) button.addEventListener('click',() => {side=button.dataset.side;updateControls()});
for (const button of stakeButtons) button.addEventListener('click',() => {stake=Number(button.dataset.stake);updateControls()});
byId('deal').addEventListener('click',play);
byId('reset').addEventListener('click',reset);
reset();
