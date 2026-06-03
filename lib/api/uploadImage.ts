import { Session } from '@supabase/supabase-js';

interface UploadImageResponse {
  success: boolean;
  image?: {
    id: number;
    url: string;
    altText: string;
    isMain: boolean;
    fileSize: number;
  };
  error?: string;
}

interface StagedProductImageUploadResponse {
  success: boolean;
  image?: {
    url: string;
    fileName: string;
    fileSize: number;
  };
  error?: string;
}

export async function uploadStagedProductImage(
  file: File,
  session: Session | null
): Promise<StagedProductImageUploadResponse> {
  if (!file) {
    return { success: false, error: 'No file provided' };
  }

  if (!session?.access_token) {
    return { success: false, error: 'User not authenticated' };
  }

  const formData = new FormData();
  formData.append('file', file);

  try {
    const response = await fetch('/api/admin/upload/staged-image', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        error: data.error || 'Failed to upload image',
      };
    }

    return data as StagedProductImageUploadResponse;
  } catch (error) {
    console.error('Staged upload error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Upload failed',
    };
  }
}

export async function uploadProductImage(
  file: File,
  productId: number,
  altText: string,
  isMain: boolean,
  session: Session | null
): Promise<UploadImageResponse> {
  if (!file) {
    return { success: false, error: 'No file provided' };
  }

  if (!productId) {
    return { success: false, error: 'Product ID is required' };
  }

  if (!session?.access_token) {
    return { success: false, error: 'User not authenticated' };
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('productId', productId.toString());
  formData.append('altText', altText);
  formData.append('isMain', isMain.toString());

  try {
    const response = await fetch('/api/admin/upload/image', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        error: data.error || 'Failed to upload image',
      };
    }

    return data as UploadImageResponse;
  } catch (error) {
    console.error('Upload error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Upload failed',
    };
  }
}
