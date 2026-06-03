import { NextRequest, NextResponse } from 'next/server';
import { getProductImages } from '@/lib/api/getProductImages';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const productId = parseInt(id, 10);

    if (isNaN(productId)) {
      return NextResponse.json(
        { error: 'Invalid product ID' },
        { status: 400 }
      );
    }

    // Fetch image from database
    const images = await getProductImages(productId);
    const mainImage = images.find((img) => img.is_main) || images[0];

    if (!mainImage) {
      return NextResponse.json(
        { error: 'No image found' },
        { status: 404 }
      );
    }

    // Return image URL with cache headers
    return NextResponse.json(
      { 
        url: mainImage.image_url,
        alt: mainImage.alt_text || 'Product image',
        is_main: mainImage.is_main,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=31536000, immutable',
          'Content-Type': 'application/json',
        },
      }
    );
  } catch (error) {
    console.error('Error fetching image:', error);
    return NextResponse.json(
      { error: 'Failed to fetch image' },
      { status: 500 }
    );
  }
}
