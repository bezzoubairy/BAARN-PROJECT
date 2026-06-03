import { NextRequest, NextResponse } from 'next/server';
import { IdentityService } from '@/lib/services/identity';

export async function GET(request: NextRequest) {
  try {
    const user = await IdentityService.getUserFromAuthorizationHeader(
      request.headers.get('authorization')
    );

    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { data, error } = await IdentityService.getProfileForUser(user.id);

    if (error) return NextResponse.json({ error: 'Profile not found' }, { status: 404 });

    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await IdentityService.getUserFromAuthorizationHeader(
      request.headers.get('authorization')
    );

    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const { first_name, last_name, phone_number, birth_date } = body;

    const { error } = await IdentityService.updateProfileForUser(user.id, {
      first_name,
      last_name,
      phone_number,
      birth_date,
    });

    if (error) return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });

    return NextResponse.json({ message: 'Profile updated successfully' });
  } catch (error) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
