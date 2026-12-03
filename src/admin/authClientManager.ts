import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import {
  createPublicSupabaseClient,
  type TypedSupabaseClient,
} from '@/lib/supabase/client';
import { isSessionExpiredError, mapAuthErrorToPersian } from './authUtils';

export interface AuthClientLike {
  readonly auth: {
    getSession: () => Promise<{
      data: { session: Session | null };
      error: unknown;
    }>;
    getUser: () => Promise<{
      data: { user: User | null };
      error: unknown;
    }>;
    signInWithPassword: (credentials: {
      email: string;
      password: string;
    }) => Promise<{
      data: { user: User | null; session: Session | null };
      error: unknown;
    }>;
    signOut: () => Promise<{ error: unknown }>;
    resetPasswordForEmail: (
      email: string,
      options?: { redirectTo?: string },
    ) => Promise<{ error: unknown }>;
    updateUser: (attributes: { password: string }) => Promise<{ error: unknown }>;
    onAuthStateChange: (
      callback: (event: AuthChangeEvent, session: Session | null) => void,
    ) => {
      data: {
        subscription: {
          unsubscribe: () => void;
        };
      };
    };
  };
}

export type AuthClientFactory<TClient extends AuthClientLike = TypedSupabaseClient> = (
  rememberSession: boolean,
) => TClient;

export type AuthStateListener<TClient extends AuthClientLike = TypedSupabaseClient> = (
  event: AuthChangeEvent,
  session: Session | null,
  client: TClient,
  generation: number,
) => void;

export type VerifiedSessionResult =
  | { readonly status: 'valid'; readonly user: User; readonly session: Session }
  | { readonly status: 'none' }
  | { readonly status: 'invalid'; readonly message: string; readonly expired: boolean };

/**
 * Validates an existing client session against the Supabase Auth server:
 * 1. Reads local session via `getSession()`.
 * 2. Confirms user identity and token validity with `getUser()`.
 * 3. Rejects revoked, expired, network-unverifiable, or mismatched sessions
 *    and executes clean local sign-out so no unverified user enters `/admin`.
 */
export async function verifyServerAuthenticatedUser(
  client: AuthClientLike,
): Promise<VerifiedSessionResult> {
  const { data: sessionData, error: sessionError } = await client.auth.getSession();

  if (sessionError) {
    const expired = isSessionExpiredError(sessionError);
    try {
      await client.auth.signOut();
    } catch {
      // Best-effort cleanup of stale local tokens.
    }
    return {
      status: 'invalid',
      message: mapAuthErrorToPersian(sessionError),
      expired,
    };
  }

  const session = sessionData.session;
  if (!session?.user) {
    return { status: 'none' };
  }

  const { data: userData, error: userError } = await client.auth.getUser();

  if (userError || !userData.user || userData.user.id !== session.user.id) {
    const expired = userError ? isSessionExpiredError(userError) : true;
    try {
      await client.auth.signOut();
    } catch {
      // Best-effort cleanup of invalid/revoked session.
    }
    return {
      status: 'invalid',
      message: userError
        ? mapAuthErrorToPersian(userError)
        : 'نشست کاربری شما معتبر نیست یا منقضی شده است. لطفاً دوباره وارد شوید.',
      expired,
    };
  }

  return {
    status: 'valid',
    user: userData.user,
    session,
  };
}

/**
 * Enforces a single active Supabase client lifecycle and single `onAuthStateChange`
 * subscription at any time. Switching between persistent (`localStorage`) and
 * session-only (`sessionStorage`) storage cleanly unsubscribes the previous
 * listener, increments the lifecycle generation to ignore stale callbacks,
 * and attaches the listener to the new active client.
 */
export class AdminAuthClientManager<
  TClient extends AuthClientLike = TypedSupabaseClient,
> {
  private readonly factory: AuthClientFactory<TClient>;
  private readonly onAuthChange: AuthStateListener<TClient>;
  private client: TClient | null = null;
  private rememberSession: boolean | null = null;
  private unsubscribeFn: (() => void) | null = null;
  private generation = 0;
  private disposed = false;

  constructor(
    factory: AuthClientFactory<TClient>,
    onAuthChange: AuthStateListener<TClient>,
  ) {
    this.factory = factory;
    this.onAuthChange = onAuthChange;
  }

  getActiveClient(): TClient | null {
    return this.client;
  }

  getRememberSession(): boolean | null {
    return this.rememberSession;
  }

  getGeneration(): number {
    return this.generation;
  }

  isCurrentGeneration(gen: number): boolean {
    return !this.disposed && gen === this.generation;
  }

  /**
   * Ensures an active client exists for the requested storage mode.
   * If already initialized with the same `rememberSession` mode, reuses the
   * exact same client and listener without creating duplicates.
   * If the storage mode changes, cleanly tears down the previous subscription
   * before constructing and subscribing the new client.
   */
  ensureClient(rememberSession: boolean): {
    readonly client: TClient;
    readonly generation: number;
    readonly switched: boolean;
  } {
    if (this.disposed) {
      throw new Error('AdminAuthClientManager has already been disposed.');
    }

    if (this.client && this.rememberSession === rememberSession) {
      return {
        client: this.client,
        generation: this.generation,
        switched: false,
      };
    }

    this.teardownSubscription();

    const nextGeneration = this.generation + 1;
    this.generation = nextGeneration;
    this.rememberSession = rememberSession;

    const nextClient = this.factory(rememberSession);
    this.client = nextClient;

    const { data } = nextClient.auth.onAuthStateChange((event, session) => {
      if (!this.isCurrentGeneration(nextGeneration)) {
        return;
      }
      this.onAuthChange(event, session, nextClient, nextGeneration);
    });

    this.unsubscribeFn = () => {
      data.subscription.unsubscribe();
    };

    return {
      client: nextClient,
      generation: nextGeneration,
      switched: true,
    };
  }

  /**
   * Signs out from the active client cleanly, invalidates pending generation
   * tokens, and preserves the listener for future sign-ins.
   */
  async signOutActive(): Promise<void> {
    if (!this.client) {
      return;
    }
    try {
      await this.client.auth.signOut();
    } catch {
      // Allow UI to clear local state even when network is offline.
    }
  }

  dispose(): void {
    this.disposed = true;
    this.generation += 1;
    this.teardownSubscription();
    this.client = null;
    this.rememberSession = null;
  }

  private teardownSubscription(): void {
    if (this.unsubscribeFn) {
      try {
        this.unsubscribeFn();
      } finally {
        this.unsubscribeFn = null;
      }
    }
  }
}

export function createBrowserAuthClient(rememberSession: boolean): TypedSupabaseClient {
  let storage: Storage | undefined;
  if (typeof window !== 'undefined') {
    try {
      storage = rememberSession ? window.localStorage : window.sessionStorage;
    } catch {
      storage = undefined;
    }
  }

  return createPublicSupabaseClient({
    persistSession: true,
    storage,
  });
}
