import { setupServer } from 'msw/node';
import { handlers } from './handlers';

/** Node (Vitest) mock server. Tests fail on any unhandled request (CHK 06). */
export const server = setupServer(...handlers);
