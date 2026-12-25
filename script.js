
// ============================================
// REALTIME CONNECTION - IMPROVED MULTIPLAYER
// ============================================

function connectRealtime() {
  if (channel) {
    db.removeChannel(channel);
    channel = null;
  }

  channel = db
    .channel('dare-spinner-live')

    // Listen for player changes
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'players'
      },
      async () => {
        await loadData();
      }
    )

    // Listen for dare changes
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'dares'
      },
      async () => {
        await loadData();
      }
    )

    // Listen for every history change
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'game_history'
      },
      async payload => {
        console.log('Live history update received:', payload);

        await loadData();
      }
    )

    // Listen for audience vote changes
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'game_votes'
      },
      async () => {
        await loadVotes();
      }
    )

    // Listen for new game rounds
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'game_state'
      },
      async payload => {
        const row = payload.new;

        // Always refresh shared history when game state changes.
        await loadData();

        if (!row || !row.round_id) return;

        const roundId = String(row.round_id);

        // Start the animation on other connected tabs.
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
      console.log('Supabase Realtime status:', status);

      if (status === 'SUBSCRIBED') {
        if ($('#online')) {
          $('#online').textContent =
            'Live multiplayer connected';
        }

        if ($('#gameStatus') && !spinning) {
          $('#gameStatus').textContent = 'Ready to spin';
        }
      } else {
        if ($('#online')) {
          $('#online').textContent =
            'Connecting to multiplayer…';
        }
      }
    });
}
