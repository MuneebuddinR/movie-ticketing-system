async function apiJson(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || 'Request failed.');
  }
  return body;
}

function parseBool(value) {
  return String(value) === 'true';
}

function toLocalDateInputValue(isoDateLike) {
  const date = new Date(isoDateLike);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toISOString().slice(0, 10);
}

function toDateTimeLocalValue(isoDateLike) {
  const date = new Date(isoDateLike);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function toTimestampFromDateTimeLocal(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(value || ''))) {
    return null;
  }
  return `${value}:00`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatCurrency(cents) {
  const amount = Number(cents || 0) / 100;
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'USD'
  }).format(amount);
}

document.addEventListener('DOMContentLoaded', () => {
  const state = {
    movies: [],
    theaters: [],
    screenings: [],
    movieAnalytics: [],
    editingMovieId: null,
    editingTheaterId: null,
    editingScreeningId: null
  };

  const movieForm = document.getElementById('movie-form');
  const movieIdInput = movieForm?.querySelector('input[name="movieId"]');
  const movieTitleInput = movieForm?.querySelector('input[name="title"]');
  const movieReleaseDateInput = movieForm?.querySelector('input[name="releaseDate"]');
  const movieLengthMinutesInput = movieForm?.querySelector('input[name="lengthMinutes"]');
  const movieOriginalLanguageInput = movieForm?.querySelector('input[name="originalLanguage"]');
  const movieMajorStudioSelect = movieForm?.querySelector('select[name="majorStudio"]');
  const movieCancel = document.getElementById('movie-cancel');
  const moviesBody = document.getElementById('movies-body');
  const movieError = document.querySelector('[data-movie-error]');
  const movieSuccess = document.querySelector('[data-movie-success]');

  const theaterForm = document.getElementById('theater-form');
  const theaterIdInput = theaterForm?.querySelector('input[name="theaterId"]');
  const theaterMaxOccupancyInput = theaterForm?.querySelector('input[name="maxOccupancy"]');
  const theaterIs3dSelect = theaterForm?.querySelector('select[name="is3d"]');
  const theaterFancySoundSelect = theaterForm?.querySelector('select[name="hasFancySound"]');
  const theaterCancel = document.getElementById('theater-cancel');
  const theatersBody = document.getElementById('theaters-body');
  const theaterError = document.querySelector('[data-theater-error]');
  const theaterSuccess = document.querySelector('[data-theater-success]');

  const screeningForm = document.getElementById('screening-form');
  const screeningIdInput = screeningForm?.querySelector('input[name="screeningId"]');
  const screeningStartTimeInput = screeningForm?.querySelector('input[name="startTime"]');
  const screeningEndTimeInput = screeningForm?.querySelector('input[name="endTime"]');
  const screeningCancel = document.getElementById('screening-cancel');
  const screeningsBody = document.getElementById('screenings-body');
  const screeningError = document.querySelector('[data-screening-error]');
  const screeningSuccess = document.querySelector('[data-screening-success]');
  const screeningMovieSelect = document.getElementById('screening-movie-id');
  const screeningTheaterSelect = document.getElementById('screening-theater-id');
  const movieAnalyticsBody = document.getElementById('movie-analytics-body');

  function setMessages(errorEl, successEl, errorText, successText) {
    if (errorEl) {
      errorEl.textContent = errorText || '';
    }
    if (successEl) {
      successEl.textContent = successText || '';
    }
  }

  function clearMovieForm() {
    state.editingMovieId = null;
    if (movieIdInput) movieIdInput.value = '';
    if (movieTitleInput) movieTitleInput.value = '';
    if (movieReleaseDateInput) movieReleaseDateInput.value = '';
    if (movieLengthMinutesInput) movieLengthMinutesInput.value = '';
    if (movieOriginalLanguageInput) movieOriginalLanguageInput.value = '';
    if (movieMajorStudioSelect) movieMajorStudioSelect.value = 'false';
  }

  function clearTheaterForm() {
    state.editingTheaterId = null;
    if (theaterIdInput) theaterIdInput.value = '';
    if (theaterMaxOccupancyInput) theaterMaxOccupancyInput.value = '';
    if (theaterIs3dSelect) theaterIs3dSelect.value = 'false';
    if (theaterFancySoundSelect) theaterFancySoundSelect.value = 'false';
  }

  function clearScreeningForm() {
    state.editingScreeningId = null;
    if (screeningIdInput) screeningIdInput.value = '';
    if (screeningMovieSelect) screeningMovieSelect.value = '';
    if (screeningTheaterSelect) screeningTheaterSelect.value = '';
    if (screeningStartTimeInput) screeningStartTimeInput.value = '';
    if (screeningEndTimeInput) screeningEndTimeInput.value = '';
  }

  function renderSelectOptions() {
    if (screeningMovieSelect) {
      screeningMovieSelect.innerHTML = '<option value="">Select movie</option>';
      for (const movie of state.movies) {
        const option = document.createElement('option');
        option.value = String(movie.movie_id);
        option.textContent = `#${movie.movie_id} - ${movie.title}`;
        screeningMovieSelect.append(option);
      }
    }

    if (screeningTheaterSelect) {
      screeningTheaterSelect.innerHTML = '<option value="">Select theater</option>';
      for (const theater of state.theaters) {
        const option = document.createElement('option');
        option.value = String(theater.theater_id);
        option.textContent = `#${theater.theater_id} - capacity ${theater.max_occupancy}`;
        screeningTheaterSelect.append(option);
      }
    }
  }

  function renderMovies() {
    if (!moviesBody) {
      return;
    }
    moviesBody.innerHTML = '';

    if (!state.movies.length) {
      moviesBody.innerHTML = '<tr><td colspan="7">No movies yet.</td></tr>';
      return;
    }

    for (const movie of state.movies) {
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${movie.movie_id}</td>
        <td>${escapeHtml(movie.title)}</td>
        <td>${toLocalDateInputValue(movie.release_date)}</td>
        <td>${movie.length_minutes}</td>
        <td>${escapeHtml(movie.original_language)}</td>
        <td>${movie.major_studio ? 'Yes' : 'No'}</td>
        <td>
          <button type="button" class="link-btn" data-entity="movie" data-action="edit" data-id="${movie.movie_id}">Edit</button>
          <button type="button" class="link-btn danger" data-entity="movie" data-action="delete" data-id="${movie.movie_id}">Delete</button>
        </td>
      `;
      moviesBody.append(row);
    }
  }

  function renderTheaters() {
    if (!theatersBody) {
      return;
    }
    theatersBody.innerHTML = '';

    if (!state.theaters.length) {
      theatersBody.innerHTML = '<tr><td colspan="5">No theaters yet.</td></tr>';
      return;
    }

    for (const theater of state.theaters) {
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${theater.theater_id}</td>
        <td>${theater.max_occupancy}</td>
        <td>${theater.is_3d ? 'Yes' : 'No'}</td>
        <td>${theater.has_fancy_sound ? 'Yes' : 'No'}</td>
        <td>
          <button type="button" class="link-btn" data-entity="theater" data-action="edit" data-id="${theater.theater_id}">Edit</button>
          <button type="button" class="link-btn danger" data-entity="theater" data-action="delete" data-id="${theater.theater_id}">Delete</button>
        </td>
      `;
      theatersBody.append(row);
    }
  }

  function renderScreenings() {
    if (!screeningsBody) {
      return;
    }
    screeningsBody.innerHTML = '';

    if (!state.screenings.length) {
      screeningsBody.innerHTML = '<tr><td colspan="7">No screenings yet.</td></tr>';
      return;
    }

    for (const screening of state.screenings) {
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${screening.screening_id}</td>
        <td>#${screening.movie_id} - ${escapeHtml(screening.movie_title || 'Unknown')}</td>
        <td>${screening.theater_id}</td>
        <td>${new Date(screening.start_time).toLocaleString()}</td>
        <td>${new Date(screening.end_time).toLocaleString()}</td>
        <td>${screening.remaining_seats} / ${screening.max_occupancy}</td>
        <td>
          <button type="button" class="link-btn" data-entity="screening" data-action="edit" data-id="${screening.screening_id}">Edit</button>
          <button type="button" class="link-btn danger" data-entity="screening" data-action="delete" data-id="${screening.screening_id}">Delete</button>
        </td>
      `;
      screeningsBody.append(row);
    }
  }

  function renderMovieAnalytics() {
    if (!movieAnalyticsBody) {
      return;
    }

    movieAnalyticsBody.innerHTML = '';
    if (!state.movieAnalytics.length) {
      movieAnalyticsBody.innerHTML = '<tr><td colspan="8">No analytics available yet.</td></tr>';
      return;
    }

    for (const metric of state.movieAnalytics) {
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${metric.movie_id}</td>
        <td>${escapeHtml(metric.title)}</td>
        <td>${toLocalDateInputValue(metric.release_date) || '-'}</td>
        <td>${metric.length_minutes} min</td>
        <td>${metric.screenings_count}</td>
        <td>${metric.tickets_sold}</td>
        <td>${formatCurrency(metric.revenue_cents)}</td>
        <td>${Number(metric.avg_occupancy_rate_pct || 0).toFixed(2)}%</td>
      `;
      movieAnalyticsBody.append(row);
    }
  }

  async function refreshAll() {
    const [{ movies }, { theaters }, { screenings }, { movieAnalytics }] = await Promise.all([
      apiJson('/admin/movies'),
      apiJson('/admin/theaters'),
      apiJson('/admin/screenings'),
      apiJson('/admin/analytics/movies')
    ]);

    state.movies = movies;
    state.theaters = theaters;
    state.screenings = screenings;
    state.movieAnalytics = movieAnalytics;

    renderSelectOptions();
    renderMovies();
    renderTheaters();
    renderScreenings();
    renderMovieAnalytics();
  }

  document.addEventListener('click', async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    const entity = target.dataset.entity;
    const action = target.dataset.action;
    const id = Number(target.dataset.id);
    if (!entity || !action || !id) {
      return;
    }

    try {
      if (entity === 'movie') {
        if (action === 'delete') {
          await apiJson(`/admin/movies/${id}`, { method: 'DELETE' });
          setMessages(movieError, movieSuccess, '', 'Movie deleted.');
          await refreshAll();
          clearMovieForm();
          return;
        }

        const movie = state.movies.find((item) => Number(item.movie_id) === id);
        if (!movie) {
          return;
        }
        state.editingMovieId = id;
        if (movieIdInput) movieIdInput.value = String(movie.movie_id);
        if (movieTitleInput) movieTitleInput.value = movie.title || '';
        if (movieReleaseDateInput) movieReleaseDateInput.value = toLocalDateInputValue(movie.release_date);
        if (movieLengthMinutesInput) movieLengthMinutesInput.value = String(movie.length_minutes);
        if (movieOriginalLanguageInput) movieOriginalLanguageInput.value = movie.original_language || '';
        if (movieMajorStudioSelect) movieMajorStudioSelect.value = String(movie.major_studio);
        setMessages(movieError, movieSuccess, '', `Editing movie #${id}`);
        return;
      }

      if (entity === 'theater') {
        if (action === 'delete') {
          await apiJson(`/admin/theaters/${id}`, { method: 'DELETE' });
          setMessages(theaterError, theaterSuccess, '', 'Theater deleted.');
          await refreshAll();
          clearTheaterForm();
          return;
        }

        const theater = state.theaters.find((item) => Number(item.theater_id) === id);
        if (!theater) {
          return;
        }
        state.editingTheaterId = id;
        if (theaterIdInput) theaterIdInput.value = String(theater.theater_id);
        if (theaterMaxOccupancyInput) theaterMaxOccupancyInput.value = String(theater.max_occupancy);
        if (theaterIs3dSelect) theaterIs3dSelect.value = String(theater.is_3d);
        if (theaterFancySoundSelect) theaterFancySoundSelect.value = String(theater.has_fancy_sound);
        setMessages(theaterError, theaterSuccess, '', `Editing theater #${id}`);
        return;
      }

      if (entity === 'screening') {
        if (action === 'delete') {
          await apiJson(`/admin/screenings/${id}`, { method: 'DELETE' });
          setMessages(screeningError, screeningSuccess, '', 'Screening deleted.');
          await refreshAll();
          clearScreeningForm();
          return;
        }

        const screening = state.screenings.find((item) => Number(item.screening_id) === id);
        if (!screening) {
          return;
        }
        state.editingScreeningId = id;
        if (screeningIdInput) screeningIdInput.value = String(screening.screening_id);
        if (screeningMovieSelect) screeningMovieSelect.value = String(screening.movie_id);
        if (screeningTheaterSelect) screeningTheaterSelect.value = String(screening.theater_id);
        if (screeningStartTimeInput) screeningStartTimeInput.value = toDateTimeLocalValue(screening.start_time);
        if (screeningEndTimeInput) screeningEndTimeInput.value = toDateTimeLocalValue(screening.end_time);
        setMessages(screeningError, screeningSuccess, '', `Editing screening #${id}`);
      }
    } catch (error) {
      if (entity === 'movie') {
        setMessages(movieError, movieSuccess, error.message, '');
      } else if (entity === 'theater') {
        setMessages(theaterError, theaterSuccess, error.message, '');
      } else if (entity === 'screening') {
        setMessages(screeningError, screeningSuccess, error.message, '');
      }
    }
  });

  if (movieCancel) {
    movieCancel.addEventListener('click', () => {
      clearMovieForm();
      setMessages(movieError, movieSuccess, '', '');
    });
  }

  if (theaterCancel) {
    theaterCancel.addEventListener('click', () => {
      clearTheaterForm();
      setMessages(theaterError, theaterSuccess, '', '');
    });
  }

  if (screeningCancel) {
    screeningCancel.addEventListener('click', () => {
      clearScreeningForm();
      setMessages(screeningError, screeningSuccess, '', '');
    });
  }

  if (movieForm) {
    movieForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      setMessages(movieError, movieSuccess, '', '');

      const payload = {
        title: String(movieTitleInput?.value || '').trim(),
        releaseDate: String(movieReleaseDateInput?.value || ''),
        lengthMinutes: Number(movieLengthMinutesInput?.value),
        originalLanguage: String(movieOriginalLanguageInput?.value || '').trim(),
        majorStudio: parseBool(movieMajorStudioSelect?.value)
      };

      const editId = state.editingMovieId;
      const isEdit = Number.isInteger(editId) && editId > 0;

      try {
        if (isEdit) {
          await apiJson(`/admin/movies/${editId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          setMessages(movieError, movieSuccess, '', 'Movie updated.');
        } else {
          await apiJson('/admin/movies', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          setMessages(movieError, movieSuccess, '', 'Movie added.');
        }

        clearMovieForm();
        await refreshAll();
      } catch (error) {
        setMessages(movieError, movieSuccess, error.message, '');
      }
    });
  }

  if (theaterForm) {
    theaterForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      setMessages(theaterError, theaterSuccess, '', '');

      const payload = {
        maxOccupancy: Number(theaterMaxOccupancyInput?.value),
        is3d: parseBool(theaterIs3dSelect?.value),
        hasFancySound: parseBool(theaterFancySoundSelect?.value)
      };

      const editId = state.editingTheaterId;
      const isEdit = Number.isInteger(editId) && editId > 0;

      try {
        if (isEdit) {
          await apiJson(`/admin/theaters/${editId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          setMessages(theaterError, theaterSuccess, '', 'Theater updated.');
        } else {
          await apiJson('/admin/theaters', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          setMessages(theaterError, theaterSuccess, '', 'Theater added.');
        }

        clearTheaterForm();
        await refreshAll();
      } catch (error) {
        setMessages(theaterError, theaterSuccess, error.message, '');
      }
    });
  }

  if (screeningForm) {
    screeningForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      setMessages(screeningError, screeningSuccess, '', '');

      const startTime = toTimestampFromDateTimeLocal(screeningStartTimeInput?.value);
      const endTime = toTimestampFromDateTimeLocal(screeningEndTimeInput?.value);
      if (!startTime || !endTime) {
        setMessages(screeningError, screeningSuccess, 'Invalid date/time value.', '');
        return;
      }

      const payload = {
        movieId: Number(screeningMovieSelect?.value),
        theaterId: Number(screeningTheaterSelect?.value),
        startTime,
        endTime
      };

      const editId = state.editingScreeningId;
      const isEdit = Number.isInteger(editId) && editId > 0;

      try {
        if (isEdit) {
          await apiJson(`/admin/screenings/${editId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          setMessages(screeningError, screeningSuccess, '', 'Screening updated.');
        } else {
          await apiJson('/admin/screenings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          setMessages(screeningError, screeningSuccess, '', 'Screening added.');
        }

        clearScreeningForm();
        await refreshAll();
      } catch (error) {
        setMessages(screeningError, screeningSuccess, error.message, '');
      }
    });
  }

  refreshAll().catch((error) => {
    setMessages(movieError, movieSuccess, error.message, '');
    setMessages(theaterError, theaterSuccess, error.message, '');
    setMessages(screeningError, screeningSuccess, error.message, '');
  });
});
