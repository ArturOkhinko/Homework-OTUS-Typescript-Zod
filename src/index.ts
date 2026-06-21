import { ApiClient } from './client/apiClient.js';
import { usersResponseSchema, usersQuerySchema } from './schemas/user.schema.js';

async function main() {
  const api = new ApiClient({
    baseURL: 'https://jsonplaceholder.typicode.com',
    headers: { Accept: 'application/json' },
  });

  const users = await api.get('/users', {
    responseSchema: usersResponseSchema,
    querySchema: usersQuerySchema,
  });

  console.log(users);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
