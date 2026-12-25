
// ============================================
// THE ULTIMATE DARE SPINNER
// PICNIC EDITION - SUPABASE MULTIPLAYER
// ============================================

const SUPABASE_URL = 'https://egfbgsnedejadfpfwfjy.supabase.co';
const SUPABASE_KEY = 'sb_publishable_GCqlGA2KnXRxHP8erbtc3Q_zhshABv6';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = selector => document.querySelector(selector);

const COLORS = [
  '#7c3aed', '#0369a1', '#be185d', '#4338ca',
  '#0f766e', '#a21caf', '#1d4ed8', '#b45309'
];

const LIMIT = 16;

let state = {
  players: [],
  dares: [],
  history: []
};

let spinning = false;
let soundOn = true;
let audio;
let currentSession = null;
let lastRoundId = null;
let channel = null;
let currentRoundId = null;
let alreadyVoted = false;

const wheels = {
  players: {
    canvas: $('#playerWheel'),
    list: $('#playerList'),
    admin: $('#adminPlayers'),
    angle: 0
  },
  dares: {
    canvas: $('#dareWheel'),
    list: $('#dareList'),
    admin: $('#adminDares'),
    angle: 0
  }
};

// ============================================
// SAFE LOCAL VOTER ID
// ============================================

function getVoterId() {
  let id = localStorage.getItem('picnic_voter_id');

  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('picnic_voter_id', id);
  }

  return id;
}

const voterId = getVoterId();

// ============================================
// ADMIN LOGIN
// ============================================

const adminDialog = $('#admin');

const loginSection = document.createElement('section');
loginSection.id = 'adminLogin';

loginSection.innerHTML = `
  <h3>Admin Login</h3>
  <form id="loginForm">
    <input id="adminEmail" type="email"
      placeholder="Admin email" required>
    <input id="adminPassword" type="password"
      placeholder="Admin password" required>
    <button class="spin" type="submit">Login</button>
    <p id="loginMessage" role="status"></p>
  </form>
`;

if (adminDialog) {
  adminDialog.insertBefore(loginSection, adminDialog.children[1]);
}

const adminForms = [...document.querySelectorAll('.add')];

const adminLists = [
  $('#adminPlayers'),
  $('#adminDares')
].filter(Boolean);

const logoutButton = document.createElement('button');

logoutButton.type = 'button';
logoutButton.className = 'ghost';
logoutButton.textContent = 'Logout';
logoutButton.id = 'logoutButton';

if (adminDialog) {
  adminDialog.insertBefore(logoutButton, adminForms[0]);
}

function updateAdminUI() {
  const isAdmin = !!currentSession;

  loginSection.hidden = isAdmin;
  logoutButton.hidden = !isAdmin;

  adminForms.forEach(form => {
    form.hidden = !isAdmin;
  });

  adminLists.forEach(list => {
    list.hidden = !isAdmin;
  });

  if ($('#clearBtn')) {
    $('#clearBtn').hidden = !isAdmin;
  }

  render();
}

// ============================================
// DATABASE LOADING
// ============================================

async function loadData() {
  const [playersResult, daresResult, historyResult] =
    await Promise.all([
      db.from('players')
        .select('id,name')
        .order('created_at'),

      db.from('dares')
        .select('id,dare_text')
        .order('created_at'),

      db.from('game_history')
        .select('id,round_id,player_name,dare_text,created_at,status')
        .order('created_at', { ascending: false })
        .limit(1000)
    ]);

  if (playersResult.error) {
    console.error(playersResult.error);
  } else {
    state.players = playersResult.data.map(row => ({
      id: row.id,
      name: row.name
    }));
  }

  if (daresResult.error) {
    console.error(daresResult.error);
  } else {
    state.dares = daresResult.data.map(row => ({
      id: row.id,
      name: row.dare_text
    }));
  }

  if (historyResult.error) {
    console.error('History loading error:', historyResult.error);
  } else {
    state.history = historyResult.data;
  }

  render();
  renderLeaderboard();
}

// ============================================
// WHEEL DRAWING
// ============================================

function drawWheel(type) {
  const items = state[type];
  const canvas = wheels[type].canvas;

  if (!canvas) return;

  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, 600, 600);

  if (!items.length) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '28px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No items added', 300, 300);
    return;
  }

  const slice = (Math.PI * 2) / items.length;

  items.forEach((item, i) => {
    const start = -Math.PI / 2 + i * slice;

    ctx.beginPath();
    ctx.moveTo(300, 300);
    ctx.arc(300, 300, 300, start, start + slice);
    ctx.fillStyle = COLORS[i % COLORS.length];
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

    const name = item.name;

    ctx.fillText(
      name.length > 22 ? name.slice(0, 21) + '…' : name,
      282,
      0,
      220
    );

    ctx.restore();
  });

  ctx.beginPath();
  ctx.arc(300, 300, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#0d0621';
  ctx.fill();
}

