const { RecommendationService } = require('../src/services/recommendationService');
const { pool } = require('../src/db/pool');

async function main() {
  const recommendationService = new RecommendationService();
  const result = await recommendationService.rebuildMovieEmbeddings();

  console.log(
    `Rebuilt embeddings for ${result.moviesProcessed} movie(s) using ${result.provider} (${result.dimensions} dimensions).`
  );
}

main()
  .catch((error) => {
    console.error('Failed to rebuild movie embeddings:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
