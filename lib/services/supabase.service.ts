import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { UnauthorizedError, ForbiddenError } from '../errors/AppError';
import { logger } from '../utils/logger';
import { jwtDecode } from 'jwt-decode';

export class SupabaseService {
  private static anonClient: SupabaseClient | null = null;
  private static adminClient: SupabaseClient | null = null;

  static getAnonClient(): SupabaseClient {
    if (!this.anonClient) {
      this.anonClient = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      logger.debug('Anon Supabase client initialized');
    }
    return this.anonClient;
  }

  static getAdminClient(): SupabaseClient {
    if (!this.adminClient) {
      this.adminClient = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      );
      logger.debug('Admin Supabase client initialized');
    }
    return this.adminClient;
  }

  static async verifyAuth(authHeader: string | null): Promise<{ userId: string; email?: string }> {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('No authorization token provided');
    }

    const token = authHeader.substring(7);

    try {
      const decoded: any = jwtDecode(token);
      
      const now = Math.floor(Date.now() / 1000);
      if (decoded.exp && decoded.exp < now) {
        throw new UnauthorizedError('Token expired');
      }

      if (!decoded.sub) {
        throw new UnauthorizedError('Invalid token');
      }

      return {
        userId: decoded.sub,
        email: decoded.email,
      };
    } catch (error) {
      throw new UnauthorizedError('Invalid or expired token');
    }
  }

  static async requireAdmin(authHeader: string | null): Promise<void> {
    const { userId } = await this.verifyAuth(authHeader);

    const adminClient = this.getAdminClient();
    const { data: profile, error } = await adminClient
      .from('profiles')
      .select('is_admin')
      .eq('id', userId)
      .single();

    if (error || !profile?.is_admin) {
      throw new ForbiddenError('Admin access required');
    }
  }
}
