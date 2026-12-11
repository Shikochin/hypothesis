/**
 * `POST /api/uploads` — upload one image for a comment (multipart/form-data).
 *
 * Accepts PNG / JPEG / WebP / GIF / AVIF up to 4 MB, stores it in the media
 * bucket under a server-generated key, and returns `{ url }`. The URL goes into
 * the comment body as `![alt](/api/media/...)`, so rendering never needs HTML.
 */

import { requireMutatingViewer } from '@/server/auth/guards';
import { handleApi } from '@/server/api/handler';
import { limitForUser } from '@/server/api/rate-limit';
import { API_ERRORS, json } from '@/server/api/response';
import {
    isImageContentType,
    MAX_IMAGE_BYTES,
    putImage,
} from '@/server/media/store';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
    return handleApi(async () => {
        const guard = await requireMutatingViewer(request);
        if (!guard.ok) return guard.response;

        const bucket = guard.env.MEDIA;
        if (!bucket) return API_ERRORS.unavailable('图片存储未配置');

        const rate = await limitForUser(guard.db, 'mediaUpload', guard.user.id);
        if (!rate.ok) {
            const response = API_ERRORS.rateLimited(rate.retryAfter);
            response.headers.set('Retry-After', String(rate.retryAfter));
            return response;
        }

        let form: FormData;
        try {
            form = await request.formData();
        } catch {
            return API_ERRORS.validation('请上传图片文件');
        }

        const file = form.get('file');
        if (!(file instanceof File))
            return API_ERRORS.validation('请上传图片文件');
        if (!isImageContentType(file.type)) {
            return API_ERRORS.validation(
                '只支持 PNG、JPEG、WebP、GIF、AVIF 图片',
            );
        }
        if (file.size === 0) return API_ERRORS.validation('图片内容为空');
        if (file.size > MAX_IMAGE_BYTES) {
            return API_ERRORS.validation(
                `图片不能超过 ${MAX_IMAGE_BYTES / 1024 / 1024} MB`,
            );
        }

        const bytes = await file.arrayBuffer();
        const { url } = await putImage(bucket, {
            bytes,
            contentType: file.type,
        });

        return json({ url }, { status: 201 });
    });
}