// ============================================
// RENDERING
// ============================================

function render() {
  for (const type of ['players', 'dares']) {
    const wheel = wheels[type];

    drawWheel(type);

    if (wheel.list) {
      wheel.list.replaceChildren(
        ...state[type].map(item => {
          const li = document.createElement('li');
          li.textContent = item.name;
          return li;
        })
      );
    }

    if (wheel.admin) {
      wheel.admin.replaceChildren(
        ...state[type].map(item => {
          const li = document.createElement('li');
          const button = document.createElement('button');

          button.textContent = 'Remove';
          button.className = 'ghost';
          button.disabled = state[type].length <= 2;

          button.onclick = () => removeItem(type, item.id);

          li.append(item.name, button);
          return li;
        })
      );
    }
  }

  renderHistory();
  renderLeaderboard();
}

function renderHistory() {
  const history = $('#history');

  if (!history) return;

  history.replaceChildren(
    ...state.history.slice(0, 20).map(item => {
      const li = document.createElement('li');

      const details = document.createElement('span');

      details.textContent =
        `${item.player_name}: ${item.dare_text} — `;

      const status = document.createElement('strong');

      status.textContent =
        item.status === 'done' ? 'Done' : 'Pending';

      status.style.color =
        item.status === 'done' ? '#22c55e' : '#f59e0b';

      li.append(details, status);

      if (currentSession) {
        const button = document.createElement('button');

        button.className = 'ghost';

        button.textContent =
          item.status === 'done' ? 'Mark Pending' : 'Mark Done';

        button.onclick = () => updateDareStatus(
          item.id,
          item.status === 'done' ? 'pending' : 'done'
        );

        li.append(button);
      }

      return li;
    })
  );

  if (!state.history.length) {
    history.textContent = 'No spins yet. Spin a wheel to start.';
  }
}

// ============================================
// LEADERBOARD
// Points: 1 point for each completed dare
// ============================================

function renderLeaderboard() {
  const list = $('#leaderboardList');

  if (!list) return;

  const scores = {};

  state.history.forEach(item => {
    if (item.status !== 'done') return;

    const names = item.player_name.split(',').map(name => name.trim());

    names.forEach(name => {
      if (!name) return;
      scores[name] = (scores[name] || 0) + 1;
    });
  });

  const rankings = Object.entries(scores)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  list.replaceChildren(
    ...rankings.map(([name, points], index) => {
      const li = document.createElement('li');

      li.textContent =
        `${index + 1}. ${name} — ${points} points`;

      return li;
    })
  );

  if (!rankings.length) {
    list.textContent = 'Complete dares to appear on the leaderboard!';
  }
}

// ============================================
// DARE STATUS - ADMIN ONLY
// ============================================

async function updateDareStatus(id, status) {
  if (!currentSession) {
    alert('Please log in as admin first.');
    return;
  }

  const { error } = await db
    .from('game_history')
    .update({ status })
    .eq('id', id);

  if (error) {
    console.error(error);
    alert('Could not update dare status.');
    return;
  }

  await loadData();
}

// ============================================
// SOUND EFFECTS
// ============================================

function beep(frequency, length = 0.05) {
  if (!soundOn) return;

  audio ||= new (
    window.AudioContext || window.webkitAudioContext
  )();

  audio.resume();

  const osc = audio.createOscillator();
  const gain = audio.createGain();

  osc.frequency.value = frequency;

  gain.gain.setValueAtTime(0.08, audio.currentTime);

  gain.gain.exponentialRampToValueAtTime(
    0.001,
    audio.currentTime + length
  );

  osc.connect(gain).connect(audio.destination);

  osc.start();
  osc.stop(audio.currentTime + length);
}

function victorySound() {
  beep(523, 0.15);

  setTimeout(() => beep(659, 0.15), 150);
  setTimeout(() => beep(784, 0.3), 300);
}

// ============================================
// COUNTDOWN
// ============================================

async function countdown() {
  const overlay = $('#countdownOverlay');
  const number = $('#countdownNumber');

  if (!overlay || !number) return;

  overlay.hidden = false;

  for (const value of ['3', '2', '1', 'GO!']) {
    number.textContent = value;

    beep(value === 'GO!' ? 900 : 500, 0.15);

    await new Promise(resolve => setTimeout(resolve, 750));
  }

  overlay.hidden = true;
}

