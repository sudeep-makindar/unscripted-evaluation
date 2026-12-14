import { clearSessions } from '@/lib/session';
import { handle } from '@/lib/http';

export const POST = () => handle(clearSessions);
