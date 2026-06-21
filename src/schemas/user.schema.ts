import { z } from 'zod';

export const userSchema = z.object({
  id: z.number(),
  name: z.string(),
  username: z.string(),
  email: z.string().email(),
});

export const usersResponseSchema = z.array(userSchema);

export const usersQuerySchema = z
  .object({
    id: z.number().optional(),
    username: z.string().optional(),
  })
  .optional();

export type User = z.infer<typeof userSchema>;
export type UsersResponse = z.infer<typeof usersResponseSchema>;
export type UsersQuery = z.infer<typeof usersQuerySchema>;
