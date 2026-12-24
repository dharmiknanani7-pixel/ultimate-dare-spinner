// ---------- Data (saved in this browser) ----------
const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
};
const save = () => {
  try { localStorage.setItem('dareSpinner', JSON.stringify(state)); } catch { /* storage blocked */ }
};

const state = load('dareSpinner', {
  players: ['Dharmik', 'Jenil', 'Keshva', 'Aarav'],
  dares: ['Sing a song', 'Dance for 30 seconds', 'Tell a joke', 'Do 10 jumping jacks',
          'Act like a robot', 'Say a tongue twister', 'Mimic an animal', 'Speak in rhymes'],
  history: []
});

const COLORS = ['#7c3aed', '#0369a1', '#be185d', '#4338ca', '#0f766e', '#a21caf', '#1d4ed8', '#b45309'];
const LIMIT = 16;
const $ = (selector) => document.querySelector(selector);
const wheels = {
  players: { canvas: $('#playerWheel'), list: $('#playerList'), admin: $('#adminPlayers'), angle: 0 },
  dares:   { canvas: $('#dareWheel'),   list: $('#dareList'),   admin: $('#adminDares'),   angle: 0 }
};
let spinning = false;
let soundOn = true;
let audio;

// ---------- Drawing ----------
function drawWheel(type) {
  const items = state[type];
  const ctx = wheels[type].canvas.getContext('2d');
  const slice = (Math.PI * 2) / items.length;
  ctx.clearRect(0, 0, 600, 600);

  items.forEach((item, i) => {
    const start = -Math.PI / 2 + i * slice;
    // Stops the last segment matching the first one
    const color = i === items.length - 1 && i % COLORS.length === 0 ? COLORS[3] : COLORS[i % COLORS.length];
    ctx.beginPath();
    ctx.moveTo(300, 300);
    ctx.arc(300, 300, 300, start, start + slice);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#f3efff55';
    ctx.stroke();

    ctx.save();
    ctx.translate(300, 300);
    ctx.rotate(start + slice / 2);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${type === 'players' ? 28 : 21}px Outfit, sans-serif`;
    ctx.fillText(item.length > 22 ? item.slice(0, 21) + '…' : item, 282, 0, 220);
    ctx.restore();
  });

  ctx.beginPath();
  ctx.arc(300, 300, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#0d0621';
  ctx.fill();
}

function render() {
  for (const type in wheels) {
    drawWheel(type);
    const { list, admin } = wheels[type];
    list.replaceChildren(...state[type].map((name) => Object.assign(document.createElement('li'), { textContent: name })));
    admin.replaceChildren(...state[type].map((name, index) => {
      const li = document.createElement('li');
      const button = Object.assign(document.createElement('button'), { textContent: 'Remove', className: 'ghost' });
      button.disabled = state[type].length <= 2;
      button.onclick = () => { state[type].splice(index, 1); save(); render(); };
      li.append(name, button);
      return li;
    }));
  }
  $('#history').replaceChildren(...state.history.map((text) =>
    Object.assign(document.createElement('li'), { textContent: text })));
  if (!state.history.length) $('#history').textContent = 'No spins yet. Spin a wheel to start.';
}

// ---------- Sound ----------
function beep(frequency, length = 0.05) {
  if (!soundOn) return;
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.08, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + length);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + length);
}

// ---------- Spinning ----------
function spinWheel(type) {
  const wheel = wheels[type];
  const items = state[type];
  const index = Math.floor(Math.random() * items.length);
  const center = (index + 0.5) * (360 / items.length);
  // 5 full turns, then stop with the chosen segment under the top pointer
  wheel.angle += 1800 + ((360 - center - (wheel.angle % 360)) + 360) % 360;
  wheel.canvas.style.transform = `rotate(${wheel.angle}deg)`;

  const ticks = setInterval(() => beep(500), 180);
  return new Promise((resolve) => setTimeout(() => {
    clearInterval(ticks);
    beep(900, 0.35);
    resolve(items[index]);
  }, 4100));
}

async function play(types) {
  if (spinning) return;
  setSpinning(true);
  const results = [];
  for (const type of types) results.push(await spinWheel(type));

  const text = results.join('\n');
  $('#resultTitle').textContent = types.length === 2 ? 'Your dare' : types[0] === 'players' ? 'Selected player' : 'Selected dare';
  $('#resultText').textContent = text;
  $('#result').showModal();
  state.history.unshift(results.join(': '));
  state.history.length = Math.min(state.history.length, 20);
  save();
  render();
  setSpinning(false);
}

function setSpinning(value) {
  spinning = value;
  document.querySelectorAll('.spin:not(dialog .spin), #adminBtn, #clearBtn').forEach((b) => { b.disabled = value; });
  $('#gameStatus').textContent = value ? 'Spinning…' : 'Ready to spin';
}

// ---------- Buttons ----------
$('#spinBoth').onclick = () => play(['players', 'dares']);
document.querySelectorAll('[data-spin]').forEach((b) => { b.onclick = () => play([b.dataset.spin]); });
$('#adminBtn').onclick = () => $('#admin').showModal();
$('#clearBtn').onclick = () => { state.history = []; save(); render(); };
$('#soundBtn').onclick = (event) => {
  soundOn = !soundOn;
  event.target.textContent = soundOn ? 'Sound on' : 'Sound off';
  event.target.setAttribute('aria-pressed', soundOn);
};
document.querySelectorAll('.add').forEach((form) => {
  form.onsubmit = (event) => {
    event.preventDefault();
    const input = form.querySelector('input');
    const value = input.value.trim();
    const items = state[form.dataset.type];
    if (!value) return;
    if (items.length >= LIMIT) return alert(`You can have up to ${LIMIT}. Remove one first.`);
    items.push(value);
    input.value = '';
    save();
    render();
  };
});

render();
document.fonts?.ready.then(render); // redraw once the web font has loaded
