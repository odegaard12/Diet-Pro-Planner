/* How a workout is told on screen, and which ones are the same session logged twice. Strava names the sports in English and the app keeps them as they come. */
(function () {
  'use strict';

  const KINDS = {
    AlpineSki: 'Esquí', BackcountrySki: 'Esquí de travesía', Badminton: 'Bádminton', Basketball: 'Baloncesto', Canoeing: 'Piragua', Cricket: 'Críquet', Crossfit: 'CrossFit', Dance: 'Baile',
    EBikeRide: 'Bici eléctrica', EMountainBikeRide: 'Bici eléctrica de montaña', Elliptical: 'Elíptica', GravelRide: 'Bici de gravel', Handcycle: 'Bici de manos', HighIntensityIntervalTraining: 'HIIT', Hike: 'Senderismo',
    IceSkate: 'Patinaje sobre hielo', InlineSkate: 'Patinaje', Kayaking: 'Kayak', MountainBikeRide: 'Bici de montaña', NordicSki: 'Esquí de fondo', Padel: 'Pádel', Racquetball: 'Ráquetbol', Ride: 'Bici',
    RockClimbing: 'Escalada', RollerSki: 'Esquí sobre ruedas', Rowing: 'Remo', Run: 'Carrera', Sail: 'Vela', Skateboard: 'Monopatín', Snowshoe: 'Raquetas de nieve', Soccer: 'Fútbol', StairStepper: 'Escaleras',
    StandUpPaddling: 'Paddle surf', Surfing: 'Surf', Swim: 'Natación', TableTennis: 'Tenis de mesa', Tennis: 'Tenis', TrailRun: 'Carrera de montaña', VirtualRide: 'Bici virtual', VirtualRow: 'Remo virtual',
    VirtualRun: 'Carrera virtual', Volleyball: 'Voleibol', Walk: 'Caminata', WeightTraining: 'Fuerza', Wheelchair: 'Silla de ruedas', Windsurf: 'Windsurf', Workout: 'Entreno',
  };
  const kind = (name) => KINDS[name] || name || 'Entreno';
  const strava = (w) => w.source === 'strava' || /^Strava ·/.test(w.notes || '');
  const estimated = (w) => /estimación local/.test(w.notes || '');

  /* What else is known: its title on Strava, or the note written by hand. Nothing when it only repeats the sport. */
  function about(w) {
    const note = String(w.notes || '').trim(), text = strava(w) ? note.replace(/^Strava · /, '').replace(/(^| · )id=\d+\b.*$/, '') : note;
    return normText(text) === normText(kind(w.name)) ? '' : text;
  }

  /* 95 min, and from two hours on, 8 h 45 min. */
  function dur(minutes) {
    const m = Math.round(Number(minutes) || 0);
    return m < 120 ? `${m}\u00a0min` : `${fmt(Math.floor(m / 60))}\u00a0h${m % 60 ? `\u00a0${m % 60}\u00a0min` : ''}`;
  }

  /* Nobody trains twice at the same time: two that share more than half of the longer one are one session sent by two devices. */
  function twins(list) {
    const days = new Map(), out = [], start = (w) => Number(w.time.slice(0, 2)) * 60 + Number(w.time.slice(3, 5));
    list.forEach((w) => { if (w.time && Number(w.minutes) > 0) days.set(w.date, [...(days.get(w.date) || []), w]); });
    days.forEach((l) => l.forEach((a, i) => l.slice(i + 1).forEach((b) => {
      const shared = Math.min(start(a) + Number(a.minutes), start(b) + Number(b.minutes)) - Math.max(start(a), start(b));
      if (shared > Math.max(a.minutes, b.minutes) / 2) out.push([a, b]);
    })));
    return out.sort((x, y) => y[0].date.localeCompare(x[0].date));
  }

  /* A session in the timeline of a day, and the notice when it is there twice. */
  const card = (w) => `<div class="tl-card sport"><div><b>${esc(kind(w.name))} · ${dur(w.minutes)}</b><small>${esc(about(w) || 'Entreno')}</small></div><strong title="${estimated(w) ? 'Estimación local: Strava no dio las kcal de esta sesión' : ''}">${estimated(w) ? '≈' : ''}+${fmt(Math.round(w.kcal))}</strong><span class="mini-actions"><button class="mini-delete" title="Borrar" aria-label="Borrar" onclick="deleteWorkout(${Number(w.id)})">×</button></span></div>`;
  const twice = (list) => twins(list).length ? '<p class="muted">La misma sesión está apuntada dos veces. <button class="text-btn" type="button" onclick="dppTwins()">Elegir cuál se queda</button></p>' : '';

  window.DPPWorkout = {kind, strava, estimated, about, dur, twins, card, twice};
})();
