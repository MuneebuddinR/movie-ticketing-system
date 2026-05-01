async function recommendationApiJson(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || 'Request failed.');
  }
  return body;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  return date.toLocaleDateString();
}

function formatScore(value) {
  if (!Number.isFinite(Number(value))) {
    return '-';
  }
  return Number(value).toFixed(4);
}

document.addEventListener('DOMContentLoaded', () => {
  const refreshButton = document.getElementById('recommendation-refresh');
  const list = document.getElementById('recommendations-list');
  const errorTarget = document.querySelector('[data-recommendation-error]');
  const successTarget = document.querySelector('[data-recommendation-success]');

  function setMessage(errorText, successText) {
    if (errorTarget) {
      errorTarget.textContent = errorText || '';
    }
    if (successTarget) {
      successTarget.textContent = successText || '';
    }
  }

  function renderRecommendations(recommendations) {
    list.innerHTML = '';

    if (!recommendations.length) {
      const empty = document.createElement('p');
      empty.className = 'notice';
      empty.textContent = 'No movie embeddings are available yet. Ask an admin to rebuild embeddings.';
      list.append(empty);
      return;
    }

    for (const recommendation of recommendations) {
      const card = document.createElement('article');
      card.className = 'recommendation-card';

      const title = document.createElement('h3');
      title.textContent = recommendation.title;

      const meta = document.createElement('p');
      meta.className = 'notice';
      meta.textContent = [
        `Released ${formatDate(recommendation.releaseDate)}`,
        `${recommendation.lengthMinutes} min`,
        recommendation.originalLanguage,
        recommendation.majorStudio ? 'major studio' : 'non-major studio'
      ].join(' | ');

      const score = document.createElement('p');
      score.textContent = `Similarity score: ${formatScore(recommendation.similarityScore)}; distance: ${formatScore(recommendation.distance)}`;

      const summary = document.createElement('p');
      summary.className = 'notice';
      summary.textContent = recommendation.metadataSummary;

      card.append(title, meta, score, summary);
      list.append(card);
    }
  }

  async function loadRecommendations() {
    setMessage('', '');
    const { recommendations } = await recommendationApiJson('/client/recommendations');
    renderRecommendations(recommendations);
    setMessage('', `Loaded ${recommendations.length} recommendation${recommendations.length === 1 ? '' : 's'}.`);
  }

  if (refreshButton) {
    refreshButton.addEventListener('click', () => {
      loadRecommendations().catch((error) => setMessage(error.message, ''));
    });
  }

  loadRecommendations().catch((error) => setMessage(error.message, ''));
});