// ============================================
// CONFETTI
// ============================================

function launchConfetti() {
  const layer = $('#confettiLayer');

  if (!layer) return;

  layer.replaceChildren();

  for (let i = 0; i < 65; i++) {
    const piece = document.createElement('span');

    piece.className = 'confetti-piece';

    piece.style.left = Math.random() * 100 + '%';
    piece.style.animationDelay = Math.random() * 1.5 + 's';
    piece.style.background = COLORS[i % COLORS.length];

    layer.appendChild(piece);
  }

  setTimeout(() => layer.replaceChildren(), 4000);
}

// ============================================
// SNOWFALL
// ============================================

function createSnowfall() {
  const layer = $('#snowLayer');

  if (!layer || layer.dataset.ready) return;

  layer.dataset.ready = 'true';

  for (let i = 0; i < 35; i++) {
    const snow = document.createElement('span');

    snow.className = 'snowflake';
    snow.textContent = '❄';

    snow.style.left = Math.random() * 100 + '%';
    snow.style.animationDuration = (5 + Math.random() * 8) + 's';
    snow.style.animationDelay = Math.random() * 8 + 's';
    snow.style.opacity = 0.3 + Math.random() * 0.6;

    layer.appendChild(snow);
  }
}

// ============================================
// WHEEL ANIMATION
// ============================================

function spinWheel(type, selectedName) {
  const wheel = wheels[type];
  const items = state[type];

  const index = items.findIndex(item => item.name === selectedName);

  if (index < 0 || !wheel.canvas) {
    return Promise.resolve();
  }

  const center = (index + 0.5) * (360 / items.length);

  wheel.angle +=
    1800 + ((360 - center - (wheel.angle % 360)) + 360) % 360;

  wheel.canvas.style.transform = `rotate(${wheel.angle}deg)`;

  const ticks = setInterval(() => beep(500), 180);

  return new Promise(resolve => {
    setTimeout(() => {
      clearInterval(ticks);
      beep(900, 0.35);
      resolve();
    }, 4100);
  });
}

// ============================================
// SPINNING STATUS
// ============================================

function setSpinning(value) {
  spinning = value;

  document.querySelectorAll(
    '.spin:not(dialog .spin), #adminBtn, #clearBtn'
  ).forEach(button => {
    button.disabled = value;
  });

  if ($('#gameStatus')) {
    $('#gameStatus').textContent =
      value ? 'Spinning…' : 'Ready to spin';
  }
}

// ============================================
// SHARED ROUND RESULT
// ============================================

async function showRound(result, roundId) {
  if (spinning) return;

  if (!state.players.length || !state.dares.length) return;

  setSpinning(true);

  currentRoundId = roundId || null;
  alreadyVoted = false;

  await Promise.all([
    spinWheel('players', result.player_name),
    spinWheel('dares', result.dare_text)
  ]);

  if ($('#resultTitle')) {
    $('#resultTitle').textContent = 'Your picnic dare!';
  }

  if ($('#resultText')) {
    $('#resultText').textContent =
      `${result.player_name}\n${result.dare_text}`;
  }

  if ($('#result') && !$('#result').open) {
    $('#result').showModal();
  }

  launchConfetti();
  victorySound();

  if (currentRoundId) {
    await loadVotes();
  }

  setSpinning(false);
}

// ============================================
// PUBLIC MULTIPLAYER SPIN
// ============================================

async function play() {
  if (spinning) return;

  if (!state.players.length || !state.dares.length) {
    alert('The admin needs to add players and dares first.');
    return;
  }

  setSpinning(true);

  if ($('#gameStatus')) {
    $('#gameStatus').textContent = 'Get ready!';
  }

  await countdown();

  if ($('#gameStatus')) {
    $('#gameStatus').textContent = 'Choosing a player and dare…';
  }

  const { data, error } = await db.rpc('start_dare_round');

  if (error) {
    console.error(error);
    alert('Could not start the round. Please try again.');
    setSpinning(false);
    return;
  }

  lastRoundId = String(data.round_id);

  currentRoundId = lastRoundId;
  alreadyVoted = false;

  await Promise.all([
    spinWheel('players', data.player_name),
    spinWheel('dares', data.dare_text)
  ]);

  if ($('#resultTitle')) {
    $('#resultTitle').textContent = 'Your picnic dare!';
  }

  if ($('#resultText')) {
    $('#resultText').textContent =
      `${data.player_name}\n${data.dare_text}`;
  }

  if ($('#result') && !$('#result').open) {
    $('#result').showModal();
  }

  launchConfetti();
  victorySound();

  // FIX: Reload the latest history after every spin.
  await loadData();

  // Then load the audience votes.
  await loadVotes();

  setSpinning(false);
}

