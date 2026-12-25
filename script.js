
// ============================================
// THE ULTIMATE DARE SPINNER
// Supabase Multiplayer Version
// ============================================

const SUPABASE_URL = 'https://egfbgsnedejadfpfwfjy.supabase.co';
const SUPABASE_KEY = 'sb_publishable_GCqlGA2KnXRxHP8erbtc3Q_zhshABv6';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = (selector) => document.querySelector(selector);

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
// ADMIN LOGIN UI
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

adminDialog.insertBefore(loginSection, adminDialog.children[1]);

const adminForms = [...document.querySelectorAll('.add')];
const adminLists = [$('#adminPlayers'), $('#adminDares')];

const logoutButton = document.createElement('button');
logoutButton.type = 'button';
logoutButton.className = 'ghost';
logoutButton.textContent = 'Logout';
logoutButton.id = 'logoutButton';
adminDialog.insertBefore(logoutButton, adminForms[0]);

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

  $('#clearBtn').hidden = !isAdmin;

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
        .limit(20)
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
    console.error(historyResult.error);
  } else {
    state.history = historyResult.data;
  }

  render();
}

// ============================================
// DRAWING THE WHEELS
// ============================================

function drawWheel(type) {
  const items = state[type];
  const ctx = wheels[type].canvas.getContext('2d');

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

    wheel.list.replaceChildren(
      ...state[type].map(item => {
        const li = document.createElement('li');
        li.textContent = item.name;
        return li;
      })
    );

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

  // HISTORY WITH DONE / PENDING STATUS

  $('#history').replaceChildren(
    ...state.history.map(item => {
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

      // Only admin can change status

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
    $('#history').textContent =
      'No spins yet. Spin a wheel to start.';
  }
}

// ============================================
// UPDATE DARE STATUS (ADMIN ONLY)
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
    alert('Could not update dare status. Please check admin permissions.');
    return;
  }

  await loadData();
}

// ============================================
// SOUND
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

// ============================================
// WHEEL ANIMATION
// ============================================

function spinWheel(type, selectedName) {
  const wheel = wheels[type];
  const items = state[type];

  const index = items.findIndex(item => item.name === selectedName);

  if (index < 0) return Promise.resolve();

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

function setSpinning(value) {
  spinning = value;

  document.querySelectorAll(
    '.spin:not(dialog .spin), #adminBtn, #clearBtn'
  ).forEach(button => {
    button.disabled = value;
  });

  $('#gameStatus').textContent =
    value ? 'Spinning…' : 'Ready to spin';
}

// ============================================
// SHOW SHARED RESULT
// ============================================

async function showRound(result) {
  if (spinning) return;

  if (!state.players.length || !state.dares.length) {
    return;
  }

  setSpinning(true);

  await Promise.all([
    spinWheel('players', result.player_name),
    spinWheel('dares', result.dare_text)
  ]);

  $('#resultTitle').textContent = 'Your dare';
  $('#resultText').textContent =
    `${result.player_name}\n${result.dare_text}`;

  if (!$('#result').open) {
    $('#result').showModal();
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

  $('#gameStatus').textContent = 'Choosing a player and dare…';

  const { data, error } = await db.rpc('start_dare_round');

  if (error) {
    console.error(error);
    alert('Could not start the round. Please try again.');
    setSpinning(false);
    return;
  }

  lastRoundId = String(data.round_id);

  setSpinning(false);
  await showRound(data);
}

// ============================================
// ADMIN: ADD AND REMOVE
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
  }
}

async function removeItem(type, id) {
  if (!currentSession || state[type].length <= 2) return;

  const table = type === 'players' ? 'players' : 'dares';

  const { error } = await db.from(table).delete().eq('id', id);

  if (error) {
    console.error(error);
    alert('Could not remove this item.');
  }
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
    message.textContent = 'Login failed. Check your email and password.';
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
// CLEAR HISTORY (ADMIN ONLY)
// ============================================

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
  }
};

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

    // Listen for new history AND status changes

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
          });
        }
      }
    )

    .subscribe(status => {
      if (status === 'SUBSCRIBED') {
        $('#online').textContent = 'Live multiplayer connected';
        $('#gameStatus').textContent = 'Ready to spin';
      } else {
        $('#online').textContent = 'Connecting to multiplayer…';
      }
    });
}

// ============================================
// BUTTONS
// ============================================

$('#spinBoth').onclick = play;

document.querySelectorAll('[data-spin]').forEach(button => {
  button.onclick = play;
});

$('#adminBtn').onclick = () => {
  if (!adminDialog.open) {
    adminDialog.showModal();
  }
};

$('#soundBtn').onclick = event => {
  soundOn = !soundOn;

  event.target.textContent = soundOn ? 'Sound on' : 'Sound off';
  event.target.setAttribute('aria-pressed', soundOn);
};

// ============================================
// START APPLICATION
// ============================================

async function startApp() {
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
