import { z } from 'zod';

export const signInSchema = z.object({
  username: z.string().trim().min(1, 'required').max(60, 'too_long'),
});
export type SignInValues = z.infer<typeof signInSchema>;