// ============================================
// GROUP DARE MODE
// ============================================

function toggleGroupMode() {
  const panel = $('#groupModePanel');

  if (!panel) return;

  panel.hidden = !panel.hidden;
}

function startGroupDare() {
  if (spinning) return;

  if (state.players.length < 2 || !state.dares.length) {
    alert('Add at least two players and one dare first.');
    return;
  }

  const size = Number($('#groupSize')?.value || 3);

  const shuffled = [...state.players]
    .sort(() => Math.random() - 0.5);

  const group = shuffled
    .slice(0, Math.min(size, shuffled.length))
    .map(player => player.name);

  const dare =
    state.dares[Math.floor(Math.random() * state.dares.length)];

  if ($('#groupResult')) {
    $('#groupResult').textContent =
      `GROUP: ${group.join(', ')}\n\nDARE: ${dare.name}`;
  }

  launchConfetti();
  victorySound();
}

// ============================================
// MYSTERY DARE MODE
// ============================================

function toggleMysteryMode() {
  const panel = $('#mysteryDarePanel');

  if (!panel) return;

  panel.hidden = !panel.hidden;
}

function revealMysteryDare() {
  if (!state.dares.length) {
    alert('No dares available yet.');
    return;
  }

  const dare =
    state.dares[Math.floor(Math.random() * state.dares.length)];

  const output = $('#mysteryDareText');

  if (output) {
    output.textContent = dare.name;
  }

  launchConfetti();
  victorySound();
}

// ============================================
// AUDIENCE VOTING
// ============================================

async function loadVotes() {
  if (!currentRoundId) return;

  const { data, error } = await db
    .from('game_votes')
    .select('vote_type,voter_id')
    .eq('round_id', currentRoundId);

  if (error) {
    console.error('Vote loading error:', error);
    return;
  }

  const counts = {
    legendary: 0,
    hilarious: 0,
    amazing: 0
  };

  alreadyVoted = false;

  data.forEach(vote => {
    if (counts[vote.vote_type] !== undefined) {
      counts[vote.vote_type]++;
    }

    if (vote.voter_id === voterId) {
      alreadyVoted = true;
    }
  });

  if ($('#legendaryVotes')) {
    $('#legendaryVotes').textContent = counts.legendary;
  }

  if ($('#hilariousVotes')) {
    $('#hilariousVotes').textContent = counts.hilarious;
  }

  if ($('#amazingVotes')) {
    $('#amazingVotes').textContent = counts.amazing;
  }

  if ($('#voteStatus')) {
    $('#voteStatus').textContent = alreadyVoted
      ? 'Your vote has been submitted!'
      : 'Choose your vote!';
  }

  document.querySelectorAll('[data-vote]').forEach(button => {
    button.disabled = alreadyVoted;
  });
}

async function submitVote(type) {
  if (!currentRoundId) {
    alert('Spin first to start voting.');
    return;
  }

  if (alreadyVoted) {
    alert('You have already voted for this round.');
    return;
  }

  if (!['legendary', 'hilarious', 'amazing'].includes(type)) {
    return;
  }

  const { error } = await db
    .from('game_votes')
    .insert({
      round_id: currentRoundId,
      vote_type: type,
      voter_id: voterId
    });

  if (error) {
    console.error(error);

    if (error.code === '23505') {
      alreadyVoted = true;
      await loadVotes();
      return;
    }

    alert('Could not submit your vote. Please try again.');
    return;
  }

  alreadyVoted = true;

  await loadVotes();
}

document.querySelectorAll('[data-vote]').forEach(button => {
  button.addEventListener('click', () => {
    submitVote(button.dataset.vote);
  });
});

// ============================================
// RESULT VOTE BUTTON
// ============================================

if ($('#resultVoteBtn')) {
  $('#resultVoteBtn').onclick = () => {
    if ($('#result')?.open) {
      $('#result').close();
    }

    const section = $('#votingSection');

    if (section) {
      section.hidden = false;
      section.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
    }
  };
}

// ============================================
// ADMIN ADD AND REMOVE
// ============================================

async function addItem(type, value) {
  if (!currentSession) {
    alert('Please log in as admin first.');
    return;
  }

  if (state[type].length >= LIMIT) {
    alert(`You can have up to ${LIMIT}. Remove one first.`);
    return;
  }

  const table = type === 'players' ? 'players' : 'dares';

  const record = type === 'players'
    ? { name: value }
    : { dare_text: value };

  const { error } = await db.from(table).insert(record);

  if (error) {
    console.error(error);
    alert('Could not add this item. Please try again.');
    return;
  }

  await loadData();
}

