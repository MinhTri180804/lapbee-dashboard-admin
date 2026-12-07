/**
 * jsdom never loads images, so the real react-easy-crop never reports a crop. This fake reports
 * the fake image's size (src/test/canvas.ts) and the largest centred area of `aspect` at once.
 */
import { useEffect } from 'react';
import type { CropperProps } from 'react-easy-crop';
import { FAKE_IMAGE, fakeCropArea } from './canvas';

export default function FakeCropper({
  image,
  aspect,
  onMediaLoaded,
  onCropComplete,
  mediaProps,
}: Pick<CropperProps, 'image' | 'aspect' | 'onMediaLoaded' | 'onCropComplete' | 'mediaProps'>) {
  useEffect(() => {
    onMediaLoaded?.({
      ...FAKE_IMAGE,
      naturalWidth: FAKE_IMAGE.width,
      naturalHeight: FAKE_IMAGE.height,
    });
  }, [onMediaLoaded]);
  useEffect(() => {
    const px = fakeCropArea(aspect);
    onCropComplete?.(
      {
        x: (px.x / FAKE_IMAGE.width) * 100,
        y: (px.y / FAKE_IMAGE.height) * 100,
        width: (px.width / FAKE_IMAGE.width) * 100,
        height: (px.height / FAKE_IMAGE.height) * 100,
      },
      px,
    );
    // Report once per frame, like the real cropper after it settles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aspect]);
  // jsdom never loads the image; a test fires `error` on it to stand for one that cannot be decoded.
  return (
    <div data-testid="cropper" data-aspect={String(aspect)} data-image={image}>
      <img alt="" data-testid="crop-media" onError={mediaProps.onError} />
    </div>
  );
}
