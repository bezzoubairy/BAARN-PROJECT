import { NextRequest, NextResponse } from 'next/server';
import { CatalogServerService } from '@/lib/services/catalog/catalog.server';

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Missing or invalid authorization header' },
        { status: 401 }
      );
    }

    const token = authHeader.substring(7);
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const productId = formData.get('productId') as string;
    const altText = formData.get('altText') as string;
    const isMain = formData.get('isMain') === 'true';

    const result = await CatalogServerService.uploadAdminProductImage({
      token,
      file,
      productId,
      altText,
      isMain,
    });

    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    console.error('Unexpected error in image upload:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
