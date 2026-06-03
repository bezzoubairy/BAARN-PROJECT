import { NextRequest, NextResponse } from 'next/server';
import { IdentityService } from '@/lib/services/identity';

async function requireAdmin(request: NextRequest): Promise<
  | { ok: true; userId: string }
  | { ok: false; response: NextResponse }
> {
  const user = await IdentityService.getUserFromAuthorizationHeader(
    request.headers.get('authorization')
  );

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }

  const isAdmin = await IdentityService.isUserAdmin(user.id);

  if (!isAdmin) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 }),
    };
  }

  return { ok: true, userId: user.id };
}

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin.ok) {
      return admin.response;
    }

    const { data, error } = await IdentityService.listAdminUserProfiles();

    if (error) {
      console.error('Error fetching users:', error);
      return NextResponse.json({ error: 'Failed to load users' }, { status: 500 });
    }

    return NextResponse.json({ users: data });
  } catch (error) {
    console.error('Unexpected error:', error);
    return NextResponse.json({ error: 'Failed to load users' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin.ok) {
      return admin.response;
    }

    const { userId, isAdmin } = await request.json();

    if (!userId || typeof isAdmin !== 'boolean') {
      return NextResponse.json({ error: 'User id and admin status are required' }, { status: 400 });
    }

    const { error } = await IdentityService.setAdminStatus(userId, isAdmin);

    if (error) {
      console.error('Error updating admin status:', error);
      return NextResponse.json({ error: 'Failed to update admin status' }, { status: 500 });
    }

    return NextResponse.json({ message: 'Admin status updated successfully' });
  } catch (error) {
    console.error('Unexpected error:', error);
    return NextResponse.json({ error: 'Failed to update admin status' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin.ok) {
      return admin.response;
    }

    const { userId } = await request.json();

    if (!userId) {
      return NextResponse.json({ error: 'User id is required' }, { status: 400 });
    }

    const { error } = await IdentityService.deleteUserProfile(userId);

    if (error) {
      console.error('Error deleting user:', error);
      return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 });
    }

    return NextResponse.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Unexpected error:', error);
    return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 });
  }
}