async function removeItem(type, id) {
  if (!currentSession || state[type].length <= 2) return;

  const table = type === 'players' ? 'players' : 'dares';

  const { error } = await db
    .from(table)
    .delete()
    .eq('id', id);

  if (error) {
    console.error(error);
    alert('Could not remove this item.');
    return;
  }

  await loadData();
}

// ============================================
// ADMIN LOGIN
// ============================================

$('#loginForm').onsubmit = async event => {
  event.preventDefault();

  const email = $('#adminEmail').value.trim();
  const password = $('#adminPassword').value;
  const message = $('#loginMessage');

  message.textContent = 'Logging in…';

  const { data, error } = await db.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    message.textContent =
      'Login failed. Check your email and password.';

    console.error(error);
    return;
  }

  currentSession = data.session;
  $('#adminPassword').value = '';

  message.textContent = 'Login successful!';

  updateAdminUI();
};

logoutButton.onclick = async () => {
  await db.auth.signOut();

  currentSession = null;

  updateAdminUI();
};

// ============================================
// ADMIN ADD FORMS
// ============================================

adminForms.forEach(form => {
  form.onsubmit = async event => {
    event.preventDefault();

    const input = form.querySelector('input');
    const value = input.value.trim();
    const type = form.dataset.type;

    if (!value) return;

    await addItem(type, value);

    input.value = '';
  };
});

// ============================================
// CLEAR HISTORY
// ============================================

if ($('#clearBtn')) {
  $('#clearBtn').onclick = async () => {
    if (!currentSession) return;

    if (!confirm('Clear the entire game history?')) return;

    const { error } = await db
      .from('game_history')
      .delete()
      .not('id', 'is', null);

    if (error) {
      console.error(error);
      alert('Could not clear history.');
      return;
    }

    await loadData();
  };
}

// ============================================
// REALTIME CONNECTION
// ============================================

function connectRealtime() {
  if (channel) {
    db.removeChannel(channel);
  }

  channel = db
    .channel('dare-spinner-live')

    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'players'
      },
      loadData
    )

    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'dares'
      },
      loadData
    )

    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'game_history'
      },
      loadData
    )

    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'game_votes'
      },
      loadVotes
    )

    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'game_state'
      },
      async payload => {
        const row = payload.new;
        const roundId = String(row.round_id);

        if (
          row.status === 'completed' &&
          row.player_name &&
          row.dare_text &&
          roundId !== lastRoundId
        ) {
          lastRoundId = roundId;

          await showRound({
            player_name: row.player_name,
            dare_text: row.dare_text
          }, roundId);
        }
      }
    )

    .subscribe(status => {
      if (status === 'SUBSCRIBED') {
        if ($('#online')) {
          $('#online').textContent = 'Live multiplayer connected';
        }

        if ($('#gameStatus')) {
          $('#gameStatus').textContent = 'Ready to spin';
        }
      } else if ($('#online')) {
        $('#online').textContent = 'Connecting to multiplayer…';
      }
    });
}

// ============================================
// BUTTONS
// ============================================

if ($('#spinBoth')) {
  $('#spinBoth').onclick = play;
}

document.querySelectorAll('[data-spin]').forEach(button => {
  button.onclick = play;
});

if ($('#adminBtn')) {
  $('#adminBtn').onclick = () => {
    if (adminDialog && !adminDialog.open) {
      adminDialog.showModal();
    }
  };
}

if ($('#soundBtn')) {
  $('#soundBtn').onclick = event => {
    soundOn = !soundOn;

    event.target.textContent = soundOn ? 'Sound on' : 'Sound off';

    event.target.setAttribute('aria-pressed', soundOn);
  };
}

if ($('#groupModeBtn')) {
  $('#groupModeBtn').onclick = toggleGroupMode;
}

if ($('#startGroupDareBtn')) {
  $('#startGroupDareBtn').onclick = startGroupDare;
}

if ($('#mysteryDareBtn')) {
  $('#mysteryDareBtn').onclick = toggleMysteryMode;
}

if ($('#revealMysteryBtn')) {
  $('#revealMysteryBtn').onclick = revealMysteryDare;
}

// ============================================
// START APPLICATION
// ============================================

async function startApp() {
  createSnowfall();

  const { data, error } = await db.auth.getSession();

  if (error) {
    console.error(error);
  }

  currentSession = data?.session || null;

  updateAdminUI();

  await loadData();

  connectRealtime();

  db.auth.onAuthStateChange((_event, session) => {
    currentSession = session;
    updateAdminUI();
  });
}

startApp();

document.fonts?.ready.then(render);
