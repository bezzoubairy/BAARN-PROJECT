import 'server-only';

import crypto from 'crypto';
import type { User } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabase-server';

export interface IdentityProfile {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone_number: string | null;
  birth_date: string | null;
}

export interface AdminUserProfile {
  id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  is_admin: boolean | null;
  created_at: string;
}

export interface SignupProfileInput {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

export interface UpdateProfileInput {
  first_name: string | null;
  last_name: string | null;
  phone_number: string | null;
  birth_date: string | null;
}

export type PasswordChangeRequestResult =
  | {
      ok: true;
      userEmail: string;
      confirmationToken: string;
    }
  | {
      ok: false;
      code: 'invalid_session' | 'create_failed';
      error?: unknown;
    };

export type PasswordChangeConfirmationResult =
  | { ok: true; code: 'confirmed' }
  | { ok: false; code: 'invalid_or_expired' | 'link_expired' | 'update_failed'; error?: unknown };

export type PasswordResetPreparationResult =
  | { ok: true; code: 'link_generated'; resetLink: string }
  | { ok: true; code: 'account_not_found' | 'user_lookup_failed' }
  | { ok: false; code: 'generate_failed' | 'missing_link'; error?: unknown };

function getBearerToken(authorizationHeader: string | null): string | null {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    return null;
  }

  return authorizationHeader.substring(7);
}

async function getUserFromToken(token: string): Promise<User | null> {
  const {
    data: { user },
    error,
  } = await supabaseAdmin.auth.getUser(token);

  if (error || !user) {
    return null;
  }

  return user;
}

export async function getUserFromAuthorizationHeader(
  authorizationHeader: string | null
): Promise<User | null> {
  const token = getBearerToken(authorizationHeader);

  if (!token) {
    return null;
  }

  return getUserFromToken(token);
}

export async function getProfileForUser(userId: string): Promise<{
  data: IdentityProfile | null;
  error: unknown;
}> {
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('first_name, last_name, email, phone_number, birth_date')
    .eq('id', userId)
    .single();

  return { data: (data as IdentityProfile | null) ?? null, error };
}

export async function updateProfileForUser(
  userId: string,
  input: UpdateProfileInput
): Promise<{ error: unknown }> {
  const { error } = await supabaseAdmin
    .from('profiles')
    .update({
      first_name: input.first_name,
      last_name: input.last_name,
      phone_number: input.phone_number,
      birth_date: input.birth_date,
    })
    .eq('id', userId);

  return { error };
}

export async function upsertSignupProfile(input: SignupProfileInput): Promise<{ error: unknown }> {
  const { error } = await supabaseAdmin
    .from('profiles')
    .upsert(
      {
        id: input.id,
        email: input.email,
        first_name: input.firstName,
        last_name: input.lastName,
      },
      {
        onConflict: 'id',
      }
    );

  return { error };
}

export async function listAdminUserProfiles(): Promise<{
  data: AdminUserProfile[];
  error: unknown;
}> {
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('id, email, first_name, last_name, is_admin, created_at')
    .order('created_at', { ascending: false });

  return { data: (data as AdminUserProfile[] | null) ?? [], error };
}

export async function setAdminStatus(
  userId: string,
  isAdmin: boolean
): Promise<{ error: unknown }> {
  const { error } = await supabaseAdmin
    .from('profiles')
    .update({ is_admin: isAdmin })
    .eq('id', userId);

  return { error };
}

export async function deleteUserProfile(userId: string): Promise<{ error: unknown }> {
  const { error } = await supabaseAdmin.from('profiles').delete().eq('id', userId);

  return { error };
}

export async function isUserAdmin(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('is_admin')
    .eq('id', userId)
    .single();

  if (error || !data) {
    return false;
  }

  return data.is_admin === true;
}

export async function createPasswordChangeRequest(
  authorizationHeader: string | null,
  newPassword: string
): Promise<PasswordChangeRequestResult> {
  const token = getBearerToken(authorizationHeader);

  if (!token) {
    return { ok: false, code: 'invalid_session' };
  }

  const user = await getUserFromToken(token);

  if (!user) {
    return { ok: false, code: 'invalid_session' };
  }

  const confirmationToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  const { error } = await supabaseAdmin
    .from('password_change_requests')
    .upsert(
      {
        user_id: user.id,
        confirmation_token: confirmationToken,
        new_password_hash: newPassword,
        expires_at: expiresAt.toISOString(),
        confirmed: false,
        created_at: new Date().toISOString(),
      },
      {
        onConflict: 'user_id',
      }
    );

  if (error) {
    return { ok: false, code: 'create_failed', error };
  }

  return {
    ok: true,
    userEmail: user.email ?? '',
    confirmationToken,
  };
}

export async function confirmPasswordChange(
  confirmationToken: string
): Promise<PasswordChangeConfirmationResult> {
  const { data: changeRequest, error: fetchError } = await supabaseAdmin
    .from('password_change_requests')
    .select('*')
    .eq('confirmation_token', confirmationToken)
    .eq('confirmed', false)
    .single();

  if (fetchError || !changeRequest) {
    return { ok: false, code: 'invalid_or_expired', error: fetchError };
  }

  if (new Date(changeRequest.expires_at as string) < new Date()) {
    await supabaseAdmin.from('password_change_requests').delete().eq('id', changeRequest.id);

    return { ok: false, code: 'link_expired' };
  }

  const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
    changeRequest.user_id as string,
    { password: changeRequest.new_password_hash as string }
  );

  if (updateError) {
    return { ok: false, code: 'update_failed', error: updateError };
  }

  await supabaseAdmin.from('password_change_requests').delete().eq('id', changeRequest.id);
  await supabaseAdmin.auth.admin.signOut(changeRequest.user_id as string, 'global');

  return { ok: true, code: 'confirmed' };
}

export async function preparePasswordReset(
  email: string,
  redirectTo: string
): Promise<PasswordResetPreparationResult> {
  const { data: users, error: userError } = await supabaseAdmin.auth.admin.listUsers();

  if (userError) {
    return { ok: true, code: 'user_lookup_failed' };
  }

  const userExists = users.users.some(
    (user) => user.email?.toLowerCase() === email.toLowerCase()
  );

  if (!userExists) {
    return { ok: true, code: 'account_not_found' };
  }

  const { data, error } = await supabaseAdmin.auth.admin.generateLink({
    type: 'recovery',
    email,
    options: {
      redirectTo,
    },
  });

  if (error) {
    return { ok: false, code: 'generate_failed', error };
  }

  const resetLink = data.properties?.action_link;

  if (!resetLink) {
    return { ok: false, code: 'missing_link' };
  }

  return { ok: true, code: 'link_generated', resetLink };
}

export const IdentityService = {
  getUserFromAuthorizationHeader,
  getProfileForUser,
  updateProfileForUser,
  upsertSignupProfile,
  listAdminUserProfiles,
  setAdminStatus,
  deleteUserProfile,
  isUserAdmin,
  createPasswordChangeRequest,
  confirmPasswordChange,
  preparePasswordReset,
};
