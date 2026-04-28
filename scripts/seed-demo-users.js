const { AuthService } = require('../src/services/authService');
const { PostgresUserRepository } = require('../src/db/userRepository');
const { pool } = require('../src/db/pool');

async function seedDemoUsers() {
  const repository = new PostgresUserRepository();
  const authService = new AuthService(repository);

  const demoClient = {
    email: process.env.DEMO_CLIENT_EMAIL || 'demo.client@example.com',
    password: process.env.DEMO_CLIENT_PASSWORD || 'ClientPass123!',
    fullName: process.env.DEMO_CLIENT_FULL_NAME || 'Demo Client',
    address: process.env.DEMO_CLIENT_ADDRESS || '123 Demo Street',
    interests: 'action, drama',
    rewardProgramEnrolled: true
  };

  const demoAdmin = {
    email: process.env.DEMO_ADMIN_EMAIL || 'demo.admin@example.com',
    password: process.env.DEMO_ADMIN_PASSWORD || 'AdminPass123!'
  };

  const existingClient = await repository.findAuthUserByEmail(demoClient.email.toLowerCase());
  if (!existingClient) {
    await authService.registerClient({
      ...demoClient,
      email: demoClient.email.toLowerCase()
    });
    console.log(`Created demo client: ${demoClient.email}`);
  } else {
    console.log(`Demo client already exists: ${demoClient.email}`);
  }

  const existingAdmin = await repository.findAuthUserByEmail(demoAdmin.email.toLowerCase());
  if (!existingAdmin) {
    await authService.registerAdmin({
      ...demoAdmin,
      email: demoAdmin.email.toLowerCase()
    });
    console.log(`Created demo admin: ${demoAdmin.email}`);
  } else {
    console.log(`Demo admin already exists: ${demoAdmin.email}`);
  }
}

seedDemoUsers()
  .catch((error) => {
    console.error('Failed to seed demo users:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
